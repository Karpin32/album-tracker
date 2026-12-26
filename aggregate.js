// 수집 기록 → 판매일별 결과. 브라우저와 Node가 같이 쓴다.
// 기록 한 건: { t: '2027-05-01T13:42' (한국 시각), v: { 버전: 그날 판매량 }, ... } 여기서는 t와 v만 쓴다
(function (root) {
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const addDays = (key, n) => new Date(Date.parse(key + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const dayIndex = (release, key) => Math.round((Date.parse(key) - Date.parse(release)) / 86400000);

  // 차트의 판매량은 매일 10시 전후에 0부터 다시 센다. 그 전까지는 전날 최종값이 그대로 보인다.
  function isReset(prev, cur, hm) {
    const keys = Object.keys(prev);
    if (keys.length === Object.keys(cur).length && keys.every(k => cur[k] === prev[k])) return false;
    if (hm >= '10:10' || sum(cur) < sum(prev) / 2) return true;
    return hm >= '09:50' && keys.some(k => (cur[k] ?? 0) < prev[k]);
  }

  // 하루의 시간 칸: 9 = 첫 갱신 전까지 한꺼번에 잡힌 분량, 10~23 = 그 시각, 24 = 자정 이후 반영분
  function slotOf(t, day, isFirst) {
    if (t.slice(0, 10) > day) return 24;
    const h = Number(t.slice(11, 13));
    return isFirst && h <= 10 ? 9 : Math.max(9, h);
  }

  function aggregate(history, release) {
    const book = new Map(), series = [];
    let closed = 0;                               // 지난 날들의 합
    let day = null, raw = {};
    for (const { t, v } of [...history].sort((a, b) => (a.t < b.t ? -1 : 1))) {
      const date = t.slice(0, 10);
      if (date < release) continue;
      if (day === null || (date !== day && isReset(raw, v, t.slice(11)))) {
        if (day !== null) closed += sum(book.get(day).ver);
        day = date;
      }
      raw = v;
      const isFirst = !book.has(day);
      if (isFirst) book.set(day, { ver: {}, slots: {} });
      const b = book.get(day), before = sum(b.ver);
      Object.assign(b.ver, v);                    // 100위 밖으로 빠진 버전은 마지막 값을 유지
      const slot = slotOf(t, day, isFirst);
      b.slots[slot] = (b.slots[slot] || 0) + sum(b.ver) - before;
      series.push({ t, v: closed + sum(b.ver) });
    }
    const last = [...book.keys()].pop(), n = Math.max(7, last ? dayIndex(release, last) + 1 : 0);
    let cum = 0;
    const days = Array.from({ length: n }, (_, i) => {
      const key = addDays(release, i), b = book.get(key);
      if (!b) return { i, key, sold: null, cum: null, ver: {}, slots: {} };
      return { i, key, sold: sum(b.ver), cum: cum += sum(b.ver), ...b };
    });
    return { days, total: cum, series };
  }

  // 목표마다 누적이 처음 넘은 것으로 확인된 시각 (없으면 null)
  const reach = (series, goals) => [...goals].sort((a, b) => a - b).map(goal => ({ goal, t: series.find(p => p.v >= goal)?.t || null }));

  const api = { aggregate, reach, sum, addDays, dayIndex };
  if (typeof module !== 'undefined') module.exports = api; else root.Tracker = api;
})(this);
