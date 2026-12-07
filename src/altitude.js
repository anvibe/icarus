// Icarus's height, as part of the story rather than a scroll bar.
// One value per stop (hero, six chapters, end): 0 = sea, 1 = as close to the sun as he gets.
const HEIGHT = [0, 0.06, 0.46, 0.86, 1, 0.46, 0, 0];

export function createAltitude(element) {
  let shown = '';
  return {
    update(t) {
      const i = Math.min(HEIGHT.length - 2, Math.floor(t));
      const f = Math.min(1, Math.max(0, t - i));
      const h = (HEIGHT[i] + (HEIGHT[i + 1] - HEIGHT[i]) * f * f * (3 - 2 * f)).toFixed(3);
      if (h !== shown) element.style.setProperty('--h', (shown = h));
    },
  };
}
