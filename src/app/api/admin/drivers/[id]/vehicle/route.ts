// src/app/api/admin/drivers/[id]/vehicle/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth, db } from "../../../../..//../lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";

// Auth result shape (matches verifyAuth's return)
interface AuthResult {
  authenticated: boolean;
  user?: {
    uid: string;
    email: string;
    name: string | null;
    role: string;
    phone: string | null;
    avatar: string | null;
  };
  error?: string;
  status?: number;
}

// Firestore document shapes
interface DriverDoc {
  id: string;
  userId: string;
  name?: string;
  email?: string;
  phone?: string;
  licenseNumber?: string;
  status?: string;
  assignedVehicleId?: string | null;
}

interface VehicleDoc {
  id: string;
  plateNumber: string;
  model: string;
  capacity: number;
  status: string;
  driverId?: string | null;
  images?: Array<{
    id: string;
    url: string;
    isPrimary?: boolean;
  }>;
}

interface UserDoc {
  name?: string;
  email?: string;
}

/** Fetch a driver doc along with its user sub-fields. Returns null if not found. */
async function getDriverWithUser(
  driverId: string
): Promise<{ driver: DriverDoc; user: UserDoc | null } | null> {
  const driverSnap = await db.collection("drivers").doc(driverId).get();
  if (!driverSnap.exists) return null;

  const driver = { id: driverSnap.id, ...driverSnap.data() } as DriverDoc;

  let user: UserDoc | null = null;
  if (driver.userId) {
    const userSnap = await db.collection("users").doc(driver.userId).get();
    if (userSnap.exists) {
      user = userSnap.data() as UserDoc;
    }
  }

  return { driver, user };
}

// ─────────────────────────────────────────────────────────────────────────────
// PUT - Assign or unassign a vehicle to a driver
// ─────────────────────────────────────────────────────────────────────────────
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    console.log(`📝 [DRIVER VEHICLE] Processing vehicle assignment for driver: ${id}`);

    // Verify authentication
    const auth = (await verifyAuth(request)) as AuthResult;
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { error: auth.error || "Unauthorized" },
        { status: auth.status || 401 }
      );
    }

    // Admin-only
    if (auth.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    // Body
    const body = (await request.json()) as { vehicleId?: string | null };
    const { vehicleId } = body;

    console.log(
      `Vehicle ID to assign: ${vehicleId === null ? "null (unassign)" : vehicleId}`
    );

    // Load driver
    const driverResult = await getDriverWithUser(id);
    if (!driverResult) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }
    const { driver, user } = driverResult;

    // ─── UNASSIGN ───────────────────────────────────────────────────────────
    if (vehicleId === null || vehicleId === undefined) {
      const currentVehicleId = driver.assignedVehicleId;

      if (!currentVehicleId) {
        return NextResponse.json(
          { error: "Driver does not have a vehicle assigned" },
          { status: 400 }
        );
      }

      // Clear both sides atomically
      const batch = db.batch();
      batch.update(db.collection("drivers").doc(id), {
        assignedVehicleId: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      batch.update(db.collection("vehicles").doc(currentVehicleId), {
        driverId: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      await batch.commit();

      console.log(
        `✅ Vehicle unassigned from driver: ${user?.name ?? driver.name ?? id}`
      );

      return NextResponse.json({
        success: true,
        message: "Vehicle unassigned successfully",
        driver: { ...driver, assignedVehicleId: null },
      });
    }

    // ─── ASSIGN ─────────────────────────────────────────────────────────────
    // Load vehicle
    const vehicleSnap = await db.collection("vehicles").doc(vehicleId).get();
    if (!vehicleSnap.exists) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }
    const vehicle = { id: vehicleSnap.id, ...vehicleSnap.data() } as VehicleDoc;

    // Already assigned to someone else?
    if (vehicle.driverId && vehicle.driverId !== id) {
      const otherDriverResult = await getDriverWithUser(vehicle.driverId);
      const otherName =
        otherDriverResult?.user?.name ||
        otherDriverResult?.driver.name ||
        "another driver";
      return NextResponse.json(
        {
          error: "Vehicle is already assigned to another driver",
          assignedTo: otherName,
        },
        { status: 400 }
      );
    }

    // Already assigned to this driver — idempotent success
    if (vehicle.driverId === id && driver.assignedVehicleId === vehicleId) {
      return NextResponse.json({
        success: true,
        message: "Vehicle already assigned to this driver",
        driver,
        vehicle,
      });
    }

    // Perform the swap in a single batch
    const batch = db.batch();

    // If the driver currently has a different vehicle, clear it
    if (driver.assignedVehicleId && driver.assignedVehicleId !== vehicleId) {
      batch.update(db.collection("vehicles").doc(driver.assignedVehicleId), {
        driverId: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    // Link the new vehicle to the driver on both sides
    batch.update(db.collection("drivers").doc(id), {
      assignedVehicleId: vehicleId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.update(db.collection("vehicles").doc(vehicleId), {
      driverId: id,
      updatedAt: FieldValue.serverTimestamp(),
    });

    await batch.commit();

    console.log(
      `✅ Vehicle ${vehicle.plateNumber} assigned to driver: ${
        user?.name ?? driver.name ?? id
      }`
    );

    return NextResponse.json({
      success: true,
      message: "Vehicle assigned successfully",
      driver: { ...driver, assignedVehicleId: vehicleId },
      vehicle: { ...vehicle, driverId: id },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to assign vehicle";
    console.error("❌ Error assigning vehicle to driver:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET - Get current assigned vehicle for a driver
// ─────────────────────────────────────────────────────────────────────────────
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Verify authentication
    const auth = (await verifyAuth(request)) as AuthResult;
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { error: auth.error || "Unauthorized" },
        { status: auth.status || 401 }
      );
    }

    // Load driver
    const driverResult = await getDriverWithUser(id);
    if (!driverResult) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }
    const { driver, user } = driverResult;

    // Load assigned vehicle (if any), and its primary image
    let vehicle: (VehicleDoc & { primaryImage?: string | null }) | null = null;
    if (driver.assignedVehicleId) {
      const vehicleSnap = await db
        .collection("vehicles")
        .doc(driver.assignedVehicleId)
        .get();

      if (vehicleSnap.exists) {
        const v = { id: vehicleSnap.id, ...vehicleSnap.data() } as VehicleDoc;
        const primary = v.images?.find((img) => img.isPrimary) ?? v.images?.[0];
        vehicle = { ...v, primaryImage: primary?.url ?? null };
      }
    }

    return NextResponse.json({
      success: true,
      driver: {
        id: driver.id,
        name: user?.name ?? driver.name ?? null,
        email: user?.email ?? driver.email ?? null,
      },
      vehicle,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch vehicle";
    console.error("❌ Error fetching driver vehicle:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}