// Animated film grain over the loader and the experience.
// White specks only: they show on the black background and vanish into the pale stone.
// Strength: STRENGTH here. Speed and look: .grain in style.css.
const SIZE = 256, STRENGTH = 28;   // tile size in px, strongest speck (0-255)

export function createGrain() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(SIZE, SIZE);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
    image.data[i + 3] = Math.random() ** 2 * STRENGTH;
  }
  context.putImageData(image, 0, 0);

  const layer = document.createElement('div');
  layer.className = 'grain';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.backgroundImage = `url(${canvas.toDataURL()})`;
  document.body.append(layer);
}
