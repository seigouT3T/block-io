/**
 * 表示する文言の対応表（日本語 / 英語）。
 *
 * 数を埋め込む文は、単語をつなぎ合わせると英語が不自然になるので、
 * 文をまるごと作る関数にしてある。
 *
 * ゲームのルール側（src/game）は文言を持たない。
 * エンジンが返すのは 'cannotPlace' のようなコードで、
 * それをここで言葉にしている。
 */
import type { EndReason, PlaceError } from '../game/engine';
import type { Difficulty } from '../game/config';

export type Lang = 'ja' | 'en';

export interface Strings {
  common: {
    back: string;
    close: string;
    playAgain: string;
    toMenu: string;
    cancel: string;
    ok: string;
  };

  tabs: {
    settings: string;
    home: string;
    more: string;
  };

  home: {
    play: string;
  };

  /** 「プレイ」を押したあとのモード選択（オンライン対戦を出すときだけ使う） */
  modes: {
    title: string;
    rank: string;
    rankNote: string;
    cpu: string;
    cpuNote: string;
    private: string;
    privateNote: string;
  };

  settings: {
    title: string;
    language: string;
    difficulty: string;
    haptics: string;
    hapticsNote: string;
  };

  more: {
    title: string;
    howToPlay: string;
    solo: string;
    soloNote: string;
    records: string;
    ranking: string;
    rankingNote: string;
  };

  howTo: {
    title: string;
    rules: [string, string, string];
    note: string;
  };

  records: {
    title: string;
    wins: string;
    losses: string;
    bestScore: string;
    rate: string;
    empty: string;
  };

  difficulty: Record<Difficulty, string>;
  difficultyNote: Record<Difficulty, string>;

  game: {
    you: string;
    opponent: string;
    yourTurn: string;
    theirTurn: string;
    cpuThinking: string;
    turnNumber: (turn: number) => string;
    seconds: (value: string) => string;
    stuckYou: string;
    stuckThem: string;
    /** 対局中に「もどる」を押したとき */
    quitTitle: string;
    quitBody: string;
    quitConfirm: string;
  };

  result: {
    eyebrowWin: string;
    eyebrowLose: string;
    eyebrowSolo: string;
    titleWin: string;
    titleLose: string;
    titleSolo: (score: number) => string;
    /** 「あなたがピースを置けなくなりました（12手）」のような1文をまるごと作る */
    versusReason: (iLost: boolean, reason: EndReason | null, turns: number) => string;
    soloReason: (turns: number) => string;
    newBest: string;
    yourScore: string;
    theirScore: string;
    totalRecord: string;
    recordValue: (wins: number, losses: number) => string;
    bestScore: string;
  };

  error: Record<PlaceError, string>;
}

/* ------------------------------------------------------------------ 日本語 */

const ja: Strings = {
  common: {
    back: '‹ もどる',
    close: '閉じる',
    playAgain: 'もう一度',
    toMenu: 'メニューへ',
    cancel: 'やめる',
    ok: 'OK',
  },

  tabs: { settings: '設定', home: 'ホーム', more: 'さらに表示' },

  home: { play: 'プレイ' },

  modes: {
    title: 'モードを選ぶ',
    rank: 'ランクマッチ',
    rankNote: 'レートの近い相手と対戦する',
    cpu: 'CPU対戦',
    cpuNote: 'すぐに遊べる。通信なし',
    private: 'プライベートマッチ',
    privateNote: '部屋を作って友だちと対戦する',
  },

  settings: {
    title: '設定',
    language: '言語',
    difficulty: 'CPUの強さ',
    haptics: '振動',
    hapticsNote: 'ラインが消えたときに振動する',
  },

  more: {
    title: 'さらに表示',
    howToPlay: '遊び方',
    solo: 'ひとりで練習',
    soloNote: '持ち時間なしでスコアを伸ばす',
    records: '戦績',
    ranking: 'ランキング',
    rankingNote: 'レートの順位を見る',
  },

  howTo: {
    title: '遊び方',
    rules: [
      '8×8の盤面を相手と共有します。自分が置いたブロックは青緑、相手のブロックは桃色で残ります。',
      '手番が来たら、配られた3枚をすべて盤面に置きます。行か列が埋まると、その列が消えます。',
      '配られた手札をどこにも置けなくなった人が負け。相手が置きにくい形を残すのが狙い目です。',
    ],
    note: '消すと盤面が空きますが、その空きは次に置く相手も使えます。消すか、埋めて詰ませるかの読み合いになります。',
  },

  records: {
    title: '戦績',
    wins: '勝ち',
    losses: '負け',
    bestScore: '最高スコア',
    rate: 'レート',
    empty: 'まだ対戦の記録がありません',
  },

  difficulty: { easy: 'やさしい', normal: 'ふつう', hard: 'てごわい' },

  difficultyNote: {
    easy: '置ける場所から適当に選ぶ',
    normal: '盤面を整えながら置いてくる',
    hard: 'あなたが置けなくなる形を狙ってくる',
  },

  game: {
    you: 'あなた',
    opponent: '相手',
    yourTurn: 'あなたの手番',
    theirTurn: '相手の手番',
    cpuThinking: '相手が置いています…',
    turnNumber: (turn) => `${turn} 手目`,
    seconds: (value) => `${value}秒`,
    stuckYou: '置ける場所がありませんでした',
    stuckThem: '相手が置けなくなりました',
    quitTitle: '対戦をやめますか？',
    quitBody: 'この対戦は負けになります。',
    quitConfirm: 'やめる',
  },

  result: {
    eyebrowWin: 'WIN',
    eyebrowLose: 'LOSE',
    eyebrowSolo: 'RESULT',
    titleWin: '勝ち',
    titleLose: '負け',
    titleSolo: (score) => `スコア ${score}`,
    versusReason: (iLost, reason, turns) => {
      const who = iLost ? 'あなた' : '相手';
      const what =
        reason === 'stuck' ? 'ピースを置けなくなりました'
        : reason === 'timeout' ? '時間切れになりました'
        : reason === 'resign' ? '投了しました'
        : reason === 'disconnect' ? '接続が切れました'
        : '終了しました';
      return `${who}が${what}（${turns}手）`;
    },
    soloReason: (turns) => `${turns}手で置けなくなりました`,
    newBest: '自己最高記録！',
    yourScore: 'あなたのスコア',
    theirScore: '相手のスコア',
    totalRecord: '通算',
    recordValue: (wins, losses) => `${wins}勝 ${losses}敗`,
    bestScore: '最高スコア',
  },

  error: {
    finished: 'この対戦はすでに終わっています',
    eliminated: 'あなたは既に脱落しています',
    notYourTurn: 'あなたの手番ではありません',
    badHandIndex: '手札の指定が正しくありません',
    alreadyUsed: 'そのピースは既に置かれています',
    badPosition: '置く場所の指定が正しくありません',
    cannotPlace: 'そこには置けません',
  },
};

