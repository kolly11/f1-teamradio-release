// TeamRadio 레이스 전략 (4.46): 남은 랩 전체를 놓고 「몇 번 · 언제 · 어떤 타이어로」 피트하면 가장 빨리 끝나는지 계산한다. 전략 화면(index.html)이 쓴다.
//  · 한 스틴트의 손해 = Σ 랩마다 (마모 % × 0.047초 × 랩 길이/90초 + 타이어 종류 차이) + 새 타이어 첫 랩 예열. 마모가 75%를 넘으면 손해를 더 얹는다
//  · 0.047 과 종류 차이는 저장된 실제 레이스의 랩(마른 노면 1,300여 랩)에서 구한 값. 연료는 어느 전략이나 똑같이 줄어서 비교에는 넣지 않는다
//  · 값은 모두 「지금부터 결승선까지」 초이고, 전략끼리의 차이만 뜻이 있다
window.STRAT = (() => {
  const DRY = [16, 17, 18], IX = { 16: 0, 17: 1, 18: 2, 7: 3, 8: 4 }, RATIO = { 16: 1.3, 17: 1, 18: 0.74, 7: 1.2, 8: 0.9 };
  const K = 0.047, WARM = 0.5, LIMIT = 75, MAXW = 85, MIN_ST = 2, OFF0 = { sm: 0.2, mh: 0.3 };
  const med = a => { const s = a.slice().sort((p, q) => p - q); return s.length ? s[s.length >> 1] : 0; };
  // 컴파운드별 랩당 평균 마모: 이번 레이스에서 달리는 차들의 실측 → 누적 학습 → 다른 컴파운드에서 비율로 환산
  function rates(cars, learn, wrate, rateOf) {
    const r = {}, src = {};
    for (const k of DRY) {
      const m = cars.filter(c => c.rs === 2 && c.tyre === k).map(rateOf).filter(v => v > 0);
      const L = learn && learn[k] && learn[k].n >= 8 ? learn[k].r.reduce((a, v) => a + v, 0) / 4 : 0;
      if (m.length >= 2) { r[k] = med(m); src[k] = 'meas'; } else if (L > 0) { r[k] = L; src[k] = 'learn'; } else if (m.length) { r[k] = m[0]; src[k] = 'meas'; }
    }
    const known = DRY.filter(k => r[k] > 0), ref = known.length ? med(known.map(k => r[k] / RATIO[k])) : (wrate || 3);
    for (const k of DRY) if (!(r[k] > 0)) { r[k] = ref * RATIO[k]; src[k] = 'est'; }
    return { r, src };
  }
  // 스틴트 손해의 누적합: cost[n] = 새로 끼고 n 랩 달린 손해. w0 = 낄 때의 평균 마모, q = 가장 닳은 바퀴 / 평균
  function curve(w0, rate, off, kk, q, n, warm) {
    const c = [0]; let s = warm; for (let j = 0; j < n; j++) { const w = w0 + rate * (j + 0.5), hi = w * q; s += w * kk + off + (hi > LIMIT ? (hi - LIMIT) * 0.12 : 0); c.push(s); } return c;
  }
  const at = (c, n) => { if (n <= 0) return 0; const i = Math.floor(n), f = n - i; return i >= c.length - 1 ? c[c.length - 1] : i === 0 ? c[1] * f : c[i] + (c[i + 1] - c[i]) * f; };
  // o: { lap, prog, total, tyre, w(평균 마모), q, pace(지금 페이스 초), used:[컴파운드], must(다른 종류를 꼭 써야 함), sets:{k:[{w,n}]}|null, rate, off, loss, lossNow, maxStops, kMul }
  function plans(o) {
    const T = o.total, left = T - o.prog; if (!(left > 0) || !DRY.includes(o.tyre)) return [];
    const kk = K * (o.pace / 90) * (o.kMul || 1), sc = o.pace / 90, N = Math.ceil(left) + 1, off = { 16: 0, 17: o.off.sm * sc, 18: (o.off.sm + o.off.mh) * sc };
    const cur = curve(o.w, o.rate[o.tyre], off[o.tyre], kk, o.q, N, 0), fresh = {}, second = {}, stock = {};   // second = 같은 종류를 두 번 쓸 때의 두 번째 세트 (중고면 그만큼 닳은 채로 시작)
    for (const k of DRY) { const l = o.sets ? o.sets[k] || [] : [{ w: 0, n: 9 }]; stock[k] = l.reduce((a, s) => a + s.n, 0); const s0 = l.find(s => s.n > 0); const mk = w => ({ c: curve(w, o.rate[k], off[k], kk, o.q, N, WARM * sc), w0: w }); fresh[k] = mk(s0 ? s0.w : 0); const s1 = s0 && s0.n > 1 ? s0 : l.find(s => s !== s0 && s.n > 0); second[k] = s1 ? mk(s1.w) : fresh[k]; }
    const best = new Map(), hi = (w0, k, n) => (w0 + o.rate[k] * n) * o.q, pitL = p => (p === o.lap && o.lossNow != null ? o.lossNow : o.loss) + (o.traffic && o.traffic.get(p) || 0);
    const add = (key, t, st) => { const mx = Math.max(...st.map(s => s.end)); const e = best.get(key), pen = mx > LIMIT ? (mx - LIMIT) * 1 + Math.max(0, mx - MAXW) * 4 : 0, v = t + pen; if (!e) best.set(key, { key, t: v, st, mx, tp: new Map([[st.length > 1 ? st[0].to : 0, v]]) }); else { const p = st.length > 1 ? st[0].to : 0, w = e.tp.get(p); if (w == null || v < w) e.tp.set(p, v); if (v < e.t) { e.t = v; e.st = st; e.mx = mx; } } };
    const cs = { k: o.tyre, from: o.lap, end: 0 };
    if (!o.must) add(String(o.tyre), at(cur, left), [Object.assign({}, cs, { to: T, end: hi(o.w, o.tyre, left) })]);
    if (T - o.lap < 1) return fin(best);
    for (let p = o.lap; p <= T - 1; p++) {
      const n0 = p - o.prog; if (n0 < 0) continue; const a = at(cur, n0), e0 = hi(o.w, o.tyre, n0), s0 = Object.assign({}, cs, { to: p, end: e0 }), n1 = T - p;
      for (const k of DRY) {
        if (!stock[k]) continue;
        if (!(o.must && k === o.tyre)) add(o.tyre + '-' + k, a + pitL(p) + at(fresh[k].c, n1), [s0, { k, from: p + 1, to: T, end: hi(fresh[k].w0, k, n1), w0: fresh[k].w0 }]);
        if (o.maxStops < 2 || n1 < MIN_ST * 2) continue;
        for (const m of DRY) {
          if (!stock[m] || (m === k && stock[k] < 2) || (o.must && k === o.tyre && m === o.tyre)) continue;
          const F2 = m === k ? second[m] : fresh[m]; let bt = 1e18, bp = 0; for (let p2 = p + MIN_ST; p2 <= T - MIN_ST; p2++) { const v = at(fresh[k].c, p2 - p) + at(F2.c, T - p2); if (v < bt) { bt = v; bp = p2; } }
          if (bp) add(o.tyre + '-' + k + '-' + m, a + pitL(p) + o.loss + bt, [s0, { k, from: p + 1, to: bp, end: hi(fresh[k].w0, k, bp - p), w0: fresh[k].w0 }, { k: m, from: bp + 1, to: T, end: hi(F2.w0, m, T - bp), w0: F2.w0 }]);
        }
      }
    }
    return fin(best);
  }
  function fin(best) {
    const l = [...best.values()].sort((a, b) => a.t - b.t);
    for (const e of l) { e.stops = e.st.length - 1; e.d = e.t - l[0].t; const ok = [...e.tp].filter(q => q[1] <= e.t + 1).map(q => q[0]); e.win = e.stops ? [Math.min(...ok), Math.max(...ok)] : null; }
    return l;
  }
  // 그래프용: 전략 e 를 따를 때 랩마다 걸린 시간의 손해(초). [[랩 진행, 손해], …], 피트는 같은 랩에서 뛰어오른다
  function trace(o, e) {
    const kk = K * (o.pace / 90) * (o.kMul || 1), sc = o.pace / 90, off = { 16: 0, 17: o.off.sm * sc, 18: (o.off.sm + o.off.mh) * sc }, pts = [[o.prog, 0]]; let t = 0, x = o.prog;
    e.st.forEach((z, i) => { let w = i ? z.w0 || 0 : o.w; if (i) { t += (z.from - 1 === o.lap && o.lossNow != null ? o.lossNow : o.loss) + (i === 1 && o.traffic && o.traffic.get(z.from - 1) || 0) + WARM * sc; pts.push([x, t]); }
      while (x < z.to - 1e-6) { const nx = Math.min(z.to, Math.floor(x + 1e-6) + 1), d = nx - x, m = w + o.rate[z.k] * d / 2, hi = m * o.q; t += d * (m * kk + off[z.k] + (hi > LIMIT ? (hi - LIMIT) * 0.12 : 0)); w += o.rate[z.k] * d; x = nx; pts.push([x, t]); } });
    return pts;
  }
  // 피트 랩 p 를 정했을 때의 가장 짧은 시간 (두 드라이버 조율에 쓴다): Map 랩 → 초
  function byLap(l) { const m = new Map(); for (const e of l) for (const [p, t] of e.tp) if (p && (!m.has(p) || t < m.get(p))) m.set(p, t); return m; }
  // 두 대가 피트를 나누는 세 가지 방법을 견준다. gap = 두 차가 피트에 들어올 때의 시간 차(초), box = 한 대가 자리를 비우기까지 걸리는 시간
  function pair(A, B, gap, box) {
    const a = byLap(A), b = byLap(B); if (!a.size || !b.size) return null;
    const r = { same: null, a: null, b: null }, set = (k, t, pa, pb, wait) => { if (!r[k] || t < r[k].t) r[k] = { k, t, pa, pb, wait }; };
    for (const [pa, ta] of a) for (const [pb, tb] of b) { const wait = pa === pb ? Math.max(0, box - Math.abs(gap)) : 0; set(pa === pb ? 'same' : pa < pb ? 'a' : 'b', ta + tb + wait, pa, pb, wait); }
    const l = Object.values(r).filter(Boolean).sort((x, y) => x.t - y.t); l.forEach(e => e.d = e.t - l[0].t); return l;
  }
  // ---- 비: 지금 노면에서 어느 타이어가 빠른가 (4.47)
  // 차마다 (방금 랩 또는 이번 랩의 구간 시간) ÷ (그 차의 마른 노면 베스트) 를 구해 타이어 종류별 중앙값을 견준다.
  // 두 종류가 모두 2대 이상 달리면 그 차이가 답이다(실측). 비교할 차가 없으면 기준 비율로 어림한다(추정): 마른 타이어가 베스트의 110%면 인터, 인터가 118%면 웻
  const WCLS = t => t === 7 ? 'I' : t === 8 ? 'W' : DRY.includes(t) ? 'D' : '', ON0 = { i: 1.10, w: 1.18 };
  // skip[차] = 세이프티카 · VSC 가 마지막으로 걸린 랩: 그 랩의 시간은 노면과 상관없이 느리므로 쓰지 않는다
  function pace(cars, sc, skip) {
    const g = { D: [], I: [], W: [] }, by = {};
    if (sc !== 1 && sc !== 2) for (const c of cars) {
      const k = WCLS(c.tyre); if (!k || c.rs !== 2 || c.pit || c.la || !(c.age >= 1)) continue;   // 바꾼 뒤 첫 랩은 뺀다
      const sk = skip && skip[c.i] || 0, ref = !c.cu || c.cu.some(t => DRY.includes(t)) ? c.best : 0, b = c.bls || [], s = c.cs || [];
      if (!(ref > 0)) continue;
      const cur = c.lap > sk, v = cur && c.sec === 2 && s[0] > 0 && s[1] > 0 && b[0] > 0 && b[1] > 0 ? (s[0] + s[1]) / (b[0] + b[1]) : cur && c.sec === 1 && s[0] > 0 && b[0] > 0 ? s[0] / b[0] : c.age >= 2 && c.last > 0 && c.lap - 1 > sk ? c.last / ref : 0;
      if (v > 0.9 && v < 2) { g[k].push(v); by[c.i] = v; }
    }
    // 아무도 마른 노면 기록이 없으면(비로 출발) 비율을 만들 수 없다. 그때는 같은 순간의 랩 타임끼리만 견준다 (raw)
    let raw = false; if (!g.D.length && !g.I.length && !g.W.length && sc !== 1 && sc !== 2) { const l = cars.filter(c => c.rs === 2 && !c.pit && !c.la && c.age >= 2 && c.last > 0 && c.lap - 1 > (skip && skip[c.i] || 0) && WCLS(c.tyre)), R = med(l.map(c => c.last)); if (R > 0) { raw = true; for (const c of l) { const v = c.last / R; if (v < 1.5) { g[WCLS(c.tyre)].push(v); by[c.i] = v; } } } }
    const o = { by, raw }; for (const k of ['D', 'I', 'W']) o[k] = { n: g[k].length, r: med(g[k]) }; return o;
  }
  // o: { pace(위 결과), own(내 차의 비율, 없으면 0), cur 'D|I|W', lapS, loss, left(남은 랩), on, wx(지금 날씨 0~5), planned(어차피 한 번 더 피트해야 하나) }
  function rain(o) {
    const p = o.pace, me = o.own || (p[o.cur] && p[o.cur].n ? p[o.cur].r : 0), r = { cur: o.cur, to: '', adv: 0, src: '', pay: 0, go: false };
    const alts = ['D', 'I', 'W'].filter(k => k !== o.cur && p[k].n >= 2);
    if (me && alts.length) {
      const a = alts.sort((x, y) => p[x].r - p[y].r)[0], adv = (me - p[a].r) * o.lapS;
      r.src = 'meas'; r.to = a; r.adv = adv; r.n = p[a].n;
    } else if (me && !p.raw) {
      const v = me; r.src = 'est';
      if (o.cur === 'D') { if (v >= o.on.w + 0.12) { r.to = 'W'; r.adv = (v - o.on.w) * o.lapS; } else { r.to = 'I'; r.adv = (v - o.on.i) * o.lapS; } }
      else if (o.cur === 'I') { if (v >= (o.on.i + o.on.w) / 2) { r.to = 'W'; r.adv = (v - o.on.w) * o.lapS; } else { r.to = 'D'; r.adv = (o.on.i - v) * o.lapS; if (o.wx >= 3 && r.adv > 0) r.adv = -99; } }   // 비가 오는 동안에는 추정만으로 마른 타이어를 권하지 않는다
      else { r.to = 'I'; r.adv = (o.on.w - v) * o.lapS; if (o.wx >= 4 && r.adv > 0) r.adv = -99; }
    } else return r;
    r.pay = r.adv > 0 ? o.loss / r.adv : Infinity;
    r.go = r.adv > 0.3 && (o.planned || r.pay < o.left);   // 남은 랩 안에 피트 손실을 되찾을 수 있을 때만 권한다
    return r;
  }
  // 예보에서 처음 비가 오는 때와 그치는 때 (분). f = [몇 분 뒤, 날씨, 노면, 기온, 비 확률]
  function rainAt(fc) { const w = f => f[1] >= 3, l = fc.slice().sort((a, b) => a[0] - b[0]), i = l.findIndex(w); if (i < 0) return null; const e = l.findIndex((f, k) => k > i && !w(f)); return { from: l[i][0], prev: i ? l[i - 1][0] : 0, pct: l[i][4], heavy: l.some((f, k) => k >= i && f[1] >= 4), to: e < 0 ? null : l[e][0] }; }
  return { DRY, IX, K, LIMIT, OFF0, ON0, WCLS, rates, plans, trace, byLap, pair, pace, rain, rainAt };
})();
