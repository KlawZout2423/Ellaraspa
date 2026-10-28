import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { AddStaffForm, StaffRowControls } from "./staff-controls";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return (
    <>
      <PageHeader
        title="Staff"
        description="Receptionists manage bookings. Owners can also change services, prices, staff and settings."
      />
      <div className="space-y-6 p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <StaffList />
        </Reveal>
      </div>
    </>
  );
}

async function StaffList() {
  const me = await requireOwner();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("active", { ascending: false })
    .order("full_name");
  if (error) throw new Error(error.message);
  const staff = (data ?? []) as Profile[];

  return (
    <>
      <section className="card divide-y divide-cream-200">
        {staff.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div className={p.active ? "" : "opacity-60"}>
              <p className="font-medium text-forest-900">
                {p.full_name}
                {p.id === me.id && <span className="ml-2 text-xs text-stone-400">(you)</span>}
                {!p.active && <span className="ml-2 text-xs text-stone-500">Deactivated</span>}
              </p>
              <p className="text-sm text-stone-500">
                {p.email} · <span className="capitalize">{p.role}</span>
              </p>
            </div>
            {p.id !== me.id && <StaffRowControls profile={p} />}
          </div>
        ))}
      </section>
      <section className="card p-6">
        <h2 className="font-display text-xl text-forest-900">Add a staff member</h2>
        <p className="mt-1 mb-4 text-sm text-stone-500">
          Share the temporary password with them in person; they sign in at /login.
        </p>
        <AddStaffForm />
      </section>
    </>
  );
}
