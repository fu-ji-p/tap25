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

/**
 * 認識結果の候補（最大 5 件）から、読みの候補を作る。
 * ルール上置ける単語を先に、そのあとに置けない単語（理由つき）を、元の順番のまま並べる。重複は除く。
 */
export function candidatesFrom(
  alternatives: readonly string[],
  surface: SurfaceMap,
  check: (word: string) => WordCheck,
): Candidate[] {
  const seen = new Set<string>();
  const all: Candidate[] = [];
  for (const alt of alternatives) {
    for (const word of readingsOf(alt, surface)) {
      if (seen.has(word)) continue;
      seen.add(word);
      all.push({ word, check: check(word) });
    }
  }
  return [...all.filter((c) => c.check.ok), ...all.filter((c) => !c.check.ok)];
}
