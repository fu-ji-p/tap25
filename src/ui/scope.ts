type PendingTimer = { fn: () => void; due: number; handle: number | null };

/**
 * 画面ごとのタイマーやイベントをまとめて管理し、画面を離れるときに一括で止める。
 *
 * 一時停止もできる（アプリが裏に回ったとき）。止めているあいだは
 * - now() が進まない（タイムに 止めていた時間を ふくめない）
 * - timeout / wait は 残り時間を おぼえて止まり、再開すると 続きから数える
 * - loop の関数は 呼ばない
 */
export class Scope {
  private disposed = false;
  private timers = new Map<number, PendingTimer>();
  private nextTimerId = 1;
  private rafs = new Set<number>();
  private cleanups: Array<() => void> = [];
  private pausedAt: number | null = null;
  private pausedTotal = 0;

  get alive(): boolean {
    return !this.disposed;
  }

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  /** この画面の時計（ミリ秒）。一時停止していた時間は ふくまない */
  now(): number {
    return (this.pausedAt ?? performance.now()) - this.pausedTotal;
  }

  timeout(fn: () => void, ms: number): number {
    if (this.disposed) return -1;
    const id = this.nextTimerId++;
    const timer: PendingTimer = { fn, due: this.now() + ms, handle: null };
    this.timers.set(id, timer);
    if (!this.paused) this.arm(id, timer);
    return id;
  }

  private arm(id: number, timer: PendingTimer): void {
    timer.handle = window.setTimeout(() => {
      this.timers.delete(id);
      if (!this.disposed) timer.fn();
    }, Math.max(0, timer.due - this.now()));
  }

  clearTimeout(id: number): void {
    const timer = this.timers.get(id);
    if (timer?.handle != null) window.clearTimeout(timer.handle);
    this.timers.delete(id);
  }

  /** ms 待つ。画面を離れた後は解決しない（後続の処理が走らない）。一時停止中は 待ちも止まる */
  wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.timeout(resolve, ms);
    });
  }

  /** 毎フレーム fn(この画面の時計) を呼ぶ（一時停止中は呼ばない）。戻り値で止める */
  loop(fn: (now: number) => void): () => void {
    let id = 0;
    let running = true;
    const tick = () => {
      this.rafs.delete(id);
      if (!running || this.disposed) return;
      if (!this.paused) fn(this.now());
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

  /** 時計とタイマーを止める */
  pause(): void {
    if (this.paused || this.disposed) return;
    this.pausedAt = performance.now();
    this.timers.forEach((timer) => {
      if (timer.handle != null) window.clearTimeout(timer.handle);
      timer.handle = null;
    });
  }

  /** 止めたところから 時計とタイマーを動かす */
  resume(): void {
    if (this.pausedAt === null || this.disposed) return;
    this.pausedTotal += performance.now() - this.pausedAt;
    this.pausedAt = null;
    this.timers.forEach((timer, id) => this.arm(id, timer));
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
    this.timers.forEach((timer) => {
      if (timer.handle != null) window.clearTimeout(timer.handle);
    });
    this.rafs.forEach((id) => cancelAnimationFrame(id));
    this.timers.clear();
    this.rafs.clear();
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
  }
}
