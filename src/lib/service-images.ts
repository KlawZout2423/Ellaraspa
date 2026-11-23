// Picks a photo for a treatment from its name, so new services get a sensible image too.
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

export function serviceImage(name: string): string {
  return RULES.find(([re]) => re.test(name))?.[1] ?? "/images/candles-towels.jpg";
}
