/* TeamRadio 영어 표시 (4.18)
   화면의 문구는 한글 그대로 두고, 브라우저가 그리기 직전에 사전(i18n-en.js)으로 바꾼다.
   - 글자(텍스트 노드) · 설명 풍선(title) · 입력 칸 안내(placeholder) · 그림 위 글자(canvas) 모두 같은 함수로 번역
   - 규칙: ① 숫자를 # 로 바꾼 문구가 사전에 있으면 그대로 ② 없으면 긴 문구부터 부분 치환 (프로그램 쪽 Lang.cs 와 같음)
   - 언어는 이 브라우저에 따로 기억한다(localStorage tr.lang). 고른 적이 없으면 프로그램 창에서 고른 언어를 따른다 */
(function () {
  var q = new URLSearchParams(location.search).get('lang'), ls = null;
  try { ls = localStorage.getItem('tr.lang'); if (q === 'en' || q === 'ko') { localStorage.setItem('tr.lang', q); ls = q; } } catch (e) { }
  var lang = ls || window.TR_LANG_DEFAULT || 'ko';
  window.TR_LANG = lang;
  var KO = /[\uAC00-\uD7A3]/, NUM = /\d+(?:[.,:]\d+)*/g;
  var dict = null, exact = null, parts = null, cache = new Map();
  // 4.36: 「25초」 → 「25 s」 처럼 숫자가 든 항목은 그 숫자에만 쓴다. 번역 속 숫자가 원문과 똑같을 때만 다른 숫자에도 쓴다 (2.14초가 25 s 로 나오던 문제)
  function build() { var D = window.TR_EN || {}, der = new Map(); dict = new Map(); exact = new Map(); parts = [];
    for (var k in D) { var kk = k.trim().replace(/\s+/g, ' '), v = D[k]; if (!kk || v == null || !KO.test(kk)) continue; v = String(v).trim(); var a = kk.match(NUM), g = kk.replace(NUM, '#'); if (!a || v.indexOf('#') >= 0) dict.set(g, v); else { exact.set(kk, v); if (a.join(' ') === (v.match(NUM) || []).join(' ')) der.set(g, v.replace(NUM, '#')); } if (kk.length >= 2) parts.push([kk, v]); }
    der.forEach(function (v, k) { if (!dict.has(k)) dict.set(k, v); });
    parts.sort(function (a, b) { return b[0].length - a[0].length; }); }
  var isKo = function (c) { return c >= '\uAC00' && c <= '\uD7A3'; }, isW = function (c) { return /[A-Za-z0-9]/.test(c); };
  // 숫자에 붙는 한 글자 단위 등, 사전으로 못 바꾸는 짧은 조각
  var UNITS = [[/(\d)\s*랩/g, '$1 laps'], [/(\d)\s*초/g, '$1 s'], [/(\d)\s*분/g, '$1 min'], [/(\d+)\s*위/g, 'P$1'], [/(\d)\s*회/g, '$1×'], [/(\d)\s*[건개대]/g, '$1'], [/약\s*(?=\d)/g, '~'], [/비\s*(?=\d+\s*%)/g, 'Rain '],
    [/(T\d+)\s*뒤/g, 'after $1'], [/(T\d+)\s*앞/g, 'before $1'], [/\(방\)/g, '(room)'], [/\(갭\)/g, '(gap)'], [/\(초\)/g, '(s)'], [/\(랩\)/g, '(lap)'], [/(^|[^\uAC00-\uD7A3])나(?![\uAC00-\uD7A3])/g, '$1Me'], [/외\s*(?=\d)/g, '+'], [/([A-Za-z])\s*[을를은는이가]\s/g, '$1 '], [/(^|[^\uAC00-\uD7A3])앞(?![\uAC00-\uD7A3])/g, '$1Ahead'], [/(^|[^\uAC00-\uD7A3])뒤(?![\uAC00-\uD7A3])/g, '$1Behind'], [/(^|[^\uAC00-\uD7A3])팀(?![\uAC00-\uD7A3])/g, '$1Team'], [/(^|[^\uAC00-\uD7A3])선(?![\uAC00-\uD7A3])/g, '$1Line'], [/(^|[^\uAC00-\uD7A3])컷(?![\uAC00-\uD7A3])/g, '$1cut'], [/(^|[^\uAC00-\uD7A3])좌(?![\uAC00-\uD7A3])/g, '$1L'], [/(^|[^\uAC00-\uD7A3])우(?![\uAC00-\uD7A3])/g, '$1R']];
  function units(o) { for (var i = 0; i < UNITS.length; i++) o = o.replace(UNITS[i][0], UNITS[i][1]); return o; }
  function tr(s) {
    if (lang !== 'en' || typeof s !== 'string' || !KO.test(s)) return s;
    var hit = cache.get(s); if (hit !== undefined) return hit;
    if (!dict) build();
    var core = s.trim().replace(/\s+/g, ' '), lead = s.slice(0, s.length - s.trimStart().length), trail = s.slice(s.trimEnd().length), nums = [], key = core.replace(NUM, function (m) { nums.push(m); return '#'; }), out, v = exact.get(core);
    if (v !== undefined) out = v;
    else if ((v = dict.get(key)) !== undefined) { var i = 0; out = v.replace(/#/g, function () { return i < nums.length ? nums[i++] : '#'; }); }
    else { (window.__trP || (window.__trP = {}))[key] = 1; out = core;
      for (var p = 0; p < parts.length && KO.test(out); p++) { var k = parts[p][0], at = out.indexOf(k);
        while (at >= 0) { var end = at + k.length, ok = k.length > 2 || ((at === 0 || !isKo(out[at - 1])) && (end >= out.length || !isKo(out[end]))); if (ok && at > 0 && /[0-9]/.test(k[0]) && /[0-9.,:]/.test(out[at - 1])) ok = false;   // 「0.51랩」 속의 「1랩」은 다른 숫자의 일부
          if (ok) { var ins = parts[p][1]; if (at > 0 && isW(out[at - 1]) && ins && isW(ins[0])) ins = ' ' + ins; if (end < out.length && (isW(out[end]) || isKo(out[end])) && ins && isW(ins[ins.length - 1])) ins += ' ';
            out = out.slice(0, at) + ins + out.slice(end); at = out.indexOf(k, at + ins.length); }
          else at = out.indexOf(k, at + 1); } } }
    if (KO.test(out)) out = units(out);
    out = lead + out + trail; if (cache.size > 30000) cache.clear(); cache.set(s, out); return out; }
  window.trT = tr;
  // 위 줄 탭 이름은 영어에서 짧게 (전체 이름은 마우스를 올리면 나온다)
  var NAV = { '/': 'Strategy', '/compare': 'Live compare', '/summary': 'Summary', '/viewer#live': 'Timing', '/viewer#hist': 'History', '/viewer#cmp': 'Laps', '/incident': 'Incidents' };
  function shortNav() { if (lang !== 'en') return; var l = document.querySelectorAll('header .mainnav a.nav');
    for (var i = 0; i < l.length; i++) { var h = l[i].dataset.base || l[i].getAttribute('href'), v = NAV[h]; if (v && l[i].textContent !== v) { if (!l[i].title) l[i].title = l[i].textContent; l[i].textContent = v; } } }
  if (lang === 'en') {
    document.documentElement.lang = 'en';
    document.write('<script src="/i18n-en.js"><\/script>');
    // 그림(canvas) 위 글자
    var C = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (C) ['fillText', 'strokeText', 'measureText'].forEach(function (n) { var f = C[n]; C[n] = function (t) { if (typeof t === 'string' && KO.test(t)) arguments[0] = tr(t); return f.apply(this, arguments); }; });
    var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1 }, ATTR = ['title', 'placeholder', 'alt', 'aria-label'];
    var el = function (e) { if (e.nodeType !== 1) return; for (var i = 0; i < ATTR.length; i++) { var a = e.getAttribute(ATTR[i]); if (a && KO.test(a)) { var r = tr(a); if (r !== a) e.setAttribute(ATTR[i], r); } }
      if (e.tagName === 'INPUT' && (e.type === 'button' || e.type === 'submit') && KO.test(e.value)) { var v = tr(e.value); if (v !== e.value) e.value = v; } };
    // 굵은 글씨 · 단추 이름 바로 뒤에 조사가 붙던 자리는 영어에서 한 칸 띄운다 (4.88)
    var gap = function (n, t, r) { var p = n.previousSibling; return p && p.nodeType === 1 && !/^\s/.test(t) && /^[A-Za-z0-9(\u201c"]/.test(r) && /[A-Za-z0-9.)\u201d"%]$/.test((p.textContent || '').trim()) ? ' ' + r : r; };
    var walk = function (n) { if (n.nodeType === 3) { var t = n.nodeValue; if (t && KO.test(t)) { var r = tr(t); if (r !== t) n.nodeValue = gap(n, t, r); } return; }
      if (n.nodeType !== 1 || SKIP[n.tagName]) return; if (n.isContentEditable || (n.hasAttribute && n.hasAttribute('data-notr'))) return; el(n); for (var c = n.firstChild; c; c = c.nextSibling) walk(c); };
    var mo = new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) { var m = ms[i];
        if (m.type === 'characterData') { var t = m.target.nodeValue; if (t && KO.test(t) && !(m.target.parentNode && SKIP[m.target.parentNode.tagName])) { var r = tr(t); if (r !== t) m.target.nodeValue = gap(m.target, t, r); } }
        else if (m.type === 'attributes') el(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]); } });
    var start = function () { if (document.title && KO.test(document.title)) document.title = tr(document.title); walk(document.body);
      mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR }); };
    var start0 = start; start = function () { start0(); shortNav(); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
    // alert / confirm / prompt 문구
    ['alert', 'confirm', 'prompt'].forEach(function (n) { var f = window[n]; window[n] = function (t) { arguments[0] = tr(String(t)); return f.apply(window, arguments); }; });
  }
  // 언어 버튼 (4.24): 화면 맨 위 줄(사용법 · 팝업 버튼 옆)에 둔다. 위 줄이 없는 화면만 왼쪽 아래 구석에 띄운다.
  // 다른 화면 안에 끼워 넣은 화면(3D 등)에는 두지 않는다
  var btn = function () { if (window.top !== window || document.getElementById('trLang')) return;
    var b = document.createElement('button'); b.id = 'trLang'; b.type = 'button'; b.textContent = lang === 'en' ? 'KO' : 'EN';
    b.title = lang === 'en' ? '한국어로 보기' : 'Show this page in English (영어로 보기)';
    b.style.cssText = 'white-space:nowrap;font-weight:700;flex:none';
    b.onclick = function () { try { localStorage.setItem('tr.lang', lang === 'en' ? 'ko' : 'en'); } catch (e) { } var u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u.toString()); location.reload(); };
    var hd = document.querySelector('body > header') || document.querySelector('header'), anchor = hd && (hd.querySelector('a.nav[href="/guide"]') || hd.querySelector('.popcur') || hd.querySelector('a.back'));
    if (anchor) anchor.parentNode.insertBefore(b, anchor);
    else if (hd) hd.appendChild(b);
    else { b.style.cssText += ';position:fixed;left:8px;bottom:8px;z-index:9999;padding:3px 9px;font:700 12px "Segoe UI",sans-serif;border-radius:6px;border:1px solid #555a64;background:#18191c;color:#f2f3f5;cursor:pointer'; document.body.appendChild(b); } };
  if (document.body) btn(); else document.addEventListener('DOMContentLoaded', btn);
})();
