import { isPlaceholderService } from "./brand.ts";
import { isValidGhanaPhone } from "./phone.ts";

export type Step = 1 | 2 | 3;

type Details = { name: string; phone: string; agreed: boolean };

/** `/book?service=<id>` skips the treatment screen, but only for a real treatment that can be booked online. */
export function startingStep(serviceId: string, services: readonly { id: string }[]): 1 | 2 {
  return services.some((s) => s.id === serviceId) && !isPlaceholderService(serviceId) ? 2 : 1;
}

export function canConfirm({ name, phone, agreed }: Details): boolean {
  return name.trim().length >= 2 && isValidGhanaPhone(phone) && agreed;
}

/** What is still missing before Confirm works, in the order a guest fills it in. */
export function confirmHint({ name, phone, agreed }: Details): string {
  if (name.trim().length < 2) return "Add your name";
  if (!phone.trim()) return "Add your phone number";
  if (!isValidGhanaPhone(phone)) return "Enter a valid Ghanaian phone number (e.g. 024 123 4567)";
  return agreed ? "" : "Tick the box to continue";
}

/** The screen to show: never one whose treatment or time has gone (a slot filled up, or Back/Forward). */
export function usableStep(step: Step, have: { serviceId: string; startAt: string }): Step {
  if (step !== 1 && !have.serviceId) return 1;
  if (step === 3 && !have.startAt) return 2;
  return step;
}
