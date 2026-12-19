/**
 * 画面ごとのタイマーやイベントをまとめて管理し、画面を離れるときに一括で止める。
 */
export class Scope {
  private disposed = false;
  private timeouts = new Set<number>();
  private rafs = new Set<number>();
  private cleanups: Array<() => void> = [];

  get alive(): boolean {
    return !this.disposed;
  }

  timeout(fn: () => void, ms: number): number {
    if (this.disposed) return -1;
    const id = window.setTimeout(() => {
      this.timeouts.delete(id);
      if (!this.disposed) fn();
    }, ms);
    this.timeouts.add(id);
    return id;
  }

  clearTimeout(id: number): void {
    window.clearTimeout(id);
    this.timeouts.delete(id);
  }

  /** ms 待つ。画面を離れた後は解決しない（後続の処理が走らない） */
  wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.timeout(resolve, ms);
    });
  }

  /** 毎フレーム fn を呼ぶ。戻り値で止める */
  loop(fn: (now: number) => void): () => void {
    let id = 0;
    let running = true;
    const tick = (now: number) => {
      this.rafs.delete(id);
      if (!running || this.disposed) return;
      fn(now);
      id = requestAnimationFrame(tick);
      this.rafs.add(id);
    };
    id = requestAnimationFrame(tick);
    this.rafs.add(id);
    return () => {
      running = false;
      cancelAnimationFrame(id);
      this.rafs.delete(id);
    };
  }

  listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement | Document | Window,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void {
    const handler = fn as EventListener;
    target.addEventListener(type, handler, opts);
    this.cleanups.push(() => target.removeEventListener(type, handler, opts));
  }

  onDispose(fn: () => void): void {
    this.cleanups.push(fn);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.timeouts.forEach((id) => window.clearTimeout(id));
    this.rafs.forEach((id) => cancelAnimationFrame(id));
    this.timeouts.clear();
    this.rafs.clear();
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
  }
}
