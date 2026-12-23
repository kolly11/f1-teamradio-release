// 4.41 팀메이트 · 받은 기록: 랩 비교 분석 · 실시간 랩 비교 · 사고 분석이 함께 쓰는 부분
"use strict";
const MATE = {
  mem: new Map(),   // 이 PC에 저장할 수 없을 때(엔지니어 화면 등) 화면을 닫을 때까지만 쓰는 받은 랩
  // 같은 팀 번호라도 팀을 가려낼 수 없는 번호(내 팀 · 일반 차량)는 둘뿐일 때만 팀메이트로 본다
  names() { try { return JSON.parse(localStorage.getItem('tr.mateNames')) || []; } catch (e) { return []; } },
  // 게임 속 실제 선수 이름(LECLERC 처럼 모두 대문자)은 AI 와 겹치므로 기억하지 않는다
  learn(list) { const o = MATE.names(), n = [...new Set(o.concat(list.filter(x => x && !(x === x.toUpperCase() && !/\d|_/.test(x)))))].slice(-12); if (n.length !== o.length) try { localStorage.setItem('tr.mateNames', JSON.stringify(n)); } catch (e) { } },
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
  // 폴더에 직접 넣은 받은 세션(이름 끝에 보낸 사람이 붙음)도 받은 기록으로 표시한다
  tag(m) { const q = String(m.session || '').match(/^\d{8}_\d{4}_(.*)$/); if (!q) return ''; const base = (m.track + '_' + m.sessionType).replace(/[^\p{L}\p{N}_-]/gu, '_'); return q[1].startsWith(base + '_') ? q[1].slice(base.length + 1) : ''; },
  norm(m) { const t = m.rx ? '' : MATE.tag(m); if (t && !m.rx) { m.rx = 1; if (m.isPlayer) { m.rxMe = true; m.isPlayer = false; } } return m; },
  // 받은 기록을 세션별로: [{ key, who, track, date, laps(빠른 순) }]
  groups(index) {
    const g = new Map(); for (const m of index) if (m.rx && m.lapTimeMs > 0) { if (!g.has(m.session)) g.set(m.session, []); g.get(m.session).push(m); }
    return [...g.entries()].map(([key, a]) => { const own = a.filter(m => m.rxMe), l = (own.length ? own : a).slice().sort((x, y) => (y.valid - x.valid) || x.lapTimeMs - y.lapTimeMs); return { key, who: MATE.tag(l[0]) || l[0].driver, track: l[0].track, type: l[0].sessionType, date: l[0].date || '', laps: l }; }).sort((x, y) => y.date.localeCompare(x.date));
  },
  fmt(ms) { const m = Math.floor(ms / 60000), s = ms % 60000 / 1000; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); },
  options(index, track, none) {
    const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), g = MATE.groups(index).filter(x => !track || x.track === track);
    return { n: g.length, html: '<option value="">' + (g.length ? none : '받은 기록이 없습니다') + '</option>' + g.map(x => `<optgroup label="${e(x.who + ' · ' + x.track.replace(/_/g, ' ') + ' · ' + x.type.replace(/_/g, ' ') + ' · ' + x.date.slice(5, 16))}">` + x.laps.slice(0, 40).map((m, k) => `<option value="${e(m.file)}">${e(m.driver)} · ${window.TR_LANG === 'en' ? 'L' + m.lap : m.lap + '랩'} · ${MATE.fmt(m.lapTimeMs)}${k === 0 && m.valid ? ' · 가장 빠름' : ''}${m.valid ? '' : ' (무효)'}</option>`).join('') + '</optgroup>').join('') };
  },
  // 파일(.json · .zip)을 불러와 저장한다. 답: { laps: [메타], err: [문장] }
  async load(files) {
    const laps = [], err = [], memOnly = !!window.TR_MATE || location.protocol === 'file:';
    const send = async (body, from) => { const r = await fetch('/import' + (from ? '?from=' + encodeURIComponent(from) : ''), { method: 'POST', headers: { 'X-TeamRadio': '1', 'Content-Type': 'application/octet-stream' }, body }); if (!r.ok) throw new Error('파일이 너무 크거나 프로그램이 받지 못했습니다'); return r.json(); };
    for (const f of files) {
      try {
        const h = new Uint8Array(await f.slice(0, 2).arrayBuffer());
        if (h[0] === 0x50 && h[1] === 0x4b) { if (memOnly) throw new Error('세션 zip 은 TeamRadio 가 켜진 PC의 자기 화면에서 불러오세요'); const j = await send(f); if (!j.ok) throw new Error(j.error || '세션 zip 은 TeamRadio 가 켜진 PC의 자기 화면에서 불러오세요'); laps.push(...j.laps); continue; }
        let txt; if (h[0] === 0x1f && h[1] === 0x8b) txt = await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text(); else txt = await f.text();
        let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('TeamRadio 랩 파일이 아닙니다'); }
        const arr = Array.isArray(j.teamradioLaps) ? j.teamradioLaps : [j]; if (!arr.length || arr.some(l => !l || !l.meta || !Array.isArray(l.d) || !Array.isArray(l.t) || !(l.meta.lapTimeMs > 0))) throw new Error('TeamRadio 랩 파일이 아닙니다');
        const own = arr.find(l => l.meta.isPlayer || l.meta.rxMe) || arr[0], from = MATE.tag(own.meta) || own.meta.driver;
        for (const [i, l] of arr.entries()) {
          let r = null; if (!memOnly) { const { meta, ...rest } = l; r = await send(JSON.stringify(Object.assign({ v: 1, meta }, rest)), from); if (!r.ok && !r.mem) throw new Error(r.error); }
          if (r && r.ok) laps.push(...r.laps);
          else { const m = l.meta; if (m.isPlayer) m.rxMe = true; m.isPlayer = false; m.rx = 1; m.date = m.date || ''; m.file = 'import:' + f.name + (arr.length > 1 ? '#' + (i + 1) : ''); m.session = '가져온 랩 · ' + from; MATE.mem.set(m.file, l); laps.push(m); }
        }
      } catch (e) { err.push(f.name + ': ' + (e.message || '불러오지 못했습니다')); }
    }
    MATE.learn(laps.filter(m => m.rxMe).map(m => m.driver));
    return { laps, err };
  },
  best(laps) { const o = laps.filter(m => m.rxMe), a = o.length ? o : laps; return a.slice().sort((x, y) => (y.valid - x.valid) || x.lapTimeMs - y.lapTimeMs)[0] || null; },
  drop(fn) {   // 파일을 화면에 끌어다 놓아도 불러온다
    addEventListener('dragover', e => { if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes('Files')) e.preventDefault(); });
    addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files; if (!f || !f.length) return; e.preventDefault(); fn([...f]); });
  }
};
