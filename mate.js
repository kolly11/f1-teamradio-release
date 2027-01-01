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
  gidFrom(list) { const c = {}; for (const m of list) if (m.isPlayer && !m.rx && !m.by && m.driver && !MATE.REAL.has(m.driver) && !MATE.anon(m.driver) && !MATE.tag(m)) c[m.driver] = (c[m.driver] || 0) + 1; MATE.who.gid = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || ''; },
  // 게임 AI 가 달린 랩인가: 직접 고친 것 → 저장된 표시(4.84부터) → 추정. 게임은 온라인에서 다른 사람의 셋업을 가리고 AI 의 셋업은 보내므로, 남의 셋업이 보이면 AI 다
  isAi(m) { const o = MATE.who.ov[m.session + '|' + m.carIdx]; if (o) return +o === 2; if (m.isPlayer || m.rxMe) return false; if (m.ai != null) return m.ai === true || m.ai === 1; return Array.isArray(m.su) || MATE.REAL.has(m.n0 || m.driver); },
  idOf(m) {
    const w = MATE.who, n = m.driver, fix = w.rx[m.session], me = w.me || w.gid || m.id;
    if (m.isPlayer && !m.rx) return fix || m.by || (me && (!n || MATE.REAL.has(n) || MATE.anon(n) || MATE.same(n, w.gid) || MATE.same(n, me)) ? me : n);
    if (m.rxMe) return fix || m.id || MATE.tag(m) || n;
    return n === 'Player' ? 'Player #' + m.carIdx : n;
  },
  // 데모 레이스의 랩인가 (4.87). 데모의 세션 번호는 그때의 시각이다. 데모의 차는 실제 트랙이 아니라 지어낸 길을 달리므로 실제 랩과 나란히 놓지 않는다
  isDemo(m) { const u = String(m.uid || ''); return /^6[345]\d{16}$/.test(u) && Math.abs((+u - 621355968e9) / 1e4 - Date.parse(String(m.date || '').replace(' ', 'T'))) < 1728e5; },
  // 실제로 달린 랩이 하나라도 있으면 데모 랩은 뺀다 (데모만 있으면 구경할 수 있게 그대로 둔다)
  real(list) { const r = list.filter(m => !MATE.isDemo(m)); return r.length ? r : list; },
  // 같은 사람끼리 묶는 열쇠. 이름이 가려진 사람은 세션과 차 번호로 나눈다
  pkey(m) { const w = MATE.who; return !m.ai && (MATE.same(m.driver, w.me) || MATE.same(m.driver, w.gid)) ? 'me' : m.ai || MATE.anon(m.n0 || m.driver) && !m.rxMe ? m.session + '|' + m.carIdx : 'p|' + String(m.driver).toLowerCase(); },
  // 폴더에 직접 넣은 받은 세션(이름 끝에 보낸 사람이 붙음)도 받은 기록으로 표시한다
  tag(m) { const q = String(m.session || '').match(/^\d{8}_\d{4}_(.*)$/); if (!q) return ''; const base = (m.track + '_' + m.sessionType).replace(/[^\p{L}\p{N}_-]/gu, '_'); return q[1].startsWith(base + '_') ? q[1].slice(base.length + 1) : ''; },
  norm(m) {
    if (m.nz) return m; m.nz = 1; const w = MATE.who; if (!m.rx && MATE.tag(m)) { m.rx = 1; if (m.isPlayer) { m.rxMe = true; m.isPlayer = false; } }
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
  // 세션 기록(session.json)의 차 이름도 같은 규칙으로. 받은 세션에서는 보낸 사람의 차를 「내 차」로 보지 않는다
  sess(j, folder) {
    if (!j || !Array.isArray(j.cars) || j.nz) return j; j.nz = 1; const w = MATE.who, b = { session: folder, track: j.track, sessionType: j.sessionType }, rx = !!(MATE.tag(b) || w.rxs[folder]);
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
        if (h[0] === 0x50 && h[1] === 0x4b) { if (memOnly) throw new Error('세션 zip 은 TeamRadio 가 켜진 PC의 자기 화면에서 불러오세요'); const j = await send(f); if (!j.ok) throw new Error(j.error || '세션 zip 은 TeamRadio 가 켜진 PC의 자기 화면에서 불러오세요'); { const o = j.laps.filter(m => !MATE.isDemo(m)); if (!o.length && j.laps.length) throw new Error('데모 레이스의 랩이라 비교에 쓸 수 없습니다'); laps.push(...o); } continue; }
        let txt; if (h[0] === 0x1f && h[1] === 0x8b) txt = await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text(); else txt = await f.text();
        let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('TeamRadio 랩 파일이 아닙니다'); }
        const arr = Array.isArray(j.teamradioLaps) ? j.teamradioLaps : [j]; if (!arr.length || arr.some(l => !l || !l.meta || !Array.isArray(l.d) || !Array.isArray(l.t) || !(l.meta.lapTimeMs > 0))) throw new Error('TeamRadio 랩 파일이 아닙니다');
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
