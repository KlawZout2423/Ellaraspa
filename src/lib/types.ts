export type StaffRole = "owner" | "receptionist";

export type BookingStatus = "confirmed" | "arrived" | "completed" | "cancelled" | "no_show";

export type Settings = {
  spa_name: string;
  tagline: string;
  phone: string;
  phone_alt: string;
  email: string;
  address: string;
  open_hour: number;
  close_hour: number;
  capacity: number;
  max_days_ahead: number;
  timezone: string;
  currency: string;
  whatsapp: string;
  about: string;
  map_query: string;
  directions: string;
  instagram: string;
  tiktok: string;
};

/** A package guests read about, then call or WhatsApp to reserve. Never booked online. */
export type Package = {
  id: string;
  name: string;
  label: string;
  description: string;
  includes: string[];
  price: number;
  image: string;
  active: boolean;
  sort_order: number;
};

export type Service = {
  id: string;
  name: string;
  description: string;
  /** "What to expect" lines for the pop-up. Missing before migration 0011. */
  expect?: string[];
  /** Photo chosen on Services & prices. Empty means use the name-based suggestion. */
  image: string;
  price: number;
  active: boolean;
  sort_order: number;
};

export type Booking = {
  id: string;
  reference: string;
  service_id: string | null;
  service_name: string;
  price: number;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  notes: string | null;
  start_at: string;
  end_at: string;
  room: number;
  status: BookingStatus;
  checked_in_at?: string | null;
  acknowledged_at?: string | null;
  reminded_at?: string | null;
  terms_accepted_at?: string | null;
  terms_version?: string | null;
  therapist_id?: string | null;
  therapist_set_by?: string | null;
  therapist_set_at?: string | null;
  /** Embedded with `therapist:therapists(full_name, active)` when a query asks for it. */
  therapist?: { full_name: string; active: boolean } | null;
  source: "online" | "staff";
  original_price?: number | null;
  discount_amount?: number | null;
  corporate_offer_id?: string | null;
  corporate_code?: string | null;
  corporate_company?: string | null;
  payment_required?: boolean;
  payment_status?: import("./payment").PaymentStatus;
  payment_transaction_id?: string | null;
  payment_order_id?: string | null;
  created_at: string;
};

/** Someone who gives treatments. Therapists don't sign in; reception assigns them. */
export type Therapist = {
  id: string;
  full_name: string;
  active: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
};

/** The owner's monthly bonus targets. Null means no target. */
export type BonusTargets = {
  sessions_per_month: number | null;
  days_per_month: number | null;
};

export type RequestKind = "cancel" | "change";

export type BookingRequest = {
  id: string;
  booking_id: string;
  kind: RequestKind;
  message: string | null;
  status: "open" | "done" | "declined";
  created_at: string;
};

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: StaffRole;
  active: boolean;
  created_at: string;
};

export type Slot = { start: string; remaining: number };

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

export type CorporateDiscountType = "percent" | "fixed";

export type CorporateOffer = {
  id: string;
  company_name: string;
  code: string;
  discount_type: CorporateDiscountType;
  discount_value: number;
  max_redemptions: number | null;
  expires_at: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type CorporateDiscountPreview = {
  offer_id: string;
  code: string;
  company_name: string;
  discount_type: CorporateDiscountType;
  discount_value: number;
  original_price: number;
  discount_amount: number;
  final_price: number;
};
