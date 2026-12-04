/** Mix neighbouring sky colours with crisp, ordered pixels instead of blur. */
export function pixelSkyTransition(context: CanvasRenderingContext2D, gradient: CanvasImageSource,
  width: number, height: number, top: number, bottom: number, scenery?: CanvasImageSource, cell = 2, opacity = 0.5) {
  const strip = document.createElement('canvas');
  strip.width = 1; strip.height = height;
  const sample = strip.getContext('2d')!;
  sample.drawImage(gradient, 0, 0, 1, strip.height);
  const pixels = sample.getImageData(0, 0, 1, strip.height).data;
  const colors = [top, bottom].map(y => {
    const offset = Math.min(y, strip.height - 1) * 4;
    return `rgb(${pixels[offset]}, ${pixels[offset + 1]}, ${pixels[offset + 2]})`;
  });
  const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  // Preserve every original cloud, building, snow and star pixel. Only the
  // clear sky matching the source colour profile may receive the texture.
  let scenePixels: Uint8ClampedArray | undefined;
  if (scenery) {
    const scene = document.createElement('canvas'); scene.width = width; scene.height = height;
    const sceneContext = scene.getContext('2d')!;
    sceneContext.imageSmoothingEnabled = false;
    sceneContext.drawImage(scenery, 0, 0, width, height);
    scenePixels = sceneContext.getImageData(0, 0, width, height).data;
  }
  context.save();
  context.globalAlpha = opacity;
  for (let y = top; y < bottom; y += cell) {
    const amount = (y + cell / 2 - top) / (bottom - top);
    for (let x = 0; x < width; x += cell) {
      const lighter = amount > (bayer[(y / cell) % 4][(x / cell) % 4] + .5) / 16;
      context.fillStyle = colors[lighter ? 1 : 0];
      if (!scenePixels) {
        context.fillRect(x, y, cell, cell);
      } else {
        for (let dy = 0; dy < cell; dy++) for (let dx = 0; dx < cell; dx++) {
          const p = ((y + dy) * width + x + dx) * 4, s = (y + dy) * 4;
          if ([0, 1, 2].every(channel => Math.abs(scenePixels![p + channel] - pixels[s + channel]) <= 6)) {
            context.fillRect(x + dx, y + dy, 1, 1);
          }
        }
      }
    }
  }
  context.restore();
}

const skyBackdrops = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

/** Cache the sky once per source; clouds and the original art stay intact. */
export function texturedSkyBackdrop(image: HTMLImageElement) {
  const cached = skyBackdrops.get(image);
  if (cached) return cached;
  const height = image.naturalHeight;
  const width = image.naturalWidth;
  // Twice the original grain: about 3 CSS px on a 390px-high phone.
  const cell = 8;
  const bottom = Math.round(height * 0.35 / cell) * cell;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const gradient = document.createElement('canvas');
  gradient.width = 1; gradient.height = height;
  const sample = gradient.getContext('2d')!;
  // Follow the smooth sky profile from the top. A cloud can become the most
  // common colour on a few rows; accepting that jump cuts stripes in the mask.
  let previous: number | undefined;
  for (let y = 0; y <= bottom; y++) {
    const counts = new Map<number, number>();
    let common = previous ?? 0, most = 0;
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const color = (pixels[p] << 16) | (pixels[p + 1] << 8) | pixels[p + 2];
      const count = (counts.get(color) ?? 0) + 1;
      counts.set(color, count);
      const followsSky = previous === undefined || [16, 8, 0].every(shift =>
        Math.abs(((color >> shift) & 255) - ((previous! >> shift) & 255)) <= 6);
      if (followsSky && count > most) { common = color; most = count; }
    }
    previous = common;
    sample.fillStyle = `#${common.toString(16).padStart(6, '0')}`;
    sample.fillRect(0, y, 1, 1);
  }
  pixelSkyTransition(context, gradient, width, height, 0, bottom, image, cell, 0.7);
  skyBackdrops.set(image, canvas);
  return canvas;
}
