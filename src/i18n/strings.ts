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
  langName: string;

  common: {
    back: string;
    playAgain: string;
    toMenu: string;
    vs: string;
  };

  home: {
    tagline: string;
    howToPlay: string;
    rules: [string, string, string];
    ruleNote: string;
    cpuSection: string;
    chooseDifficulty: string;
    startMatch: string;
    record: (wins: number, losses: number) => string;
    soloSection: string;
    soloNote: string;
    startSolo: string;
    bestScore: (score: number) => string;
    language: string;
  };

  difficulty: Record<Difficulty, string>;
  difficultyNote: Record<Difficulty, string>;

  game: {
    cpuTitle: (difficulty: string) => string;
    soloTitle: string;
    you: string;
    cpu: (difficulty: string) => string;
    score: string;
    best: string;
    won: string;
    lost: string;
    soloOver: string;
    cpuThinking: string;
    yourTurn: string;
    theirTurn: string;
    turnNumber: (turn: number) => string;
    seconds: (value: string) => string;
    handYours: (left: number) => string;
    handTheirs: (left: number) => string;
    handSolo: (left: number) => string;
    matchOver: string;
    stuckYou: string;
    stuckThem: string;
    resign: string;
    restart: string;
  };

  result: {
    eyebrowWin: string;
    eyebrowLose: string;
    eyebrowSolo: string;
    titleWin: string;
    titleLose: string;
    titleSolo: (score: number) => string;
    /** 「あなたが詰んだ（12手）」のような1文をまるごと作る */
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
  langName: '日本語',

  common: {
    back: '‹ もどる',
    playAgain: 'もう一度',
    toMenu: 'メニューへ',
    vs: 'VS',
  },

  home: {
    tagline: '1つの盤面を取り合うブロックパズル',
    howToPlay: '遊び方',
    rules: [
      '8×8の盤面を相手と共有します。自分が置いたブロックは青緑、相手のブロックは桃色で残ります。',
      '手番が来たら、配られた3枚をすべて盤面に置きます。行か列が埋まると、その列が消えます。',
      '配られた手札をどこにも置けなくなった人が負け。相手が置きにくい形を残すのが狙い目です。',
    ],
    ruleNote:
      '消すと盤面が空きますが、その空きは次に置く相手も使えます。消すか、埋めて詰ませるかの読み合いになります。',
    cpuSection: 'CPU対戦',
    chooseDifficulty: '相手の強さを選んでください',
    startMatch: '対戦をはじめる',
    record: (wins, losses) => `通算 ${wins}勝 ${losses}敗`,
    soloSection: 'ひとりで練習',
    soloNote: '持ち時間なし。詰むまでスコアを伸ばします。置き方を試すのに向いています。',
    startSolo: '練習をはじめる',
    bestScore: (score) => `最高スコア ${score}`,
    language: '言語',
  },

  difficulty: {
    easy: 'やさしい',
    normal: 'ふつう',
    hard: 'てごわい',
  },

  difficultyNote: {
    easy: '置ける場所から適当に選ぶ',
    normal: '盤面を整えながら置いてくる',
    hard: 'あなたが置けなくなる形を狙ってくる',
  },

  game: {
    cpuTitle: (difficulty) => `CPU対戦・${difficulty}`,
    soloTitle: 'ひとりで練習',
    you: 'あなた',
    cpu: (difficulty) => `CPU（${difficulty}）`,
    score: 'スコア',
    best: '最高',
    won: '勝ち',
    lost: '負け',
    soloOver: 'おしまい',
    cpuThinking: '相手が置いています…',
    yourTurn: 'あなたの手番',
    theirTurn: '相手の手番',
    turnNumber: (turn) => `${turn} 手目`,
    seconds: (value) => `${value}秒`,
    handYours: (left) => `あなたの手札　残り ${left} 枚`,
    handTheirs: (left) => `相手の手札　残り ${left} 枚`,
    handSolo: (left) => `残り ${left} 枚（すべて置くと次が配られます）`,
    matchOver: '対戦終了',
    stuckYou: '赤いピースを置ける場所が、盤面にありませんでした',
    stuckThem: '相手は赤いピースを置けませんでした',
    resign: '投了',
    restart: 'やり直す',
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
  langName: 'English',

  common: {
    back: '‹ Back',
    playAgain: 'Play again',
    toMenu: 'Menu',
    vs: 'VS',
  },

  home: {
    tagline: 'One board. Two players. Last one who can still place wins.',
    howToPlay: 'How to play',
    rules: [
      'You and your opponent share a single 8×8 board. Your blocks stay teal, theirs stay pink.',
      'On your turn, place all three pieces you are dealt. Any row or column that fills up clears.',
      'Whoever can no longer place a dealt piece loses. Leave your opponent a board they cannot use.',
    ],
    ruleNote:
      'Clearing frees up space — but that space is there for your opponent too. Clear, or fill the board and trap them.',
    cpuSection: 'Play vs CPU',
    chooseDifficulty: 'Pick how strong your opponent is',
    startMatch: 'Start match',
    record: (wins, losses) => `Record: ${wins}W ${losses}L`,
    soloSection: 'Practice alone',
    soloNote: 'No clock. Keep scoring until you run out of moves. Good for learning the shapes.',
    startSolo: 'Start practice',
    bestScore: (score) => `Best score ${score}`,
    language: 'Language',
  },

  difficulty: {
    easy: 'Easy',
    normal: 'Normal',
    hard: 'Ruthless',
  },

  difficultyNote: {
    easy: 'Picks any spot that fits',
    normal: 'Plays to keep the board in its favour',
    hard: 'Hunts for the board you cannot play on',
  },

  game: {
    cpuTitle: (difficulty) => `vs CPU · ${difficulty}`,
    soloTitle: 'Practice',
    you: 'You',
    cpu: (difficulty) => `CPU (${difficulty})`,
    score: 'Score',
    best: 'Best',
    won: 'You win',
    lost: 'You lose',
    soloOver: 'Out of moves',
    cpuThinking: 'Opponent is placing…',
    yourTurn: 'Your turn',
    theirTurn: "Opponent's turn",
    turnNumber: (turn) => `Turn ${turn}`,
    seconds: (value) => `${value}s`,
    handYours: (left) => `Your pieces — ${left} left`,
    handTheirs: (left) => `Opponent's pieces — ${left} left`,
    handSolo: (left) => `${left} left (place all to get three more)`,
    matchOver: 'Match over',
    stuckYou: 'There was nowhere left on the board for the pieces in red',
    stuckThem: 'Your opponent had nowhere to put the pieces in red',
    resign: 'Resign',
    restart: 'Restart',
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
    notYourTurn: "It is not your turn",
    badHandIndex: 'That piece is not in your hand',
    alreadyUsed: 'You have already placed that piece',
    badPosition: 'That is not a valid square',
    cannotPlace: 'That piece does not fit there',
  },
};

export const STRINGS: Record<Lang, Strings> = { ja, en };
export const LANGS: Lang[] = ['ja', 'en'];
