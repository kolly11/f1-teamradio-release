// 4.41 팀메이트 · 받은 기록: 랩 비교 분석 · 실시간 랩 비교 · 사고 분석이 함께 쓰는 부분
"use strict";
const MATE = {
  mem: new Map(),   // 이 PC에 저장할 수 없을 때(엔지니어 화면 등) 화면을 닫을 때까지만 쓰는 받은 랩
  // 같은 팀 번호라도 팀을 가려낼 수 없는 번호(내 팀 · 일반 차량)는 둘뿐일 때만 팀메이트로 본다
  names() { try { return JSON.parse(localStorage.getItem('tr.mateNames')) || []; } catch (e) { return []; } },
  // 게임 속 실제 선수 이름(LECLERC 등)은 AI 와 겹치므로 기억하지 않는다
  learn(list) { const o = MATE.names(), n = [...new Set(o.concat(list.filter(x => x && !MATE.REAL.has(x))))].slice(-12); if (n.length !== o.length) try { localStorage.setItem('tr.mateNames', JSON.stringify(n)); } catch (e) { } },
  // cars = [{ i, name, team }], me = 내 차 번호, pteam = 내 팀(목록에 내 차가 없을 때)
  find(cars, me, pteam) {
    const mine = cars.find(c => c.i === me), t = mine ? mine.team : pteam, rest = cars.filter(c => c.i !== me), nm = MATE.names().filter(n => !mine || n !== mine.name);
    const same = t == null || t < 0 ? [] : rest.filter(c => c.team === t), ok = ![41, 104, 255, 65535].includes(t) || same.length === 1;
    return ok && same.length ? same : rest.filter(c => nm.includes(c.name));   // 팀으로 못 찾을 때만 방에 함께 있던 이름으로
  },
  // 방에 함께 있는 드라이버도 팀메이트로 기억한다
  fromState(j) { const tm = (j && j.team || []).filter(e => e && e.id && e.id !== 'demoD2'); if (tm.length > 1) MATE.learn(tm.map(e => e.sum && e.sum.car && e.sum.car.name)); },
  // ---- 기준으로 쓸 받은 랩을 트랙마다 기억한다
  refs() { try { return JSON.parse(localStorage.getItem('tr.ref')) || {}; } catch (e) { return {}; } },
  setRef(track, file) { const r = MATE.refs(); if (file) r[track] = file; else delete r[track]; try { localStorage.setItem('tr.ref', JSON.stringify(r)); } catch (e) { } },
  // ---- 4.84 사람 이름과 게임 AI
  // 그랑프리에서는 게임이 내 차의 이름을 본인 ID 가 아니라 고른 선수 이름(LECLERC 등)으로 보낸다. 화면에서는 본인 ID 로 보여 주고 선수 이름은 dn 에 남긴다.
  // 저장된 파일은 바꾸지 않는다. 랩 목록 · 랩 파일 · 세션 기록을 읽을 때 모두 이 규칙으로 이름을 맞춘다 (한쪽만 바꾸면 세션 기록과 랩이 서로 짝을 찾지 못한다)
  REAL: new Set('VERSTAPPEN HADJAR HAMILTON LECLERC RUSSELL ANTONELLI NORRIS PIASTRI ALONSO STROLL GASLY COLAPINTO DOOHAN OCON BEARMAN HULKENBERG HÜLKENBERG BORTOLETO TSUNODA LAWSON LINDBLAD ALBON SAINZ PEREZ PÉREZ BOTTAS MAGNUSSEN ZHOU RICCIARDO SARGEANT'.split(' ')),
  // me = 본인 ID(프로그램 창의 드라이버명), gid = 게임이 내 랩에 적은 ID, rx = 이름을 고친 세션, ov = 사람(1) · AI(2) 로 고친 차, rs · rxs = 받은 세션과 그 보낸 사람 (목록을 읽으며 채운다)
  who: { me: '', gid: '', rx: {}, ov: {}, rs: {}, rxs: {}, ok: false },
  async whoLoad() {
    const w = MATE.who, far = !!window.TR_MATE; let s = null, l = {}; if (location.protocol !== 'file:') try { const r = await fetch('/api/who', { cache: 'no-store' }); if (r.ok) s = await r.json(); } catch (e) { }
    if (!far) try { l = JSON.parse(localStorage.getItem('tr.who')) || {}; } catch (e) { }
    const a = s && s.who || {}; w.ok = !!s; w.me = s && s.me || ''; w.rx = Object.assign({}, a.rx, l.rx); w.ov = Object.assign({}, a.ov, l.ov);
    if (s && !far && (l.rx || l.ov)) { try { localStorage.removeItem('tr.who'); } catch (e) { } if (l.rx) await MATE.whoSave('rx', l.rx); if (l.ov) await MATE.whoSave('ov', l.ov); }   // 프로그램이 예전 버전일 때 브라우저에 적어 둔 것을 옮긴다
  },
  async whoSave(part, o) {   // o = { 열쇠: 값 }. 빈 값은 지운다
    const w = MATE.who[part]; for (const k in o) if (o[k]) w[k] = o[k]; else delete w[k]; let ok = false;
    try { const r = await fetch('/api/who', { method: 'POST', headers: { 'X-TeamRadio': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ [part]: o }) }); ok = r.ok && !!(await r.json()).ok; } catch (e) { }
    if (!ok) try { const l = JSON.parse(localStorage.getItem('tr.who')) || {}; l[part] = Object.assign(l[part] || {}, o); localStorage.setItem('tr.who', JSON.stringify(l)); } catch (e) { }
  },
  same: (a, b) => !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase(),
  anon: n => n === 'Player' || /^CAR \d+$/.test(n || ''),   // 게임이 이름을 가린 사람
  // 게임이 내 랩에 가장 많이 적은 ID. 목록을 읽은 뒤 이름을 맞추기 전에 부른다
  gidFrom(list) { MATE.who.nms = [...new Set(list.filter(m => !m.ai && m.driver && !MATE.REAL.has(m.driver) && !MATE.anon(m.driver)).map(m => m.driver))].sort((a, b) => b.length - a.length); const c = {}; for (const m of list) if (m.isPlayer && !m.rx && !m.by && m.driver && !MATE.REAL.has(m.driver) && !MATE.anon(m.driver) && !MATE.tag(m)) c[m.driver] = (c[m.driver] || 0) + 1; MATE.who.gid = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || ''; },
  // 게임 AI 가 달린 랩인가: 직접 고친 것 → 저장된 표시(4.84부터) → 추정. 게임은 온라인에서 다른 사람의 셋업을 가리고 AI 의 셋업은 보내므로, 남의 셋업이 보이면 AI 다
  isAi(m) { const o = MATE.who.ov[m.session + '|' + m.carIdx]; if (o) return +o === 2; if (m.isPlayer || m.rxMe) return false; if (m.ai != null) return m.ai === true || m.ai === 1; return Array.isArray(m.su) || MATE.REAL.has(m.n0 || m.driver); },
  idOf(m) {
    const w = MATE.who, n = m.driver, fix = w.rx[m.session], me = w.me || w.gid || m.id;
    if (m.isPlayer && !m.rx) return fix || m.by || (me && (!n || MATE.REAL.has(n) || MATE.anon(n) || MATE.same(n, w.gid) || MATE.same(n, me)) ? me : n);
    if (m.rxMe) return fix || m.id || MATE.tagId(MATE.tag(m)) || n;
    return n === 'Player' ? 'Player #' + m.carIdx : n;
  },
  // 데모 레이스의 랩인가 (4.87). 데모의 세션 번호는 그때의 시각이다. 데모의 차는 실제 트랙이 아니라 지어낸 길을 달리므로 실제 랩과 나란히 놓지 않는다
  isDemo(m) { const u = String(m.uid || ''); return /^6[345]\d{16}$/.test(u) && Math.abs((+u - 621355968e9) / 1e4 - Date.parse(String(m.date || '').replace(' ', 'T'))) < 1728e5; },
  // 실제로 달린 랩이 하나라도 있으면 데모 랩은 뺀다 (데모만 있으면 구경할 수 있게 그대로 둔다)
  real(list) { const r = list.filter(m => !MATE.isDemo(m)); return r.length ? r : list; },
  // 같은 사람끼리 묶는 열쇠. 이름이 가려진 사람은 세션과 차 번호로 나눈다
  pkey(m) { const w = MATE.who; return !m.ai && (MATE.same(m.driver, w.me) || MATE.same(m.driver, w.gid)) ? 'me' : m.ai || MATE.anon(m.n0 || m.driver) && !m.rxMe ? m.session + '|' + m.carIdx : 'p|' + String(m.driver).toLowerCase(); },
  // 폴더 이름 끝의 「ID_qualifying」 「ID_27_604」 같은 꼬리표는 아는 ID 가 있으면 그 ID 로 적는다 (4.88)
  tagId(t) { const p = n => n.replace(/[^\p{L}\p{N}_-]/gu, '_'); return t && (MATE.who.nms || []).find(n => t === p(n) || t.startsWith(p(n) + '_') && /^(_(\d+|q\d?|quali(fying)?|race|sprint|practice|f?p\d?|tt|time_?trial|lap|best|퀄리(파잉)?|레이스|결승|연습))+$/i.test(t.slice(p(n).length))) || t; },
  // 폴더에 직접 넣은 받은 세션(이름 끝에 보낸 사람이 붙음)도 받은 기록으로 표시한다
  tag(m) { const q = String(m.session || '').match(/^\d{8}_\d{4}_(.*)$/); if (!q) return ''; const base = (m.track + '_' + m.sessionType).replace(/[^\p{L}\p{N}_-]/gu, '_'); return q[1].startsWith(base + '_') ? q[1].slice(base.length + 1) : ''; },
  // ---- 읽은 기록의 형식을 맞춘다 (4.88): 이름 · 날짜 · 트랙은 글, 나머지는 숫자
  NAM: new Set(['driver', 'name', 'id', 'me', 'n0', 'dn', 'by', 'file', 'session']), TXT: new Set(['uid', 'date', 'track', 'sessionType', 'team', 'weather', 'kind', 'type', 'tdrop', 'mode', 'src', 'resultText', 'totalTime']),
  form(o, k) {
    if (typeof o === 'number' || typeof o === 'boolean' || o == null) return o;
    if (typeof o === 'string') return k === 'ty' || k === 'tyre' ? (/^[A-Z]{1,2}$/.test(o) ? o : '') : MATE.NAM.has(k) ? o : MATE.TXT.has(k) ? o.replace(/[<>&"'`]/g, '') : +o || 0;
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) if (typeof o[i] !== 'number') o[i] = MATE.form(o[i], k); return o; }
    for (const q of Object.keys(o)) { const v = o[q]; if (typeof v !== 'number') o[q] = MATE.form(v, q); } return o;
  },
  norm(m) {
    MATE.form(m); if (m.nz) return m; m.nz = 1; const w = MATE.who; if (!m.rx && MATE.tag(m)) { m.rx = 1; if (m.isPlayer) { m.rxMe = true; m.isPlayer = false; } }
    m.ai = MATE.isAi(m); const n = m.driver, id = MATE.idOf(m); if (id !== n) { m.n0 = n; m.driver = id; if (MATE.REAL.has(n)) m.dn = n; }
    if (m.rx) w.rxs[m.session] = 1; if (m.rxMe || m.by) w.rs[m.session] = id; return m;
  },
  // 예전 세션 기록에는 끝까지 달린 온라인 레이스의 마지막 랩이 빠져 있다 (4.85 에서 고침). 저장된 랩이 있으면 그것으로 채운다
  fill(j, folder, index) {
    if (!j || !Array.isArray(j.cars) || !index || !index.length || !/^Race/.test(j.sessionType || '') || j.fill) return j; j.fill = 1; const by = {}; for (const m of index) if (m.session === folder && !m.approxTime && m.lapTimeMs > 0) (by[m.carIdx] = by[m.carIdx] || []).push(m);
    for (const c of j.cars) { const L = c.laps || [], p = L[L.length - 1], m = p && (by[c.idx] || []).find(q => q.lap === p.n + 1); if (!m) continue;
      L.push({ n: m.lap, ms: m.lapTimeMs, s1: m.s1, s2: m.s2, s3: m.s3, valid: m.valid !== false, pit: false, tyre: m.ty || p.tyre, age: m.ta, w: Array.isArray(m.wr) ? m.wr.reduce((a, v) => a + v, 0) / m.wr.length : null, wr: m.wr, fuel: m.fu, pos: (c.fin ? c.fin.rs : c.result) === 3 ? (c.fin && c.fin.pos) || c.pos : undefined, add: 1 }); }
    return j;
  },
  // 4.62 이전에 UDP 형식 2025 로 저장된 26시즌 세션에는 팀이 「Team 228」처럼 번호로 남아 있다. 이름으로 바꾼다 (4.88)
  T26: ['Mercedes', 'Ferrari', 'Red Bull', 'Williams', 'Aston Martin', 'Alpine', 'RB', 'Haas', 'McLaren', 'Audi', 'Cadillac'],
  // 세션 기록(session.json)의 차 이름도 같은 규칙으로. 받은 세션에서는 보낸 사람의 차를 「내 차」로 보지 않는다
  sess(j, folder) {
    if (!j || !Array.isArray(j.cars)) return j; MATE.form(j); if (j.nz) return j; j.nz = 1; for (const c of j.cars) { const t = /^Team (22\d|230)$/.exec(c.team || ''); if (t) c.team = MATE.T26[t[1] - 220]; } const w = MATE.who, b = { session: folder, track: j.track, sessionType: j.sessionType }, rx = !!(MATE.tag(b) || w.rxs[folder]);
    for (const c of j.cars) {
      const own = !!c.isPlayer, m = Object.assign({}, b, { driver: c.name, carIdx: c.idx, isPlayer: own && !rx, rx: rx ? 1 : 0, rxMe: own && rx, ai: c.ai, id: own ? j.me : '', by: own && !rx ? w.rs[folder] : '' }), id = own && rx && w.rs[folder] || MATE.idOf(m);
      c.ai = MATE.isAi(m); if (own && rx) { c.isPlayer = false; c.rxMe = true; } if (id !== c.name) { c.n0 = c.name; c.name = id; if (MATE.REAL.has(c.n0)) c.dn = c.n0; }
    }
    return j;
  },
  // 화면에서 쓰던 이름을 저장된 그대로 되돌린 랩 정보 (다른 사람에게 보낼 랩 파일에 쓴다). 내 랩이면 본인 ID 를 함께 적는다
  raw(m) { const o = Object.assign({}, m), me = MATE.who.me || MATE.who.gid; if (o.n0 != null) o.driver = o.n0; if ((m.isPlayer && !m.rx || m.rxMe) && !o.id && !MATE.REAL.has(m.driver)) o.id = m.by || (m.rxMe ? m.driver : me) || undefined; o.ai = m.ai ? 1 : 0; for (const k of ['nz', 'n0', 'dn', 'by']) delete o[k]; return o; },
  // 받은 기록을 세션별로: [{ key, who, track, date, laps(빠른 순) }]
  groups(index) {
    const g = new Map(); for (const m of index) if (m.rx && !m.ai && m.lapTimeMs > 0) { if (!g.has(m.session)) g.set(m.session, []); g.get(m.session).push(m); }
    return [...g.entries()].map(([key, a]) => { const own = a.filter(m => m.rxMe), l = (own.length ? own : a).slice().sort((x, y) => (y.valid - x.valid) || x.lapTimeMs - y.lapTimeMs); return { key, who: l[0].rxMe ? l[0].driver : MATE.tag(l[0]) || l[0].driver, track: l[0].track, type: l[0].sessionType, date: l[0].date || '', laps: l }; }).sort((x, y) => y.date.localeCompare(x.date));
  },
  fmt(ms) { const m = Math.floor(ms / 60000), s = ms % 60000 / 1000; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); },
  options(index, track, none) {
    const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), g = MATE.groups(index).filter(x => !track || x.track === track);
    return { n: g.length, html: '<option value="">' + (g.length ? none : '받은 기록이 없습니다') + '</option>' + g.map(x => `<optgroup label="${e(x.who + ' · ' + x.track.replace(/_/g, ' ') + ' · ' + x.type.replace(/_/g, ' ') + ' · ' + x.date.slice(5, 16))}">` + x.laps.slice(0, 40).map((m, k) => `<option value="${e(m.file)}">${e(m.driver)} · L${m.lap} · ${MATE.fmt(m.lapTimeMs)}${k === 0 && m.valid ? ' · 가장 빠름' : ''}${m.valid ? '' : ' (무효)'}</option>`).join('') + '</optgroup>').join('') };
  },
  // 파일(.json · .zip)을 불러와 저장한다. 답: { laps: [메타], err: [문장] }
  async load(files) {
    const laps = [], err = [], memOnly = !!window.TR_MATE || location.protocol === 'file:';
    const send = async (body, from) => { const r = await fetch('/import' + (from ? '?from=' + encodeURIComponent(from) : ''), { method: 'POST', headers: { 'X-TeamRadio': '1', 'Content-Type': 'application/octet-stream' }, body }); if (!r.ok) throw new Error('파일이 너무 크거나 프로그램이 받지 못했습니다'); return r.json(); };
    for (const f of files) {
      try {
        const h = new Uint8Array(await f.slice(0, 2).arrayBuffer());
        if (h[0] === 0x50 && h[1] === 0x4b) { if (memOnly) throw new Error('세션 zip 은 TeamRadio 가 켜진 PC의 자기 화면에서 불러오세요'); const j = await send(f); if (!j.ok) throw new Error(j.error || '세션 zip 은 TeamRadio 가 켜진 PC의 자기 화면에서 불러오세요. 방에 엔지니어로 들어가 있으면 방에서 나온 뒤에 불러올 수 있습니다'); { const o = j.laps.filter(m => !MATE.isDemo(m)); if (!o.length && j.laps.length) throw new Error('데모 레이스의 랩이라 비교에 쓸 수 없습니다'); laps.push(...o); } continue; }
        let txt; if (h[0] === 0x1f && h[1] === 0x8b) txt = await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text(); else txt = await f.text();
        let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('TeamRadio 랩 파일이 아닙니다'); }
        const arr = Array.isArray(j.teamradioLaps) ? j.teamradioLaps : [j]; if (!arr.length || arr.some(l => !l || !l.meta || !Array.isArray(l.d) || !Array.isArray(l.t) || !(l.meta.lapTimeMs > 0))) throw new Error('TeamRadio 랩 파일이 아닙니다'); arr.forEach(l => { MATE.form(l); delete l.meta.nz; });
        if (arr.every(l => MATE.isDemo(l.meta))) throw new Error('데모 레이스의 랩이라 비교에 쓸 수 없습니다');   // 4.87
        const own = arr.find(l => l.meta.isPlayer || l.meta.rxMe) || arr[0], from = own.meta.id || MATE.tag(own.meta) || own.meta.driver;
        for (const [i, l] of arr.entries()) {
          let r = null; if (!memOnly) { const { meta, ...rest } = l; r = await send(JSON.stringify(Object.assign({ v: 1, meta }, rest)), from); if (!r.ok && !r.mem) throw new Error(r.error); }
          if (r && r.ok) laps.push(...r.laps);
          else { const m = l.meta; if (m.isPlayer) m.rxMe = true; m.isPlayer = false; m.rx = 1; m.date = m.date || ''; m.file = 'import:' + f.name + (arr.length > 1 ? '#' + (i + 1) : ''); m.session = '가져온 랩 · ' + from; MATE.mem.set(m.file, l); laps.push(m); }
        }
      } catch (e) { err.push(f.name + ': ' + (e.message || '불러오지 못했습니다')); }
    }
    MATE.learn(laps.filter(m => m.rxMe).map(m => m.id || MATE.tag(m) || m.driver));
    return { laps, err };
  },
  best(laps) { const o = laps.filter(m => m.rxMe), a = o.length ? o : laps; return a.slice().sort((x, y) => (y.valid - x.valid) || x.lapTimeMs - y.lapTimeMs)[0] || null; },
  drop(fn) {   // 파일을 화면에 끌어다 놓아도 불러온다
    addEventListener('dragover', e => { if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes('Files')) e.preventDefault(); });
    addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files; if (!f || !f.length) return; e.preventDefault(); fn([...f]); });
  }
};
// ---- 랩 시계와 랩의 양 끝 (4.88)
// 온라인으로 함께 달린 차는 랩 시계와 위치가 서로 어긋나 온다: 보통 0.08초, 세션에 따라 0.2초까지. 어떤 랩은 섹터 1 동안 0.3초 늦다가 섹터 선에서 따라잡는다.
// 그대로 두면 출발선을 지나자마자 그만큼 이기거나 진 것으로 나오고 결승선에서 되돌아온다. 출발선 · 섹터 선 · 결승선에서 어긋난 만큼 시계를 옮긴다. 시계가 맞는 차(기록한 사람의 차 · AI)는 손대지 않는다
// 확인: 사고 기록에는 모든 차의 자리가 같은 순간에 적혀 있다. 세 레이스의 사고 158건으로 재면 차끼리 0.05초 넘게 어긋난 점이 2 % · 50 % · 21 % → 0.1 % · 3 % · 0.3 % 로 줄었다 (1랩은 0 %)
// 기록이 비어 있는 출발선 ~ 첫 기록(보통 8 m)과 마지막 기록 ~ 결승선은 달리던 방향으로 이어 붙인다. 전에는 그동안 차가 멈춰 있었다
// 트랙마다 섹터 선이 있는 자리 (출발선에서 m). 내 차와 AI 차가 선을 지난 자리로 쟀다
const SECL = { Melbourne: [1756, 3179], Shanghai: [1418, 2985], Suzuka: [2225, 4690], Sakhir: [1799, 4001], Jeddah: [2109, 4174], Miami: [1816, 3685], Imola: [1800, 3389], Monaco: [1060, 2470], Catalunya: [1624, 3409], Montreal: [1100, 2499], Austria: [1204, 2935], Silverstone: [1813, 4294], Spa: [2323, 5064], Hungaroring: [1690, 3245], Zandvoort: [1489, 2966], Monza: [1898, 3727], Madrid: [1805, 3856], Baku: [2033, 4082], Singapore: [1655, 3476], Texas: [1660, 3923], Mexico: [2037, 3592], Brazil: [1212, 3158], Las_Vegas: [1704, 3377], Losail: [2109, 3677], Abu_Dhabi: [1211, 3537] };
const LAPQ = { Las_Vegas: [10, -30], Spa: [8, -44], Suzuka: [2, 31] };   // 계시선이 트랙 길이 값과 조금 다른 트랙: 시계가 맞는 차에서도 나오는 차이(ms)
// 저장된 시각은 많게는 절반이 게임 화면 한 장(1/60초)만큼 앞뒤로 어긋나 있다. 시속 300 km 에서 1.4 m 라 3D 의 차가 앞뒤로 떨리고, 코너마다 잰 시간에도 0.02초쯤의 흔들림이 섞인다.
// 지나온 길의 길이 ÷ 속도로 시각을 쌓고, 기록된 시각과의 차이는 앞뒤 0.5초로 고르게 한다. 자리는 그대로 두고 시각만 바꾼다
// 확인: 세 레이스의 차 27대에서 떨림이 0.6 m → 0.01 m, 한 장보다 느린 어긋남은 대부분 0.01초 안쪽. 트랙 거리로 쌓으면 헤어핀에서 길이가 달라 0.1초 넘게 밀리므로 실제로 지나온 길로 잰다
function lapCalm(lap, a0, a1) {   // a0 · a1 = 첫 기록과 마지막 기록의 시각 (출발선 · 결승선에서 잰 값, 모르면 없음)
  const t = lap.t, d = lap.d, n = t && d ? d.length : 0, x = lap.x, z = lap.z, sp = lap.spd, xy = x && z && x.length === n && z.length === n; if (n < 100 || t.length !== n) return lap;
  const P = new Float64Array(n), C = new Float64Array(n), e = new Float64Array(n), has = sp && sp.length === n && sp.some(v => v > 20); for (let i = 1; i < n; i++) { const a = Math.max(0, d[i] - d[i - 1]), q = xy ? Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : a; P[i] = P[i - 1] + (q < a * 3 + 3 ? q : a); }
  const V = has ? i => sp[i] : i => { const a = Math.max(0, i - 8), b = Math.min(n - 1, i + 8); return (P[b] - P[a]) / Math.max(1, t[b] - t[a]) * 3600; };
  for (let i = 1; i < n; i++) { const u = (V(i) + V(i - 1)) / 2, g = t[i] - t[i - 1], m = P[i] - P[i - 1]; C[i] = C[i - 1] + Math.max(0.2, u > 30 && g < 400 && m - u * g / 3600 < 4.5 ? m / u * 3600 : g); }   // 거의 멈춘 차, 기록이 비어 있는 칸, 정말로 앞으로 순간 이동한 칸(핑 · 렉)은 저장된 시각 그대로
  for (let i = 0; i < n; i++) e[i] = t[i] - C[i]; const box = (a, w) => { const p = new Float64Array(n + 1), o = new Float64Array(n); for (let i = 0; i < n; i++) p[i + 1] = p[i] + a[i]; for (let i = 0; i < n; i++) { const l = Math.max(0, i - w), h = Math.min(n, i + w + 1); o[i] = (p[h] - p[l]) / (h - l); } return o; };
  const s = box(box(e, 8), 6), fit = (v, i) => v != null && Math.abs(v - C[i] - s[i]) < 80 ? v - C[i] - s[i] : 0, q0 = fit(a0, 0), q1 = fit(a1, n - 1), o = new Array(n);
  for (let i = 0; i < n; i++) o[i] = Math.round(Math.max(i ? o[i - 1] + 0.1 : 0, C[i] + s[i] + q0 * Math.max(0, 1 - i / 40) + q1 * Math.max(0, 1 - (n - 1 - i) / 40)) * 10) / 10; lap.t = o; return lap;
}
function lapClock(lap, raw) {   // raw = 한 장 어긋남은 그대로 둔다 (사고 찾기는 이 시각으로 맞춰 놓았다)
  const m = lap && lap.meta, t = lap && lap.t, d = lap && lap.d, n = d && t ? d.length : 0, L = m && m.trackLength, T = m && m.lapTimeMs;
  if (!m || lap.__clk || !(L > 1000) || !(T > 20000) || n < 100 || t.length !== n) return lap; lap.__clk = 1;
  const X = lap.x, Z = lap.z, xy = X && Z && X.length === n && Z.length === n, r1 = v => Math.round(v * 10) / 10, XYZ = ['x', 'y', 'z'];
  // 랩의 첫 기록은 거리가 0 인데 자리는 선보다 몇 m 앞인 차가 있다. 그대로 이으면 결승선에서 차가 뒤로 갔다가 튀어 나간다 → 선 위로 옮긴다
  if (xy) { const p = Math.hypot(X[1] - X[0], Z[1] - Z[0]), e = Math.max(0, d[1] - d[0]); if (p > e + 3 && p < 60) for (const k of XYZ) if (lap[k] && lap[k].length === n) lap[k][0] = r1(lap[k][1] + (lap[k][0] - lap[k][1]) * e / p); }
  if (!(d[0] > -2 && d[0] < 80 && L - d[n - 1] > -12 && L - d[n - 1] < 80)) return raw ? lap : lapCalm(lap);
  const sp = lap.spd || [], V = i => { if (sp[i] > 20) return sp[i] + 0.5; const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4); return Math.max(8, (d[b] - d[a]) / Math.max(1, t[b] - t[a]) * 3600); };   // 속도는 소수점 아래가 잘려 저장된다
  const run = (i, j) => (d[j] - d[i]) / ((V(i) + V(j)) / 2) * 3600, med = v => { const s = v.slice().sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }, g = LAPQ[m.track] || [0, 0], rest = (L - d[n - 1]) / V(n - 1) * 3600;
  const own = m.isPlayer || m.rxMe, st = V(0) < 60 || m.lap === 1 && /^Race/.test(m.sessionType || '');   // st = 그리드에서 출발한 랩: 선을 지나기 전부터 시계가 돌고 있다
  let sh = null, okB = false;
  if (!own) {   // 기록한 사람의 차는 시계가 정확하다
    const A = [], B = []; let c = d[0] / V(0) * 3600; for (let i = 0; i < n && d[i] <= d[0] + 250; i++) { if (i) c += run(i - 1, i); A.push(c - t[i]); }
    c = rest; for (let i = n - 1; i >= 0 && d[i] >= d[n - 1] - 250; i--) { if (i < n - 1) c += run(i, i + 1); B.push(T - c - t[i]); }
    let a = med(A) - g[0], b = med(B) - g[1]; const okA = !st && V(0) > 100 && a > -300 && a < (V(0) > 150 ? 2500 : 900); okB = V(n - 1) > 100 && Math.abs(b) < 400; if (!okA) a = b; if (!okB) b = a;   // 멈춰서 출발한 랩 · 피트로 들어간 랩은 그쪽 끝에서 잴 수 없다
    // C = 달린 시간(지나온 길 ÷ 속도), r = 기록된 시각 − C. 시계가 튄 자리에서 r 에 계단이 생긴다
    const C = new Float64Array(n), r = new Float64Array(n); r[0] = t[0]; for (let i = 1; i < n; i++) { const a = Math.max(0, d[i] - d[i - 1]), q = xy ? Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]) : a, p = q < a * 3 + 3 ? q : a, u = (V(i) + V(i - 1)) / 2; C[i] = C[i - 1] + (u > 60 ? p / u * 3600 : Math.max(0.2, t[i] - t[i - 1])); r[i] = t[i] - C[i]; }
    // 게임은 섹터 선을 지날 때마다 시계를 공식 기록에 다시 맞추므로 늦은 정도가 섹터마다 다르다. 섹터 선을 지난 시각을 공식 섹터 기록과 견줘 섹터마다 잰다
    const at = x => { let k = 1; while (k < n - 1 && d[k] < x) k++; return k; }, tAt = x => { const k = at(x), f = Math.max(0, Math.min(1, (x - d[k - 1]) / Math.max(0.1, d[k] - d[k - 1]))), c = C[k - 1] + (C[k] - C[k - 1]) * f, v = Math.abs(r[k] - r[k - 1]) > 60 ? c + r[k - 1] : t[k - 1] + (t[k] - t[k - 1]) * f, w = c + med(Array.from(r.subarray(Math.max(0, k - 6), Math.min(n, k + 6)))); return Math.abs(w - v) < 30 ? w : v; };
    const ln = SECL[m.track], near = (v, x) => Math.abs(v - x) < 45, both = m.s1 > 0 && m.s2 > 0; let P = null; if (both && ln) { const e1 = m.s1 - tAt(ln[0]), e2 = m.s1 + m.s2 - tAt(ln[1]); if (Math.abs(e1) < 1200 && Math.abs(e2) < 1200) P = [ln[0], ln[1], e1, e2]; }
    const line = !!P;
    if ((okA || okB) && (Math.abs(a) >= 25 || Math.abs(b) >= 25) || line && !(near(P[2], 0) && near(P[3], 0))) {
      // 계단 찾기: D = 그 칸을 사이에 둔 앞뒤 0.3초의 차이. 답은 [[칸, 크기], …]. 크기의 합이 섹터 앞뒤의 차이 w 와 맞을 때만 쓴다
      const w6 = new Float64Array(6), M = new Float64Array(n), D = new Float64Array(n); for (let i = 0; i < n - 5; i++) { for (let k = 0; k < 6; k++) { const v = r[i + k]; let q = k; while (q > 0 && w6[q - 1] > v) { w6[q] = w6[q - 1]; q--; } w6[q] = v; } M[i] = (w6[2] + w6[3]) / 2; } for (let i = 6; i < n - 5; i++) D[i] = M[i] - M[i - 6];
      const find = (i0, i1, f) => { const out = [], hi = Math.min(n - 7, i1); for (let i = Math.max(7, i0); i < hi; i++) { if (!f(D[i])) continue; const sg = Math.sign(D[i]); let q = i; for (; i < hi && D[i] * sg > 0 && f(D[i]); i++) if (D[i] * sg > D[q] * sg) q = i; i--; let z = q, gg = -1e9; for (let y = Math.max(1, q - 4); y < Math.min(n, q + 5); y++) { const x = (r[y] - r[y - 1]) * sg; if (x > gg) { gg = x; z = y; } } out.push([z, D[q]]); } return out; };
      const sum = q => q.reduce((x, y) => x + y[1], 0), big = v => v >= 60 || v <= -60, steps = (i0, i1, w) => { const aw = Math.abs(w), sg = Math.sign(w), lim = Math.max(25, 0.3 * aw); let best = [], e = Math.max(40, 0.3 * aw); for (const T of [200, 130, 90, 60]) { const q = find(i0 - 1, i1 + 1, v => v >= T || v <= -T), x = Math.abs(sum(q) - w); if (q.length && x < e - 1) { e = x; best = q; } } if (best.length || aw < 45) return best; const q = find(i0 - 1, i1 + 1, v => v * sg > lim); return q.length && Math.abs(sum(q) - w) <= 0.5 * aw ? q : []; };
      if (!P) { let k = 0; const x1 = both ? m.s1 : T / 3, x2 = both ? m.s1 + m.s2 : T * 2 / 3; while (k < n - 1 && t[k] + a < x1) k++; const S1 = d[k]; while (k < n - 1 && t[k] + b < x2) k++; const S2 = d[k], far = !near(a, b), on = x => steps(at(x) - 1, at(x) + 24, a - b).length > 0; P = [S1, S2, a, far && on(S2) && !on(S1) ? a : b]; if (!far) P[2] = (a * 2 + b) / 3; }
      // 끝에서 잴 수 없는 섹터는 섹터 선에서 잰 값에서 거꾸로 센다. 시계는 선 몇 m 앞(보이는 자리가 조금 늦다)에서 다시 맞춰지므로 그 앞은 그만큼 다르다
      const b1 = okA ? a : P[2] + (line ? sum(find(at(P[0] - 120), at(P[0]) + 1, big).filter(y => y[0] < at(P[0]))) : 0), e3 = okB ? b : P[3] - (line ? sum(find(at(P[1]) - 1, at(P[1] + 120), big).filter(y => y[0] >= at(P[1]))) : 0);
      const KN = [0, P[0], P[1], L], EE = [b1, P[2], P[3], e3], ix = [0, d[0] >= P[0] ? 0 : at(P[0]), at(P[1]), n]; sh = new Float64Array(n);
      for (let k = 0; k < 3; k++) { const u = EE[k], q = steps(ix[k], Math.min(ix[k + 1], n - 1), u - EE[k + 1]), rem = EE[k + 1] - u + sum(q); for (let i = ix[k]; i < ix[k + 1]; i++) { let s = u; for (const [z, y] of q) if (i >= z) s -= y; sh[i] = s + rem * Math.max(0, Math.min(1, (d[i] - KN[k]) / Math.max(1, KN[k + 1] - KN[k]))); } }
      lap.__sh = EE.map(v => Math.round(v));
    }
  }
  if (sh) {
    const o = new Array(n); for (let i = 0; i < n; i++) o[i] = t[i] + sh[i];
    if (okB) { const e = Math.max(-60, Math.min(60, T - g[1] - o[n - 1] - rest)); for (let i = 0; i < n; i++) if (d[i] > L - 300) o[i] += e * (d[i] - L + 300) / 300; }
    // 시계가 뒤로 튄 곳에서 시간이 멈추거나 되돌아가지 않게, 어긋난 만큼을 앞뒤 기록에 나눈다 (한 칸에 적어도 달린 시간의 절반)
    const q = [], lo = [0]; for (let i = 1; i < n; i++) lo[i] = lo[i - 1] + Math.max(0, Math.min(25, run(i - 1, i) * 0.5));
    for (let i = 0; i < n; i++) { let v = o[i] - lo[i], w = 1; while (q.length && q[q.length - 1][0] > v) { const z = q.pop(); v = (v * w + z[0] * z[1]) / (w + z[1]); w += z[1]; } q.push([v, w]); }
    const q0 = st ? 0 : Math.max(0, d[0] / V(0) * 1800), q1 = T - Math.max(0, rest * 0.5) - lo[n - 1];   // 출발선과 결승선 앞뒤의 한 칸도 남긴다
    for (let i = 0, k = 0; k < q.length; k++) for (let z = 0; z < q[k][1]; z++, i++) o[i] = Math.round(Math.max(q0, Math.min(q1, q[k][0])) * 10 + lo[i] * 10) / 10;
    lap.t = o; }
  if (!raw) lapCalm(lap, !st && V(0) > 100 ? d[0] / V(0) * 3600 : null, V(n - 1) > 100 ? T - rest : null);   // 양 끝은 선에서 시각이 0 과 공식 랩 타임이 되게 잇는다
  const K = Object.keys(lap).filter(k => k !== 'wp' && Array.isArray(lap[k]) && lap[k].length === n), gap = [d[0], L - d[n - 1]], end = (i, k, s) => { const f = s / Math.abs(d[k] - d[i]); return K.map(z => { const v = lap[z]; return XYZ.includes(z) ? r1(v[i] - (v[k] - v[i]) * f) : z === 'd' || z === 't' ? 0 : v[i]; }); };
  const vE = V(n - 1); let h = null, e = null; if (!st && gap[0] > 0.5 && lap.t[0] > 0.5) { let k = 1; while (k < n - 1 && d[k] - d[0] < Math.max(12, gap[0] * 0.8)) k++; h = end(0, k, gap[0]); } if (gap[1] > 0.5) { let k = n - 2; while (k > 0 && d[n - 1] - d[k] < Math.max(12, gap[1] * 0.8)) k--; e = end(n - 1, k, gap[1]); }
  if (gap[1] < 0) { let k = n - 1; while (k > 1 && d[k - 1] >= L) k--; const f = d[k] > d[k - 1] ? (L - d[k - 1]) / (d[k] - d[k - 1]) : 1; for (const z of K) { const v = lap[z]; v.length = k + 1; if (XYZ.includes(z)) v[k] = r1(v[k - 1] + (v[k] - v[k - 1]) * f); } lap.d[k] = L; lap.t[k] = T; }   // 선을 조금 지난 마지막 점은 선 위로 옮긴다: 끝의 시각이 공식 랩 타임과 같아진다
  K.forEach((z, i) => { if (h) lap[z].unshift(h[i]); if (e) lap[z].push(z === 'd' ? L : z === 't' ? T : e[i]); });
  const y = lap.t, E = y.length - 1; let w = y[E] = Math.min(T, y[E]); for (let i = E; i > 0; i--) { w -= Math.max(0.1, Math.min(25, (lap.d[i] - lap.d[i - 1]) / vE * 1800)); if (y[i - 1] <= w) break; y[i - 1] = r1(w); }   // 마지막 기록의 시각이 공식 랩 타임을 조금 넘은 랩: 결승선에서 시간이 되돌아가지 않게 한다
  return lap;
}