/* ------------------------------------------------------------------ 英語 */

const en: Strings = {
  common: {
    back: '‹ Back',
    close: 'Close',
    playAgain: 'Play again',
    toMenu: 'Menu',
    cancel: 'Cancel',
    ok: 'OK',
  },

  tabs: { settings: 'Settings', home: 'Home', more: 'More' },

  home: { play: 'Play' },

  modes: {
    title: 'Choose a mode',
    rank: 'Ranked',
    rankNote: 'Play someone near your rating',
    cpu: 'vs CPU',
    cpuNote: 'Play right now, no connection needed',
    private: 'Private match',
    privateNote: 'Make a room and play a friend',
  },

  settings: {
    title: 'Settings',
    language: 'Language',
    difficulty: 'CPU strength',
    haptics: 'Vibration',
    hapticsNote: 'Buzz when lines clear',
  },

  more: {
    title: 'More',
    howToPlay: 'How to play',
    solo: 'Practice alone',
    soloNote: 'No clock — just keep scoring',
    records: 'Your record',
    ranking: 'Leaderboard',
    rankingNote: 'See where your rating places you',
  },

  howTo: {
    title: 'How to play',
    rules: [
      'You and your opponent share a single 8×8 board. Your blocks stay teal, theirs stay pink.',
      'On your turn, place all three pieces you are dealt. Any row or column that fills up clears.',
      'Whoever can no longer place a dealt piece loses. Leave your opponent a board they cannot use.',
    ],
    note: 'Clearing frees up space — but that space is there for your opponent too. Clear, or fill the board and trap them.',
  },

  records: {
    title: 'Your record',
    wins: 'Wins',
    losses: 'Losses',
    bestScore: 'Best score',
    rate: 'Rating',
    empty: 'No matches played yet',
  },

  difficulty: { easy: 'Easy', normal: 'Normal', hard: 'Ruthless' },

  difficultyNote: {
    easy: 'Picks any spot that fits',
    normal: 'Plays to keep the board in its favour',
    hard: 'Hunts for the board you cannot play on',
  },

  game: {
    you: 'You',
    opponent: 'Opponent',
    yourTurn: 'Your turn',
    theirTurn: "Opponent's turn",
    cpuThinking: 'Opponent is placing…',
    turnNumber: (turn) => `Turn ${turn}`,
    seconds: (value) => `${value}s`,
    stuckYou: 'Nowhere left to place',
    stuckThem: 'Your opponent had nowhere to place',
    quitTitle: 'Leave this match?',
    quitBody: 'It will count as a loss.',
    quitConfirm: 'Leave',
  },

  result: {
    eyebrowWin: 'WIN',
    eyebrowLose: 'LOSE',
    eyebrowSolo: 'RESULT',
    titleWin: 'You win',
    titleLose: 'You lose',
    titleSolo: (score) => `Score ${score}`,
    versusReason: (iLost, reason, turns) => {
      const who = iLost ? 'You' : 'Your opponent';
      const what =
        reason === 'stuck' ? 'ran out of places to play'
        : reason === 'timeout' ? 'ran out of time'
        : reason === 'resign' ? 'resigned'
        : reason === 'disconnect' ? 'disconnected'
        : 'stopped';
      return `${who} ${what} (${turns} turns)`;
    },
    soloReason: (turns) => `Ran out of places to play after ${turns} turns`,
    newBest: 'New personal best!',
    yourScore: 'Your score',
    theirScore: "Opponent's score",
    totalRecord: 'Record',
    recordValue: (wins, losses) => `${wins}W ${losses}L`,
    bestScore: 'Best score',
  },

  error: {
    finished: 'This match is already over',
    eliminated: 'You are already out',
    notYourTurn: 'It is not your turn',
    badHandIndex: 'That piece is not in your hand',
    alreadyUsed: 'You have already placed that piece',
    badPosition: 'That is not a valid square',
    cannotPlace: 'That piece does not fit there',
  },
};

export const STRINGS: Record<Lang, Strings> = { ja, en };
export const LANGS: Lang[] = ['ja', 'en'];
