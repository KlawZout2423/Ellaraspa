import type { PaymentStatus } from "./payment";
import type { BookingStatus } from "./types";

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  none: "Pay at spa",
  pending: "Awaiting payment",
  paid: "Paid",
  failed: "Payment failed",
  expired: "Expired",
  refunded: "Refunded",
  anomaly: "Needs review",
};

export const PAYMENT_STYLE: Record<PaymentStatus, string> = {
  none: "bg-stone-100 text-stone-600 ring-stone-400/30",
  pending: "bg-amber-100 text-amber-900 ring-amber-600/30 font-medium",
  paid: "bg-forest-100 text-forest-800 ring-forest-700/20",
  failed: "bg-red-50 text-red-700 ring-red-600/20",
  expired: "bg-stone-100 text-stone-500 ring-stone-400/30",
  refunded: "bg-gold-100 text-gold-800 ring-gold-600/30",
  anomaly: "bg-red-100 text-red-800 ring-red-600/40 font-semibold",
};

/**
 * `payment_status = 'none'` means "pay at spa" only when payment is not required.
 * An online booking that has not started checkout yet must not borrow that promise.
 */
export function paymentLabel(status: PaymentStatus, paymentRequired: boolean): string {
  if (status === "none") {
    return paymentRequired ? "Payment not started" : PAYMENT_LABEL.none;
  }
  return PAYMENT_LABEL[status];
}

export function paymentStyle(status: PaymentStatus, paymentRequired: boolean): string {
  if (status === "none") {
    return paymentRequired
      ? "bg-amber-50 text-amber-900 ring-amber-600/30"
      : PAYMENT_STYLE.none;
  }
  return PAYMENT_STYLE[status];
}

