// 최적 주행 제안 (4.36): 실제 트랙 폭 안에서 랩 타임이 가장 짧은 주행선을 찾고, 그 차가 실제로 낸 한계(속도별 코너링 · 제동 · 가속)로 속도 · 브레이크 · 스로틀을 거꾸로 계산한다.
// 인터넷이나 외부 AI 서비스는 쓰지 않는다. 모두 이 PC 의 브라우저에서 계산한다.
const COACH = (() => {
  const DS = 3, G0 = 9.81, HALF = 1.0;   // 격자 간격 m · 중력 · 차폭의 절반
  const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });   // 화면이 멈추지 않게 잠깐 쉰다 (setTimeout 은 다른 탭을 보는 동안 1초씩 늦어진다)
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const pct = (a, p) => { if (!a.length) return NaN; const s = Array.from(a).sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))]; };
  const smC = (a, w) => { const n = a.length, o = new Float64Array(n); let s = 0; for (let q = -w; q <= w; q++) s += a[(q + n) % n]; for (let i = 0; i < n; i++) { o[i] = s / (2 * w + 1); s += a[(i + w + 1) % n] - a[(i - w + n) % n]; } return o; };

  // 1 m 간격 랩(R)을 트랙 격자로 옮긴다: 격자마다 가운데 선에서 옆으로 떨어진 거리(오른쪽 +) · 랩 거리 · 속도 · 페달
  // 격자마다 그 자리의 가로선과 주행선이 만나는 점을 찾는다 (가장 가까운 점으로 어림하면 굽은 정도가 거칠게 나온다)
  function onTrack(sd, R) {
    const n = sd.n, m = R.x.length, off = new Float64Array(n), D = new Float64Array(n), V = new Float64Array(n), TH = new Float64Array(n), BK = new Float64Array(n), T = new Float64Array(n), ok = new Uint8Array(n); let miss = 0;
    const at = new Int32Array(n).fill(-1); let last = null, bad = 0; for (let i = 0; i < m; i += 2) { const h = sd.near(R.x[i], R.z[i], null, last == null ? Math.round(i / 3) : last); if (!h || h.d > 25) { bad++; continue; } last = h.i; at[h.i] = i; }
    if (bad > m / 2 * 0.03) return null;
    for (let k = 0; k < n; k++) { let g = at[k]; for (let q = 1; g < 0 && q < 8; q++) { g = at[(k + q) % n]; if (g < 0) g = at[(k - q + n) % n]; } if (g < 0) { miss++; continue; }
      const tx = -sd.nz[k], tz = sd.nx[k], cx = sd.cl[k][0], cz = sd.cl[k][1], f = i => { i = (i % m + m) % m; return (R.x[i] - cx) * tx + (R.z[i] - cz) * tz; }; let hit = false;
      for (let q = 0; q < 26 && !hit; q++) for (const i of q ? [g + q, g - q] : [g]) { const a = f(i), b = f(i + 1); if (a * b > 0 || a === b) continue; const u = a / (a - b), p = (i % m + m) % m, r = (p + 1) % m; if (Math.hypot(R.x[r] - R.x[p], R.z[r] - R.z[p]) > 12) continue; const mix = A => A[p] + (A[r] - A[p]) * u;
        const o = (mix(R.x) - cx) * sd.nx[k] + (mix(R.z) - cz) * sd.nz[k]; if (Math.abs(o) > sd.wd[k] / 2 + 12) continue; off[k] = o; D[k] = p + u; V[k] = mix(R.spd) / 3.6; TH[k] = mix(R.thr) / 100; BK[k] = mix(R.brk) / 100; T[k] = mix(R.t) / 1000; ok[k] = 1; hit = true; break; }
      if (!hit) miss++; }
    if (miss > n * 0.05) return null;
    for (let k = 0; k < n; k++) if (!ok[k]) { let a = k, b = k; while (!ok[a]) a = (a - 1 + n) % n; while (!ok[b]) b = (b + 1) % n; const f = ((k - a + n) % n) / (((b - a + n) % n) || 1); for (const A of [off, V, TH, BK]) A[k] = A[a] + (A[b] - A[a]) * f; for (const [A, W] of [[D, m], [T, R.t[m - 1] / 1000]]) { let v = A[b] - A[a]; if (v < 0) v += W; v = A[a] + v * f; A[k] = v >= W ? v - W : v; } }   // 출발선을 넘는 빈칸은 한 바퀴를 이어서 센다
    return { off: smC(off, 1), D, V, TH, BK, T };
  }
  // 옆 위치 → 주행선 좌표 · 점 사이 거리 · 굽은 정도(부호: + = 오른쪽)
  function lineOf(sd, off) {
    const n = sd.n, X = new Float64Array(n), Z = new Float64Array(n), ds = new Float64Array(n), k = new Float64Array(n);
    for (let i = 0; i < n; i++) { X[i] = sd.cl[i][0] + sd.nx[i] * off[i]; Z[i] = sd.cl[i][1] + sd.nz[i] * off[i]; }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; ds[i] = Math.hypot(X[j] - X[i], Z[j] - Z[i]); }
    for (let i = 0; i < n; i++) k[i] = curvAt(X, Z, i, n);
    return { X, Z, ds, k };
  }
  const CW = 5;   // 15 m 앞뒤 세 점의 원
  function curvAt(X, Z, i, n) { const a = (i - CW + n) % n, b = (i + CW) % n, ax = X[i] - X[a], az = Z[i] - Z[a], bx = X[b] - X[i], bz = Z[b] - Z[i], cx = X[b] - X[a], cz = Z[b] - Z[a]; return 2 * (ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz)) || 1); }


  // ---- 차의 한계 모델: 옆 힘 = g0·(1 + CV·v²), 제동 = 옆 힘 · rb, 가속 = 풀 스로틀로 달린 곳의 속도별 중앙값
  const CV = 0.000306, VB = 5.5556, NB = 20, dragOf = v => 2 + 0.0009 * v * v;
  function longAcc(o, L, n) { const v = smC(o.V, 1), ax = new Float64Array(n); for (let i = 0; i < n; i++) { const a = (i - 2 + n) % n, b = (i + 2) % n; let s = 0; for (let q = 0; q < 4; q++) s += L.ds[(a + q) % n]; ax[i] = (v[b] * v[b] - v[a] * v[a]) / 2 / (s || 1); } return ax; }
  const DEF = [13.6, 13.6, 13.6, 13.6, 13.5, 13.3, 13.0, 12.8, 12.0, 11.0, 9.8, 8.8, 8.0, 6.8, 4.8, 2.8, 1.2, 0.4, 0, 0];   // 기록에 없는 속도 칸을 메우는 값
  function model(laps, sd) {   // laps = [{o, L, tel}]
    const n = sd.n, br = [], acc = Array.from({ length: NB }, () => []);
    for (const { o, L, tel } of laps) { if (!tel) continue; const ax = o.ax = longAcc(o, L, n);
      for (let i = 4; i < n - 4; i++) { const v = o.V[i], ay = Math.abs(L.k[i]) * v * v, b = Math.min(NB - 1, Math.floor(v / VB)); if (ay > 8) continue;
        if (o.BK[i] > 0.85 && o.BK[i - 2] > 0.85) br.push(-ax[i] / (1 + CV * v * v)); if (o.TH[i] > 0.97 && o.TH[i - 2] > 0.97 && o.BK[i] < 0.02) acc[b].push(ax[i]); } }
    const tab = acc.map((x, b) => x.length > 5 ? pct(x, 0.6) : NaN), d = tab.map((x, b) => x - DEF[b]);
    for (let b = 0; b < NB; b++) if (tab[b] !== tab[b]) { let e = 0, w = 0; for (let q = 0; q < NB; q++) if (d[q] === d[q]) { const h = 1 / (1 + (q - b) * (q - b)); e += d[q] * h; w += h; } tab[b] = Math.max(0, DEF[b] + (w ? e / w : 0)); }
    for (let b = 1; b < NB; b++) tab[b] = Math.min(tab[b], tab[b - 1]);
    return { tab, b0: br.length > 12 ? clamp(pct(br, 0.88), 15, 24) : 18.5, g0: 19 };
  }
  const accAt = (M, v) => { const f = clamp(v / VB - 0.5, 0, NB - 1.001), i = f | 0; return M.tab[i] + (M.tab[i + 1] - M.tab[i]) * (f - i); };
  // 준정상 랩 시뮬레이션: 코너 한계 속도 → 뒤에서부터 제동 → 앞에서부터 가속. res = 자리마다의 가속 보정(배터리 · 오르막 · DRS)
  function sim(L, M, res, out) {
    const n = L.k.length, v = out || new Float64Array(n), g = M.g0, k = L.k, ds = L.ds; let lo = 0;
    for (let i = 0; i < n; i++) { const c = Math.abs(k[i]) - g * CV; v[i] = c > 1e-5 ? Math.min(112, Math.sqrt(g / c)) : 112; if (v[i] < v[lo]) lo = i; }
    for (let q = 1; q <= n; q++) { const i = (lo - q + n) % n, j = (i + 1) % n, w = v[j]; if (v[i] <= w) continue; const am = g * (1 + CV * w * w), ay = Math.min(1, Math.abs(k[j]) * w * w / am), d = M.b0 * (1 + CV * w * w) * Math.sqrt(1 - ay * ay) + dragOf(w) * ay; const u = Math.sqrt(w * w + 2 * d * ds[i]); if (u < v[i]) v[i] = u; }
    let T = 0; for (let q = 1; q <= n; q++) { const j = (lo + q) % n, i = (j - 1 + n) % n, w = v[i], am = g * (1 + CV * w * w), ay = Math.min(1, Math.abs(k[i]) * w * w / am); const a = (accAt(M, w) + (res ? res[i] : 0)) * Math.sqrt(1 - ay * ay), u = Math.sqrt(Math.max(1, w * w + 2 * a * ds[i])); if (u < v[j]) v[j] = u; T += 2 * ds[i] / (w + v[j]); }
    sim.v = v; return T;
  }
  // 그 랩이 풀 스로틀이던 자리에서, 표보다 더(덜) 가속한 만큼. 같은 자리에서 같은 배터리를 쓴다고 본다
  function residual(o, L, M, tel) { const n = L.k.length, r = new Float64Array(n), ax = o.ax || longAcc(o, L, n); for (let i = 0; i < n; i++) { const v = o.V[i], ay = Math.min(1, Math.abs(L.k[i]) * v * v / (M.g0 * (1 + CV * v * v))); if (tel ? !(o.TH[i] > 0.97 && o.BK[i] < 0.02) : !(ay < 0.6 && ax[i] > accAt(M, v) * 0.5 - 1.5)) continue; r[i] = clamp(ax[i] - accAt(M, v) * Math.sqrt(1 - ay * ay), -5, 5); } return smC(r, 6); }
  // 접지력 한 값(g0)을 그 랩의 실제 주행선 · 실제 랩 타임에 맞춘다
  function fitGrip(L, M, res, T) { let a = 10, b = 45; const m = Object.assign({}, M), rb = M.b0; for (let q = 0; q < 18; q++) { m.g0 = (a + b) / 2; m.b0 = rb; if (sim(L, m, res) > T) a = m.g0; else b = m.g0; } return (a + b) / 2; }

  // 옆으로 갈 수 있는 끝: 연석이 있으면 차 중심이 트랙 끝까지, 없으면 차가 트랙 안에. 실제로 유효 랩이 지나간 자리까지는 넓혀 준다
  function bounds(sd, offs) { const n = sd.n, lo = new Float64Array(n), hi = new Float64Array(n); for (let i = 0; i < n; i++) { const h = sd.wd[i] / 2, f = s => { const w = s ? sd.kr[i] : sd.kl[i]; return h - (w > 0.4 ? 0.2 : HALF); }; lo[i] = -f(0); hi[i] = f(1); for (const o of offs) { if (o[i] < lo[i]) lo[i] = Math.max(o[i], -h - 0.5); if (o[i] > hi[i]) hi[i] = Math.min(o[i], h + 0.5); } if (lo[i] > hi[i]) lo[i] = hi[i] = (lo[i] + hi[i]) / 2; } return [smC(lo, 1), smC(hi, 1)]; }
  function smoothest(sd, lo, hi, off0, st0) {   // 굽은 정도가 고르게 변하는 선 (성긴 간격 → 촘촘한 간격)
    const n = sd.n, off = Float64Array.from(off0), px = (i, o) => sd.cl[i][0] + sd.nx[i] * o, pz = (i, o) => sd.cl[i][1] + sd.nz[i] * o;
    const cv = (a, oa, b, ob, c, oc) => { const ax = px(b, ob) - px(a, oa), az = pz(b, ob) - pz(a, oa), bx = px(c, oc) - px(b, ob), bz = pz(c, oc) - pz(b, ob); return 2 * (ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz)) || 1); };
    for (let st = st0 || 32; st >= 2; st >>= 1) { const kn = []; for (let i = 0; i < n - st / 2; i += st) kn.push(i); const m = kn.length;
      for (let it = 0; it < 60 * Math.sqrt(32 / st); it++) for (let q = 0; q < m; q++) { const a2 = kn[(q - 2 + m) % m], a = kn[(q - 1 + m) % m], b = kn[q], c = kn[(q + 1) % m], c2 = kn[(q + 2) % m], o = off[b];
        const k0 = cv(a2, off[a2], a, off[a], b, o), k1 = cv(b, o, c, off[c], c2, off[c2]), t = (k0 + k1) / 2, h = cv(a, off[a], b, o, c, off[c]), dh = (cv(a, off[a], b, o + 0.01, c, off[c]) - h) / 0.01; if (Math.abs(dh) < 1e-9) continue; off[b] = clamp(o + clamp((t - h) / dh, -1, 1) * 0.8, lo[b], hi[b]); }
      for (let q = 0; q < m; q++) { const a = kn[(q - 1 + m) % m], b = kn[q], c = kn[(q + 1) % m], d = kn[(q + 2) % m], g = (c - b + n) % n; for (let e = 1; e < g; e++) { const f = e / g, i = (b + e) % n; off[i] = clamp(off[b] + 0.5 * f * (off[c] - off[a] + f * (2 * off[a] - 5 * off[b] + 4 * off[c] - off[d] + f * (3 * (off[b] - off[c]) + off[d] - off[a]))), lo[i], hi[i]); } } }
    return off;
  }
  // 선을 조금씩 옆으로 밀어 보고 랩 타임이 줄면 받아들인다. 화면이 멈추지 않게 중간중간 쉰다
  async function descend(sd, lo, hi, off, M, res, stop, budget) {
    const n = sd.n, L = lineOf(sd, off), v = new Float64Array(n), rough = () => { let s = 0; for (let i = 0; i < n; i++) { const d = L.k[(i + 2) % n] - L.k[i]; s += d * d; } return s; }, LAM = 60; let best = sim(L, M, res, v) + LAM * rough(), t0 = performance.now(), spent = 0;
    for (const amp of [1, 0.5, 0.25, 0.12]) for (let rep = 0; rep < 5; rep++) { let won = 0; for (const w of [40, 20, 10]) for (let c = 0; c < n; c += w >> 1) { for (const sg of [1, -1]) {
      const sv = [], a = c - w - CW - 1, m = 2 * (w + CW + 1) + 1; let any = false;
      for (let q = 0; q < m; q++) { const i = ((a + q) % n + n) % n; sv.push(off[i], L.X[i], L.Z[i], L.ds[i], L.k[i]); }
      for (let q = -w; q <= w; q++) { const i = ((c + q) % n + n) % n, d = amp * sg * 0.5 * (1 + Math.cos(Math.PI * q / w)), o = clamp(off[i] + d, lo[i], hi[i]); if (o !== off[i]) { any = true; off[i] = o; L.X[i] = sd.cl[i][0] + sd.nx[i] * o; L.Z[i] = sd.cl[i][1] + sd.nz[i] * o; } }
      if (!any) continue;
      for (let q = 0; q < m; q++) { const i = ((a + q) % n + n) % n, j = (i + 1) % n; L.ds[i] = Math.hypot(L.X[j] - L.X[i], L.Z[j] - L.Z[i]); L.k[i] = curvAt(L.X, L.Z, i, n); }
      const T = sim(L, M, res, v) + LAM * rough(); if (T < best - 1e-5) { won += best - T; best = T; break; }
      for (let q = 0; q < m; q++) { const i = ((a + q) % n + n) % n; off[i] = sv[q * 5]; L.X[i] = sv[q * 5 + 1]; L.Z[i] = sv[q * 5 + 2]; L.ds[i] = sv[q * 5 + 3]; L.k[i] = sv[q * 5 + 4]; } }
      const now = performance.now(); if (now - t0 > 14) { spent += now - t0; if (stop && stop()) return null; await rest(); t0 = performance.now(); if (spent > budget) return { off, L }; } }
      if (won < 0.002) break; }
    return { off, L };
  }
  // A = 비교 랩, B = 분석할 랩 (둘 다 1 m 간격으로 맞춘 값). 돌려주는 것 = compare() 에 그대로 넣을 수 있는 「제안 랩」
  async function solve(sc, A, B, mA, mB, opt) {
    opt = opt || {}; const sd = sceneSide(sc, false), n = sd.n, oB = onTrack(sd, B), oA = A ? onTrack(sd, A) : null; if (!oB) return { err: 'track' };
    const telOf = (R, m) => { if (!m.hasTel) return false; let t = 0; for (let i = 0; i < R.thr.length; i += 10) if (R.thr[i] > 90) t++; return t > R.thr.length / 10 * 0.1; };
    // 기록된 선의 잔 흔들림(좌표 반올림)은 ±0.35 m 안에서 펴고 잰다. 그대로 두면 접지력을 실제보다 높게 잡는다
    const calm = off => smoothest(sd, off.map(v => v - 0.35), off.map(v => v + 0.35), off, 8);
    const mk = (o, m, R) => ({ o, L: lineOf(sd, calm(o.off)), tel: telOf(R, m), T: m.lapTimeMs / 1000 }), lb = mk(oB, mB, B), la = oA ? mk(oA, mA, A) : null, M = model(la ? [la, lb] : [lb], sd);
    const cut = l => { let c = 0; for (let i = 0; i < n; i++) if (Math.abs(l.o.off[i]) > sd.wd[i] / 2 + 1.2) c++; return c > 3; };
    const rf = l => { let r = null; for (let q = 0; q < 2; q++) { r = residual(l.o, l.L, M, l.tel); l.g = fitGrip(l.L, M, r, l.T); } l.r = r; return l; };
    rf(lb); if (lb.g > 26) return { err: 'cut' }; if (la) rf(la); const useA = la && la.g < 26 && !cut(la) && mA.valid !== false && la.g > lb.g; const race = m => /race/i.test(m.sessionType || '') ? 1 : 0, cap = race(mA) === race(mB) ? 1.12 : 1.04;   // 퀄리와 레이스는 연료 · 타이어가 달라 상대 차의 접지력을 거의 빌려오지 않는다
    M.g0 = useA ? Math.min(la.g, lb.g * cap) : lb.g; const res = lb.r;
    const [lo, hi] = bounds(sd, [lb, la].filter(l => l && !cut(l) && (l === lb ? mB : mA).valid !== false).map(l => l.o.off));
    const d = await descend(sd, lo, hi, smoothest(sd, lo, hi, oB.off), M, res, opt.stop, opt.budget || 4000); if (!d) return null;
    const v = new Float64Array(n), T = sim(d.L, M, res, v), k = d.L.k;
    const thr = new Float64Array(n), brk = new Float64Array(n), t = new Float64Array(n); let acc = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = (v[j] * v[j] - v[i] * v[i]) / 2 / d.L.ds[i], w = v[i], ay = Math.min(1, Math.abs(k[i]) * w * w / (M.g0 * (1 + CV * w * w))), dr = dragOf(w), am = Math.max(0.4, accAt(M, w) + res[i]);
      // 코너링 저항: 옆 힘의 세제곱에 비례 (실제 랩 6만 지점에서 잰 값). 고속 코너에서 풀 스로틀인데도 속도가 그대로인 까닭
      const sc3 = clamp(5 + (w - 45) * 0.12, 5, 9) * ay * ay * ay, th = (ax + dr + sc3) / (am + dr);
      t[i] = acc; acc += 2 * d.L.ds[i] / (w + v[j]); if (th < -0.02) brk[i] = clamp((-ax - dr - sc3) / (M.b0 * (1 + CV * w * w) - dr), 0, 1); else thr[i] = th > 0.92 ? 1 : clamp(th, 0, 1); }
    { const a = smC(thr, 1), c = smC(brk, 1); for (let i = 0; i < n; i++) { thr[i] = thr[i] === 1 ? 1 : a[i]; brk[i] = c[i] < 0.03 ? 0 : c[i]; if (brk[i] > 0.05) thr[i] = 0; } }
    // 랩 거리(내 랩 기준)로 옮긴다
    const len = B.x.length, st = D => D, lap = { d: [], t: [], spd: [], thr: [], brk: [], x: [], z: [], kk: [] }, ord = []; for (let i = 0; i < n; i++) ord.push(i); ord.sort((a, b) => oB.D[a] - oB.D[b]); let ld = -1, base = null;
    const i0 = ord[0]; for (const i of ord) { const D = oB.D[i]; if (!(D > ld + 0.3) || ((i - i0 + n) % n) > n - 2 && D < len / 2) continue; let tt = t[i] - t[i0]; if (tt < 0) tt += T; if (lap.t.length && tt * 1000 < lap.t[lap.t.length - 1]) continue; ld = D; lap.d.push(D); lap.t.push(tt * 1000); lap.spd.push(v[i] * 3.6); lap.thr.push(thr[i] * 100); lap.brk.push(brk[i] * 100); lap.x.push(d.L.X[i]); lap.z.push(d.L.Z[i]); lap.kk.push(k[i]); }
    const o0 = lap.d[0] / Math.max(1, lap.spd[0] / 3.6) * 1000; for (let i = 0; i < lap.t.length; i++) lap.t[i] += o0;
    // 기어 · 핸들은 내 랩의 속도별 기어, 굽은 정도별 핸들 각도로 어림한다 (그래프 · 3D 표시용)
    const gv = Array.from({ length: 40 }, () => []); if (B.gear) for (let i = 0; i < len; i += 3) gv[Math.min(39, B.spd[i] / 10 | 0)].push(B.gear[i]); let lg = 8; const gt = gv.map(x => x.length ? pct(x, 0.5) : 0); for (let i = 39; i >= 0; i--) { if (gt[i]) lg = gt[i]; else gt[i] = lg; }
    let sk = 0, ss = 0; if (B.str) for (let i = 0; i < n; i++) { const q = lb.L.k[i], h = B.str[Math.min(len - 1, Math.round(oB.D[i]))]; if (Math.abs(q) > 1 / 200) { sk += q * q; ss += q * h; } } const sr = sk ? ss / sk : 0;
    lap.gear = lap.spd.map(x => gt[Math.min(39, x / 10 | 0)]); lap.str = lap.kk.map(q => clamp(q * sr, -100, 100)); delete lap.kk;
    const secT = ms => { if (!(ms > 0)) return 0; let i = 0; while (i < len - 1 && B.t[i] < ms) i++; let q = 0; while (q < lap.d.length - 1 && lap.d[q] < i) q++; return lap.t[q]; }, e1 = secT(mB.s1), e2 = mB.s1 > 0 && mB.s2 > 0 ? secT(mB.s1 + mB.s2) : 0;
    lap.meta = { s1: Math.round(e1), s2: Math.round(e2 ? e2 - e1 : 0), s3: Math.round(e2 ? T * 1000 - e2 : 0), sessionType: mB.sessionType || '', track: mB.track, trackLength: len - 1, lapTimeMs: Math.round(T * 1000), hasTel: true, valid: true, driver: say2('AI 제안', 'AI lap'), lap: '–', __ai: 1 }; lap.__fixT = 1;
    return { lap, T, tB: lb.T, gB: lb.g, gA: la ? la.g : null, g: M.g0, useA: !!useA, M, sd, off: d.off, offB: oB.off, D: oB.D, lo, hi, telB: lb.tel, k };
  }
  return { onTrack, lineOf, model, sim, fitGrip, residual, solve, smC, pct };
})();

