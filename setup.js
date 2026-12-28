// 셋업 분석 (4.38): 내 랩 여러 개의 평균을 빠른 랩들의 평균과 견주어, 잃는 구간이 셋업 탓인지 운전 탓인지 가리고 셋업을 무엇을 얼마나 바꿔 볼지 제안한다.
// 인터넷이나 외부 AI 서비스는 쓰지 않는다. 문장은 say2(한국어, 영어) 두 벌로 둔다.
const SETUP = (() => {
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, sd = a => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / (a.length - 1)) : 0; };
  const med = a => { const s = a.filter(x => x === x && x != null).sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const KEYS = ['fw', 'rw', 'on', 'off', 'fc', 'rc', 'ft', 'rt', 'fs', 'rs', 'fa', 'ra', 'fh', 'rh', 'bp', 'bb', 'eb', 'trl', 'trr', 'tfl', 'tfr', 'fuel'];
  // [이름, 영어, 최소, 최대, 단위] — 추천하는 항목만. 최소 · 최대를 넘는 추천은 하지 않는다
  const P = { fw: ['프런트 윙', 'Front wing', 0, 50, ''], rw: ['리어 윙', 'Rear wing', 0, 50, ''], on: ['디퍼런셜 온 스로틀', 'Differential on throttle', 10, 100, '%'], off: ['디퍼런셜 오프 스로틀', 'Differential off throttle', 10, 100, '%'],
    fs: ['프런트 서스펜션', 'Front suspension', 1, 41, ''], rs: ['리어 서스펜션', 'Rear suspension', 1, 41, ''], fa: ['프런트 안티롤 바', 'Front anti-roll bar', 1, 21, ''], ra: ['리어 안티롤 바', 'Rear anti-roll bar', 1, 21, ''], bp: ['브레이크 압력', 'Brake pressure', 80, 100, '%'], bb: ['브레이크 바이어스', 'Brake bias', 50, 70, '%'] };
  // ---- 증상 → 바꿔 볼 항목 [항목, 칸 수, 무게]. 셋업 분석 · 셋업 만들기 · 퀄리파잉 분석 · 레이스 분석이 모두 이 표와 plan 의 규칙을 쓴다 (4.72)
  // 뒤 안티롤 바와 날개를 먼저 쓴다. 근거가 약한 오프 스로틀 디퍼렌셜은 자동으로 바꾸지 않는다
  const LV = { us: [['ra', 2, 1], ['bb', -1, .7], ['fa', -2, .5]], um: [['ra', 2, 1], ['fw', 2, .8]], uf: [['fw', 3, 1], ['ra', 2, .6]], gr: [['fw', 3, 1], ['rw', 3, .9]], xs: [['ra', -3, 1], ['rw', 2, .6]], xf: [['rw', 4, 1], ['ra', -2, .7]], en: [['bb', 1, 1], ['rw', 3, .7]], os: [['ra', -2, 1], ['rw', 3, .8]], br: [['bp', 5, 1]], drag: [['rw', -3, 1], ['fw', -2, .6]], rwear: [['ra', -3, 1], ['rw', 2, .6]], fwear: [['fw', 2, 1], ['fa', -2, .6]] };
  // S = [{ id, k: 증상이 보인 곳들, w: 손실(초), wide: 코너 수와 상관없이 인정 }]. 같은 항목을 당기는 증상을 모으고, 반대로 당기는 증상보다 1.6배 넘게 무거울 때만 바꾼다
  // o = { cur: 지금 셋업, bs: 지금 셋업을 모를 때 한계를 볼 기준, n: 랩 수 }. 두 곳 이상에서 보이고 랩이 3개 이상이면 rec, 아니면 weak(절반)
  function plan(S, o) {
    const V = {}, cur = o.cur, okv = v => v != null && v === v;
    for (const s of S) for (const [k, d, w] of LV[s.id] || []) { const v = V[k] = V[k] || { k, up: [], dn: [], wu: 0, wd: 0 }; (d > 0 ? v.up : v.dn).push({ s, d }); v[d > 0 ? 'wu' : 'wd'] += s.w * w; }
    const rec = [], clash = [], weak = [], cnt = a => new Set(a.flatMap(x => x.s.k)).size;
    for (const v of Object.values(V)) { const up = v.wu >= v.wd, A = up ? v.up : v.dn, B = up ? v.dn : v.up, w = up ? v.wu : v.wd, x = up ? v.wd : v.wu; if (B.length && w < x * 1.6) { clash.push({ k: v.k, a: v.up, b: v.dn }); continue; }
      const nc = cnt(A), wide = A.some(q => q.s.wide), mag = Math.max(...A.map(q => Math.abs(q.d))), sure = o.n >= 3 && (nc >= 2 || wide); let d = Math.max(1, Math.round(mag * (sure ? clamp(0.6 + w / 0.4, 0.7, 1.3) : 0.5))) * (up ? 1 : -1), L = lim(v.k), c = cur && okv(cur[v.k]) ? cur[v.k] : null; if (v.k === 'bp') d = 5; if (!o.raw) { if (c == null && o.bs && okv(o.bs[v.k])) { d = clamp(o.bs[v.k] + d, L[0], L[1]) - o.bs[v.k]; if (!d) continue; } if (c != null) { d = clamp(c + d, L[0], L[1]) - c; if (!d) continue; } }
      (sure ? rec : weak).push({ k: v.k, d, cur: c, for: A.map(q => q.s), against: B.map(q => q.s), w, nc }); }
    // 같은 증상에 값을 셋씩 바꾸면 무엇이 들었는지 알 수 없다: 증상마다 둘까지, 모두 넷까지
    const use = new Map(), top = rec.sort((a, b) => b.w - a.w).filter(r => { const f = r.for.filter(s => (use.get(s) || 0) < 2); if (!f.length) return false; for (const s of r.for) use.set(s, (use.get(s) || 0) + 1); return true; }).slice(0, 4);
    return { rec: top, weak: weak.sort((a, b) => b.w - a.w).filter(r => !top.some(t => t.k === r.k)).slice(0, 3), clash };
  }
  const obj = a => { if (!a) return null; if (!Array.isArray(a)) return a; const o = {}; KEYS.forEach((k, i) => { o[k] = a[i]; }); return o; };
  const sig = a => a ? KEYS.slice(0, 21).map((k, i) => a[i]).join(',') : '';   // 연료는 셋업이 같은지 볼 때 뺀다

  // 1 m 격자 랩에 굽은 정도(핸들과 같은 부호)를 붙인다
  function prep(lap, n) {
    const R = resample(lap, n), W = 12, k = new Float32Array(n); let s = 0; R.tel = !!lap.meta.hasTel; R.lap = lap;
    for (let i = W; i < n - W; i++) { const a = i - W, b = i + W, ax = R.x[i] - R.x[a], az = R.z[i] - R.z[a], bx = R.x[b] - R.x[i], bz = R.z[b] - R.z[i], cx = R.x[b] - R.x[a], cz = R.z[b] - R.z[a], q = Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz); k[i] = q > 1 ? 2 * (ax * bz - az * bx) / q : 0; s += k[i] * R.str[i]; }
    if (s < 0) for (let i = 0; i < n; i++) k[i] = -k[i]; R.k = k; return R;
  }
  // 한 코너에서 이 랩이 보인 것
  function look(R, g) {
    const n = R.spd.length, m = cornerMetrics(R, g, R.tel), ap = m.apex, a = Math.max(0, ap - 15), b = Math.min(n - 1, ap + 15); let kk = 0, st = 0, sl = 0; for (let i = a; i <= b; i++) { kk += Math.abs(R.k[i]); st += Math.abs(R.str[i]); if (R.af) sl += (R.af[i] - R.ar[i]) / 10; } const c = b - a + 1; kk /= c; st /= c;
    const o = { v: m.vmin, ve: m.vend, brk: m.brake, lift: m.lift, thr: m.thrOn, turn: m.turn, ts: m.tSec, ap, u: kk > 1 / 500 && R.tel ? st / kk : NaN, bal: R.af ? sl / c : NaN, co: 0, ci: 0, lf: 0, dec: NaN };
    if (!R.tel) return o; let ks = 0; for (let i = a; i <= b; i++) ks += R.k[i]; const dir = Math.sign(ks) || 1;
    // 카운터 스티어: 도로는 아직 이 코너 쪽으로 굽어 있는데 핸들이 반대로 간 곳 (탈출 = 스로틀을 밟은 채, 진입 = 턴 인 뒤 정점 전)
    const end = Math.min(n - 1, g.end, ap + 180); let q = 0; for (let i = ap; i <= end && R.k[i] * dir > 1 / 700; i++) if (R.str[i] * dir < -3 && R.thr[i] > 15) q++; o.co = q >= 4 ? 1 : 0;
    q = 0; if (m.turn != null) for (let i = m.turn + 5; i < ap; i++) if (R.k[i] * dir > 1 / 700 && R.str[i] * dir < -3) q++; o.ci = q >= 4 ? 1 : 0;
    // 탈출에서 스로틀을 열었다가 다시 줄임 (뒤가 미끄러져 참는 모습). 다음 코너 때문에 떼는 것은 세지 않는다
    let mx = 0; for (let i = ap; i <= Math.min(end, ap + 130); i++) { if (R.brk[i] > 5) break; mx = Math.max(mx, R.thr[i]); if (mx >= 35 && R.thr[i] < mx - 22) { let up = false; for (let j = i; j < Math.min(end, i + 60); j++) { if (R.brk[j] > 5) break; if (R.thr[j] >= mx - 5) { up = true; break; } } if (up) o.lf = 1; break; } }
    // 세게 밟은 동안의 감속도 (m/s²)
    let d0 = null, d1 = null; for (let i = Math.max(0, g.start - 80); i < ap; i++) if (R.brk[i] >= 85) { if (d0 == null) d0 = i; d1 = i; } else if (d0 != null) break;
    if (d0 != null && d1 - d0 >= 18) { const v0 = R.spd[d0 + 5] / 3.6, v1 = R.spd[d1] / 3.6; o.dec = (v0 * v0 - v1 * v1) / 2 / (d1 - d0 - 5); o.dv = v0; }
    return o;
  }
  // 시간 기록이 깨진 랩 거르기: 속도로 달린 거리를 적분한 시간과 기록된 시간이 어느 200 m 에서든 크게 다르면 쓰지 않는다
  function sane(lap) {
    const d = lap.d, t = lap.t, v = lap.spd; if (!d || d.length < 100 || !v) return false; let q = 0, a = 0, b = 0, s = d[0], tot = 0, tt = 0;
    for (let i = 1; i < d.length; i++) { const ds = d[i] - d[i - 1], dt = (t[i] - t[i - 1]) / 1000, w = (v[i] + v[i - 1]) / 7.2; if (dt < 0 || ds > 150) return false; a += dt; b += w > 3 ? ds / w : dt; if (d[i] - s >= 200) { if (Math.abs(a - b) > Math.max(0.35, b * 0.2)) q++; tot += a; tt += b; a = b = 0; s = d[i]; } }
    return q === 0 && Math.abs(tot - tt) < tt * 0.05;   // 트랙에 따라 거리 기준이 모든 랩에서 똑같이 2% 남짓 다르다 (라스베이거스)
  }
  const cls = v => v < 130 ? 0 : v < 200 ? 1 : 2, CN = [['저속', 'slow'], ['중속', 'medium'], ['고속', 'fast']];

  // my, ref = 랩 파일 배열. 결과 = { rows, sym, recs, … }
  function analyze(my, ref, cur) {
    const L = Math.round(ref[0].meta.trackLength), n = L + 1, C0 = compare(ref[0], my[0]), segs = C0.segs, M = my.map(l => prep(l, n)), F = ref.map(l => prep(l, n));
    const tr = i => mean(F.map(R => R.t[i])) / 1000, tm = (R, i) => R.t[i] / 1000, part = (a, b) => { const r = tr(b) - tr(a), x = M.map(R => tm(R, b) - tm(R, a) - r); return { m: mean(x), sd: sd(x), se: sd(x) / Math.sqrt(x.length) }; };
    const rows = segs.map((g, idx) => { const w = part(g.start, g.end), o = { g, idx, name: g.name, loss: w.m, sd: w.sd, sure: Math.abs(w.m) > Math.max(0.03, 2 * w.se), flags: [] };
      if (g.apex == null) { o.ve = mean(M.map(R => R.spd[g.end])) - mean(F.map(R => R.spd[g.end])); return o; }
      const a = Math.max(g.start, g.apex - 30), b = Math.min(g.end, g.apex + 30); o.in = part(g.start, a).m; o.mid = part(a, b).m; o.out = part(b, g.end).m;
      const X = M.map(R => look(R, g)), Y = F.map(R => look(R, g)), d = k => med(X.map(x => x[k])) - med(Y.map(x => x[k])), rate = (Z, k) => mean(Z.map(z => z[k]));
      Object.assign(o, { v: med(Y.map(y => y.v)), dv: mean(X.map(x => x.v)) - mean(Y.map(y => y.v)), dvse: Math.hypot(sd(X.map(x => x.v)) / Math.sqrt(X.length), sd(Y.map(y => y.v)) / Math.sqrt(Y.length)), dBrake: d('brk'), dThr: d('thr'), dTurn: d('turn'), qTurn: med(X.map(x => x.ts)) / med(Y.map(y => y.ts)), dve: d('ve'), u: med(X.map(x => x.u)) / med(Y.map(y => y.u)), bal: med(X.map(x => x.bal)), co: rate(X, 'co') - rate(Y, 'co'), ci: rate(X, 'ci') - rate(Y, 'ci'), lf: rate(X, 'lf') - rate(Y, 'lf'), dec: med(X.map(x => x.dec)) / med(Y.map(y => y.dec)) });
      if (Math.abs(o.dTurn) > 45) o.dTurn = o.qTurn = NaN; o.c = cls(o.v); return o; });
    const cor = rows.filter(o => o.g.apex != null), u0 = med(cor.map(o => o.u)); for (const o of cor) o.ur = o.u / u0;   // 사람마다 다른 핸들 감도를 없앤다: 코너끼리의 상대값만 본다
    // 직선: 모두 풀 스로틀인 250 m 넘는 곳의 끝 속도 차이에서, 들어올 때 이미 있던 속도 차이의 영향(거리에 따라 줄어듦)을 뺀다
    const str = []; { const tel = [...M, ...F].filter(R => R.tel), ok = i => tel.length && tel.every(R => R.thr[i] > 90 && R.brk[i] < 5); let s = null; for (let i = 0; i <= n; i++) { const on = i < n && ok(i); if (on && s == null) s = i; if (!on && s != null) { if (i - s >= 250) { const e = i - 1, d0 = mean(M.map(R => R.spd[s])) - mean(F.map(R => R.spd[s])), x = M.map(R => R.spd[e] - mean(F.map(q => q.spd[e])) - d0 * Math.exp(-(e - s) / 450)), dep = Z => mean(Z.filter(R => R.dep).map(R => R.dep[e] - R.dep[s])); str.push({ s, e, len: e - s, dv: mean(x), my: x, rf: F.map(q => q.spd[e] - mean(F.map(z => z.spd[e])) - (q.spd[s] - mean(F.map(z => z.spd[s]))) * Math.exp(-(e - s) / 450)), se: Math.hypot(sd(x) / Math.sqrt(x.length), sd(F.map(q => q.spd[e])) / Math.sqrt(F.length)), dep: dep(M) - dep(F), loss: part(s, e).m }); } s = null; } } }
    const total = mean(M.map(R => R.lap.meta.lapTimeMs)) / 1000 - mean(F.map(R => R.lap.meta.lapTimeMs)) / 1000;
    return Object.assign({ rows, cor, str, total, n: M.length, nr: new Set(ref.map(l => l.meta.driver)).size, L, cur, slip: M.filter(R => R.af).length }, judge(rows, cor, str, total, cur, M, F));
  }

  // judge · balance 가 찾은 증상을 plan 이 읽는 꼴로. 균형으로 잰 증상(초가 아님)은 세기를 무게로 바꾼다
  const asPlan = S => S.map(s => ({ id: s.lv || s.id, s, k: s.hit || [], w: s.w != null ? s.w : s.loss, wide: s.wide || s.id === 'drag' ? 1 : 0 }));
  // ---- 증상 → 셋업. 증상은 같은 종류의 코너에서 되풀이될 때만 인정한다 (한 코너만이면 운전 쪽으로 본다)
  function judge(rows, cor, str, total, cur, M, F) {
    const S = [], nm = a => a.slice().sort((x, y) => y.loss - x.loss).slice(0, 4).map(o => o.name).join(' · '), sum = a => a.reduce((x, o) => x + Math.max(0, o.loss), 0), rep = (hit, all) => hit.length >= 2 && hit.length >= all.length * 0.5 || (all.length === 1 && hit.length === 1 && hit[0].loss > 0.08);
    const add = (id, hit, sev, why, lv) => { S.push({ id, lv, hit, sev: clamp(sev, 0.5, 1.5), loss: sum(hit), why }); for (const o of hit) o.flags.push(id); };
    const real = o => o.loss > 0.02 && o.sure, slow = cor.filter(o => o.c === 0), quick = cor.filter(o => o.v >= 165), balOk = cor.some(o => o.bal === o.bal);
    const lowV = o => o.dv < -Math.max(2.5, o.v * 0.015) && -o.dv > 2 * o.dvse;
    // 앞뒤 균형은 코너 하나씩이 아니라 묶음 평균으로 본다 (드라이버마다 핸들 쓰는 법이 달라 코너 하나로는 흔들린다)
    const under1 = o => o.bal === o.bal ? o.bal > 1.5 : o.ur > 1.07, under = a => a.length && (a.every(o => o.bal === o.bal) ? mean(a.map(o => o.bal)) > 1.5 : mean(a.map(o => o.ur)) > 1.06 || a.filter(under1).length > a.length * 0.6), low = a => a.filter(o => o.loss > 0.02 && lowV(o));   // 미끄럼 각 기록이 있으면 그 값(앞이 뒤보다 1.5° 넘게 더 미끄러짐), 없으면 같은 굽이에 핸들을 더 꺾은 비율
    const pc = v => Math.round(Math.abs(v)), avg = (a, k) => mean(a.map(o => o[k])), slipTxt = a => a.every(o => o.bal === o.bal) ? [`앞바퀴가 뒷바퀴보다 ${avg(a, 'bal').toFixed(1)}° 더 미끄러지고`, `the front slides ${avg(a, 'bal').toFixed(1)}° more than the rear`] : [`같은 굽이에 핸들을 ${pc((avg(a, 'ur') - 1) * 100)}% 더 꺾고`, `you need ${pc((avg(a, 'ur') - 1) * 100)}% more steering for the same bend`];
    { const h = low(quick); if (rep(h, quick) && under(h)) { const t = slipTxt(h); add('ufast', h, -avg(h, 'dv') / 5, [`빠른 코너에서 언더스티어: ${t[0]} 최저속도가 ${pc(avg(h, 'dv'))} km/h 낮습니다 (${nm(h)})`, `Understeer in fast corners: ${t[1]}, minimum speed is ${pc(avg(h, 'dv'))} km/h lower (${nm(h)})`], 'uf'); } }
    { const h = low(slow); if (rep(h, slow) && under(h)) { const t = slipTxt(h); add('uslow', h, -avg(h, 'dv') / 4, [`느린 코너에서 언더스티어: ${t[0]} 최저속도가 ${pc(avg(h, 'dv'))} km/h 낮습니다 (${nm(h)})`, `Understeer in slow corners: ${t[1]}, minimum speed is ${pc(avg(h, 'dv'))} km/h lower (${nm(h)})`], 'us'); } }
    { const h = low(quick); const sg = mean(str.filter(x => x.len >= 400).map(x => x.dv)); if (rep(h, quick) && !under(h) && !(sg < -1)) add('grip', h, -avg(h, 'dv') / 6, [`빠른 코너의 접지력 부족: 언더스티어는 뚜렷하지 않은데 최저속도가 ${pc(avg(h, 'dv'))} km/h 낮습니다 (${nm(h)})`, `Not enough grip in fast corners: no clear understeer but minimum speed is ${pc(avg(h, 'dv'))} km/h lower (${nm(h)})`], 'gr'); }
    { const h = cor.filter(o => real(o) && o.out > 0.015 && (o.co >= 0.3 || o.lf >= 0.35)); if (rep(h, cor.filter(o => o.c < 2 && o.out > 0.015))) { const f = quick.filter(o => h.includes(o)).length > h.length / 2; add('oexit', h, avg(h, 'out') / 0.05, [`탈출에서 뒤가 미끄러짐: 카운터 스티어나 스로틀을 줄이는 일이 빠른 랩보다 잦습니다 (${nm(h)})`, `Rear slides on corner exit: you counter-steer or back off the throttle more often than the fast laps (${nm(h)})`], f ? 'xf' : 'xs'); } }
    { const h = cor.filter(o => real(o) && o.ci >= 0.3 && o.in + o.mid > 0.015); if (rep(h, cor.filter(o => o.in + o.mid > 0.03))) add('oentry', h, (avg(h, 'in') + avg(h, 'mid')) / 0.06, [`진입에서 뒤가 불안정: 턴 인 뒤 핸들을 반대로 푸는 일이 잦습니다 (${nm(h)})`, `Unstable rear on entry: you often unwind the wheel after turn-in (${nm(h)})`], 'en'); }
    { const all = str.filter(x => x.len >= 400 && !(x.dep < -0.25)), h = all.filter(x => x.dv < -1.5), per = k => all.length ? all[0][k].map((_, i) => mean(all.map(x => x[k][i]))) : [], a = per('my'), b = per('rf'), dv = mean(a);   // 랩마다 긴 직선 전체의 평균을 내서 흔들림을 줄인다
      if (all.length && h.length >= all.length * 0.6 && dv < -2.5 && -dv > 2.3 * Math.hypot(sd(a) / Math.sqrt(a.length), sd(b) / Math.sqrt(b.length))) { S.push({ id: 'drag', hit: h, sev: clamp(-dv / 4, 0.5, 1.5), loss: h.reduce((a, x) => a + Math.max(0, x.loss), 0), why: [`직선 속도 부족: 배터리를 비슷하게 쓰고도 직선 끝에서 ${pc(dv)} km/h 느립니다 (${h.length}곳)`, `Low straight-line speed: ${pc(dv)} km/h slower at the end of straights with similar battery use (${h.length} places)`], lv: 'drag' }); } }
    { const h = cor.filter(o => o.dec < 0.94), all = cor.filter(o => o.dec === o.dec); if (all.length >= 2 && h.length >= all.length * 0.6 && cur && cur.bp < 100) add('brake', h, 1, [`제동력 부족: 브레이크를 끝까지 밟아도 감속이 ${pc((1 - avg(h, 'dec')) * 100)}% 약합니다`, `Weak braking: with full pedal you slow down ${pc((1 - avg(h, 'dec')) * 100)}% less`], 'br'); }
    // 겹치는 코너는 한 번만 센다. 셋업으로 설명되는 손실 비율
    const seen = new Set(); let su = 0; for (const s of S) for (const o of s.hit) { if (seen.has(o)) continue; seen.add(o); su += Math.max(0, o.loss); } const lossAll = rows.reduce((x, o) => x + Math.max(0, o.loss), 0) || 1e-9;
    S.sort((a, b) => b.loss - a.loss); const G = plan(asPlan(S), { cur, n: M.length }), recs = G.rec.map(r => ({ k: r.k, d: r.d, by: r.for.map(q => q.s) })), clash = G.clash.map(c => c.k), noise = mean(rows.map(o => o.sd)), n = M.length;
    const need = !S.length || su < 0.06 ? 0 : su / lossAll >= 0.3 && su >= 0.12 && recs.length ? 2 : 1;
    const conf = (n >= 6 ? 1 : 0) + (new Set(F.map(R => R.lap.meta.driver)).size >= 3 ? 1 : 0) + (cur ? 1 : 0) + (noise < 0.08 ? 1 : 0);   // 0~4
    return { sym: S, recs, need, su, lossAll, clash, conf };
  }
  // 운전으로 고칠 것: 셋업 표시가 없는 손실 코너의 가장 큰 차이
  function drive(o) {
    const out = [], r = v => Math.round(Math.abs(v)); if (o.g.apex == null) return out;
    if (Math.abs(o.dBrake) >= 7) out.push(o.dBrake < 0 ? say2(`브레이크 ${r(o.dBrake)} m 늦게`, `brake ${r(o.dBrake)} m later`) : o.dv < -2 || o.out > 0.02 ? say2(`브레이크 ${r(o.dBrake)} m 일찍`, `brake ${r(o.dBrake)} m earlier`) : ''); if (Math.abs(o.dTurn) >= 6) out.push(o.dTurn > 0 ? say2(`턴 인 ${r(o.dTurn)} m 일찍`, `turn in ${r(o.dTurn)} m earlier`) : say2(`턴 인 ${r(o.dTurn)} m 늦게`, `turn in ${r(o.dTurn)} m later`));
    if (o.qTurn >= 1.4) out.push(say2('핸들을 더 빠르게 꺾기', 'turn the wheel more quickly')); else if (o.qTurn <= 0.7) out.push(say2('핸들을 더 부드럽게 꺾기', 'turn the wheel more smoothly')); if (o.dv <= -4) out.push(say2(`최저속도 +${r(o.dv)} km/h`, `minimum speed +${r(o.dv)} km/h`)); if (o.dThr >= 8) out.push(say2(`풀 스로틀 ${r(o.dThr)} m 일찍`, `full throttle ${r(o.dThr)} m earlier`)); return out.filter(Boolean).slice(0, 3);
  }
  // ---- 셋업 만들기 (4.68): 기준 셋업을 랩에서 찾은 증상만큼 고쳐 전체 값을 낸다
  const CAP = { fw: 10, rw: 10, off: 30, fa: 6, ra: 8, bb: 2, bp: 20 }, lim = k => [P[k][2], P[k][3]];
  // base = 기준, sym = 증상, scale = 반영하는 정도(0~1), driven = 그 증상이 나온 셋업(모르면 null), o = { stable, parc, only }
  // 달린 셋업이 어느 기준에서 나왔나: 가장 가까운 기준이고, 고치는 항목 말고는 같고, 고친 폭도 한도 안이면 그 값을 이어서 쓴다 (좋아진 뒤에 기준으로 되돌아가지 않게)
  function goOn(T, kd, d) {
    if (!d || !T[kd]) return null; const K = ['fw', 'rw', 'off', 'ra', 'bb'], F = ['on', 'fc', 'rc', 'ft', 'rt', 'fs', 'rs', 'fa', 'fh', 'rh'], b = T[kd], pq = kd === 'pf' && T.pfq || {}, far = x => K.reduce((a, k) => a + Math.min(Math.abs(d[k] - x[k]), x === T.pf && T.pfq && T.pfq[k] != null ? Math.abs(d[k] - T.pfq[k]) : 99) / CAP[k], 0);
    if (['pf', 'q', 'r'].some(k => k !== kd && T[k] && far(T[k]) < far(b) - 1e-9) || F.some(k => b[k] != null && Math.abs(d[k] - b[k]) > 0.011) || K.some(k => Math.abs(d[k] - b[k]) > CAP[k] && d[k] !== pq[k])) return null;
    const o = {}; for (const k of K) if (d[k] !== b[k] && d[k] !== pq[k]) o[k] = d[k]; return Object.keys(o).length ? o : null;
  }
  function make(base, sym, scale, driven, o) {
    const out = Object.assign({}, base), why = {}, dir = {}, kept = [], say = (k, t) => (why[k] = why[k] || []).push(t);
    if (o.cont) for (const k in o.cont) if (out[k] !== o.cont[k]) { out[k] = o.cont[k]; say(k, 'cont'); }
    if (o.stable) for (const [k, d] of [['rw', 4], ['ra', -2], ['bb', 1]]) { if (out[k] == null) continue; const L = lim(k), v = k === 'ra' ? Math.min(out[k], Math.max(3, out[k] + d)) : clamp(out[k] + d, L[0], L[1]); if (v !== out[k]) { out[k] = v; dir[k] = Math.sign(v - base[k]); say(k, 'stable'); } }
    const from = Object.assign({}, out), S = asPlan(sym.filter(s => (s.sc != null ? s.sc : scale) > 0)), G = plan(S, { n: 99, raw: 1 });   // 랩 수와 되풀이는 증상을 찾을 때 이미 봤다
    for (const c of G.clash) if (out[c.k] != null) kept.push([c.k, '', 'clash']);
    for (const r of G.rec) { const k = r.k; if (out[k] == null) continue; const L = lim(k), sg = Math.sign(r.d), sc = Math.max(...r.for.map(q => q.s.sc != null ? q.s.sc : scale)), d = k === 'bp' ? r.d : sg * Math.max(1, Math.round(Math.abs(r.d) * sc)), ids = r.for.map(q => q.s.id);
      if (dir[k] && dir[k] !== sg) { kept.push([k, ids[0], 'clash']); continue; }   // 「뒤를 더 안정적으로」와 반대로 당기면 바꾸지 않는다
      const f = driven && driven[k] != null ? driven[k] : from[k]; let v = clamp(f + d, L[0], L[1]);
      if ((v - from[k]) * sg <= 0) { if ((from[k] - f) * sg > 0) kept.push([k, ids[0], 'base']); continue; }   // 기준 값이 이미 그 방향으로 충분하거나, 한계에 걸림
      v = clamp(v, base[k] - CAP[k], base[k] + CAP[k]); if ((v - out[k]) * sg > 0) { out[k] = v; for (const id of ids) say(k, id); } }
    return { out, why, kept };
  }
  // 앞뒤 균형을 타이어 미끄럼 각으로 직접 잰다 (앞 − 뒤, 도). 비교할 드라이버가 없어도 되고, 트랙을 벗어나 무효가 된 랩도 쓸 수 있다
  function balance(laps) {
    const L = Math.round(laps[0].meta.trackLength), n = L + 1, segs = compare(laps[0], laps[0]).segs.filter(g => g.apex != null), Z = laps.map(l => prep(l, n)).filter(R => R.af), C = segs.map(g => { const x = Z.map(R => look(R, g)); return { v: med(x.map(o => o.v)), b: med(x.map(o => o.bal)) }; }).filter(c => c.b === c.b);
    const g = f => { const a = C.filter(f); return a.length ? { n: a.length, b: mean(a.map(c => c.b)), same: a.filter(c => c.b > 0).length / a.length } : null; }, slow = g(c => c.v < 130), quick = g(c => c.v >= 165), sym = [];
    for (const [id, x] of [['ufast', quick], ['uslow', slow]]) if (x && x.n >= 2) { if (x.b > 1.5 && x.same >= 0.6) sym.push({ id, lv: id === 'ufast' ? 'uf' : 'us', sev: clamp(x.b / 2, 0.75, 1.5), loss: x.b, w: 0.1 * clamp(x.b / 2, 0.75, 1.5), wide: 1 }); else if (x.b < -1 && x.same <= 0.4 && !sym.some(q => q.id === 'over')) sym.push({ id: 'over', lv: 'os', sev: clamp(-x.b / 1.5, 0.75, 1.5), loss: -x.b, w: 0.1 * clamp(-x.b / 1.5, 0.75, 1.5), wide: 1 }); }
    return { n: Z.length, slow, quick, sym: sym.sort((a, b) => b.loss - a.loss) };
  }
  return { analyze, sane, prep, look, judge, drive, make, plan, goOn, balance, obj, sig, P, LV, lim, KEYS, CN, mean, med };
})();

