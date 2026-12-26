// config.json의 앨범을 차트에서 찾아 버전별 판매량을 DATA_DIR에 기록한다.
const fs = require('fs'), path = require('path');
const { readChart, parseRow, TARGET } = require('./chart.js');
const { dayIndex } = require('../aggregate.js');
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const load = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const plain = s => String(s).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

// 앨범명 끝의 버전 설명만 남긴다: '○○: 미니앨범 5집, Photo ver.' → 'Photo'
function label(name) {
  const paren = name.match(/\(([^()]*\bver[^()]*)\)$/i);
  const tail = paren ? paren[1] : name.includes(',') ? name.slice(name.lastIndexOf(',') + 1) : '';
  return tail.trim().replace(/\s+ver(\.|sion)?$/i, '') || name;
}

// 우리 앨범의 버전별 판매량 v, 순위 r, 음반 지수 x, 한터 표기 names
function findAlbum({ texts, rows }, cfg) {
  const artists = cfg.artistMatch.map(plain), titles = (cfg.albumMatch?.length ? cfg.albumMatch : [cfg.album]).map(plain);
  const ours = s => artists.some(a => plain(s).includes(a)) && titles.some(a => plain(s).includes(a));
  const found = new Map(), healthy = rows.filter(Boolean).length >= rows.length * 0.8;
  let blank = 0;
  texts.forEach((text, i) => {
    if (!ours(text)) return;
    const row = rows[i];
    if (!row) { blank++; return; }
    if (!artists.some(a => plain(row.artist).includes(a)) || !titles.some(a => plain(row.name).includes(a))) return;
    const l = label(row.name);
    found.set(found.has(l) ? row.name : l, { ...row, rank: row.rank ?? i + 1 });
  });
  // 한터가 아래 순위 몇 줄의 판매량을 비워 두는 일이 있다. 다른 버전이 읽혔으면 그 버전만 건너뛴다
  if (blank && (!found.size || !healthy)) throw new Error('우리 앨범 줄의 판매량을 읽지 못함');
  if (!found.size && texts.length < TARGET) throw new Error(`차트를 ${texts.length}위까지만 읽음`);
  const col = k => Object.fromEntries([...found].map(([l, row]) => [l, row[k]]));
  return { v: col('sales'), r: col('rank'), x: col('index'), names: col('name') };
}

// 한터의 집계 시각은 실제 판매량보다 늦을 때가 있어 확인한 시각(한국)을 기록 시각으로 쓴다. 너무 옛날 차트면 오류
function timeOf(stamp, now) {
  if (Math.abs(now - Date.parse(stamp + ':00+09:00')) > 12 * 3600000) throw new Error(`옛 차트가 내려옴: ${stamp}`);
  return new Date(now + 9 * 3600000).toISOString().slice(0, 16);
}

// 새 기록이면 더하고 true. 같은 날 판매량이 그대로면 false (detail이면 순위·지수가 바뀌어도 기록)
function record(history, entry, detail = false) {
  const prev = history.at(-1), flat = v => JSON.stringify(Object.entries(v).sort());
  if (prev && entry.t < prev.t) throw new Error(`옛 차트가 내려옴: ${entry.t}`);
  if (prev && prev.t.slice(0, 10) === entry.t.slice(0, 10) && flat(prev.v) === flat(entry.v)
    && !(detail && (flat(prev.r || {}) !== flat(entry.r || {}) || flat(prev.x || {}) !== flat(entry.x || {})))) return false;
  history.push(entry);
  return true;
}

async function main() {
  const cfg = load(path.join(__dirname, '..', 'config.json'));
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  if (!cfg.album || !cfg.release) return console.log('앨범명이나 발매일이 없어 대기 중');
  if (today < cfg.release) return console.log(`발매 전 (${cfg.release})`);
  if (process.env.FIRST_WEEK_ONLY && dayIndex(cfg.release, today) >= 7) return console.log('첫 7일이 지나 이번 회차는 건너뜀');

  const attempt = async () => { const c = await readChart(); return { t: timeOf(c.stamp, Date.now()), chart: c.stamp, rows: c.texts.length, ...findAlbum(c, cfg) }; };
  const { names, ...entry } = await attempt().catch(async e => {
    console.log('20초 뒤 다시 시도:', e.message.split('\n')[0]);
    await new Promise(r => setTimeout(r, 20000));
    return attempt();
  });

  // 설정의 앨범이 바뀌면 이전 기록과 섞이지 않게 새로 시작한다
  fs.mkdirSync(DATA, { recursive: true });
  const hf = path.join(DATA, 'history.json'), sf = path.join(DATA, 'status.json');
  const key = [cfg.artist, cfg.album, cfg.release].join('|'), old = load(sf, null), known = old?.key === key;
  const history = known ? load(hf, []) : [], added = record(history, entry, dayIndex(cfg.release, today) < 7);
  if (added) fs.writeFileSync(hf, '[\n' + history.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
  // 값이 그대로여도 30분마다 확인 시각은 남긴다
  if (added || !known || Date.now() - Date.parse(old.checked) >= 1800000) fs.writeFileSync(sf, JSON.stringify({ checked: new Date().toISOString(), chart: entry.chart, key, names: { ...(known && old.names), ...names } }) + '\n');
  console.log(entry.t, entry.v, '순위', entry.r, added ? '[저장]' : '[변화 없음]');
}

module.exports = { label, findAlbum, record, parseRow, timeOf };
if (require.main === module) main().catch(e => { console.error('수집 실패:', e.message); process.exit(1); });