// ------------------------------------------------------------------ 화면: 제안 카드 (실시간 랩 비교 · 랩 비교 분석 · 세션 기록이 함께 쓴다)
const COACH_COL = '#b8f53d';
(() => { const st = document.createElement('style'); st.textContent = `
.coach .ctop { display: flex; flex-wrap: wrap; gap: 6px 26px; align-items: baseline; margin-bottom: 10px; } .coach .ctop small { display: block; color: var(--dim); font-size: 13px; } .coach .ctop b { font-size: 24px; font-variant-numeric: tabular-nums; }
.coach .cgrid { display: grid; grid-template-columns: minmax(250px, 330px) minmax(0, 1fr); gap: 12px; } @media (max-width: 1000px) { .coach .cgrid { grid-template-columns: minmax(0, 1fr); } }
.coach .clist { display: flex; flex-direction: column; gap: 5px; max-height: 660px; overflow-y: auto; scrollbar-width: thin; }
.coach .citem { text-align: left; padding: 7px 10px; border-radius: 7px; background: var(--panel2); border: 1px solid var(--line); cursor: pointer; } .coach .citem:hover { border-color: #4a4130; } .coach .citem.on { border-color: var(--accent); background: #24211b; }
.coach .citem .h { display: flex; justify-content: space-between; gap: 8px; font-weight: 700; } .coach .citem .h small { font-weight: 400; font-size: 13px; color: var(--dim); } .coach .citem .h span { color: ${COACH_COL}; font-variant-numeric: tabular-nums; } .coach .citem ul { margin: 4px 0 0; padding-left: 17px; font-size: 14px; line-height: 1.5; }
.coach canvas { width: 100%; display: block; } .coach .cmap { height: 330px; background: #0b0c0e; border-radius: 8px; } .coach .ctel { height: 320px; margin-top: 8px; }
.coach .cleg { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 13px; color: var(--dim); margin: 6px 0; } .coach .cleg i { display: inline-block; width: 18px; height: 3px; vertical-align: 4px; margin-right: 5px; } .coach .cread { min-height: 21px; font-size: 14px; font-variant-numeric: tabular-nums; }
.coach .cnote { color: var(--dim); font-size: 13px; line-height: 1.6; margin-top: 10px; } .coach .cbtn { margin-left: auto; }`; document.head.appendChild(st); })();

