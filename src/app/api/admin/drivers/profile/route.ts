// src/app/api/driver/profile/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "../../../../../lib/firebase/admin";
import { createClient } from "@supabase/supabase-js";

// ⚠️ Replace with your admin client import if you have one
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

// Constants
const RECENT_ITEMS_LIMIT = 10;
const TRIPS_LIMIT = 30;
const CACHE_TTL = 30 * 1000; // 30 seconds

// ─── Row types (column names assume snake_case; adjust to match your DB) ──────
interface UserRow {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  avatar: string | null;
}

interface DriverRow {
  id: string;
  user_id: string;
  license_number: string;
  status: string;
}

interface VehicleRow {
  id: string;
  plate_number: string;
  model: string;
  capacity: number;
  status: string;
}

interface TripRow {
  id: string;
  start_time: string;
  end_time: string | null;
  start_location: string | null;
  end_location: string | null;
  distance_km: number | null;
  fare: number | null;
  status: string;
  vehicle_id: string | null;
  driver_id: string | null;
}

interface IncomeLogRow {
  id: string;
  date: string;
  amount: number;
  type: string;
  description: string | null;
  trip_start: string | null;
  trip_end: string | null;
  distance_km: number | null;
  driver_id: string | null;
}

interface ExpenseRow {
  id: string;
  date: string;
  amount: number;
  category: string;
  description: string | null;
  approved: boolean;
  driver_id: string | null;
}

interface AlertRow {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  due_date: string | null;
  type: string;
  resolved: boolean;
  driver_id: string | null;
}

interface PerformanceMetricRow {
  total_income: number | null;
  total_expenses: number | null;
  net_profit: number | null;
  fuel_efficiency: number | null;
  rating: number | null;
  date: string;
  driver_id: string | null;
}

interface DriverStats {
  todayEarnings: number;
  todayTrips: number;
  weekEarnings: number;
  monthEarnings: number;
  totalTrips: number;
  fuelLogged: number;
  rating: number;
  rank: number;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  fuelEfficiency: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const getDateRanges = () => {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);
  weekAgo.setHours(0, 0, 0, 0);

  const monthAgo = new Date(now);
  monthAgo.setMonth(now.getMonth() - 1);
  monthAgo.setHours(0, 0, 0, 0);

  return { today, weekAgo, monthAgo };
};

const calculateFuelLogged = (expenses: ExpenseRow[]): number => {
  const fuelExpenses = expenses.filter((exp) => exp.category === "FUEL");
  const totalFuelCost = fuelExpenses.reduce((sum, exp) => sum + exp.amount, 0);
  return totalFuelCost / 150; // KES 150/liter estimate
};

async function calculateDriverRank(driverId: string): Promise<number> {
  // 1. Get all ACTIVE drivers
  const { data: drivers } = await supabase
    .from("drivers")
    .select("id")
    .eq("status", "ACTIVE");

  if (!drivers || drivers.length === 0) return 1;

  // 2. For each, get their latest performance metric's total_income
  const driverIds = (drivers as Array<{ id: string }>).map((d) => d.id);

  const { data: metrics } = await supabase
    .from("performance_metrics")
    .select("driver_id, total_income, date")
    .in("driver_id", driverIds)
    .order("date", { ascending: false });

  if (!metrics || metrics.length === 0) return 1;

  // Keep first (latest) metric per driver
  const latestByDriver = new Map<string, number>();
  for (const m of metrics as Array<{ driver_id: string | null; total_income: number | null }>) {
    if (m.driver_id && !latestByDriver.has(m.driver_id)) {
      latestByDriver.set(m.driver_id, m.total_income || 0);
    }
  }

  const ranked = driverIds
    .map((id) => ({ id, totalRevenue: latestByDriver.get(id) ?? 0 }))
    .sort((a, b) => b.totalRevenue - a.totalRevenue);

  const idx = ranked.findIndex((d) => d.id === driverId);
  return idx >= 0 ? idx + 1 : ranked.length;
}

