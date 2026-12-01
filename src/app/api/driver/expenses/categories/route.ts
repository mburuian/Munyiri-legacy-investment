// src/app/api/driver/expenses/categories/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { data } = await supabaseAdmin
    .from('expense_categories')
    .select('id, name, requires_receipt, spending_limit, is_active')
    .order('name', { ascending: true });

  return NextResponse.json({ categories: data ?? [] });
}