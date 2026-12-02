/**
 * Lite mode for slow phones. After the game has settled, time ~2 s of
 * animation frames; if they average well under 60 fps, mark the page
 * `data-perf="lite"`, which stops the garden's decorative idle loops (swaying
 * trees, ripples, petals...). Gameplay cues (merge glow, hint pulse) stay.
 */
const SETTLE_MS = 2500;
const SAMPLE_MS = 2000;
/** Average frame time above this (~45 fps) counts as struggling. */
const SLOW_FRAME_MS = 22;

export const startPerfProbe = (): void => {
  if (typeof requestAnimationFrame !== 'function') return;
  window.setTimeout(() => {
    if (document.hidden) return; // a background tab throttles frames: no verdict
    let frames = 0;
    let start = 0;
    const tick = (t: number) => {
      if (start === 0) start = t;
      frames++;
      const elapsed = t - start;
      if (elapsed < SAMPLE_MS) {
        requestAnimationFrame(tick);
        return;
      }
      if (!document.hidden && elapsed / Math.max(1, frames - 1) > SLOW_FRAME_MS)
        document.documentElement.dataset.perf = 'lite';
    };
    requestAnimationFrame(tick);
  }, SETTLE_MS);
};
