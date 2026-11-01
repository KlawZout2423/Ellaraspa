/** Calls `draw` now and at most once per frame while the page scrolls or resizes. */
export function watchScroll(draw: () => void) {
  let queued = false;
  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      draw();
    });
  };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("touchmove", request, { passive: true });
  window.addEventListener("resize", request);
  draw();
  return () => {
    window.removeEventListener("scroll", request);
    window.removeEventListener("touchmove", request);
    window.removeEventListener("resize", request);
  };
}

/** True once the head script has opted in to motion (see MOTION_SCRIPT). */
export function motionAllowed() {
  return document.documentElement.hasAttribute("data-motion");
}
