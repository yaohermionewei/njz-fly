export const SNOW_FLAKE_SIZES = [2, 3, 4, 5] as const;
export type SnowflakeSize = typeof SNOW_FLAKE_SIZES[number];

export const SNOW_FLAKE_COLORS = [
  'rgba(255, 255, 255, 0.9)',
  'rgba(220, 235, 255, 0.8)',
  'rgba(200, 220, 255, 0.7)',
  'rgba(180, 200, 240, 0.6)',
];

// Same square, cross, diamond and six-armed pixel shapes as the original player skin.
const PIXEL_RUNS: Record<SnowflakeSize, [x: number, y: number, width: number, height: number][]> = {
  2: [[0, 0, 2, 2]],
  3: [[1, 0, 1, 1], [0, 1, 3, 1], [1, 2, 1, 1]],
  4: [[1, 0, 2, 1], [0, 1, 4, 2], [1, 3, 2, 1]],
  5: [[1, 0, 1, 1], [3, 0, 1, 1], [0, 1, 5, 1], [1, 2, 3, 1], [0, 3, 5, 1], [1, 4, 1, 1], [3, 4, 1, 1]],
};

export function drawSnowflake(context: CanvasRenderingContext2D, x: number, y: number, size: SnowflakeSize, cell: number) {
  for (const [dx, dy, width, height] of PIXEL_RUNS[size]) {
    context.fillRect(x + dx * cell, y + dy * cell, width * cell, height * cell);
  }
}

const RESULT_SNOW_PATTERNS = {
  cross: ['.#.', '###', '.#.'],
  diamond: ['.#.', '#.#', '.#.'],
  crystal: ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'],
} as const;
export type ResultSnowShape = keyof typeof RESULT_SNOW_PATTERNS;

const RESULT_SNOW_RUNS = {
  cross: snowRuns(RESULT_SNOW_PATTERNS.cross),
  diamond: snowRuns(RESULT_SNOW_PATTERNS.diamond),
  crystal: snowRuns(RESULT_SNOW_PATTERNS.crystal),
};

function snowRuns(pattern: readonly string[]) {
  return pattern.flatMap((row, y) =>
    Array.from(row.matchAll(/#+/g), ({ index, 0: run }) => ({ x: index, y, width: run.length })),
  );
}

export function drawResultSnowflake(context: CanvasRenderingContext2D, centerX: number, centerY: number, shape: ResultSnowShape, cell: number) {
  const half = RESULT_SNOW_PATTERNS[shape].length * cell / 2;
  const left = Math.round(centerX - half), top = Math.round(centerY - half);
  for (const { x, y, width } of RESULT_SNOW_RUNS[shape]) {
    context.fillRect(left + x * cell, top + y * cell, width * cell, cell);
  }
}
