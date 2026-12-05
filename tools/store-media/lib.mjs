// ストア用の撮影ドライバ。Web向けに書き出したアプリをヘッドレス Chrome で動かす（make.sh から使う）。
//
// アプリのコードには手を入れず、React の木から状態を読み（DragGhost に渡っている GameState）、
// Hand に渡っているドラッグの処理（開始・移動・終了）を指と同じ順で呼んで打つ。
import { createRequire } from 'node:module';
const require = createRequire(`${process.env.WORK}/`);
const { chromium } = require('playwright-core');

const REPO = process.env.REPO;
const { canPlace, clearLines, SIZE } = await import(`${REPO}/src/game/engine.ts`);
const { PIECES } = await import(`${REPO}/src/game/pieces.ts`);

export const CELL_GAP = 3;
export const DRAG_LIFT = 64;
export const APP_URL = process.env.APP_URL || 'http://localhost:8099/';

export function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 端末に保存されている値（AsyncStorage = localStorage）を仕込む */
export function seedStorage({ lang, nickname, avatar, rating, wins, losses, streak, extra = {} }) {
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86400000);
  return {
    'block.io/lang': lang,
    'block.io/profile/local': JSON.stringify({ nickname, avatar }),
    'block.io/record': JSON.stringify({ wins, losses, rating, scale: 2 }),
    'block.io/playStreak': JSON.stringify({ lastDay: dayKey(yesterday), days: streak }),
    'block.io/dragGain': '1',
    'block.io/haptics': '0',
    ...extra,
  };
}

