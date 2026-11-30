import { isUploadedPhoto } from "./service-images.ts";

/** The spa photos the owner can pick from for a package. The first is the default. */
export const PACKAGE_PHOTOS = [
  { src: "/images/candles-towels.jpg", label: "Candles and rolled towels" },
  { src: "/images/candle-stones.jpg", label: "Candle and stones" },
  { src: "/images/salt-stones.jpg", label: "Salt and stones" },
  { src: "/images/back-massage.jpg", label: "Back massage" },
  { src: "/images/deep-tissue.jpg", label: "Shoulder massage" },
  { src: "/images/couple-breakfast.jpg", label: "Couple with breakfast in bed" },
  { src: "/images/breakfast-in-bed.jpg", label: "Guest with a breakfast tray" },
  { src: "/images/sauna-relax.jpg", label: "Relaxing in the sauna" },
  { src: "/images/manicure.jpg", label: "Manicure" },
  { src: "/images/swedish-massage.jpg", label: "Oil massage by candlelight" },
  { src: "/images/aromatherapy.jpg", label: "Aromatherapy oils" },
  { src: "/images/sauna.jpg", label: "Sauna" },
  { src: "/images/therapist.jpg", label: "Therapist at work" },
  { src: "/images/massage-hero.jpg", label: "Massage by candlelight" },
  { src: "/images/facial-glow.jpg", label: "Facial" },
  { src: "/images/nail-care.jpg", label: "Nail care" },
] as const;

/** A built-in photo, a photo uploaded to our own bucket, or the default when the value is unknown. */
export function packagePhoto(src: string): string {
  const value = (src ?? "").trim();
  return PACKAGE_PHOTOS.find((photo) => photo.src === value)?.src ??
    (isUploadedPhoto(value) ? value : PACKAGE_PHOTOS[0].src);
}

/** Turns the dashboard's "one per line" box into a list, dropping blank lines and bullet marks. */
export function includesFrom(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
}

/** The pre-written WhatsApp message on a package's Reserve button. */
export function reserveMessage(name: string): string {
  return `Hello Elara, I'd like to reserve the ${name}.`;
}
