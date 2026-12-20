/**
 * 効果音（Web Audio API で生成。音声ファイルは使わない）と振動。
 * 設定は getSettings() で毎回読むので、設定画面の変更がすぐ反映される。
 */

export type SoundName = 'correct' | 'wrong' | 'clear' | 'gameover' | 'bomb';

type Settings = { sound: boolean; vibration: boolean };

let getSettings: () => Settings = () => ({ sound: true, vibration: true });
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

type AudioCtor = typeof AudioContext;

function audioCtor(): AudioCtor | null {
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** AudioContext を用意し、止まっていれば再開する（ユーザー操作の中で呼ぶ） */
function ensureContext(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor = audioCtor();
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

/**
 * 起動時に 1 回呼ぶ。iOS Safari は最初のユーザー操作の中で AudioContext を
 * resume しないと音が出ないため、タッチ・クリック・キー入力で解錠する。
 */
export function initFeedback(settings: () => Settings): void {
  getSettings = settings;
  const unlock = () => {
    if (!getSettings().sound) return;
    const c = ensureContext();
    if (c && c.state === 'running') {
      UNLOCK_EVENTS.forEach((t) => document.removeEventListener(t, unlock, true));
    }
  };
  UNLOCK_EVENTS.forEach((t) => document.addEventListener(t, unlock, { capture: true, passive: true }));
  // バックグラウンドから戻ったときに止まっていることがあるので、次の操作で再開する
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx?.state !== 'running') {
      UNLOCK_EVENTS.forEach((t) => document.addEventListener(t, unlock, { capture: true, passive: true }));
    }
  });
}

const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

type Note = { freq: number; start: number; dur: number; type?: OscillatorType; to?: number; vol?: number };

function playNotes(notes: Note[]): void {
  const c = ensureContext();
  if (!c || !master || c.state !== 'running') return;
  const t0 = c.currentTime + 0.005;
  for (const n of notes) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = n.type ?? 'sine';
    const s = t0 + n.start;
    const e = s + n.dur;
    osc.frequency.setValueAtTime(n.freq, s);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, e);
    const vol = n.vol ?? 1;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(vol, s + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, e);
    osc.connect(g);
    g.connect(master);
    osc.start(s);
    osc.stop(e + 0.02);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }
}

const SOUNDS: Record<SoundName, Note[]> = {
  // 短い高めの音
  correct: [{ freq: 1046.5, start: 0, dur: 0.08, type: 'triangle' }],
  // 低い音
  wrong: [{ freq: 196, to: 150, start: 0, dur: 0.22, type: 'square', vol: 0.45 }],
  // 短い上昇メロディ（ド・ミ・ソ・ド）
  clear: [
    { freq: 523.25, start: 0, dur: 0.12, type: 'triangle' },
    { freq: 659.25, start: 0.1, dur: 0.12, type: 'triangle' },
    { freq: 783.99, start: 0.2, dur: 0.12, type: 'triangle' },
    { freq: 1046.5, start: 0.3, dur: 0.32, type: 'triangle' },
  ],
  // ばくだん：低く くずれる音（爆発風）
  bomb: [
    { freq: 220, to: 38, start: 0, dur: 0.55, type: 'sawtooth', vol: 0.7 },
    { freq: 110, to: 30, start: 0.02, dur: 0.7, type: 'square', vol: 0.45 },
    { freq: 1400, to: 200, start: 0, dur: 0.12, type: 'square', vol: 0.25 },
  ],
  // 短い下降音
  gameover: [
    { freq: 392, start: 0, dur: 0.16, type: 'triangle' },
    { freq: 329.63, start: 0.15, dur: 0.16, type: 'triangle' },
    { freq: 261.63, start: 0.3, dur: 0.36, type: 'triangle', to: 220 },
  ],
};

/** 効果音を鳴らす（設定 OFF なら何もしない。失敗してもゲームは止めない） */
export function playSound(name: SoundName): void {
  if (!getSettings().sound) return;
  try {
    playNotes(SOUNDS[name]);
  } catch {
    /* 音が出せない環境では無視 */
  }
}

/** 振動させる（設定 OFF、または非対応端末では何もしない） */
export function vibrate(pattern: number | number[]): void {
  if (!getSettings().vibration) return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* 非対応 */
  }
}

/** よく使う組み合わせ */
export const feedback = {
  correct: () => playSound('correct'),
  wrong: () => {
    playSound('wrong');
    vibrate(80);
  },
  clear: () => playSound('clear'),
  gameover: () => {
    playSound('gameover');
    vibrate([60, 60, 120]);
  },
  bomb: () => {
    playSound('bomb');
    vibrate([40, 30, 160]);
  },
};