// ------------------------------------------------------------------ 화면 (랩 비교 분석 → 셋업 분석)
const SUV = { key: '', busy: 0, live: null };
const suRace = m => /race/i.test(m.sessionType || '') ? 'r' : /quali|shootout/i.test(m.sessionType || '') ? 'q' : 'p';
function suLaps() { return allMeta().filter(m => m.valid !== false && !m.flashback && m.hasTel !== false && m.lapTimeMs > 40000 && m.trackLength > 1000); }
async function suLive() {   // 지금 게임에서 받은 셋업 (내 차와 같은 방 팀원)
  try { const r = await fetch('/state', { cache: 'no-store' }); if (!r.ok) return []; const j = await r.json(); return (j.team || []).map(t => ({ name: (t.sum && t.sum.car && t.sum.car.name) || t.name || '', me: t.id === j.self, su: t.sum && t.sum.setup })).filter(t => t.su); } catch (e) { return []; }
}
async function setupMount() {
  const turn = ++SUV.busy, B = await suBase(); if (turn !== SUV.busy) return;
  const all = suLaps(), cnt = {}; for (const m of all) if (m.isPlayer) { const k = m.track + '|' + m.fmt; const c = cnt[k] = cnt[k] || { n: 0, d: '' }; c.n++; if (m.date > c.d) c.d = m.date; }
  const ks = Object.keys(cnt).sort((a, b) => cnt[b].d < cnt[a].d ? -1 : 1), sd = $('suSide'); for (const t of B ? Object.keys(B.tracks).sort() : []) if (!ks.some(k => k.startsWith(t + '|'))) { ks.push(t + '|'); cnt[t + '|'] = { n: 0 }; }
  if (!ks.length) { sd.innerHTML = ''; $('suMain').innerHTML = '<div class="card">' + say2('저장된 내 랩이 없습니다. TeamRadio 를 켠 채로 랩을 완주하면 자동으로 저장됩니다.', 'No saved laps of yours yet. Laps are saved automatically while TeamRadio is running.') + '</div>'; return; }
  const o = (v, t, s) => `<option value="${esc(v)}"${s ? ' selected' : ''}>${esc(t)}</option>`, keep = id => $(id) ? $(id).value : null, k0 = ks.includes(keep('suTrk')) ? keep('suTrk') : ks.find(k => cnt[k].n >= 5) || ks[0], kd = keep('suKind'), dv = keep('suDrv'), nn = keep('suN') || '10';
  const [tr, fm] = k0.split('|'), here = all.filter(m => m.track === tr && String(m.fmt) === fm), kinds = ['q', 'r', 'p'].filter(k => here.some(m => m.isPlayer && suRace(m) === k)), kk = kinds.includes(kd) ? kd : kinds.sort((a, b) => here.filter(m => m.isPlayer && suRace(m) === b).length - here.filter(m => m.isPlayer && suRace(m) === a).length)[0];
  const KN = { q: say2('퀄리파잉', 'Qualifying'), r: say2('레이스', 'Race'), p: say2('연습 · 타임 트라이얼', 'Practice · Time trial') }, by = {}; for (const m of here) if (suRace(m) === kk) by[m.driver] = (by[m.driver] || 0) + 1; const ds = Object.keys(by).filter(d => by[d] >= 3).sort();
  const lab = t => `<div class="sub" style="margin:8px 0 4px">${t}</div>`;
  sd.innerHTML = lab(say2('트랙', 'Track')) + `<select id="suTrk">${ks.map(k => o(k, !cnt[k].n ? k.slice(0, -1).replace(/_/g, ' ') + ' · ' + say2('기준 셋업만', 'base setup only') : k.split('|')[0].replace(/_/g, ' ') + ' · F1 ' + k.split('|')[1].slice(2) + ' · ' + say2(`내 랩 ${cnt[k].n}개`, `${cnt[k].n} of my laps`), k === k0)).join('')}</select>` + '<div id="suSec1">' + lab(say2('세션 종류', 'Session type')) + `<select id="suKind">${kinds.map(k => o(k, KN[k], k === kk)).join('')}</select></div>`
    + '<div id="suSec2">' + lab(say2('분석할 드라이버', 'Driver to analyse')) + `<select id="suDrv">${o('', say2('나', 'Me'), !dv)}${ds.map(d => o(d, d + ' · ' + say2(`${by[d]}랩`, `${by[d]} laps`), d === dv)).join('')}</select></div>` + '<div id="suSec3">' + lab(say2('평균 낼 랩 수 (최근부터)', 'Laps to average (newest first)')) + `<select id="suN">${['5', '10', '15', '20'].map(v => o(v, say2(v + '개', v), v === nn)).join('')}</select></div>`
    + `<p class="sub" style="margin-top:12px;line-height:1.6">${say2('같은 트랙 · 같은 종류의 세션에서 달린 랩만 씁니다. 사고나 실수로 크게 느린 랩은 자동으로 뺍니다. 레이스에서는 연료 · 타이어 차이가 섞이므로 퀄리파잉이나 타임 트라이얼 랩이 더 정확합니다.', 'Only laps from the same track and the same type of session are used. Laps that are far too slow (incidents, mistakes) are left out. Fuel and tyre differences affect race laps, so qualifying or time trial laps are more accurate.')}</p>`;
  for (const id of ['suSec1', 'suSec2', 'suSec3']) $(id).style.display = kk ? '' : 'none'; for (const id of ['suTrk', 'suKind', 'suDrv', 'suN']) $(id).onchange = setupMount;
  setupRun({ tr, fm, kk, drv: $('suDrv').value, n: +nn, here });
}
async function setupRun(q) {
  const my = ++SUV.busy, el = $('suMain'), gone = () => my !== SUV.busy, wait = t => { el.innerHTML = `<div class="card">${t}</div>`; }; wait(say2('랩을 읽고 평균을 내는 중…', 'Reading laps and averaging…'));
  try {
    const B = await suBase(), live = await suLive(); if (gone()) return; let r = q.kk ? await suCalc(q, live, gone) : { msg: say2('이 트랙에는 저장된 내 랩이 없습니다. 3랩 넘게 달리면 이 트랙의 기록으로 고칩니다.', 'You have no saved laps on this track. After 3 or more laps, the setup is adjusted from your laps here.') }; if (!r || gone()) return;
    let tr = null; if (r.msg && B && B.tracks[q.tr] && !q.drv) { wait(say2('이 트랙의 랩이 모자라 다른 트랙의 기록을 살펴보는 중…', 'Not enough laps here, checking your laps on other tracks…')); tr = await suTrend(q.tr, gone); if (gone()) return; }
    const bl = q.drv ? null : await suBal(q.tr).catch(() => null), wk = q.drv ? null : await suWear(q.tr, q.fm).catch(() => null); if (gone()) return;
    SUV.r = r.msg ? null : r; if (r.msg) el.innerHTML = `<div class="card">${r.msg}</div>`; else setupShow(el, r, q, B);
    suMaker(el, r.msg ? null : r, q, B, live, tr, bl, wk);
  } catch (e) { console.error(e); if (!gone()) wait(say2('분석하지 못했습니다: ', 'Analysis failed: ') + esc(e.message || e)); }
}
// 한 트랙의 분석. 결과 또는 { msg }. 다른 분석이 시작됐으면 null
async function suCalc(q, live, gone) {
  const msg = t => ({ msg: t }); {
    const pool = q.here.filter(m => suRace(m) === q.kk), mine = pool.filter(m => q.drv ? m.driver === q.drv : m.isPlayer), me = m => q.drv ? m.driver === q.drv : m.isPlayer, best = Math.min(...mine.map(m => m.lapTimeMs));
    let use = mine.filter(m => m.lapTimeMs < best * 1.045 && !(q.kk === 'r' && m.lap === 1)).sort((a, b) => a.date < b.date ? 1 : -1);
   
    // 가장 최근 셋업으로 달린 랩이 3개 이상이면 그 랩만 쓴다 (셋업이 섞이면 평균의 뜻이 없다)
    const grp = {}; for (const m of use) if (m.su) (grp[SETUP.sig(m.su)] = grp[SETUP.sig(m.su)] || []).push(m); const s0 = (use.find(m => m.su) || {}).su, same = s0 ? grp[SETUP.sig(s0)] : null; let one = false; if (same && same.length >= 3) { use = same; one = true; }
    use = use.slice(0, q.n); if (use.length < 3) return msg(say2(`분석하려면 이 조건의 정상 랩이 3개 이상 필요합니다. 지금 ${use.length}개입니다. 같은 셋업으로 5랩 이상 달리면 더 정확합니다.`, `At least 3 clean laps are needed for this selection (found: ${use.length}). Five or more laps with the same setup give better results.`));
    const mm = SETUP.med(use.map(m => m.lapTimeMs)), bd = {}; for (const m of pool) if (!me(m)) (bd[m.driver] = bd[m.driver] || []).push(m);
    // 비교 상대: 드라이버마다 빠른 랩 3개까지, 그 평균이 빠른 순
    const rk = Object.values(bd).map(a => a.sort((x, y) => x.lapTimeMs - y.lapTimeMs).slice(0, 3)).map(a => ({ a, t: SETUP.mean(a.map(m => m.lapTimeMs)) })).sort((x, y) => x.t - y.t); if (!rk.length) return msg(say2('견줄 다른 드라이버의 랩이 없습니다. AI 나 다른 드라이버와 함께 달린 세션이 있어야 합니다.', 'There are no laps from other drivers to compare with. You need a session with AI cars or other drivers.'));
    const load = async a => { const r = await Promise.all(a.map(m => getLap(m.file).catch(() => null))); return r.filter(l => l && SETUP.sane(l)); };
    const A = await load(use), B = []; let nd = 0, slowRef = false; for (const pass of [0, 1]) { for (const x of rk) { if (nd >= (pass ? 3 : 5) || gone()) break; if (!pass && x.t >= mm) break; const y = await load(x.a); if (y.length) { B.push(...y); nd++; } } if (nd) break; slowRef = true; } if (gone()) return null; use = A.map(l => l.meta); const ref = B.map(l => l.meta); if (A.length < 3 || !B.length) return msg(say2('랩 파일을 읽지 못했습니다.', 'Could not read the lap files.'));
    const lv = live.find(t => q.drv ? t.name === q.drv : t.me), tid = (use[0].trackId), cur = one ? SETUP.obj(s0) : lv && (lv.su.track == null || lv.su.track === tid) ? lv.su : null, from = one ? 'lap' : cur ? 'live' : '';
    const r = SETUP.analyze(A, B, cur); r.from = from; r.slowRef = slowRef; r.use = use; r.ref = ref; r.grp = Object.values(grp).filter(g => g.length >= 2); r.refSu = B.map(l => l.meta.su).filter(Boolean).map(SETUP.obj); return r;
  }
}
// ---- 셋업 만들기 (4.68)
// 기준 셋업 파일(base-setups.json, 프로그램 폴더). 없으면 내 셋업을 기준으로 쓴다
function suBase() { return SUV.base = SUV.base || fetch('/api/basesetup', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => j && j.tracks && typeof j.tracks === 'object' ? j : null).catch(() => null); }
// 이 트랙의 랩이 모자랄 때: 내 랩이 많은 다른 트랙 셋까지 분석해, 두 곳 이상에서 되풀이된 증상만 버릇으로 본다
async function suTrend(tr, gone) {
  const by = {}; for (const m of suLaps()) if (m.track !== tr) { const k = m.track + '|' + m.fmt + '|' + suRace(m), b = by[k] = by[k] || { tr: m.track, fm: String(m.fmt), kk: suRace(m), n: 0, d: '' }; if (m.isPlayer) { b.n++; if (m.date > b.d) b.d = m.date; } }
  const seen = new Set(), pick = Object.values(by).filter(b => b.n >= 3).sort((a, b) => (a.kk === 'r') - (b.kk === 'r') || (a.d < b.d ? 1 : -1)).filter(b => !seen.has(b.tr) && seen.add(b.tr)).slice(0, 3), hit = {}, on = [], all = suLaps();
  for (const b of pick) { const r = await suCalc({ tr: b.tr, fm: b.fm, kk: b.kk, drv: '', n: 10, here: all.filter(m => m.track === b.tr && String(m.fmt) === b.fm) }, [], gone).catch(() => null); if (gone()) return null; if (!r || r.msg) continue; on.push(b.tr.replace(/_/g, ' ')); if (r.need) for (const s of r.sym) (hit[s.id] = hit[s.id] || []).push(s); }
  return { on, sym: Object.values(hit).filter(a => a.length >= 2).map(a => ({ id: a[0].id, sev: SETUP.mean(a.map(s => s.sev)), loss: SETUP.mean(a.map(s => s.loss)), n: a.length })).sort((a, b) => b.loss - a.loss) };
}
// 이 트랙에서 가장 최근 셋업으로 달린 내 랩의 앞뒤 균형. 미끄럼 각은 셋업과 함께 4.37부터 저장된다. 플래시백을 쓴 랩도 기록이 이어져 있으면(sane) 쓴다
async function suBal(tr) {
  const a = allMeta().filter(m => m.isPlayer && m.track === tr && m.su && m.hasTel !== false && m.lapTimeMs > 40000).sort((x, y) => x.date < y.date ? 1 : -1); if (a.length < 3) return null;
  const g = {}; for (const m of a) (g[SETUP.sig(m.su)] = g[SETUP.sig(m.su)] || []).push(m); const u = a.map(m => g[SETUP.sig(m.su)]).find(x => x.length >= 3); if (!u) return null;
  const best = Math.min(...u.map(m => m.lapTimeMs)), L = (await Promise.all(u.filter(m => m.lapTimeMs < best * 1.07).slice(0, 10).map(m => getLap(m.file).catch(() => null)))).filter(l => l && l.af && SETUP.sane(l)); if (L.length < 3) return null;
  return Object.assign(SETUP.balance(L), { su: SETUP.obj(u[0].su) });
}
// 이 트랙에서 최근에 달린 레이스 셋까지의 타이어 마모 평균 (4.72). 셋업이 저장돼 있으면 가장 최근 레이스와 같은 셋업인 것만 묶는다. 퀄리파잉과 레이스가 같은 셋업을 쓰므로 퀄리 랩을 볼 때도 함께 본다
async function suWear(tr, fm) {
  const by = {}; for (const m of allMeta()) if (m.isPlayer && !m.rx && m.track === tr && (!fm || String(m.fmt) === fm) && suRace(m) === 'r') { const b = by[m.session] = by[m.session] || { id: m.session, n: 0, d: m.date, sg: '' }; b.n++; if (m.su) b.sg = SETUP.sig(m.su); if (m.date > b.d) b.d = m.date; }
  const L = Object.values(by).filter(b => b.n >= 5).sort((a, b) => a.d < b.d ? 1 : -1), G = []; let sg = null;
  for (const s of L) { if (G.length >= 3) break; if (sg != null && s.sg !== sg) continue; const J = await rvSession(s.id), me = J && J.cars.find(c => c.isPlayer), W = me && REVIEW.wear(J, me); if (W && W.dr === W.dr) { G.push(W); sg = s.sg; } }
  if (!G.length) return null; const n = G.reduce((a, w) => a + w.n, 0), av = k => G.reduce((a, w) => a + w[k] * w.n, 0) / n, W = { f: av('f'), r: av('r'), df: av('df'), dr: av('dr'), n }, y = REVIEW.wearSym(W); return { W, races: G.length, sym: y && y.id === 'rwear' && y.wide ? Object.assign(y, { sc: 1 }) : null };
}
const SU_ORD = [['fw', 'rw'], ['on', 'off'], ['fc', 'rc', 'ft', 'rt'], ['fs', 'rs', 'fa', 'ra', 'fh', 'rh'], ['bb', 'bp'], ['tfr', 'tfl', 'trr', 'trl']];
const suSym = id => ({ ufast: say2('빠른 코너 언더스티어', 'understeer in fast corners'), uslow: say2('느린 코너 언더스티어', 'understeer in slow corners'), grip: say2('빠른 코너 접지력 부족', 'low grip in fast corners'), oexit: say2('탈출에서 뒤가 미끄러짐', 'rear slides on exit'), oentry: say2('진입에서 뒤가 불안정', 'unstable rear on entry'), over: say2('코너에서 오버스티어', 'oversteer in corners'), rwear: say2('레이스에서 뒤타이어가 많이 닳음', 'high rear tyre wear in the race'), drag: say2('직선 속도 부족', 'low straight-line speed'), brake: say2('제동력 부족', 'weak braking'), stable: say2('더 안정적으로', 'more stable'), cont: say2('내가 달린 값', 'the value you drove') })[id] || id;
function suMaker(el, r, q, B, live, tr, bl, wk) {
  const T = B && B.tracks[q.tr] || {}, lv = q.drv ? null : live.find(t => t.me), mine = r && r.cur || bl && bl.su || (lv && q.here.some(m => m.trackId === lv.su.track) ? lv.su : null), KD = { pf: say2('파크 페르메', 'Parc fermé'), q: say2('퀄리 전용', 'Qualifying only'), r: say2('레이스 전용', 'Race only'), i: say2('인터', 'Intermediate'), w: say2('웨트', 'Wet'), me: say2('내 지금 셋업', 'My current setup') };
  const ks = ['pf', 'q', 'r', 'i', 'w'].filter(k => T[k]).concat(mine ? ['me'] : []); if (!ks.length) return;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
  let kd = get('tr-su-kind'); if (!ks.includes(kd)) kd = ks[0]; const stable = get('tr-su-stable') === '1', base = kd === 'me' ? mine : T[kd], wet = kd === 'i' || kd === 'w';
  // 랩의 증상을 얼마나 반영하나: 셋업 탓이 큰 판정 = 그대로, 운전 탓이 큰 판정이거나 믿을 만한 정도가 낮음 = 절반, 증상 없음 · 비 = 반영하지 않음
  const useB = !wet && !(r && r.need) && bl && bl.sym.length > 0, wr = !wet && kd !== 'q' && wk && wk.sym ? [wk.sym] : [], sym = wet ? [] : useB ? bl.sym : r ? (r.need ? r.sym : []) : tr ? tr.sym : [], scale = !sym.length ? 0 : useB ? 0.5 : r ? (r.need === 2 && r.conf >= 2 ? 1 : 0.5) : 0.5, dr = useB ? bl.su : r && r.from === 'lap' ? r.cur : bl && bl.su, cont = kd === 'me' || wet ? null : SETUP.goOn(T, kd, dr), M = SETUP.make(base, sym.concat(wr), scale, kd === 'me' ? null : useB ? bl.su : r && r.cur, { stable, cont });
  const NM = suNames(), pq = kd === 'pf' ? Object.assign({}, T.pfq || {}) : {}; for (const k in pq) if (pq[k] === M.out[k]) delete pq[k];
  const keys = SU_ORD.map(g => g.filter(k => base[k] != null)).filter(g => g.length), flat = keys.flat(), hasQ = Object.keys(pq).length > 0, showMe = mine && kd !== 'me', v = (k, x) => x == null ? '–' : /^t[fr][lr]$/.test(k) ? (+x).toFixed(1) : ['on', 'off', 'bb', 'bp'].includes(k) ? x + '%' : k[1] === 'c' || k[1] === 't' ? (+x).toFixed(2) : x, df = flat.filter(k => M.out[k] !== base[k]);
  const used = sym.some(s => Object.values(M.why).some(a => a.includes(s.id))), none = say2(' 다만 바꿀 수 있는 항목이 없어 반영하지 못했습니다.', ' There was nothing left to change for it.'), mix = x => x.b > 1.5 && x.same < 0.6 ? say2('(코너마다 다름)', ' (varies by corner)') : '';
  const dg = x => (x.b > 0 ? '+' : '−') + Math.abs(x.b).toFixed(1) + '°', bTxt = bl && !wet && (bl.slow || bl.quick) ? say2(`내 ${bl.n}랩에서 잰 앞뒤 균형(앞 − 뒤 미끄럼 각): `, `Balance measured in ${bl.n} of your laps (front − rear slip): `) + [bl.slow && say2('느린 코너 ', 'slow corners ') + dg(bl.slow) + mix(bl.slow), bl.quick && say2('빠른 코너 ', 'fast corners ') + dg(bl.quick) + mix(bl.quick)].filter(Boolean).join(', ') + say2('. +1.5°가 넘으면 앞이 먼저 밀리는 편입니다. ', '. Above +1.5° the front slides first. ') : '';
  const say = !r && !tr && !bl ? '' : bTxt + (wet ? say2('비 셋업은 마른 노면의 기록으로 고치지 않고 기준 값을 그대로 씁니다.', 'Wet setups are not adjusted from dry laps; the base values are used as they are.')
    : useB && !used ? say2(`증상: ${sym.map(s => suSym(s.id)).join(', ')}.`, `Symptom: ${sym.map(s => suSym(s.id)).join(', ')}.`) + none
    : useB ? say2(`그래서 ${sym.map(s => suSym(s.id)).join(', ')} 쪽으로 절반만 고쳤습니다.`, `So the setup is adjusted at half strength for ${sym.map(s => suSym(s.id)).join(', ')}.`)
    : r ? (!sym.length ? say2('내 랩에서 되풀이되는 셋업 증상을 찾지 못했습니다.', 'No repeating setup symptom was found in your laps.') + (cont || wr.length ? '' : ' ' + say2('그래서 기준 값을 그대로 씁니다.', 'The base values are used as they are.')) : say2(`내 ${r.n}랩에서 찾은 증상: ${sym.map(s => suSym(s.id)).join(', ')}.`, `Found in your ${r.n} laps: ${sym.map(s => suSym(s.id)).join(', ')}.`) + (!used ? none : scale < 1 ? ' ' + (r.need === 1 ? say2('운전에서 줄일 시간이 더 커서 절반만 반영했습니다.', 'Driving matters more here, so only half is applied.') : say2('아직 확실하지 않아 절반만 반영했습니다.', 'Not certain yet, so only half is applied.')) : ''))
    : tr && tr.on.length ? (sym.length ? say2(`이 트랙의 랩이 모자라 다른 트랙(${tr.on.join(', ')})에서 되풀이된 증상을 절반만 반영했습니다: ${sym.map(s => suSym(s.id)).join(', ')}.`, `Not enough laps here, so symptoms that repeat on other tracks (${tr.on.join(', ')}) are applied at half strength: ${sym.map(s => suSym(s.id)).join(', ')}.`) : say2(`이 트랙의 랩이 모자라 다른 트랙(${tr.on.join(', ')})을 살펴봤지만 되풀이된 증상이 없었습니다.${wr.length ? '' : ' 그래서 기준 값을 그대로 씁니다.'}`, `Not enough laps here. No symptom repeats on your other tracks (${tr.on.join(', ')}).${wr.length ? '' : ' The base values are used as they are.'}`)) : say2('분석할 만한 랩이 아직 없어 기준 값을 그대로 씁니다.', 'There are no laps to analyse yet, so the base values are used as they are.'));
  const wTxt = !wr.length ? '' : ' ' + say2(`이 트랙의 최근 레이스 ${wk.races}번에서 뒤타이어가 다른 차들보다 랩당 ${wk.W.dr.toFixed(1)}%p 더 닳아 함께 반영했습니다.`, `Your rear tyres wore ${wk.W.dr.toFixed(1)} pp per lap more than the other cars in your last ${wk.races} race${wk.races > 1 ? 's' : ''} here, so that is included.`); const say2nd = wTxt + (cont ? ' ' + say2('내가 이미 바꿔서 달린 값은 그대로 이어서 씁니다.', 'Values you already changed and drove with are carried on.') : ''), kept = M.kept.filter(x => x[2] === 'base').map(x => NM[x[0]]), clash = M.kept.filter(x => x[2] === 'clash').map(x => NM[x[0]]);
  let h = `<h2>${say2('셋업 만들기', 'Build a setup')} <span class="sub">— ${esc(q.tr.replace(/_/g, ' '))} · ${kd === 'me' ? say2('내 셋업 기준', 'based on your setup') : esc(say2(B.name, B.nameEn || B.name) || say2('기준 셋업', 'base setup'))}</span></h2><div class="suOpt">${ks.map(k => `<button data-k="${k}" class="${k === kd ? 'on' : ''}">${KD[k]}</button>`).join('')}<label><input type="checkbox" id="suStable"${stable ? ' checked' : ''}> ${say2('뒤를 더 안정적으로', 'More stable rear')}</label><button id="suCopy">${say2('셋업 복사', 'Copy setup')}</button></div>
    <p class="suSay">${say}${say2nd}${kept.length ? ' ' + say2(`기준 값이 이미 그 방향이라 그대로 둔 항목: ${[...new Set(kept)].join(', ')}.`, `Left alone because the base already goes that way: ${[...new Set(kept)].join(', ')}.`) : ''}${clash.length ? ' ' + say2(`서로 반대로 당겨 바꾸지 않은 항목: ${[...new Set(clash)].join(', ')}.`, `Left alone because symptoms pull in opposite directions: ${[...new Set(clash)].join(', ')}.`) : ''}</p>
    <table class="suT suMk"><thead><tr><th>${say2('항목', 'Setting')}</th>${showMe ? `<th>${say2('내 셋업', 'Mine')}</th>` : ''}<th>${say2('기준', 'Base')}</th><th>${say2('제안', 'Suggested')}</th>${hasQ ? `<th>${say2('퀄리 때만', 'Qualifying only')}</th>` : ''}<th style="text-align:left">${say2('바꾼 이유', 'Why')}</th></tr></thead><tbody>`;
  for (const g of keys) g.forEach((k, i) => { const ch = M.out[k] !== base[k]; h += `<tr class="${i ? '' : 'gp'}"><td>${NM[k]}</td>${showMe ? `<td class="sub">${v(k, mine[k])}</td>` : ''}<td>${v(k, base[k])}</td><td class="${ch ? 'ch' : 'nw'}">${v(k, M.out[k])}</td>${hasQ ? `<td class="qo">${pq[k] != null ? v(k, pq[k]) : ''}</td>` : ''}<td style="text-align:left">${M.why[k] && ch ? [...new Set(M.why[k])].map(suSym).join(', ') : ''}</td></tr>`; });
  h += `</tbody></table><p class="sub" style="line-height:1.7">${hasQ ? say2('「퀄리 때만」 값은 레이스 전에 제안 값으로 되돌리세요.', 'Put the "Qualifying only" values back to the suggested ones before the race.') + ' ' : ''}${say2('게임에 셋업을 직접 넣어 줄 수는 없어서, 게임의 셋업 화면에서 이 값을 입력해야 합니다. 계산으로 만든 출발점이니 3~5랩 달려 확인하세요. 달린 뒤 다시 열면 새 기록으로 다시 고칩니다.', 'The game does not accept setups from other programs, so enter these values in its setup screen. This is a calculated starting point: check it over 3 to 5 laps, then open this again and it adjusts to the new laps.')}</p>`;
  const c = document.createElement('div'); c.className = 'card'; c.id = 'suMake'; c.style.overflow = 'auto'; c.innerHTML = h; const old = $('suMake'); if (old) old.replaceWith(c); else if (r) el.firstElementChild.after(c); else el.prepend(c);
  const rc = $('suRecs'); if (rc) rc.style.display = kd === 'me' || wet ? '' : 'none';   // 같은 증상의 추천이 두 가지로 보이지 않게
  const again = () => suMaker(el, r, q, B, live, tr, bl, wk); c.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { put('tr-su-kind', b.dataset.k); again(); }; }); $('suStable').onchange = e => { put('tr-su-stable', e.target.checked ? '1' : '0'); again(); };
  $('suCopy').onclick = async e => { const t = `TeamRadio · ${q.tr.replace(/_/g, ' ')} · ${KD[kd]}\n` + flat.map(k => `${NM[k]}: ${v(k, M.out[k])}${pq[k] != null ? ` (${say2('퀄리', 'qualifying')} ${v(k, pq[k])})` : ''}`).join('\n'), b = e.target; let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (x) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); ok = document.execCommand('copy'); a.remove(); } b.textContent = ok ? say2('복사했습니다', 'Copied') : say2('복사하지 못했습니다', 'Copy failed'); setTimeout(() => { b.textContent = say2('셋업 복사', 'Copy setup'); }, 1500); };
  SUV.made = { kd, base, out: M.out, pq, why: M.why, kept: M.kept, scale, sym: sym.concat(wr).map(s => s.id) };
}
function setupShow(el, r, q, B) {
  const f2 = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2), sec = v => say2(f2(v) + '초', f2(v) + ' s'), cl = v => v > 0.02 ? 'lossT' : v < -0.02 ? 'gainT' : '', X = SETUP, av = a => fmtT(X.mean(a.map(m => m.lapTimeMs)));
  const VT = [[say2('셋업을 바꿀 이유가 보이지 않습니다', 'No reason to change the setup'), '#4ade80'], [say2('셋업보다 운전에서 줄일 시간이 더 큽니다', 'More time to gain from driving than from the setup'), '#ffd60a'], [say2('셋업을 바꿔 볼 만합니다', 'A setup change is worth trying'), '#ff9f0a']][r.need], CF = r.conf >= 3 ? say2('높음', 'high') : r.conf === 2 ? say2('보통', 'medium') : say2('낮음', 'low');
  const why = r.need === 0 ? (r.conf < 2 ? say2('쓸 수 있는 랩이나 비교 상대가 적어 아직 확실하지 않습니다. ', 'There are few usable laps or reference drivers, so this is not certain yet. ') : '') + say2('여러 코너에서 되풀이되는 셋업 증상을 찾지 못했습니다. 아래 표에서 많이 잃는 코너의 운전부터 고치세요.', 'No setup symptom repeats across several corners. Start with the driving in the corners where you lose most, in the table below.')
    : say2(`잃는 시간 ${r.lossAll.toFixed(2)}초 가운데 ${r.su.toFixed(2)}초(${Math.round(r.su / r.lossAll * 100)}%)가 셋업 증상이 보이는 구간에 있습니다.`, `${r.su.toFixed(2)} s (${Math.round(r.su / r.lossAll * 100)}%) of the ${r.lossAll.toFixed(2)} s you lose is in places that show a setup symptom.`);
  let h = `<div class="card"><h2>${say2('셋업 분석', 'Setup analysis')} <span class="sub">— ${esc(q.tr.replace(/_/g, ' '))} · ${say2(`${r.n}랩 평균을 빠른 드라이버 ${r.nr}명의 ${r.ref.length}랩 평균과 비교`, `average of ${r.n} laps against ${r.ref.length} laps by ${r.nr} fast drivers`)}</span></h2>
    <div class="suTop"><div><small>${q.drv ? esc(q.drv) : say2('내 평균', 'My average')}</small><b>${av(r.use)}</b></div><div><small>${say2('비교 평균', 'Reference average')}</small><b>${av(r.ref)}</b></div><div><small>${say2('차이', 'Difference')}</small><b class="${cl(r.total)}">${sec(r.total)}</b></div><div><small>${say2('믿을 만한 정도', 'Confidence')}</small><b>${CF}</b></div></div>
    <div class="suVer" style="border-color:${VT[1]}"><b style="color:${VT[1]}">${VT[0]}</b><div>${why}</div></div>${r.slowRef ? `<p class="sub">${say2('이 조건에서는 이미 가장 빠릅니다. 다음으로 빠른 랩과 견준 결과라 참고만 하세요.', 'You are already the fastest here, so this compares you with the next fastest laps. Use it as a rough guide.')}</p>` : ''}</div>`;
  if (r.sym.length) { h += `<div class="card" id="suRecs"><h2>${say2('추천 셋업', 'Suggested setup')} <span class="sub">— ${say2('위에서부터 하나씩 바꾸고 3~5랩 달려 확인하세요', 'change one at a time from the top, then drive 3 to 5 laps to check')}</span></h2>`;
    h += r.recs.length ? `<div class="suRec">${r.recs.map((x, i) => { const p = X.P[x.k], c = r.cur && r.cur[x.k], u = p[4], d = (x.d > 0 ? '+' : '−') + Math.abs(x.d) + u; return `<div class="suR"><div class="suN">${i + 1}</div><div><b>${say2(p[0], p[1])}</b><div class="suV">${c != null ? `<span>${c}${u}</span> → <b>${c + x.d}${u}</b> <i>(${d})</i>` : `<b>${say2('지금 값에서', 'from the current value')} ${d}</b>`}</div><ul>${x.by.map(s => `<li>${esc(say2(s.why[0], s.why[1]))}</li>`).join('')}</ul></div></div>`; }).join('')}</div>` : `<p>${say2('증상은 보이지만 한 코너에서만 보이거나, 해당 항목이 이미 한계값이거나, 서로 반대로 당겨서 추천할 값이 없습니다. 운전 쪽을 먼저 고치세요.', 'Symptoms are visible, but they appear in one corner only, the related settings are at their limit, or they pull in opposite directions. Work on the driving first.')}</p>`;
    const rest = r.sym.filter(s => !r.recs.some(x => x.by.includes(s))); if (rest.length) h += `<p class="sub">${say2('추천에 넣지 않은 증상', 'Symptoms without a suggestion')}: ${rest.map(s => esc(say2(s.why[0], s.why[1]))).join(' / ')}</p>`; if (r.recs.some(x => x.k === 'rw' || x.k === 'fw')) h += `<p class="sub">${say2('윙을 올리면 코너가 빨라지는 대신 직선이 느려지고, 내리면 반대입니다.', 'More wing makes corners faster and straights slower; less wing does the opposite.')}</p>`; h += '</div>'; }
  const m0 = v => v !== v || v == null ? '–' : Math.abs(v) < 3 ? '0 m' : (v > 0 ? '+' : '−') + Math.round(Math.abs(v)) + ' m', FL = { ufast: say2('언더스티어', 'understeer'), uslow: say2('언더스티어', 'understeer'), grip: say2('접지력 부족', 'low grip'), oexit: say2('탈출 미끄러짐', 'exit slide'), oentry: say2('진입 불안정', 'entry instability'), brake: say2('제동력 부족', 'weak braking') };
  const mx = Math.max(0.05, ...r.rows.map(o => Math.abs(o.loss)));
  h += `<div class="card" style="overflow:auto"><h2>${say2('평균으로 본 손실 구간', 'Where you lose time on average')} <span class="sub">— ${say2('내 평균 − 비교 평균 · 빨강: 잃음 · 초록: 벌어들임', 'my average − reference average · red: lost · green: gained')}</span></h2><table class="suT"><thead><tr>${[say2('구간', 'Section'), say2('손익(초)', 'Time (s)'), say2('랩마다 흔들림', 'Lap-to-lap spread'), say2('진입 / 정점 / 탈출', 'Entry / apex / exit'), say2('최저속도', 'Min. speed'), say2('브레이크', 'Braking'), say2('턴 인', 'Turn-in'), say2('풀 스로틀', 'Full throttle'), say2('원인', 'Cause')].map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>`;
  for (const o of r.rows) { const c = o.g.apex != null, w = Math.abs(o.loss) / mx / 2, q = v => `calc((100% - 72px) * ${v.toFixed(3)}`, bar = o.loss >= 0 ? `left:${q(.5)} + 64px);width:${q(w)});background:${C.loss}` : `right:${q(.5)} + 8px);width:${q(w)});background:${C.gain}`, dr = c && o.loss > 0.03 ? X.drive(o) : [];
    const cause = o.flags.length ? `<b style="color:#ff9f0a">${say2('셋업', 'Setup')}</b> · ${[...new Set(o.flags.map(k => FL[k]))].join(', ')}` : o.loss > 0.03 && !o.sure ? say2('랩마다 달라 판단하기 어려움', 'varies too much between laps') : dr.length ? `<b style="color:#ffd60a">${say2('운전', 'Driving')}</b> · ${dr.join(', ')}` : o.loss > 0.03 ? (c ? say2('뚜렷한 원인 없음', 'no clear cause') : say2('직전 코너 탈출과 배터리 사용 확인', 'check the previous corner exit and battery use')) : '';
    h += `<tr${c ? ` data-x="${o.idx}"` : ''}><td><b>${esc(o.name)}</b>${c ? ` <span class="sub">${say2(X.CN[o.c][0], X.CN[o.c][1])}</span>` : ''}</td><td class="barcell"><span class="bar" style="${bar}"></span><span class="barval">${f2(o.loss)}</span></td><td>±${o.sd.toFixed(2)}</td><td>${c ? [o.in, o.mid, o.out].map(v => `<span class="${cl(v)}">${f2(v)}</span>`).join(' / ') : '–'}</td><td>${c ? `${Math.round(o.dv) ? (o.dv > 0 ? '+' : '−') + Math.round(Math.abs(o.dv)) : 0} km/h` : '–'}</td><td>${c ? m0(o.dBrake) : '–'}</td><td>${c && o.dTurn === o.dTurn ? turnCell(o) : '–'}</td><td>${c ? m0(o.dThr) : '–'}</td><td style="text-align:left;white-space:normal;min-width:240px">${cause}</td></tr>`; }
  h += `</tbody></table><p class="sub">${say2('브레이크 · 풀 스로틀의 +는 비교 랩보다 늦은 것입니다. 턴 인의 「천천히 꺾음」은 핸들을 꺾는 데 걸린 시간이 30% 넘게 긴 것입니다.', '+ for braking and full throttle means later than the reference. "Slower hands" at turn-in means turning the wheel took over 30% longer.')} ${say2('코너를 누르면 가장 빠른 비교 랩과 내 평균에 가까운 랩을 나란히 엽니다.', 'Click a corner to open the fastest reference lap next to your lap closest to the average.')}</p></div>`;
  // 셋업 표와 셋업별 평균
  if (r.cur || r.grp.length > 1) { h += `<div class="card" style="overflow:auto"><h2>${say2('셋업별 평균', 'Average per setup')} <span class="sub">— ${say2('랩에 저장된 셋업이 같은 것끼리 묶었습니다', 'laps grouped by the setup saved with them')}</span></h2>`;
    if (r.grp.length > 1) { const g = r.grp.slice().sort((a, b) => X.mean(a.map(m => m.lapTimeMs)) - X.mean(b.map(m => m.lapTimeMs))).slice(0, 5), so = g.map(a => X.obj(a[0].su)), ks = X.KEYS.slice(0, 21).filter(k => so.some(s => s[k] !== so[0][k])), NM = suNames(); h += `<table class="suT"><thead><tr><th></th>${g.map((a, i) => `<th>${say2('셋업', 'Setup')} ${i + 1}</th>`).join('')}</tr></thead><tbody><tr><td>${say2('평균 랩 (랩 수)', 'Average lap (laps)')}</td>${g.map(a => `<td><b>${av(a)}</b> (${a.length})</td>`).join('')}</tr>${ks.map(k => `<tr><td>${NM[k]}</td>${so.map(s => `<td>${s[k]}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
    else h += `<p class="sub" style="margin:0">${say2('아직 한 가지 셋업의 랩만 있습니다. 셋업을 바꿔 3랩 넘게 달리면 여기에 셋업마다 평균 랩 타임이 나란히 나와, 바꾼 것이 실제로 빨라졌는지 볼 수 있습니다.', 'There are laps with only one setup so far. Change the setup and drive 3 or more laps, and the average lap time of each setup appears here side by side.')}</p>`; h += '</div>'; }
  h += `<p class="sub" style="line-height:1.7">${r.from === 'lap' ? say2('지금 값은 랩에 저장된 셋업입니다.', 'Current values are the setup saved with the laps.') : r.from === 'live' ? say2('이 랩들에는 셋업이 저장되어 있지 않아, 지금 게임에 걸린 셋업을 지금 값으로 썼습니다. 그때와 셋업이 다르면 숫자가 맞지 않습니다.', 'These laps have no saved setup, so the setup currently loaded in the game is used as the current value. If it has changed since, the numbers do not apply.') : say2('이 랩들에는 셋업이 저장되어 있지 않아(4.37부터 저장) 바꿀 양만 적었습니다.', 'These laps have no saved setup (saved since 4.37), so only the amount to change is shown.')} ${r.slip >= 3 ? say2('앞뒤 균형은 게임이 보낸 타이어 미끄럼 각으로 봤습니다.', 'Balance is based on the tyre slip angles sent by the game.') : say2('앞뒤 균형은 같은 굽이에서 핸들을 얼마나 꺾었는지로 짐작했습니다.', 'Balance is estimated from how much steering is used for the same bend.')} ${say2('이 PC 에서 주행 기록만으로 계산한 참고값이며, 실제 효과는 달려 보고 확인해야 합니다. 온라인 상대의 셋업은 게임이 보내지 않아 볼 수 없습니다.', 'This is a guide calculated on this PC from driving data only; check the real effect on track. The game does not send the setups of online opponents.')}</p>`;
  el.innerHTML = h;
  // 코너를 누르면 가장 빠른 비교 랩(A)과 내 평균에 가장 가까운 랩(B)을 텔레메트리 랩 비교로 연다
  el.querySelectorAll('tr[data-x]').forEach(t => { t.onclick = async () => { const m = X.mean(r.use.map(z => z.lapTimeMs)), b = r.use.slice().sort((p, s) => Math.abs(p.lapTimeMs - m) - Math.abs(s.lapTimeMs - m))[0], a = r.ref.slice().sort((p, s) => p.lapTimeMs - s.lapTimeMs)[0], ap = r.rows[+t.dataset.x].g.apex;
    S.A = a.file; S.B = b.file; setMode('tel'); for (const id of ['tTrack', 'tType', 'tDate']) $(id).value = ''; renderSessions(); $('sess').value = b.session; $('drvF').value = ''; await select(); if (window.lap3dSeek) lap3dSeek(Math.max(0, ap - 120)); }; });
}
function suNames() { const N = { fc: ['프런트 캠버', 'Front camber'], rc: ['리어 캠버', 'Rear camber'], ft: ['프런트 토', 'Front toe'], rt: ['리어 토', 'Rear toe'], fh: ['프런트 라이드 하이트', 'Front ride height'], rh: ['리어 라이드 하이트', 'Rear ride height'], bb: ['브레이크 바이어스', 'Brake bias'], eb: ['엔진 브레이크', 'Engine braking'], trl: ['타이어 압력 뒤 왼쪽', 'Tyre pressure rear left'], trr: ['타이어 압력 뒤 오른쪽', 'Tyre pressure rear right'], tfl: ['타이어 압력 앞 왼쪽', 'Tyre pressure front left'], tfr: ['타이어 압력 앞 오른쪽', 'Tyre pressure front right'] }, o = {}; for (const k of SETUP.KEYS) { const p = SETUP.P[k] || N[k]; o[k] = p ? say2(p[0], p[1]) : k; } return o; }
(() => { const st = document.createElement('style'); st.textContent = `
#modeBar button.on { color: var(--accent, #d8b45a); border-color: var(--accent, #d8b45a); }
#suMain { display: flex; flex-direction: column; gap: 12px; } #suSide select { width: 100%; }
.suTop { display: flex; flex-wrap: wrap; gap: 8px 30px; margin: 4px 0 12px; } .suTop small { display: block; color: var(--text2); font-size: 13px; } .suTop b { font-size: 24px; font-variant-numeric: tabular-nums; }
.suVer { border-left: 5px solid; padding: 8px 14px; background: var(--surface2); border-radius: 6px; font-size: 15px; line-height: 1.6; } .suVer > b { font-size: 20px; }
.suRec { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 10px; } .suR { display: flex; gap: 12px; background: var(--surface2); border-radius: 8px; padding: 12px 14px; } .suN { flex: none; width: 28px; height: 28px; border-radius: 50%; background: #d8b45a; color: #111; font-weight: 700; display: grid; place-items: center; }
.suV { font-size: 21px; font-variant-numeric: tabular-nums; margin: 2px 0 4px; } .suV b { color: #b8f53d; } .suV i { font-style: normal; font-size: 15px; color: var(--text2); } .suR ul { margin: 0; padding-left: 17px; line-height: 1.55; font-size: 14px; }
.suT { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; } .suT th, .suT td { padding: 5px 9px; text-align: center; border-bottom: 1px solid var(--grid); white-space: nowrap; } .suT th:first-child, .suT td:first-child { text-align: left; } .suT tr[data-x] { cursor: pointer; } .suT tr[data-x]:hover td { background: var(--surface2); } .suT .barcell { position: relative; min-width: 150px; text-align: left; }
.suOpt { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 6px 0 10px; } .suOpt button.on { color: var(--accent, #d8b45a); border-color: var(--accent, #d8b45a); } .suOpt label { display: flex; gap: 6px; align-items: center; margin: 0 8px; font-size: 14.5px; cursor: pointer; } .suOpt label input { width: auto; margin: 0; } .suSay { font-size: 15px; line-height: 1.6; margin: 0 0 10px; } .suMk { max-width: 980px; font-size: 15px; } .suMk .gp td { border-top: 2px solid var(--grid); } .suMk .nw { font-weight: 700; } .suMk .ch { font-weight: 800; color: #b8f53d; background: rgba(184,245,61,.09); } .suMk .qo { color: #ffd60a; font-weight: 700; }`; document.head.appendChild(st); })();
