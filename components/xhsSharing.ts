import { getXhsClientVersion } from './xhsWeeklyRank';

interface ShareBridge {
  share?: (options: { type: 'image'; image_resource: string }) => Promise<unknown>;
  saveImageToPhotosAlbum?: (options: { filePath: string }) => Promise<unknown>;
}

export async function shareXhsResult(file: Blob) {
  const { xhs } = window as Window & { xhs?: { miniTool?: ShareBridge } };
  const bridge = xhs?.miniTool;
  const version = await getXhsClientVersion();
  const share = version !== null && version >= 9530 ? bridge?.share : undefined;
  const save = version !== null && version >= 9420 ? bridge?.saveImageToPhotosAlbum : undefined;
  if (typeof share !== 'function' && typeof save !== 'function') throw new Error('客户端暂不支持分享战报');

  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  if (typeof share === 'function') {
    await share.call(bridge, { type: 'image', image_resource: data });
    return 'shared';
  }
  await save!.call(bridge, { filePath: data });
  return 'saved';
}
