// Photos the owner can choose from on Services & prices, with plain labels.
export const SERVICE_PHOTOS: readonly { src: string; label: string }[] = [
  { src: "/images/candles-towels.jpg", label: "Candles and towels" },
  { src: "/images/massage-hero.jpg", label: "Massage by candlelight" },
  { src: "/images/back-massage.jpg", label: "Back massage" },
  { src: "/images/deep-tissue.jpg", label: "Deep tissue" },
  { src: "/images/swedish-massage.jpg", label: "Swedish massage" },
  { src: "/images/aromatherapy.jpg", label: "Aromatherapy oils" },
  { src: "/images/chair-massage.jpg", label: "Chair massage" },
  { src: "/images/facial-glow.jpg", label: "Facial" },
  { src: "/images/nail-care.jpg", label: "Nail care" },
  { src: "/images/manicure.jpg", label: "Manicure" },
  { src: "/images/salt-stones.jpg", label: "Massage stones" },
  { src: "/images/candle-stones.jpg", label: "Candles and stones" },
  { src: "/images/sauna.jpg", label: "Sauna" },
  { src: "/images/sauna-relax.jpg", label: "Relaxing in the sauna" },
  { src: "/images/therapist.jpg", label: "Therapist at work" },
  { src: "/images/client-smile.jpg", label: "Happy guest" },
  { src: "/images/couple-breakfast.jpg", label: "Couple with breakfast" },
  { src: "/images/breakfast-in-bed.jpg", label: "Breakfast in bed" },
];

const ALLOWED = new Set(SERVICE_PHOTOS.map((photo) => photo.src));
const UPLOAD_PREFIX = "/storage/v1/object/public/service-photos/";

function supabaseHost(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** Only a photo in this spa's own public Storage bucket is valid. */
export function isUploadedPhoto(value: string | null | undefined): boolean {
  const raw = (value ?? "").trim();
  const host = supabaseHost();
  if (!raw || !host) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== host) return false;
    if (!url.pathname.startsWith(UPLOAD_PREFIX)) return false;
    if (url.search || url.hash) return false;
    return /^[A-Za-z0-9._-]+$/.test(url.pathname.slice(UPLOAD_PREFIX.length));
  } catch {
    return false;
  }
}

/** Only a listed photo or one from our own bucket can be saved. Blank/stale means "use the suggestion". */
export function servicePhoto(value: string | null | undefined): string {
  const path = (value ?? "").trim();
  return ALLOWED.has(path) || isUploadedPhoto(path) ? path : "";
}

// Used when the owner hasn't chosen a photo for a treatment yet.
const RULES: [RegExp, string][] = [
  [/nail|manicure|pedicure/i, "/images/manicure.jpg"],
  [/facial|face|skin/i, "/images/facial-glow.jpg"],
  [/stone|scrub|wrap|body/i, "/images/salt-stones.jpg"],
  [/tissue/i, "/images/deep-tissue.jpg"],
  // Before "swedish", so "Swedish Massage + sauna Bath" shows the sauna, not the same photo as Swedish Massage.
  [/massage.*sauna|sauna.*massage/i, "/images/sauna.jpg"],
  [/sauna/i, "/images/sauna-relax.jpg"],
  [/chair/i, "/images/chair-massage.jpg"],
  [/aroma/i, "/images/aromatherapy.jpg"],
  [/swedish/i, "/images/swedish-massage.jpg"],
  [/massage/i, "/images/back-massage.jpg"],
];

export function serviceImage(name: string, image?: string | null): string {
  return servicePhoto(image) || RULES.find(([re]) => re.test(name))?.[1] || "/images/candles-towels.jpg";
}
