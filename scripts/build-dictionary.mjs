#!/usr/bin/env node
/**
 * ばくだんしりとり用の辞書を作る（ローカルで手動実行し、出力をコミットする。CI では実行しない）。
 *
 *   node scripts/build-dictionary.mjs [small_lex.csv のパス]
 *
 * 元データ：SudachiDict（Apache License 2.0）の small_lex.csv（V1 形式）。
 *   https://github.com/WorksApplications/SudachiDict の「source csv files」から small_lex.zip を取得して展開する。
 *   パスを省略すると scripts/raw/small_lex.csv を読む（scripts/raw/ は .gitignore 済み）。
 *
 * 出力：
 *   public/dict/words.txt   … 1 行 1 語（ひらがな、五十音順）
 *   public/dict/surface.tsv … 「表記<TAB>読み1,読み2…」（音声認識の結果を読みに直す対応表）
 */
import { createReadStream, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = process.argv[2] ?? join(here, 'raw', 'small_lex.csv');
const outDir = join(root, 'public', 'dict');

const MIN_LEN = 2;
const MAX_LEN = 10;

/** 1 行 1 語のリスト（# 以降はコメント）を読む */
function readList(file) {
  return new Set(
    readFileSync(join(here, file), 'utf8')
      .split('\n')
      .map((l) => l.replace(/#.*/, '').trim())
      .filter(Boolean),
  );
}
const ngWords = readList('ng-words.txt');
const ngProper = readList('ng-proper.txt');

/** カタカナ → ひらがな（ァ〜ヶ。ー はそのまま） */
const toHiragana = (s) => s.replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const KATAKANA_READING = /^[\u30A1-\u30F6\u30FC]+$/;
const HIRAGANA_ONLY = /^[\u3041-\u3096\u30FC]+$/;
/** しりとりで はじめの文字に ならない文字（小さい文字・ー・ん） */
const BAD_FIRST = /^[ぁぃぅぇぉっゃゅょゎゕゖーん]/;

/** ダブルクォート対応の CSV 1 行の分割（small_lex.csv にフィールド内改行はない） */
function splitCsv(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

const words = new Set();
/** @type {Map<string, Set<string>>} */
const surfaces = new Map();
let rows = 0;
let header = null;

const rl = createInterface({ input: createReadStream(src, 'utf8'), crlfDelay: Infinity });
for await (const line of rl) {
  if (!header) {
    header = splitCsv(line);
    if (header[0] !== 'IndexForm' || header[11] !== 'ReadingForm') {
      throw new Error(`想定と違う形式です（V1 形式の small_lex.csv を指定してください）: ${header.slice(0, 12).join(',')}`);
    }
    continue;
  }
  const f = splitCsv(line);
  // 品詞：名詞・普通名詞のみ（固有名詞＝人名・地名・組織名などは入れない）
  if (f[5] !== '名詞' || f[6] !== '普通名詞') continue;
  rows++;
  const reading = f[11];
  if (!KATAKANA_READING.test(reading)) continue;
  const w = toHiragana(reading);
  if (w.length < MIN_LEN || w.length > MAX_LEN) continue;
  if (BAD_FIRST.test(w)) continue;
  if (ngWords.has(w) || ngProper.has(w)) continue;
  words.add(w);

  // 表記 → 読み（ひらがなだけの表記は そのまま読みになるので入れない）
  const surface = f[0].trim().toLowerCase();
  if (!surface || /[\t,]/.test(surface) || HIRAGANA_ONLY.test(surface)) continue;
  if (KATAKANA_READING.test(surface) && toHiragana(surface) === w) continue;
  let set = surfaces.get(surface);
  if (!set) surfaces.set(surface, (set = new Set()));
  set.add(w);
}

const collator = new Intl.Collator('ja');
const sortedWords = [...words].sort((a, b) => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0));
const sortedSurfaces = [...surfaces.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

mkdirSync(outDir, { recursive: true });
const wordsText = sortedWords.join('\n') + '\n';
const surfaceText =
  sortedSurfaces.map((s) => `${s}\t${[...surfaces.get(s)].sort((a, b) => collator.compare(a, b)).join(',')}`).join('\n') +
  '\n';
writeFileSync(join(outDir, 'words.txt'), wordsText);
writeFileSync(join(outDir, 'surface.tsv'), surfaceText);

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const report = (name, text) => {
  const raw = statSync(join(outDir, name)).size;
  const gz = gzipSync(Buffer.from(text), { level: 9 }).length;
  console.log(`${name}: ${raw.toLocaleString()} bytes (${kb(raw)}), gzip ${gz.toLocaleString()} bytes (${kb(gz)})`);
  return gz;
};
console.log(`普通名詞の行: ${rows.toLocaleString()}`);
console.log(`語数: ${sortedWords.length.toLocaleString()} / 表記: ${sortedSurfaces.length.toLocaleString()}`);
const gz = report('words.txt', wordsText) + report('surface.tsv', surfaceText);
console.log(`gzip 合計: ${kb(gz)}`);
