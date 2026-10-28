import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "./supabase/server";
import type { StaffRole } from "./types";

export type Staff = { id: string; email: string; fullName: string; role: StaffRole };

/** The signed-in, active staff member, or null. Memoised per request. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("full_name, role, active")
    .eq("id", user.id)
    .maybeSingle();
  if (!data?.active) return null;

  return { id: user.id, email: user.email ?? "", fullName: data.full_name, role: data.role };
});

export async function requireStaff(): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  return staff;
}

export async function requireOwner(): Promise<Staff> {
  const staff = await requireStaff();
  if (staff.role !== "owner") redirect("/dashboard");
  return staff;
}
