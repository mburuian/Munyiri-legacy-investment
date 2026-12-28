// src/app/api/admin/vehicles/[id]/assign-driver/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "../../../../../../lib/firebase/admin";
import { createClient } from "@supabase/supabase-js";

// ⚠️ Adjust according to your project: if you already have a supabase admin client
// exported from @/lib/supabase/admin, import that instead and delete the createClient block.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

interface VehicleRow {
  id: string;
  plate_number: string;
  driver_id: string | null;
}

interface DriverRow {
  id: string;
  user_id: string;
  status: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// POST - Assign a driver to a vehicle
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Authentication
    const auth = await verifyAuth(request);
    if (!auth.authenticated) {
      return NextResponse.json(
        { error: auth.error || "Unauthorized" },
        { status: auth.status || 401 }
      );
    }

    const { id } = await params;
    const body = (await request.json()) as { driverId?: string };
    const { driverId } = body;

    if (!driverId) {
      return NextResponse.json(
        { error: "Driver ID is required" },
        { status: 400 }
      );
    }

    // 1. Query vehicle
    const { data: vehicle, error: vehicleError } = await supabase
      .from("vehicles")
      .select("id, plate_number, driver_id")
      .eq("id", id)
      .single<VehicleRow>();

    if (vehicleError || !vehicle) {
      return NextResponse.json(
        { error: "Vehicle not found" },
        { status: 404 }
      );
    }

    // 2. Query driver
    const { data: driver, error: driverError } = await supabase
      .from("drivers")
      .select("id, user_id, status")
      .eq("id", driverId)
      .single<DriverRow>();

    if (driverError || !driver) {
      return NextResponse.json(
        { error: "Driver not found" },
        { status: 404 }
      );
    }

    // 3. Check if driver is already assigned to another vehicle
    //    (driver table's assigned_vehicle_id or reverse lookup via vehicles.driver_id)
    const { data: existingVehicle } = await supabase
      .from("vehicles")
      .select("id")
      .eq("driver_id", driverId)
      .neq("id", id)
      .maybeSingle();

    if (existingVehicle) {
      return NextResponse.json(
        { error: "Driver is already assigned to another vehicle" },
        { status: 400 }
      );
    }

    // 4. Check if vehicle is already assigned to another driver
    if (vehicle.driver_id && vehicle.driver_id !== driverId) {
      return NextResponse.json(
        { error: "Vehicle is already assigned to another driver" },
        { status: 400 }
      );
    }

    // 5. Update vehicle: set driver_id + status = ACTIVE
    const { error: updateVehicleError } = await supabase
      .from("vehicles")
      .update({ driver_id: driverId, status: "ACTIVE" })
      .eq("id", id);

    if (updateVehicleError) {
      throw new Error(updateVehicleError.message);
    }

    // 6. Update driver: status = ACTIVE
    const { error: updateDriverError } = await supabase
      .from("drivers")
      .update({ status: "ACTIVE" })
      .eq("id", driverId);

    if (updateDriverError) {
      throw new Error(updateDriverError.message);
    }

    // 7. Create notification for the driver
    const { error: notifyError } = await supabase
      .from("notifications")
      .insert({
        user_id: driver.user_id,
        title: "Vehicle Assigned",
        message: `You have been assigned to vehicle ${vehicle.plate_number}`,
        type: "assignment",
      });

    if (notifyError) {
      // Notification failure doesn't block the main flow, just log it
      console.error("Failed to create notification:", notifyError.message);
    }

    return NextResponse.json({
      message: "Driver assigned successfully",
      vehicle: { ...vehicle, driver_id: driverId, status: "ACTIVE" },
      driver: { ...driver, status: "ACTIVE" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to assign driver";
    console.error("Error assigning driver:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DELETE - Unassign the driver from a vehicle
// ─────────────────────────────────────────────────────────────────────────────
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Authentication
    const auth = await verifyAuth(request);
    if (!auth.authenticated) {
      return NextResponse.json(
        { error: auth.error || "Unauthorized" },
        { status: auth.status || 401 }
      );
    }

    const { id } = await params;

    // 1. Query vehicle (must have driver_id)
    const { data: vehicle, error: vehicleError } = await supabase
      .from("vehicles")
      .select("id, plate_number, driver_id")
      .eq("id", id)
      .single<VehicleRow>();

    if (vehicleError || !vehicle) {
      return NextResponse.json(
        { error: "Vehicle not found" },
        { status: 404 }
      );
    }

    if (!vehicle.driver_id) {
      return NextResponse.json(
        { error: "No driver assigned to this vehicle" },
        { status: 400 }
      );
    }

    const driverId = vehicle.driver_id;

    // 2. Query driver (for notification)
    const { data: driver } = await supabase
      .from("drivers")
      .select("id, user_id, status")
      .eq("id", driverId)
      .single<DriverRow>();

    // 3. Update vehicle: driver_id = null
    const { error: updateVehicleError } = await supabase
      .from("vehicles")
      .update({ driver_id: null })
      .eq("id", id);

    if (updateVehicleError) {
      throw new Error(updateVehicleError.message);
    }

    // 4. Update driver: status = OFF_DUTY
    const { error: updateDriverError } = await supabase
      .from("drivers")
      .update({ status: "OFF_DUTY" })
      .eq("id", driverId);

    if (updateDriverError) {
      throw new Error(updateDriverError.message);
    }

    // 5. Create notification
    if (driver) {
      const { error: notifyError } = await supabase
        .from("notifications")
        .insert({
          user_id: driver.user_id,
          title: "Vehicle Unassigned",
          message: `You have been unassigned from vehicle ${vehicle.plate_number}`,
          type: "assignment",
        });

      if (notifyError) {
        console.error("Failed to create notification:", notifyError.message);
      }
    }

    return NextResponse.json({
      message: "Driver unassigned successfully",
      vehicle: { ...vehicle, driver_id: null },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to unassign driver";
    console.error("Error unassigning driver:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}