const test = require('node:test'), assert = require('node:assert');
const { aggregate, reach } = require('../aggregate.js');
const { label, findAlbum, record, parseRow, timeOf } = require('../scripts/collect.js');
const H = a => a.map(([t, v]) => ({ t, v }));

test('10시 전의 전날 값은 두 번 더하지 않는다', () => {
  const r = aggregate(H([['2027-01-01T20:00', { A: 100 }], ['2027-01-02T03:00', { A: 100 }], ['2027-01-02T10:00', { A: 2 }], ['2027-01-02T15:00', { A: 60 }]]), '2027-01-01');
  assert.deepEqual(r.days.slice(0, 2).map(d => d.sold), [100, 60]);
  assert.equal(r.total, 160);
});
test('수집이 늦어 값이 더 커진 채로 와도 10시 이후면 새 날', () => {
  assert.equal(aggregate(H([['2027-01-01T20:00', { A: 100 }], ['2027-01-02T11:00', { A: 150 }]]), '2027-01-01').total, 250);
});
test('자정 뒤 조금 늘어난 값은 전날 몫', () => {
  const r = aggregate(H([['2027-01-01T20:00', { A: 100 }], ['2027-01-02T01:30', { A: 110 }], ['2027-01-02T10:00', { A: 0 }]]), '2027-01-01');
  assert.deepEqual([r.days[0].sold, r.days[1].sold, r.days[0].slots[24]], [110, 0, 10]);
});
test('차트에서 빠진 버전은 그날 값을 유지하고, 시간 칸의 합은 하루 판매량', () => {
  const d = aggregate(H([['2027-01-01T12:00', { A: 100, B: 5 }], ['2027-01-01T13:00', { A: 110 }], ['2027-01-01T14:00', { A: 108 }]]), '2027-01-01').days[0];
  assert.equal(d.sold, 113);
  assert.equal(Object.values(d.slots).reduce((a, b) => a + b), 113);
});
test('목표를 처음 넘은 시각은 날이 바뀌어도 누적으로 센다', () => {
  const { series, total } = aggregate(H([['2027-01-01T20:00', { A: 100 }], ['2027-01-02T03:00', { A: 100 }], ['2027-01-02T10:00', { A: 2 }], ['2027-01-02T15:00', { A: 60 }], ['2027-01-03T10:00', { A: 5 }]]), '2027-01-01');
  assert.equal(series.at(-1).v, total);
  assert.deepEqual(reach(series, [500, 50, 150]).map(x => x.t), ['2027-01-01T20:00', '2027-01-02T15:00', null]);
});
test('줄 해석과 버전명', () => {
  assert.deepEqual(parseRow('3\n▲\n2\nX: 미니앨범 5집, Photo ver.\n리센느\n9,428\n5,656.80'), { rank: 3, name: 'X: 미니앨범 5집, Photo ver.', artist: '리센느', sales: 9428, index: 5656.8 });
  assert.equal(parseRow('3\nX\n리센느\n-\n-'), null);
  assert.equal(label('X: 미니앨범 5집, Photo ver.'), 'Photo');
  assert.equal(label('X (QR ver.)'), 'QR');
  assert.equal(label('X'), 'X');
});
test('우리 앨범만 고르고, 못 읽은 줄은 오류', () => {
  const cfg = { artistMatch: ['리센느'], album: 'New' }, mk = t => ({ texts: t, rows: t.map(parseRow) });
  assert.deepEqual(findAlbum(mk(['1\nNEW, A ver.\n리센느\n10\n1.0', '2\nNEW\n다른가수\n7\n1.0', '3\nOld\n리센느\n3\n1.0']), cfg), { v: { A: 10 }, r: { A: 1 }, x: { A: 1 }, names: { A: 'NEW, A ver.' } });
  assert.throws(() => findAlbum(mk(['1\nNEW, A ver.\n리센느\n-\n-']), cfg));
  assert.throws(() => findAlbum(mk(['1\nOld\n리센느\n3\n1.0']), cfg));
});
test('판매량이 빈 줄은 다른 버전이 읽혔을 때만 건너뛴다', () => {
  const cfg = { artistMatch: ['리센느'], album: 'New' }, ok = '1\nNEW, A ver.\n리센느\n10\n1.0', blank = '9\nNEW, B ver.\n리센느\n4.5', mk = t => ({ texts: t, rows: t.map(parseRow) });
  assert.deepEqual(findAlbum(mk([ok, ok.replace('NEW', 'X'), ok.replace('NEW', 'Y'), ok.replace('NEW', 'Z'), blank]), cfg).v, { A: 10 });
  assert.throws(() => findAlbum(mk([ok, blank]), cfg));
});
test('기록 시각은 확인한 시각, 옛 차트는 거부', () => {
  const now = Date.parse('2027-01-02T00:03:00+09:00');
  assert.equal(timeOf('2027-01-01T23:20', now), '2027-01-02T00:03');
  assert.throws(() => timeOf('2026-11-01T10:00', now));
});
test('첫 주에는 순위만 바뀌어도 기록하고, 누적은 그대로', () => {
  const h = [{ t: '2027-01-01T12:00', v: { A: 5 }, r: { A: 2 }, x: { A: 1 } }], e = { t: '2027-01-01T12:05', v: { A: 5 }, r: { A: 1 }, x: { A: 1 } };
  assert.equal(record(h, e), false);
  assert.equal(record(h, e, true), true);
  assert.equal(aggregate(h, '2027-01-01').total, 5);
});
test('옛 차트는 거부, 변화 없으면 저장 안 함', () => {
  const h = H([['2027-01-01T12:00', { A: 1 }]]);
  assert.equal(record(h, { t: '2027-01-01T12:10', v: { A: 1 } }), false);
  assert.throws(() => record(h, { t: '2027-01-01T11:00', v: { A: 1 } }));
});
