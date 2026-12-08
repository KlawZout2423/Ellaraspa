import type { Service } from "./types";

/**
 * What the one-click switch on Services & prices shows.
 * "Any active" means the button offers to switch everything off, which is the
 * common case; only when nothing is active does it offer to bring them back.
 */
export function servicesSwitchState(services: Pick<Service, "active">[]): {
  anyActive: boolean;
  label: "Switch all off" | "Switch all on";
  status: string;
} {
  const total = services.length;
  const activeCount = services.filter((s) => s.active).length;
  const anyActive = activeCount > 0;

  const status =
    total === 0
      ? "No treatments yet."
      : anyActive
        ? activeCount === total
          ? `All ${total} treatments are bookable on the website.`
          : `${activeCount} of ${total} treatments are bookable on the website.`
        : "All treatments are switched off. Guests cannot book online until you switch them back on.";

  return { anyActive, label: anyActive ? "Switch all off" : "Switch all on", status };
}
