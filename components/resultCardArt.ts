import { IS_XIAOHONGSHU } from './gameEdition';
import { pixelSkyTransition } from './skyTexture';
import { drawResultSnowflake, SNOW_FLAKE_COLORS, type ResultSnowShape } from './snowArt';
import skylineUrl from '../assets/result-card-skyline.webp';
import cloudsUrl from '../assets/result-card-clouds.webp';
import gradientUrl from '../assets/result-card-gradient.webp';
import { SQUAD } from './flightMembers';
import { digitsWidth, DIGIT_GLYPHS, DIGIT_HEIGHT, DIGIT_WIDTH } from './pixelDigits';
import type { SongInfo } from './songCatalog';
import { formatWeeklyRank, type WeeklyRank, type WeeklyRankDisplay } from './xhsWeeklyRank';
import { RESULT_LAND_MS, RESULT_TALLY_MS, resultTallyAt, resultTitle, type ResultRecord, type ResultTally } from './resultTally';

const STICK = ['.o...o.', 'owo.owo', 'owwowwo', 'owkwkwo', 'owwwwwo', '.owwwo.', '..owo..', '..owo..', '..ooo..'];
const PIG = ['.oo...oo.', 'oppoooppo', 'opppppppo', 'opkpppkpo', 'oppnnnnpo', 'oppnhnhpo', 'opppppppo', '.ooooooo.'];
const MUSIC = ['.....##..', '...####..', '...#..#..', '...#..#..', '.###.##..', '###.###..', '.##..#...'];
const ICON_COLORS: Record<string, string> = { o: '#9faed5', w: '#f6f7ff', k: '#253258', p: '#e8a7c7', n: '#dc8bad', h: '#8b476c', '#': '#a9bfe9' };
const NUMBER_POP_AMOUNT = .08;
type Sprite = { image: HTMLImageElement; x: number; y: number; width: number; height: number };
type ResultAssets = { sky: HTMLCanvasElement; members: Sprite[][]; clouds: HTMLImageElement; gradient: HTMLImageElement };
let prepared: Promise<ResultAssets> | undefined;
export const RESULT_MODAL_WIDTH = 760;
export const RESULT_MODAL_HEIGHT = 360;
/** Content is arranged first: the full block occupies y=36–324, centred at 180. */
export const RESULT_MODAL_CONTENT = {
  left: 338,
  right: 720,
  titleTop: 36,
  scoreTop: 96,
  creditCenter: 197,
  statsTop: 235,
  actionsTop: 280,
} as const;
const SHARE_WIDTH = 600;
const SHARE_HEIGHT = 800;
const SHARE_FORMATION = [[90, 192, 65], [193, 165, 69], [300, 150, 86], [407, 165, 69], [510, 192, 65]];
export type ResultTexturePosition = 'top' | 'bottom';
const modalBackdrops = new WeakMap<HTMLImageElement, Partial<Record<ResultTexturePosition, HTMLCanvasElement>>>();
const portraitBackdrops = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

const SKY_PIXEL_SIZE = 2;
type PlacedSnowflake = [x: number, y: number, shape: ResultSnowShape, tone: 0 | 1 | 2 | 3];
const MODAL_SNOW: PlacedSnowflake[] = [
  [39, 67, 'diamond', 3], [109, 41, 'crystal', 1], [171, 87, 'cross', 2], [291, 84, 'diamond', 3],
  [45, 137, 'crystal', 1], [76, 170, 'cross', 3], [239, 119, 'crystal', 1], [292, 158, 'diamond', 2],
  [42, 204, 'diamond', 2], [121, 204, 'cross', 3], [304, 227, 'cross', 3], [69, 253, 'diamond', 3],
  [197, 275, 'crystal', 2], [261, 306, 'cross', 2], [137, 320, 'diamond', 3], [52, 337, 'cross', 3],
  [632, 29, 'cross', 3], [717, 83, 'crystal', 2], [676, 171, 'diamond', 3], [743, 224, 'cross', 2],
];
const SHARE_SNOW: PlacedSnowflake[] = [
  [64, 101, 'crystal', 1], [159, 57, 'cross', 3], [240, 86, 'diamond', 2], [421, 104, 'diamond', 3],
  [548, 112, 'crystal', 1], [26, 166, 'cross', 3], [122, 169, 'diamond', 2], [485, 188, 'cross', 2],
  [43, 256, 'diamond', 3], [557, 259, 'cross', 2], [67, 313, 'crystal', 1], [538, 326, 'crystal', 2],
  [24, 366, 'cross', 2], [576, 363, 'diamond', 3], [36, 467, 'diamond', 3], [565, 473, 'crystal', 2],
  [113, 533, 'crystal', 1], [253, 514, 'cross', 3], [347, 555, 'diamond', 2], [457, 505, 'cross', 3],
  [54, 589, 'cross', 2], [277, 601, 'diamond', 3], [548, 568, 'diamond', 2],
];