// ─── GET /api/driver/profile ────────────────────────────────────────────────
export async function GET(request: NextRequest) {
  const startTime = Date.now();

  try {
    console.log("🚀 Driver Profile API Called");

    // Verify authentication
    const auth = await verifyAuth(request);
    if (!auth.authenticated) {
      console.log("❌ Authentication failed:", auth.error);
      return NextResponse.json(
        { error: auth.error || "Unauthorized" },
        { status: auth.status || 401 }
      );
    }

    const userEmail = auth.user?.email;
    if (!userEmail) {
      return NextResponse.json(
        { error: "User email not found in token" },
        { status: 401 }
      );
    }
    console.log("✅ Token verified for email:", userEmail);

    // 1. Find user by email
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id, name, email, phone, avatar")
      .eq("email", userEmail)
      .single<UserRow>();

    if (userError || !user) {
      console.log("❌ User not found for email:", userEmail);
      return NextResponse.json(
        { error: "User not found in database" },
        { status: 404 }
      );
    }
    console.log("✅ User found:", user.id);

    // 2. Find driver by user_id
    const { data: driver, error: driverError } = await supabase
      .from("drivers")
      .select("id, user_id, license_number, status")
      .eq("user_id", user.id)
      .single<DriverRow>();

    if (driverError || !driver) {
      console.log("❌ Driver profile not found for user:", user.id);
      return NextResponse.json(
        { error: "Driver profile not found" },
        { status: 404 }
      );
    }
    console.log("✅ Driver profile found:", driver.id);

    // 3. Parallel fetch of everything else
    const [
      vehicleResult,
      tripsResult,
      incomeLogsResult,
      expensesResult,
      alertsResult,
      metricsResult,
    ] = await Promise.all([
      // Assigned vehicle (via vehicles.driver_id)
      supabase
        .from("vehicles")
        .select("id, plate_number, model, capacity, status")
        .eq("driver_id", driver.id)
        .maybeSingle<VehicleRow>(),

      // Recent trips (filter to vehicle's trips, limited, completed/in-progress)
      supabase
        .from("trips")
        .select(
          "id, start_time, end_time, start_location, end_location, distance_km, fare, status, vehicle_id, driver_id"
        )
        .eq("driver_id", driver.id)
        .in("status", ["COMPLETED", "IN_PROGRESS"])
        .order("start_time", { ascending: false })
        .limit(TRIPS_LIMIT),

      // Recent income logs
      supabase
        .from("income_logs")
        .select("id, date, amount, type, description, trip_start, trip_end, distance_km, driver_id")
        .eq("driver_id", driver.id)
        .order("date", { ascending: false })
        .limit(RECENT_ITEMS_LIMIT),

      // Recent approved expenses
      supabase
        .from("expenses")
        .select("id, date, amount, category, description, approved, driver_id")
        .eq("driver_id", driver.id)
        .eq("approved", true)
        .order("date", { ascending: false })
        .limit(RECENT_ITEMS_LIMIT),

      // Unresolved alerts
      supabase
        .from("alerts")
        .select("id, title, description, severity, due_date, type, resolved, driver_id")
        .eq("driver_id", driver.id)
        .eq("resolved", false)
        .order("severity", { ascending: false })
        .limit(5),

      // Latest performance metric
      supabase
        .from("performance_metrics")
        .select("total_income, total_expenses, net_profit, fuel_efficiency, rating, date, driver_id")
        .eq("driver_id", driver.id)
        .order("date", { ascending: false })
        .limit(1),
    ]);

    const vehicle = vehicleResult.data;
    const trips: TripRow[] = (tripsResult.data as TripRow[] | null) || [];
    const incomeLogs: IncomeLogRow[] = (incomeLogsResult.data as IncomeLogRow[] | null) || [];
    const expenses: ExpenseRow[] = (expensesResult.data as ExpenseRow[] | null) || [];
    const alerts: AlertRow[] = (alertsResult.data as AlertRow[] | null) || [];
    const metricsList: PerformanceMetricRow[] = (metricsResult.data as PerformanceMetricRow[] | null) || [];
    const latestMetrics = metricsList[0];

    // 4. Compute stats
    const { today, weekAgo, monthAgo } = getDateRanges();

    const tripsCompleted = trips.filter((trip) => trip.status === "COMPLETED");

    const todayIncome = incomeLogs
      .filter((log) => new Date(log.date) >= today)
      .reduce((sum, log) => sum + log.amount, 0);

    const todayTrips = trips.filter(
      (trip) => new Date(trip.start_time) >= today && trip.status === "COMPLETED"
    ).length;

    const weekIncome = incomeLogs
      .filter((log) => new Date(log.date) >= weekAgo)
      .reduce((sum, log) => sum + log.amount, 0);

    const monthIncome = incomeLogs
      .filter((log) => new Date(log.date) >= monthAgo)
      .reduce((sum, log) => sum + log.amount, 0);

    const fuelLogged = calculateFuelLogged(expenses);

    // Rank (safe fallback if it fails)
    let rank = 0;
    try {
      rank = await calculateDriverRank(driver.id);
    } catch (rankErr) {
      console.error("Rank calculation failed:", rankErr);
    }

    const stats: DriverStats = {
      todayEarnings: todayIncome,
      todayTrips,
      weekEarnings: weekIncome,
      monthEarnings: monthIncome,
      totalTrips: tripsCompleted.length,
      fuelLogged,
      rating: latestMetrics?.rating || 0,
      rank,
      totalIncome: latestMetrics?.total_income || 0,
      totalExpenses: latestMetrics?.total_expenses || 0,
      netProfit: latestMetrics?.net_profit || 0,
      fuelEfficiency: latestMetrics?.fuel_efficiency || 0,
    };

    // 5. Build response
    const response = {
      success: true,
      driver: {
        id: driver.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        avatar: user.avatar,
        licenseNumber: driver.license_number,
        status: driver.status.toLowerCase(),
      },
      vehicle: vehicle
        ? {
            id: vehicle.id,
            plateNumber: vehicle.plate_number,
            model: vehicle.model,
            capacity: vehicle.capacity,
            status: vehicle.status.toLowerCase(),
            photos: [],
            totalTrips: trips.filter((t) => t.vehicle_id === vehicle.id).length,
            completedTrips: trips.filter(
              (t) => t.vehicle_id === vehicle.id && t.status === "COMPLETED"
            ).length,
            totalDistance: trips
              .filter((t) => t.vehicle_id === vehicle.id)
              .reduce((sum, t) => sum + (t.distance_km || 0), 0),
            totalEarnings: trips
              .filter((t) => t.vehicle_id === vehicle.id)
              .reduce((sum, t) => sum + (t.fare || 0), 0),
          }
        : null,
      stats,
      recentTrips: trips.slice(0, RECENT_ITEMS_LIMIT).map((trip) => ({
        id: trip.id,
        date: trip.start_time.split("T")[0],
        startTime: new Date(trip.start_time).toLocaleTimeString(),
        endTime: trip.end_time
          ? new Date(trip.end_time).toLocaleTimeString()
          : "In Progress",
        from: trip.start_location || "Unknown",
        to: trip.end_location || "Unknown",
        distance: trip.distance_km || 0,
        earnings: trip.fare || 0,
        status: trip.status.toLowerCase(),
        fuelUsed: trip.distance_km ? (trip.distance_km / 8).toFixed(1) : "0",
      })),
      recentIncome: incomeLogs.map((log) => ({
        id: log.id,
        date: log.date.split("T")[0],
        amount: log.amount,
        type: log.type.toLowerCase(),
        description: log.description || log.type,
        tripStart: log.trip_start
          ? new Date(log.trip_start).toLocaleTimeString()
          : undefined,
        tripEnd: log.trip_end
          ? new Date(log.trip_end).toLocaleTimeString()
          : undefined,
        distance: log.distance_km,
      })),
      recentExpenses: expenses.map((exp) => ({
        id: exp.id,
        type: exp.category.toLowerCase(),
        amount: exp.amount,
        date: exp.date.split("T")[0],
        description: exp.description,
        status: exp.approved ? "approved" : "pending",
      })),
      alerts: alerts.map((alert) => ({
        id: alert.id,
        title: alert.title,
        description: alert.description,
        severity: alert.severity.toLowerCase(),
        dueDate: alert.due_date ? alert.due_date.split("T")[0] : undefined,
        type: alert.type.toLowerCase(),
      })),
      meta: {
        responseTime: Date.now() - startTime,
      },
    };

    console.log(`✅ Profile API completed in ${Date.now() - startTime}ms`);

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": `private, max-age=${CACHE_TTL / 1000}, stale-while-revalidate=${
          (CACHE_TTL / 1000) * 2
        }`,
        "X-Response-Time": `${Date.now() - startTime}ms`,
      },
    });
  } catch (err: unknown) {
    console.error("❌ Error in driver profile API:");
    if (err instanceof Error) {
      console.error("   └─ Message:", err.message);
      console.error("   └─ Stack:", err.stack);
      return NextResponse.json(
        { error: err.message || "Failed to fetch driver profile" },
        { status: 500 }
      );
    }
    console.error("   └─ Unknown error:", err);
    return NextResponse.json(
      { error: "Failed to fetch driver profile" },
      { status: 500 }
    );
  }
}