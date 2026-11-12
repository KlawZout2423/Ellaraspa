import { z } from "zod";

/** What the owner may change about another staff member from the Staff page. */
export const staffChangeSchema = z
  .object({
    role: z.enum(["owner", "receptionist"]).optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((c) => c.role !== undefined || c.active !== undefined, "Nothing to change.");

export type StaffChange = z.infer<typeof staffChangeSchema>;

/** Asked before a role change, because the dropdown saves as soon as it changes. */
export function roleChangePrompt(name: string, role: "owner" | "receptionist"): string {
  return role === "owner"
    ? `Make ${name} an owner? Owners can change prices, staff and settings.`
    : `Make ${name} a receptionist? They'll no longer be able to change prices, staff or settings.`;
}

/** Asked before switching a therapist off. Their upcoming sessions are freed for someone else. */
export function switchOffPrompt(name: string, upcoming: number): string {
  const base = `Switch off ${name}? They'll disappear from the picker. Past sessions keep their name.`;
  if (upcoming === 0) return base;
  const sessions = upcoming === 1 ? "1 upcoming session" : `${upcoming} upcoming sessions`;
  return `${base} Their ${sessions} will show "No therapist", so reception can choose someone else.`;
}