// 턴 인 (4.38): 그 코너에서 가장 많이 꺾은 자리부터 거꾸로 되짚어, 같은 방향으로 꺾기 시작한 곳(최대 각의 35%)과 꺾는 빠르기(20% → 80% 에 걸린 시간)를 잰다
function turnIn(R, ap, from) {
  if (!R.str) return { pk: 0, turn: null, rate: null };
  const n = R.str.length, lo = Math.max(0, from, ap - 160), hi = Math.min(n - 1, ap + 30); let p = Math.max(lo, ap - 60); for (let i = p; i <= hi; i++) if (Math.abs(R.str[i]) > Math.abs(R.str[p])) p = i;
  const pk = Math.abs(R.str[p]), dir = Math.sign(R.str[p]) || 1; if (pk < 8) return { pk, turn: null, rate: null };
  const back = (f, i) => { while (i > lo && R.str[i] * dir >= pk * f) i--; return i; }, a = back(0.35, p), z = back(0.2, a); let e = z; while (e < p && R.str[e] * dir < pk * 0.8) e++;
  const dt = (R.t[e] - R.t[z]) / 1000; return { pk, turn: a > lo ? a + 1 : null, rate: a > lo && dt > 0.04 ? 0.6 * pk / dt : null, sec: dt };
}
// 두 랩의 턴 인 차이 표시: 「6 m 늦음 · 느리게 꺾음」. q = 꺾는 데 걸린 시간의 비율(B ÷ A)
function turnCell(s) {
  if (s.dTurn == null) return '–'; const d = Math.round(s.dTurn), q = s.qTurn, a = Math.abs(d) < 4 ? say2('같은 곳', 'same point') : d > 0 ? say2(`${d} m 늦음`, `${d} m later`) : say2(`${-d} m 이름`, `${-d} m earlier`);
  return a + (q == null || (q > 0.77 && q < 1.3) ? '' : q >= 1.3 ? say2(' · 천천히 꺾음', ' · slower hands') : say2(' · 빠르게 꺾음', ' · quicker hands'));
}
function turnTitle(s) { const f = m => m.turn == null ? '–' : say2(`정점 ${Math.max(0, m.apex - m.turn)} m 전 · 꺾는 데 ${m.tSec.toFixed(2)}초`, `${Math.max(0, m.apex - m.turn)} m before apex · ${m.tSec.toFixed(2)} s to turn the wheel`); return s.mA && s.mB ? 'A: ' + f(s.mA) + '\nB: ' + f(s.mB) : ''; }
function turnSet(s) { const a = s.mA, b = s.mB; s.dTurn = a.turn != null && b.turn != null ? b.turn - a.turn : null; if (Math.abs(s.dTurn) > 45) { s.dTurn = null; s.qTurn = null; return; }   /* 연속 코너에서 서로 다른 꺾임을 잰 경우 */ s.qTurn = a.tSec > 0.04 && b.tSec > 0.04 && a.turn != null && b.turn != null ? b.tSec / a.tSec : null; }
function turnSay(s, out) { if (s.dTurn == null) return; const d = Math.round(s.dTurn); if (d >= 8) out.push(say2(`턴 인이 ${d}m 늦음 → 더 일찍 꺾기`, `Turn-in ${d} m late → turn earlier`)); else if (d <= -8) out.push(say2(`턴 인이 ${-d}m 빠름 → 조금 더 기다렸다 꺾기`, `Turn-in ${-d} m early → wait a little longer`)); if (s.qTurn >= 1.5) out.push(say2('핸들을 천천히 꺾음', 'Slow hands at turn-in')); else if (s.qTurn != null && s.qTurn <= 0.65) out.push(say2('핸들을 급하게 꺾음', 'Sharp steering at turn-in')); }

