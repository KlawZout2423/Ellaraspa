// Picks a photo for a treatment from its name, so new services get a sensible image too.
const RULES: [RegExp, string][] = [
  [/nail|manicure|pedicure/i, "/images/nail-care.jpg"],
  [/facial|face|skin/i, "/images/facial-glow.jpg"],
  [/stone|scrub|wrap|body/i, "/images/salt-stones.jpg"],
  [/massage|swedish|tissue|aroma/i, "/images/back-massage.jpg"],
];

export function serviceImage(name: string): string {
  return RULES.find(([re]) => re.test(name))?.[1] ?? "/images/candles-towels.jpg";
}
