import { SPEECH_READY_FALLBACK_MS, SPEECH_WATCHDOG_MS } from '../config';

/**
 * ブラウザ標準の音声認識（Web Speech API）の薄いラッパー。
 * 外部の API や音声ファイルの送信は しない（認識そのものは ブラウザに まかせる）。
 * 認識部分を差し替えられるよう、ゲームは この Listener だけを使う。
 */

type Alternative = { transcript: string };
type ResultItem = { isFinal: boolean; length: number; [i: number]: Alternative };
type RecognitionEvent = { resultIndex: number; results: { length: number; [i: number]: ResultItem } };
type RecognitionErrorEvent = { error: string };
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** この端末・ブラウザで音声認識が使えるか */
export const speechAvailable = (): boolean => recognitionCtor() !== null;

export type ListenHandlers = {
  /** マイクが 音を拾い始めた（ここから話してもらう）。早く話すと 最初の音が欠けるため */
  onReady?(): void;
  /** 途中の結果（薄く表示する） */
  onInterim(text: string): void;
  /** 聞き取りが終わった。alternatives は 確定した結果の候補（最大 5 件、なければ空）、error は エラーの種類 */
  onDone(alternatives: string[], error: string | null): void;
};

export interface Listener {
  readonly listening: boolean;
  start(handlers: ListenHandlers): boolean;
  /** 聞き取りを中止する（onDone は error 'aborted' で呼ばれる） */
  abort(): void;
}

/** 音声認識が使えなければ null */
export function createListener(): Listener | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  let current: Recognition | null = null;
  let finish: ((alts: string[], error: string | null) => void) | null = null;

  return {
    get listening() {
      return current !== null;
    },
    start(handlers) {
      if (current) return false;
      let rec: Recognition;
      try {
        rec = new Ctor();
      } catch {
        return false;
      }
      rec.lang = 'ja-JP';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      let alts: string[] = [];
      let error: string | null = null;
      let done = false;
      let gotSomething = false;
      let ready = false;
      let readyFallback = 0;
      const markReady = () => {
        if (ready || done) return;
        ready = true;
        window.clearTimeout(readyFallback);
        handlers.onReady?.();
      };
      // 結果もエラーも来ないまま止まってしまう端末のために、時間で打ち切る
      const watchdog = window.setTimeout(() => {
        if (!gotSomething) {
          error = 'timeout';
          try {
            rec.abort();
          } catch {
            /* 無視 */
          }
          end();
        }
      }, SPEECH_WATCHDOG_MS);
      const end = () => {
        if (done) return;
        done = true;
        window.clearTimeout(watchdog);
        window.clearTimeout(readyFallback);
        current = null;
        finish = null;
        handlers.onDone(alts, alts.length > 0 ? null : error);
      };
      finish = (a, e) => {
        alts = a;
        error = e;
        end();
      };
      // ふつうは audiostart で「どうぞ」。来ない端末のために start のあと少し待って出す
      rec.onaudiostart = markReady;
      rec.onstart = () => {
        readyFallback = window.setTimeout(markReady, SPEECH_READY_FALLBACK_MS);
      };
      rec.onresult = (e) => {
        gotSomething = true;
        markReady();
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (!r) continue;
          if (r.isFinal) {
            const list: string[] = [];
            for (let j = 0; j < r.length; j++) {
              const t = r[j]?.transcript?.trim();
              if (t) list.push(t);
            }
            alts = list;
          } else {
            handlers.onInterim(r[0]?.transcript ?? '');
          }
        }
      };
      rec.onerror = (e) => {
        gotSomething = true;
        error = e.error || 'unknown';
      };
      rec.onend = end;
      current = rec;
      try {
        rec.start();
      } catch {
        current = null;
        window.clearTimeout(watchdog);
        return false;
      }
      return true;
    },
    abort() {
      const rec = current;
      if (!rec) return;
      try {
        rec.abort();
      } catch {
        /* 無視 */
      }
      finish?.([], 'aborted');
    },
  };
}

/** エラーの種類 → 子どもにも分かる ことば。keyboard が true なら 文字入力に切り替える */
export function speechErrorInfo(error: string): { message: string; keyboard: boolean } {
  switch (error) {
    case 'no-speech':
      return { message: 'なにも きこえなかったよ。もういちど マイクを おしてね', keyboard: false };
    case 'audio-capture':
      return { message: 'マイクが みつからないよ。もじで いれてね', keyboard: true };
    case 'not-allowed':
    case 'service-not-allowed':
      return { message: 'マイクが つかえないよ。もじで いれてね', keyboard: true };
    case 'network':
      return { message: 'ネットに つながらないので、もじで いれてね', keyboard: true };
    case 'language-not-supported':
      return { message: 'にほんごの ききとりが つかえないよ。もじで いれてね', keyboard: true };
    case 'timeout':
      return { message: 'きこえなかったよ。もういちど マイクを おしてね', keyboard: false };
    default:
      return { message: 'うまく きけなかったよ。もういちど マイクを おしてね', keyboard: false };
  }
}
