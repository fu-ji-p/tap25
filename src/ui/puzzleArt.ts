import space from '../assets/puzzle/space.svg?url';
import sunset from '../assets/puzzle/sunset.svg?url';
import lighthouse from '../assets/puzzle/lighthouse.svg?url';

/** スライドパズルの絵（すべてこのアプリ用に描いたオリジナル。ビルドに含まれ、オフラインでも使える） */
export type PuzzleArt = { id: string; name: string; url: string };

export const PUZZLE_ARTS: readonly PuzzleArt[] = [
  { id: 'space', name: 'うちゅうと ロケット', url: space },
  { id: 'sunset', name: 'ゆうやけの やま', url: sunset },
  { id: 'lighthouse', name: 'うみと とうだい', url: lighthouse },
];
