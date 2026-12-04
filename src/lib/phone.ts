export const GHANA_PHONE_ERROR =
  "Please enter a valid Ghanaian phone number (e.g. 024 123 4567 or +233 24 123 4567).";

/** Strips letters and disallowed symbols as the guest types in a telephone field. */
export function sanitizePhoneInput(raw: string): string {
  return raw.replace(/[^\d+\s()-]/g, "");
}

/**
 * Validates and normalises a Ghanaian phone number to its 10-digit local form (e.g. `0248502367`).
 * Accepts `02x/03x/05x` local numbers and `+233` / `233` / `00233` international forms.
 * Returns `null` for letters, foreign numbers, or invalid lengths/prefixes.
 */
export function normalizeGhanaPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[^0-9+\s()-]/.test(trimmed)) return null;
  if (trimmed.indexOf("+", 1) !== -1) return null;

  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00233")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("233")) {
    let rest = digits.slice(3);
    if (rest.length === 10 && rest.startsWith("0")) {
      rest = rest.slice(1);
    }
    digits = `0${rest}`;
  }

  return /^0[235]\d{8}$/.test(digits) ? digits : null;
}

export function isValidGhanaPhone(raw: string): boolean {
  return normalizeGhanaPhone(raw) !== null;
}
