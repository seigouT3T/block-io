// App Preview 用に、1局を録画する:  ./run.sh record.mjs ja rec/ja
// ページ内の時計を RATE 倍で進めて録り（描画が遅くてもコマが足りるように）、
// あとで make_video.py が時刻を等速に戻して 30fps に並べる。
import fs from 'node:fs';
import { launch, seedStorage, game, sleep, chooseMove, dragTo, waitFor, setRate } from './lib.mjs';
const { TEMPLATES } = await import(`${process.env.REPO}/src/ui/avatars.ts`);
const { STRINGS } = await import(`${process.env.REPO}/src/i18n/strings.ts`);
const [lang = 'ja', out = `rec/${lang}`] = process.argv.slice(2);
const t = STRINGS[lang];
const RATE = 0.15;
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(`${out}/frames`, { recursive: true });

const avatar = TEMPLATES[4].replace(/5/g, '1') + '5';
const nickname = lang === 'ja' ? 'タイル名人' : 'TileMaster';
const storage = seedStorage({ lang, nickname, avatar, rating: 1240, wins: 48, losses: 31, streak: 12 });
const { browser, context, page } = await launch({ width: 443, height: 960, dpr: 2, storage });
page.setDefaultTimeout(120000);

// 時計の倍率の記録（実時間 → ページ内の時間に直すため）と、場面の印
const rates = [];
const marks = [];
let rate = 1;
const rateTo = async (r) => { await setRate(page, r); rates.push({ at: Date.now() / 1000, rate: r }); rate = r; };
const mark = (name, extra = {}) => { marks.push({ name, at: Date.now() / 1000, ...extra }); console.log('mark', name, JSON.stringify(extra)); };
const vsleep = (ms) => sleep(ms / rate);

// 画面配信でコマを集める
const cdp = await context.newCDPSession(page);
const frames = [];
let n = 0;
cdp.on('Page.screencastFrame', async (f) => {
  const file = `${String(n++).padStart(6, '0')}.jpg`;
  fs.writeFileSync(`${out}/frames/${file}`, Buffer.from(f.data, 'base64'));
  frames.push({ file, at: f.metadata.timestamp });
  try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
});

async function tap(text) {
  const box = await page.getByText(text, { exact: true }).first().boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.evaluate(([x, y]) => window.__touch(x, y, true), [x, y]);
  await vsleep(180);
  await page.mouse.click(x, y);
  await vsleep(120);
  await page.evaluate(() => window.__touch(0, 0, false));
}

await sleep(1500);
await rateTo(RATE);
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 886, maxHeight: 1920, everyNthFrame: 1 });
await vsleep(300);
mark('home');
await vsleep(1700);
await tap(t.home.play);
mark('modes');
await vsleep(1500);
await tap(t.modes.rank);
mark('intro');

let clears = 0;
let turnStart = -1;
for (;;) {
  const g = await waitFor(page, (g) => g.finished || (g.current === 0 && g.hands.some((h) => h.enabled) && g.rect), { timeout: 600000, every: 300 });
  if (g.finished) break;
  const left = g.hand.filter((h) => !h.used).length;
  if (left === 3 && g.turnNumber !== turnStart) {
    turnStart = g.turnNumber;
    mark('myTurn', { turn: g.turnNumber });
    await waitFor(page, (x) => !x.flipping, { timeout: 120000, every: 400 }).catch(() => {});
    await vsleep(350);
  }
  // 考えている間は時計をほぼ止める
  await rateTo(0.002);
  const m = chooseMove(await game(page), { killer: (clears >= 2 && g.turnNumber >= 10) || g.turnNumber >= 18 });
  const g2 = await game(page);
  await rateTo(RATE);
  if (!m) break;
  mark('drag', { turn: g.turnNumber, clears: m.firstClears });
  await dragTo(page, g2, m.i, m.row, m.col, { touch: true, steps: 20, stepMs: 30 / RATE, hold: 120 / RATE });
  if (m.firstClears > 0) { clears++; mark('clear', { turn: g.turnNumber, cells: m.firstClears }); }
  await vsleep(450);
  const after = await game(page);
  if (after.finished) break;
}
const final = await game(page);
mark('end', { won: final.winner === 0, turn: final.turnNumber });
// 結果画面の「タップして次へ」。マウスのクリックが届かないことがあるので、押したときの処理（Pressable の onPress）を直接呼ぶ。
// 指の丸だけは同じ位置に出す
// 決着の演出のあと結果画面が出るまで待つ（ページの時計で数秒かかる）
const hasNext = () => page.evaluate((label) => window.__cap.findAll((p) => p.accessibilityLabel === label && typeof p.onPress === 'function').length > 0, t.result.tapNext);
for (let k = 0; k < 40 && !(await hasNext()); k++) await vsleep(250);
await vsleep(1500);
await page.evaluate(() => window.__touch(221, 700, true));
await vsleep(150);
const advanced = await page.evaluate((label) => {
  const f = window.__cap.findAll((p) => p.accessibilityLabel === label && typeof p.onPress === 'function')[0];
  if (!f) return false;
  f.memoizedProps.onPress();
  return true;
}, t.result.tapNext);
await vsleep(120);
await page.evaluate(() => window.__touch(0, 0, false));
if (!advanced) console.log('結果画面の「次へ」が見つからない');
mark('rating');
await vsleep(3200);
mark('stop');
await cdp.send('Page.stopScreencast');
await sleep(500);
fs.writeFileSync(`${out}/log.json`, JSON.stringify({ rates, marks, frames }, null, 1));
console.log('frames', frames.length, 'won', final.winner === 0);
await browser.close();
