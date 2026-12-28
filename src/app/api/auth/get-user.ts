// src/lib/auth/get-user.ts
import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

// ⚠️ If you already have a shared admin client, replace this block with:
//    import { supabaseAdmin as supabase } from "@/lib/supabase/admin";
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);

export interface RequestUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  phone: string | null;
  avatar: string | null;
}

interface UserRow {
  id: string;
  email: string;
  name: string | null;
  role: string;
  phone: string | null;
  avatar: string | null;
}

interface DriverRow {
  id: string;
  user_id: string;
  license_number: string | null;
  status: string | null;
  assigned_vehicle_id: string | null;
}

interface PerformanceMetricRow {
  total_income: number | null;
  total_expenses: number | null;
  net_profit: number | null;
  fuel_efficiency: number | null;
  rating: number | null;
  date: string;
}

export interface DriverProfile extends DriverRow {
  performance_metrics: PerformanceMetricRow[];
}

export interface DriverRequestUser extends RequestUser {
  driver: DriverProfile;
}

// ─────────────────────────────────────────────────────────────────────────────
// getUserFromRequest
// ─────────────────────────────────────────────────────────────────────────────
export async function getUserFromRequest(
  request: NextRequest
): Promise<RequestUser | null> {
  try {
    // Get user info from headers (set by middleware)
    const userId = request.headers.get("x-user-id");
    const userEmail = request.headers.get("x-user-email");
    const userRole = request.headers.get("x-user-role");
    const userName = request.headers.get("x-user-name");

    if (!userId || !userEmail) {
      return null;
    }

    // For development with mock users
    if (userId === "dev-user-id") {
      return {
        id: userId,
        email: userEmail,
        name: userName || "Development User",
        role: userRole || "ADMIN",
        phone: null,
        avatar: null,
      };
    }

    // Fetch fresh user data from Supabase
    const { data: dbUser, error } = await supabase
      .from("users")
      .select("id, email, name, role, phone, avatar")
      .eq("id", userId)
      .single<UserRow>();

    if (!error && dbUser) {
      return {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
        phone: dbUser.phone,
        avatar: dbUser.avatar,
      };
    }

    // Fallback to header data
    return {
      id: userId,
      email: userEmail,
      name: userName,
      role: userRole || "DRIVER",
      phone: null,
      avatar: null,
    };
  } catch (err) {
    console.error("❌ Error getting user from request:", err);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// getDriverFromRequest
// ─────────────────────────────────────────────────────────────────────────────
export async function getDriverFromRequest(
  request: NextRequest
): Promise<DriverRequestUser | RequestUser | null> {
  const user = await getUserFromRequest(request);

  if (!user) {
    return null;
  }

  // If it's a driver, get their driver profile
  if (user.role === "DRIVER") {
    const { data: driver, error: driverError } = await supabase
      .from("drivers")
      .select(
        "id, user_id, license_number, status, assigned_vehicle_id"
      )
      .eq("user_id", user.id)
      .maybeSingle<DriverRow>();

    if (!driverError && driver) {
      // Fetch the latest performance metric separately
      const { data: metrics } = await supabase
        .from("performance_metrics")
        .select(
          "total_income, total_expenses, net_profit, fuel_efficiency, rating, date"
        )
        .eq("driver_id", driver.id)
        .order("date", { ascending: false })
        .limit(1);

      const performanceMetrics: PerformanceMetricRow[] =
        (metrics as PerformanceMetricRow[] | null) ?? [];

      return {
        ...user,
        driver: {
          ...driver,
          performance_metrics: performanceMetrics,
        },
      };
    }
  }

  return user;
}