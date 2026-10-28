// Picks a photo for a treatment from its name, so new services get a sensible image too.
const RULES: [RegExp, string][] = [
  [/stone/i, "/images/hot-stone.jpg"],
  [/aroma|oil/i, "/images/aromatherapy.jpg"],
  [/facial|face|skin/i, "/images/facial.jpg"],
  [/scrub|wrap|body/i, "/images/scrub.jpg"],
  [/deep|sport|tissue/i, "/images/deep-tissue.jpg"],
  [/swedish|massage|relax/i, "/images/swedish.jpg"],
];

export function serviceImage(name: string): string {
  return RULES.find(([re]) => re.test(name))?.[1] ?? "/images/default.jpg";
}
