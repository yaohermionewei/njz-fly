import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PixelIcon } from './PixelUI';
import type { SongInfo } from './songCatalog';

/** Song text: the English pixel face, with Cubic 11 for any CJK title or artist. */
const SONG_FONT = "'NJZPixelEn', 'NJZPixelZh', monospace";
/**
 * Two colours only: white for song titles, and one cool periwinkle (the
 * secondary keycap face) for everything else — frames, icon, artist, caret.
 */
const SONG_ACCENT = '#bccaf5';

/** A small pixel chevron (5×3 cells, one-cell line), pointing down or up. */
const Caret: React.FC<{ cell: number; up: boolean }> = ({ cell, up }) => (
  <svg aria-hidden="true" width={5 * cell} height={3 * cell} viewBox="0 0 5 3" shapeRendering="crispEdges" fill="currentColor" style={{ transform: up ? 'scaleY(-1)' : undefined }}>
    <rect x={0} y={0} width={1} height={1} />
    <rect x={4} y={0} width={1} height={1} />
    <rect x={1} y={1} width={1} height={1} />
    <rect x={3} y={1} width={1} height={1} />
    <rect x={2} y={2} width={1} height={1} />
  </svg>
);

/** Layout size of an element (the game root may be rotated, so never bounding rects). */
function useLayoutSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/**
 * The game's pixel frame (same corner rule as the keycap buttons: a three-step
 * stair at each corner, short horizontal runs of 2/1/1 stroke widths), drawn on
 * a 1 CSS px grid with a `stroke`-px edge so a box half as tall as the touch
 * buttons gets a corner half as long instead of a rounded-looking one.
 * `steps` are the outer insets of the first rows, in stroke widths.
 */
const SteppedFrame: React.FC<{ stroke: number; color: string; fill: string; steps?: number[] }> = ({ stroke, color, fill, steps = [2, 1, 0.5] }) => {
  const [ref, size] = useLayoutSize<HTMLSpanElement>();
  const w = Math.round(size.width);
  const h = Math.round(size.height);
  const px = steps.map((step) => Math.round(step * stroke));
  const outer = (row: number) => (row < 0 || row >= h ? Infinity : px[Math.min(row, h - 1 - row)] ?? 0);
  const rows: React.ReactNode[] = [];
  for (let row = 0; row < h; row += 1) {
    const o = outer(row);
    if (row < stroke || row >= h - stroke) {
      rows.push(<rect key={row} x={o} y={row} width={w - o * 2} height={1} fill={color} />);
      continue;
    }
    let inner = 0;
    for (let d = 1 - stroke; d < stroke; d += 1) inner = Math.max(inner, outer(row + d));
    inner += stroke;
    rows.push(
      <g key={row}>
        <rect x={o} y={row} width={inner - o} height={1} fill={color} />
        <rect x={w - inner} y={row} width={inner - o} height={1} fill={color} />
        {fill !== 'none' && <rect x={inner} y={row} width={w - inner * 2} height={1} fill={fill} />}
      </g>,
    );
  }
  return (
    <span ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 block">
      {w > 0 && h > 0 && <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" shapeRendering="crispEdges">{rows}</svg>}
    </span>
  );
};

/** A flat fill with the same stepped corners and no edge (the picked row). */
const SteppedFill: React.FC<{ fill: string; steps?: number[] }> = ({ fill, steps = [2, 1] }) => {
  const [ref, size] = useLayoutSize<HTMLSpanElement>();
  const w = Math.round(size.width);
  const h = Math.round(size.height);
  return (
    <span ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 block">
      {w > 0 && h > 0 && (
        <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" shapeRendering="crispEdges" fill={fill}>
          {Array.from({ length: h }, (_, row) => {
            const inset = steps[Math.min(row, h - 1 - row)] ?? 0;
            return <rect key={row} x={inset} y={row} width={w - inset * 2} height={1} />;
          })}
        </svg>
      )}
    </span>
  );
};

/**
 * One line of text that never widens its box: if it does not fit, it scrolls
 * round like a marquee (a short rest at the start of each lap), with soft edges.
 */
const Marquee: React.FC<{ children: React.ReactNode; className?: string; style?: React.CSSProperties }> = ({ children, className = '', style }) => {
  const boxRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(0);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;
    const update = () => setOverflow(text.scrollWidth > box.clientWidth + 1 ? text.scrollWidth : 0);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    observer.observe(text);
    // The pixel font may arrive after the first layout.
    void document.fonts?.ready.then(update);
    return () => observer.disconnect();
  }, [children]);
  const gap = 32;
  const lap = overflow + gap;
  return (
    <span ref={boxRef} className={`song-marquee ${overflow ? 'song-marquee-moving' : ''} ${className}`} style={style}>
      <span
        className="song-marquee-track"
        style={overflow ? { ['--marquee-lap' as string]: `${-lap}px`, animationDuration: `${(lap / 26 + 1.6).toFixed(2)}s` } : undefined}
      >
        <span ref={textRef} className="whitespace-nowrap">{children}</span>
        {overflow > 0 && <span aria-hidden="true" className="whitespace-nowrap" style={{ paddingLeft: gap }}>{children}</span>}
      </span>
    </span>
  );
};