function drawResultSnow(context: CanvasRenderingContext2D, flakes: PlacedSnowflake[], elapsed = 0) {
  context.save();
  context.globalAlpha = .5;
  for (const [x, y, shape, tone] of flakes) {
    const centerX = x + Math.sin(elapsed / 1450 + x) * 2;
    const centerY = y + Math.sin(elapsed / 1800 + y) * 2;
    context.fillStyle = SNOW_FLAKE_COLORS[tone];
    drawResultSnowflake(context, centerX, centerY, shape, SKY_PIXEL_SIZE);
  }
  context.restore();
}

/** Both Canvas and the DOM return link use the title's visible centre. */
export function measureResultModalTitle(context: CanvasRenderingContext2D, failed: boolean) {
  const value = resultTitle(failed), size = 26;
  context.font = `${size}px NJZPixelZh`;
  const metrics = context.measureText(value);
  return { value, size, centerY: RESULT_MODAL_CONTENT.titleTop + (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) / 2 };
}

async function loadImage(url: string) {
  const image = new Image();
  if (typeof image.decode === 'function') {
    image.src = url;
    await image.decode();
  } else {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('图片加载失败'));
      image.src = url;
    });
  }
  return image;
}

/** The old marks in the skyline all use one colour in the upper sky. Restore the underlying scene before drawing snow. */
function cleanPortraitSky(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const sky = context.getImageData(0, 0, canvas.width, 1024);
  const { data } = sky;
  for (let y = 0; y < sky.height; y++) {
    for (let x = 1; x < sky.width; x++) {
      const offset = (y * sky.width + x) * 4;
      if (data[offset] === 195 && data[offset + 1] === 218 && data[offset + 2] === 241) {
        data.copyWithin(offset, offset - 4, offset);
      }
    }
  }
  context.putImageData(sky, 0, 0);
  return canvas;
}

