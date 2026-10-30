// The scroll maths behind the home page, kept apart from the DOM so it can be tested.

export const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** How far the logo's ring has opened. `scrolled` is the distance into `travel`. */
export function ringFrame({
  scrolled,
  travel,
  width,
  height,
}: {
  scrolled: number;
  travel: number;
  width: number;
  height: number;
}) {
  const phone = width < 768;
  const start = Math.min(width, height) * (phone ? 0.37 : 0.27);
  const end = Math.hypot(width / 2, height / 2) + 8;
  const progress = clamp01(scrolled / (travel * 0.82));
  const eased = ease(progress);
  return {
    radius: start + (end - start) * eased,
    zoom: 1 + (phone ? 0.42 : 0.14) * (1 - eased),
    // Phones show a portrait: it starts low so the face sits inside the ring.
    shift: phone ? 24 * (1 - eased) : 0,
    rotate: -48 + 70 * eased,
    lineOpacity: clamp01(1 - eased * 1.5),
    hint: clamp01(1 - progress * 7),
    cta: clamp01((progress - 0.72) / 0.28),
  };
}

/** The promise section: lines drift apart around mid-screen, photos open as it arrives. */
export function promiseFrame({ top, height, viewport }: { top: number; height: number; viewport: number }) {
  const progress = clamp01((viewport - top) / (viewport + height));
  return {
    drift: (0.5 - progress) * 9,
    open: 1 - 0.58 * (1 - ease(clamp01((viewport - top) / (viewport * 0.85)))),
  };
}

/** Rescales every x y pair in an SVG path. */
export function scalePath(path: string, scaleX: number, scaleY: number): string {
  return path.replace(
    /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g,
    (_, x, y) => `${(Number(x) * scaleX).toFixed(1)} ${(Number(y) * scaleY).toFixed(1)}`,
  );
}

/** How much of the gold line is drawn: its tip stays just past the middle of the screen. */
export function lineProgress({
  top,
  height,
  gap,
  viewport,
}: {
  top: number;
  height: number;
  gap: number;
  viewport: number;
}) {
  return clamp01((viewport * 0.62 - top) / (height + gap));
}
