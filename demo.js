// 미리보기용으로 지어낸 숫자. 실제 판매량이 아니다.
window.demoData = function (cfg, late) {
  const release = '2027-05-03', plan = [['Photo', .5], ['Digipack', .3], ['Platform', .2]];
  const perDay = [148000, 71000, 88000, 52000, 97000, 21000, 134000, 9000, 4200, 2600];
  const curve = { 9: .04, 10: .02, 11: .06, 12: .05, 13: .1, 14: .16, 15: .13, 16: .1, 17: .08, 18: .09, 19: .07, 20: .05, 21: .03, 22: .02 };
  const now = late ? '2027-05-12T20:30' : '2027-05-07T18:20', history = [];
  perDay.forEach((n, i) => {
    let part = 0;
    for (const h in curve) {
      part += curve[h];
      const t = `${Tracker.addDays(release, i)}T${h === '9' ? '10:00' : h.padStart(2, '0') + ':15'}`;
      if (t <= now) history.push({ t, v: Object.fromEntries(plan.map(([k, s], j) => [k, Math.round(n * part * (s + ((i + j) % 3 - 1) * .08))])) });
    }
  });
  return { cfg: { ...cfg, album: 'NEXT ALBUM', kind: '예시', release }, history, now: Date.parse(now + ':00+09:00') };
};
