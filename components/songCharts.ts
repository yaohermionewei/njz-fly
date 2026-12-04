import { SONG_SECTIONS, type SongSection } from './levelSegments';

/**
 * Song structure for each BGM, in level bars (one bar = 4 beats at 109 BPM,
 * ≈2.2 s, the length Supernatural's segments were built for). Other songs
 * are NOT beat-matched: only their sections (where the verses, choruses and
 * breaks fall) and their length are, so the hardest stretches land in the
 * loud parts and the world stops as the song ends.
 *
 * Measured from each file's loudness and bass curve per 2.2 s window
 * (`docs/多歌曲段落对齐.md`). Rules every chart keeps:
 * - starts with the scripted 4-bar 前奏 (tutorial) and ends with the 8-bar
 *   尾奏 (bunny + NJZ bonus screens, then 4 empty bars for the ending);
 * - exactly one '副歌 1' and one '副歌 2': each opens with a sunflower;
 * - total bars ≈ (song length − 6.1 s) / bar, as for Supernatural (84 bars,
 *   191 s), so the members finish appearing ~4 s before the song ends.
 */

const INTRO: SongSection = { name: '前奏', bars: 4, script: ['intro-glide', 'intro-first-pipe', 'rest-breadcrumbs'] };
const OUTRO: SongSection = { name: '尾奏', bars: 8, script: ['bonus-bunny', 'bonus-njz', 'rest-breadcrumbs', 'rest-breadcrumbs', 'rest-breadcrumbs', 'rest-breadcrumbs'] };

const verse = (name: string, bars: number): SongSection => ({ name, bars, wave: [1, 1, 0, 1, 2, 1, 0, 2, 1, 2, 0] });
const bridge = (name: string, bars: number): SongSection => ({ name, bars, wave: [1, 0, 2, 0, 1, 0] });
const chorus = (name: string, bars: number): SongSection => ({ name, bars, wave: [2, 3, 2, 0, 3, 3, 0, 2, 3, 0] });
const finalChorus = (name: string, bars: number): SongSection => ({ name, bars, wave: [2, 3, 0, 2, 3, 3, 0, 3, 2, 3, 0] });
const breakdown = (name: string, bars: number): SongSection => ({ name, bars, wave: [0, 1, 0, 2, 0] });

export const SONG_CHARTS: Record<string, SongSection[]> = {
  // 191 s. The original hand-measured layout (levelSegments' default).
  supernatural: SONG_SECTIONS,
  // 202 s. Quiet, bass-light first half; the drop builds from bar ~56 and peaks at 70–86.
  ditto: [INTRO, verse('主歌 1', 20), bridge('过渡 1', 8), chorus('副歌 1', 16), breakdown('间奏', 8), verse('主歌 2', 10), finalChorus('副歌 2', 15), OUTRO],
  // 210 s. Loud from bar ~20; short dips at 35–47 and 61–65.
  omg: [INTRO, verse('主歌 1', 16), chorus('副歌 1', 15), verse('主歌 2', 12), finalChorus('副歌 2', 16), breakdown('间奏', 4), chorus('副歌 3', 18), OUTRO],
  // 251 s. Breakdown at bars 66–74; the long loud run is 74–98.
  hypeboy: [INTRO, verse('主歌 1', 18), bridge('过渡 1', 16), chorus('副歌 1', 16), verse('主歌 2', 12), breakdown('间奏', 8), finalChorus('副歌 2', 24), bridge('过渡 2', 5), OUTRO],
  // 181 s. Dips at 20–26 and 42–56; choruses at 26–42 and 56–72.
  attention: [INTRO, verse('主歌 1', 16), bridge('过渡 1', 6), chorus('副歌 1', 16), breakdown('间奏', 8), verse('主歌 2', 6), finalChorus('副歌 2', 16), OUTRO],
  // 212 s. Breaks at 16–21 and 44–49, loud almost everywhere else.
  cookie: [INTRO, verse('主歌 1', 12), breakdown('过渡 1', 5), chorus('副歌 1', 16), verse('主歌 2', 7), breakdown('间奏', 5), finalChorus('副歌 2', 16), verse('主歌 3', 8), chorus('副歌 3', 13), OUTRO],
  // 241 s, 107 bars. Full band enters near 53 s, the first full-band refrain near 83 s,
  // the bridge near 147 s and the final refrain near 185 s.
  'all-i-want-for-christmas-is-you': [
    INTRO, breakdown('引子', 16), bridge('过渡', 4), verse('主歌 1', 14), chorus('副歌 1', 8),
    verse('主歌 2', 12), chorus('副歌再现', 9), bridge('桥段', 11), verse('主歌 3', 6), finalChorus('副歌 2', 15), OUTRO,
  ],
  // 266 s, 118 bars. The single version opens with the refrain around 18 s,
  // reprises it near 108 s and returns from the bridge to the final refrain near 198 s.
  'last-christmas': [
    INTRO, breakdown('引子', 4), chorus('副歌 1', 17), breakdown('间奏 1', 8), verse('主歌 1', 16),
    chorus('副歌再现', 16), breakdown('间奏 2', 9), verse('主歌 2', 16), finalChorus('副歌 2', 20), OUTRO,
  ],
};

export const chartBars = (sections: SongSection[]) => sections.reduce((sum, section) => sum + section.bars, 0);