const SongLine: React.FC<{ song: SongInfo }> = ({ song }) => (
  <>
    <span className="text-white">{song.title}</span>
    <span style={{ color: SONG_ACCENT }}> - {song.artist}</span>
  </>
);

/**
 * Home-page song picker, right above the start button and exactly as wide:
 * the current "Title - Artist" (a marquee when too long), with a caret; tap
 * to open the list above it. The parent owns `open` so it can dim the page.
 */
export const SongPicker: React.FC<{
  songs: SongInfo[];
  index: number;
  open: boolean;
  width: number;
  cell: number;
  scale: number;
  onToggle: (open: boolean) => void;
  onPick: (index: number) => void;
}> = ({ songs, index, open, width, cell, scale, onToggle, onPick }) => {
  const entryRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState(0);
  const frameWidth = Math.round(width / cell) * cell;
  const entryHeight = Math.round(Math.round(30 * scale) / cell) * cell;
  const fontSize = Math.round(13 * scale);
  const artistFontSize = Math.round(10 * scale);
  const rowHeight = Math.round(38 * scale);
  const rowGap = cell * 2;
  const pad = cell * 3;
  const gapAbove = cell * 4;
  const song = songs[index];
  const availableHeight = space - gapAbove - 12 - pad * 2;
  const fitsAllSongs = availableHeight >= songs.length * rowHeight;
  // The title and artist are centered together. Cut through the title itself for the scroll cue.
  const previewHeight = (rowHeight - artistFontSize - rowGap) / 2;
  const fullRows = fitsAllSongs ? songs.length : Math.max(1, Math.floor((availableHeight - previewHeight) / rowHeight));
  const listHeight = fullRows * rowHeight + (fitsAllSongs ? 0 : previewHeight);

  // Room above the entry inside the home page (layout offsets: the root may be rotated).
  useLayoutEffect(() => {
    if (!open) return;
    const home = entryRef.current?.closest<HTMLElement>('.home-screen');
    if (!home) return;
    const update = () => {
      let top = 0;
      let element: HTMLElement | null = entryRef.current;
      while (element && element !== home) {
        top += element.offsetTop;
        element = element.offsetParent as HTMLElement | null;
      }
      setSpace(top);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(home);
    return () => observer.disconnect();
  }, [open, entryHeight]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!open || !list) return;
    // Bring the selection into a full row while keeping the bottom preview aligned.
    list.scrollTop = Math.max(0, index - fullRows + 1) * rowHeight;
    list.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [open, index, rowHeight, listHeight, fullRows]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onToggle(false);
      entryRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onToggle]);

  return (
    <div className="relative" style={{ width: frameWidth }}>
      <button
        ref={entryRef}
        type="button"
        onClick={() => onToggle(!open)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`选择歌曲，当前：${song.title} - ${song.artist}`}
        title={`${song.title} - ${song.artist}`}
        className="song-entry pixel-control relative flex items-center text-left"
        style={{ width: frameWidth, height: entryHeight, fontFamily: SONG_FONT, fontSize, gap: cell * 3, paddingLeft: cell * 5, paddingRight: cell * 5 }}
      >
        <SteppedFrame stroke={cell} color={SONG_ACCENT} fill="rgba(10, 14, 44, 0.6)" />
        <span className="relative flex shrink-0" style={{ color: SONG_ACCENT }}><PixelIcon name="music" size={Math.round(13 * Math.min(scale, 1.2))} trim /></span>
        <Marquee key={song.id} className="relative min-w-0 flex-1 leading-none">
          <SongLine song={song} />
        </Marquee>
        <span className="relative flex shrink-0" style={{ color: SONG_ACCENT }}><Caret cell={cell} up={open} /></span>
      </button>

      {open && (
        <div className="song-list absolute left-0" style={{ bottom: entryHeight + gapAbove, width: frameWidth, height: listHeight + pad * 2 }}>
          <SteppedFrame stroke={cell} color={SONG_ACCENT} fill="rgba(14, 20, 60, 0.96)" />
          <div
            ref={listRef}
            role="radiogroup"
            aria-label="选择歌曲"
            className="absolute overflow-y-auto overscroll-contain"
            style={{ inset: pad, fontFamily: SONG_FONT }}
          >
            {songs.map((entry, row) => {
              const selected = row === index;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onPick(row)}
                  className="song-row relative flex w-full items-center text-left"
                  style={{ height: rowHeight, gap: cell * 3, paddingLeft: cell * 4, paddingRight: cell * 4 }}
                >
                  {selected && <SteppedFill fill="rgba(188, 202, 245, 0.16)" />}
                  <span className="relative flex w-[13px] shrink-0 justify-center" style={{ color: SONG_ACCENT }}>
                    {selected && <PixelIcon name="music" size={Math.round(13 * Math.min(scale, 1.2))} trim />}
                  </span>
                  <span className="relative flex min-w-0 flex-1 flex-col justify-center" style={{ gap: rowGap }}>
                    <Marquee className="leading-none" style={{ fontSize }}>
                      <span className="text-white">{entry.title}</span>
                    </Marquee>
                    <Marquee className="leading-none" style={{ fontSize: artistFontSize, color: SONG_ACCENT }}>{entry.artist}</Marquee>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
