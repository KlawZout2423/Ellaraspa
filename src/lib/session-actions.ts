import type { BookingStatus } from "./types.ts";

/**
 * Which no-show and move actions a booking page offers. The database enforces the same
 * rules: only the owner may undo a no-show, and any confirmed booking may be moved.
 */
export function sessionActions(status: BookingStatus, { started, isOwner }: { started: boolean; isOwner: boolean }) {
  const noShow = status === "no_show";
  return {
    markNoShow: status === "confirmed" && started,
    undoNoShow: noShow && isOwner,
    noShowNote: noShow && !isOwner ? "Marked as a no-show by mistake? Only the owner can undo it." : null,
    // A guest running late can be moved to a later hour, even after their time has started.
    reschedule: status === "confirmed",
  };
}
