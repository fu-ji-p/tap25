import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scope } from '../src/ui/scope';

describe('Scope の一時停止', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    (globalThis as unknown as { window: typeof globalThis }).window = globalThis;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('止めているあいだは now() が進まない', () => {
    const s = new Scope();
    const t0 = s.now();
    vi.advanceTimersByTime(1000);
    expect(s.now() - t0).toBe(1000);
    s.pause();
    vi.advanceTimersByTime(5000);
    expect(s.now() - t0).toBe(1000);
    s.resume();
    vi.advanceTimersByTime(500);
    expect(s.now() - t0).toBe(1500);
  });

  it('timeout は 止めると 残り時間を おぼえて止まり、再開すると 続きから数える', () => {
    const s = new Scope();
    const fn = vi.fn();
    s.timeout(fn, 1000);
    vi.advanceTimersByTime(600);
    s.pause();
    vi.advanceTimersByTime(10_000);
    expect(fn).not.toHaveBeenCalled();
    s.resume();
    vi.advanceTimersByTime(399);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('止めているあいだに 作った timeout は 再開してから 数えはじめる', () => {
    const s = new Scope();
    s.pause();
    const fn = vi.fn();
    s.timeout(fn, 300);
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
    s.resume();
    vi.advanceTimersByTime(300);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('clearTimeout は 止めているあいだでも 効く。dispose で すべて止まる', () => {
    const s = new Scope();
    const a = vi.fn();
    const b = vi.fn();
    const id = s.timeout(a, 100);
    s.timeout(b, 200);
    s.pause();
    s.clearTimeout(id);
    s.resume();
    vi.advanceTimersByTime(150);
    expect(a).not.toHaveBeenCalled();
    s.dispose();
    vi.advanceTimersByTime(1000);
    expect(b).not.toHaveBeenCalled();
  });
});
