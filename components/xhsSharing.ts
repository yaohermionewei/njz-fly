import { formatWeeklyRank, getXhsClientVersion, type WeeklyRank } from './xhsWeeklyRank';

interface NoteOptions {
  title: string;
  content: string;
  pageType?: 'photo_publish';
  mediaInfo: { image_resources: { url: string }[] };
}

interface NoteBridge {
  postNote?: (options: NoteOptions) => Promise<unknown>;
}

export async function postResultNote(file: Blob, songTitle: string, score: number, rank: WeeklyRank | null) {
  const { xhs } = window as Window & { xhs?: { miniTool?: NoteBridge } };
  const bridge = xhs?.miniTool;
  if (typeof bridge?.postNote !== 'function') throw new Error('当前客户端无法打开发笔记页');

  const imageUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const version = await getXhsClientVersion().catch(() => null);
  const rankLine = rank === null ? '' : `\n我的本曲周榜排名：${formatWeeklyRank(rank)}。`;
  try {
    await bridge.postNote({
      title: '我的飞越冬夜战报',
      content: `跟着《${songTitle}》飞了一局，拿到 ${score} 分。${rankLine}`,
      ...(version !== null && version >= 9430 ? { pageType: 'photo_publish' as const } : {}),
      mediaInfo: { image_resources: [{ url: imageUrl }] },
    });
  } catch (error) {
    // Leaving the native composer is an ordinary way to return to the game.
    const message = (error as { errMsg?: string } | null)?.errMsg;
    if (typeof message === 'string' && /cancel|取消/i.test(message)) return;
    throw error;
  }
}