// ページに入れる下ごしらえ：safe area（iPhone 16 Pro Max の縦向き 上62・下34）、スローモーション、
// adjustsFontSizeToFit の代わり、タッチの丸、React の木から状態を読む道具。ステータスバーは compose.py が描く
const PAGE_INIT = ({ storage, insets }) => {
  if (!sessionStorage.getItem('__seeded')) {
    localStorage.clear();
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
    sessionStorage.setItem('__seeded', '1');
  }
  // スローモーション：ページ内の時計の進みを変える（演出の途中を撮るため）
  const realP = performance.now.bind(performance), realD = Date.now.bind(Date);
  let rate = 1, baseR = realP(), baseV = baseR, baseRD = realD(), baseVD = baseRD;
  window.__setRate = (r) => {
    const p = realP(), d = realD();
    baseV += (p - baseR) * rate; baseVD += (d - baseRD) * rate;
    baseR = p; baseRD = d; rate = r;
  };
  performance.now = () => baseV + (realP() - baseR) * rate;
  Date.now = () => Math.floor(baseVD + (realD() - baseRD) * rate);
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window);
  window.setTimeout = (fn, ms, ...a) => st(fn, (ms || 0) / rate, ...a);
  window.setInterval = (fn, ms, ...a) => si(fn, (ms || 0) / rate, ...a);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf(() => cb(performance.now()));
  const gcs = window.getComputedStyle.bind(window);
  window.getComputedStyle = (el, pseudo) => {
    const s = gcs(el, pseudo);
    if (el && el.style && /safe-area-inset/.test(el.style.cssText)) {
      return new Proxy(s, {
        get(t, k) {
          if (k === 'paddingTop') return insets.top + 'px';
          if (k === 'paddingBottom') return insets.bottom + 'px';
          if (k === 'paddingLeft' || k === 'paddingRight') return '0px';
          const v = t[k];
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
    }
    return s;
  };

  let meter = null;
  const textWidth = (el, size) => {
    if (!meter) {
      meter = document.createElement('span');
      meter.style.cssText = 'position:absolute;left:-9999px;top:0;white-space:pre;visibility:hidden';
      document.body.appendChild(meter);
    }
    const cs = gcs(el);
    meter.style.fontFamily = cs.fontFamily; meter.style.fontWeight = cs.fontWeight;
    meter.style.letterSpacing = cs.letterSpacing; meter.style.fontSize = size + 'px';
    meter.textContent = el.textContent;
    return meter.getBoundingClientRect().width;
  };
  const fit = () => {
    // iOS の adjustsFontSizeToFit の代わり：1行で切れている文字は 70% まで縮める
    for (const el of document.querySelectorAll('div[dir]')) {
      if (el.childElementCount || !el.textContent) continue;
      const cs = gcs(el);
      if (cs.textOverflow !== 'ellipsis') continue;
      const base = el.dataset.capBase ? +el.dataset.capBase : parseFloat(cs.fontSize);
      el.dataset.capBase = base;
      let size = base;
      // 英字は Noto Sans が SF Pro より1割ほど幅広いので、そのぶん余計に縮めてよい
      const min = /^[\x00-\x7F]*$/.test(el.textContent) ? 0.63 : 0.7;
      while (textWidth(el, size) > el.clientWidth - 0.5 && size > base * min) size -= 0.25;
      if (Math.abs(size - parseFloat(cs.fontSize)) > 0.01) el.style.fontSize = size + 'px';
    }
  };

  window.__touch = (x, y, on) => {
    let t = document.getElementById('__touch');
    if (!t) {
      t = document.createElement('div');
      t.id = '__touch';
      t.style.cssText = 'position:fixed;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;' +
        'background:rgba(255,255,255,0.55);border:2px solid rgba(120,128,140,0.55);box-shadow:0 2px 8px rgba(0,0,0,0.18);' +
        'z-index:2147483646;pointer-events:none;display:none';
      document.body.appendChild(t);
    }
    t.style.left = x + 'px'; t.style.top = y + 'px'; t.style.display = on ? 'block' : 'none';
  };
  window.addEventListener('DOMContentLoaded', () => {
    setInterval(fit, 150);
  });

  window.__forcePair = 0;
  window.__instantTurn = true;
  window.__cap = {
    fit,
    root() {
      const el = document.getElementById('root');
      const k = Object.keys(el).find((x) => x.startsWith('__reactContainer$'));
      return el[k].stateNode.current;
    },
    findAll(pred) {
      const out = [];
      const stack = [this.root()];
      while (stack.length) {
        const f = stack.pop();
        const p = f.memoizedProps;
        if (p && typeof p === 'object' && pred(p, f)) out.push(f);
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
      return out;
    },
    hostOf(f) {
      let c = f.child;
      while (c && !(c.stateNode instanceof HTMLElement)) c = c.child;
      return c ? c.stateNode : null;
    },
    handFiber() {
      return this.findAll((p) => Array.isArray(p.hand) && typeof p.onDragStart === 'function' && 'cellSize' in p && p.enabled)[0];
    },
    dragStart(i, grab, x, y) { this.handFiber().memoizedProps.onDragStart(i, grab, { x, y }); },
    dragMove(x, y) {
      const f = this.findAll((p) => Array.isArray(p.hand) && typeof p.onDragMove === 'function' && 'cellSize' in p && p.draggingIndex != null)[0] || this.handFiber();
      f.memoizedProps.onDragMove({ x, y });
    },
    dragEnd() {
      const f = this.findAll((p) => Array.isArray(p.hand) && typeof p.onDragEnd === 'function' && 'cellSize' in p && p.draggingIndex != null)[0] || this.handFiber();
      f.memoizedProps.onDragEnd();
    },
    game() {
      const g = this.findAll((p) => p.state && Array.isArray(p.state.board) && 'boardRect' in p)[0];
      if (!g) return null;
      const { state: s, boardRect, drag } = g.memoizedProps;
      const hands = this.findAll((p) => Array.isArray(p.hand) && typeof p.onDragStart === 'function' && 'cellSize' in p).map((f) => {
        const p = f.memoizedProps;
        const el = this.hostOf(f);
        return {
          enabled: p.enabled,
          cellSize: p.cellSize,
          hand: p.hand.map((h) => ({ pieceId: h.pieceId, width: h.width, height: h.height, used: h.used })),
          slots: el ? [...el.children].map((c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }) : [],
        };
      });
      return {
        board: [...s.board], current: s.current, finished: s.finished, winner: s.winner, loser: s.loser,
        clearRun: s.clearRun, turnNumber: s.turnNumber,
        hand: s.hand.map((h) => ({ pieceId: h.pieceId, used: h.used })),
        rect: boardRect, dragging: !!drag, hands,
        flipping: (() => {
          const b = this.findAll((p) => 'seat' in p && Object.keys(p).length === 1)[0];
          const el = b && this.hostOf(b);
          return el ? el.children.length > 0 : false;
        })(),
      };
    },
  };
};

export async function launch({ width = 440, height = 956, dpr = 3, storage }) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'],
    env: { ...process.env, FONTCONFIG_FILE: `${process.env.WORK}/fonts.conf` },
  });
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: dpr, isMobile: true, hasTouch: false,
    locale: storage['block.io/lang'] === 'en' ? 'en-US' : 'ja-JP',
  });
  await context.addInitScript(PAGE_INIT, { storage, insets: { top: 62, bottom: 34 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await page.goto(APP_URL);
  await page.waitForTimeout(2500);
  return { browser, context, page };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function game(page) {
  return page.evaluate(() => window.__cap.game());
}

export async function waitFor(page, pred, { timeout = 60000, every = 150 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const g = await game(page);
    if (g && pred(g)) return g;
    if (Date.now() > end) throw new Error('waitFor timeout');
    await sleep(every);
  }
}

/* ------------------------------------------------------------------ 手を選ぶ */

const place = (board, piece, row, col, value, run) => {
  const b = board.slice();
  for (const [dr, dc] of piece.cells) b[(row + dr) * SIZE + col + dc] = value;
  const cleared = clearLines(b, run);
  return { board: b, cleared: cleared.cells ? cleared.cells.length : (cleared.count ?? 0) };
};

const placements = (board, piece) => {
  const out = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (canPlace(board, piece, r, c)) out.push([r, c]);
  return out;
};

/** 相手の手札3つのうち、置けないものの数と、置ける場所の合計 */
function oppPressure(board, oppPieces) {
  let stuck = 0, total = 0;
  for (const p of oppPieces) {
    const n = placements(board, p).length;
    if (n === 0) stuck++;
    total += n;
  }
  return { stuck, total };
}

/**
 * 残りの手札を置き切る並びを探し、最初の1手を返す。
 * 相手が詰む > 消す > 相手の置ける場所が少ない > 自分の色が盤面に多い（見た目のため）
 */
export function chooseMove(g, { wantClear = true, killer = true } = {}) {
  const mine = g.hands.find((h) => h.enabled);
  const theirs = g.hands.find((h) => !h.enabled);
  const oppPieces = theirs ? theirs.hand.map((h) => PIECES[h.pieceId]) : [];
  const left = g.hand.map((h, i) => ({ ...h, i })).filter((h) => !h.used);
  let best = null;
  const run = g.clearRun;
  const rec = (board, remaining, first, clears, depth) => {
    if (remaining.length === 0 || depth === 0) {
      const { stuck, total } = oppPressure(board, oppPieces);
      const filled = board.filter((v) => v !== 0).length;
      const score = (killer ? stuck * 100000 : -stuck * 100000) + (wantClear ? clears * 300 : 0) - total * 10 - Math.abs(filled - 30) * 2 + Math.random();
      if (!best || score > best.score) best = { score, ...first };
      return;
    }
    for (const h of remaining) {
      const piece = PIECES[h.pieceId];
      const ps = placements(board, piece);
      // 枝を減らす：多すぎるときは間引く
      const list = ps.length > 24 ? ps.filter((_, k) => k % Math.ceil(ps.length / 24) === 0) : ps;
      for (const [r, c] of list) {
        const res = place(board, piece, r, c, 1, run);
        rec(res.board, remaining.filter((x) => x !== h), first ?? { i: h.i, row: r, col: c, firstClears: res.cleared }, clears + res.cleared, depth - 1);
      }
    }
  };
  rec(g.board, left, null, 0, 3);
  return best;
}

/* ------------------------------------------------------------------ 指で動かす */

/** 手札 i を掴んで (row, col) に運ぶ。release=false なら置く直前で止める（ドラッグ中の画を撮る） */
export async function dragTo(page, g, i, row, col, { steps = 18, stepMs = 16, release = true, hold = 0, touch = false } = {}) {
  const mine = g.hands.find((h) => h.enabled);
  const item = mine.hand[i];
  const slot = mine.slots[i];
  const cs = mine.cellSize;
  const pieceW = item.width * cs + (item.width - 1) * CELL_GAP;
  const pieceH = item.height * cs + (item.height - 1) * CELL_GAP;
  const piece = PIECES[item.pieceId];
  // ピースの最初のマスを掴む
  const [gr, gc] = piece.cells[0];
  const sx = slot.x + (slot.w - pieceW) / 2 + gc * (cs + CELL_GAP) + cs / 2;
  const sy = slot.y + (slot.h - pieceH) / 2 + gr * (cs + CELL_GAP) + cs / 2;
  const R = g.rect;
  const step = R.cellSize + CELL_GAP;
  const tx = R.pageX + CELL_GAP + (col + gc + 0.5) * step;
  const ty = R.pageY + CELL_GAP + (row + gr + 0.5) * step + DRAG_LIFT;
  if (touch) await page.evaluate(([x, y]) => window.__touch(x, y, true), [sx, sy]);
  await page.evaluate(([i, gr, gc, x, y]) => window.__cap.dragStart(i, { row: gr, col: gc }, x, y), [i, gr, gc, sx, sy]);
  await sleep(60);
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.evaluate(([x, y, touch]) => { window.__cap.dragMove(x, y); if (touch) window.__touch(x, y, true); }, [sx + (tx - sx) * e, sy + (ty - sy) * e, touch]);
    await sleep(stepMs);
  }
  if (hold) await sleep(hold);
  if (release) await page.evaluate((touch) => { window.__cap.dragEnd(); if (touch) window.__touch(0, 0, false); }, touch);
}

/** 自分の番を1手打つ（自分の番でなければ待つ） */
export async function playOne(page, opts = {}) {
  const g = await waitFor(page, (g) => g.finished || (g.current === 0 && g.hands.some((h) => h.enabled) && g.rect));
  if (g.finished) return { g, done: true };
  const m = chooseMove(g, opts);
  if (!m) return { g, done: true };
  await dragTo(page, g, m.i, m.row, m.col, opts);
  return { g, m, done: false };
}

export const setRate = (page, r) => page.evaluate((r) => window.__setRate(r), r);
