import { isKanaWord, toHiragana, type WordCheck } from './bombShiritori';

/**
 * 音声認識の結果（「林檎」「リンゴ」「りんご。」など）を、マスに入れる ひらがなの読みに直す。
 * 漢字を含むときは辞書の「表記 → 読み」対応表で引く。
 */

export type SurfaceMap = ReadonlyMap<string, readonly string[]>;

/** surface.tsv（表記<TAB>読み1,読み2…）を読む */
export function parseSurfaceTsv(text: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    map.set(line.slice(0, tab), line.slice(tab + 1).trim().split(',').filter(Boolean));
  }
  return map;
}

/** 末尾の句読点・空白・「です」などを取り除く */
export function cleanTranscript(raw: string): string {
  let t = raw.normalize('NFKC');
  t = t.replace(/[\s\u3000]+/g, '');
  t = t.replace(/[。、．，.,!?！？「」『』"'”“’‘・…]+/g, '');
  t = t.replace(/(です|でした|だよ|だね|かな|ですか)$/u, '');
  return t;
}

/** ひとつの結果から、ありうる読みを すべて返す（読めなければ空） */
export function readingsOf(raw: string, surface: SurfaceMap): string[] {
  const t = cleanTranscript(raw);
  if (!t) return [];
  const kana = toHiragana(t);
  if (isKanaWord(kana)) return [kana];
  const found = surface.get(t.toLowerCase());
  return found ? [...found] : [];
}

export type Candidate = { readonly word: string; readonly check: WordCheck };

/** 拾い出す単語の 長さの上限（文字） */
const MAX_PICK_LENGTH = 12;
/** 拾い出して 置ける候補として出す数の上限 */
const MAX_PICKED_OK = 3;
/** 「言いたい単語ではなかった」ことを表す理由（拾い出した単語を優先する） */
const WEAK_REASONS = new Set(['notKana', 'tooShort', 'wrongStart', 'notInDict']);

/**
 * 結果の「うしろの部分」の 単語の読みを 長い順に返す（「えっと うさぎ」→「うさぎ」など）。
 * 前に「えっと」「あのー」が ついた場合だけを 拾う。とちゅうで 切った 部分は 拾わない
 * （「マントヒヒ」から「マント」を 拾うと、言いたかった 単語と 変わってしまうため）。
 * ひらがな・カタカナはそのまま、漢字は 対応表で引く。
 */
export function wordsInside(raw: string, surface: SurfaceMap): string[] {
  const t = cleanTranscript(raw);
  const out: string[] = [];
  for (let i = Math.max(1, t.length - MAX_PICK_LENGTH); i <= t.length - 2; i++) {
    const part = t.slice(i);
    const kana = toHiragana(part);
    if (isKanaWord(kana)) out.push(kana);
    else for (const r of surface.get(part.toLowerCase()) ?? []) out.push(r);
  }
  return out;
}

/**
 * 認識結果の候補（最大 5 件）から、読みの候補を作る。
 * ルール上置ける単語を先に、そのあとに置けない単語（理由つき）を、元の順番のまま並べる。重複は除く。
 *
 * isWord（辞書）を渡すと、結果まるごとが つぎの文字で はじまっていないとき（前に「えっと」など）、
 * 結果の うしろの部分から 辞書にある単語を拾い出す（音声入力用。長い単語を先に、置けるものは 最大 3 件）。
 * まるごとが つぎの文字で はじまるなら、それが言いたかった単語なので 拾い出しはしない
 * （「マントヒヒ」が 辞書になくても「マント」には しない）。
 */
export function candidatesFrom(
  alternatives: readonly string[],
  surface: SurfaceMap,
  check: (word: string) => WordCheck,
  isWord?: (word: string) => boolean,
): Candidate[] {
  const seen = new Set<string>();
  const whole: Candidate[] = [];
  for (const alt of alternatives) {
    for (const word of readingsOf(alt, surface)) {
      if (seen.has(word)) continue;
      seen.add(word);
      whole.push({ word, check: check(word) });
    }
  }
  const wholeOk = whole.filter((c) => c.check.ok);
  const wholeNg = whole.filter((c) => !c.check.ok);
  const connects = (c: Candidate) => c.check.ok || !(c.check.reason === 'notKana' || c.check.reason === 'tooShort' || c.check.reason === 'wrongStart');
  if (!isWord || whole.some(connects)) return [...wholeOk, ...wholeNg];

  const picked: Candidate[] = [];
  for (const alt of alternatives) {
    for (const word of wordsInside(alt, surface)) {
      if (seen.has(word) || !isWord(word)) continue;
      seen.add(word);
      const c = check(word);
      if (!c.ok && (c.reason === 'wrongStart' || c.reason === 'tooShort')) continue;
      picked.push({ word, check: c });
    }
  }
  // 長い単語ほど 言いたかった単語らしい（並べ替えは 安定なので 同じ長さなら 元の順）
  picked.sort((a, b) => b.word.length - a.word.length);
  const weak = (c: Candidate) => !c.check.ok && WEAK_REASONS.has(c.check.reason);
  return [
    ...picked.filter((c) => c.check.ok).slice(0, MAX_PICKED_OK),
    ...wholeNg.filter((c) => !weak(c)),
    ...picked.filter((c) => !c.check.ok),
    ...wholeNg.filter((c) => weak(c)),
  ];
}
