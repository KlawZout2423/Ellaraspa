import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";
import type { Profile, Therapist } from "@/lib/types";
import { AddStaffForm, StaffRowControls } from "./staff-controls";
import { AddTherapistForm, TherapistRowControls } from "./therapist-controls";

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
  const [{ data, error }, { data: therapistData, error: therapistError }, { data: upcomingData }, settings] = await Promise.all([
    supabase.from("profiles").select("*").order("active", { ascending: false }).order("full_name"),
    supabase
      .from("therapists")
      .select("*")
      .order("active", { ascending: false })
      .order("sort_order")
      .order("full_name"),
    // Sessions a therapist would be taken off if switched off now (same rule as the database).
    supabase
      .from("bookings")
      .select("therapist_id")
      .eq("status", "confirmed")
      .gt("end_at", new Date().toISOString())
      .not("therapist_id", "is", null),
    getSettings(),
  ]);
  if (error) throw new Error(error.message);
  if (therapistError) throw new Error(therapistError.message);
  const staff = (data ?? []) as Profile[];
  const therapists = (therapistData ?? []) as Therapist[];
  const staffName = new Map(staff.map((p) => [p.id, p.full_name]));
  const upcoming = new Map<string, number>();
  for (const { therapist_id } of upcomingData ?? []) {
    upcoming.set(therapist_id, (upcoming.get(therapist_id) ?? 0) + 1);
  }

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
      <section className="card">
        <div className="px-6 pt-6 pb-4">
          <h2 className="font-display text-xl text-forest-900">Therapists</h2>
          <p className="mt-1 text-sm text-stone-500">
            Therapists don&apos;t sign in. Reception chooses who does each session, and can add a new name while
            doing it.
          </p>
        </div>
        {therapists.length > 0 && (
          <div className="divide-y divide-cream-200 border-y border-cream-200">
            {therapists.map((t) => {
              const addedBy = t.created_by ? staffName.get(t.created_by) : undefined;
              const added = formatDate(t.created_at, settings.timezone, "short");
              return (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                  <div className={t.active ? "" : "opacity-60"}>
                    <p className="font-medium text-forest-900">
                      {t.full_name}
                      {!t.active && <span className="ml-2 text-xs text-stone-500">Switched off</span>}
                    </p>
                    <p className="text-sm text-stone-500">{addedBy ? `Added by ${addedBy} · ${added}` : `Added ${added}`}</p>
                  </div>
                  <TherapistRowControls key={t.full_name} therapist={t} upcoming={upcoming.get(t.id) ?? 0} />
                </div>
              );
            })}
          </div>
        )}
        <div className="p-6">
          <AddTherapistForm />
        </div>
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
