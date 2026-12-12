import type { PulseEvent } from './engine';
export type SnapshotStatus = { status: 'saved' | 'failed' | 'skipped' | 'pending'; detail: string };
export interface WritableFile { write(data: Blob): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }
export interface SnapshotDirectory {
  name: string;
  queryPermission?(options: { mode: 'readwrite' }): Promise<string>;
  getDirectoryHandle(name: string, options: { create: boolean }): Promise<SnapshotDirectory>;
  getFileHandle(name: string, options: { create: boolean }): Promise<{ createWritable(): Promise<WritableFile> }>;
}
type PickerWindow = Window & { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<SnapshotDirectory> };
export class EventSnapshots {
  enabled = false;
  directory: SnapshotDirectory | null = null;
  message = '默认关闭；仅在你授权的本地目录保存新事件画面。';
  private generation = 0;
  private pending = 0;
  supported() { return typeof (window as PickerWindow).showDirectoryPicker === 'function'; }
  async choose() {
    if (!this.supported()) { this.message = '此浏览器不支持选择本地目录，请使用支持 File System Access 的桌面浏览器。'; return false; }
    const token = ++this.generation;
    this.enabled = false; this.directory = null;
    try {
      const directory = await (window as PickerWindow).showDirectoryPicker!({mode: 'readwrite'});
      if (token !== this.generation) return false;
      this.directory = directory; this.enabled = true;
      this.message = `已授权 ${directory.name}；只保存之后的新鲜事件帧，刷新后需重新授权。`;
      return true;
    } catch (error) {
      if (token !== this.generation) return false;
      this.message = error && typeof error === 'object' && 'name' in error && error.name === 'AbortError' ? '已取消选择目录，截图保持关闭。' : '目录授权失败，事件记录继续工作。';
      this.enabled = false; this.directory = null; return false;
    }
  }
  disable() { this.generation++; this.enabled = false; this.directory = null; this.message = '事件截图已关闭；已有文件保留在本地目录。'; }
  async save(event: PulseEvent, frame: Promise<Blob | null>): Promise<SnapshotStatus> {
    const directory = this.directory, token = this.generation;
    if (!this.enabled || !directory) return {status: 'skipped', detail: '截图未开启'};
    if (this.pending >= 4) return {status: 'skipped', detail: '本地写入繁忙，跳过截图'};
    this.pending++;
    let stream: WritableFile | undefined;
    try {
      const blob = await frame;
      if (!blob) return {status: 'skipped', detail: '没有新鲜的事件帧，已跳过截图'};
      if (!this.enabled || token !== this.generation) return {status: 'skipped', detail: '截图已关闭或目录已更换'};
      if (directory.queryPermission && await directory.queryPermission({mode: 'readwrite'}) !== 'granted') throw Error('permission');
      const date = new Date(event.at), day = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      const type = event.kind.replace(/[^a-z_]/g, '_');
      const folder = await (await directory.getDirectoryHandle(day, {create: true})).getDirectoryHandle(type, {create: true});
      const name = `${date.toISOString().replace(/[:.]/g, '-')}-${event.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)}.jpg`;
      if (!this.enabled || token !== this.generation) return {status: 'skipped', detail: '截图已关闭或目录已更换'};
      stream = await (await folder.getFileHandle(name, {create: true})).createWritable();
      if (!this.enabled || token !== this.generation) { await stream.abort?.(); stream = undefined; return {status:'skipped',detail:'截图已关闭或目录已更换'}; }
      await stream.write(blob); await stream.close(); stream = undefined;
      return {status: 'saved', detail: `${day}/${type}/${name}`};
    } catch {
      try { await stream?.abort?.(); } catch { /* Event delivery never depends on disk writes. */ }
      return {status: 'failed', detail: '本地保存失败：请检查目录权限和可用空间后重新授权'};
    } finally { this.pending--; }
  }
}
// Draw synchronously at confirmation, before awaiting directory/file operations. Never capture a later frame.
export function captureFreshFrame(video: HTMLVideoElement | null, capturedAt: number, maxAge: number, now = performance.now()): Promise<Blob | null> {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight || now < capturedAt || now - capturedAt > maxAge) return Promise.resolve(null);
  try {
    const canvas = document.createElement('canvas'), scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d'); if (!context) return Promise.resolve(null);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .85));
  } catch { return Promise.resolve(null); }
}
