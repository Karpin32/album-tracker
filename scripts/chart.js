// 한터 실시간 음반차트 화면을 글자 그대로 읽어 줄 단위로 해석한다.
const CHART = process.env.CHART_URL || 'https://www.hanteochart.com/ko/charts/album/real';
const TARGET = 100;
const NUMBER = /^\d[\d,]*(\.\d+)?$/;

// 한 줄의 글자는 순위 · (변동) · 앨범명 · 가수 · 판매량 · 지수 순서다. 앞쪽은 줄마다 달라 뒤에서부터 센다.
function parseRow(text) {
  const p = text.split('\n').map(s => s.trim()).filter(Boolean);
  const [name, artist, sales, index] = p.slice(-4);
  if (p.length < 4 || !NUMBER.test(sales) || !NUMBER.test(index)) return null;
  const num = s => Number(s.replace(/,/g, ''));
  return { rank: /^\d+$/.test(p[0]) && p.length > 4 ? Number(p[0]) : null, name, artist, sales: num(sales), index: num(index) };
}

async function readChart() {
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  try {
    const page = await browser.newPage({ locale: 'ko-KR', viewport: { width: 1280, height: 1000 } });
    const board = page.locator('.chart-real').first(), lines = board.locator('.rank-data');
    const stampNow = async () => (await page.locator('body').innerText()).match(/집계 기준[^\n]*/)?.[0].match(/(\d{4})\.(\d\d)\.(\d\d)\s+(\d\d:\d\d)/);
    // 한터가 저장해 둔 옛 페이지를 먼저 줄 때가 있다. 집계 시각이 20분 넘게 지났으면 한 번만 다시 연다
    for (let i = 0; i < 2; i++) {
      await page.goto(CHART, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await lines.first().waitFor({ timeout: 45000 });
      const s = await stampNow();
      if (s && Date.now() - Date.parse(`${s[1]}-${s[2]}-${s[3]}T${s[4]}:00+09:00`) < 20 * 60000) break;
      if (i === 0) await page.waitForTimeout(3000);
    }

    // 판매량은 줄보다 늦게 채워진다. 첫 화면이 다 차기 전에 펼치면 숫자가 비어 버리므로 먼저 기다린다
    for (let i = 0; i < 40; i++) {
      if ((await lines.allInnerTexts()).filter(parseRow).length >= 15) break;
      await page.waitForTimeout(500);
    }

    // 100줄이 모두 해석될 때까지 펼치면서 다시 읽는다. 더 나아지지 않으면 지금까지 읽은 것으로 끝낸다
    let texts = [], rows = [], idle = 0;
    while (idle < 12) {
      const next = await lines.allInnerTexts(), parsed = next.map(parseRow);
      const better = next.length > texts.length || parsed.filter(Boolean).length > rows.filter(Boolean).length;
      idle = better ? 0 : idle + 1;
      texts = next; rows = parsed;
      if (rows.length >= TARGET && rows.every(Boolean)) break;
      const more = board.getByText('더보기', { exact: true }).last();
      if (rows.length < TARGET && await more.isVisible().catch(() => false)) await more.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
    }
    const stamp = await stampNow();
    if (!stamp) throw new Error('차트 집계 시각을 찾지 못함');
    return { stamp: `${stamp[1]}-${stamp[2]}-${stamp[3]}T${stamp[4]}`, texts, rows };
  } finally { await browser.close(); }
}

module.exports = { readChart, parseRow, TARGET };