function cropSprite(image: HTMLImageElement): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, image.width, image.height).data;
  let x0 = image.width, y0 = image.height, x1 = 0, y1 = 0;
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    if (pixels[(y * image.width + x) * 4 + 3]) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return { image, x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** Original member frames and scenery shared by the modal and 3:4 share image. */
export function prepareResultCard() {
  if (!prepared) prepared = Promise.all([
    loadImage(skylineUrl).then(cleanPortraitSky),
    Promise.all(SQUAD.map(member => Promise.all(member.frames.map(async url => cropSprite(await loadImage(url)))))),
    document.fonts.load('36px NJZPixelZh'),
    loadImage(cloudsUrl),
    loadImage(gradientUrl),
  ]).then(([sky, members, , clouds, gradient]) => ({ sky, members, clouds, gradient })).catch(error => { prepared = undefined; throw error; });
  return prepared;
}

function text(context: CanvasRenderingContext2D, value: string, x: number, top: number, size: number, color: string | CanvasGradient, align: CanvasTextAlign = 'center') {
  context.font = `${size}px NJZPixelZh`;
  context.textAlign = align;
  context.textBaseline = 'alphabetic';
  const ink = context.measureText(value);
  context.fillStyle = color;
  context.fillText(value, x, top + ink.actualBoundingBoxAscent);
}

function resultNumberPop(elapsed: number) {
  const time = (elapsed - RESULT_TALLY_MS) / RESULT_LAND_MS;
  return time >= 0 && time < 1 ? 1 + NUMBER_POP_AMOUNT * Math.sin(time * Math.PI) * (1 - time) : 1;
}

function fittedDigitHeight(value: string, preferredHeight: number, availableWidth: number) {
  // Leave space for the landing bounce and rounding glyph edges to whole pixels.
  const widthAtPreferredHeight = digitsWidth(value, preferredHeight);
  return Math.min(preferredHeight, preferredHeight * (availableWidth - 2) / (widthAtPreferredHeight * (1 + NUMBER_POP_AMOUNT)));
}

function digits(context: CanvasRenderingContext2D, value: string, cx: number, top: number, height: number, color: string, pop: number) {
  context.save();
  context.translate(cx, top + height / 2);
  context.scale(pop, pop);
  const x = -digitsWidth(value, height) / 2;
  if (color === 'gold') {
    const gradient = context.createLinearGradient(0, -height / 2, 0, height / 2);
    gradient.addColorStop(0, '#fff3cf'); gradient.addColorStop(1, '#ffdb99');
    context.fillStyle = gradient;
  } else context.fillStyle = color;
  for (const [index, character] of [...value].entries()) for (const [a, b, w, h] of DIGIT_GLYPHS[character] ?? []) {
    const u = height / 20;
    const left = Math.round(x + (index * 15 + a) * u), y = Math.round(-height / 2 + b * u);
    context.fillRect(left, y, Math.round(x + (index * 15 + a + w) * u) - left, Math.round(-height / 2 + (b + h) * u) - y);
  }
  context.restore();
}

/** Static decoration has its own cached bottom layer and never changes layout. */
function modalBackdrop(clouds: HTMLImageElement, gradient: HTMLImageElement, texture: ResultTexturePosition) {
  const variants = modalBackdrops.get(gradient) ?? {};
  if (variants[texture]) return variants[texture];
  const canvas = document.createElement('canvas');
  canvas.width = RESULT_MODAL_WIDTH * 2;
  canvas.height = RESULT_MODAL_HEIGHT * 2;
  const context = canvas.getContext('2d')!;
  const w = RESULT_MODAL_WIDTH, h = RESULT_MODAL_HEIGHT;
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.imageSmoothingEnabled = false;
  context.save();
  context.beginPath();
  const corners = [[10, 0], [w - 10, 0], [w - 10, 2], [w - 4, 2], [w - 4, 4], [w - 2, 4], [w - 2, 10], [w, 10],
    [w, h - 10], [w - 2, h - 10], [w - 2, h - 4], [w - 4, h - 4], [w - 4, h - 2], [w - 10, h - 2], [w - 10, h],
    [10, h], [10, h - 2], [4, h - 2], [4, h - 4], [2, h - 4], [2, h - 10], [0, h - 10], [0, 10], [2, 10], [2, 4], [4, 4], [4, 2], [10, 2]];
  corners.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
  context.closePath(); context.clip();
  // Exact vertical sky profile extracted from the approved sharing artwork.
  context.drawImage(gradient, 0, 0, w, h);
  pixelSkyTransition(context, gradient, w, h, texture === 'top' ? 0 : 220, texture === 'top' ? 140 : 360, undefined, SKY_PIXEL_SIZE);
  // Decoration fills only the space left by the centred content. This cached
  // background is always painted below every member, label, digit and button.
  context.drawImage(clouds, 620, 0, 460, 160, 193, 20, 120, 42);
  // Let the right cloud drift beyond the panel; the outline clip trims it.
  context.drawImage(clouds, 620, 0, 460, 160, 625, 101, 165, 57);

  // A single fine edge follows every pixel step; the lower edge is quieter.
  context.strokeStyle = '#bfd9fa'; context.lineWidth = 2;
  context.beginPath(); corners.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
  context.closePath(); context.stroke();
  context.fillStyle = '#e0efff80'; context.fillRect(12, 2, w - 24, 1);
  context.restore();
  variants[texture] = canvas;
  modalBackdrops.set(gradient, variants);
  return canvas;
}

function portraitBackdrop(assets: ResultAssets) {
  const backdrop = portraitBackdrops.get(assets.sky);
  if (backdrop) return backdrop;
  const canvas = document.createElement('canvas'); canvas.width = SHARE_WIDTH * 2; canvas.height = SHARE_HEIGHT * 2;
  const context = canvas.getContext('2d')!;
  context.setTransform(2, 0, 0, 2, 0, 0); context.imageSmoothingEnabled = false;
  context.drawImage(assets.sky, 0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  pixelSkyTransition(context, assets.gradient, SHARE_WIDTH, SHARE_HEIGHT, 0, 252, assets.sky, SKY_PIXEL_SIZE);
  drawResultSnow(context, SHARE_SNOW);
  portraitBackdrops.set(assets.sky, canvas);
  return canvas;
}

type ResultSong = Pick<SongInfo, 'title' | 'artist'>;

function drawModalCredit(context: CanvasRenderingContext2D, song: ResultSong, rank: WeeklyRankDisplay) {
  const { left, creditCenter: y } = RESULT_MODAL_CONTENT;
  const credit = IS_XIAOHONGSHU ? `${song.title} - ${song.artist}` : song.title;
  const color = '#f5f9ff';
  const songSize = 14, labelSize = 13.5, rankHeight = 13;
  const rankGap = 10;
  context.font = `${songSize}px NJZPixelZh`;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  const cap = context.measureText('H');
  const baseline = Math.round(y + (cap.actualBoundingBoxAscent - cap.actualBoundingBoxDescent) / 2);
  context.fillStyle = color;
  context.fillText(credit, left, baseline);
  if (rank === null || !IS_XIAOHONGSHU) return;

  const end = Math.ceil(left + context.measureText(credit).width);
  context.fillStyle = '#b6c9e890';
  context.fillRect(end + Math.floor((rankGap - 1) / 2), y - 5, 1, 10);
  const label = rank === 'loading' ? '周榜查询中' : '周榜';
  const x = end + rankGap;
  context.font = `${labelSize}px NJZPixelZh`;
  const ink = context.measureText(label);
  const labelHeight = ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent;
  text(context, label, x, Math.round(y - labelHeight / 2), labelSize, color, 'left');
  if (rank !== 'loading') {
    const value = formatWeeklyRank(rank);
    const numberLeft = Math.ceil(x + ink.actualBoundingBoxRight) + 4;
    digits(context, value, numberLeft + digitsWidth(value, rankHeight) / 2, y - Math.ceil(rankHeight / 2), rankHeight, '#ffedba', 1);
  }
}

function drawModalStats(context: CanvasRenderingContext2D, values: ResultTally, pop: number) {
  const { left, right, statsTop: top } = RESULT_MODAL_CONTENT;
  const columnWidth = (right - left) / 3;
  const gap = 6, preferredHeight = 17;
  const stats = [String(values.sticks), String(values.pigs), `${values.percent}%`];
  [STICK, PIG, MUSIC].forEach((rows, index) => {
    const value = stats[index];
    const height = fittedDigitHeight(value, preferredHeight, columnWidth - 36);
    const cell = height / rows.length;
    const iconWidth = Math.max(...rows.map(row => row.replace(/\.+$/, '').length)) * cell;
    const numberWidth = digitsWidth(value, height);
    const x = Math.round(left + index * columnWidth);
    const y = top + (preferredHeight - height) / 2;
    rows.forEach((row, j) => [...row].forEach((pixel, i) => {
      if (pixel === '.') return;
      const x0 = Math.round(x + i * cell), y0 = Math.round(y + j * cell);
      context.fillStyle = ICON_COLORS[pixel];
      context.fillRect(x0, y0, Math.round(x + (i + 1) * cell) - x0, Math.round(y + (j + 1) * cell) - y0);
    }));
    digits(context, value, Math.round(x + iconWidth + gap) + numberWidth / 2, y, height, '#c0cbe5', pop);
  });
}

/** Landscape stage result. The portrait drawing below is reserved for sharing. */
export function drawResultModal(canvas: HTMLCanvasElement, assets: ResultAssets, record: ResultRecord, song: ResultSong, values: ResultTally, elapsed: number,
  texture: ResultTexturePosition = 'top', weeklyRank: WeeklyRankDisplay = null) {
  const context = canvas.getContext('2d')!;
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, RESULT_MODAL_WIDTH, RESULT_MODAL_HEIGHT);
  context.drawImage(modalBackdrop(assets.clouds, assets.gradient, texture), 0, 0, RESULT_MODAL_WIDTH, RESULT_MODAL_HEIGHT);
  drawResultSnow(context, MODAL_SNOW, elapsed);
  const layout = RESULT_MODAL_CONTENT;
  const lead = Math.min(4, Math.max(0, Math.floor(record.leadMember)));
  const others = [0, 2, 3, 4, 1].filter(member => member !== lead);
  const members = [lead, ...others];
  const positions = [[226, 181, 69], [158, 144, 61], [158, 218, 61], [90, 108, 58], [90, 254, 58]];
  // Back to front makes a compact arrow, with only a moderate size difference.
  for (const index of [4, 3, 2, 1, 0]) {
    const member = members[index], sprite = assets.members[member][Math.floor(elapsed / 110 + member * 2) % 5];
    const [cx, cy, height] = positions[index], width = Math.round(sprite.width * height / sprite.height);
    const bob = Math.sin(elapsed / 820) * 2 + Math.sin(elapsed / 900 + index) * .65;
    context.drawImage(sprite.image, sprite.x, sprite.y, sprite.width, sprite.height,
      Math.round(cx - width / 2), Math.round(cy + bob - height / 2), width, height);
  }

  const { value: title, size: titleSize } = measureResultModalTitle(context, record.failed);
  const titleInk = context.createLinearGradient(0, layout.titleTop, 0, layout.titleTop + 32);
  titleInk.addColorStop(0, '#ffffff'); titleInk.addColorStop(1, '#d8edff');
  context.save();
  context.shadowColor = '#183269'; context.shadowOffsetY = 3;
  text(context, title, layout.left, layout.titleTop, titleSize, titleInk, 'left');
  context.restore();
  const pop = resultNumberPop(elapsed);
  const score = String(values.score).padStart(5, '0');
  // Reserve space for the suffix before the cloud that starts at x=625.
  const scoreHeight = fittedDigitHeight(score, 66, 262);
  const scoreWidth = digitsWidth(score, scoreHeight);
  const scoreCenter = layout.left + scoreWidth / 2;
  digits(context, score, scoreCenter, layout.scoreTop, scoreHeight, 'gold', pop);
  const rightInset = DIGIT_WIDTH - Math.max(...DIGIT_GLYPHS[score.at(-1)!].map(([x, , width]) => x + width));
  const scoreRight = scoreCenter + (scoreWidth / 2 - rightInset * scoreHeight / DIGIT_HEIGHT) * pop;
  const scoreBottom = layout.scoreTop + scoreHeight * (1 + pop) / 2;
  text(context, '分', Math.round(scoreRight + 8), Math.round(scoreBottom - 14), 14, '#d2e5ff', 'left');

  drawModalCredit(context, song, elapsed >= RESULT_TALLY_MS + RESULT_LAND_MS ? weeklyRank : null);
  drawModalStats(context, values, pop);
}

function drawShareCredit(context: CanvasRenderingContext2D, song: ResultSong, rank: WeeklyRank | null) {
  const artist = IS_XIAOHONGSHU || rank !== null ? song.artist : '';
  const title = artist ? `${song.title} - ` : song.title;
  const label = '周榜';
  const songSize = 21, labelSize = 18.5, rankHeight = 17;
  const rankGap = 16, centerY = 394;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.font = `${labelSize}px NJZPixelZh`;
  const labelInk = context.measureText(label);
  const labelWidth = Math.max(Math.round(labelInk.width), Math.ceil(labelInk.actualBoundingBoxRight) + 1);
  const rankText = rank === null ? '' : formatWeeklyRank(rank);
  const rankWidth = rankText ? digitsWidth(rankText, rankHeight) : 0;

  context.font = `${songSize}px NJZPixelZh`;
  const titleWidth = Math.round(context.measureText(title).width);
  const creditWidth = titleWidth + Math.round(context.measureText(artist).width);
  const rowWidth = creditWidth + (rankText ? rankGap + labelWidth + rankWidth : 0);
  const left = Math.round((SHARE_WIDTH - rowWidth) / 2);
  // The font's capital height keeps the credit on one baseline for every song.
  const cap = context.measureText('H');
  const baseline = Math.round(centerY + (cap.actualBoundingBoxAscent - cap.actualBoundingBoxDescent) / 2);
  context.fillStyle = '#f5f9ff';
  context.fillText(title, left, baseline);
  if (artist) context.fillText(artist, left + titleWidth, baseline);
  if (!rankText) return;

  const labelX = left + creditWidth + rankGap;
  context.fillStyle = '#b6c9e890';
  context.fillRect(labelX - (rankGap + 1) / 2, centerY - 6, 1, 12);
  const labelHeight = labelInk.actualBoundingBoxAscent + labelInk.actualBoundingBoxDescent;
  text(context, label, labelX, Math.round(centerY - labelHeight / 2), labelSize, '#f5f9ff', 'left');
  digits(context, rankText, labelX + labelWidth + rankWidth / 2, centerY - Math.ceil(rankHeight / 2), rankHeight, '#ffedba', 1);
}

let shareStatIcons: HTMLCanvasElement[] | undefined;

function drawShareStats(context: CanvasRenderingContext2D, values: ResultTally) {
  shareStatIcons ??= [STICK, PIG, MUSIC].map(rows => {
    const tile = document.createElement('canvas');
    tile.width = Math.max(...rows.map(row => row.replace(/\.+$/, '').length));
    tile.height = rows.length;
    const tileContext = tile.getContext('2d')!;
    rows.forEach((row, y) => Array.from(row).forEach((pixel, x) => {
      if (pixel === '.') return;
      tileContext.fillStyle = ICON_COLORS[pixel];
      tileContext.fillRect(x, y, 1, 1);
    }));
    return tile;
  });

  const stats = [String(values.sticks), String(values.pigs), `${values.percent}%`];
  const height = 20, y = 439, gap = 9;
  shareStatIcons.forEach((icon, index) => {
    const iconWidth = Math.round(icon.width * height / icon.height);
    const numberWidth = digitsWidth(stats[index], height);
    const center = 187 + index * 113;
    const left = Math.round(center - (iconWidth + gap + numberWidth) / 2);
    context.drawImage(icon, left, y, iconWidth, height);
    digits(context, stats[index], left + iconWidth + gap + numberWidth / 2, y, height, '#c0cbe5', 1);
  });
}

export function drawResultCard(canvas: HTMLCanvasElement, assets: ResultAssets, record: ResultRecord, song: ResultSong, rank: WeeklyRank | null = null) {
  const context = canvas.getContext('2d')!;
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.imageSmoothingEnabled = false;
  context.drawImage(portraitBackdrop(assets), 0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  const order = [0, 2, 1, 3, 4];
  const lead = Math.min(4, Math.max(0, Math.floor(record.leadMember)));
  const slot = order.indexOf(lead);
  [order[slot], order[2]] = [order[2], order[slot]];
  order.forEach((member, index) => {
    const sprite = assets.members[member][0];
    const [x, y, height] = SHARE_FORMATION[index];
    const width = Math.round(sprite.width * height / sprite.height);
    context.drawImage(sprite.image, sprite.x, sprite.y, sprite.width, sprite.height,
      Math.round(x - width / 2), Math.round(y - height / 2), width, height);
  });
  const values = resultTallyAt(record, RESULT_TALLY_MS);
  const score = String(values.score);
  const center = SHARE_WIDTH / 2;
  const scoreHeight = fittedDigitHeight(score, 93, 522);
  digits(context, score, center, 232, scoreHeight, 'gold', 1);
  text(context, '分', center + digitsWidth(score, scoreHeight) / 2 + 8, 232 + scoreHeight - 14, 14, '#c0d1ef', 'left');
  drawShareCredit(context, song, rank);
  drawShareStats(context, values);
}

export async function resultCardBlob(record: ResultRecord, song: ResultSong, rank: WeeklyRank | null = null) {
  const assets = await prepareResultCard();
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_WIDTH * 2;
  canvas.height = SHARE_HEIGHT * 2;
  drawResultCard(canvas, assets, record, song, rank);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('图片生成失败')), 'image/png'));
}