export function formatMoney(amount: number, currency: string): string {
  const locale = currency === "GHS" ? "en-GH" : currency === "NGN" ? "en-NG" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export const ASK_FOR_PRICE = "Ask for price";

/** A price for customers. Services the owner hasn't priced yet show as an enquiry. */
export function formatPrice(amount: number, currency: string): string {
  return amount > 0 ? formatMoney(amount, currency) : ASK_FOR_PRICE;
}

/** A therapist's name, marked when they've been switched off. */
export function therapistLabel(t: { full_name: string; active: boolean }): string {
  return t.active ? t.full_name : `${t.full_name} (switched off)`;
}

/** Where a booking takes place, for staff. */
export function bedLabel(room: number, capacity: number): string {
  return capacity === 1 ? "Private room" : `Bed ${room}`;
}

export const STATUS_LABEL: Record<BookingStatus, string> = {
  confirmed: "Confirmed",
  arrived: "Arrived",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export const STATUS_STYLE: Record<BookingStatus, string> = {
  confirmed: "bg-forest-100 text-forest-800 ring-forest-700/20",
  arrived: "bg-amber-100 text-amber-900 ring-amber-600/30 font-medium",
  completed: "bg-gold-100 text-gold-800 ring-gold-600/30",
  cancelled: "bg-stone-100 text-stone-500 ring-stone-400/30 line-through",
  no_show: "bg-red-50 text-red-700 ring-red-600/20",
};

const ERRORS: Record<string, string> = {
  SLOT_FULL: "Sorry, that time has just been booked. Please choose another time.",
  SLOT_IN_PAST: "That time has already passed. Please choose a later time.",
  SLOT_OUTSIDE_HOURS: "That time is outside our opening hours.",
  SLOT_TOO_FAR: "That date is too far ahead to book yet.",
  SLOT_INVALID: "Please choose one of the available times.",
  SERVICE_UNAVAILABLE: "That service is no longer available. Please choose another.",
  INVALID_DETAILS: "Please check your name, phone number and email.",
  TOO_MANY_BOOKINGS:
    "This phone number already has several upcoming bookings. Please call us to book more.",
  BOOKING_CANCELLED: "A cancelled booking can't be reopened. Create a new booking instead.",
  BOOKING_NOT_ACTIVE: "Only confirmed bookings can be rescheduled.",
  BOOKING_NOT_FOUND: "Booking not found.",
  TERMS_REQUIRED: "Please agree to the Terms & Conditions to continue.",
  LAST_OWNER:"The spa needs at least one active owner.",
  NOT_ALLOWED: "You don't have permission to do that.",
  FEEDBACK_NOT_OPEN: "You can leave feedback once your visit is complete.",
  FEEDBACK_EXISTS: "Thank you, we already have your feedback for this visit.",
  REQUEST_EXISTS: "We already have a request for this booking. The spa will contact you soon.",
  REQUEST_NOT_OPEN: "This booking can no longer be changed online. Please call us.",
  REQUEST_INVALID: "Please choose whether to cancel or change your booking.",
  HUBTEL_NOT_CONFIGURED: "Online payment isn't set up yet. Please call us to book.",
  PAYMENT_NOT_AVAILABLE: "This booking doesn't need online payment.",
  PAYMENT_WINDOW_CLOSED: "The payment time has passed. Please book again.",
  PAYMENT_START_FAILED: "Couldn't start payment. Please try again.",
  PAYMENT_NOT_FOUND: "Booking not found.",
  PAYMENT_ALREADY_STARTED: "Payment is already in progress. Please check its status before paying again.",
  PAYMENT_PRICE_INVALID: "Please call us to book this treatment.",
  REFUND_FAILED: "Hubtel couldn't process the refund. Nothing was changed. Please try again.",
  THERAPIST_BUSY: "That therapist already has a guest at this time.",
  THERAPIST_REQUIRED: "Choose the therapist first.",
  THERAPIST_INACTIVE: "That therapist has been switched off.",
  THERAPIST_LOCKED: "Only the owner can change the therapist on a finished session.",
  THERAPIST_NAME_INVALID: "Enter the therapist's name (2 to 100 characters).",
  THERAPIST_SWITCHED_OFF:
    "A therapist with that name has been switched off. The owner can switch them back on under Staff.",
  CHECKIN_NOT_ALLOWED: "Only confirmed bookings can be checked in.",
  SESSION_LOCKED: "Only the owner can reopen a finished session.",
  therapists_name_uniq: "There's already a therapist with that name.",
  // Undoing a no-show whose therapist has since taken another guest at that hour.
  bookings_therapist_hour_uniq:
    "That therapist now has another guest at this time. Choose someone else, then try again.",
  DISCOUNT_CODE_REQUIRED: "Please enter a corporate code.",
  DISCOUNT_INVALID: "That corporate code isn't valid or is no longer active.",
  DISCOUNT_EXPIRED: "That corporate code has expired.",
  DISCOUNT_LIMIT_REACHED: "This corporate offer has reached its redemption limit.",
  DISCOUNT_ALREADY_USED: "This corporate code has already been used with this phone number.",
  DISCOUNT_ZERO_OR_NEGATIVE: "This discount can't be applied to this treatment.",
  corporate_offers_code_uniq: "There's already a corporate offer with that code.",
};

const ERROR_CODES = Object.keys(ERRORS).sort((a, b) => b.length - a.length);

export const STAFF_KEY_ERROR =
  "New accounts can't be created because SUPABASE_SERVICE_ROLE_KEY is missing or wrong on this site. Correct it in the hosting settings and redeploy.";

/** Turn a failed attempt to create a staff login into a message the owner can act on. */
export function staffAccountError(error: { status?: number; code?: string; message?: string }): string {
  const message = error.message ?? "";
  if (error.status === 401 || error.status === 403) return STAFF_KEY_ERROR;
  if (error.code === "email_exists" || /already/i.test(message)) {
    return "An account with this email already exists. If they're on the staff list as Deactivated, choose Reactivate instead.";
  }
  if (error.code === "weak_password" && message) return message;
  if (message.includes("fetch failed")) {
    return "Network hiccup reaching the server. Please try again in a moment.";
  }
  return "Could not create the account. Please try again.";
}

/** Turn a database error into a message a person can act on. */
export function friendlyError(error: { message?: string } | null | undefined): string {
  const message = error?.message ?? "";
  // Longest first, so CHECKIN_NOT_ALLOWED isn't read as NOT_ALLOWED.
  for (const code of ERROR_CODES) {
    if (message.includes(code)) return ERRORS[code];
  }
  if (message.includes("fetch failed")) {
    return "Network hiccup reaching the server. Please try again in a moment.";
  }
  if (message) {
    console.warn("Unexpected database error:", message);
  }
  return "Something went wrong. Please try again.";
}
