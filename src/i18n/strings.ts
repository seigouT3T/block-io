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
import type { ReportReason } from '../account/api';
import type { StampId } from '../social/stamps';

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

  /** ホームに縦に並べるボタン */
  home: {
    play: string;
    solo: string;
    tutorial: string;
    settings: string;
  };

  /** 対戦の前に、相手と自分のプロフィールを見せる画面 */
  intro: {
    titleOnline: string;
    titleCpu: string;
    vs: string;
    tapToStart: string;
    /** 画面全体の読み上げ（相手の名前・自分の名前） */
    a11y: (them: string, me: string) => string;
  };

  /** ランク（レート500ごと。src/game/rank.ts）。ホームのプロフィールの左に印と名前を出す */
  rank: {
    /** 0 = ブロンズ 〜 6 = レジェンド */
    names: readonly string[];
    /** 読み上げ（例：ゴールド ランク） */
    a11y: (name: string) => string;
    /** ランクの欄の、次のランクまでの残り（例：次のダイヤモンドまで あと 260） */
    toNext: (name: string, points: number) => string;
    /** いちばん上のランクにいるとき */
    top: string;
  };

  /** Game Center のランキング（モード選択の下の欄） */
  gameCenter: {
    /** 自分の順位（例：#128） */
    position: (rank: number) => string;
    /** 参加人数と自分のレート（例：4,210人中・1,240） */
    ofTotal: (total: string, rating: string) => string;
    /** まだ順位が無いとき */
    unranked: string;
    openAll: string;
    signedOut: string;
    signedOutHow: string;
    preview: string;
  };

  /** ホームの右上の、連続プレイ日数（どのモードでも1局遊んだ日を数える） */
  streak: {
    label: string;
    /** 数字のあとに付ける単位（日・day/days） */
    unit: (days: number) => string;
    a11y: (days: number) => string;
  };

  /** ログイン（Appleでサインイン）とプロフィール */
  account: {
    /** ホームのプロフィール欄。例: レート 1516 */
    rating: (rating: number) => string;
    /** プロフィール画面の「アカウント」欄の見出しと、サインインのボタンの上に出す説明 */
    accountTitle: string;
    signInLead: string;
    profileTitle: string;
    /** ホームのプロフィール欄を押したときの読み上げ */
    openProfile: string;
    nickname: string;
    nicknameNote: (max: number) => string;
    avatar: string;
    /** プロフィール画面のアイコン（押すと描く画面が開く）の読み上げと、右下の小さな札 */
    editAvatar: string;
    editAvatarBadge: string;
    avatarDesignTitle: string;
    discardTitle: string;
    discard: string;
    keepDrawing: string;
    /** アイコンを描く 9×9 のマス（読み上げ） */
    avatarCanvas: string;
    colorLabel: (n: number) => string;
    eraser: string;
    clearAll: string;
    templates: string;
    templateLabel: (n: number) => string;
    background: string;
    backgroundLabel: (n: number) => string;
    avatarHint: string;
    save: string;
    saved: string;
    signOut: string;
    deleteAccount: string;
    deleteNote: string;
    deleteConfirmTitle: string;
    deleteConfirmBody: string;
    deleteConfirm: string;
    deleted: string;
    /** サーバーが返したエラーのコードを文にする */
    error: (code: string) => string;
  };

  /** ホームのランキング */
  ranking: {
    title: string;
    /** 開発中の見本のとき */
    preview: string;
    empty: string;
    a11y: (rank: number, name: string, rating: number, me: boolean) => string;
    /** 枠を押したときの読み上げ */
    openHint: string;
    players: (n: number) => string;
    searchPlaceholder: string;
    clear: string;
    notFound: (query: string) => string;
  };

  /** プロフィール画面の対戦履歴（直近20件） */
  history: {
    title: (max: number) => string;
    empty: string;
    win: string;
    lose: string;
    /** 決着した日時（例: 11/10 21:05） */
    when: (date: Date) => string;
    turns: (n: number) => string;
    unrated: string;
    /** 1行の読み上げ */
    a11y: (name: string, won: boolean, when: string) => string;
  };

  /** フレンドとチャット（ログインしているときだけ） */
  social: {
    /** プロフィール画面の「フレンド」の行 */
    entry: string;
    entryNote: string;
    title: string;
    rulesTitle: string;
    rulesLead: string;
    rules: string[];
    rulesAgree: string;
    myCode: string;
    share: string;
    shareHint: string;
    shareMessage: (code: string) => string;
    addTitle: string;
    send: string;
    requested: string;
    becameFriends: string;
    incoming: (n: number) => string;
    /** 開発中の見本で動いているときの注意（公開ビルドには出ない） */
    previewNote: string;
    /** フレンドを押したときの吹き出しと、フレンドのプロフィール */
    profile: string;
    chat: string;
    friendCode: string;
    /** 対戦中に相手を押したときの吹き出し */
    addFriend: string;
    requestedShort: string;
    alreadyFriendsShort: string;
    /** ホームのフレンドの並びの読み上げ */
    unread: (n: number) => string;
    accept: string;
    decline: string;
    declineTitle: (name: string) => string;
    friends: (n: number) => string;
    noFriends: string;
    outgoing: string;
    cancelRequest: string;
    cancelRequestTitle: (name: string) => string;
    blockedShow: string;
    blockedTitle: string;
    blockedNone: string;
    unblock: string;
    /** チャット */
    menu: string;
    chatNote: string;
    placeholder: string;
    stamps: string;
    gone: string;
    longPressReport: string;
    invite: string;
    inviteSent: string;
    inviteReceived: string;
    inviteWaiting: string;
    inviteExpired: string;
    join: string;
    reportUser: string;
    reportTitle: string;
    reportBody: string;
    reportReason: Record<ReportReason, string>;
    reported: string;
    block: string;
    blockTitle: (name: string) => string;
    blockBody: string;
    unfriend: string;
    unfriendTitle: (name: string) => string;
    unfriendBody: string;
    error: (code: string) => string;
  };

  /** スタンプの言葉（絵は src/social/stamps.ts） */
  stamps: Record<StampId, string>;

  /** 「プレイ」を押したあと、オンラインの相手を探している間 */
  matching: {
    searching: string;
    /** 見つかったとき（地球儀の演出のあいだ） */
    found: string;
    starting: string;
    secondsLeft: (seconds: number) => string;
    /** 時間内に相手が見つからず、ボット対戦に切り替えるとき */
    noOpponent: (seconds: number) => string;
    /** オンラインにつながらず、ボット対戦に切り替えるとき */
    offline: string;
    startBot: string;
  };

  /** 「プレイ」を押したあとのモード選択（オンライン対戦を出すときだけ使う） */
  modes: {
    title: string;
    rank: string;
    rankNote: string;
    free: string;
    freeNote: string;
    friend: string;
    friendNote: string;
  };

  /** フレンドマッチ（4桁の番号で友だちと対戦） */
  friend: {
    host: string;
    hostNote: string;
    join: string;
    joinNote: string;
    tellCode: string;
    /** 番号の読み上げ（1桁ずつ） */
    codeLabel: (code: string) => string;
    waiting: string;
    enterCode: string;
    enter: string;
    joining: string;
    notFound: string;
    expired: string;
    offline: string;
    retry: string;
  };

  settings: {
    title: string;
    language: string;
    haptics: string;
    hapticsNote: string;
    dragSensitivity: string;
    dragSensitivityNote: string;
    /** 倍率の表示（例: 1.3倍） */
    dragGainValue: (gain: string) => string;
    dragGainStandard: string;
  };

  /** ホームの「ひとりで」から開く一覧 */
  solo: {
    title: string;
    daily: string;
    dailyNote: string;
    puzzles: string;
    puzzlesNote: string;
    trap: string;
    trapNote: string;
    cleanup: string;
    cleanupNote: string;
    survival: string;
    survivalNote: string;
    timeAttack: string;
    timeAttackNote: string;
    /** 一覧の各行の右下に出す進み具合 */
    progressCleared: (cleared: number, total: number) => string;
    progressBestTurns: (best: number) => string;
    progressBestBlocks: (best: number) => string;
    progressNoRecord: string;
    dailyDoneToday: string;
    dailyNotYet: string;
  };

  /** 詰ませ問題・盤面おそうじ・今日の1問・サバイバル・3分チャレンジの対局画面と結果 */
  challenge: {
    trapTitle: string;
    trapLead: string;
    trapHeader: (n: number, total: number) => string;
    trapStatus: string;
    trapTitleClear: (n: number) => string;
    trapReasonClear: string;
    trapTitleMiss: string;
    trapReasonEscaped: string;
    cleanupTitle: string;
    cleanupLead: string;
    cleanupHeader: (n: number, total: number) => string;
    cleanupStatus: string;
    cleanupTitleClear: (n: number) => string;
    cleanupReasonClear: string;
    cleanupTitleMiss: string;
    cleanupReasonLeftover: string;
    /** 一覧のボタンの読み上げ */
    itemLabel: (n: number, cleared: boolean) => string;
    dailyHeader: (month: number, day: number) => string;
    dailyTitleClear: string;
    dailyReasonClear: string;
    survivalHeader: (turns: number) => string;
    survivalStatus: (left: number) => string;
    survivalRiseNext: string;
    timeAttackHeader: (blocks: number) => string;
    timeAttackStatus: string;
    surrenderBodyScore: string;
    scoreEyebrow: string;
    survivalTitle: (turns: number) => string;
    timeAttackTitle: (blocks: number) => string;
    scoreReason: (reason: EndReason | null) => string;
    best: (best: string) => string;
    newBest: string;
    turnsValue: (turns: number) => string;
    blocksValue: (blocks: number) => string;
  };

  /** 問題（決まった盤面に3つのピースを置き切る） */
  puzzles: {
    title: string;
    lead: string;
    /** 一覧のボタンの読み上げ */
    itemLabel: (n: number, cleared: boolean) => string;
    /** 対局画面の上に出す「問題 3 / 30」 */
    header: (n: number, total: number) => string;
    status: string;
    surrenderBody: string;
    eyebrowClear: string;
    eyebrowMiss: string;
    titleClear: (n: number) => string;
    titleMiss: string;
    reasonClear: string;
    reasonStuck: string;
    reasonGaveUp: string;
    allClear: string;
    next: string;
    retry: string;
    toList: string;
  };

  /** 遊び方（実際に動かして覚える） */
  tutorial: {
    skip: string;
    step1: string;
    placed: string;
    step2: string;
    tryHint: string;
    cleared: string;
    oppTurn: string;
    myTurn: string;
    tryBlink: string;
    oneMore: string;
    step4: string;
    doneTitle: string;
    doneBody: string;
    play: string;
    again: string;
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
    rate: string;
    empty: string;
    games: string;
    winRate: string;
    avgTurn: string;
    avgMatch: string;
    bestStreak: string;
    /** 数えられていないとき */
    none: string;
    percent: (rate: number) => string;
    /** 平均ターン時間（例: 8.4秒） */
    seconds: (ms: number) => string;
    /** 平均試合時間（例: 3分12秒） */
    duration: (ms: number) => string;
    streak: (n: number) => string;
    gamesValue: (n: number) => string;
  };

  game: {
    you: string;
    opponent: string;
    yourTurn: string;
    theirTurn: string;
    cpuThinking: string;
    turnNumber: (turn: number) => string;
    stuckYou: string;
    stuckThem: string;
    /** 対局画面の右下のボタンと、押したときの確認 */
    surrender: string;
    surrenderTitle: string;
    surrenderBodyVersus: string;
  };

  result: {
    eyebrowWin: string;
    eyebrowLose: string;
    titleWin: string;
    titleLose: string;
    /** 結果画面の、割れた色の下に出す1行（どちらが勝ったか） */
    youWin: string;
    youLose: string;
    /** 勝敗の画面の下の、次の画面（レートの増減）へ進む案内 */
    tapNext: string;
    /** レートの画面で、ランクが上がった・下がったとき */
    rankUp: string;
    rankDown: string;
    /** 勝敗の画面の下の段：大きな見出しと、1局の記録 */
    victory: string;
    niceFight: string;
    statTime: string;
    statTurns: string;
    statTiles: string;
    statStreak: string;
    loseTag: string;
    /** 「あなたがピースを置けなくなりました（12手）」のような1文をまるごと作る */
    versusReason: (iLost: boolean, reason: EndReason | null, turns: number) => string;
    totalRecord: string;
    recordValue: (wins: number, losses: number) => string;
    /** 対局後のレートと、この対局での増減（例: 1516（+16）） */
    rating: string;
    /** フリーマッチ・フレンドマッチの結果で、レートの欄に出す */
    unrated: string;
    ratingValue: (after: number, diff: number) => string;
    /** 対戦の結果画面（2人のアイコンを並べる） */
    cpuName: string;
    cpuLevel: (difficulty: Difficulty) => string;
    onlineOpponent: string;
    winTag: string;
    /** 負けた側のアイコンの下に付ける短い札 */
    loserTag: (reason: EndReason | null) => string;
    ratingFromTo: (before: string, after: string) => string;
  };

  error: Record<PlaceError, string>;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

  home: { play: 'プレイ', solo: 'ひとりで', tutorial: '遊び方', settings: '設定' },

  intro: {
    titleOnline: '対戦相手が見つかりました',
    titleCpu: 'CPUと対戦します',
    vs: 'VS',
    tapToStart: '画面を押すとすぐ始まります',
    a11y: (them, me) => `${them} 対 ${me}。押すと対局が始まります`,
  },

  rank: {
    names: ['ブロンズ', 'シルバー', 'ゴールド', 'プラチナ', 'ダイヤモンド', 'マスター', 'レジェンド'],
    a11y: (name) => `ランク ${name}`,
    toNext: (name, points) => `次の${name}まで あと ${points}`,
    top: '最高ランク',
  },

  gameCenter: {
    position: (rank) => `#${rank}`,
    ofTotal: (total, rating) => `${total}人中・${rating}`,
    unranked: 'まだ順位がありません',
    openAll: 'Game Center で全部見る ›',
    signedOut: 'Game Center にサインインすると、全世界のランキングが見られます',
    signedOutHow: '設定アプリ →「Game Center」でサインイン',
    preview: '見本',
  },

  streak: {
    label: '連続プレイ',
    unit: () => '日',
    a11y: (days) => `連続プレイ ${days}日`,
  },

  account: {
    rating: (rating) => `レート ${rating}`,
    accountTitle: 'アカウント',
    signInLead: 'サインインすると、ニックネームとレートをアカウントに残せます。機種を変えても引き継げ、フレンドとチャットも使えます',
    profileTitle: 'プロフィール',
    openProfile: 'プロフィールを開く',
    nickname: 'ニックネーム',
    nicknameNote: (max) => `${max}文字まで`,
    avatar: 'アイコン',
    editAvatar: 'アイコンを描く',
    editAvatarBadge: '描く',
    avatarDesignTitle: 'アイコンを描く',
    discardTitle: '描いたアイコンを捨てますか？',
    discard: '捨てる',
    keepDrawing: '描きつづける',
    avatarCanvas: 'アイコンを描くマス。指でなぞるとブロックを置きます',
    colorLabel: (n) => `色${n}`,
    eraser: '消しゴム',
    clearAll: 'ぜんぶ消す',
    templates: 'ひな形から始める',
    templateLabel: (n) => `ひな形${n}`,
    background: '背景の色',
    backgroundLabel: (n) => `背景の色${n}`,
    avatarHint: '指でなぞってブロックを置きます。同じ色のマスから描き始めると消せます',
    save: '保存',
    saved: '保存しました',
    signOut: 'サインアウト',
    deleteAccount: 'アカウントを削除',
    deleteNote: 'ニックネーム・レート・戦績をサーバーから消します。元には戻せません。',
    deleteConfirmTitle: 'アカウントを削除しますか？',
    deleteConfirmBody: 'ニックネーム・レート・戦績がサーバーから消え、元に戻せません。「Appleでサインイン」の連携も解除します。',
    deleteConfirm: '削除する',
    deleted: 'アカウントを削除しました',
    error: (code) =>
      code === 'badNickname' ? 'ニックネームは1〜12文字で、使えない言葉を含まないものにしてください'
      : code === 'network' ? 'サーバーに接続できませんでした。電波のよいところでもう一度お試しください'
      : code === 'tooManyRequests' ? '操作が続いたため、少し時間をおいてからお試しください'
      : code === 'unauthorized' ? 'ログインの期限が切れました。もう一度サインインしてください'
      : code === 'appleRejected' ? 'Appleでサインインできませんでした'
      : 'うまくいきませんでした。しばらくしてからお試しください',
  },

  ranking: {
    title: '全世界ランキング',
    preview: '見本',
    empty: 'まだだれも載っていません',
    a11y: (rank, name, rating, me) => `${rank}位、${name}${me ? '（あなた）' : ''}、レート${rating}`,
    openHint: 'ランキングの画面を開きます',
    players: (n) => `${n.toLocaleString('ja-JP')}人が参加中`,
    searchPlaceholder: 'プレイヤーネームで探す',
    clear: '消す',
    notFound: (q) => `「${q}」を含むプレイヤーは見つかりませんでした`,
  },

  history: {
    title: (max) => `対戦履歴（直近${max}件）`,
    empty: 'まだ対戦していません。プレイから対戦すると、ここに残ります',
    win: '勝ち',
    lose: '負け',
    when: (d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`,
    turns: (n) => `${n}ターン`,
    unrated: 'レートなし',
    a11y: (name, won, when) => `${when}、${name}に${won ? '勝ち' : '負け'}`,
  },

  social: {
    entry: 'フレンド',
    entryNote: 'フレンドコードで友だちを追加して、チャットや対戦ができます',
    title: 'フレンド',
    rulesTitle: 'フレンドとチャットの決まり',
    rulesLead: 'フレンドとチャットを使う前に、次の決まりに同意してください。',
    rules: [
      '人を傷つける言葉・脅し・差別・性的な内容・迷惑な宣伝は送らないでください',
      '住所・電話番号・ほかのアプリの連絡先など、個人の情報を送らないでください',
      '不適切な言葉やリンクは送れないようになっています',
      'いやなメッセージは長押しで通報できます。通報した相手は自動でブロックされます',
      '通報は運営が24時間以内に確認し、決まりを破った人はアカウントを削除します',
    ],
    rulesAgree: '同意してはじめる',
    myCode: 'あなたのフレンドコード',
    share: '送る',
    shareHint: 'フレンドコードをほかのアプリで送ります',
    shareMessage: (code) => `Tiledown でフレンドになろう！フレンドコード: ${code}`,
    addTitle: 'コードで友だちを追加',
    send: '送る',
    requested: 'フレンド申請を送りました',
    becameFriends: 'フレンドになりました',
    incoming: (n) => `届いた申請（${n}）`,
    unread: (n) => `未読${n}件`,
    profile: 'プロフィール',
    chat: 'チャット',
    friendCode: 'フレンドコード',
    addFriend: 'フレンド申請',
    requestedShort: '申請済み',
    alreadyFriendsShort: 'フレンドです',
    previewNote: 'プレビュー：サーバーにつながっていないので、見本のフレンドで動いています（開発中だけの表示）',
    accept: '承認',
    decline: '断る',
    declineTitle: (name) => `${name} さんの申請を断りますか？`,
    friends: (n) => `フレンド（${n}）`,
    noFriends: 'まだフレンドがいません。コードを送り合って追加しましょう',
    outgoing: '送った申請',
    cancelRequest: '取り消す',
    cancelRequestTitle: (name) => `${name} さんへの申請を取り消しますか？`,
    blockedShow: 'ブロックしたユーザー',
    blockedTitle: 'ブロックしたユーザー',
    blockedNone: 'ブロックしたユーザーはいません',
    unblock: '解除',
    menu: 'メニュー',
    chatNote: '人を傷つける言葉は送れません。いやなメッセージは長押しで通報できます',
    placeholder: 'メッセージ',
    stamps: 'スタンプ',
    gone: 'この相手とはチャットできなくなりました',
    longPressReport: '長押しで通報',
    invite: '対戦に誘う',
    inviteSent: '対戦に誘いました',
    inviteReceived: '対戦のお誘い',
    inviteWaiting: '相手が入るのを待っています',
    inviteExpired: '時間切れ',
    join: '参加する',
    reportUser: 'このユーザーを通報',
    reportTitle: '通報する理由',
    reportBody: '通報すると、この相手はブロックされます。運営が内容を確認します',
    reportReason: { abuse: '悪口・嫌がらせ', sexual: '性的な内容', spam: '宣伝・迷惑行為', other: 'その他' },
    reported: '通報しました。ご協力ありがとうございます',
    block: 'ブロック',
    blockTitle: (name) => `${name} さんをブロックしますか？`,
    blockBody: 'フレンドから外れ、メッセージも消えます。相手には知らされません',
    unfriend: 'フレンドを外す',
    unfriendTitle: (name) => `${name} さんをフレンドから外しますか？`,
    unfriendBody: 'これまでのメッセージも消えます',
    error: (code) =>
      code === 'friendNotFound' ? 'そのコードのユーザーが見つかりませんでした'
      : code === 'friendSelf' ? '自分のコードです'
      : code === 'alreadyFriends' ? 'すでにフレンドです'
      : code === 'tooManyFriends' ? 'フレンドの数が上限（100人）に達しています'
      : code === 'ngWord' ? '送れない言葉が含まれています'
      : code === 'noLinks' ? 'リンクは送れません'
      : code === 'badMessage' ? 'このメッセージは送れません'
      : code === 'tooManyRequests' ? '送るのが続いたため、少し時間をおいてからお試しください'
      : code === 'network' ? 'サーバーに接続できませんでした。電波のよいところでもう一度お試しください'
      : code === 'unauthorized' ? 'ログインの期限が切れました。もう一度サインインしてください'
      : 'うまくいきませんでした。しばらくしてからお試しください',
  },

  stamps: {
    hello: 'よろしく！',
    gg: 'いい勝負！',
    again: 'もう1戦！',
    thanks: 'ありがとう',
    nice: 'ナイス！',
    sorry: 'ごめん',
    wow: 'すごい！',
    bye: 'またね',
  },

  matching: {
    searching: '対戦相手を探しています',
    found: '対戦相手が見つかりました',
    starting: 'まもなく始まります',
    secondsLeft: (seconds) => `あと${seconds}秒`,
    noOpponent: (seconds) => `${seconds}秒以内に対戦相手が見つからなかったので、ボットと対戦します`,
    offline: 'オンラインに接続できなかったので、ボットと対戦します',
    startBot: 'はじめる',
  },

  modes: {
    title: 'モードを選ぶ',
    rank: 'ランクマッチ',
    rankNote: '勝つとレートが上がる。相手がいなければCPUと対戦',
    free: 'フリーマッチ',
    freeNote: 'レートは変わらない。気軽に対戦',
    friend: 'フレンドマッチ',
    friendNote: '4桁の番号で友だちと対戦。レートは変わらない',
  },

  friend: {
    host: '部屋を作る',
    hostNote: '番号が出るので、相手に伝える',
    join: '番号で入る',
    joinNote: '相手から聞いた4桁の番号を入れる',
    tellCode: 'この番号を相手に伝えてください',
    codeLabel: (code) => `部屋の番号 ${code.split('').join(' ')}`,
    waiting: '相手が入るのを待っています…',
    enterCode: '4桁の番号を入れてください',
    enter: '入る',
    joining: '部屋を探しています…',
    notFound: 'その番号の部屋が見つかりませんでした。\n番号を確かめてください。',
    expired: '相手が来ないまま時間がたちました。',
    offline: 'つながりませんでした。\n通信できる場所でもう一度お試しください。',
    retry: 'もどる',
  },

  settings: {
    title: '設定',
    language: '言語',
    haptics: '振動',
    hapticsNote: 'ブロックが消えたときに振動する',
    dragSensitivity: 'ドラッグの感度',
    dragSensitivityNote: '指が動いた量の何倍ピースを動かすか。大きいほど、少し動かすだけで盤面に届きます',
    dragGainValue: (gain) => `${gain}倍`,
    dragGainStandard: '標準に戻す',
  },

  solo: {
    title: 'ひとりで',
    daily: '今日の1問',
    dailyNote: '毎日1問ずつ新しい問題。3つのピースを置き切ればクリア',
    puzzles: '問題',
    puzzlesNote: '3つのピースを、ラインを消しながら置き切る',
    trap: '詰ませ問題',
    trapNote: '3つ置いて、相手の次の手札がどこにも入らない盤面にする',
    cleanup: '盤面おそうじ',
    cleanupNote: '3つ置き切って、盤面のブロックをすべて消す',
    survival: 'せり上がりサバイバル',
    survivalNote: '下からブロックがせり上がってくる。何ターン生き残れるか',
    timeAttack: '3分チャレンジ',
    timeAttackNote: '3分のあいだに、ブロックをいくつ消せるか',
    progressCleared: (cleared, total) => `${cleared} / ${total} クリア`,
    progressBestTurns: (best) => `自己ベスト ${best}ターン`,
    progressBestBlocks: (best) => `自己ベスト ${best}ブロック`,
    progressNoRecord: '記録なし',
    dailyDoneToday: '今日はクリア済み',
    dailyNotYet: '今日はまだ',
  },

  challenge: {
    trapTitle: '詰ませ問題',
    trapLead: '手札の3つを置き切ったあと、盤面の上に出ている相手の次の手札3つが、どう置いても置き切れない盤面にすればクリア。縦か横に5つ以上並ぶと消えます。番号が大きいほど難しくなります。',
    trapHeader: (n, total) => `詰ませ ${n} / ${total}`,
    trapStatus: '上の3つが置けない盤面にする',
    trapTitleClear: (n) => `詰ませ${n} クリア`,
    trapReasonClear: '相手の手札が置き切れない盤面になりました',
    trapTitleMiss: '逃げられました',
    trapReasonEscaped: '相手の手札がまだ置き切れます',
    cleanupTitle: '盤面おそうじ',
    cleanupLead: '手札の3つを置き切ったときに、盤面のブロックが1つも残っていなければクリア。縦か横に5つ以上並ぶと消えます。番号が大きいほど難しくなります。',
    cleanupHeader: (n, total) => `おそうじ ${n} / ${total}`,
    cleanupStatus: '3つ置いて、ブロックをすべて消す',
    cleanupTitleClear: (n) => `おそうじ${n} クリア`,
    cleanupReasonClear: '盤面がからっぽになりました',
    cleanupTitleMiss: 'ブロックが残りました',
    cleanupReasonLeftover: '3つ置き切りましたが、消えずに残ったブロックがあります',
    itemLabel: (n, cleared) => `${n}番${cleared ? '（クリア済み）' : ''}`,
    dailyHeader: (month, day) => `${month}月${day}日の1問`,
    dailyTitleClear: '今日の1問 クリア',
    dailyReasonClear: '明日また新しい問題が出ます',
    survivalHeader: (turns) => `${turns}ターン 生存中`,
    survivalStatus: (left) => `あと${left}ターンでせり上がる`,
    survivalRiseNext: '置き切るとせり上がる',
    timeAttackHeader: (blocks) => `${blocks}ブロック`,
    timeAttackStatus: '5つ以上並べて消す',
    surrenderBodyScore: 'ここでやめます。ここまでの記録は残ります。',
    scoreEyebrow: 'RESULT',
    survivalTitle: (turns) => `${turns}ターン 生き残った`,
    timeAttackTitle: (blocks) => `${blocks}ブロック 消した`,
    scoreReason: (reason) =>
      reason === 'overflow' ? 'ブロックがいちばん上まで押し上げられました'
      : reason === 'timeUp' ? '時間切れ'
      : reason === 'resign' ? '途中でやめました'
      : '置ける場所がなくなりました',
    best: (best) => `自己ベスト ${best}`,
    newBest: '自己ベスト更新',
    turnsValue: (turns) => `${turns}ターン`,
    blocksValue: (blocks) => `${blocks}ブロック`,
  },

  puzzles: {
    title: '問題',
    lead: '配られた3つのピースをすべて置ければクリア。そのままでは入らないので、置いてあるブロックとつなげ、縦か横に5つ以上並べて消しながら置きます。番号が大きいほど難しくなります。',
    itemLabel: (n, cleared) => `問題${n}${cleared ? '（クリア済み）' : ''}`,
    header: (n, total) => `問題 ${n} / ${total}`,
    status: '3つとも置けばクリア',
    surrenderBody: 'この問題をここでやめます。',
    eyebrowClear: 'CLEAR',
    eyebrowMiss: 'MISS',
    titleClear: (n) => `問題${n} クリア`,
    titleMiss: '置けなくなりました',
    reasonClear: '3つとも置き切りました',
    reasonStuck: '残りのピースを置ける場所がありません',
    reasonGaveUp: 'この問題をやめました',
    allClear: 'すべての問題をクリアしました',
    next: '次の問題',
    retry: 'もう一度',
    toList: '問題一覧へ',
  },

  tutorial: {
    skip: 'とばす',
    step1: '下のピースを、点滅しているところまで指で運んで置こう',
    placed: 'いいね！ 置けた',
    step2: '縦か横に5つ並ぶと消える。点滅しているところに置いてみよう',
    tryHint: 'おしい！ 点滅しているところに置くと、5つ並んで消えるよ',
    cleared: '消えた！ 消すと盤面に空きができる',
    oppTurn: '手札を全部置いたら相手の番。相手も同じ盤面に、桃色のブロックを置いていく',
    myTurn: 'またあなたの番。相手が置けなくなるように、点滅しているところに2つとも置こう',
    tryBlink: 'おしい！ 点滅しているところに置いてみよう',
    oneMore: 'いいね！ あと1つ',
    step4: '相手の次の手札は、もうどこにも入らない！ 置けなくなった人が負け',
    doneTitle: 'あなたの勝ち！',
    doneBody: '自分は置ける場所を残し、相手は置けなくする。これがこのゲームのすべてです。',
    play: '対戦してみる',
    again: 'もう一度',
  },

  howTo: {
    title: '遊び方',
    rules: [
      '8×8の盤面を相手と共有します。自分のブロックと相手のブロックは色で分かれて残ります（色の組み合わせは対局ごとに変わります）。',
      'ターンが来たら、配られた3枚をすべて盤面に置きます。縦か横にブロックが5つ以上並ぶと、色に関係なく消えます。',
      '配られた手札をどこにも置けなくなった人が負け。相手が置きにくい形を残すのが狙い目です。',
    ],
    note: '消すと盤面が空きますが、その空きは次に置く相手も使えます。消すか、埋めて詰ませるかの読み合いになります。',
  },

  records: {
    title: '戦績',
    wins: '勝ち',
    losses: '負け',
    rate: 'レート',
    empty: 'まだ対戦の記録がありません',
    games: '試合数',
    winRate: '勝率',
    avgTurn: '平均ターン時間',
    avgMatch: '平均試合時間',
    bestStreak: '最大連勝',
    none: '—',
    percent: (r) => `${Math.round(r * 1000) / 10}%`,
    seconds: (ms) => `${(ms / 1000).toFixed(1)}秒`,
    duration: (ms) => {
      const s = Math.round(ms / 1000);
      return s >= 60 ? `${Math.floor(s / 60)}分${s % 60}秒` : `${s}秒`;
    },
    streak: (n) => `${n}連勝`,
    gamesValue: (n) => `${n}試合`,
  },

  game: {
    you: 'あなた',
    opponent: '相手',
    yourTurn: 'あなたのターン',
    theirTurn: '相手のターン',
    cpuThinking: '相手が置いています…',
    turnNumber: (turn) => `${turn}ターン目`,
    stuckYou: '置ける場所がありませんでした',
    stuckThem: '相手が置けなくなりました',
    surrender: '降参',
    surrenderTitle: '降参しますか？',
    surrenderBodyVersus: 'この対戦は負けになります。',
  },

  result: {
    eyebrowWin: 'WIN',
    eyebrowLose: 'LOSE',
    titleWin: '勝ち',
    titleLose: '負け',
    youWin: 'あなたの勝ち',
    youLose: 'あなたの負け',
    tapNext: 'タップして次へ ›',
    rankUp: 'RANK UP!',
    rankDown: 'RANK DOWN',
    victory: 'VICTORY',
    niceFight: 'NICE FIGHT',
    statTime: '試合時間',
    statTurns: 'ターン数',
    statTiles: '置いたタイル',
    statStreak: '連勝',
    loseTag: 'LOSE',
    versusReason: (iLost, reason, turns) => {
      const who = iLost ? 'あなた' : '相手';
      const what =
        reason === 'stuck' ? 'ピースを置けなくなりました'
        : reason === 'timeout' ? '時間切れになりました'
        : reason === 'resign' ? '降参しました'
        : reason === 'disconnect' ? '接続が切れました'
        : '終了しました';
      return `${who}が${what}（${turns}ターン）`;
    },
    totalRecord: '通算',
    recordValue: (wins, losses) => `${wins}勝 ${losses}敗`,
    rating: 'レート',
    unrated: '変わらない（レートなしの対戦）',
    ratingValue: (after, diff) => `${after}（${diff >= 0 ? '+' : '−'}${Math.abs(diff)}）`,
    cpuName: 'CPU',
    cpuLevel: (d) => (d === 'easy' ? 'かんたん' : d === 'normal' ? 'ふつう' : d === 'hard' ? 'つよい' : 'マスター'),
    onlineOpponent: '対戦相手',
    winTag: 'WIN',
    loserTag: (reason) =>
      reason === 'timeout' ? '時間切れ'
      : reason === 'resign' ? '降参'
      : reason === 'disconnect' ? '切断'
      : '置けなくなった',
    ratingFromTo: (before, after) => `${before} → ${after}`,
  },

  error: {
    finished: 'この対戦はすでに終わっています',
    eliminated: 'あなたは既に脱落しています',
    notYourTurn: 'あなたのターンではありません',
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

  home: { play: 'Play', solo: 'Solo', tutorial: 'How to play', settings: 'Settings' },

  intro: {
    titleOnline: 'Opponent found',
    titleCpu: 'You vs the CPU',
    vs: 'VS',
    tapToStart: 'Tap to start now',
    a11y: (them, me) => `${them} versus ${me}. Tap to start the game.`,
  },

  rank: {
    names: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Legend'],
    a11y: (name) => `Rank: ${name}`,
    toNext: (name, points) => `${points} more to ${name}`,
    top: 'Top rank',
  },

  gameCenter: {
    position: (rank) => `#${rank}`,
    ofTotal: (total, rating) => `of ${total} · ${rating}`,
    unranked: 'Not ranked yet',
    openAll: 'See all in Game Center ›',
    signedOut: 'Sign in to Game Center to see the worldwide leaderboard',
    signedOutHow: 'Settings → Game Center',
    preview: 'Sample',
  },

  streak: {
    label: 'Play streak',
    unit: (days) => (days === 1 ? ' day' : ' days'),
    a11y: (days) => `Play streak: ${days} ${days === 1 ? 'day' : 'days'}`,
  },

  account: {
    rating: (rating) => `Rating ${rating}`,
    accountTitle: 'Account',
    signInLead: 'Sign in to keep your nickname and rating in an account, so they follow you to a new device, and to use friends and chat.',
    profileTitle: 'Profile',
    openProfile: 'Open profile',
    nickname: 'Nickname',
    nicknameNote: (max) => `Up to ${max} characters`,
    avatar: 'Icon',
    editAvatar: 'Draw your icon',
    editAvatarBadge: 'Edit',
    avatarDesignTitle: 'Draw your icon',
    discardTitle: 'Discard this drawing?',
    discard: 'Discard',
    keepDrawing: 'Keep drawing',
    avatarCanvas: 'Icon canvas. Drag your finger to place blocks.',
    colorLabel: (n) => `Color ${n}`,
    eraser: 'Eraser',
    clearAll: 'Clear all',
    templates: 'Start from a template',
    templateLabel: (n) => `Template ${n}`,
    background: 'Background',
    backgroundLabel: (n) => `Background ${n}`,
    avatarHint: 'Drag to place blocks. Start on a block of the same color to erase.',
    save: 'Save',
    saved: 'Saved',
    signOut: 'Sign out',
    deleteAccount: 'Delete account',
    deleteNote: 'Removes your nickname, rating and record from our server. This cannot be undone.',
    deleteConfirmTitle: 'Delete your account?',
    deleteConfirmBody: 'Your nickname, rating and record will be removed from our server and cannot be restored. Sign in with Apple will also be disconnected.',
    deleteConfirm: 'Delete',
    deleted: 'Your account has been deleted',
    error: (code) =>
      code === 'badNickname' ? 'Nicknames must be 1–12 characters and must not contain blocked words'
      : code === 'network' ? "Couldn't reach the server. Try again with a better connection."
      : code === 'tooManyRequests' ? 'Too many attempts. Please wait a moment and try again.'
      : code === 'unauthorized' ? 'Your sign-in expired. Please sign in again.'
      : code === 'appleRejected' ? "Couldn't sign in with Apple"
      : 'Something went wrong. Please try again later.',
  },

  ranking: {
    title: 'World ranking',
    preview: 'Sample',
    empty: 'No one is ranked yet',
    a11y: (rank, name, rating, me) => `Rank ${rank}, ${name}${me ? ' (you)' : ''}, rating ${rating}`,
    openHint: 'Opens the ranking',
    players: (n) => (n === 1 ? '1 player' : `${n.toLocaleString('en-US')} players`),
    searchPlaceholder: 'Search by player name',
    clear: 'Clear',
    notFound: (q) => `No players found matching "${q}"`,
  },

  history: {
    title: (max) => `Match history (last ${max})`,
    empty: 'No matches yet. Matches you play from Play show up here',
    win: 'Win',
    lose: 'Loss',
    when: (d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`,
    turns: (n) => (n === 1 ? '1 turn' : `${n} turns`),
    unrated: 'Unrated',
    a11y: (name, won, when) => `${when}, ${won ? 'won against' : 'lost to'} ${name}`,
  },

  social: {
    entry: 'Friends',
    entryNote: 'Add friends with a friend code to chat and play',
    title: 'Friends',
    rulesTitle: 'Friends and chat rules',
    rulesLead: 'Before using friends and chat, please agree to these rules.',
    rules: [
      'Do not send hurtful words, threats, hate, sexual content or spam',
      'Do not share personal information such as addresses, phone numbers or contacts on other apps',
      'Inappropriate words and links cannot be sent',
      'Long-press a message to report it. Anyone you report is blocked automatically',
      'We review reports within 24 hours and delete accounts that break these rules',
    ],
    rulesAgree: 'Agree and continue',
    myCode: 'Your friend code',
    share: 'Share',
    shareHint: 'Send your friend code with another app',
    shareMessage: (code) => `Be my friend on Tiledown! Friend code: ${code}`,
    addTitle: 'Add a friend by code',
    send: 'Send',
    requested: 'Friend request sent',
    becameFriends: 'You are now friends',
    incoming: (n) => `Requests (${n})`,
    unread: (n) => (n === 1 ? '1 unread message' : `${n} unread messages`),
    profile: 'Profile',
    chat: 'Chat',
    friendCode: 'Friend code',
    addFriend: 'Add friend',
    requestedShort: 'Request sent',
    alreadyFriendsShort: 'You are friends',
    previewNote: 'Preview: not connected to a server, so these are sample friends (development builds only)',
    accept: 'Accept',
    decline: 'Decline',
    declineTitle: (name) => `Decline ${name}'s request?`,
    friends: (n) => `Friends (${n})`,
    noFriends: 'No friends yet. Swap codes to add each other',
    outgoing: 'Sent requests',
    cancelRequest: 'Cancel',
    cancelRequestTitle: (name) => `Cancel your request to ${name}?`,
    blockedShow: 'Blocked users',
    blockedTitle: 'Blocked users',
    blockedNone: 'You have not blocked anyone',
    unblock: 'Unblock',
    menu: 'Menu',
    chatNote: 'Hurtful words cannot be sent. Long-press a message to report it',
    placeholder: 'Message',
    stamps: 'Stamps',
    gone: 'You can no longer chat with this player',
    longPressReport: 'Long-press to report',
    invite: 'Invite to a match',
    inviteSent: 'You sent a match invite',
    inviteReceived: 'Match invite',
    inviteWaiting: 'Waiting for them to join',
    inviteExpired: 'Expired',
    join: 'Join',
    reportUser: 'Report this player',
    reportTitle: 'Why are you reporting?',
    reportBody: 'This player will be blocked, and we will review the report',
    reportReason: { abuse: 'Abuse or harassment', sexual: 'Sexual content', spam: 'Spam', other: 'Something else' },
    reported: 'Report sent. Thank you',
    block: 'Block',
    blockTitle: (name) => `Block ${name}?`,
    blockBody: 'They will be removed from your friends and your messages deleted. They will not be told',
    unfriend: 'Remove friend',
    unfriendTitle: (name) => `Remove ${name} from your friends?`,
    unfriendBody: 'Your messages will be deleted too',
    error: (code) =>
      code === 'friendNotFound' ? 'No player with that code was found'
      : code === 'friendSelf' ? 'That is your own code'
      : code === 'alreadyFriends' ? 'You are already friends'
      : code === 'tooManyFriends' ? 'You have reached the limit of 100 friends'
      : code === 'ngWord' ? 'That message contains words that cannot be sent'
      : code === 'noLinks' ? 'Links cannot be sent'
      : code === 'badMessage' ? 'That message cannot be sent'
      : code === 'tooManyRequests' ? 'Too many messages. Please wait a moment'
      : code === 'network' ? "Couldn't reach the server. Try again with a better connection."
      : code === 'unauthorized' ? 'Your sign-in expired. Please sign in again.'
      : 'Something went wrong. Please try again later.',
  },

  stamps: {
    hello: 'Hi!',
    gg: 'Good game!',
    again: 'One more!',
    thanks: 'Thanks',
    nice: 'Nice!',
    sorry: 'Sorry',
    wow: 'Wow!',
    bye: 'See you',
  },

  matching: {
    searching: 'Looking for an opponent',
    found: 'Opponent found',
    starting: 'Starting soon',
    secondsLeft: (seconds) => `${seconds}s left`,
    noOpponent: (seconds) => `No opponent turned up within ${seconds} seconds, so you'll play a bot.`,
    offline: "Couldn't connect online, so you'll play a bot.",
    startBot: 'Start',
  },

  modes: {
    title: 'Choose a mode',
    rank: 'Ranked match',
    rankNote: 'Wins raise your rating. Plays the CPU if no one is around',
    free: 'Free match',
    freeNote: 'Your rating stays the same. Just play',
    friend: 'Friend match',
    friendNote: 'Play a friend with a 4-digit code. Rating stays the same',
  },

  friend: {
    host: 'Create a room',
    hostNote: 'You get a code to give your friend',
    join: 'Join with a code',
    joinNote: 'Enter the 4-digit code your friend gives you',
    tellCode: 'Give this code to your friend',
    codeLabel: (code) => `Room code ${code.split('').join(' ')}`,
    waiting: 'Waiting for your friend to join…',
    enterCode: 'Enter the 4-digit code',
    enter: 'Join',
    joining: 'Looking for the room…',
    notFound: 'No room with that code was found.\nCheck the code and try again.',
    expired: 'No one joined, so the room was closed.',
    offline: 'Could not connect.\nTry again somewhere with a connection.',
    retry: 'Back',
  },

  settings: {
    title: 'Settings',
    language: 'Language',
    haptics: 'Vibration',
    hapticsNote: 'Buzz when blocks clear',
    dragSensitivity: 'Drag sensitivity',
    dragSensitivityNote: 'How far the piece moves for each bit of finger movement. Higher reaches the board with less movement.',
    dragGainValue: (gain) => `${gain}×`,
    dragGainStandard: 'Reset to default',
  },

  solo: {
    title: 'Solo',
    daily: 'Daily puzzle',
    dailyNote: 'A new puzzle every day. Place all three pieces to clear it',
    puzzles: 'Puzzles',
    puzzlesNote: 'Fit all three pieces by clearing lines as you go',
    trap: 'Trap puzzles',
    trapNote: "Place three pieces so your opponent's next hand cannot fit",
    cleanup: 'Board cleanup',
    cleanupNote: 'Place all three pieces and leave the board empty',
    survival: 'Rising survival',
    survivalNote: 'Blocks rise from below. How many turns can you last?',
    timeAttack: '3-minute challenge',
    timeAttackNote: 'How many blocks can you clear in three minutes?',
    progressCleared: (cleared, total) => `${cleared} / ${total} cleared`,
    progressBestTurns: (best) => `Best: ${best} turns`,
    progressBestBlocks: (best) => `Best: ${best} blocks`,
    progressNoRecord: 'No record yet',
    dailyDoneToday: 'Cleared today',
    dailyNotYet: 'Not yet today',
  },

  challenge: {
    trapTitle: 'Trap puzzles',
    trapLead: "Place your three pieces so that your opponent's next three, shown above the board, cannot all fit however they are placed. Five or more in a row, across or down, clear. Higher numbers are harder.",
    trapHeader: (n, total) => `Trap ${n} / ${total}`,
    trapStatus: 'Leave no room for the three above',
    trapTitleClear: (n) => `Trap ${n} cleared`,
    trapReasonClear: "Your opponent's hand can no longer fit",
    trapTitleMiss: 'They got away',
    trapReasonEscaped: "Your opponent's hand still fits",
    cleanupTitle: 'Board cleanup',
    cleanupLead: 'Place all three pieces so that no blocks are left on the board. Five or more in a row, across or down, clear. Higher numbers are harder.',
    cleanupHeader: (n, total) => `Cleanup ${n} / ${total}`,
    cleanupStatus: 'Place all three and clear every block',
    cleanupTitleClear: (n) => `Cleanup ${n} cleared`,
    cleanupReasonClear: 'The board is empty',
    cleanupTitleMiss: 'Blocks left over',
    cleanupReasonLeftover: 'You placed all three, but some blocks are still on the board',
    itemLabel: (n, cleared) => `No. ${n}${cleared ? ' (cleared)' : ''}`,
    dailyHeader: (month, day) => `Puzzle for ${MONTHS[month - 1]} ${day}`,
    dailyTitleClear: 'Daily puzzle cleared',
    dailyReasonClear: 'A new puzzle arrives tomorrow',
    survivalHeader: (turns) => (turns === 1 ? 'Survived 1 turn' : `Survived ${turns} turns`),
    survivalStatus: (left) => (left === 1 ? 'Blocks rise next turn' : `Blocks rise in ${left} turns`),
    survivalRiseNext: 'Blocks rise when you finish this hand',
    timeAttackHeader: (blocks) => (blocks === 1 ? '1 block' : `${blocks} blocks`),
    timeAttackStatus: 'Line up five or more to clear',
    surrenderBodyScore: 'This ends your run. Your score so far still counts.',
    scoreEyebrow: 'RESULT',
    survivalTitle: (turns) => (turns === 1 ? 'Survived 1 turn' : `Survived ${turns} turns`),
    timeAttackTitle: (blocks) => (blocks === 1 ? 'Cleared 1 block' : `Cleared ${blocks} blocks`),
    scoreReason: (reason) =>
      reason === 'overflow' ? 'The blocks were pushed up to the top'
      : reason === 'timeUp' ? "Time's up"
      : reason === 'resign' ? 'You stopped early'
      : 'Nowhere left to place',
    best: (best) => `Best: ${best}`,
    newBest: 'New best',
    turnsValue: (turns) => (turns === 1 ? '1 turn' : `${turns} turns`),
    blocksValue: (blocks) => (blocks === 1 ? '1 block' : `${blocks} blocks`),
  },

  puzzles: {
    title: 'Puzzles',
    lead: 'Place all three pieces you are given to clear the puzzle. They will not fit as the board stands, so line them up with the blocks already there — five in a row clears — as you go. Higher numbers are harder.',
    itemLabel: (n, cleared) => `Puzzle ${n}${cleared ? ' (cleared)' : ''}`,
    header: (n, total) => `Puzzle ${n} / ${total}`,
    status: 'Place all three to clear',
    surrenderBody: 'This ends the puzzle here.',
    eyebrowClear: 'CLEAR',
    eyebrowMiss: 'MISS',
    titleClear: (n) => `Puzzle ${n} cleared`,
    titleMiss: 'Nowhere left to place',
    reasonClear: 'You placed all three pieces',
    reasonStuck: 'The pieces you have left do not fit anywhere',
    reasonGaveUp: 'You gave up on this puzzle',
    allClear: 'You have cleared every puzzle',
    next: 'Next puzzle',
    retry: 'Try again',
    toList: 'All puzzles',
  },

  tutorial: {
    skip: 'Skip',
    step1: 'Drag the piece below onto the blinking spot',
    placed: 'Nice! Placed',
    step2: 'Five in a row, across or down, clear. Try the blinking spot',
    tryHint: 'Close! Put it on the blinking spot to line up five',
    cleared: 'Cleared! Clearing opens up space',
    oppTurn: "Once your hand is used up, it's your opponent's turn. They place pink blocks on the same board",
    myTurn: 'Your turn again. Put both pieces on the blinking spots to leave your opponent no room',
    tryBlink: 'Close! Try the blinking spot',
    oneMore: 'Nice! One more',
    step4: "Your opponent's next pieces fit nowhere! Whoever can't place a piece loses",
    doneTitle: 'You win!',
    doneBody: 'Keep room for yourself, and leave none for your opponent. That is the whole game.',
    play: 'Play a match',
    again: 'Again',
  },

  howTo: {
    title: 'How to play',
    rules: [
      'You and your opponent share a single 8×8 board. Your blocks and theirs stay in two different colors (the color pair changes every match).',
      'On your turn, place all three pieces you are dealt. Five or more blocks in a row, across or down, clear — whatever their color.',
      'Whoever can no longer place a dealt piece loses. Leave your opponent a board they cannot use.',
    ],
    note: 'Clearing frees up space — but that space is there for your opponent too. Clear, or fill the board and trap them.',
  },

  records: {
    title: 'Your record',
    wins: 'Wins',
    losses: 'Losses',
    rate: 'Rating',
    empty: 'No matches played yet',
    games: 'Matches',
    winRate: 'Win rate',
    avgTurn: 'Avg. turn time',
    avgMatch: 'Avg. match time',
    bestStreak: 'Best streak',
    none: '—',
    percent: (r) => `${Math.round(r * 1000) / 10}%`,
    seconds: (ms) => `${(ms / 1000).toFixed(1)}s`,
    duration: (ms) => {
      const s = Math.round(ms / 1000);
      return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
    },
    streak: (n) => (n === 1 ? '1 win' : `${n} wins`),
    gamesValue: (n) => String(n),
  },

  game: {
    you: 'You',
    opponent: 'Opponent',
    yourTurn: 'Your turn',
    theirTurn: "Opponent's turn",
    cpuThinking: 'Opponent is placing…',
    turnNumber: (turn) => `Turn ${turn}`,
    stuckYou: 'Nowhere left to place',
    stuckThem: 'Your opponent had nowhere to place',
    surrender: 'Surrender',
    surrenderTitle: 'Surrender?',
    surrenderBodyVersus: 'This match will count as a loss.',
  },

  result: {
    eyebrowWin: 'WIN',
    eyebrowLose: 'LOSE',
    titleWin: 'You win',
    titleLose: 'You lose',
    youWin: 'You win',
    youLose: 'You lose',
    tapNext: 'Tap to continue ›',
    rankUp: 'RANK UP!',
    rankDown: 'RANK DOWN',
    victory: 'VICTORY',
    niceFight: 'NICE FIGHT',
    statTime: 'Time',
    statTurns: 'Turns',
    statTiles: 'Tiles placed',
    statStreak: 'Win streak',
    loseTag: 'LOSE',
    versusReason: (iLost, reason, turns) => {
      const who = iLost ? 'You' : 'Your opponent';
      const what =
        reason === 'stuck' ? 'ran out of places to play'
        : reason === 'timeout' ? 'ran out of time'
        : reason === 'resign' ? 'surrendered'
        : reason === 'disconnect' ? 'disconnected'
        : 'stopped';
      return `${who} ${what} (${turns} turns)`;
    },
    totalRecord: 'Record',
    recordValue: (wins, losses) => `${wins}W ${losses}L`,
    rating: 'Rating',
    unrated: 'Unchanged (unrated match)',
    ratingValue: (after, diff) => `${after} (${diff >= 0 ? '+' : '−'}${Math.abs(diff)})`,
    cpuName: 'CPU',
    cpuLevel: (d) => (d === 'easy' ? 'Easy' : d === 'normal' ? 'Normal' : d === 'hard' ? 'Hard' : 'Master'),
    onlineOpponent: 'Opponent',
    winTag: 'WIN',
    loserTag: (reason) =>
      reason === 'timeout' ? 'Out of time'
      : reason === 'resign' ? 'Surrendered'
      : reason === 'disconnect' ? 'Disconnected'
      : 'Stuck',
    ratingFromTo: (before, after) => `${before} → ${after}`,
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
