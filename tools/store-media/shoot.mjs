// 1言語ぶんの元画像を撮る:  ./run.sh shoot.mjs ja raw/ja
import fs from 'node:fs';
import { launch, seedStorage, game, sleep, chooseMove, dragTo, waitFor, setRate } from './lib.mjs';
const { TEMPLATES } = await import(`${process.env.REPO}/src/ui/avatars.ts`);
const { STRINGS } = await import(`${process.env.REPO}/src/i18n/strings.ts`);
const [lang = 'ja', out = `raw/${lang}`] = process.argv.slice(2);
const t = STRINGS[lang];
fs.mkdirSync(out, { recursive: true });
const avatar = TEMPLATES[4].replace(/5/g, '1') + '5';
const nickname = lang === 'ja' ? 'タイル名人' : 'TileMaster';

for (let attempt = 1; attempt <= 4; attempt++) {
  const storage = seedStorage({ lang, nickname, avatar, rating: 1240, wins: 48, losses: 31, streak: 12 });
  const { browser, page } = await launch({ storage });
  page.setDefaultTimeout(60000);
  const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
  try {
    await sleep(1500);
    await page.evaluate(() => window.__cap.fit()); await shot('home');
    await page.getByText(t.home.solo, { exact: true }).click(); await sleep(1800);
    await page.evaluate(() => window.__cap.fit()); await shot('solo');
    await page.getByText(/もどる|Back/).first().click(); await sleep(1500);
    await page.getByText(t.home.play, { exact: true }).click(); await sleep(1500);
    await shot('modes');
    await page.getByText(t.modes.rank, { exact: true }).first().click();
    for (let k = 0; k < 14; k++) { await shot(`intro_${String(k).padStart(2, '0')}`); await sleep(150); }

    let drags = 0, mids = 0, lastMidTurn = -1;
    for (;;) {
      const g = await waitFor(page, (g) => g.finished || (g.current === 0 && g.hands.some((h) => h.enabled) && g.rect), { timeout: 90000 });
      if (g.finished) break;
      const left = g.hand.filter((h) => !h.used).length;
      const mine = g.board.filter((v) => v === 1).length, theirs = g.board.filter((v) => v === 2).length;
      await setRate(page, 0.2);
      if (left === 3) { await sleep(300); await waitFor(page, (x) => !x.flipping, { timeout: 15000, every: 400 }).catch(() => {}); await sleep(200); } // 地の色がめくれ終わるのを待つ
      if (left === 3 && g.turnNumber >= 6 && g.turnNumber !== lastMidTurn && mine >= 8 && theirs >= 8 && mids < 6) {
        await shot(`mid_${String(++mids).padStart(2, '0')}`); lastMidTurn = g.turnNumber;
      }
      const m = chooseMove(await game(page), { killer: drags >= 3 && g.turnNumber >= 12 });
      if (!m) break;
      const g2 = await game(page);
      await setRate(page, 1);
      if (m.firstClears > 0 && g.turnNumber >= 5 && drags < 5 && mine + theirs >= 16) {
        drags++;
        const tag = String(drags).padStart(2, '0');
        await dragTo(page, g2, m.i, m.row, m.col, { release: false, hold: 350, steps: 14 });
        await shot(`drag_${tag}`);
        await setRate(page, 1 / 12);
        await page.evaluate(() => window.__cap.dragEnd());
        for (let k = 0; k < 12; k++) { await shot(`clear_${tag}_${String(k).padStart(2, '0')}`); }
        await setRate(page, 1);
      } else {
        await dragTo(page, g2, m.i, m.row, m.col);
      }
      await sleep(350);
      const after = await game(page);
      if (after.finished) break;
    }
    const final = await game(page);
    // 決着の流れ（相手が詰む → 盤面の演出 → WIN）
    await setRate(page, 1 / 6);
    for (let k = 0; k < 30; k++) { await shot(`end_${String(k).padStart(2, '0')}`); }
    await setRate(page, 1);
    const won = final.winner === 0;
    console.log(lang, 'attempt', attempt, 'won', won, 'turn', final.turnNumber);
    await sleep(1500); await shot('win');
    await page.mouse.click(220, 700); await sleep(2600); await shot('rating');
    await browser.close();
    if (won) break;
  } catch (e) {
    console.log('error', e.message);
    await browser.close();
  }
}
