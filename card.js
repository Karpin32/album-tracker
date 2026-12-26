// 저장용 이미지(PNG, 1080×1350)를 그린다. 색은 여기 INK만 바꾸면 된다.
(function (root) {
  const INK = { bg: '#0d3b2b', text: '#ffffff', dim: '#a9cfbf', panel: '#ffffff', ink: '#13211b', mut: '#56685f', us: '#0a8f63', them: '#8a5bd6', bar: '#7fd8b4', track: '#1d5340' };
  const W = 1080, H = 1350, M = 84, FONT = '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';
  const n = x => Math.round(x).toLocaleString('ko-KR');
  const diff = x => (x < 0 ? '−' : '+') + n(Math.abs(x));

  function sheet(d) {
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d');
    // 글자를 쓴다. max보다 넓으면 크기를 줄여 맞춘다
    const text = (s, x, y, size, { color = INK.text, weight = 500, align = 'left', max = W - M * 2 } = {}) => {
      do { g.font = `${weight} ${size}px ${FONT}`; } while (g.measureText(s).width > max && (size -= 2) > 18);
      g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
      return g.measureText(s).width;
    };
    const box = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    box(0, 0, W, H, 0, INK.bg);
    text(d.artist, M, 122, 38, { color: INK.dim });
    text(d.album, M, 196, 66, { weight: 800 });
    text(d.demo ? '예시 이미지이며 실제 판매량이 아닙니다' : `${d.stamp} 기준, 한터 실시간 음반차트 합계`, M, H - 62, 29, { color: INK.dim, max: 640 });
    if (d.site) text(d.site, W - M, H - 62, 29, { color: INK.dim, align: 'right', max: 250 });
    return { cv, text, box };
  }

  function solo(d) {
    const { cv, text, box } = sheet(d);
    text(d.label, M, 352, 42, { color: INK.dim });
    text(`${n(d.first)}장`, M, 526, 168, { weight: 800 });
    const top = Math.max(1, ...d.days.map(x => x.sold || 0)), step = (W - M * 2) / 7, base = 1106;
    text('하루 판매량', M, 650, 34, { color: INK.dim });
    d.days.forEach((x, i) => {
      const c = M + step * (i + .5), h = x.sold == null ? 0 : Math.max(6, x.sold / top * 330);
      if (h) { box(c - 42, base - h, 84, h, [12, 12, 0, 0], INK.bar); text(n(x.sold), c, base - h - 18, 28, { align: 'center', weight: 700, max: step - 6 }); }
      box(c - 42, base, 84, 4, 0, INK.track);
      text(`${i + 1}일`, c, base + 52, 32, { align: 'center', color: x.sold == null ? INK.dim : INK.text });
    });
    return cv;
  }

  function versus(d) {
    const { cv, text, box } = sheet(d), r = d.rival, i = d.at, theirs = r.daily[i], gap = d.first - theirs;
    text(`${r.name} ${i + 1}일째 ${d.live ? '마감 ' : ''}누적과 비교${d.live ? ' (집계 중)' : ''}`, M, 276, 38, { color: INK.dim });
    text(`${diff(gap)}장`, M, 420, 140, { weight: 800 });
    box(M - 30, 476, W - M * 2 + 60, 736, 36, INK.panel);
    const half = (W - M * 2) / 2;
    [[r.name, theirs, INK.them], [d.album, d.first, INK.us]].forEach(([name, v, color], k) => {
      const x = M + 10 + k * half;
      box(x, 520, 26, 26, 7, color);
      text(name, x + 40, 544, 32, { color: INK.ink, max: half - 70 });
      text(n(v), x, 612, 62, { color: INK.ink, weight: 800, max: half - 30 });
    });
    const top = Math.max(1, d.first, ...r.daily.filter(v => v != null)), x0 = M + 100, full = W - M - x0 - 160;
    for (let k = 0; k < 7; k++) {
      const y = 662 + k * 76, v = r.daily[k], u = d.days[k].cum;
      text(`${k + 1}일`, M + 10, y + 38, 30, { color: INK.mut });
      const rows = [[v, INK.them], [u, INK.us]].filter(a => a[0] != null), off = rows.length === 1 ? 14 : 0;
      rows.forEach(([a, color], j) => {
        box(x0, y + off + j * 28, Math.max(4, a / top * full), 24, [0, 6, 6, 0], color);
        text(n(a), W - M - 6, y + off + j * 28 + 21, 26, { color: INK.ink, align: 'right' });
      });
    }
    return cv;
  }

  function goals(d) {
    const { cv, text, box } = sheet(d), done = d.goals.filter(x => x.t), best = done[done.length - 1];
    text(`${best.when} 달성`, M, 352, 42, { color: INK.dim });
    text(`${best.name} 돌파`, M, 520, 150, { weight: 800 });
    const shown = d.goals.slice(-6);
    shown.forEach((x, i) => {
      const y = 620 + i * 100;
      box(M, y, W - M * 2, 84, 20, x.t ? INK.panel : INK.track);
      text(x.name, M + 32, y + 56, 40, { color: x.t ? INK.ink : INK.dim, weight: 700, max: 260 });
      text(x.t ? x.when : `${n(x.left)}장 남음`, W - M - 32, y + 55, 34, { color: x.t ? INK.mut : INK.dim, align: 'right', max: 560 });
    });
    return cv;
  }
  root.Card = { solo, versus, goals };
})(this);
