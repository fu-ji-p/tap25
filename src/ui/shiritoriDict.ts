import { buildWordIndex, startCharsFor, type WordIndex } from '../core/bombShiritori';
import { parseSurfaceTsv, type SurfaceMap } from '../core/speechToKana';

/** ばくだんしりとりの辞書（このモードを開いたときに はじめて読み込む） */
export type ShiritoriDict = {
  readonly words: ReadonlySet<string>;
  readonly index: WordIndex;
  readonly surface: SurfaceMap;
  readonly startChars: readonly string[];
};

let loading: Promise<ShiritoriDict> | null = null;

async function fetchText(path: string): Promise<string> {
  const res = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.text();
}

export function loadShiritoriDict(): Promise<ShiritoriDict> {
  loading ??= (async () => {
    const [wordsText, surfaceText] = await Promise.all([fetchText('dict/words.txt'), fetchText('dict/surface.tsv')]);
    const list = wordsText.split('\n').filter(Boolean);
    const index = buildWordIndex(list);
    return { words: new Set(list), index, surface: parseSurfaceTsv(surfaceText), startChars: startCharsFor(index) };
  })().catch((e: unknown) => {
    loading = null; // 次に開いたときに もういちど読み込む
    throw e;
  });
  return loading;
}
