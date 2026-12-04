import audioSources from 'virtual:njz-song-audio';
import { IS_XIAOHONGSHU } from './gameEdition';
import { SONG_LIBRARY } from './songLibrary';
import type { SongSection } from './levelSegments';
import { SONG_CHARTS, chartBars } from './songCharts';

/** A playable BGM: its official title and artist (as shown), the file and its level chart. */
export interface SongInfo {
  id: string;
  title: string;
  artist: string;
  src: string;
  sections: SongSection[];
  totalBars: number;
  /** Gain on top of the BGM volume, evening out loudness (Supernatural = 1). */
  gain: number;
}

/**
 * Files are HE-AAC 32 kbps stereo .m4a (~0.8 MB per song) so the whole
 * Xiaohongshu mini-tool package stays under 10 MB. Gains bring each song to
 * Supernatural's integrated loudness (−8.3 LUFS, measured with ebur128).
 */

const MINI_TOOL_SONGS = SONG_LIBRARY.filter(song => 'board' in song);
export const XHS_BOARD_CONFIG = MINI_TOOL_SONGS.map(song => `${song.id}:${song.board}`).join(',');

/** Home-page order; the first song is the default. */
export const SONGS: SongInfo[] = (IS_XIAOHONGSHU ? MINI_TOOL_SONGS : SONG_LIBRARY)
  .map(({ id, title, artist, lufs }) => ({
    id, title, artist, src: audioSources[id],
    sections: SONG_CHARTS[id],
    totalBars: chartBars(SONG_CHARTS[id]),
    gain: 10 ** ((-8.3 - lufs) / 20),
  }));

const STORAGE_KEY = 'njz-fly:song';

/** The last song picked on this device (a convenience only: any failure falls back to the default). */
export function readStoredSong(): number {
  if (IS_XIAOHONGSHU) return 0;
  try {
    const index = SONGS.findIndex((entry) => entry.id === localStorage.getItem(STORAGE_KEY));
    return Math.max(0, index);
  } catch {
    return 0;
  }
}

export function storeSong(index: number) {
  if (IS_XIAOHONGSHU) return;
  try {
    localStorage.setItem(STORAGE_KEY, SONGS[index].id);
  } catch {
    // Private mode or blocked storage: the pick just isn't remembered.
  }
}
