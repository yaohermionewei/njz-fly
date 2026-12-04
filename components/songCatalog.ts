import supernaturalAudio from '../songs/Supernatural - 250 Remix.m4a';
import dittoAudio from '../songs/Ditto - 250 Remix.m4a';
import omgAudio from '../songs/OMG - FRNK Remix.m4a';
import hypeBoyAudio from '../songs/Hype Boy - 250 Remix.m4a';
import attentionAudio from '../songs/Attention - 250 Remix.m4a';
import cookieAudio from '../songs/Cookie - FRNK Remix.m4a';
import allIWantForChristmasAudio from '../songs/All I Want for Christmas Is You.m4a';
import lastChristmasAudio from '../songs/Last Christmas.m4a';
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

const song = (id: string, title: string, artist: string, src: string, lufs: number): SongInfo => ({
  id, title, artist, src, sections: SONG_CHARTS[id], totalBars: chartBars(SONG_CHARTS[id]), gain: 10 ** ((-8.3 - lufs) / 20),
});

/** Home-page order; the first is the default. Christmas songs by other artists go here too. */
export const SONGS: SongInfo[] = [
  song('supernatural', 'Supernatural', 'NewJeans', supernaturalAudio, -8.3),
  song('ditto', 'Ditto', 'NewJeans', dittoAudio, -10.2),
  song('omg', 'OMG', 'NewJeans', omgAudio, -7.8),
  song('hypeboy', 'Hype Boy', 'NewJeans', hypeBoyAudio, -7.7),
  song('attention', 'Attention', 'NewJeans', attentionAudio, -7.5),
  song('cookie', 'Cookie', 'NewJeans', cookieAudio, -9.5),
  song('all-i-want-for-christmas-is-you', 'All I Want for Christmas Is You', 'Mariah Carey', allIWantForChristmasAudio, -10.7),
  song('last-christmas', 'Last Christmas', 'Wham!', lastChristmasAudio, -11.5),
];

const STORAGE_KEY = 'njz-fly:song';

/** The last song picked on this device (a convenience only: any failure falls back to the default). */
export function readStoredSong(): number {
  try {
    const index = SONGS.findIndex((entry) => entry.id === localStorage.getItem(STORAGE_KEY));
    return Math.max(0, index);
  } catch {
    return 0;
  }
}

export function storeSong(index: number) {
  try {
    localStorage.setItem(STORAGE_KEY, SONGS[index].id);
  } catch {
    // Private mode or blocked storage: the pick just isn't remembered.
  }
}