// 한 코너의 제안 문장들. a = 제안, b = 내 랩 (cornerMetrics 결과)
const say2 = (ko, en) => window.TR_LANG === 'en' ? en : ko;   // 숫자 뒤 조사가 붙는 문장이라 사전 대신 두 문장을 따로 둔다
function coachTips(r, c, s) {
  const out = [], a = s.mA, b = s.mB, A = c.A, B = c.B, n = c.n, tel = r.telB, R = v => Math.round(Math.abs(v)); if (!a || !b) return out;
  const near = d => { let k = 0, e = 1e9; for (let i = 0; i < r.D.length; i++) { const q = Math.abs(r.D[i] - d); if (q < e) { e = q; k = i; } } return k; };
  if (tel && a.brake != null && b.brake != null) { const d = a.brake - b.brake;
    if (a.lift === b.lift) { if (Math.abs(d) >= 7) out.push(d > 0 ? say2(`브레이크를 <b>${R(d)} m 늦게</b> 밟기 시작`, `Start braking <b>${R(d)} m later</b>`) : say2(`브레이크를 <b>${R(d)} m 먼저</b> 밟기 시작`, `Start braking <b>${R(d)} m earlier</b>`)); }
    const pk = m => Math.max(0, ...(m.zones || []).map(z => z.pk)), pa = pk(a), pb = pk(b); if (Math.abs(pa - pb) >= 15 && Math.max(pa, pb) > 25) out.push(pa > pb ? say2(`브레이크를 더 세게 <b>${R(pb)}% → ${R(pa)}%</b>`, `Brake harder <b>${R(pb)}% → ${R(pa)}%</b>`) : say2(`브레이크를 더 약하게 <b>${R(pb)}% → ${R(pa)}%</b>`, `Brake more gently <b>${R(pb)}% → ${R(pa)}%</b>`)); }
  if (Math.abs(a.vmin - b.vmin) >= 3) out.push(a.vmin > b.vmin ? say2(`최저속도를 더 높게 <b>${R(b.vmin)} → ${R(a.vmin)} km/h</b>`, `Carry more minimum speed <b>${R(b.vmin)} → ${R(a.vmin)} km/h</b>`) : say2(`최저속도를 더 낮추고 탈출에 집중 <b>${R(b.vmin)} → ${R(a.vmin)} km/h</b>`, `Slow down more, focus on the exit <b>${R(b.vmin)} → ${R(a.vmin)} km/h</b>`));
  const line = []; if (tel) { const on = X => { for (let i = Math.max(0, s.apex - 10); i <= Math.min(n - 1, s.end); i++) if (X.thr[i] >= 50 && X.brk[i] < 5) return i; return null; }, ta = on(A), tb = on(B); if (ta != null && tb != null && Math.abs(ta - tb) >= 8) out.push(ta < tb ? say2(`스로틀 절반(50%)까지 <b>${R(ta - tb)} m 일찍</b> 열기`, `Reach half throttle (50%) <b>${R(ta - tb)} m earlier</b>`) : say2(`스로틀을 <b>${R(ta - tb)} m 늦게</b> 열어 한 번에 가속`, `Open the throttle <b>${R(ta - tb)} m later</b>, in one go`));
    const av = X => { let q = 0, m = 0; for (let i = Math.max(0, s.apex - 15); i <= Math.min(n - 1, s.apex + 60); i++) { q += X.thr[i]; m++; } return q / m; }, x = av(A), y = av(B); if (Math.abs(x - y) >= 12) out.push(say2(`정점 앞뒤 평균 스로틀 <b>${R(y)}% → ${R(x)}%</b>`, `Average throttle around the apex <b>${R(y)}% → ${R(x)}%</b>`)); }
  // 풀 스로틀로 갈 수 있는 직선에서 스로틀을 줄인 구간
  if (tel) { let len = 0, q = 0, st = null; for (let i = Math.max(s.apex + 40, a.thrOn || 0); i <= s.end; i++) if (A.thr[i] >= 97 && B.thr[i] < 85 && B.brk[i] < 5 && (b.thrOn != null && i > b.thrOn + 20)) { len++; q += B.thr[i]; if (st == null) st = i; } if (len >= 40) out.push(say2(`직선에서 스로틀을 줄인 곳(${c.at ? c.at(st) : st + ' m'}) <b>${R(q / len)}% → 100%</b> 유지 (배터리를 아끼려던 것이 아니라면)`, `You lifted on the straight (${c.at ? c.at(st) : st + ' m'}): stay flat <b>${R(q / len)}% → 100%</b> (unless saving battery)`)); }
  // 옆 위치: 코너 안쪽을 + 로 (정점의 굽은 방향)
  const kp = near(a.apex), n3 = r.off.length; let ks = 0; for (let q = -6; q <= 6; q++) ks += r.k[(kp + q + n3) % n3]; const ins = Math.sign(ks) || 1, dv = (k) => { let x = 0; for (let q = -2; q <= 2; q++) { const j = (k + q + n3) % n3; x += (r.off[j] - r.offB[j]) * ins / 5; } return x; };
  const f1 = v => Math.abs(v).toFixed(1); { const e = dv((kp - 22 + n3) % n3), p = dv(kp), x = dv((kp + 22) % n3);
    if (Math.abs(e) >= 0.8) line.push(e < 0 ? say2(`진입 때 <b>${f1(e)} m 더 바깥쪽</b>에서 시작`, `Enter <b>${f1(e)} m further out</b>`) : say2(`진입 때 <b>${f1(e)} m 더 안쪽</b>에서 시작`, `Enter <b>${f1(e)} m further in</b>`));
    if (Math.abs(p) >= 0.6) line.push(p > 0 ? say2(`정점에서 <b>${f1(p)} m 더 안쪽</b>으로`, `At the apex, <b>${f1(p)} m closer to the inside</b>`) : say2(`정점에서 <b>${f1(p)} m 더 바깥쪽</b>으로`, `At the apex, <b>${f1(p)} m further out</b>`));
    if (Math.abs(x) >= 0.8) line.push(x < 0 ? say2(`탈출 때 트랙을 <b>${f1(x)} m 더 넓게</b> 쓰기`, `Use <b>${f1(x)} m more track</b> on the exit`) : say2(`탈출 때 <b>${f1(x)} m 덜 벌어지게</b>`, `Run <b>${f1(x)} m less wide</b> on the exit`)); }
  return line.concat(out);
}
// el = 카드 속 빈 칸, c0 = compare() 결과 (lapA 기준 · lapB 분석할 랩). o = { col: 내 랩 색, track, flip(), use(제안 랩) }
function coachMount(el, c0, o) {
  if (!el || !c0) return; o = o || {}; const my = el.__job = {}, gone = () => el.__job !== my || !el.isConnected; el.className = 'coach'; el.__r = el.__r3 = el.__go = null; el.__bad = false; const fail = t => { el.__bad = true; say(t); if (o.done) o.done(null); };
  const say = t => { el.innerHTML = `<div class="cnote" style="margin:0">${t}</div>`; }, tr = c0.lapB.meta.track || o.track;
  say('카드가 화면에 보이면 계산을 시작합니다.');
  let begun = false; const go = async () => { if (gone() || begun) return; begun = true; el.__go = null; say('최적 주행을 계산하는 중… (2초쯤 걸립니다)');
    try { const sc = await sceneFetch(tr); if (gone()) return; if (!sc) return fail('이 트랙은 실제 트랙 폭 자료가 없어 제안을 계산할 수 없습니다.');
      const r = await COACH.solve(sc, c0.A, c0.B, Object.assign({ track: tr }, c0.lapA.meta), Object.assign({}, c0.lapB.meta, { track: tr }), { stop: gone }); if (!r || gone()) return;
      if (r.err) return fail(r.err === 'cut' ? '코너를 가로질러 달린 랩이라 제안을 계산할 수 없습니다. 정상으로 달린 랩을 골라 주세요.' : '트랙을 크게 벗어났거나 피트로 들어간 랩(또는 데모 랩)이라 제안을 계산할 수 없습니다. 정상으로 달린 랩을 골라 주세요.');
      const c = compare(r.lap, c0.lapB); show(r, c); } catch (e) { console.error(e); if (!gone()) fail('제안을 계산하지 못했습니다.'); } };
  el.__go = go;
  if (window.IntersectionObserver) { const io = new IntersectionObserver(es => { if (gone()) return io.disconnect(); if (es.some(x => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '200px' }); io.observe(el); } else go();

  function show(r, c) {
    // 자리를 거리(m)가 아니라 코너로 말한다 (4.85)
    const TK = c.lapB.meta.track || o.track, EN = window.TR_LANG === 'en', CM = window.cornerMarks ? cornerMarks(TK, c.n - 1, c.segs.filter(s => s.apex != null).map(s => ({ x: s.apex, t: s.short || s.name }))) : [], bds = (window.trackBoards && trackBoards(TK, c.B.x, c.B.z, c.n)) || [], sNm = s => window.turnName ? turnName(TK, s.turns && s.turns.length ? s.turns : s.short || s.name) : '';
    c.at = i => CM.length ? cornerSay(CM, c.n - 1, i, EN) : i + ' m';
    const col = o.col || '#fb923c', total = r.tB - r.T, L = c.segs.map((s, k) => ({ s, k, tips: s.apex == null ? [] : coachTips(r, c, s) })).filter(x => x.s.apex != null && x.s.loss >= 0.03 && x.tips.length).sort((a, b) => b.s.loss - a.s.loss);
    el.__r = { r, c, L }; let sel = L.length ? 0 : -1, cur = null;
    el.innerHTML = `<div class="ctop"><div><small>${say2('B 랩', 'Lap B')}</small><b>${fmtT(r.tB * 1000)}</b></div><div><small>제안대로 달렸을 때 예상</small><b style="color:${COACH_COL}">${fmtT(r.T * 1000)}</b></div><div><small>줄일 수 있는 시간</small><b>${Math.max(0, total).toFixed(2)}초</b></div>${o.use ? '<button class="cbtn">제안 랩을 기준(A)으로 놓고 그래프 · 재생으로 보기</button>' : ''}</div>
    <div class="cgrid"><div class="clist">${L.map((x, k) => `<div class="citem" data-c="${k}"><div class="h"><b>${x.s.name}${sNm(x.s) ? ` <small>${sNm(x.s)}</small>` : ''}</b><span>−${x.s.loss.toFixed(2)}초</span></div><ul>${x.tips.map(t => `<li>${t}</li>`).join('')}</ul></div>`).join('') || '<div class="cnote" style="margin:0">0.03초 넘게 줄일 수 있는 코너가 없습니다. 이미 이 차의 한계에 가깝습니다.</div>'}</div>
    <div><div class="row" style="display:flex;gap:6px;flex-wrap:wrap"><button data-go="-1">◀ 이전</button><button data-go="1">다음 ▶</button><button data-go="0">트랙 전체</button></div>
    <div class="cleg"><span><i style="background:${col}"></i>${say2('B 주행선', 'Line of B')}</span><span><i style="background:${COACH_COL}"></i>제안 주행선</span><span><i style="background:#ff4d4d;height:7px;vertical-align:2px"></i>브레이크를 밟는 구간</span><span class="cbd" style="display:none"><i style="background:#5aa9ff;width:3px;height:13px;vertical-align:-2px"></i>${say2('브레이킹 보드 (아래 그래프의 파란 숫자 = 코너까지 남은 m)', 'Braking boards (blue numbers in the chart below = metres to the corner)')}</span></div>
    <canvas class="cmap"></canvas><canvas class="ctel"></canvas><div class="cread"></div></div></div>
    <div class="cnote">${r.telB ? '' : '이 랩은 페달 기록이 비공개라 속도와 주행선만 제안합니다. '}이 차가 실제 랩에서 낸 코너링 · 제동 · 가속 한계와 실제 트랙 폭으로 이 PC 에서 계산한 참고값입니다. 연료 · 타이어 마모 · 젖은 노면 · 다른 차는 따로 반영하지 않습니다. 한 번에 다 바꾸지 말고 위에서부터 한 코너씩 시도하세요.</div>`;
    const map = el.querySelector('.cmap'), tel = el.querySelector('.ctel'), rd = el.querySelector('.cread');
    const range = () => { if (sel < 0) return [0, c.n - 1]; const s = L[sel].s, a = s.apex; return [Math.max(0, s.start, Math.min(s.mA.brake != null ? s.mA.brake : a - 90, s.mB.brake != null ? s.mB.brake : a - 90) - 50), Math.min(c.n - 1, s.end, a + 190)]; };
    const cv2 = cv => { const d = window.devicePixelRatio || 1, b = cv.getBoundingClientRect(); if (b.width < 10) return null; cv.width = Math.round(b.width * d); cv.height = Math.round(b.height * d); const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, b.width, b.height); return [g, b.width, b.height]; };
    const FT = '"Segoe UI","Malgun Gothic",sans-serif', X0 = 46, X1 = 10;
    const draw = () => { if (!el.isConnected) return; const [a, b] = range(), A = c.A, B = c.B;
      { const v = cv2(map); if (v) { const [g, W, H] = v, fx = o.flip && o.flip() ? -1 : 1; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = a; i <= b; i += 2) for (const Q of [A, B]) { x0 = Math.min(x0, fx * Q.x[i]); x1 = Math.max(x1, fx * Q.x[i]); z0 = Math.min(z0, Q.z[i]); z1 = Math.max(z1, Q.z[i]); }
        const pad = sel < 0 ? 14 : 34, sc = Math.min((W - 2 * pad) / Math.max(20, x1 - x0), (H - 2 * pad) / Math.max(20, z1 - z0)), P = (x, z) => [W / 2 + (fx * x - (x0 + x1) / 2) * sc, H / 2 + (z - (z0 + z1) / 2) * sc], sd = r.sd, n = sd.n;
        g.lineJoin = g.lineCap = 'round'; const near = k => { const p = P(sd.cl[k][0], sd.cl[k][1]); return p[0] > -80 && p[0] < W + 80 && p[1] > -80 && p[1] < H + 80; };
        g.fillStyle = '#2b2f37'; g.strokeStyle = '#2b2f37'; g.lineWidth = 1; for (let k = 0; k < n; k++) { if (!near(k)) continue; const j = (k + 1) % n, q = [P(sd.L[k][0], sd.L[k][2]), P(sd.L[j][0], sd.L[j][2]), P(sd.R[j][0], sd.R[j][2]), P(sd.R[k][0], sd.R[k][2])]; g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke(); }
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; for (const E of [sd.L, sd.R]) for (let k = 0; k < n; k++) { if (!near(k)) continue; const p = P(E[k][0], E[k][2]), q = P(E[(k + 1) % n][0], E[(k + 1) % n][2]); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
        const path = (Q, s, e, w, cl) => { g.strokeStyle = cl; g.lineWidth = w; g.beginPath(); for (let i = s; i <= e; i++) { const p = P(Q.x[i], Q.z[i]); i === s ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); } g.stroke(); };
        const lo = Math.max(0, a - 60), hi = Math.min(c.n - 1, b + 60); for (const [Q, cl, ok] of [[B, col, r.telB], [A, COACH_COL, true]]) { if (ok) { let s0 = -1; for (let i = lo; i <= hi + 1; i++) { const on = i <= hi && Q.brk[i] > 5; if (on && s0 < 0) s0 = i; if (!on && s0 >= 0) { path(Q, s0, i - 1, sel < 0 ? 5 : 7, 'rgba(255,77,77,.6)'); s0 = -1; } } } path(Q, lo, hi, sel < 0 ? 1.6 : 2.4, cl); }
        const mput = []; g.font = 'bold 13px ' + FT; g.textAlign = 'center'; g.textBaseline = 'middle'; const lab = (s, big) => { const i = s.apex, p = P(A.x[i], A.z[i]), kq = r.k; let k = 0, e = 1e9; for (let q = 0; q < n; q++) { const w = Math.abs(r.D[q] - i); if (w < e) { e = w; k = q; } } const sg = Math.sign(kq[k]) || 1, t = P(sd.cl[k][0] + sd.nx[k] * sg * (sd.wd[k] / 2), sd.cl[k][1] + sd.nz[k] * sg * (sd.wd[k] / 2)), dx = t[0] - p[0] || 0.01, dz = t[1] - p[1], l = Math.hypot(dx, dz) || 1, y = P(sd.cl[k][0], sd.cl[k][1]), ux = (t[0] - y[0]), uz = (t[1] - y[1]), ul = Math.hypot(ux, uz) || 1, tx = (s.short || s.name) + (big && sNm(s) ? ' ' + sNm(s) : ''), w = g.measureText(tx).width + 12; let cx, cz; for (const m of [1, -1, 1.9, -1.9, 2.8]) { const b0 = m > 0 ? t : y, sg2 = Math.sign(m), q = Math.abs(m) > 1 ? (Math.abs(m) - 1) * 26 : 0; cx = b0[0] + ux / ul * sg2 * (w / 2 + 6 + q); cz = b0[1] + uz / ul * sg2 * (16 + q); if (!mput.some(o => Math.abs(o[0] - cx) < (o[2] + w) / 2 + 2 && Math.abs(o[1] - cz) < 22)) break; } mput.push([cx, cz, w]); g.fillStyle = '#d8b46a'; g.fillRect(cx - w / 2, cz - 10, w, 20); g.fillStyle = '#111'; g.fillText(tx, cx, cz + 0.5); };
        if (sel < 0) L.slice(0, 8).forEach(x => lab(x.s)); else lab(L[sel].s, true);
        if (cur != null) for (const [Q, cl] of [[B, col], [A, COACH_COL]]) { const p = P(Q.x[cur], Q.z[cur]); g.fillStyle = cl; g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); } } }
      { const v = cv2(tel); if (v) { const [g, W, H] = v, X = i => X0 + (i - a) / Math.max(1, b - a) * (W - X0 - X1), hs = [0.46, 0.27, 0.27], rows = [['속도', 'spd'], ['스로틀', 'thr'], ['브레이크', 'brk']]; let y = 4; const TH = H - 26; g.font = '12px ' + FT; g.textBaseline = 'middle';
        let mx = 0, mn = 999; for (let i = a; i <= b; i += 2) { mx = Math.max(mx, A.spd[i], B.spd[i]); mn = Math.min(mn, A.spd[i], B.spd[i]); } mn = Math.floor(mn / 50) * 50; mx = Math.ceil(mx / 50) * 50;
        rows.forEach(([nm, key], q) => { const h = TH * hs[q] - 12, lo = q ? 0 : mn, hi = q ? 100 : mx, Y = u => y + h - (u - lo) / (hi - lo || 1) * h; g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(X0, y, W - X0 - X1, h); g.textAlign = 'right'; g.fillStyle = '#8f8a80'; for (const u of q ? [0, 50, 100] : [lo, (lo + hi) / 2, hi]) { g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X0, Y(u)); g.lineTo(W - X1, Y(u)); g.stroke(); g.fillText(String(Math.round(u)), X0 - 6, Math.max(8, Y(u))); }
          const st = Math.max(1, Math.floor((b - a) / W / 1.5)); for (const [Q, cl, ok] of [[B, col, !q || r.telB], [A, COACH_COL, true]]) { if (!ok) continue; g.strokeStyle = cl; g.lineWidth = 2; g.beginPath(); for (let i = a; i <= b; i += st) i === a ? g.moveTo(X(i), Y(Q[key][i])) : g.lineTo(X(i), Y(Q[key][i])); g.stroke(); }
          g.textAlign = 'left'; g.fillStyle = '#c9c4b8'; g.fillText(nm, X0 + 6, y + 9); y += h + 12; });
        // 가로축 (4.85): 거리 대신 코너. 세로 점선 = 코너, 파란 숫자 = 게임 속 브레이킹 보드
        const main = sel < 0 ? L.map(x => x.s) : [L[sel].s], isM = t => main.some(s => s.turns && s.turns.length ? s.turns.includes(+t.t.slice(1)) : s.apex === t.x), used = [], room = (x, w) => !used.some(u => Math.abs(u[0] - x) < (u[1] + w) / 2 + 3), vl = (x, cl, da) => { g.strokeStyle = cl; g.lineWidth = 1; g.setLineDash(da); g.beginPath(); g.moveTo(x, 4); g.lineTo(x, TH); g.stroke(); g.setLineDash([]); };
        g.textAlign = 'center'; for (const t of CM.filter(t => t.x >= a && t.x <= b).sort((p, q) => isM(q) - isM(p))) { const on = isM(t), x = X(t.x); g.font = 'bold 12px ' + FT; let tx = t.t + (sel >= 0 && t.nm ? ' ' + t.nm : ''), w = g.measureText(tx).width + 10, lx = Math.max(X0 + w / 2, Math.min(W - w / 2 - 1, x)); if (!room(lx, w)) { tx = t.t; w = g.measureText(tx).width + 8; lx = Math.max(X0 + w / 2, Math.min(W - w / 2 - 1, x)); }
          vl(x, on ? 'rgba(216,180,106,.75)' : 'rgba(255,255,255,.28)', [4, 4]); if (!room(lx, w)) continue; used.push([lx, w]); g.fillStyle = on ? '#d8b46a' : '#3a4049'; g.beginPath(); g.roundRect(lx - w / 2, H - 21, w, 18, 4); g.fill(); g.fillStyle = on ? '#111' : '#fff'; g.fillText(tx, lx, H - 11.5); }
        let nb = 0; if (sel >= 0) for (const q of bds) { if (q.i < a || q.i > b) continue; const x = X(q.i), t = String(q.m); g.font = 'bold 11px ' + FT; const w = g.measureText(t).width + 6; vl(x, 'rgba(90,169,255,.55)', []); if (!room(x, w) || x - w / 2 < X0 - 6) continue; used.push([x, w]); nb++; g.fillStyle = '#8cc4ff'; g.fillText(t, x, H - 11.5); } el.querySelector('.cbd').style.display = nb ? '' : 'none';
        if (cur != null) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(cur), 0); g.lineTo(X(cur), TH); g.stroke(); } } }
      const f = v => Math.round(v); rd.innerHTML = cur == null ? '<span style="color:var(--dim)">그래프에 마우스를 올리면 그 지점의 값을 보여 줍니다.</span>' : `<b>${c.at(cur)}</b> · <b style="color:${col}">${say2('B 랩', 'Lap B')}</b> <span>${f(B.spd[cur])} km/h${r.telB ? ` · 스로틀 ${f(B.thr[cur])}% · 브레이크 ${f(B.brk[cur])}%` : ''}</span> · <b style="color:${COACH_COL}">${say2('제안', 'Suggested')}</b> <span>${f(A.spd[cur])} km/h · 스로틀 ${f(A.thr[cur])}% · 브레이크 ${f(A.brk[cur])}%</span>`; };
    const pick = k => { sel = L.length ? Math.max(-1, Math.min(L.length - 1, k)) : -1; cur = null; el.querySelectorAll('.citem').forEach((x, i) => x.classList.toggle('on', i === sel)); draw(); };
    el.onclick = e => { const it = e.target.closest('[data-c]'), b = e.target.closest('[data-go]'); if (it) pick(+it.dataset.c); else if (b) { const d = +b.dataset.go; if (!d) pick(-1); else if (L.length) { pick(sel < 0 ? (d > 0 ? 0 : L.length - 1) : (sel + d + L.length) % L.length); const q = el.querySelector('.citem.on'), bx = q && q.parentElement; if (q) bx.scrollTop = q.offsetTop - bx.offsetTop - 40; } } else if (e.target.closest('.cbtn')) o.use(r.lap, el.__r); };
    tel.onmousemove = e => { const b0 = tel.getBoundingClientRect(), [a, b] = range(), f = (e.clientX - b0.left - X0) / (b0.width - X0 - X1); cur = f < 0 || f > 1 ? null : Math.round(a + f * (b - a)); draw(); }; tel.onmouseleave = () => { cur = null; draw(); };
    if (window.ResizeObserver) { let w = 0; const ro = new ResizeObserver(() => { if (gone()) return ro.disconnect(); const q = Math.round(map.getBoundingClientRect().width); if (q !== w) { w = q; draw(); } }); ro.observe(map); }
    el.__draw = draw; pick(sel); if (o.done) o.done(r, c, L);
  }
}
