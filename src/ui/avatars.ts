/**
 * プロフィールのアイコン。9×9 のマスに自由にブロックを置いて作る（写真は扱わない）。
 *
 * 保存の形は 81文字 + 背景の1文字の文字列。左上から1行ずつ、'0' が空き、'1'〜'7' が PALETTE の色。
 * 82文字目が背景の色（BACKGROUNDS の番号 '0'〜'7'）。背景の無い81文字のもの（以前のもの）は '0'（暗い地）。
 * サーバーにもこの文字列のまま保存する（../web_task_02 の models/appAccountModel.js と決まりを合わせる）。
 * 色を足すときは PALETTE・BACKGROUNDS の末尾に足し、サーバーとオンラインの許す文字の範囲も広げる。
 *
 * 一から描かなくてもいいように、ひな形（TEMPLATES）も用意してある。
 */
export const AVATAR_SIZE = 9;
export const AVATAR_CELLS = AVATAR_SIZE * AVATAR_SIZE;

/** ブロックの色。番号 1〜7（0 は空き） */
export const PALETTE: readonly string[] = [
  '#35D0BA', // 1 青緑（自分の色）
  '#FF5D8F', // 2 桃色（相手の色）
  '#FFC94A', // 3 金
  '#5B8CFF', // 4 青
  '#A97BFF', // 5 紫
  '#FF8A3D', // 6 橙
  '#E8EDF4', // 7 白
];

/** アイコンの背景の色。番号 0〜7。empty は描くときの空きマスの色（背景より少しだけ違う色） */
export const BACKGROUNDS: readonly { color: string; empty: string }[] = [
  { color: '#1E242D', empty: '#262D37' }, // 0 暗い灰（はじめの色）
  { color: '#FFFFFF', empty: '#EEF1F4' }, // 1 白
  { color: '#E3E7EC', empty: '#D6DBE2' }, // 2 明るい灰
  { color: '#123A36', empty: '#18463F' }, // 3 深い青緑
  { color: '#3A1626', empty: '#451C2E' }, // 4 深い桃色
  { color: '#16223F', empty: '#1D2B4C' }, // 5 紺
  { color: '#FFF4D6', empty: '#F6E8C2' }, // 6 クリーム
  { color: '#D7F3EC', empty: '#C5EBE1' }, // 7 ミント
];

/** 背景の無いアイコンの背景（以前の暗い地） */
export const AVATAR_BACKGROUND = BACKGROUNDS[0].color;
export const AVATAR_EMPTY = BACKGROUNDS[0].empty;

const VALID = new RegExp(`^[0-${PALETTE.length}]{${AVATAR_CELLS}}[0-${BACKGROUNDS.length - 1}]?$`);

export function isValidAvatar(value: unknown): value is string {
  return typeof value === 'string' && VALID.test(value);
}

export const EMPTY_AVATAR = '0'.repeat(AVATAR_CELLS);

/** マスの色（空きなら null） */
export function avatarCellColor(avatar: string, index: number): string | null {
  const n = avatar.charCodeAt(index) - 48;
  return n >= 1 && n <= PALETTE.length ? PALETTE[n - 1] : null;
}

/** 背景の番号（81文字のものは 0） */
export function avatarBackground(avatar: string): number {
  if (avatar.length <= AVATAR_CELLS) return 0;
  const n = avatar.charCodeAt(AVATAR_CELLS) - 48;
  return n >= 0 && n < BACKGROUNDS.length ? n : 0;
}

/** 背景を変える（模様はそのまま） */
export function setAvatarBackground(avatar: string, background: number): string {
  return avatar.slice(0, AVATAR_CELLS) + String(background);
}

export function setAvatarCell(avatar: string, index: number, color: number): string {
  if (index < 0 || index >= AVATAR_CELLS) return avatar;
  return avatar.slice(0, index) + String(color) + avatar.slice(index + 1);
}

/* ------------------------------------------------------------------ ひな形 */

/** 3×3 の模様を、1マス = 3×3 のブロックに広げる */
function fromSmall(pattern: readonly [string, string, string], color: number): string {
  let out = '';
  for (let r = 0; r < AVATAR_SIZE; r++) {
    for (let c = 0; c < AVATAR_SIZE; c++) {
      out += pattern[Math.floor(r / 3)][Math.floor(c / 3)] === '#' ? String(color) : '0';
    }
  }
  return out;
}

/** 9行の文字列から作る。'.' が空き、数字はその色 */
function fromRows(rows: readonly string[]): string {
  return rows.join('').replace(/\./g, '0');
}

export const TEMPLATES: readonly string[] = [
  // 笑った顔
  fromRows([
    '.........',
    '..1...1..',
    '..1...1..',
    '.........',
    '.1.....1.',
    '..11111..',
    '.........',
    '.........',
    '.........',
  ]),
  // ハート
  fromRows([
    '.........',
    '.22...22.',
    '2222.2222',
    '222222222',
    '.2222222.',
    '..22222..',
    '...222...',
    '....2....',
    '.........',
  ]),
  // 星
  fromRows([
    '....3....',
    '....3....',
    '...333...',
    '333333333',
    '.3333333.',
    '..33333..',
    '..33.33..',
    '.33...33.',
    '.3.....3.',
  ]),
  // ブロックを積んだ形
  fromRows([
    '.........',
    '.........',
    '......44.',
    '......44.',
    '..11..44.',
    '..11.....',
    '..112222.',
    '..112222.',
    '.........',
  ]),
  // ねこ
  fromRows([
    '.5.....5.',
    '.55...55.',
    '.5555555.',
    '.57555755',
    '.5555555.',
    '.5552555.',
    '..55555..',
    '.........',
    '.........',
  ]),
  // きのこ
  fromRows([
    '...666...',
    '..66766..',
    '.6666676.',
    '.6766666.',
    '.6666666.',
    '...777...',
    '...777...',
    '...777...',
    '.........',
  ]),
  fromSmall(['#.#', '...', '###'], 1),
  fromSmall(['###', '#.#', '###'], 2),
  fromSmall(['.#.', '###', '.#.'], 3),
  fromSmall(['#..', '##.', '###'], 4),
  fromSmall(['#.#', '.#.', '#.#'], 5),
  fromSmall(['###', '.#.', '.#.'], 6),
];

/** 保存された値をアイコンにする。おかしな値・未設定なら最初のひな形 */
export function avatarOrDefault(value: unknown): string {
  return isValidAvatar(value) ? value : TEMPLATES[0];
}

export function randomTemplate(): string {
  return TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)];
}

/** 結果画面で、CPU（とボット）のアイコンに使う。桃色のロボット */
export const CPU_AVATAR = fromRows([
  '....2....',
  '...222...',
  '.2222222.',
  '.27222722',
  '.2222222.',
  '.2277722.',
  '.2222222.',
  '..2...2..',
  '.22...22.',
]);

/** 結果画面で、オンラインの相手のアイコンに使う（相手のアイコンは受け取っていないため） */
export const OPPONENT_AVATAR = fromRows([
  '.........',
  '..2...2..',
  '..2...2..',
  '.........',
  '.........',
  '..22222..',
  '.2.....2.',
  '.........',
  '.........',
]);
