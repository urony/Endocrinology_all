/* ---- core.js ---- */
'use strict';
/* ===== הגדרות ===== */
const CFG = {
  STORE_KEY: 'endolab_v1',
  TEACHER_STORE: 'endolab_teacher_v1',
  TITLE: 'המעבדה האנדוקרינית',
};
const QS = new URLSearchParams(location.search);
/* מצב מורה נקבע בזמן הבנייה: קובץ המורה (teacher.html) נבנה עם TEACHER_BUILD, וקובץ התלמיד אינו כולל שום דרך להגיע אליו */
const IS_TEACHER = (typeof TEACHER_BUILD !== 'undefined');
const BAKED = (typeof BAKED_ONLY !== 'undefined') ? BAKED_ONLY : '';   // קובץ נפרד: נעול לחלק/משחק כבר בבנייה
// נעילה לחלק/משחק מסוים: ?only=a  |  ?only=a,b  |  ?only=b_l1 (בקובץ תלמיד בלבד)
const ONLY = IS_TEACHER ? [] : (QS.get('only') || BAKED).toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
const TPART = IS_TEACHER && /^[abc]$/.test(BAKED);   // קובץ מורה לחלק שלם
const TGAME = IS_TEACHER && !!BAKED && !TPART;       // קובץ מורה למשחק בודד
const TLOCK = TPART || TGAME;
if (IS_TEACHER) CFG.STORE_KEY = 'endolab_teacher_play';   // משחק של המורה לא מתערבב עם נתוני תלמיד
const LOCK = ONLY.length > 0;
const IMG = (typeof IMG_DATA !== 'undefined') ? IMG_DATA : {};
const ART = (typeof ART_DATA !== 'undefined') ? ART_DATA : {};

/* ===== עזרים ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const rng = { f: Math.random };
function shuffle(a, r = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; }
const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const between = (lo, hi, r = Math.random) => lo + (hi - lo) * r();
const round = (x, d = 0) => { const m = Math.pow(10, d); return Math.round(x * m) / m; };

function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function on(root, ev, sel, fn) { root.addEventListener(ev, e => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(e, t); }); }

/* ===== אחסון מקומי (שם, התקדמות, טעויות נפוצות) ===== */
const Store = {
  d: { name: '', cls: '', games: {}, mistakes: {}, created: Date.now() },
  load() { try { const s = localStorage.getItem(CFG.STORE_KEY); if (s) this.d = Object.assign(this.d, JSON.parse(s)); } catch (e) { } },
  save() { try { localStorage.setItem(CFG.STORE_KEY, JSON.stringify(this.d)); } catch (e) { } },
  setName(n, c) { this.d.name = n.trim().slice(0, 30); this.d.cls = (c || '').trim().slice(0, 12); this.save(); },
  record(id, pct) {
    const g = this.d.games[id] || { best: 0, attempts: 0 };
    g.attempts++; g.best = Math.max(g.best, Math.round(pct)); g.last = Math.round(pct); g.ts = Date.now();
    this.d.games[id] = g; this.save(); return g;
  },
  mistake(tag) { if (!tag) return; this.d.mistakes[tag] = (this.d.mistakes[tag] || 0) + 1; this.save(); },
  stars(id) { const g = this.d.games[id]; if (!g) return 0; return g.best >= 90 ? 3 : g.best >= 70 ? 2 : g.best >= 40 ? 1 : 0; },
  totalStars() { return Object.keys(this.d.games).reduce((s, k) => s + this.stars(k), 0); },
  reset() { try { localStorage.removeItem(CFG.STORE_KEY); } catch (e) { } this.d = { name: '', cls: '', games: {}, mistakes: {}, created: Date.now() }; },
};
Store.load();

/* קוד תוצאות – הילד שולח למורה (וואטסאפ/העתקה), והמורה מדביק בלוח שלו */
const ResultCode = {
  make() {
    const g = {}; Object.keys(Store.d.games).forEach(k => { const x = Store.d.games[k]; g[k] = [x.best, x.attempts]; });
    const o = { v: 1, n: Store.d.name || 'ללא שם', c: Store.d.cls || '', t: Date.now(), g, m: Store.d.mistakes };
    return 'EN1:' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  },
  parse(s) {
    s = s.trim(); const i = s.indexOf('EN1:'); if (i < 0) return null;
    const code = s.slice(i + 4).split(/\s/)[0];
    try { const o = JSON.parse(decodeURIComponent(escape(atob(code)))); if (o && o.v === 1) return o; } catch (e) { }
    return null;
  },
};

/* ===== ממשק ===== */
function toast(msg, ms = 2200) {
  const t = el(`<div class="toast" role="status">${esc(msg)}</div>`); document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
function modal(html, opts = {}) {
  const bg = el(`<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`);
  bg.addEventListener('click', e => { if (e.target === bg && !opts.sticky) bg.remove(); });
  document.body.appendChild(bg); return bg;
}
function lightbox(src) {
  const lb = el(`<div class="lightbox"><button class="btn x">✕ סגירה</button><img src="${src}" alt=""></div>`);
  lb.addEventListener('click', () => lb.remove()); document.body.appendChild(lb);
}
document.addEventListener('click', e => { const im = e.target.closest('.fig img, img.avatar, img.zoomable'); if (im) lightbox(im.src); });

/* תוויות עבריות מעל/מתחת לאיורים חדשים: x,y באחוזים; row = שורת עמודות מתחת; legend = רשימה ממוספרת */
const FIGX = {};
function fig(name, cap) {
  const src = IMG[name] || ('assets/' + name + '.webp'), X = FIGX[name];
  const labels = X && X.labels ? X.labels.map(l => `<span class="figlb" style="left:${l[1]}%;top:${l[2]}%">${l[0]}</span>`).join('') : '';
  const row = X && X.row ? `<div class="figrow">${X.row.map(r => `<div><b>${r[0]}</b><span>${r[1]}</span></div>`).join('')}</div>` : '';
  const legend = X && X.legend ? `<div class="figleg">${X.lead ? `<span class="muted small">${X.lead}</span>` : ''}<ol>${X.legend.map(t => `<li>${t}</li>`).join('')}</ol></div>` : '';
  const note = X && X.note ? `<div class="figleg small muted">${X.note}</div>` : '';
  return `<figure class="fig"><div class="figwrap"><img loading="lazy" src="${src}" alt="${esc(cap || name)}">${labels}</div>${row}${legend}${note}<figcaption>${esc(cap || '')} · לחיצה להגדלה</figcaption></figure>`;
}

function mascotSVG(mood = 'happy') {
  const mouths = {
    happy: '<path d="M46 74 Q60 88 74 74" fill="none" stroke="#2b1d5c" stroke-width="4" stroke-linecap="round"/>',
    wow: '<ellipse cx="60" cy="79" rx="7" ry="9" fill="#2b1d5c"/>',
    think: '<path d="M48 80 Q60 75 74 82" fill="none" stroke="#2b1d5c" stroke-width="4" stroke-linecap="round"/>',
    sad: '<path d="M48 84 Q60 70 72 84" fill="none" stroke="#2b1d5c" stroke-width="4" stroke-linecap="round"/>',
    wink: '<path d="M46 74 Q60 88 74 74" fill="none" stroke="#2b1d5c" stroke-width="4" stroke-linecap="round"/>',
  };
  const eyeR = mood === 'wink' ? '<path d="M66 56 q7 -6 14 0" fill="none" stroke="#2b1d5c" stroke-width="4" stroke-linecap="round"/>' : '<circle cx="73" cy="56" r="8" fill="#fff"/><circle cx="74" cy="57" r="4" fill="#2b1d5c"/>';
  return `<svg viewBox="0 0 120 120" role="img" aria-label="הורמי השליח"><defs><radialGradient id="mg${mood}" cx="42%" cy="35%" r="75%"><stop offset="0" stop-color="#c9bcff"/><stop offset=".55" stop-color="#7a63d8"/><stop offset="1" stop-color="#43358f"/></radialGradient></defs>
  <ellipse cx="60" cy="112" rx="30" ry="5" fill="rgba(0,0,0,.12)"/>
  <path d="M60 8 L102 33 V81 L60 106 L18 81 V33 Z" fill="url(#mg${mood})" stroke="#35296f" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="60" cy="8" r="6" fill="#f0ab2e"/><circle cx="102" cy="33" r="6" fill="#35c7c0"/><circle cx="18" cy="33" r="6" fill="#f58a9b"/>
  <ellipse cx="42" cy="34" rx="14" ry="6" fill="#fff" opacity=".28" transform="rotate(-28 42 34)"/>
  <circle cx="47" cy="56" r="8" fill="#fff"/><circle cx="48" cy="57" r="4" fill="#2b1d5c"/>${eyeR}
  <circle cx="35" cy="73" r="5" fill="#f58a9b" opacity=".6"/><circle cx="85" cy="73" r="5" fill="#f58a9b" opacity=".6"/>${mouths[mood] || mouths.happy}</svg>`;
}
function mascot(mood = 'happy', cls = '') {
  const a = ART['mascot_' + mood] || ART.mascot;
  return `<div class="mascot ${cls}">${a ? `<img src="${a}" alt="דמות" style="width:100%">` : mascotSVG(mood)}</div>`;
}
function charImg(name, w = 84) { const a = ART[name]; return a ? `<div class="mascot" style="flex:0 0 ${w}px"><img src="${a}" alt="" style="width:100%;height:auto"></div>` : ''; }
function say(text, mood = 'happy', who) { return `<div class="say">${(who && charImg(who)) || mascot(mood)}<div class="bubble">${text}</div></div>`; }

(function injectConfettiCss() {
  const s = document.createElement('style');
  s.textContent = `.cf{position:fixed;top:-20px;z-index:120;font-size:22px;pointer-events:none;animation:cf 2.4s ease-in forwards}@keyframes cf{to{transform:translateY(105vh) rotate(540deg);opacity:.6}}`;
  document.head.appendChild(s);
})();
function confetti(n = 22) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const em = ['🧬', '⭐', '✨', '🎉', '🦋', '🔬'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span'); s.className = 'cf'; s.textContent = pick(em);
    s.style.left = Math.random() * 100 + 'vw'; s.style.animationDelay = Math.random() * .6 + 's';
    document.body.appendChild(s); setTimeout(() => s.remove(), 3200);
  }
}
const starsHTML = n => `<span class="stars" aria-label="${n} כוכבים">${[1, 2, 3].map(i => `<span class="${i <= n ? '' : 'off'}">★</span>`).join('')}</span>`;

/* ===== שאלה אמריקאית (MCQ) – רכיב משותף ===== */
function mcq(parent, spec) {
  const letters = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י'];
  let opts = spec.options.map((o, i) => ({ ...o, _i: i }));
  if (spec.shuffle !== false) opts = shuffle(opts);
  const box = el(`<div class="mcq"></div>`);
  box.innerHTML = (spec.fig ? fig(spec.fig, spec.figCap) : '') + (spec.vis || '') + `<div class="q">${spec.q}</div>` +
    `<div class="opts">${opts.map((o, i) => `<button class="opt ${IS_TEACHER && o.ok ? 't-ok' : ''}" data-i="${i}"><b>${letters[i]}.</b><span>${o.t}</span><span class="mk"></span></button>`).join('')}</div><div class="fb"></div>`;
  parent.appendChild(box);
  let done = false;
  if (IS_TEACHER) {
    const w = spec.options.find(o => o.ok);
    if (w && w.why) box.querySelector('.fb').innerHTML = `<div class="tnote"><b>למורה – התשובה הנכונה:</b> ${w.why}</div>`;
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('.opt'); if (!b || done) return; done = true;
    const o = opts[+b.dataset.i];
    $$('.opt', box).forEach((x, i) => { x.disabled = true; const oo = opts[i]; if (oo.ok) { x.classList.add('ok'); $('.mk', x).textContent = '✓'; } });
    if (!o.ok) { b.classList.add('no'); $('.mk', b).textContent = '✗'; Store.mistake(o.tag || spec.tag); }
    const right = opts.find(x => x.ok);
    const why = o.ok ? (o.why || '') : `${o.why ? o.why + '<br>' : ''}<b>התשובה הנכונה:</b> ${right.t}${right.why ? ' — ' + right.why : ''}`;
    $('.fb', box).innerHTML = `<div class="explain ${o.ok ? 'good' : 'bad'}">${o.ok ? '✅ נכון! ' : '🤔 כמעט. '}${why}</div>`;
    if (typeof Snd !== 'undefined') Snd.play(o.ok ? 'ok' : 'no');
    if (o.ok) confettiSmall();
    spec.onDone && spec.onDone(!!o.ok, o);
  });
  return box;
}
/* סרגל קפיצה בין מטופלים: ממספר 1..n, ✓ = כבר נענה */
function jumpBar(n, cur, answered, go, lbl = 'מטופל') {
  const bar = el(`<div class="row" style="gap:6px;flex-wrap:wrap;margin:6px 0" role="navigation" aria-label="מעבר בין פריטים">${Array.from({ length: n }, (_, i) => `<button type="button" class="btn small${i === cur ? ' primary' : ''}" data-j="${i}" style="min-width:40px;padding:6px 10px" aria-label="${lbl} ${i + 1}${answered[i] ? ', נענה' : ''}"${i === cur ? ' aria-current="true"' : ''}>${i + 1}${answered[i] ? ' ✓' : ''}</button>`).join('')}</div>`);
  bar.onclick = e => { const b = e.target.closest('[data-j]'); if (b) go(+b.dataset.j); };
  return bar;
}
function confettiSmall() { if (Math.random() < .25) confetti(6); }

/* ריצת חידון – מספר שאלות ברצף */
function runQuiz(root, ctx, items, o = {}) {
  let cur = 0;
  const res = items.map(() => null), cards = [];   // res[i]: null = לא נענתה, true/false = תשובה ראשונה
  const host = el(`<div></div>`); root.appendChild(host);
  const nextUn = from => { for (let k = 1; k <= items.length; k++) { const j = (from + k) % items.length; if (res[j] == null) return j; } return -1; };
  function step() {
    host.innerHTML = '';
    const right = res.filter(x => x === true).length, nAns = res.filter(x => x != null).length;
    host.append(
      el(`<div class="row sp small muted" style="margin-bottom:8px"><span>שאלה ${cur + 1} מתוך ${items.length}</span><span>✓ ${right}</span></div>`),
      el(`<div class="bar" style="margin-bottom:8px"><i style="width:${100 * nAns / items.length}%"></i></div>`),
      jumpBar(items.length, cur, res.map(x => x != null), j => { cur = j; step(); window.scrollTo(0, 0); }, 'שאלה'));
    if (!cards[cur]) {
      const k = cur, card = el(`<div class="card" style="margin-top:8px"></div>`); cards[k] = card;
      mcq(card, { ...items[k], onDone: ok => {
        res[k] = ok;
        const nxt = nextUn(k), last = nxt < 0;
        const nx = el(`<button class="btn primary block" style="margin-top:14px">${last ? 'לסיכום 🏁' : 'הבא ←'}</button>`);
        nx.onclick = () => { const nxt = nextUn(k), last = nxt < 0; if (last) ctx.finish(Math.round(100 * res.filter(x => x === true).length / items.length), o.after || ''); else { cur = nxt; step(); window.scrollTo(0, 0); } };
        card.appendChild(nx); step(); nx.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } });
    }
    host.appendChild(cards[cur]);
  }
  step();
}

/* ===== רישום משחקים ===== */
const GAMES = [];
function registerGame(g) { GAMES.push(g); }
function gameById(id) { return GAMES.find(g => g.id === id); }

function makeCtx(game, root) {
  return {
    game, root, teacher: IS_TEACHER,
    finish(pct, extra = '') {
      const rec = Store.record(game.id, pct);
      const st = Store.stars(game.id);
      const msg = pct >= 90 ? ['מושלם! אתם מדהימים 🎉', 'wow'] : pct >= 70 ? ['כל הכבוד – ממש מצוין!', 'happy'] : pct >= 40 ? ['יפה! עוד סיבוב ותהיו שם.', 'wink'] : ['לא נורא – טעויות הן הדרך ללמוד. נסו שוב!', 'think'];
      if (pct >= 70) { confetti(); Snd.play('win'); } else Snd.play('no');
      root.innerHTML = `<div class="card victory">${mascot(msg[1], 'hero-m')}<h2>${pct}%</h2><div style="font-size:1.8rem;color:var(--gold)">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</div><p>${msg[0]}</p><div class="muted small">שיא אישי: ${rec.best}% · ניסיונות: ${rec.attempts}</div></div>${extra}
      ${IS_TEACHER ? '' : expertCard(pct)}${!IS_TEACHER ? `<button class="btn block certbtn" data-act="cert" style="margin-top:8px">🎓 ${pct >= 70 ? 'לחצו להפקת תעודת הצטיינות' : 'לחצו להפקת תעודת השתתפות'}</button>` : ''}
      ${game.learned && game.learned.length ? `<div class="card learned"><h3>📚 מה למדנו</h3><ul>${game.learned.map(x => `<li>${x}</li>`).join('')}</ul></div>` : ''}
      <div class="row" style="margin-top:6px"><button class="btn primary grow" data-act="again">🔁 שוב</button><button class="btn grow" data-act="back">חזרה לרשימה</button></div>`;
      $('.hero-m', root) && ($('.hero-m', root).style.cssText = 'width:110px;margin:0 auto 8px');
      const self = this; $$('[data-act]', root).forEach(t => t.onclick = () => { if (t.dataset.act === 'cert') { certModal(game, pct, self.rank || null); return; } if (t.dataset.act === 'again') { root.innerHTML = ''; game.mount(root, makeCtx(game, root)); } else location.hash = '#/' + game.part.toLowerCase(); });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  };
}
function mountGame(id, root) {
  const g = gameById(id); if (!g) { root.innerHTML = '<p>המשחק לא נמצא.</p>'; return; }
  root.innerHTML = '';
  const hdr = el(`<div><button class="back" data-back>→ חזרה</button><div class="row" style="margin-bottom:8px"><span style="font-size:2rem">${g.icon}</span><div><h2 style="margin:0">${g.title}</h2><div class="muted small">${g.desc}</div></div></div></div>`);
  const body = el(`<div id="game-body"></div>`);
  root.append(hdr, body);
  hdr.querySelector('[data-back]').onclick = () => location.hash = '#/' + g.part.toLowerCase();
  if (TGAME) hdr.querySelector('[data-back]').remove();
  if (!IS_TEACHER) { const rb = el('<button class="btn small" style="margin-bottom:8px">🔁 התחל מחדש</button>'); hdr.appendChild(rb); rb.onclick = () => { try { localStorage.removeItem('endolab_seen_' + id); localStorage.removeItem('endolab_b_' + id); } catch (e) { } mountGame(id, root); window.scrollTo(0, 0); }; }
  if (IS_TEACHER && g.teacherNote) body.appendChild(el(`<div class="tnote"><b>הערה למורה:</b> ${g.teacherNote}</div>`));
  if (IS_TEACHER) { teacherGameView(g, body, makeCtx); return; }
  const start = comp => { body.innerHTML = ''; const ctx = makeCtx(g, body); if (comp) attachComp(ctx, g, hdr); g.mount(body, ctx); const gs = guideSay(g.id); if (gs && !body.querySelector('.say')) body.insertAdjacentHTML('afterbegin', gs); };
  if (g.part === 'B' || g.part === 'C') {
    const ch = el(`<div class="card center"><h3 style="margin-top:0">איך תרצו לשחק?</h3><div class="row"><button class="btn primary grow" data-m="0">▶ משחק רגיל</button><button class="btn grow" data-m="1">⏱️ מצב תחרות</button></div>${compRules(g)}</div>`);
    body.appendChild(ch); ch.onclick = e => { const b = e.target.closest('[data-m]'); if (b) start(b.dataset.m === '1'); };
  } else start(false);
}

/* ---- extras.js ---- */
'use strict';
/* ===== תוספות חוויה: צלילים, "המומחה", דירוג מאבחן, תעודה, מצב תחרות, מדריכים ===== */

/* ---- צלילים נעימים (עם השתקה) ---- */
const Snd = {
  on: (() => { try { return localStorage.getItem('endolab_snd') !== '0'; } catch (e) { return true; } })(),
  ac: null,
  toggle() { this.on = !this.on; try { localStorage.setItem('endolab_snd', this.on ? '1' : '0'); } catch (e) { } return this.on; },
  _ctx() { try { if (!this.ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; this.ac = new C(); } if (this.ac.state === 'suspended') this.ac.resume(); return this.ac; } catch (e) { return null; } },
  _tone(f, t0, dur, vol, type) {
    const c = this._ctx(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, c.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol, c.currentTime + t0 + .02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + .05);
  },
  play(kind) {
    if (!this.on) return;
    try {
      if (kind === 'ok') { this._tone(660, 0, .16, .05, 'sine'); this._tone(880, .1, .22, .05, 'sine'); }
      else if (kind === 'no') { this._tone(330, 0, .22, .035, 'triangle'); this._tone(262, .12, .26, .03, 'triangle'); }
      else if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => this._tone(f, i * .12, .3, .05, 'sine')); }
    } catch (e) { }
  },
};

/* ---- "המומחה": דמות רופא/ה שמעודדת ---- */
const EXP_G = Math.random() < .5 ? 'f' : 'm';
const EXP_IMG = { f: { great: ['expert_f_clap', 'expert_f_proud'], good: ['expert_f_proud'], try: ['expert_f_think'] }, m: { great: ['expert_m_clap', 'expert_m_proud'], good: ['expert_m_proud'], try: ['expert_m_think'] } };
const EXP_TXT = {
  great: ['כל הכבוד! אבחון מקצועי.', 'עבודה יפה. את/ה רואה את הדפוס.', 'זה בדיוק מה שרופא טוב עושה: מחבר את כל הרמזים.', 'מרשים! כך נראה/ית מאבחנ/ת מנוסה.'],
  good: ['עבודה טובה! עוד קצת דיוק ואת/ה שם.', 'יפה מאוד. כדאי לחזור על הנושאים שטעיתם בהם.', 'את/ה בכיוון הנכון. עוד סיבוב אחד ויהיה מצוין.'],
  try: ['לא נורא. כל טעות מלמדת, ובפעם הבאה תזהו את הדפוס.', 'שווה לנסות שוב: הדפוסים נקלטים עם התרגול.', 'אפילו מומחים התחילו משם. נסו שוב!'],
};
function expertKind(pct) { return pct >= 85 ? 'great' : pct >= 60 ? 'good' : 'try'; }
function expertCard(kindOrPct, text) {
  const kind = typeof kindOrPct === 'number' ? expertKind(kindOrPct) : kindOrPct;
  const okn = a => (a || []).filter(x => ART[x]); let names = okn(EXP_IMG[EXP_G][kind]); if (!names.length) names = okn(EXP_IMG[EXP_G].good); const nm = names.length ? pick(names) : null;
  if (!nm) return '';
  return `<div class="card expert"><img src="${ART[nm]}" alt="המומחה" loading="lazy"><div><b class="small muted">המומחה/ית</b><div class="bubble" style="margin-top:4px">${text || pick(EXP_TXT[kind])}</div></div></div>`;
}

/* ---- דירוג מאבחן: אבחונים נכונים בלי שום טעות ---- */
const RANKS = [
  { lvl: 1, t: 'מאבחן/ת מצטיין/ת', img: 'badge_1', f: .6 },
  { lvl: 2, t: 'מאבחן/ת דלוקס', img: 'badge_2', f: .8 },
  { lvl: 3, t: 'איך עדיין לא אנדוקרינולוג/ית?', img: 'badge_3', f: 1 },
];
function diagRank(perfect, n) {
  if (!n || perfect < 3) return null;
  let r = null; RANKS.forEach(x => { if (perfect >= Math.ceil(x.f * n - 1e-9)) r = x; });
  return r;
}
function rankCard(r, perfect, n) {
  if (!r) return '';
  return `<div class="card center rank"><div class="row" style="justify-content:center;gap:14px;flex-wrap:nowrap">${ART[r.img] ? `<img src="${ART[r.img]}" alt="" style="width:92px">` : '<span style="font-size:3rem">🏅</span>'}<div style="text-align:start"><h3 style="margin:0">${r.t}</h3><div class="muted small">${perfect} מתוך ${n} אבחונים נכונים בלי שום טעות</div></div></div></div>`;
}

/* ---- תעודות: השתתפות / סיום / הצטיינות. הדפסה או PDF, הורדה כתמונה ושיתוף ---- */
const CERT_KINDS = {
  part: { h: 'תעודת השתתפות', dr: false, line: c => `על השתתפות פעילה ב${c.what}` },
  done: { h: 'תעודת סיום', dr: false, line: c => `על סיום ${c.pct != null ? `בציון <b>${c.pct}%</b> ` : ''}ב${c.what}` },
  excel: { h: 'תעודת הצטיינות', dr: true, line: c => `על הישג ${c.pct != null ? `של <b>${c.pct}%</b> ` : ''}ב${c.what}` },
};
function certData(game, pct, rank) {
  return { name: (Store.d.name || '').trim(), what: 'משחק ' + game.title, pct, rank, kind: pct >= 70 ? 'excel' : 'part', sig: 'חתימת המומחה/ית', date: new Date().toLocaleDateString('he-IL') };
}
function certTexts(c) {
  const k = CERT_KINDS[c.kind || 'excel'], dr = c.dr == null ? k.dr : c.dr;
  return { h: k.h, name: (dr ? 'ד״ר ' : '') + (c.name || 'שם התלמיד/ה'), line: k.line(c), sub: c.sub || 'המעבדה האנדוקרינית · לימוד אינטראקטיבי באנדוקרינולוגיה' };
}
function certHTML(c) {
  const exp = ART[EXP_IMG[EXP_G].great[0]], t = certTexts(c);
  return `<div class="cert"><div class="cert-in">
    <div class="cert-top">${c.rank && ART[c.rank.img] ? `<img src="${ART[c.rank.img]}" alt="" class="cert-badge">` : '<span class="cert-star">🏅</span>'}</div>
    <div class="cert-h">${t.h}</div>
    <div class="cert-s">${esc(t.sub)}</div>
    <div class="cert-s">מוענקת בזאת ל</div>
    <div class="cert-name">${esc(t.name)}</div>
    <div class="cert-s">${t.line}</div>
    ${c.rank ? `<div class="cert-rank">${c.rank.t}</div>` : ''}
    <div class="cert-foot"><div>${c.date}</div>${exp ? `<img src="${exp}" alt="" class="cert-exp">` : ''}<div>${esc(c.sig || 'חתימת המומחה/ית')} ✍️</div></div>
  </div></div>`;
}
/* הדפסה של תעודה אחת או כמה: כל תעודה בעמוד A4 לרוחב */
function printCerts(list) {
  const st = document.createElement('style'); st.id = 'certpage'; st.textContent = '@page{size:A4 landscape;margin:8mm}';
  const host = document.createElement('div'); host.id = 'certprint'; host.innerHTML = list.map(c => `<div class="certpg">${certHTML(c)}</div>`).join('');
  document.head.appendChild(st); document.body.appendChild(host); document.body.classList.add('cert-printing');
  const clean = () => { host.remove(); st.remove(); document.body.classList.remove('cert-printing'); window.removeEventListener('afterprint', clean); };
  window.addEventListener('afterprint', clean); setTimeout(() => window.print(), 60);
}
function certModal(game, pct, rank) {
  const c = certData(game, pct, rank), isP = c.kind === 'part';
  const m = modal(`<h2 style="margin-top:0">🎓 ${isP ? 'תעודת השתתפות' : 'תעודת הצטיינות'}</h2>${c.name ? '' : '<p class="small muted">כתבו שם כדי שיופיע בתעודה:</p><input type="text" id="cn" placeholder="שם או כינוי" maxlength="30" style="margin-bottom:10px">'}<div id="certhost">${certHTML(c)}</div>
    <div class="row" style="margin-top:12px"><button class="btn primary grow" id="cprint">🖨️ הדפסה / שמירה כ-PDF</button><button class="btn grow" id="cpng">⬇️ הורדה כתמונה</button></div>
    <button class="btn block" id="cshare" style="margin-top:8px">📤 שליחה למורה (שיתוף תמונה)</button>
    <button class="btn ghost block" id="cx" style="margin-top:8px">סגירה</button>
    <p class="small muted" style="margin-top:8px">להורדת PDF: בחלון ההדפסה בוחרים "שמירה כ-PDF" כיעד. אפשר גם להוריד כתמונה ולשלוח למורה.</p>`);
  const redraw = () => { $('#certhost', m).innerHTML = certHTML(c); };
  const cn = $('#cn', m); if (cn) cn.oninput = () => { c.name = cn.value.trim(); redraw(); };
  const need = () => { if (!c.name && cn) { toast('כתבו קודם שם'); return true; } return false; };
  $('#cx', m).onclick = () => m.remove();
  $('#cprint', m).onclick = () => { if (!need()) printCerts([c]); };
  $('#cpng', m).onclick = () => { if (!need()) certPng(c); };
  $('#cshare', m).onclick = () => { if (!need()) certPng(c, true); };
}
function certPng(c, share) {
  const W = 1600, H = 1130, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const load = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const t = certTexts(c), plain = t.line.replace(/<[^>]+>/g, '');
  Promise.all([load(c.rank && ART[c.rank.img]), load(ART[EXP_IMG[EXP_G].great[0]]), document.fonts ? document.fonts.ready : 0]).then(([badge, exp]) => {
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#fff8ee'); bg.addColorStop(1, '#ffe9e4'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#d4a017'; g.lineWidth = 14; g.strokeRect(40, 40, W - 80, H - 80); g.strokeStyle = '#5b4bb7'; g.lineWidth = 4; g.strokeRect(70, 70, W - 140, H - 140);
    g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = '#3a2430';
    if (badge) g.drawImage(badge, W / 2 - 100, 100, 200, 200); else { g.font = '120px serif'; g.fillText('🏅', W / 2, 260); }
    g.fillStyle = '#5b4bb7'; g.font = '800 92px Heebo, Arial, sans-serif'; g.fillText(t.h, W / 2, 400);
    g.fillStyle = '#6b5560'; g.font = '500 38px Heebo, Arial, sans-serif'; g.fillText(t.sub, W / 2, 460); g.fillText('מוענקת בזאת ל', W / 2, 530);
    g.fillStyle = '#1b9a68'; g.font = '800 104px Heebo, Arial, sans-serif'; g.fillText(t.name, W / 2, 650);
    g.fillStyle = '#3a2430'; g.font = '500 40px Heebo, Arial, sans-serif'; g.fillText(plain, W / 2, 735);
    if (c.rank) { g.fillStyle = '#b8860b'; g.font = '800 62px Heebo, Arial, sans-serif'; g.fillText(c.rank.t, W / 2, 830); }
    g.fillStyle = '#6b5560'; g.font = '500 34px Heebo, Arial, sans-serif'; g.fillText(c.date, W - 260, 1000); g.fillText(c.sig || 'חתימת המומחה/ית', 300, 1000);
    if (exp) { g.globalCompositeOperation = 'multiply'; g.drawImage(exp, W / 2 - 75, 885, 150, 150); g.globalCompositeOperation = 'source-over'; }
    cv.toBlob(async b => {
      const fname = 'certificate' + (c.name ? '-' + c.name.replace(/[^\p{L}\p{N}]+/gu, '_') : '') + '.png';
      if (share) {
        try { const f = new File([b], fname, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: 'התעודה שלי מהמעבדה האנדוקרינית' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
        toast('השיתוף לא נתמך במכשיר הזה. התמונה ירדה, אפשר לשלוח אותה ידנית.');
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fname; a.click();
    }, 'image/png');
  });
}

/* ---- מצב תחרות: טיימר, בונוס מהירות ודירוג מקומי ---- */
const COMP_KEY = 'endolab_comp_v1';
const Comp = {
  load() { try { return JSON.parse(localStorage.getItem(COMP_KEY) || '{}'); } catch (e) { return {}; } },
  save(o) { try { localStorage.setItem(COMP_KEY, JSON.stringify(o)); } catch (e) { } },
  add(id, rec) { const o = this.load(); const l = (o[id] || []).concat([rec]).sort((a, b) => b.pts - a.pts).slice(0, 5); o[id] = l; this.save(o); return l; },
};
function gameSize(g) {
  if (g.part === 'B') return 8;
  if (g.part === 'C') { const S = (typeof SHIFTS !== 'undefined') ? Object.values(SHIFTS).find(x => x.id === g.id) : null; return S ? S.ids.length : 5; }
  return 8;
}
const fmtT = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
function attachComp(ctx, g, hdr) {
  let pen = 0; ctx.penalty = sec => { pen += sec; };
  const t0 = Date.now(), target = gameSize(g) * (g.part === 'C' ? 110 : 60);
  const pill = el('<span class="chip" style="margin-inline-start:auto">⏱ 00:00</span>'); hdr.querySelector('.row').appendChild(pill);
  const iv = setInterval(() => { if (!document.body.contains(pill)) { clearInterval(iv); return; } pill.textContent = '⏱ ' + fmtT(Math.round((Date.now() - t0) / 1000) + pen); }, 500);
  const orig = ctx.finish; ctx.comp = true;
  ctx.finish = (pct, extra = '') => {
    clearInterval(iv); pill.remove();
    const secs = Math.round((Date.now() - t0) / 1000) + pen, bonus = pct >= 40 ? Math.max(0, Math.round((target - secs) * 1.5)) : 0, pts = Math.round(pct * 10) + bonus;
    const list = Comp.add(g.id, { pts, secs, pct, n: Store.d.name || 'אני', d: Date.now() });
    const card = `<div class="card"><h3>⏱️ מצב תחרות</h3><div class="kpi"><div><b>${fmtT(secs)}</b><span>זמן</span></div><div><b>+${bonus}</b><span>בונוס מהירות</span></div><div><b>${pts}</b><span>נקודות</span></div></div>
      <p class="small muted" style="margin:10px 0 4px"><b>הדירוג שלך במכשיר הזה:</b></p>${list.map((r, i) => `<div class="row sp small" style="margin:3px 0"><span>${i + 1}. ${esc(r.n)} · ${fmtT(r.secs)}</span><b>${r.pts}</b></div>`).join('')}</div>`;
    orig.call(ctx, pct, extra + card);
  };
}

/* ---- מדריכים במשחקי חלק א׳ (דמויות שבוחנות את החומר) ---- */
const GUIDES = {};
function guideSay(id) { const x = GUIDES[id]; return x && ART[x[0]] ? say(x[1], 'happy', x[0]) : ''; }

/* ---- חדר מיון: שעון והודעות אחות ---- */
const NURSE = ['דוקטור, מטופל/ת חדש/ה בחדר 3!', 'הדם כבר במעבדה, התוצאות בדרך.', 'שימו לב לסימנים החיוניים.', 'מישהו ביקש קפה? קודם המטופל.', 'המחלקה עמוסה הלילה, אבל אתם מצוינים.', 'אל תוותרו על אנמנזה.', 'בדקו גם את הבדיקה הגופנית לפני ההחלטה.'];
function erClock(t0, i) { const [h, m] = t0.split(':').map(Number); let tot = h * 60 + m + i * 25; return String(Math.floor(tot / 60) % 24).padStart(2, '0') + ':' + String(tot % 60).padStart(2, '0'); }
const EXAMCAP = {};

/* הסבר קצר על מצב תחרות, מוצג במסך הבחירה */
function compRules(g) {
  const target = gameSize(g) * (g.part === 'C' ? 110 : 60), maxB = Math.round(target * 1.5);
  return `<details class="small" style="margin-top:10px;text-align:start"><summary style="cursor:pointer;font-weight:700">❓ מה זה מצב תחרות ואיך מנצחים?</summary>
    <ul style="margin:8px 0 0;padding-inline-start:20px;line-height:1.6">
      <li><b>הטיימר רץ</b> מרגע שהתחלתם ועד הסיום.</li>
      <li><b>נקודות דיוק:</b> 10 נקודות על כל אחוז הצלחה (עד 1000).</li>
      <li><b>בונוס מהירות:</b> אם סיימתם בפחות מ-${Math.round(target / 60)} דקות, כל שנייה שחסכתם נותנת 1.5 נקודות (עד ${maxB}). הבונוס ניתן רק מציון 40 ומעלה, כך שאין טעם למהר סתם.</li>
      <li><b>כדי לנצח:</b> ענו נכון על כמה שיותר, ובמהירות סבירה. דיוק שווה יותר ממהירות.</li>
      <li>בסוף תראו את חמש התוצאות הטובות ביותר <b>במכשיר הזה</b>. אין השוואה בין מכשירים, והניקוד הרגיל והכוכבים נשמרים כרגיל.</li></ul></details>`;
}

/* ---- widgets.js ---- */
'use strict';
/* ===== רכיבי משחק משותפים: סידור לפי סדר, מיון, התאמה, מד, גרף ===== */

/* סידור שלבים לפי הסדר הנכון (לחיצה על שלב מציבה אותו במשבצת הבאה) */
function orderGame(root, { steps, hint, tag, onDone }) {
  const N = steps.length, order = shuffle(steps.map((_, i) => i));
  let placed = [], first = null, checked = false;
  const host = el('<div class="card"></div>'); root.appendChild(host);
  function draw() {
    host.innerHTML = `<p class="instr">${hint || 'לחצו על השלבים לפי הסדר הנכון. לחיצה על שלב שהוצב מחזירה אותו.'}</p>
      <div class="col" id="slots">${Array.from({ length: N }, (_, p) => {
        const idx = placed[p]; const cls = idx == null ? '' : 'fill' + (checked ? (idx === p ? ' ok' : ' no') : '');
        return `<div class="slot ${cls}" data-p="${p}"><span class="n">${p + 1}</span><span>${idx == null ? '<span class="muted">…</span>' : steps[idx]}</span></div>`;
      }).join('')}</div>
      <h3 style="margin-top:16px">השלבים (בסדר מעורבב)</h3><div class="col" id="pool">${order.map(i => `<button class="sort-item ${placed.includes(i) ? 'used' : ''}" data-i="${i}" ${placed.includes(i) || checked ? 'disabled' : ''}>${steps[i]}</button>`).join('')}</div>
      <div class="row" style="margin-top:14px"><button class="btn primary grow" id="chk" ${placed.length < N || checked ? 'disabled' : ''}>בדיקה ✔</button><button class="btn" id="rst">איפוס</button></div><div id="res"></div>`;
    if (IS_TEACHER) host.insertAdjacentHTML('beforeend', `<div class="tnote"><b>סדר נכון:</b><ol style="margin:4px 0 0;padding-inline-start:20px">${steps.map(s => `<li>${s}</li>`).join('')}</ol></div>`);
  }
  draw();
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-i]'), s = e.target.closest('[data-p]'), c = e.target.closest('#chk'), r = e.target.closest('#rst');
    if (checked && !r) return;
    if (b && placed.length < N) { placed.push(+b.dataset.i); draw(); }
    else if (s && placed[+s.dataset.p] != null) { placed.splice(+s.dataset.p, 1); draw(); }
    else if (r) { placed = []; checked = false; draw(); }
    else if (c && placed.length === N) {
      checked = true; draw();
      const right = placed.filter((v, p) => v === p).length, pct = Math.round(100 * right / N);
      if (first == null) first = pct;
      if (pct < 100) { Store.mistake(tag); }
      $('#res', host).innerHTML = `<div class="explain ${pct === 100 ? 'good' : 'bad'}">${pct === 100 ? '✅ סדר מושלם!' : `🤔 ${right} מתוך ${N} במקום הנכון. לחצו "איפוס" ונסו שוב, או המשיכו.`}</div><button class="btn primary block" id="go" style="margin-top:10px">המשך ←</button>`;
      $('#go', host).onclick = () => onDone(first);
    }
  });
}

/* מיון פריטים לשתי קבוצות – פריט אחד בכל פעם */
function sortGame(root, { items, buckets, tag, onDone }) {
  const list = shuffle(items); let i = 0, right = 0;
  const host = el('<div class="card"></div>'); root.appendChild(host);
  function draw() {
    if (i >= list.length) { onDone(Math.round(100 * right / list.length)); return; }
    const it = list[i];
    host.innerHTML = `<div class="row sp small muted"><span>${i + 1}/${list.length}</span><span>✓ ${right}</span></div><div class="bar" style="margin:8px 0 14px"><i style="width:${100 * i / list.length}%"></i></div>
      <div class="center" style="font-size:2.4rem">${it.e || ''}</div><div class="q center">${it.t}</div>
      <div class="row">${buckets.map((b, k) => `<button class="btn grow ${IS_TEACHER && it.b === k ? 't-ok' : ''}" data-k="${k}">${b}</button>`).join('')}</div><div id="fb"></div>`;
  }
  draw();
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) { if (e.target.closest('#nx')) { i++; draw(); } return; }
    const it = list[i], ok = +b.dataset.k === it.b; if (ok) right++; else Store.mistake(tag);
    $$('[data-k]', host).forEach(x => x.disabled = true);
    b.classList.add(ok ? 'primary' : 'bad');
    $('#fb', host).innerHTML = `<div class="explain ${ok ? 'good' : 'bad'}">${ok ? '✅ ' : '🤔 '}${it.why}</div><button class="btn primary block" id="nx" style="margin-top:10px">הבא ←</button>`;
  });
}

/* התאמת זוגות: בוחרים פריט מימין ואז את התואם משמאל */
function matchGame(root, { pairs, tag, onDone, leftTitle = 'תסמין', rightTitle = 'מנגנון' }) {
  const L = shuffle(pairs.map((p, i) => i)), R = shuffle(pairs.map((p, i) => i));
  let sel = null, done = new Set(), tries = 0, wrong = 0;
  const host = el('<div class="card"></div>'); root.appendChild(host);
  function draw(flash) {
    host.innerHTML = `<p class="instr">בחרו ${leftTitle} ואז את ה${rightTitle} שמתאים לו.</p><div class="row" style="align-items:flex-start;flex-wrap:nowrap">
      <div class="col grow" style="flex:1"><b class="small muted">${leftTitle}</b>${L.map(i => `<button class="sort-item ${sel === i ? 'pick' : ''} ${done.has(i) ? 'used' : ''}" data-l="${i}" ${done.has(i) ? 'disabled' : ''}>${pairs[i][0]}</button>`).join('')}</div>
      <div class="col grow" style="flex:1"><b class="small muted">${rightTitle}</b>${R.map(i => `<button class="sort-item ${done.has(i) ? 'used' : ''} ${IS_TEACHER && sel === i ? 'pick' : ''}" data-r="${i}" ${done.has(i) ? 'disabled' : ''}>${pairs[i][1]}</button>`).join('')}</div></div><div id="fb">${flash || ''}</div>`;
    if (IS_TEACHER) host.insertAdjacentHTML('beforeend', `<div class="tnote"><b>פתרון:</b><ul style="margin:4px 0 0;padding-inline-start:18px">${pairs.map(p => `<li>${p[0]} ← ${p[1]}</li>`).join('')}</ul></div>`);
  }
  draw();
  host.addEventListener('click', e => {
    const l = e.target.closest('[data-l]'), r = e.target.closest('[data-r]');
    if (l) { sel = +l.dataset.l; draw(); return; }
    if (r && sel != null) {
      tries++; const ri = +r.dataset.r;
      if (ri === sel) { done.add(sel); sel = null; if (done.size === pairs.length) { onDone(Math.max(0, Math.round(100 * (pairs.length - wrong) / pairs.length))); return; } draw('<div class="explain good">✅ התאמה נכונה!</div>'); }
      else { wrong++; Store.mistake(tag); draw(`<div class="explain bad">🤔 לא מתאים – נסו שוב.</div>`); }
    }
  });
}

/* מד אופקי */
function meter(label, pct, goodHigh = true) {
  const c = pct >= 80 ? 'var(--good)' : pct >= 45 ? 'var(--gold)' : 'var(--bad)';
  return `<div class="meter"><div class="nm">${label}</div><div class="bar"><i style="width:${clamp(pct, 0, 100)}%;background:${c}"></i></div><b class="small" style="width:38px;text-align:end">${Math.round(pct)}%</b></div>`;
}

/* גרף קו קטן (SVG) */
function lineChart(series, { w = 320, h = 120, yMin = 0, yMax = 100, ref = null, label = '', x0 = 'התחלה', x1 = '' } = {}) {
  const pad = 22, X = (i, n) => pad + (w - pad - 8) * i / Math.max(1, n - 1), Y = v => h - 16 - (h - 28) * (v - yMin) / (yMax - yMin);
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><text x="${w - 6}" y="12" font-size="11" fill="var(--muted)" text-anchor="end">${esc(label)}</text>`;
  if (ref != null) s += `<line x1="${pad}" x2="${w - 8}" y1="${Y(ref)}" y2="${Y(ref)}" stroke="var(--muted)" stroke-dasharray="4 4" stroke-width="1"/>`;
  series.forEach(se => { if (se.pts.length > 1) s += `<polyline fill="none" stroke="${se.color}" stroke-width="2.6" stroke-linejoin="round" points="${se.pts.map((v, i) => X(i, se.n || se.pts.length).toFixed(1) + ',' + Y(clamp(v, yMin, yMax)).toFixed(1)).join(' ')}"/>`; });
  s += `<text x="${pad}" y="${h - 3}" font-size="10" fill="var(--muted)">${x0}</text><text x="${w - 8}" y="${h - 3}" font-size="10" fill="var(--muted)" text-anchor="end">${x1}</text></svg>`;
  return s;
}

/* חלון שיתוף תוצאות */
function shareResultsModal() {
  const code = ResultCode.make();
  const bg = modal(`<h2>שליחת תוצאות למורה</h2><p class="muted small">הקוד מכיל רק את השם שהזנתם, הציונים וסוגי הטעויות. אפשר לשלוח אותו למורה בוואטסאפ או להעתיק.</p>
    <textarea readonly id="code" style="font-size:.8rem;direction:ltr;min-height:90px">${code}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn primary grow" id="sh">📤 שיתוף</button><button class="btn grow" id="cp">📋 העתקה</button></div>
    <a class="btn block" style="margin-top:8px;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(code)}">שליחה בוואטסאפ</a>`);
  $('#cp', bg).onclick = async () => { try { await navigator.clipboard.writeText(code); toast('הועתק ✅'); } catch (e) { $('#code', bg).select(); document.execCommand('copy'); toast('הועתק ✅'); } };
  $('#sh', bg).onclick = async () => { if (navigator.share) { try { await navigator.share({ text: code }); } catch (e) { } } else { $('#cp', bg).click(); } };
}

/* מיון מוצרים לתיבות: בוחרים מוצר ואז לוחצים על התיבה (אפשר גם בלי גרירה, נוח בטלפון) */
function binGame(root, { items, buckets, tag, title, onDone }) {
  const list = shuffle(items.map((x, i) => ({ ...x, _i: i }))); const placed = {}; let sel = null; const wrong = new Set();
  const host = el('<div class="card"></div>'); root.appendChild(host);
  function chip(it, cls = '') { return `<button class="chipx ${cls}" data-c="${it._i}">${it.e || ''} ${it.t}${IS_TEACHER ? ` <small>(← ${buckets[it.b]})</small>` : ''}</button>`; }
  function draw(flash, shakeId) {
    const left = list.filter(x => placed[x._i] == null);
    host.innerHTML = `<p class="instr">${title || 'בחרו פריט ואז לחצו על התיבה שמתאימה לו.'}</p>
      <div class="chip-pool">${left.map(x => chip(x, (sel === x._i ? 'pick ' : '') + (shakeId === x._i ? 'shake' : ''))).join('') || '<span class="muted">כל המוצרים מוינו! 🎉</span>'}</div>
      <div class="bin-row">${buckets.map((b, k) => `<div class="bin" data-b="${k}"><h4>${b}</h4><div class="chip-pool">${list.filter(x => placed[x._i] === k).map(x => chip(x, 'placed')).join('')}</div></div>`).join('')}</div>
      <div id="fb">${flash || ''}</div>`;
    if (!left.length) {
      const n = list.length, pct = Math.round(100 * (n - wrong.size) / n);
      host.insertAdjacentHTML('beforeend', `<div class="explain good"><b>למה?</b><ul style="margin:4px 0 0;padding-inline-start:18px">${items.map(x => `<li>${x.e || ''} ${x.t}: ${x.why}</li>`).join('')}</ul></div><button class="btn primary block" id="go" style="margin-top:10px">המשך ←</button>`);
      $('#go', host).onclick = () => onDone(pct);
    }
  }
  draw();
  host.addEventListener('click', e => {
    const c = e.target.closest('.chip-pool > .chipx:not(.placed)'), b = e.target.closest('[data-b]');
    if (c) { sel = +c.dataset.c; draw(); return; }
    if (b && sel != null) {
      const it = list.find(x => x._i === sel), k = +b.dataset.b;
      if (it.b === k) { placed[sel] = k; sel = null; draw('<div class="explain good">✅ מתאים!</div>'); }
      else { wrong.add(sel); Store.mistake(tag); const id = sel; sel = null; draw('<div class="explain bad">🤔 לא מתאים לתיבה הזו. נסו תיבה אחרת.</div>', id); }
    }
  });
}

/* ===== שלבים: מריץ משחק מכמה שלבים ברצף ומחשב ציון ממוצע =====
   כל שלב: fn(host, done) כאשר done(pct) מקדם לשלב הבא. אחרי השלב האחרון: ctx.finish(ממוצע) */
function runStages(root, ctx, stages, o = {}) {
  const scores = []; let i = 0;
  const host = el('<div></div>'); root.appendChild(host);
  function next() {
    if (i >= stages.length) { ctx.finish(Math.round(scores.filter(x => x != null).reduce((a, b) => a + b, 0) / Math.max(1, scores.filter(x => x != null).length)), o.after || ''); return; }
    const k = i++; host.innerHTML = '';
    if (stages.length > 1) {
      const bar = el(`<div class="row sp stagebar"><span class="small muted">${(stages[k].title || 'שלב')} · ${k + 1} מתוך ${stages.length}</span>${k > 0 ? '<button class="btn small" data-prev>→ לשלב הקודם</button>' : '<span></span>'}</div>`);
      host.appendChild(bar);
      const pb = bar.querySelector('[data-prev]'); if (pb) pb.onclick = () => { i = k - 1; scores.length = Math.min(scores.length, k - 1); next(); window.scrollTo(0, 0); };
    }
    const box = el('<div></div>'); host.appendChild(box);
    stages[k].run(box, p => { scores[k] = p; next(); window.scrollTo(0, 0); });
  }
  next();
}
const runQuizStage = (items, o) => (box, done) => runQuiz(box, { finish: (p, extra) => done(p) }, items, o);

/* ===== טבלת "נחשו לפני שחושפים" =====
   cols: כותרות עמודות. rows: [{label, cells:[{opts:[...], ok:i}], why}]. לחיצה על תא מחליפה בין האפשרויות; "בדיקה" חושפת. */
function predictTable(root, { cols, rows, tag, title, onDone }) {
  const host = el('<div class="card" style="overflow-x:auto;padding:10px"></div>'); root.appendChild(host);
  rows = rows.map(r => ({ ...r, cells: r.cells.map(c => { const ix = shuffle(c.opts.map((_, i) => i)); return { ...c, opts: ix.map(i => c.opts[i]), ok: ix.indexOf(c.ok) }; }) }));
  const sel = rows.map(r => r.cells.map(c => IS_TEACHER ? c.ok : -1)); let checked = false;
  function cell(ri, ci) {
    const c = rows[ri].cells[ci], v = sel[ri][ci];
    const shown = IS_TEACHER ? c.opts[c.ok] : v < 0 ? '?' : c.opts[v];
    let cls = 'pcell' + (v < 0 && !IS_TEACHER ? ' empty' : '');
    if (checked) cls += v === c.ok ? ' ok' : ' no';
    if (IS_TEACHER) cls += ' t-ok';
    return `<button type="button" class="${cls}" data-r="${ri}" data-c="${ci}" ${checked ? 'disabled' : ''}>${shown}${checked && v !== c.ok ? `<small>נכון: ${c.opts[c.ok]}</small>` : ''}</button>`;
  }
  function draw() {
    host.innerHTML = `<p class="instr" style="margin-top:0">${title || 'לחצו על כל תא כדי לבחור תשובה. כל לחיצה מחליפה לאפשרות הבאה, אז אפשר ללחוץ שוב עד שמגיעים לתשובה שלכם. כשכל התאים מלאים, לחצו "בדיקה".'}</p>
      <table class="cmp"><thead><tr><th></th>${cols.map(c => `<th class="small">${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r, ri) => `<tr><th class="small">${r.label}</th>${r.cells.map((_, ci) => `<td>${cell(ri, ci)}</td>`).join('')}${'<td class="small muted">לא נשאל</td>'.repeat(cols.length - r.cells.length)}</tr>`).join('')}</tbody></table>
      <div id="pfb"></div><button class="btn primary block" id="pchk" style="margin-top:12px" ${checked ? 'hidden' : ''}>בדיקה ✔</button>`;
  }
  draw();
  host.addEventListener('click', e => {
    const b = e.target.closest('.pcell'); if (b && !checked) { const r = +b.dataset.r, c = +b.dataset.c, n = rows[r].cells[c].opts.length; sel[r][c] = (sel[r][c] + 1) % n; draw(); return; }
    if (e.target.closest('#pchk')) {
      if (sel.some(r => r.some(v => v < 0))) { toast('מלאו את כל התאים לפני הבדיקה'); return; }
      checked = true; let ok = 0, tot = 0;
      rows.forEach((r, ri) => r.cells.forEach((c, ci) => { tot++; if (sel[ri][ci] === c.ok) ok++; else Store.mistake(r.tag || tag); }));
      draw(); const pct = Math.round(100 * ok / tot);
      $('#pfb', host).innerHTML = `<div class="explain ${pct >= 80 ? 'good' : 'bad'}">${pct === 100 ? '✅ מושלם!' : `${ok} מתוך ${tot} תאים נכונים.`}</div><ul class="small" style="padding-inline-start:20px">${rows.filter(r => r.why).map(r => `<li><b>${r.label}:</b> ${r.why}</li>`).join('')}</ul><button class="btn primary block" id="pgo" style="margin-top:10px">המשך ←</button>`;
      $('#pgo', host).onclick = () => onDone(pct);
    }
  });
  if (IS_TEACHER) { /* מורה: מציג את הפתרון מראש, וממשיך אוטומטית במפתח */ }
}

/* ---- acts.js ---- */
'use strict';
/* ===== מנועי פעילות ייחודיים למעבדה האנדוקרינית =====
   לכל מנוע: act(root, spec) עם spec.onDone(pct). המפתח למורה נבנה ב-ACT_KEYS. */
const ACT_KEYS = {};
const cardIn = root => { const h = el('<div class="card"></div>'); root.appendChild(h); return h; };
const goBtn = (host, label, fn) => { const b = el(`<button class="btn primary block" style="margin-top:12px">${label}</button>`); host.appendChild(b); b.onclick = () => { b.disabled = true; fn(); }; b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return b; };
const exBox = (ok, html) => `<div class="explain ${ok ? 'good' : 'bad'}">${html}</div>`;
const mean = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 100;
const roundHead = (i, n, extra = '') => `<div class="row sp small muted"><span>${n > 1 ? `${i + 1} מתוך ${n}` : ''}</span><span>${extra}</span></div>${n > 1 ? `<div class="bar" style="margin:6px 0 12px"><i style="width:${100 * i / n}%"></i></div>` : ''}`;

/* ---------- תרשים ציר: שלוש תחנות ומשוב. lv: {key:-1|0|1|null} ---------- */
const LVL_ICON = { '-1': '↓', 0: '↔', 1: '↑' };
const LVL_TXT = { '-1': 'נמוך', 0: 'תקין', 1: 'גבוה' };
function lvlBadge(v) { return v == null ? '<span class="lvb q">?</span>' : `<span class="lvb l${v}">${LVL_ICON[v]} ${LVL_TXT[v]}</span>`; }
/* nodes: [{n:'היפותלמוס', ic, h:'TRH', key:'trh', mark:'block'|'extra'|''}] , target: טקסט איבר מטרה */
function axisChart(nodes, lv = {}, o = {}) {
  return `<div class="axc">${nodes.map((x, i) => `<div class="axc-node ${x.mark || ''}"><span class="axc-ic">${x.ic || ''}</span><b>${x.n}</b>${x.note ? `<small>${x.note}</small>` : ''}</div>${x.h ? `<div class="axc-link"><span class="axc-arr">⬇</span><span class="axc-h"><bdi>${x.h}</bdi></span>${lvlBadge(lv[x.key])}</div>` : ''}`).join('')}${o.target ? `<div class="axc-node target"><b>${o.target}</b></div>` : ''}${o.feedback === false ? '' : `<div class="axc-fb">↺ ${o.feedback || 'משוב שלילי: ההורמון הסופי מעכב את התחנות שמעליו'}</div>`}</div>`;
}

/* ---------- 1. שוברים את הציר: מנבאים את כל הרמות ואז רואים ---------- */
function breakAxis(root, spec) {
  const list = spec.shuffle === false ? spec.items : shuffle(spec.items); let i = 0; const scores = [];
  const host = cardIn(root);
  function draw() {
    if (i >= list.length) { spec.onDone(mean(scores)); return; }
    const it = list[i], nodes = it.nodes || spec.nodes, keys = nodes.filter(n => n.h).map(n => n.key);
    const sel = {}; keys.forEach(k => sel[k] = IS_TEACHER ? it.ans[k] : null); let done = false;
    function render() {
      const marked = nodes.map(n => ({ ...n, mark: it.hit && it.hit[n.key || n.id] ? it.hit[n.key || n.id] : '' }));
      host.innerHTML = `${roundHead(i, list.length, spec.title || '')}<div class="q">${it.q}</div>
        ${axisChart(marked, done ? it.ans : sel, { target: spec.target, feedback: spec.feedback })}
        <div class="pred">${nodes.filter(n => n.h).map(n => `<div class="pred-row"><bdi><b>${n.h}</b></bdi><div class="seg">${[1, 0, -1].map(v => `<button type="button" data-k="${n.key}" data-v="${v}" class="${sel[n.key] === v ? 'on' : ''} ${done && it.ans[n.key] === v ? 'okx' : ''} ${done && sel[n.key] === v && it.ans[n.key] !== v ? 'nox' : ''}" ${done ? 'disabled' : ''}>${LVL_ICON[v]} ${LVL_TXT[v]}</button>`).join('')}</div></div>`).join('')}</div><div class="fb"></div>
        ${done ? '' : `<button class="btn primary block" data-chk ${keys.every(k => sel[k] != null) ? '' : 'disabled'}>מריצים את הגוף ▶</button>`}`;
    }
    render();
    host.onclick = e => {
      const b = e.target.closest('[data-v]');
      if (b && !done) { sel[b.dataset.k] = +b.dataset.v; render(); return; }
      if (e.target.closest('[data-chk]') && !done) {
        done = true; const right = keys.filter(k => sel[k] === it.ans[k]).length, pct = Math.round(100 * right / keys.length);
        scores.push(pct); if (pct < 100) Store.mistake(spec.tag); Snd.play(pct === 100 ? 'ok' : 'no');
        render(); $('.fb', host).innerHTML = exBox(pct === 100, `${pct === 100 ? '✅ ניבוי מלא!' : `🤔 ${right} מתוך ${keys.length} נכונים. הכפתורים המסומנים בירוק הם מה שקורה בגוף.`}<div style="margin-top:6px">${it.why}</div>`);
        goBtn($('.fb', host), i === list.length - 1 ? 'המשך ←' : 'לתקלה הבאה ←', () => { i++; draw(); });
      }
    };
  }
  draw();
}
ACT_KEYS.breakAxis = s => `<p class="small"><b>שוברים את הציר:</b></p><ul class="small">${(s.items || []).map(it => `<li>${it.q} <b>${Object.keys(it.ans).map(k => { const n = (it.nodes || s.nodes).find(x => x.key === k); return `${n ? n.h : k} ${LVL_ICON[it.ans[k]]}`; }).join(' · ')}</b><br><span class="muted">${it.why}</span></li>`).join('')}</ul>`;

/* ---------- 2. שרשרת סיבתית עם חוליות חסרות ---------- */
function chainGame(root, spec) {
  const rounds = spec.rounds; let i = 0; const scores = [];
  const host = cardIn(root);
  function draw() {
    if (i >= rounds.length) { spec.onDone(mean(scores)); return; }
    const r = rounds[i], blanks = r.blanks;
    const bank = shuffle(blanks.map(b => r.chain[b]).concat(r.extra || []));
    const fill = {}; if (IS_TEACHER) blanks.forEach(b => fill[b] = r.chain[b]);
    let sel = blanks.find(b => fill[b] == null), done = false;
    function render() {
      host.innerHTML = `${roundHead(i, rounds.length)}<div class="q">${r.title}</div><p class="instr">לחצו על חוליה ריקה, ואז על המשפט שמשלים אותה.</p>
        <ol class="chain">${r.chain.map((t, k) => { const isB = blanks.includes(k); if (!isB) return `<li><span>${t}</span></li>`; const v = fill[k]; const cls = done ? (v === r.chain[k] ? 'ok' : 'no') : (sel === k ? 'pick' : ''); return `<li><button type="button" class="chain-blank ${cls}" data-b="${k}">${v || '❓ חוליה חסרה'}${done && v !== r.chain[k] ? `<small>נכון: ${r.chain[k]}</small>` : ''}</button></li>`; }).join('')}</ol>
        ${done ? '' : `<div class="chip-pool">${bank.map((t, k) => `<button type="button" class="chipx ${Object.values(fill).includes(t) ? 'placed' : ''}" data-o="${k}">${t}</button>`).join('')}</div><button class="btn primary block" data-chk style="margin-top:12px" ${blanks.every(b => fill[b]) ? '' : 'disabled'}>בדיקה ✔</button>`}<div class="fb"></div>`;
    }
    render();
    host.onclick = e => {
      if (done) return;
      const b = e.target.closest('[data-b]'), o = e.target.closest('[data-o]');
      if (b) { const k = +b.dataset.b; if (fill[k]) delete fill[k]; sel = k; render(); return; }
      if (o) { const t = bank[+o.dataset.o]; if (Object.values(fill).includes(t)) return; if (sel == null) sel = blanks.find(x => !fill[x]); if (sel == null) return; fill[sel] = t; sel = blanks.find(x => !fill[x]); render(); return; }
      if (e.target.closest('[data-chk]')) {
        done = true; const right = blanks.filter(k => fill[k] === r.chain[k]).length, pct = Math.round(100 * right / blanks.length);
        scores.push(pct); if (pct < 100) Store.mistake(spec.tag); Snd.play(pct === 100 ? 'ok' : 'no'); render();
        $('.fb', host).innerHTML = exBox(pct === 100, `${pct === 100 ? '✅ השרשרת שלמה!' : '🤔 קראו את השרשרת הנכונה מלמעלה למטה.'}<div style="margin-top:6px">${r.why}</div>`);
        goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); });
      }
    };
  }
  draw();
}
ACT_KEYS.chainGame = s => (s.rounds || []).map(r => `<p class="small"><b>שרשרת: ${r.title}</b></p><ol class="small">${r.chain.map((t, k) => `<li>${r.blanks.includes(k) ? `<b>${t}</b>` : t}</li>`).join('')}</ol>`).join('');

/* ---------- 3. מצאו את הטעות בהסבר ---------- */
function errorGame(root, spec) {
  const rounds = spec.rounds; let i = 0; const scores = [];
  const host = cardIn(root);
  function draw() {
    if (i >= rounds.length) { spec.onDone(mean(scores)); return; }
    const r = rounds[i]; let done = false;
    host.innerHTML = `${roundHead(i, rounds.length)}<div class="q">🕵️ ${r.who || 'תלמיד/ה'} כתב/ה את ההסבר הזה. יש בו משפט שגוי אחד. לחצו עליו.</div><div class="col">${r.sentences.map((t, k) => `<button type="button" class="sort-item errline ${IS_TEACHER && k === r.bad ? 't-ok' : ''}" data-s="${k}">${t}</button>`).join('')}</div><div class="fb"></div>`;
    host.onclick = e => {
      const b = e.target.closest('[data-s]'); if (!b || done) return; done = true;
      const ok = +b.dataset.s === r.bad; scores.push(ok ? 100 : 0); if (!ok) Store.mistake(spec.tag); Snd.play(ok ? 'ok' : 'no');
      $$('[data-s]', host).forEach((x, k) => { x.disabled = true; if (k === r.bad) x.classList.add('bad'); });
      if (!ok) b.classList.add('pick');
      $('.fb', host).innerHTML = exBox(ok, `${ok ? '✅ תפסתם את הטעות!' : '🤔 הטעות במשפט המסומן באדום.'}<div style="margin-top:6px"><b>הנוסח הנכון:</b> ${r.fix}</div>${r.why ? `<div style="margin-top:4px">${r.why}</div>` : ''}`);
      goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); });
    };
  }
  draw();
}
ACT_KEYS.errorGame = s => `<p class="small"><b>מצאו את הטעות:</b></p><ul class="small">${(s.rounds || []).map(r => `<li><s>${r.sentences[r.bad]}</s><br>תיקון: <b>${r.fix}</b></li>`).join('')}</ul>`;

/* ---------- 4. האם זה מספיק כדי להחליט? ---------- */
function enoughGame(root, spec) {
  const rounds = spec.rounds; let i = 0; const scores = [];
  const host = cardIn(root);
  function draw() {
    if (i >= rounds.length) { spec.onDone(mean(scores)); return; }
    const r = rounds[i]; let first = null;
    host.innerHTML = `${roundHead(i, rounds.length)}<div class="story">${r.story}</div>${r.vals ? labMini(r.vals, r.sex) : ''}<div class="q" style="margin-top:12px">מסקנה מוצעת: "${r.claim}". האם הנתונים מספיקים כדי לקבוע אותה?</div>
      <div class="row">${[['כן, מספיק', true], ['לא, חסר מידע', false]].map(([t, v]) => `<button class="btn grow ${IS_TEACHER && v === r.enough ? 't-ok' : ''}" data-e="${v}">${t}</button>`).join('')}</div><div class="fb"></div>`;
    host.onclick = e => {
      const b = e.target.closest('[data-e]'); if (!b || first != null) return;
      first = (b.dataset.e === 'true') === r.enough; if (!first) Store.mistake(spec.tag); Snd.play(first ? 'ok' : 'no');
      $$('[data-e]', host).forEach(x => x.disabled = true); b.classList.add(first ? 'primary' : 'bad');
      const fb = $('.fb', host);
      fb.innerHTML = exBox(first, `${first ? '✅ ' : '🤔 '}${r.why}`);
      if (r.follow) {
        const box = el('<div style="margin-top:12px"></div>'); fb.appendChild(box);
        mcq(box, { ...r.follow, tag: spec.tag, onDone: ok => { scores.push((first ? 50 : 0) + (ok ? 50 : 0)); goBtn(box, 'המשך ←', () => { i++; draw(); }); } });
      } else { scores.push(first ? 100 : 0); goBtn(fb, 'המשך ←', () => { i++; draw(); }); }
    };
  }
  draw();
}
ACT_KEYS.enoughGame = s => `<p class="small"><b>האם זה מספיק?</b></p><ul class="small">${(s.rounds || []).map(r => `<li>${r.story} ← "${r.claim}": <b>${r.enough ? 'מספיק' : 'לא מספיק'}</b>. ${r.why}${r.follow ? `<br>המשך: <b>${r.follow.options.find(o => o.ok).t}</b>` : ''}</li>`).join('')}</ul>`;

/* ---------- 5. מה לא ישתנה? ---------- */
function unchangedGame(root, spec) {
  const rounds = spec.rounds; let i = 0; const scores = [];
  const host = cardIn(root);
  function draw() {
    if (i >= rounds.length) { spec.onDone(mean(scores)); return; }
    const r = rounds[i], items = shuffle(r.items); const sel = new Set(); let done = false;
    if (IS_TEACHER) items.forEach((x, k) => { if (x.same) sel.add(k); });
    function render() {
      host.innerHTML = `${roundHead(i, rounds.length)}<div class="story">${r.change}</div><div class="q" style="margin-top:10px">🧊 מה <u>לא</u> ישתנה? סמנו את כל מה שיישאר כמו שהיה.</div>
        <div class="col">${items.map((x, k) => `<button type="button" class="sort-item ${sel.has(k) ? 'pick' : ''} ${done ? (x.same === sel.has(k) ? 'okline' : 'noline') : ''}" data-u="${k}" ${done ? 'disabled' : ''}>${sel.has(k) ? '☑' : '☐'} ${x.t}${done ? `<small>${x.same ? '🧊 לא משתנה. ' : '🔁 משתנה. '}${x.why}</small>` : ''}</button>`).join('')}</div><div class="fb"></div>${done ? '' : `<button class="btn primary block" data-chk style="margin-top:12px">בדיקה ✔</button>`}`;
    }
    render();
    host.onclick = e => {
      const b = e.target.closest('[data-u]');
      if (b && !done) { const k = +b.dataset.u; sel.has(k) ? sel.delete(k) : sel.add(k); render(); return; }
      if (e.target.closest('[data-chk]') && !done) {
        done = true; const right = items.filter((x, k) => x.same === sel.has(k)).length, pct = Math.round(100 * right / items.length);
        scores.push(pct); if (pct < 100) Store.mistake(spec.tag); Snd.play(pct === 100 ? 'ok' : 'no'); render();
        $('.fb', host).innerHTML = exBox(pct >= 75, `${pct === 100 ? '✅ מדויק!' : `${right} מתוך ${items.length} סומנו נכון.`} ${r.why || ''}`);
        goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); });
      }
    };
  }
  draw();
}
ACT_KEYS.unchangedGame = s => `<p class="small"><b>מה לא ישתנה:</b></p><ul class="small">${(s.rounds || []).map(r => `<li>${r.change}<br>לא משתנה: <b>${r.items.filter(x => x.same).map(x => x.t).join(' · ')}</b></li>`).join('')}</ul>`;

/* ---------- 6. חסימה והצלה: איפה התקלה, ומה יעקוף אותה ---------- */
function rescueGame(root, spec) {
  const rounds = spec.rounds; let i = 0; const scores = [];
  const host = cardIn(root);
  const path = (r, rescued, give) => `<div class="path">${r.path.map((p, k) => `${k ? '<span class="path-arr">⬇</span>' : ''}<div class="path-node ${k === r.block ? 'blocked' : ''} ${rescued && k > r.block ? 'on' : (!rescued && k > r.block ? 'off' : '')}">${k === r.block ? '⛔ ' : ''}${p}${give != null && give === k ? '<span class="path-give">💉 כאן נכנס הטיפול</span>' : ''}</div>`).join('')}</div>`;
  function draw() {
    if (i >= rounds.length) { spec.onDone(mean(scores)); return; }
    const r = rounds[i]; let tries = 0, done = false;
    host.innerHTML = `${roundHead(i, rounds.length)}<div class="story">${r.story}</div><div id="pth">${path(r, false)}</div><div class="q" style="margin-top:12px">${r.q || 'איזו התערבות תחזיר את הפעולה בסוף המסלול?'}</div><div class="col">${shuffle(r.options.map((o, k) => k)).map(k => `<button type="button" class="opt ${IS_TEACHER && r.options[k].ok ? 't-ok' : ''}" data-o="${k}"><span>${r.options[k].t}</span></button>`).join('')}</div><div class="fb"></div>`;
    host.onclick = e => {
      const b = e.target.closest('[data-o]'); if (!b || done || b.disabled) return;
      const o = r.options[+b.dataset.o]; tries++; b.disabled = true; b.classList.add(o.ok ? 'ok' : 'no'); Snd.play(o.ok ? 'ok' : 'no');
      $('#pth', host).innerHTML = path(r, o.ok, o.at);
      if (o.ok) { done = true; scores.push(tries === 1 ? 100 : tries === 2 ? 50 : 20); $$('[data-o]', host).forEach(x => x.disabled = true); $('.fb', host).innerHTML = exBox(true, `✅ ההצלה עבדה! ${o.why}${r.lesson ? `<div style="margin-top:6px">💡 ${r.lesson}</div>` : ''}`); goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); }); }
      else { Store.mistake(spec.tag); $('.fb', host).innerHTML = exBox(false, `🤔 לא עזר. ${o.why} נסו התערבות אחרת.`); }
    };
  }
  draw();
}
ACT_KEYS.rescueGame = s => `<p class="small"><b>חסימה והצלה:</b></p><ul class="small">${(s.rounds || []).map(r => `<li>${r.story}<br>תקלה: ${r.path[r.block]} · הצלה: <b>${r.options.find(o => o.ok).t}</b></li>`).join('')}</ul>`;

/* ---------- 7. מעקב לאורך זמן ---------- */
function followUp(root, spec) {
  let i = 0; const scores = []; const host = cardIn(root);
  const chart = n => {
    if (!spec.track) return '';
    const T = spec.track, pts = spec.visits.slice(0, n + 1).map(v => v.vals[T.key]);
    const W = 320, H = 130, X = k => 34 + (W - 50) * k / Math.max(1, spec.visits.length - 1), Y = v => H - 22 - (H - 40) * (clamp(v, T.min, T.max) - T.min) / (T.max - T.min);
    const [lo, hi] = labRange(T.key, spec.sex);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="מעקב ${LAB[T.key].n}"><rect x="34" y="${Y(hi)}" width="${W - 50}" height="${Y(lo) - Y(hi)}" class="ch-band"/><text x="${W - 6}" y="12" text-anchor="end" class="ch-t">${LAB[T.key].n} לאורך המעקב (הפס: טווח תקין)</text><polyline class="ch-line" points="${pts.map((v, k) => X(k) + ',' + Y(v)).join(' ')}"/>${pts.map((v, k) => `<circle cx="${X(k)}" cy="${Y(v)}" r="4.5" class="ch-dot"/><text x="${X(k)}" y="${Y(v) - 8}" text-anchor="middle" class="ch-t">${v}</text>`).join('')}${spec.visits.map((v, k) => `<text x="${X(k)}" y="${H - 6}" text-anchor="middle" class="ch-t">${v.short || k + 1}</text>`).join('')}</svg>`;
  };
  function draw() {
    if (i >= spec.visits.length) { spec.onDone(mean(scores)); return; }
    const v = spec.visits[i];
    host.innerHTML = `${i === 0 ? `<div class="story">${spec.intro}</div>` : ''}<div class="visit"><b>📅 ${v.when}</b><p style="margin:6px 0">${v.text}</p></div>${chart(i)}${labMini(v.vals, spec.sex)}<div class="qh"></div>`;
    mcq($('.qh', host), { q: v.q, tag: spec.tag, options: v.options, onDone: ok => { scores.push(ok ? 100 : 0); goBtn($('.qh', host), i === spec.visits.length - 1 ? 'לסיום המעקב ←' : 'לביקור הבא ←', () => { i++; draw(); host.scrollIntoView({ block: 'start' }); }); } });
  }
  draw();
}
ACT_KEYS.followUp = s => `<p class="small"><b>מעקב:</b> ${s.intro || ''}</p><ol class="small">${(s.visits || []).map(v => `<li>${v.when}: ${v.q} <b>${v.options.find(o => o.ok).t}</b></li>`).join('')}</ol>`;

/* ---------- 8. עדכון אבחנה: מידע חדש, והאבחנה המובילה מתעדכנת ---------- */
function dxUpdate(root, spec) {
  let i = 0; const scores = []; let r = 0; const host = cardIn(root);
  function drawCase() {
    if (r >= spec.cases.length) { spec.onDone(mean(scores)); return; }
    const c = spec.cases[r]; i = 0;
    host.innerHTML = `${roundHead(r, spec.cases.length)}<div class="q">🔄 ${c.title}</div><p class="instr">אחרי כל מידע חדש בוחרים את ההשערה המובילה. מותר, ואפילו רצוי, לשנות דעה כשמגיע מידע חדש.</p><div class="steps"></div>`;
    step(c);
  }
  function step(c) {
    const s = c.steps[i], box = el(`<div class="dxstep"><div class="visit"><b>${i + 1}. ${s.label}</b><div>${s.info}</div></div><div class="col">${c.options.map((o, k) => `<button type="button" class="opt ${IS_TEACHER && k === s.best ? 't-ok' : ''}" data-k="${k}"><span>${o}</span></button>`).join('')}</div><div class="fb"></div></div>`);
    $('.steps', host).appendChild(box); if (i) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    let done = false;
    box.onclick = e => {
      const b = e.target.closest('[data-k]'); if (!b || done) return; done = true;
      const ok = (s.also || []).concat(s.best).includes(+b.dataset.k); scores.push(ok ? 100 : 0); if (!ok) Store.mistake(spec.tag); Snd.play(ok ? 'ok' : 'no');
      $$('[data-k]', box).forEach((x, k) => { x.disabled = true; if (k === s.best) x.classList.add('ok'); }); if (!ok) b.classList.add('no');
      $('.fb', box).innerHTML = exBox(ok, `${ok ? '✅ ' : '🤔 '}${s.why}`);
      const last = i === c.steps.length - 1;
      goBtn($('.fb', box), last ? 'המשך ←' : 'לקבל מידע נוסף ←', () => { if (last) { r++; drawCase(); host.scrollIntoView({ block: 'start' }); } else { i++; step(c); } });
    };
  }
  drawCase();
}
ACT_KEYS.dxUpdate = s => (s.cases || []).map(c => `<p class="small"><b>עדכון אבחנה: ${c.title}</b></p><ol class="small">${c.steps.map(t => `<li>${t.label}: ${t.info} ← <b>${c.options[t.best]}</b></li>`).join('')}</ol>`).join('');

/* ---------- 9. ניבוי על גרף: בוחרים את העקומה ---------- */
function miniCurve(c, o) {
  const W = 300, H = 120, X = k => 30 + (W - 40) * k / (c.pts.length - 1), Y = v => H - 20 - (H - 32) * (clamp(v, o.yMin, o.yMax) - o.yMin) / (o.yMax - o.yMin);
  const line = (pts, cls) => `<polyline class="${cls}" points="${pts.map((v, k) => X(k) + ',' + Y(v)).join(' ')}"/>`;
  return `<svg class="chart curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.yLabel || ''}">${o.ref != null ? `<line x1="30" x2="${W - 10}" y1="${Y(o.ref)}" y2="${Y(o.ref)}" class="ch-ref"/>` : ''}<line x1="30" x2="30" y1="8" y2="${H - 20}" class="ch-ax"/><line x1="30" x2="${W - 10}" y1="${H - 20}" y2="${H - 20}" class="ch-ax"/>${c.base ? line(c.base, 'ch-base') : ''}${line(c.pts, 'ch-line')}${(o.marks || []).map(m => `<line x1="${X(m.at)}" x2="${X(m.at)}" y1="10" y2="${H - 20}" class="ch-mark"/><text x="${X(m.at)}" y="9" class="ch-t" text-anchor="middle">${m.t}</text>`).join('')}<text x="${W - 10}" y="${H - 5}" text-anchor="end" class="ch-t">${o.xLabel || 'זמן ←'}</text><text x="4" y="${H - 5}" class="ch-t">${o.yLabel || ''}</text></svg>`;
}
function curveGame(root, spec) {
  const rounds = spec.rounds; let i = 0; const scores = []; const host = cardIn(root);
  function draw() {
    if (i >= rounds.length) { spec.onDone(mean(scores)); return; }
    const r = rounds[i], order = shuffle(r.curves.map((_, k) => k)); let done = false;
    host.innerHTML = `${roundHead(i, rounds.length)}<div class="q">📈 ${r.q}</div>${r.legend ? `<p class="small muted">${r.legend}</p>` : ''}<div class="curves">${order.map((k, n) => `<button type="button" class="curve-opt ${IS_TEACHER && k === r.ok ? 't-ok' : ''}" data-k="${k}"><span class="small muted">גרף ${n + 1}</span>${miniCurve(r.curves[k], r)}</button>`).join('')}</div><div class="fb"></div>`;
    host.onclick = e => {
      const b = e.target.closest('[data-k]'); if (!b || done) return; done = true;
      const ok = +b.dataset.k === r.ok; scores.push(ok ? 100 : 0); if (!ok) Store.mistake(spec.tag); Snd.play(ok ? 'ok' : 'no');
      $$('[data-k]', host).forEach(x => { x.disabled = true; if (+x.dataset.k === r.ok) x.classList.add('ok'); }); if (!ok) b.classList.add('no');
      $('.fb', host).innerHTML = exBox(ok, `${ok ? '✅ ' : '🤔 '}${r.why}`);
      goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); host.scrollIntoView({ block: 'start' }); });
    };
  }
  draw();
}
ACT_KEYS.curveGame = s => `<p class="small"><b>ניבוי על גרף:</b></p><ul class="small">${(s.rounds || []).map(r => `<li>${r.q}<br><b>${r.curves[r.ok].d || ''}</b> ${r.why}</li>`).join('')}</ul>`;

/* ---------- 10. מפת גוף: חוקרים אזור אחר אזור ---------- */
const BODY_SVG = `<svg viewBox="0 0 200 420" class="bodysvg" aria-hidden="true"><path d="M100 8c20 0 32 15 32 36 0 17-8 30-18 35v10c22 3 42 11 48 26 7 20 12 66 16 112 1 11-13 14-16 3l-16-78c-3 30-6 52-3 70 5 28 4 52 1 78l-7 106c-1 14-22 14-23 0l-8-100c-1-9-10-9-11 0l-8 100c-1 14-22 14-23 0l-7-106c-3-26-4-50 1-78 3-18 0-40-3-70l-16 78c-3 11-17 8-16-3 4-46 9-92 16-112 6-15 26-23 48-26V79C76 74 68 61 68 44 68 23 80 8 100 8z"/></svg>`;
/* גוררים תסמין אל האיבר שבו הוא נוצר. אפשר גם בשתי לחיצות. אחרי הנחה נכונה מוצג המנגנון */
function organDrag(root, spec) {
  const rounds = spec.rounds; let i = 0; const scores = [];
  const host = cardIn(root);
  function draw() {
    if (i >= rounds.length) { spec.onDone(mean(scores)); return; }
    const r = rounds[i], order = shuffle(r.items.map((_, k) => k)), placed = new Set(); let sel = null, wrong = 0, note = '';
    function render() {
      const left = order.filter(k => !placed.has(k));
      host.innerHTML = `${roundHead(i, rounds.length)}<div class="q">${r.title}</div><p class="instr">גררו כל תסמין אל האיבר בגוף (או לחצו על התסמין ואז על האיבר).</p>
        <div class="odrag"><div class="bodyfig">${BODY_SVG}${spec.zones.map((z, k) => { const n = r.items.filter((x, j) => x.z === k && placed.has(j)).length; return `<button type="button" class="bspot ozone ${n ? 'seen' : ''} ${IS_TEACHER && sel != null && r.items[sel].z === k ? 'on' : ''}" data-z="${k}" style="left:${z.x}%;top:${z.y}%" aria-label="${z.n}">${z.ic}${n ? `<i class="ocount">${n}</i>` : ''}<span class="oname">${z.n}</span></button>`; }).join('')}</div>
        <div class="chip-pool opool">${left.map(k => `<button type="button" class="chipx ochip ${sel === k ? 'pick' : ''}" data-c="${k}">${r.items[k].t}</button>`).join('')}</div></div>
        <div class="ofb" aria-live="polite">${note}</div>
        ${left.length ? '' : `<details class="explain" open><summary>כל התסמינים והמנגנונים</summary><ul class="small">${r.items.map(x => `<li><b>${x.t}</b> (${spec.zones[x.z].n}): ${x.why}</li>`).join('')}</ul></details><button type="button" class="btn primary block" data-next style="margin-top:10px">המשך ←</button>`}`;
    }
    function drop(k, z) {
      if (k == null || placed.has(k)) return;
      const it = r.items[k];
      if (it.z === z) { placed.add(k); sel = null; Snd.play('ok'); note = exBox(true, `✅ <b>${it.t}</b>: ${it.why}`); if (placed.size === r.items.length) scores.push(Math.max(0, Math.round(100 * (r.items.length - wrong) / r.items.length))); }
      else { wrong++; Store.mistake(spec.tag); Snd.play('no'); sel = k; note = exBox(false, `🤔 <b>${it.t}</b> לא נוצר שם. חשבו על איזה איבר ההורמון פועל.`); }
      render();
    }
    render();
    host.onclick = e => {
      if (e.target.closest('[data-next]')) { i++; draw(); host.scrollIntoView({ block: 'start' }); return; }
      const c = e.target.closest('[data-c]'), z = e.target.closest('[data-z]');
      if (c) { sel = +c.dataset.c; $$('[data-c]', host).forEach(x => x.classList.toggle('pick', x === c)); return; }
      if (z) drop(sel, +z.dataset.z);
    };
    host.onpointerdown = e => {
      const c = e.target.closest('[data-c]'); if (!c || e.button > 0) return;
      const k = +c.dataset.c, x0 = e.clientX, y0 = e.clientY; let ghost = null;
      const move = ev => {
        if (!ghost) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return; ghost = el(`<div class="lg-ghost">${r.items[k].t}</div>`); document.body.appendChild(ghost); }
        ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
      };
      const end = ev => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
        if (!ghost) return; ghost.remove();
        const t = ev.type === 'pointerup' && document.elementFromPoint(ev.clientX, ev.clientY); const z = t && t.closest('[data-z]');
        if (z && host.contains(z)) drop(k, +z.dataset.z);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    };
  }
  draw();
}
ACT_KEYS.organDrag = s => `<p class="small"><b>גוררים אל הגוף:</b></p>${(s.rounds || []).map(r => `<p class="small">${r.title}</p><ul class="small">${r.items.map(x => `<li><b>${x.t}</b> ← ${s.zones[x.z].n}. ${x.why}</li>`).join('')}</ul>`).join('')}`;
function bodyMap(root, spec) {
  const host = cardIn(root); const seen = new Set(); let cur = null;
  function draw() {
    host.innerHTML = `<p class="instr">${spec.title || 'לחצו על כל נקודה בגוף כדי לחקור אותה.'}</p><div class="bodywrap"><div class="bodyfig">${BODY_SVG}${spec.spots.map((s, k) => `<button type="button" class="bspot ${seen.has(k) ? 'seen' : ''} ${cur === k ? 'on' : ''}" data-s="${k}" style="left:${s.x}%;top:${s.y}%" aria-label="${s.n}">${s.ic}</button>`).join('')}</div>
      <div class="bodyinfo">${cur == null ? '<p class="muted">בחרו נקודה 👈</p>' : `<h3>${spec.spots[cur].ic} ${spec.spots[cur].n}</h3>${spec.spots[cur].html}`}</div></div>
      <div class="small muted">${seen.size} מתוך ${spec.spots.length} נחקרו</div>${seen.size === spec.spots.length || IS_TEACHER ? '<button class="btn primary block" data-go style="margin-top:10px">חקרתי הכול, ממשיכים ←</button>' : ''}`;
  }
  draw();
  host.onclick = e => { const b = e.target.closest('[data-s]'); if (b) { cur = +b.dataset.s; seen.add(cur); draw(); return; } if (e.target.closest('[data-go]')) spec.onDone(100); };
}
ACT_KEYS.bodyMap = s => `<p class="small"><b>מפת גוף:</b></p><ul class="small">${(s.spots || []).map(x => `<li><b>${x.n}:</b> ${x.html}</li>`).join('')}</ul>`;

/* ---------- 11. מיקום בטבלה דו-ממדית ---------- */
function gridPlace(root, spec) {
  const list = shuffle(spec.patients); let i = 0, right = 0; const host = cardIn(root); const placed = [];
  function draw(flash) {
    const it = list[i];
    host.innerHTML = `<p class="instr">${spec.title}</p>${it ? `<div class="story">${it.t}</div>` : ''}
      <div class="gridp-wrap"><table class="gridp"><caption class="small muted">${spec.xTitle}</caption><thead><tr><th class="small">${spec.yTitle}</th>${spec.x.map(v => `<th class="small">${v}</th>`).join('')}</tr></thead><tbody>${spec.y.map((yv, yi) => `<tr><th class="small">${yv}</th>${spec.x.map((_, xi) => { const here = placed.filter(p => p.x === xi && p.y === yi); const hint = IS_TEACHER && it && it.x === xi && it.y === yi; return `<td><button type="button" class="gcell ${hint ? 't-ok' : ''}" data-x="${xi}" data-y="${yi}" aria-label="${yv}, ${spec.x[xi]}">${here.map(p => `<span class="gtag">${p.tag}</span>`).join('') || '+'}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div><div class="fb">${flash || ''}</div>`;
  }
  draw();
  let lock = false;
  host.onclick = e => {
    const b = e.target.closest('[data-x]'); if (!b || lock || i >= list.length) return;
    lock = true; const it = list[i], ok = +b.dataset.x === it.x && +b.dataset.y === it.y;
    if (ok) right++; else Store.mistake(spec.tag); Snd.play(ok ? 'ok' : 'no');
    placed.push({ x: it.x, y: it.y, tag: it.tag });
    const msg = exBox(ok, `${ok ? '✅ ' : `🤔 המקום הנכון: ${spec.y[it.y]} ו-${spec.x[it.x]}. `}<b>${it.tag}:</b> ${it.why}`);
    i++; draw(msg);
    const story = $('.story', host); if (story) story.style.display = 'none';
    goBtn($('.fb', host), i >= list.length ? 'המשך ←' : 'למטופל הבא ←', () => { lock = false; if (i >= list.length) spec.onDone(Math.round(100 * right / list.length)); else draw(); });
  };
}
ACT_KEYS.gridPlace = s => `<p class="small"><b>${s.title}</b></p><ul class="small">${(s.patients || []).map(p => `<li>${p.t} ← <b>${s.y[p.y]} · ${s.x[p.x]} (${p.tag})</b></li>`).join('')}</ul>`;

/* ---------- 12. אותו תסמין, שלושה מטופלים: קונים בדיקות ומאבחנים ---------- */
function sameSymptom(root, spec) {
  const host = cardIn(root); const bought = spec.patients.map(() => new Set()), answers = spec.patients.map(() => null); let cur = 0;
  function render() {
    const p = spec.patients[cur], total = bought.reduce((s, x) => s + x.size, 0);
    host.innerHTML = `<div class="story">${spec.intro}</div><div class="row" style="gap:6px;margin:8px 0">${spec.patients.map((x, k) => `<button type="button" class="btn sm grow ${k === cur ? 'primary' : ''}" data-p="${k}">${x.name}${answers[k] != null ? ' ✓' : ''}</button>`).join('')}</div>
      <div class="visit"><b>${p.name}, ${p.age}</b><div>${p.story}</div></div>
      <p class="small muted">בדיקות שהוזמנו עד עכשיו: ${total}. מי שמאבחן עם פחות בדיקות מקבל בונוס.</p>
      <div class="chip-pool">${spec.tests.map(t => `<button type="button" class="chipx ${bought[cur].has(t.k) ? 'placed' : ''}" data-t="${t.k}" ${bought[cur].has(t.k) ? 'disabled' : ''}>🧪 ${t.n}</button>`).join('')}</div>
      <div class="res">${spec.tests.filter(t => bought[cur].has(t.k)).map(t => `<div class="slip"><b>${t.n}</b><div>${p.results[t.k]}</div></div>`).join('')}</div>
      <div class="q" style="margin-top:12px">מה הסיבה לתסמין אצל ${p.name}?</div><div class="col">${spec.options.map((o, k) => `<button type="button" class="opt ${answers[cur] != null && k === p.dx ? 'ok' : ''} ${answers[cur] === k && k !== p.dx ? 'no' : ''} ${IS_TEACHER && k === p.dx ? 't-ok' : ''}" data-a="${k}" ${answers[cur] != null ? 'disabled' : ''}><span>${o}</span></button>`).join('')}</div>
      <div class="fb">${answers[cur] != null ? exBox(answers[cur] === p.dx, `${answers[cur] === p.dx ? '✅ ' : '🤔 '}${p.why}`) : ''}</div>`;
    if (answers.every(a => a != null)) {
      const right = answers.filter((a, k) => a === spec.patients[k].dx).length;
      const eff = total <= spec.par ? 1 : Math.max(.8, 1 - (total - spec.par) * .04);
      const pct = Math.round(100 * (right / answers.length) * eff);
      $('.fb', host).insertAdjacentHTML('beforeend', `<div class="explain"><b>טבלת ההשוואה:</b>${spec.table}</div>`);
      goBtn($('.fb', host), 'המשך ←', () => spec.onDone(pct));
    }
  }
  render();
  host.onclick = e => {
    const p = e.target.closest('[data-p]'), t = e.target.closest('[data-t]'), a = e.target.closest('[data-a]');
    if (p) { cur = +p.dataset.p; render(); }
    else if (t && !t.disabled) { bought[cur].add(t.dataset.t); render(); }
    else if (a && answers[cur] == null) { answers[cur] = +a.dataset.a; const ok = answers[cur] === spec.patients[cur].dx; if (!ok) Store.mistake(spec.tag); Snd.play(ok ? 'ok' : 'no'); render(); }
  };
}
ACT_KEYS.sameSymptom = s => `<p class="small"><b>אותו תסמין:</b> ${s.intro || ''}</p><ul class="small">${(s.patients || []).map(p => `<li>${p.name}: <b>${s.options[p.dx]}</b>. ${p.why}</li>`).join('')}</ul>${s.table || ''}`;

/* ---------- 13. התאמה משולשת: תמונה, דף מעבדה וסיפור ---------- */
function tripleMatch(root, spec) {
  const host = cardIn(root); const P = spec.items; const labOrder = shuffle(P.map((_, k) => k)), storyOrder = shuffle(P.map((_, k) => k)), order = shuffle(P.map((_, k) => k));
  let i = 0, right = 0;
  function draw() {
    if (i >= order.length) { spec.onDone(Math.round(100 * right / (order.length * 2))); return; }
    const t = order[i], it = P[t]; let lab = null, st = null, done = false;
    function render() {
      const opt = (arr, kind, sel) => arr.map((k, n) => `<button type="button" class="match-opt ${sel === k ? 'pick' : ''} ${done && k === t ? 'okline' : ''} ${done && sel === k && k !== t ? 'noline' : ''} ${IS_TEACHER && k === t ? 't-ok' : ''}" data-${kind}="${k}" ${done ? 'disabled' : ''}><b>${kind === 'l' ? 'דף מעבדה' : 'סיפור'} ${'אבגדהוז'[n]}</b>${kind === 'l' ? P[k].lab : `<span>${P[k].story}</span>`}</button>`).join('');
      host.innerHTML = `${roundHead(i, order.length)}<div class="q">🧩 לפניכם ממצא. מצאו את דף המעבדה ואת הסיפור שמתאימים לאותו אדם.</div><div class="finding">${it.pic && ART[it.pic] ? `<img class="zoomable" src="${ART[it.pic]}" alt="ממצא">` : `<div class="finding-ic">${it.ic}</div>`}<p>${it.finding}</p></div>
        <h4>דפי מעבדה</h4><div class="match-grid">${opt(labOrder, 'l', lab)}</div><h4 style="margin-top:12px">סיפורים</h4><div class="match-grid">${opt(storyOrder, 's', st)}</div><div class="fb"></div>
        ${done ? '' : `<button class="btn primary block" data-chk style="margin-top:12px" ${lab != null && st != null ? '' : 'disabled'}>בדיקה ✔</button>`}`;
    }
    render();
    host.onclick = e => {
      if (done) return;
      const l = e.target.closest('[data-l]'), s = e.target.closest('[data-s]');
      if (l) { lab = +l.dataset.l; render(); } else if (s) { st = +s.dataset.s; render(); }
      else if (e.target.closest('[data-chk]')) {
        done = true; const n = (lab === t ? 1 : 0) + (st === t ? 1 : 0); right += n; if (n < 2) Store.mistake(spec.tag); Snd.play(n === 2 ? 'ok' : 'no'); render();
        $('.fb', host).innerHTML = exBox(n === 2, `${n === 2 ? '✅ ' : '🤔 '}<b>${it.dx}.</b> ${it.why}`);
        goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); host.scrollIntoView({ block: 'start' }); });
      }
    };
  }
  draw();
}
ACT_KEYS.tripleMatch = s => `<p class="small"><b>התאמה משולשת:</b></p><ul class="small">${(s.items || []).map(x => `<li><b>${x.dx}:</b> ${x.finding} / ${x.story}</li>`).join('')}</ul>`;

/* ---------- 14. מעבדת חקירה: עורכים ניסויים ומסיקים ---------- */
function mysteryLab(root, spec) {
  const host = cardIn(root); const run = []; let q = 0; const scores = [];
  function draw() {
    host.innerHTML = `<div class="story">${spec.intro}</div><h4>🧫 הניסויים</h4><div class="col">${spec.experiments.map((x, k) => `<button type="button" class="sort-item ${run.includes(k) ? 'used' : ''}" data-x="${k}" ${run.includes(k) ? 'disabled' : ''}>${x.t}</button>`).join('')}</div>
      <div class="labbook">${run.length ? '<h4>📓 יומן המעבדה</h4>' : ''}${run.map((k, n) => `<div class="visit"><b>ניסוי ${n + 1}: ${spec.experiments[k].t}</b><div>${spec.experiments[k].r}</div></div>`).join('')}</div><div class="qz"></div>`;
    if (run.length >= spec.min || IS_TEACHER) goBtn($('.qz', host), '🧠 יש לי מספיק ראיות, למסקנות', ask);
    else $('.qz', host).innerHTML = `<p class="small muted">ערכו לפחות ${spec.min} ניסויים לפני שמסיקים.</p>`;
  }
  function ask() {
    host.innerHTML = `<details class="small"><summary>📓 יומן המעבדה (${run.length} ניסויים)</summary>${run.map(k => `<div class="visit"><b>${spec.experiments[k].t}</b><div>${spec.experiments[k].r}</div></div>`).join('')}</details><div class="qz"></div>`;
    const box = $('.qz', host);
    const one = () => {
      if (q >= spec.questions.length) { spec.onDone(mean(scores)); return; }
      const w = el('<div style="margin-top:16px"></div>'); box.appendChild(w);
      mcq(w, { ...spec.questions[q], tag: spec.tag, onDone: ok => { scores.push(ok ? 100 : 0); q++; goBtn(w, 'המשך ←', one); } });
      w.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    one();
  }
  draw();
  host.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (b && !b.disabled) { run.push(+b.dataset.x); draw(); } });
}
ACT_KEYS.mysteryLab = s => `<p class="small"><b>ניסויים:</b></p><ul class="small">${(s.experiments || []).map(x => `<li>${x.t}: ${x.r}</li>`).join('')}</ul><ol class="small">${(s.questions || []).map(x => `<li>${x.q} <b>${x.options.find(o => o.ok).t}</b></li>`).join('')}</ol>`;

/* קיצורים לבניית שלבים */
const stage = (title, fn, spec) => ({ title, run: (box, done) => fn(box, { ...spec, onDone: done }) });
const quizStage = (title, items) => ({ title, run: (box, done) => runQuiz(box, { finish: p => done(p) }, items) });
const opt = (t, ok, why) => ({ t, ok: !!ok, why: why || '' });
const Q = (q, right, whyRight, wrongs, tag) => ({ q, tag, options: [opt(right, true, whyRight)].concat(wrongs.map(w => opt(w[0], false, w[1]))) });

/* ---- data.js ---- */
'use strict';
/* ===== נתוני הנושא: ערכי ייחוס, טבלאות, תגיות טעויות =====
   ערכים שלא מופיעים בספר הרשמי הם להמחשה. T4, T3, TSH: טבלה 1 בספר הרשמי. סוכר: לפי המקובל כיום (החלטת אורי). */
const LAB = {
  TSH: { n: 'TSH', u: 'mIU/L', r: [0.27, 4.2], d: 2 },
  T4: { n: 'T4 (תירוקסין)', u: 'µg/dL', r: [4.5, 12], d: 1 },
  T3: { n: 'T3', u: 'ng/dL', r: [76, 181], d: 0 },
  TRAB: { n: 'נוגדנים לקולטן TSH', u: 'IU/L', r: [0, 1.7], d: 1 },
  TPO: { n: 'נוגדנים נגד רקמת התריס (anti-TPO)', u: 'IU/mL', r: [0, 34], d: 0 },
  CORT: { n: 'קורטיזול (בוקר)', u: 'µg/dL', r: [5, 23], d: 1 },
  DEXCORT: { n: 'קורטיזול אחרי דקסמתזון', u: 'µg/dL', r: [0, 1.8], d: 1 },
  UCORT: { n: 'קורטיזול בשתן 24 שעות', u: 'µg', r: [10, 50], d: 0 },
  ACTHSTIM: { n: 'קורטיזול אחרי מתן ACTH', u: 'µg/dL', r: [18, 40], d: 1 },
  ACTH: { n: 'ACTH', u: 'pg/mL', r: [10, 60], d: 0 },
  ALDO: { n: 'אלדוסטרון', u: 'ng/dL', r: [4, 30], d: 1 },
  NA: { n: 'נתרן', u: 'mEq/L', r: [135, 145], d: 0 },
  K: { n: 'אשלגן', u: 'mEq/L', r: [3.5, 5.1], d: 1 },
  GLU: { n: 'גלוקוז בצום', u: 'mg/dL', r: [70, 99], d: 0 },
  GLUR: { n: 'גלוקוז (דגימה אקראית)', u: 'mg/dL', r: [70, 139], d: 0 },
  OGTT: { n: 'גלוקוז שעתיים אחרי העמסה', u: 'mg/dL', r: [70, 139], d: 0 },
  A1C: { n: 'המוגלובין מסוכרר HbA1c', u: '%', r: [4, 5.6], d: 1 },
  CPEP: { n: 'C-peptide', u: 'ng/mL', r: [0.8, 3.1], d: 1 },
  INS: { n: 'אינסולין בצום', u: 'µU/mL', r: [3, 25], d: 0 },
  PH: { n: 'pH בדם', u: '', r: [7.35, 7.45], d: 2 },
  HCO3: { n: 'ביקרבונט', u: 'mEq/L', r: [22, 28], d: 0 },
  CA: { n: 'סידן בדם', u: 'mg/dL', r: [8.5, 10.5], d: 1 },
  PHOS: { n: 'זרחן בדם', u: 'mg/dL', r: [2.5, 4.5], d: 1 },
  PTH: { n: 'PTH', u: 'pg/mL', r: [15, 65], d: 0 },
  MG: { n: 'מגנזיום', u: 'mg/dL', r: [1.7, 2.4], d: 1 },
  VITD: { n: 'ויטמין D (25-OH)', u: 'ng/mL', r: [30, 80], d: 0 },
  UCA: { n: 'סידן בשתן 24 שעות', u: 'mg', r: [100, 300], d: 0 },
  CREA: { n: 'קריאטינין', u: 'mg/dL', r: [0.5, 1.2], d: 1 },
  PRL: { n: 'פרולקטין', u: 'ng/mL', r: { F: [4, 25], M: [3, 15] }, d: 0 },
  GH: { n: 'הורמון גדילה (דגימה בודדת)', u: 'ng/mL', r: [0, 5], d: 1 },
  GHOGTT: { n: 'GH אחרי העמסת סוכר', u: 'ng/mL', r: [0, 1], d: 1 },
  GHSTIM: { n: 'GH אחרי גירוי (היפוגליקמיה מאינסולין)', u: 'ng/mL', r: [7, 40], d: 1 },
  IGF1: { n: 'IGF-1 (לפי גיל)', u: 'ng/mL', r: [100, 300], d: 0 },
  SOSM: { n: 'אוסמולריות הדם', u: 'mOsm/L', r: [275, 295], d: 0 },
  UOSM: { n: 'אוסמולריות השתן', u: 'mOsm/L', r: [300, 900], d: 0 },
  UOSMADH: { n: 'אוסמולריות השתן אחרי מתן ADH', u: 'mOsm/L', r: [300, 900], d: 0 },
  ADH: { n: 'ADH בדם', u: 'pg/mL', r: [1, 5], d: 1 },
  UVOL: { n: 'נפח שתן ביממה', u: 'ליטר', r: [0.8, 2.5], d: 1 },
};
const LAB_HELP = {
  TSH: 'ההורמון מיותרת המוח שמגרה את בלוטת התריס. הוא נע הפוך מהורמוני התריס כל עוד יותרת המוח תקינה.',
  T4: 'ההורמון העיקרי שבלוטת התריס מפרישה.',
  T3: 'הצורה הפעילה יותר של הורמון התריס.',
  TRAB: 'נוגדנים שנקשרים לקולטן של TSH. מופיעים במחלת גרייבס.',
  TPO: 'נוגדנים נגד רקמת בלוטת התריס. אופייניים להשימוטו.',
  CORT: 'ההורמון העיקרי מקליפת יותרת הכליה. יש לו קצב יומי: גבוה בבוקר ונמוך בלילה, ולכן בדיקה אחת אינה מספיקה.',
  DEXCORT: 'במבחן דיכוי נותנים דקסמתזון, סטרואיד סינתטי. אצל אדם בריא המשוב השלילי מוריד מאוד את הקורטיזול.',
  UCORT: 'איסוף שתן ביממה מלאה, שמבטל את השפעת התנודות לאורך היום.',
  ACTHSTIM: 'מזריקים ACTH ובודקים אם הקורטיזול עולה. בלוטה בריאה מגיבה בעלייה.',
  ACTH: 'ההורמון מיותרת המוח שמגרה את קליפת יותרת הכליה.',
  ALDO: 'שומר נתרן ומים ומפריש אשלגן לשתן.',
  NA: 'עיקרי בקביעת נפח הנוזלים ולחץ הדם.',
  K: 'שינוי באשלגן פוגע בקצב הלב.',
  GLU: 'אחרי צום של לילה. מתחת ל-100 תקין, 100–125 טרום-סוכרת, 126 ומעלה סוכרת (כשאין היפרגליקמיה חד-משמעית נדרשת תוצאה חריגה נוספת).',
  GLUR: 'דגימה בכל שעה, בלי צום. הטווח להמחשה. 200 ומעלה יחד עם תסמינים אופייניים מתאים לסוכרת.',
  OGTT: 'שעתיים אחרי שתיית 75 גרם גלוקוז. מתחת ל-140 תקין, 140–199 טרום-סוכרת, 200 ומעלה סוכרת.',
  A1C: 'אחוז ההמוגלובין שנקשר אליו גלוקוז. משקף את הממוצע בכשלושת החודשים האחרונים. מתחת ל-5.7% תקין, 5.7–6.4% טרום-סוכרת, 6.5% ומעלה סוכרת.',
  CPEP: 'משתחרר מתאי בטא יחד עם האינסולין, ולכן מראה כמה אינסולין הגוף עצמו מייצר.',
  INS: 'רמת האינסולין בדם.',
  PH: 'מתחת ל-7.35 הדם חומצי מהתקין.',
  HCO3: 'חלק ממערכת הבופר (מערכת שממתנת שינויים בחומציות הדם). יורד כשמצטברות חומצות, כמו גופי קטו.',
  CA: 'חיוני להולכה עצבית, לכיווץ שרירים ולקצב הלב.',
  PHOS: 'PTH מגביר את הפרשת הזרחן בשתן.',
  PTH: 'הורמון יותרת התריס. מעלה סידן בדם.',
  MG: 'נדרש להפרשת PTH.',
  VITD: 'בצורתו הפעילה מגביר ספיגת סידן במעי.',
  UCA: 'כמה סידן הכליה מפרישה ביממה.',
  CREA: 'מדד לתפקוד הכליה.',
  PRL: 'הורמון החלב. עולה בהריון, בהנקה, בתרופות מסוימות ובגידול שמפריש אותו.',
  GH: 'מופרש בגלים לאורך היממה, ולכן ערך בודד קשה לפענוח.',
  GHOGTT: 'אצל אדם בריא סוכר גבוה מדכא את הפרשת GH.',
  GHSTIM: 'ירידה בסוכר אמורה לעורר הפרשת GH.',
  IGF1: 'מיוצר בכבד בהשפעת GH. רמתו יציבה לאורך היום.',
  SOSM: 'ריכוז המומסים בדם. עולה כשהגוף מאבד מים.',
  UOSM: 'ריכוז המומסים בשתן. נמוך פירושו שתן מדולל.',
  UOSMADH: 'בתבחין ADH בודקים אם השתן מתרכז אחרי מתן ההורמון.',
  ADH: 'ההורמון נוגד ההשתנה (ואזופרסין).',
  UVOL: 'כמות השתן ביממה.',
};
const BOOK_RANGE = {};
let _labNoteShown = false;
const labNote = () => { if (_labNoteShown) return ''; _labNoteShown = true; return '<div class="small muted" style="margin:0 0 6px">הטווחים הם ערכים להמחשה, והם משתנים בין מעבדות. הטווח מוצג בסוגריים. לחצו על ? להסבר על הבדיקה.</div>'; };
const labQ = () => `<button class="qm" type="button" aria-label="הסבר על הבדיקה" aria-expanded="false">?</button>`;
const labHelpRow = (k, cols) => `<tr class="hrow" hidden><td colspan="${cols}">${LAB_HELP[k] || ''}</td></tr>`;
function labRange(k, sex) { const r = LAB[k].r; return Array.isArray(r) ? r : r[sex || 'F']; }
function labFlag(k, v, sex) { const [lo, hi] = labRange(k, sex); return v < lo ? 'L' : v > hi ? 'H' : ''; }
function labGauge(k, v, sex) {
  const [lo, hi] = labRange(k, sex), sp = hi - lo, mn = lo === 0 ? 0 : lo - sp * 0.9, mx = hi + sp * 0.9 + (lo === 0 ? sp * 0.5 : 0), W = mx - mn;
  const pc = x => Math.max(2, Math.min(98, 100 * (x - mn) / W)), f = labFlag(k, v, sex);
  return '<div class="lgz" style="direction:ltr;position:relative;height:8px;border-radius:4px;background:#f3cfcf;margin-top:4px;min-width:64px" aria-hidden="true"><i style="position:absolute;top:0;bottom:0;left:' + (100 * (lo - mn) / W) + '%;width:' + (100 * sp / W) + '%;background:#bfe5c9"></i><b style="position:absolute;top:-3px;width:12px;height:14px;margin-left:-6px;border-radius:6px;border:2px solid #fff;box-sizing:border-box;left:' + pc(v) + '%;background:' + (f ? '#d9534f' : '#2f8f55') + '"></b></div>';
}
function labFmt(k, v) { return Number(v).toFixed(LAB[k].d); }
function labRows(keys, vals, sex, hl = []) {
  return labNote() + `<table class="lab"><thead><tr><th>בדיקה</th><th>תוצאה</th><th>טווח</th></tr></thead><tbody>${keys.map(k => {
    if (vals[k] == null) return ''; const f = labFlag(k, vals[k], sex), [lo, hi] = labRange(k, sex);
    const shownRange = lo === 0 ? `עד ${hi}` : `${lo}–${hi}`;
    return `<tr class="${hl.includes(k) ? 'hl' : ''} ${f ? 'abn' + f : ''}"><td>${LAB[k].n} ${labQ()}</td><td class="v ${f}">${labFmt(k, vals[k])} <span class="muted small">${LAB[k].u}</span></td><td class="r"><bdi>${shownRange}</bdi>${labGauge(k, vals[k], sex)}</td></tr>${labHelpRow(k, 3)}`;
  }).join('')}</tbody></table>`;
}
/* טבלה קטנה מתוך ערכים בלבד, לשאלות בתוך משחקים */
function labMini(vals, sex = 'F') { _labNoteShown = true; return `<div class="labmini">${labRows(Object.keys(vals), vals, sex)}</div>`; }
const REF_KEYS = ['TSH', 'T4', 'T3', 'CORT', 'ACTH', 'NA', 'K', 'GLU', 'OGTT', 'A1C', 'CA', 'PHOS', 'PTH', 'VITD', 'PRL', 'IGF1', 'SOSM', 'UOSM'];

/* תגיות טעויות: מוצגות לתלמיד ב"על מה כדאי לחזור" ולמורה */
const TAGS = {
  glands: 'בלוטות והפרשה פנימית', htype: 'סוגי הורמונים ומנגנון פעולה', feedback: 'משוב שלילי וחיובי',
  pituitary: 'היפותלמוס ויותרת המוח', gh: 'הורמון הגדילה: עודף', ghlow: 'חסר GH ותסמונת לרון', prl: 'פרולקטין ופרולקטינומה', adh: 'ADH ותפלת השתן',
  thyanat: 'בלוטת התריס: מבנה והורמונים', thyaxis: 'ציר התריס', hyperthy: 'יתר פעילות התריס', hypothy: 'תת-פעילות התריס', thyprev: 'יוד, תת-פעילות מולדת וסקר',
  adranat: 'יותרת הכליה: מבנה והורמונים', cortisol: 'פעולות הקורטיזול', cushing: 'תסמונת קושינג', addison: 'מחלת אדיסון', crisis: 'משבר אדיסוני וסטרואידים',
  calcium: 'משק הסידן', pth: 'יותרת התריס: יתר ותת',
  pancreas: 'לבלב, אינסולין וגלוקגון', metab: 'תהליכים מטבוליים', dm: 'סוגי סוכרת', dmdx: 'אבחון סוכרת', dmcomp: 'סיבוכי סוכרת',
  polyuria: 'ריבוי שתן: אבחנה מבדלת', next_test: 'בחירת הבדיקה הבאה', diag_key: 'הממצא המכריע', cause: 'סיבת המחלה', treatment: 'טיפול', urgent: 'מצבי חירום',
};

/* ---- cards.js ---- */
'use strict';
/* ===== כרטיסי מחלה: הגדרה, אפידמיולוגיה, אטיולוגיה, פתופיזיולוגיה, סימנים ותסמינים, אבחון, טיפול, סיבוכים, מניעה =====
   מקור: ספר הלימוד הרשמי ותוכנית הלימודים. תיקונים מדעיים מתועדים ביומן_תיקונים.md. */
const CARD_FIELDS = [['def', '📌 הגדרה'], ['epi', '🌍 אפידמיולוגיה'], ['etio', '🧩 אטיולוגיה (סיבות)'], ['patho', '⚙️ פתופיזיולוגיה: למה זה קורה'], ['signs', '👀 סימנים ותסמינים, ולמה'], ['dx', '🔬 אבחון'], ['tx', '💊 טיפול'], ['comp', '⚠️ סיבוכים'], ['prev', '🛡️ מניעה'], ['extra', '🌟 העשרה (מספר המגמה, מעבר לחומר החובה)']];
const CARDS = {
  giant: {
    sec: 'pit', n: 'ענקות ואקרומגליה', en: 'Gigantism / Acromegaly',
    def: 'הפרשת יתר של הורמון הגדילה (GH). לפני סגירת לוחיות הגדילה: ענקות. אחרי סגירתן: אקרומגליה.',
    epi: 'שתיהן נדירות. ענקות נדירה מאוד. אקרומגליה מופיעה בגברים ובנשים בשכיחות דומה, ומתגלה לרוב בגיל 30–50, לעתים אחרי שנים של שינוי איטי.',
    etio: 'ברוב המקרים אדנומה (גידול שפיר) של התאים שמפרישים GH באונה הקדמית של יותרת המוח.',
    patho: 'GH מגרה את הכבד לייצר IGF-1, שמעודד גדילת עצם, סחוס ורקמות רכות. כשלוחיות הגדילה פתוחות, העצמות הארוכות מתארכות. כשהן סגורות, העצמות כבר לא מתארכות, אבל הן יכולות להתעבות ולשנות את צורתן. לכן גדלים קצות הגוף, משתנות עצמות הפנים ומתעבות הרקמות הרכות. GH גם נוגד את פעולת האינסולין ומעלה את הסוכר בדם.',
    signs: ['<b>ענקות:</b> צמיחה מהירה לגובה, גפיים ארוכות, כפות ידיים ורגליים גדולות.', '<b>אקרומגליה:</b> כפות ידיים ורגליים גדלות (טבעת ונעליים כבר לא מתאימות), לסת ומצח בולטים, אף ושפתיים עבים, קול עמוק (עיבוי רקמות), הזעת יתר, כאבי מפרקים.', '<b>לחץ של הגידול:</b> כאבי ראש, ופגיעה בשדה הראייה ההיקפי כשהוא לוחץ על תצלובת הראייה.', '<b>סוכר גבוה:</b> כי GH נוגד אינסולין ומגביר יצירת גלוקוז בכבד.'],
    dx: ['IGF-1 בדם: יציב לאורך היום, ולכן בדיקת הבחירה הראשונה.', 'העמסת סוכר עם מדידת GH: אצל בריא הסוכר מדכא את GH. בעודף GH מהגידול אין דיכוי.', 'ערך GH בודד אינו מספיק, כי ההורמון מופרש בגלים.', 'MRI של יותרת המוח ובדיקת שדה ראייה.'],
    tx: 'ניתוח להוצאת האדנומה (לרוב דרך האף). אם לא מספיק: תרופות דמויות סומטוסטטין (מעכב GH), תרופות דופמינרגיות או חוסם קולטן ל-GH, ולעתים הקרנות.',
    comp: 'סוכרת, יתר לחץ דם, הגדלת הלב ואי-ספיקת לב, דום נשימה בשינה (הרקמות בלוע מתעבות), פוליפים במעי הגס.',
  },
  ghd: {
    sec: 'pit', n: 'חסר בהורמון הגדילה', en: 'Growth Hormone Deficiency',
    def: 'הפרשה מופחתת של GH.',
    epi: 'בילדים: כ-1 מתוך 8,000.',
    etio: 'פגיעה ביותרת המוח (תורשה, זיהום, גידול, חבלה) או בהיפותלמוס (חסר GHRH).',
    patho: 'פחות GH, ולכן הכבד מייצר פחות IGF-1. נפגעות גדילת העצם, בניית השריר ושמירת הסוכר.',
    signs: ['<b>בילדים:</b> קצב גדילה איטי וקומה נמוכה עם פרופורציות גוף תקינות, איחור בהתבגרות, עודף שומן בבטן, נטייה להיפוגליקמיה (חסרה ההשפעה של GH שמעלה סוכר).', '<b>בתינוקות:</b> גם נטייה להיפוגליקמיה ואיחור בבקיעת שיניים.', '<b>במבוגרים:</b> עייפות, ירידה במסת השריר ובצפיפות העצם, עלייה בשומן הבטני.'],
    dx: ['מדידות גובה לאורך זמן והשוואה לעקומות גדילה.', 'IGF-1 בדם.', 'מבחני גירוי (למשל היפוגליקמיה מבוקרת אחרי אינסולין): אמורה להופיע עלייה ב-GH.', 'MRI של יותרת המוח, וגיל עצם.'],
    tx: 'GH סינתטי בזריקות, ובמקביל טיפול בגורם.',
    comp: 'קומה נמוכה, עיכוב בהתבגרות, ובמבוגרים ירידה בצפיפות העצם.',
  },
  laron: {
    sec: 'pit', n: 'תסמונת לָרוֹן', en: 'Laron Syndrome',
    def: 'ננסות שנגרמת מפגם גנטי בקולטן להורמון הגדילה. נקראת על שם החוקר הישראלי פרופ׳ צבי לָרון.',
    epi: 'נדירה מאוד. כמה מאות חולים ידועים בעולם, רבים מהם בקהילות מבודדות באקוודור.',
    etio: 'מוטציה בגן לקולטן ל-GH, בהורשה. שכיחה יותר בנישואי קרובים.',
    patho: 'GH מופרש, אבל תאי הכבד אינם מגיבים לו, ולכן ייצור IGF-1 בתגובה ל-GH מופחת מאוד. כשכמעט אין IGF-1, המשוב השלילי על יותרת המוח נחלש, ולכן רמת GH בדם גבוהה.',
    signs: ['דומים לחסר ב-GH: קומה נמוכה מאוד, איברי מין קטנים, קול גבוה, שומן בבטן, נטייה להיפוגליקמיה.'],
    dx: ['<b>GH גבוה ו-IGF-1 נמוך.</b> זה ההבדל מחסר ב-GH, שבו שניהם נמוכים.', 'אין עלייה ב-IGF-1 אחרי מתן GH.', 'בדיקה גנטית.'],
    tx: 'מתן IGF-1 לפני סיום הגדילה. מתן GH לא עוזר, כי הקולטן פגום.',
    comp: 'קומה נמוכה ואיחור בהתפתחות.',
  },
  prolactinoma: {
    sec: 'pit', n: 'פרולקטינומה', en: 'Prolactinoma',
    def: 'אדנומה ביותרת המוח שמפרישה פרולקטין בעודף. מיקרואדנומה: קוטר קטן מ-10 מ"מ. מאקרואדנומה: 10 מ"מ ומעלה.',
    epi: 'גידול שכיח יחסית של יותרת המוח, יותר בנשים צעירות. רוב המאובחנות עם מיקרואדנומה.',
    etio: 'הסיבה לגידול לרוב לא ידועה. חשוב להבדיל מסיבות אחרות לפרולקטין גבוה: היריון והנקה, תרופות שחוסמות דופמין (נוגדות פסיכוזה, תרופות נגד בחילה כמו מטוקלופרמיד/פראמין), אסטרוגן, ותת-פעילות קשה של בלוטת התריס.',
    patho: 'בדרך כלל <b>דופמין מההיפותלמוס מעכב</b> את הפרשת הפרולקטין. הגידול מפריש באופן אוטונומי יחסית, אבל בדרך כלל עדיין מגיב לתרופות שמחקות דופמין (אגוניסטים). פרולקטין גבוה <b>מדכא את GnRH</b> בהיפותלמוס, ולכן יורדים LH ו-FSH, ואיתם הורמוני המין.',
    signs: ['<b>מהפרולקטין:</b> הפרשת חלב מהשד שלא בהנקה (גלקטוריאה).', '<b>מדיכוי הורמוני המין:</b> בנשים הפרעות או הפסקת וסת, אי-פוריות, גלי חום. בגברים ירידה בתפקוד המיני, אי-פוריות והגדלת שדיים.', '<b>מגודל הגידול ומהלחץ שהוא מפעיל (בעיקר מאקרו):</b> כאבי ראש ופגיעה בשדה הראייה ההיקפי (לחץ על תצלובת הראייה).'],
    dx: ['שלילת היריון, תרופות ותת-פעילות תריס.', 'פרולקטין בדם: לרוב ככל שהגידול גדול יותר, הרמה גבוהה יותר.', 'MRI של יותרת המוח.', 'בדיקת שאר הורמוני יותרת המוח, ובמאקרואדנומה גם שדה ראייה.'],
    tx: 'קודם כול תרופות <b>אגוניסטים לדופמין</b>: הן מורידות פרולקטין ומקטינות את הגידול. ניתוח אם התרופות לא עוזרות או יש לחץ מסכן.',
    comp: 'אי-פוריות, ירידה בצפיפות העצם (חסר הורמוני מין), פגיעה בראייה. נדיר: דימום או נמק בגידול, עם כאב ראש חד, שמחייב טיפול דחוף.',
    prev: 'ראשונית (למניעת פרולקטין גבוה, לא למניעת הגידול): כשאפשר, מעדיפים אצל מטופלים בסיכון תרופות שחוסמות פחות את קולטני הדופמין. שניונית: איתור וטיפול מוקדם בגורמים, כמו איזון בלוטת התריס ומעקב אחר תרופות. שלישונית: צמצום נזקים, ובעיקר שמירה על העצם כשחסרים הורמוני מין.',
    extra: [
      '<b>שלוש דרכים לפרולקטין גבוה:</b> ייצור עצמאי של תאי גידול; פגיעה בעיכוב של הדופמין (חסימה של גבעול יותרת המוח, או תרופות שחוסמות קולטני D2); ופינוי לקוי (אי-ספיקת כליות או מחלת כבד כרונית).',
      '<b>אפקט הגבעול:</b> גם גידול שאינו מפריש פרולקטין יכול להעלות אותו, אם הוא לוחץ על הגבעול ומונע מהדופמין להגיע ליותרת המוח.',
      '<b>הקשר לתריס:</b> בתת-פעילות ראשונית ה-TRH עולה, והוא מגרה גם הפרשת פרולקטין. לכן בודקים TSH.',
      '<b>רמה גבוהה מאוד</b> (מעל כ-250 מיקרוגרם לליטר) מחשידה מאוד בפרולקטינומה.',
      '<b>למה העצם נפגעת:</b> חסר באסטרוגן או בטסטוסטרון מסיר הגנה מפני פירוק עצם.',
      '<b>ניתוח:</b> לרוב דרך האף ועצם בסיס הגולגולת. <b>תופעות לוואי</b> של אגוניסטים לדופמין: בחילה וירידת לחץ דם. במינון גבוה נדרש מעקב אקו לב ומעקב אחר שליטה בדחפים.',
    ],
  },
  di: {
    sec: 'pit', n: 'תפלת השתן', en: 'Diabetes Insipidus (DI)',
    def: 'הפרשת כמות גדולה של שתן מדולל, בגלל חסר בפעולת ADH. יש שני סוגים: מרכזית וכלייתית. <span class="muted">(העשרה: בשנת 2022 הוצעו השמות חסר בארגינין-וזופרסין, AVP-D, לסוג המרכזי, ותנגודת לארגינין-וזופרסין, AVP-R, לסוג הכלייתי. המחלה אינה סוג של סוכרת.)</span>',
    epi: 'נדירה, בערך 1 מתוך 25,000.',
    etio: '<b>מרכזית:</b> אין מספיק ADH: ניתוח או חבלה בראש (לעתים זמני), גידול, זיהום, מחלה אוטואימונית, פגם תורשתי.<br><b>כלייתית:</b> ADH קיים אבל הכליה מגיבה לו באופן מופחת או לא מגיבה כלל (יש גם צורות חלקיות): פגם תורשתי בקולטן, תרופות (כמו ליתיום).',
    patho: 'ADH גורם לתאי הצינור המאסף להוסיף תעלות מים (AQP2) לקרום הפונה לחלל הצינור, והמים עוברים לדם בספיגה חוזרת. בהיעדר ADH פוחת מאוד מספר התעלות האלה, והמים נשארים בשתן.',
    signs: ['<b>שתן רב ומדולל</b> (עד כ-20 ליטר ביום), גם בלילה.', '<b>צמא ושתייה מרובה</b>, בתגובה לאיבוד המים.', 'סימני התייבשות אם אי אפשר לשתות מספיק.', 'בשתן <b>אין גלוקוז</b>.'],
    dx: ['נפח שתן ביממה ושתייה.', 'אוסמולריות שתן נמוכה, ואוסמולריות דם ונתרן תקינים-גבוהים עד גבוהים.', 'ADH בדם.', '<b>תבחין ADH:</b> נותנים ADH (דסמופרסין), בדרך כלל אחרי <b>תבחין צמא</b> (הגבלת שתייה בפיקוח רפואי). אם השתן מתרכז רק אחרי ההורמון: מרכזית. אם גם אז לא: כלייתית. <span class="muted">(העשרה: היום נעזרים גם בבדיקת קופפטין, חלבון שמופרש יחד עם ADH וקל יותר למדידה.)</span>', 'MRI כשחושדים בפגיעה במוח.'],
    tx: '<b>מרכזית:</b> מתן ADH סינתטי (דסמופרסין). הוא מחליף את ההורמון החסר ומקל על התסמינים, אבל לא בהכרח מרפא את הגורם. <b>כלייתית:</b> טיפול בגורם, שתייה מספקת, ותרופות משתנות מסוימות (תיאזידים) שמפחיתות את נפח השתן.',
    comp: 'התייבשות והפרעות במלחים, בעיקר כשהצמא פגוע או שאין גישה למים.',
    prev: 'ראשונית: מניעת חבלות ראש ושמירה על גבעול יותרת המוח בניתוחי מוח. שניונית: מעקב אחר נפח השתן וריכוזו בנוטלי ליתיום ואחרי ניתוחי מוח. שלישונית: גישה חופשית למים, וצמיד זיהוי רפואי.',
    extra: [
      '<b>מקור השם:</b> "תפל" פירושו חסר טעם. בשתן אין גלוקוז, בשונה מסוכרת (Diabetes Mellitus), "המתוקה".',
      '<b>למה "ואזופרסין":</b> בכמות גדולה, למשל בדימום או בהתייבשות קשה, ההורמון גם מכווץ כלי דם ותומך בלחץ הדם.',
      '<b>נתרן גבוה</b> מושך מים מתוך התאים, ובעיקר מתאי המוח: אי-שקט, בלבול, ובמצב קשה פרכוסים ותרדמת. נתרן שהיה גבוה זמן רב מתקנים <b>לאט ובבקרה</b>, כדי למנוע בצקת במוח.',
      '<b>גם סידן גבוה</b> פוגע בתגובת הכליה ל-ADH.',
      '<b>בסוג הכלייתי:</b> פחות מלח וחלבון מקטינים את כמות המומסים שהכליה צריכה להפריש, ולכן יוצא פחות שתן. תיאזידים גורמים לאובדן קל של נתרן ונפח, ובתגובה נספגים יותר מים ומלח בתחילת הנפרון.',
      '<b>דסמופרסין</b> עמיד לפירוק יותר מ-ADH טבעי, ופועל בעיקר על הקולטן בכליה, כמעט בלי לכווץ כלי דם.',
    ],
  },
  graves: {
    sec: 'thyroid', n: 'מחלת גרייבס (יתר פעילות התריס)', en: "Graves' Disease / Hyperthyroidism",
    def: 'מחלה אוטואימונית, הסיבה השכיחה ביותר ליתר פעילות של בלוטת התריס.',
    epi: 'יתר פעילות התריס שכיחה פי 10 בנשים, בעיקר בגיל 20–50. גרייבס אחראית לרוב המקרים.',
    etio: '<b>גרייבס:</b> נוגדנים לקולטן של TSH. <b>סיבות נוספות ליתר פעילות:</b> אדנומה רעילה או זפק קשרי רעיל, דלקת בבלוטה (שחרור הורמון שנאגר בה), עודף תרופת תירוקסין, ולעתים נדירות אדנומה ביותרת המוח שמפרישה TSH.',
    patho: 'הנוגדנים נקשרים לקולטן של TSH ו<b>מפעילים</b> אותו ללא הפסקה. המשוב השלילי מוריד את TSH, אבל לא משפיע על הנוגדנים. לכן T3 ו-T4 גבוהים ו-TSH נמוך.',
    signs: ['<b>קצב חילוף חומרים מוגבר:</b> ירידה במשקל למרות תיאבון טוב, אי-סבילות לחום, הזעה, עור חם ולח.', '<b>לב:</b> דופק מהיר במנוחה, דפיקות לב, פרפור עליות.', '<b>עצבים ושרירים:</b> עצבנות, חרדה, נדודי שינה, רעד עדין בידיים, חולשת שרירים.', '<b>מעי:</b> יציאות תכופות ושלשול (תנועתיות מוגברת).', 'זפק, שיער דק ונושר, וסת לא סדירה.', '<b>אופייניים במיוחד לגרייבס:</b> בלט עיניים (Exophthalmos), על רקע מחלת עיניים של בלוטת התריס, ושינויי עור בשוקיים, כי התהליך החיסוני פוגע גם ברקמות מאחורי העין ובעור.'],
    dx: ['TSH נמוך, T4 ו-T3 גבוהים.', 'נוגדנים לקולטן TSH: סמן אופייני לגרייבס.', 'מיפוי בלוטה ואולטרסאונד לפי הצורך.'],
    tx: 'תרופות שחוסמות ייצור הורמונים (כמו מתימאזול), חוסמי בטא להרגעת הדופק והרעד, יוד רדיואקטיבי, או ניתוח להסרת הבלוטה. אחרי יוד או ניתוח מתפתחת לעתים קרובות תת-פעילות שמטופלת בתירוקסין.',
    comp: 'פגיעה בעין, פרפור עליות ושבץ, אי-ספיקת לב, ירידה בצפיפות העצם, ו<b>משבר תירוטוקסי</b>: מצב חירום עם חום גבוה, דופק מהיר מאוד, אי-שקט ובלבול, הקאות ושלשול. מטופל בדחיפות בבית חולים.',
  },
  hashimoto: {
    sec: 'thyroid', n: 'השימוטו ותת-פעילות התריס', en: "Hashimoto's Disease / Hypothyroidism",
    def: 'ייצור מופחת של הורמוני התריס. השימוטו היא דלקת אוטואימונית שהורסת את הבלוטה.',
    epi: 'תת-פעילות, כולל צורות קלות בלי תסמינים, שכיחה (בהערכות שונות עד כ-5%–10% מהאוכלוסייה), יותר בנשים ועם הגיל. השימוטו היא הסיבה השכיחה בעולם המערבי.',
    etio: '<b>ראשונית (הבעיה בבלוטה, רוב המקרים):</b> חסר יוד (הסיבה השכיחה בעולם), השימוטו, כריתה, יוד רדיואקטיבי, הקרנות, תרופות.<br><b>שניונית:</b> פגיעה ביותרת המוח (פחות TSH).<br><b>שלישונית:</b> פגיעה בהיפותלמוס (פחות TRH).',
    patho: 'בראשונית: מעט T4, ולכן אין משוב שלילי, ו-TSH עולה. TSH הגבוה ממריץ את הבלוטה לגדול (זפק). בשניונית: TSH נמוך או "תקין" שאינו מתאים ל-T4 הנמוך.',
    signs: ['<b>חילוף חומרים איטי:</b> עייפות, עלייה במשקל, אי-סבילות לקור, עור יבש ופחות הזעה.', 'דופק איטי, יתר לחץ דם (בעיקר דיאסטולי), כולסטרול LDL גבוה.', 'עצירות, ריכוז ירוד, דיכאון, כאבי שרירים.', 'שיער נושר, גבות דלילות, נפיחות בפנים ובעפעפיים, קול נמוך וצרוד, וסת לא סדירה, ירידה בפוריות, אנמיה, נתרן נמוך.'],
    dx: ['ראשונית: TSH גבוה ו-T4 נמוך. בשלב מוקדם רק TSH גבוה, כי הוא רגיש מאוד.', 'נוגדנים, בעיקר נגד האנזים תירואיד פראוקסידאז (anti-TPO), מצביעים על השימוטו.', 'שניונית: T4 נמוך ו-TSH נמוך או לא עולה. לכן בחשד כזה TSH לבדו לא מספיק.'],
    tx: 'תירוקסין סינתטי (Levothyroxine, למשל אלטרוקסין) בכל יום. בראשונית מתאימים את המינון לפי TSH, ובודקים שוב אחרי כ-6 שבועות. בשניונית מתאימים לפי T4 חופשי.',
    comp: 'מחלות לב וכלי דם, דיכאון, פגיעה בפוריות ובהיריון, נוירופתיה. מינון תרופה גבוה מדי גורם לתסמיני יתר פעילות.',
    prev: 'צריכת יוד מספקת (למשל מלח מועשר ביוד, מאכלי ים).',
  },
  cretin: {
    sec: 'thyroid', n: 'תת-פעילות מולדת של בלוטת התריס', en: 'Congenital Hypothyroidism / Cretinism',
    def: 'חסר בהורמוני התריס מלידה. ללא טיפול מתפתח המצב שכונה בעבר קרטיניזם (מונח היסטורי).',
    epi: 'כ-1 מתוך כמה אלפי לידות.',
    etio: 'בלוטה חסרה או לא מפותחת, פגם בייצור ההורמון, או חסר יוד חמור של האם.',
    patho: 'הורמוני התריס חיוניים להתפתחות המוח ולגדילה, בעיקר בחודשים הראשונים. הנזק למוח אינו הפיך.',
    signs: ['בתחילה כמעט בלי סימנים, ולכן צריך סקר.', 'בהמשך: ננסות, מוגבלות שכלית חמורה (בספרות ישנה: "פיגור שכלי"), תווי פנים גסים, עצירות, ישנוניות, לשון גדולה.'],
    dx: 'בדיקת סקר לכל יילוד: טיפות דם מדקירה בעקב, עם בדיקת הורמוני התריס ו-TSH. (בישראל נמדד קודם T4, ו-TSH נמדד כש-T4 נמוך.)',
    tx: 'תירוקסין מוקדם ככל האפשר, בשבועות הראשונים לחיים.',
    comp: 'פגיעה קוגניטיבית ובגדילה, שלא ניתנת לתיקון כשהטיפול מאוחר.',
    prev: 'סקר יילודים וטיפול מיידי, ויוד מספיק בתזונת האם.',
  },
  cushing: {
    sec: 'adrenal', n: 'תסמונת קושינג', en: "Cushing's Syndrome",
    def: 'עודף ממושך של פעילות גלוקוקורטיקואידית: קורטיזול, או תרופות שפועלות כמוהו.',
    epi: 'הסיבה השכיחה ביותר היא טיפול בסטרואידים. מבין הסיבות הפנימיות, השכיחה היא אדנומה ביותרת המוח.',
    etio: '1) <b>גלוקוקורטיקואידים (סטרואידים) כתרופה</b> (יטרוגנית). 2) <b>אדנומה ביותרת המוח</b> שמפרישה ACTH (נקראת מחלת קושינג). 3) <b>גידול בקליפת יותרת הכליה</b> שמפריש קורטיזול. 4) <b>ACTH אקטופי</b> מגידול באיבר אחר (למשל בריאה).',
    patho: 'כשמקור העודף ב-ACTH, שתי בלוטות יותרת הכליה גדלות. כשמקור העודף בקורטיזול עצמו (גידול ביותרת הכליה או תרופה), המשוב מוריד את ACTH, והרקמה שלא מגורה מתנוונת.',
    signs: ['<b>חלוקת שומן:</b> פני ירח, "דבשת" שומן בעורף (Buffalo hump), השמנה בבטן.', '<b>פירוק חלבונים (קטבוליזם):</b> גפיים דקות, חולשת שרירים, עור דק, שטפי דם, פסי מתיחה סגולים, ריפוי פצעים איטי.', '<b>סוכר גבוה:</b> קורטיזול מגביר יצירת גלוקוז בכבד ומפחית את קליטתו ברקמות.', '<b>יתר לחץ דם ואשלגן נמוך:</b> בעודף ניכר, מנגנון ההגנה על הקולטן של אלדוסטרון לא מספיק, וקורטיזול מפעיל גם אותו.', '<b>עצם:</b> אוסטאופורוזיס ושברים. <b>חיסון:</b> דיכוי, ויותר זיהומים.', 'שינויי מצב רוח, ובנשים שיעור יתר, אקנה והפרעות וסת.'],
    dx: ['להוכיח עודף קורטיזול: קורטיזול בשתן 24 שעות, קורטיזול ברוק בלילה, ו<b>מבחן דיכוי בדקסמתזון</b> (בבירור קושינג ממקור פנימי: אצל בריא הקורטיזול יורד מאוד, ובקושינג כזה לא).', 'מדידת קורטיזול אחת ביום אינה מספיקה, בגלל הקצב היומי.', 'לברר שימוש בסטרואידים (גם משאפים, משחות וזריקות).', 'למצוא את המקור: ACTH בדם, ואז MRI של יותרת המוח או CT של הבטן והחזה.'],
    tx: 'לפי המקור: ניתוח להסרת הגידול, ובגידולים שלא ניתן להסיר תרופות או הקרנות. בקושינג מתרופות: הפחתה <b>הדרגתית</b> בפיקוח רופא, ולא הפסקה בבת אחת. אחרי הסרת מקור העודף ייתכן צורך זמני או קבוע בסטרואידים.',
    comp: 'סוכרת, יתר לחץ דם, אוסטאופורוזיס, זיהומים, קרישי דם בוורידים. אחרי הפסקת העודף: סכנה לחסר (תמונה הדומה לאדיסון).',
    prev: 'שימוש מושכל בסטרואידים: במינון ולזמן הנמוכים שאפשר.',
  },
  addison: {
    sec: 'adrenal', n: 'מחלת אדיסון', en: "Addison's Disease",
    def: 'מחלת אדיסון היא אי-ספיקה <b>ראשונית</b> של קליפת יותרת הכליה: חסר בקורטיזול, ובדרך כלל גם באלדוסטרון. כשהמקור הוא חסר ב-ACTH זו <b>אי-ספיקה שניונית</b>, ולא מחלת אדיסון במובן המדויק. בכרטיס מופיעים שני המצבים להשוואה.',
    epi: 'נדירה. במדינות המערב, אדיסון ראשוני: בערך 100–140 איש מכל מיליון (בערך 1 מכל 7,000–10,000). מופיעה בכל גיל. <span class="muted">(בספר הרשמי מופיע 1:100,000.)</span>',
    etio: '<b>ראשונית (הבלוטה פגועה):</b> אוטואימונית (השכיחה), זיהומים כמו שחפת, דימום בבלוטות בזיהום מנינגוקוק (Neisseria meningitidis), כריתה.<br><b>אי-ספיקה שניונית:</b> חסר ACTH: פגיעה ביותרת המוח, או דיכוי אחרי טיפול ממושך בסטרואידים.',
    patho: '<b>קורטיזול חסר:</b> אין משוב שלילי, ולכן ACTH עולה. ה-ACTH העודף (והקטעים שנוצרים יחד איתו, כמו MSH) מגרה את התאים שמייצרים מלנין.<br><b>אלדוסטרון חסר:</b> נתרן ומים הולכים לאיבוד בשתן, ואשלגן מצטבר.',
    signs: ['<b>עור וחניכיים כהים</b> (היפרפיגמנטציה), בקפלים, בצלקות ובפטמות. רק בראשונית.', '<b>לחץ דם נמוך</b> וסחרחורת (איבוד נתרן ומים, וגם חסר קורטיזול).', '<b>היפוגליקמיה</b> (פחות גלוקוניאוגנזה).', 'עייפות, חולשה, ירידה במשקל, חוסר תיאבון, בחילה והקאות, תשוקה למלח.'],
    dx: ['קורטיזול נמוך בבוקר.', 'ראשונית: ACTH גבוה, נתרן נמוך, אשלגן גבוה, גלוקוז נמוך.', 'אי-ספיקה שניונית: ACTH נמוך. הפרשת אלדוסטרון נשמרת בדרך כלל ולכן האשלגן לרוב תקין, אבל הנתרן עלול לרדת, כי חסר קורטיזול מגביר הפרשת ADH ואגירת מים.', '<b>מבחן ACTH:</b> אצל בריא הקורטיזול עולה אחרי הזרקה. באדיסון הוא לא עולה.', 'הדמיה לפי הצורך.'],
    tx: 'תחליפי סטרואידים לכל החיים (קורטיזול, ובראשונית גם תחליף לאלדוסטרון). <b>מגדילים את המינון בזמן מחלה, ניתוח או דחק.</b> צמיד או כרטיס חירום.',
    comp: '<b>משבר אדיסוני:</b> חסר חריף: לחץ דם נמוך מאוד והלם, הקאות, כאבי בטן, חום, בלבול, היפוגליקמיה, אשלגן גבוה. מסכן חיים. טיפול מיידי: הידרוקורטיזון ונוזלים עם מלח וגלוקוז לווריד.',
    prev: 'לא מפסיקים סטרואידים בבת אחת, ומעלים מינון בזמן דחק לפי הנחיית הרופא.',
  },
  hyperpth: {
    sec: 'calcium', n: 'יתר פעילות יותרת התריס', en: 'Hyperparathyroidism',
    def: 'הפרשת יתר של PTH.',
    epi: 'הראשונית: 0.1%–0.3% מהאוכלוסייה, יותר בנשים.',
    etio: '<b>ראשונית:</b> לרוב אדנומה באחת הבלוטות. <b>שניונית:</b> תגובה מפצה לסידן נמוך: מחלת כליות כרונית, חסר ויטמין D, ספיגה לקויה. <b>שלישונית:</b> אחרי גירוי ממושך (לרוב במחלת כליות כרונית) הבלוטות מפרישות באופן עצמאי.',
    patho: 'PTH משחרר סידן מהעצם. בעודף מתמשך הוא מגביר פירוק עצם, בעקיפין, דרך הגברת פעילות האוסטאוקלסטים. הוא גם מגביר ספיגת סידן בכליה, מגביר הפעלת ויטמין D (ולכן ספיגה במעי), ומגביר הפרשת זרחן בשתן.<br><b>ראשונית:</b> סידן גבוה יחד עם PTH גבוה, או "תקין" באופן שלא מתאים לסידן הגבוה. <b>שניונית:</b> PTH גבוה, וסידן נמוך או תקין. <b>שלישונית:</b> PTH גבוה וסידן בדרך כלל גבוה.',
    signs: ['רבים בלי תסמינים, ומתגלים בבדיקת דם.', '<b>כליות:</b> אבנים, השתנה מרובה וצמא.', '<b>עצם:</b> כאבים, אוסטאופורוזיס ושברים.', '<b>מעי:</b> עצירות, בחילה, כיב קיבה, ולעתים דלקת בלבלב.', '<b>עצבים ושרירים:</b> עייפות, חולשת שרירים, מצב רוח ירוד, ובמקרים קשים בלבול.', 'יתר לחץ דם.'],
    dx: ['סידן בדם בכמה בדיקות חוזרות, ו-PTH.', 'זרחן (נמוך רק בחלק מהמקרים), ויטמין D, תפקודי כליה.', 'סידן בשתן 24 שעות, צפיפות עצם, והדמיה לאיתור האדנומה.'],
    tx: 'ראשונית: ניתוח להסרת הבלוטה החולה, או מעקב ושתייה מרובה כשלא מנתחים. בהיפרקלצמיה קשה: נוזלים ותרופות להורדת סידן. שניונית: טיפול בגורם (ויטמין D, הורדת זרחן, טיפול במחלת הכליות).',
    comp: 'אבנים ונזק לכליה, שברים, שקיעת סידן ברקמות, הפרעות קצב.',
  },
  hypopth: {
    sec: 'calcium', n: 'תת-פעילות יותרת התריס', en: 'Hypoparathyroidism',
    def: 'הפרשה מופחתת של PTH.',
    epi: 'נדירה יחסית. ברוב המקרים אחרי ניתוח בצוואר.',
    etio: 'הסרה או פגיעה בבלוטות בניתוח לכריתת בלוטת התריס (השכיחה), אוטואימונית, גנטית, חבלה או הקרנה, וחסר חמור במגנזיום (שנדרש להפרשת PTH).',
    patho: 'פחות PTH: פחות סידן משתחרר מהעצם, פחות נספג בכליה ובמעי, ופחות זרחן מופרש. התוצאה: סידן נמוך וזרחן גבוה. סידן נמוך גורם לעצבים ולשרירים להיות מגורים מדי.',
    signs: ['<b>עוררות יתר של עצבים ושרירים:</b> נימול סביב הפה ובאצבעות, התכווצויות (טטניה), פרכוסים.', 'אי-שקט וחרדה.', '<b>לב:</b> הפרעות קצב, לחץ דם נמוך ואי-ספיקה בירידה חדה.', 'בירידה איטית לאורך שנים התסמינים קלים יותר.'],
    dx: ['סידן נמוך וזרחן גבוה.', 'PTH נמוך, או "תקין" שאינו מתאים לסידן הנמוך.', 'מגנזיום, ויטמין D וקריאטינין לשלילת סיבות אחרות.', '<span class="muted">(העשרה: סימן חבוסטק וסימן טרוסו.)</span>'],
    tx: 'חריף: <b>סידן (קלציום גלוקונט) לווריד</b>. כרוני: סידן וויטמין D פעיל, תיקון מגנזיום, ומעקב אחרי סידן בשתן.',
    comp: 'אבנים והסתיידות בכליות (בגלל סידן בשתן תחת טיפול), הפרעות קצב, פרכוסים.',
  },
  t1d: {
    sec: 'pancreas', n: 'סוכרת מסוג 1', en: 'Type 1 Diabetes Mellitus',
    def: 'הרס אוטואימוני של תאי בטא בלבלב, שגורם לחסר כמעט מוחלט באינסולין.',
    epi: 'כ-10% מחולי הסוכרת. מופיעה בעיקר בילדים ובמתבגרים, ואפשרית בכל גיל. שכיחותה עולה בעולם.',
    etio: 'מחלה אוטואימונית על רקע גנטי, כנראה עם גורם סביבתי (למשל נגיף).',
    patho: 'בהיעדר אינסולין פוחתת מאוד קליטת הגלוקוז בתאי שריר ושומן, והכבד מגביר את ייצור הגלוקוז ואת שחרורו לדם. מעל סף הכליה (כ-180) גלוקוז מופיע בשתן ומושך איתו מים. התאים "רעבים" ולכן מפרקים שומן וחלבון, ונוצרים גופי קטו.',
    signs: ['<b>השתנה מרובה:</b> הגלוקוז בשתן מושך מים.', '<b>צמא ושתייה מרובה:</b> בגלל איבוד המים.', '<b>רעב ואכילה מרובה:</b> תאי שריר ושומן קולטים מעט גלוקוז, והגוף מגיב כמו בצום.', '<b>ירידה במשקל:</b> פירוק מוגבר של שומן וחלבון, ואיבוד גלוקוז (קלוריות) בשתן.', 'עייפות, זיהומים, פצעים שמחלימים לאט.', 'התחלה מהירה. לעתים קרובות המחלה מתגלה ב-DKA.'],
    dx: ['סוכר גבוה (צום 126 ומעלה, או 200 ומעלה עם תסמינים).', 'HbA1c.', 'נוגדנים כנגד תאי בטא.', '<b>C-peptide נמוך מאוד.</b>', 'גלוקוז וגופי קטו בשתן.'],
    tx: 'אינסולין לכל החיים (בזריקות או במשאבה), מדידות סוכר, תזונה מאוזנת עם התאמת אינסולין לאוכל ולפעילות, ופעילות גופנית.',
    comp: 'מידיים: היפוגליקמיה, DKA. ארוכי טווח: פגיעה בכלי דם קטנים (רשתית, כליה, עצבים) וגדולים (לב, מוח, גפיים).',
    prev: 'אין כיום דרך שגרתית למנוע את המחלה. <span class="muted">(העשרה: בארצות הברית אושרה תרופה, טפליזומאב, שיכולה <b>לדחות</b> את הופעת המחלה אצל אנשים בסיכון גבוה שזוהו בבדיקות נוגדנים וסוכר.)</span> איזון טוב מונע או מאט סיבוכים (מניעה שניונית).',
  },
  t2d: {
    sec: 'pancreas', n: 'סוכרת מסוג 2', en: 'Type 2 Diabetes Mellitus',
    def: 'תנגודת לאינסולין, ובהמשך ירידה ביכולת תאי בטא לפצות עליה.',
    epi: 'רוב חולי הסוכרת. "מגפה עולמית" שקשורה להשמנה ולחוסר פעילות. עולה גם בילדים ובמתבגרים עם השמנה.',
    etio: 'גנטיקה ואורח חיים: עודף משקל (בעיקר בטני), חוסר פעילות, גיל, תסמונת מטבולית, סוכרת היריון בעבר.',
    patho: 'התאים מגיבים פחות לאינסולין (בעיקר בגלל פגם באות שאחרי הקולטן). בתחילה תאי בטא מפרישים <b>יותר</b> אינסולין ומפצים. כשהם נשחקים, ההפרשה יורדת והסוכר עולה. גם אז זו עדיין <b>סוכרת מסוג 2</b>, גם אם נדרש אינסולין.',
    signs: ['התפתחות איטית, ולרוב מתגלה בבדיקה שגרתית.', 'צמא, השתנה, עייפות, טשטוש ראייה, זיהומים חוזרים, פצעים שמחלימים לאט.', 'לרוב עודף משקל ויתר לחץ דם.'],
    dx: ['צום 126 ומעלה, או שעתיים אחרי העמסה 200 ומעלה, או HbA1c 6.5% ומעלה. כשאין היפרגליקמיה חד-משמעית נדרשות שתי תוצאות חריגות: משתי בדיקות שונות מאותה דגימה (למשל גלוקוז בצום ו-HbA1c), או מאותה בדיקה בשני מועדים.'],
    tx: 'שינוי אורח חיים (ירידה במשקל, פעילות גופנית, תזונה), מטפורמין (מפחית יצירת גלוקוז בכבד ומשפר רגישות), תרופות נוספות, ולעתים אינסולין.',
    comp: 'כמו בסוג 1: כלי דם קטנים וגדולים, זיהומים ופצעים. היפוגליקמיה בתרופות מסוימות ובאינסולין.',
    prev: 'ראשונית: משקל תקין, פעילות, תזונה. שניונית: איזון סוכר, לחץ דם ושומנים, אי-עישון ובדיקות מעקב.',
  },
  gdm: {
    sec: 'pancreas', n: 'סוכרת היריון', en: 'Gestational Diabetes Mellitus',
    def: 'סוכרת שמאובחנת לראשונה בהיריון (ולא הייתה לפניו).',
    epi: 'כמה אחוזים מההריונות, ובעלייה. אצל חלק ניכר מהנשים תופיע בהמשך החיים סוכרת סוג 2 (ההערכות משתנות בין מחקרים, בערך 35%–60%).',
    etio: 'הורמוני השליה והיריון (כמו הורמון דמוי GH, קורטיזול ופרוגסטרון) יוצרים תנגודת לאינסולין. כשהלבלב לא מצליח לפצות, הסוכר עולה.',
    patho: 'הגלוקוז עובר את השליה לעובר, והאינסולין של האם לא. לבלב העובר מפריש יותר אינסולין, שפועל כהורמון גדילה, ולכן העובר בסיכון לגדילת יתר. אחרי הלידה אספקת הסוכר נפסקת, והאינסולין הגבוה של היילוד עלול לגרום לו היפוגליקמיה.',
    signs: ['לרוב בלי תסמינים, ולכן עושים סקר.', 'לעתים צמא, השתנה, עייפות, זיהומים.'],
    dx: ['<b>סקר בשבועות 24–28:</b> שותים 50 גרם גלוקוז ובודקים אחרי שעה. 140 מ"ג/ד"ל ומעלה מוביל להעמסה אבחנתית (יש מקומות שבהם סף הסקר נמוך יותר).', '<b>העמסה אבחנתית של 100 גרם</b>, אחרי צום. ערכים חריגים: בצום 95 ומעלה, אחרי שעה 180, אחרי שעתיים 155, אחרי 3 שעות 140. <b>שני ערכים חריגים לפחות</b> קובעים סוכרת היריון, וערך חריג אחד מצריך מעקב.', 'ספים אלה שונים מאלה של אדם שאינו בהיריון. קיימת גם שיטה חד-שלבית (העמסה של 75 גרם) עם ספים אחרים.', 'HbA1c אינו משמש לאבחון סוכרת היריון.'],
    tx: 'תזונה, פעילות מותאמת ומדידות סוכר. אם לא מספיק: אינסולין (ולעתים תרופות). מעקב אחרי העובר, ובדיקת סוכר לאם אחרי הלידה.',
    comp: 'גדילת יתר של העובר (מאקרוזומיה, מעל 4 ק"ג), לידה קשה, פגיעה בכתפיים בלידה, ניתוח קיסרי, היפוגליקמיה ביילוד, רעלת היריון, וסיכון עתידי לסוג 2.',
    prev: 'משקל תקין לפני ההיריון, עלייה מתונה במשקל, תזונה ופעילות.',
  },
  prediab: {
    sec: 'pancreas', n: 'טרום-סוכרת', en: 'Prediabetes',
    def: 'ערכי סוכר גבוהים מהתקין, אך לא ברמת סוכרת: צום 100–125, או שעתיים אחרי העמסה 140–199, או HbA1c 5.7%–6.4%.',
    epi: 'שכיחה מאוד.',
    etio: 'תנגודת לאינסולין: השמנה, חוסר פעילות, גנטיקה.',
    patho: 'הלבלב עדיין מפצה חלקית. זה חלון הזדמנויות שבו אפשר לעצור את ההתקדמות.',
    signs: ['לרוב ללא תסמינים.'],
    dx: ['בדיקות דם שגרתיות, בעיקר לאנשים בסיכון.'],
    tx: 'ירידה מתונה במשקל, פעילות גופנית ותזונה. מעקב חוזר, ולעתים מטפורמין.',
    comp: 'סיכון מוגבר לסוכרת ולמחלות לב וכלי דם.',
    prev: 'אותן הפעולות שמטפלות בה גם מפחיתות את הסיכון להתפתחות סוכרת, או דוחות את הופעתה.',
  },
};
/* צילומים קליניים מספר המגמה. מוצגים רק אם קיימים בבנייה (art_book/) */
const CARD_PHOTOS = {
  giant: [['ph_gigant', 'ענקות: הבדל גובה בולט, וכפות ידיים ורגליים גדולות'], ['find_acro', 'אקרומגליה: תווי פנים שהתעבו'], ['ph_xray', 'לוחית גדילה פתוחה (open) מול סגורה (closed). היא קובעת אם תופיע ענקות או אקרומגליה']],
  graves: [['find_exoph', 'בלט עין (Exophthalmos)'], ['find_goiter', 'זפק (Goiter). זפק יכול להופיע גם בתת-פעילות']],
  prolactinoma: [['info_prlsize', 'מיקרו מול מאקרופרולקטינומה (ספר המגמה)'], ['info_vfield', 'כשגידול לוחץ על תצלובת הראייה: אובדן שדות הראייה החיצוניים בשתי העיניים']],
  di: [['info_adh', 'ויסות ADH ומאזן המים (ספר המגמה). לחצו להגדלה']],
  cretin: [['ph_cretin', 'תת-פעילות מולדת: לפני הטיפול (A) ואחריו (B)']],
  cushing: [['find_moon', 'פני ירח (Moon face) ודבשת בעורף (Buffalo hump)']],
  addison: [['find_pigment', 'היפרפיגמנטציה בחניכיים']],
  t1d: [['ph_retina', 'רשתית תקינה מול רטינופתיה סוכרתית']],
  t2d: [['ph_retina', 'רשתית תקינה מול רטינופתיה סוכרתית']],
};
function cardPhotos(k) {
  const list = (CARD_PHOTOS[k] || []).filter(([a]) => ART[a]);
  return list.length ? `<details open><summary>📷 תמונות ואיורים</summary>${list.map(([a, t]) => `<figure style="margin:8px 0"><img class="zoomable" src="${ART[a]}" alt="${t}" loading="lazy" style="display:block;max-width:100%;max-height:300px;margin:0 auto;border-radius:10px"><figcaption class="small muted" style="text-align:center">${t}</figcaption></figure>`).join('')}</details>` : '';
}
function cardHTML(k) {
  const c = CARDS[k];
  return `<div class="dcard"><h2 style="margin:0">${c.n}</h2><div class="muted small" dir="ltr" style="text-align:end">${c.en}</div>${cardPhotos(k)}${CARD_FIELDS.filter(([f]) => c[f]).map(([f, t], i) => `<details ${i < 1 ? 'open' : ''}><summary>${t}</summary><div>${Array.isArray(c[f]) ? `<ul>${c[f].map(x => `<li>${x}</li>`).join('')}</ul>` : c[f]}</div></details>`).join('')}</div>`;
}
function openCard(k) {
  const m = modal(`${cardHTML(k)}<div class="row" style="margin-top:10px"><button class="btn grow" id="cdall">פתיחת כל הסעיפים</button><button class="btn primary grow" id="cdx">סגירה</button></div>`);
  $('#cdx', m).onclick = () => m.remove(); $('#cdall', m).onclick = () => $$('details', m).forEach(d => d.open = true);
}
function sectionCardsBtn(sec) {
  const ks = Object.keys(CARDS).filter(k => CARDS[k].sec === sec);
  return ks.length ? `<div class="cardbar"><span class="small muted">📇 כרטיסי מחלה:</span>${ks.map(k => `<button type="button" class="btn sm" data-card="${k}">${CARDS[k].n}</button>`).join('')}</div>` : '';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-card]'); if (b) openCard(b.dataset.card); });

/* ---- labels.js ---- */
'use strict';
/* ===== תיוג על איורים: x,y באחוזים מהתמונה (כויל אחרי יצירת האיורים) ===== */
const LABEL_SETS = {
  pit: { title: 'היפותלמוס ויותרת המוח', img: 'anat_pit', maxW: 520, ratio: '1/1', tag: 'pituitary', parts: [
    { x: 58, y: 19, l: 'היפותלמוס', e: 'Hypothalamus', d: 'מייצר הורמונים משחררים ומעכבים, וגם ADH ואוקסיטוצין.' },
    { x: 53, y: 44, l: 'גבעול יותרת המוח', e: 'Pituitary stalk', ha: ['גבעול ההיפופיזה', 'גבעול'], ea: ['stalk', 'infundibulum'], d: 'מחבר את ההיפותלמוס ליותרת המוח.' },
    { x: 40, y: 68, l: 'האונה הקדמית', e: 'Anterior pituitary', ha: ['אדנוהיפופיזה', 'אונה קדמית'], ea: ['adenohypophysis'], d: 'מפרישה GH, פרולקטין, TSH, ACTH, FSH, LH.' },
    { x: 60, y: 68, l: 'האונה האחורית', e: 'Posterior pituitary', ha: ['נוירוהיפופיזה', 'אונה אחורית'], ea: ['neurohypophysis'], d: 'משחררת ADH ואוקסיטוצין שהגיעו באקסונים.' },
    { x: 49, y: 84, l: 'האוכף הטורקי', e: 'Sella turcica', ha: ['אוכף טורקי'], d: 'שקע בעצם בסיס הגולגולת שבו יושבת הבלוטה.' },
    { x: 39, y: 49, l: 'תצלובת הראייה', e: 'Optic chiasm', ha: ['כיאזמה אופטית', 'כיאזמה'], d: 'גידול גדול ביותרת עלול ללחוץ עליה.' },
  ] },
  thyroid: { title: 'בלוטת התריס', img: 'anat_thyroid', maxW: 520, ratio: '1/1', tag: 'thyanat', parts: [
    { x: 33, y: 60, l: 'אונה ימנית', e: 'Right lobe', ha: ['אונה', 'אונה ימנית של בלוטת התריס'], ea: ['lobe'], d: 'אחת משתי האונות (ימין של האדם נמצא בצד שמאל של התמונה).' },
    { x: 48, y: 62, l: 'מיצר', e: 'Isthmus', d: 'מחבר בין שתי האונות.' },
    { x: 63, y: 56, l: 'אונה שמאלית', e: 'Left lobe', ha: ['אונה שמאלית של בלוטת התריס'], d: 'האונה השנייה.' },
    { x: 50, y: 28, l: 'סחוס התריס', e: 'Thyroid cartilage', ha: ['סחוס בלוטת התריס', 'גרוגרת'], ea: ["adam's apple"], d: 'הסחוס שיוצר את הגרוגרת, מעל הבלוטה.' },
    { x: 50, y: 85, l: 'קנה הנשימה', e: 'Trachea', ha: ['קנה'], d: 'הבלוטה עוטפת אותו מלפנים ומהצדדים.' },
  ] },
  adrenal: { title: 'חתך ביותרת הכליה', img: 'anat_adrenal', maxW: 520, ratio: '1/1', tag: 'adranat', parts: [
    { x: 25, y: 35, l: 'קופסית', e: 'Capsule', ha: ['קפסולה'], d: 'מעטפת דקה מרקמת חיבור.' },
    { x: 30, y: 56, l: 'קליפה', e: 'Cortex', ha: ['קורטקס', 'קליפת יותרת הכליה'], d: 'מפרישה קורטיקוסטרואידים ואנדרוגנים.' },
    { x: 50, y: 49, l: 'ליבה', e: 'Medulla', ha: ['מדולה', 'ליבת יותרת הכליה'], d: 'מפרישה אדרנלין ונוראדרנלין.' },
    { x: 50, y: 89, l: 'כליה', e: 'Kidney', d: 'הבלוטה יושבת מעליה.' },
  ] },
  parathyroid: { title: 'בלוטות יותרת התריס', img: 'anat_parathyroid', maxW: 420, ratio: '2/3', tag: 'pth', parts: [
    { x: 22, y: 59, l: 'בלוטות יותרת התריס', e: 'Parathyroid glands', ha: ['יותרת התריס', 'בלוטת יותרת התריס'], ea: ['parathyroid', 'parathyroid gland'], d: 'לרוב ארבע בלוטות זעירות שמפרישות PTH. בגוף הן בצד האחורי של בלוטת התריס. בציור הן מוצגות על פני הבלוטה כדי שאפשר יהיה לראות אותן.' },
    { x: 87, y: 66, l: 'בלוטת התריס', e: 'Thyroid gland', ha: ['תריס'], ea: ['thyroid'], d: 'תאי C שבה מפרישים קלציטונין.' },
    { x: 50, y: 19, l: 'סחוס התריס', e: 'Thyroid cartilage', ha: ['גרוגרת'], ea: ["adam's apple"], d: 'סחוס בגרון, מעל הבלוטה.' },
    { x: 50, y: 91, l: 'קנה הנשימה', e: 'Trachea', ha: ['קנה'], d: 'נמשך כלפי מטה מהגרון.' },
  ] },
  pancreas: { title: 'לבלב', img: 'anat_pancreas', maxW: 600, ratio: '4/3', tag: 'pancreas', parts: [
    { x: 25, y: 56, l: 'ראש הלבלב', e: 'Head of pancreas', ha: ['ראש'], ea: ['head'], d: 'צמוד לתריסריון.' },
    { x: 49, y: 39, l: 'גוף הלבלב', e: 'Body of pancreas', ha: ['גוף'], ea: ['body'], d: 'מאחורי הקיבה.' },
    { x: 86, y: 23, l: 'זנב הלבלב', e: 'Tail of pancreas', ha: ['זנב'], ea: ['tail'], d: 'מגיע לכיוון הטחול.' },
    { x: 12, y: 62, l: 'תריסריון', e: 'Duodenum', d: 'אליו מגיעים אנזימי העיכול דרך צינור הלבלב.' },
    { x: 82, y: 81, l: 'אי לנגרהנס', e: 'Islet of Langerhans', ha: ['איי לנגרהנס', 'אי של לנגרהנס'], ea: ['islet', 'islets of langerhans'], d: 'קבוצת התאים האנדוקריניים: אלפא, בטא ודלתא.' },
  ] },
};
function labelStage(box, key, done) {
  const set = LABEL_SETS[key];
  const host = el(`<div class="card"><h3 style="margin-top:0">🏷️ ${set.title}</h3><p class="instr">איך תרצו לתרגל?</p><div class="col">${LABEL_MODES.map(m => `<button type="button" class="sort-item" data-m="${m.k}"><b>${m.ic} ${m.t}</b><small>${m.d}</small></button>`).join('')}</div></div>`);
  box.appendChild(host);
  if (IS_TEACHER) host.insertAdjacentHTML('beforeend', `<div class="tnote"><b>למורה:</b> ${set.parts.map(p => `${p.l} (${p.e})`).join(' · ')}</div>`);
  host.onclick = e => { const b = e.target.closest('[data-m]'); if (b) { host.remove(); labelGame(box, set, b.dataset.m, done); } };
}

/* ---- labelgame.js ---- */
'use strict';
/* מצבי משחק */
const LABEL_MODES = [
  { k: 'he', t: 'בעברית', d: 'גוררים שמות בעברית אל האיור', ic: 'א' },
  { k: 'en', t: 'באנגלית', d: 'גוררים שמות באנגלית אל האיור', ic: 'A' },
  { k: 'mix', t: 'אקראי', d: 'חלק מהשמות בעברית וחלק באנגלית, בכל פעם אחרת', ic: '🎲' },
  { k: 'type-he', t: 'הפוך: כתבו בעברית', d: 'הנקודות ממוספרות, ואתם כותבים את שם המבנה בעברית', ic: '✍️' },
  { k: 'type-en', t: 'הפוך: כתבו באנגלית', d: 'הנקודות ממוספרות, ואתם כותבים את שם המבנה באנגלית', ic: '⌨️' },
];

/* נרמול טקסט להשוואה בהקלדה */
function labelNorm(s, he) {
  s = String(s).toLowerCase().replace(/[֑-ׇ]/g, '').replace(/[׳'`"״’.,\-–_()\/]/g, ' ').replace(/\s+/g, ' ').trim();
  if (he) s = s.replace(/ך/g, 'כ').replace(/ם/g, 'מ').replace(/ן/g, 'נ').replace(/ף/g, 'פ').replace(/ץ/g, 'צ').replace(/(^| )ה(?=\S)/g, '$1');
  return s.replace(/ /g, '');
}
function labelAccepts(p, lang) {
  if (lang === 'en') {
    const base = [p.e, ...(p.ea || [])];
    base.slice().forEach(x => { const m = x.replace(/\s*\(.*?\)\s*/g, ' ').trim(); if (m) base.push(m); const ins = x.match(/\(([^)]*)\)/); if (ins) base.push(ins[1]); });
    return base.map(x => labelNorm(x, false));
  }
  const base = [p.l, ...(p.ha || [])];
  base.slice().forEach(x => { const m = x.replace(/\s*\(.*?\)\s*/g, ' ').trim(); if (m) base.push(m); const ins = x.match(/\(([^)]*)\)/); if (ins) base.push(ins[1]); });
  return base.map(x => labelNorm(x, true));
}

function labelGame(root, set, mode, onDone) {
  const P = set.parts, n = P.length, typed = mode.startsWith('type');
  const lang = P.map(() => mode === 'en' ? 'en' : mode === 'he' ? 'he' : mode === 'type-en' ? 'en' : mode === 'type-he' ? 'he' : (Math.random() < 0.5 ? 'en' : 'he'));
  const nm = i => lang[i] === 'en' ? P[i].e : P[i].l;
  let sel = null, wrong = 0, openDot = null; const placed = new Set(), tries = {};
  const host = el('<div class="card lgame"></div>'); root.appendChild(host);
  const imgHtml = ART[set.img] ? `<img src="${ART[set.img]}" alt="${set.title}" draggable="false">` : `<div class="lg-fallback" style="aspect-ratio:${set.ratio}">האיור לא נטען. אפשר לשחק גם בלי: הנקודות מסמנות מקומות בתרשים.</div>`;
  const instr = typed ? `לחצו על נקודה ממוספרת, וכתבו את שם המבנה ${mode === 'type-en' ? 'באנגלית' : 'בעברית'}.` : 'גררו כל שם אל הנקודה המתאימה על האיור, או לחצו על שם ואז על הנקודה.';
  host.innerHTML = `<p class="instr">${instr}</p>
    <div class="lg-wrap" style="max-width:${set.maxW}px">${imgHtml}${P.map((p, i) => `<button class="lg-dot ${typed ? 'num' : ''}" data-d="${i}" style="left:${p.x}%;top:${p.y}%" aria-label="נקודה ${i + 1}">${typed ? i + 1 : ''}</button>`).join('')}</div>
    <div id="lg-type" class="lg-type" hidden></div>
    <div id="lg-fb" class="lg-fb" aria-live="polite"></div>
    <div class="lg-pool" id="lg-pool" ${typed ? 'hidden' : ''}>${shuffle(P.map((p, i) => i)).map(i => `<button class="lg-chip ${lang[i] === 'en' ? 'en' : ''}" data-c="${i}" ${lang[i] === 'en' ? 'dir="ltr"' : ''}>${nm(i)}</button>`).join('')}</div>
    <div class="lg-legend" id="lg-legend"></div><div id="lg-end"></div>`;
  const fb = $('#lg-fb', host), pool = $('#lg-pool', host), legend = $('#lg-legend', host), tbox = $('#lg-type', host);
  const dotEl = i => $(`.lg-dot[data-d="${i}"]`, host), chipEl = i => $(`.lg-chip[data-c="${i}"]`, host);
  const say2 = (cls, html) => { fb.className = 'lg-fb explain ' + cls; fb.innerHTML = html; };
  function both(i) { return `<b>${P[i].l}</b> <span dir="ltr" class="lg-en">(${P[i].e})</span>`; }
  function finishDot(c, ok) {
    placed.add(c);
    const dot = dotEl(c); dot.classList.remove('hot', 'pick'); dot.classList.add(ok ? 'ok' : 'revealed'); if (!typed) dot.textContent = placed.size; dot.disabled = true;
    legend.insertAdjacentHTML('beforeend', `<div class="lg-row"><b class="lg-num">${typed ? c + 1 : placed.size}</b><div>${both(c)}<div class="small muted">${P[c].d}</div></div></div>`);
    if (placed.size === n) {
      tbox.hidden = true;
      const pct = Math.max(0, Math.round(100 * (n - wrong) / n));
      $('#lg-end', host).innerHTML = `<div class="explain ${wrong ? 'bad' : 'good'}" style="margin-top:10px">${wrong ? `סיימתם. ${wrong} טעויות, ועכשיו אפשר לעבור על ההסברים למעלה.` : '🎉 מושלם, בלי טעויות!'}</div><button class="btn primary block" id="lg-next" style="margin-top:10px">המשך ←</button>`;
      $('#lg-next', host).onclick = () => onDone(pct);
      $('#lg-next', host).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  function attempt(c, d) {
    if (placed.has(c) || placed.has(d)) return;
    if (c === d) {
      Snd.play('ok'); chipEl(c) && chipEl(c).remove(); sel = null; finishDot(c, true);
      say2('good', `✅ נכון! ${both(c)}: ${P[c].d}`);
    } else {
      wrong++; Store.mistake(set.tag); Snd.play('no');
      const dot = dotEl(d); dot.classList.remove('shake'); void dot.offsetWidth; dot.classList.add('shake');
      say2('bad', `🤔 לא מתאים. ${both(c)}: ${P[c].d} נסו נקודה אחרת.`);
    }
  }
  function select(c) { sel = (sel === c) ? null : c; $$('.lg-chip', host).forEach(b => b.classList.toggle('pick', +b.dataset.c === sel)); }
  /* מצב הקלדה */
  function openType(d) {
    openDot = d; $$('.lg-dot', host).forEach(x => x.classList.toggle('pick', +x.dataset.d === d));
    const he = mode === 'type-he';
    tbox.hidden = false;
    tbox.innerHTML = `<div class="lg-q"><b>נקודה ${d + 1}:</b> איך קוראים למבנה הזה ${he ? 'בעברית' : 'באנגלית'}?</div><div class="row"><input type="text" id="lg-in" ${he ? '' : 'dir="ltr"'} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${he ? 'כתבו כאן שם בעברית' : 'type the name in English'}"><button class="btn primary" id="lg-ok">בדיקה</button></div>`;
    const inp = $('#lg-in', host); setTimeout(() => inp.focus({ preventScroll: true }), 30);
    const go = () => checkType(d, inp.value);
    $('#lg-ok', host).onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  function checkType(d, val) {
    const he = mode === 'type-he', v = labelNorm(val, he);
    if (!v) { say2('', 'כתבו שם ואז לחצו "בדיקה".'); return; }
    const acc = labelAccepts(P[d], he ? 'he' : 'en');
    if (acc.includes(v)) { Snd.play('ok'); tbox.hidden = true; openDot = null; finishDot(d, true); say2('good', `✅ נכון! ${both(d)}: ${P[d].d}`); return; }
    tries[d] = (tries[d] || 0) + 1; wrong++; Store.mistake(set.tag); Snd.play('no');
    if (tries[d] < 2) { const w = nm(d); say2('bad', `🤔 לא בדיוק. רמז: השם מתחיל ב-<b dir="${he ? 'rtl' : 'ltr'}">${w.trim()[0]}</b> ויש בו ${w.split(/\s+/).length} מילים. נסו שוב.`); }
    else { tbox.hidden = true; openDot = null; finishDot(d, false); say2('bad', `זה היה: ${both(d)}. ${P[d].d} (נספרה טעות.)`); }
  }
  host.addEventListener('click', e => {
    if (host._skipClick) { host._skipClick = false; return; }
    const ch = e.target.closest('.lg-chip'), dt = e.target.closest('.lg-dot');
    if (ch) { select(+ch.dataset.c); return; }
    if (typed) { if (dt && !dt.disabled) openType(+dt.dataset.d); return; }
    if (dt && sel != null) attempt(sel, +dt.dataset.d);
    else if (dt && !dt.disabled) say2('', 'בחרו קודם שם מהרשימה, או גררו אותו אל הנקודה.');
  });
  /* גרירה במגע/עכבר */
  pool.addEventListener('pointerdown', e => {
    const ch = e.target.closest('.lg-chip'); if (!ch) return;
    const c = +ch.dataset.c, sx = e.clientX, sy = e.clientY; let ghost = null, moved = false;
    try { ch.setPointerCapture(e.pointerId); } catch (_) { }
    const mv = ev => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 7) return;
      if (!moved) { moved = true; ghost = el(`<div class="lg-ghost">${nm(c)}</div>`); document.body.appendChild(ghost); ch.classList.add('drag'); }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = (ev.clientY - 28) + 'px';
      const t = near(ev.clientX, ev.clientY); $$('.lg-dot', host).forEach(d => d.classList.toggle('hot', d === t));
    };
    const up = ev => {
      ch.removeEventListener('pointermove', mv); ch.removeEventListener('pointerup', up); ch.removeEventListener('pointercancel', up);
      if (!moved) return;
      host._skipClick = true; setTimeout(() => host._skipClick = false, 50);
      ghost.remove(); ch.classList.remove('drag'); $$('.lg-dot', host).forEach(d => d.classList.remove('hot'));
      const t = ev.type === 'pointerup' ? near(ev.clientX, ev.clientY) : null;
      if (t) attempt(c, +t.dataset.d); else if (ev.type === 'pointerup') say2('', 'שחררו את השם ממש על אחת הנקודות.');
    };
    ch.addEventListener('pointermove', mv); ch.addEventListener('pointerup', up); ch.addEventListener('pointercancel', up);
  });
  function near(x, y) {
    let best = null, bd = 34;
    $$('.lg-dot:not(:disabled)', host).forEach(d => { const r = d.getBoundingClientRect(), dd = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)); if (dd < bd) { bd = dd; best = d; } });
    return best;
  }
}

/* ---- sims.js ---- */
'use strict';
/* ===== סימולטורי לולאה: ADH, ‏PTH וסידן, פרולקטין. בכל אחד: חקירה חופשית ומשימות להשגה ===== */
const LV5 = ['נמוך מאוד', 'נמוך', 'תקין', 'גבוה', 'גבוה מאוד'];
const lvRow = (n, v, sub) => `<div class="lvrow"><span class="lvn">${n}</span><span class="lvbar l${v}"><i style="width:${[8, 28, 50, 76, 100][v]}%"></i></span><b class="lvt l${v}">${sub || LV5[v]}</b></div>`;

const SIMS = {
  adh: {
    intro: 'שנו את מצב הגוף ואת התקלה, ועקבו אחרי הצינור המאסף. כל נקודה כחולה בדופן היא תעלת מים. זהו מודל לימודי: הערכים משוערים, להמחשה בלבד.',
    controls: [
      { k: 'water', t: 'מצב המים', opts: [['dry', 'שעות בלי שתייה'], ['ok', 'רגיל'], ['load', 'שתה 1.5 ליטר']] },
      { k: 'fault', t: 'מצב הגוף', opts: [['none', 'תקין'], ['central', 'אין ADH (מרכזית)'], ['nephro', 'הכליה לא מגיבה (כלייתית)']] },
      { k: 'give', t: 'טיפול', opts: [['no', 'ללא'], ['adh', 'מתן ADH']] },
    ],
    init: { water: 'ok', fault: 'none', give: 'no' },
    compute(s) {
      const own = s.fault === 'central' ? 0 : s.fault === 'nephro' ? (s.water === 'load' ? 2 : s.water === 'dry' ? 4 : 3) : { dry: 4, ok: 2, load: 0 }[s.water];
      const adhBlood = s.give === 'adh' ? 4 : own;
      let eff = [0.04, 0.2, 0.5, 0.75, 0.95][adhBlood]; if (s.fault === 'nephro') eff = 0.06;
      const uosm = Math.round(70 + eff * 900), vol = eff < 0.1 ? (s.water === 'dry' ? 7 : 10) : eff < 0.3 ? 5 : eff < 0.6 ? 1.5 : 0.7;
      const sick = eff < 0.1 && s.fault !== 'none';
      const sosm = sick ? (s.water === 'dry' ? 312 : s.water === 'load' ? 290 : 298) : { dry: 296, ok: 287, load: 281 }[s.water];
      const n = Math.round(eff * 10);
      const vis = `<svg viewBox="0 0 320 170" class="ductsvg" role="img" aria-label="צינור מאסף, ${n} תעלות מים">
        <rect x="108" y="8" width="70" height="150" rx="10" class="d-lumen"/><text x="143" y="22" text-anchor="middle" class="ch-t">צינור מאסף</text><rect x="182" y="8" width="26" height="150" rx="8" class="d-cell"/><rect x="214" y="8" width="96" height="150" rx="10" class="d-blood"/><text x="262" y="22" text-anchor="middle" class="ch-t">דם</text>
        ${Array.from({ length: 10 }, (_, i) => `<circle cx="182" cy="${34 + i * 12.5}" r="4.2" class="${i < n ? 'd-aqp' : 'd-aqp off'}"/>`).join('')}
        ${Array.from({ length: Math.ceil(n / 2) }, (_, i) => `<path class="d-flow" d="M150 ${42 + i * 24} H236" /><path class="d-head" d="M236 ${42 + i * 24} l-9 -5 v10z"/>`).join('')}
        <path d="M143 158 v10" class="d-out"/><g>${Array.from({ length: Math.min(12, Math.ceil(vol)) }, (_, i) => `<path class="d-drop" transform="translate(${14 + (i % 4) * 22},${60 + Math.floor(i / 4) * 30})" d="M8 0 C14 9 16 12 16 16 A8 8 0 1 1 0 16 C0 12 2 9 8 0Z" style="opacity:${0.35 + (1 - eff) * 0.6}"/>`).join('')}</g><text x="50" y="42" text-anchor="middle" class="ch-t">שתן ביממה</text></svg>`;
      const rows = lvRow('ADH בדם', adhBlood) + lvRow('תעלות מים בקרום', clamp(Math.round(eff * 4), 0, 4), `${n} מתוך 10`) + lvRow('נפח שתן', vol >= 7 ? 4 : vol >= 4 ? 3 : vol >= 1.2 ? 2 : 1, `כ-${vol} ליטר ליום`) + lvRow('ריכוז השתן', uosm > 700 ? 4 : uosm > 450 ? 3 : uosm > 280 ? 2 : uosm > 120 ? 1 : 0, `${uosm} mOsm/L`) + lvRow('ריכוז הדם', sosm > 305 ? 4 : sosm > 295 ? 3 : sosm >= 275 ? 2 : 1, `${sosm} mOsm/L`);
      const note = s.fault === 'nephro' ? 'יש ADH, ולעתים אפילו הרבה, אבל הכליה לא מגיבה. גם ADH מבחוץ לא עוזר.' : s.fault === 'central' ? (s.give === 'adh' ? 'ההורמון החסר הגיע מבחוץ, והכליה התקינה מרכזת את השתן. מעכשיו נספגים יותר מים, אבל המתן לא מחזיר מים שכבר אבדו.' : 'בלי ADH יש מעט מאוד תעלות מים (AQP2) בקרום, והמים יוצאים בשתן.') : s.give === 'adh' ? 'ADH נוסף אצל אדם בריא: הכליה שומרת יותר מים.' : s.water === 'dry' ? 'הדם מתרכז, ADH עולה, והכליה שומרת מים.' : s.water === 'load' ? 'הדם מדולל, ADH יורד, והעודף יוצא בשתן.' : 'מצב איזון.';
      return { vis, rows, note, uosm, vol, eff, adhBlood };
    },
    tasks: [
      { t: 'הביאו גוף <b>תקין</b> לשתן מדולל מאוד.', ok: (s, o) => s.fault === 'none' && o.uosm < 200, sol: 'תקין, שתה 1.5 ליטר' },
      { t: 'צרו מצב שבו יש <b>ADH גבוה</b> ובכל זאת שתן מדולל.', ok: (s, o) => o.adhBlood >= 3 && o.uosm < 200, sol: 'תקלה כלייתית' },
      { t: 'מצאו מטופל שמתן ADH <b>מקל</b> על התסמין.', ok: (s, o) => s.fault === 'central' && s.give === 'adh', sol: 'מרכזית עם מתן ADH' },
    ],
  },
  pth: {
    intro: 'בחרו מצב וראו מה קורה בשלוש התחנות. אחר כך השלימו את המשימות.',
    controls: [
      { k: 'c', t: 'מצב', wide: true, opts: [['norm', 'תקין'], ['dropca', 'ירידה זמנית בסידן (בריא)'], ['risca', 'עלייה זמנית בסידן (בריא)'], ['prim', 'אדנומה ביותרת התריס'], ['ckd', 'מחלת כליות כרונית'], ['vitd', 'חסר ויטמין D'], ['tert', 'אחרי שנים של מחלת כליות'], ['hypo', 'בלוטות שהוסרו בניתוח']] },
      { k: 'ph', t: 'שלב (רק בהפרעה זמנית)', opts: [['1', '1. ההפרעה'], ['2', '2. תגובת הגוף'], ['3', '3. חזרה לאיזון']] },
    ],
    init: { c: 'norm', ph: '2' },
    compute(s) {
      // [PTH, Ca, P, bone, kidneyCa, gut, vitD-active]
      const T = {
        norm: [2, 2, 2, 2, 2, 2, 2, 'איזון: הסידן בטווח, ו-PTH ברמת בסיס.'],
        dropca: { 1: [2, 1, 2, 2, 2, 2, 2, '<b>ההפרעה:</b> הסידן בדם ירד. PTH עדיין ברמת הבסיס.'], 2: [3, 1, 2, 3, 3, 3, 3, '<b>תגובת הגוף:</b> הירידה בסידן מגבירה את הפרשת PTH, ושלוש התחנות פועלות להעלות את הסידן.'], 3: [2, 2, 2, 2, 2, 2, 2, '<b>חזרה להומאוסטזיס:</b> הסידן חזר לטווח, ולכן גם PTH חזר לרמת הבסיס.'] }[s.ph],
        risca: { 1: [2, 3, 2, 2, 2, 2, 2, '<b>ההפרעה:</b> הסידן בדם עלה. PTH עדיין ברמת הבסיס.'], 2: [1, 3, 2, 1, 1, 1, 1, '<b>תגובת הגוף:</b> PTH יורד (וקלציטונין עולה מעט), ופחות סידן נכנס לדם.'], 3: [2, 2, 2, 2, 2, 2, 2, '<b>חזרה להומאוסטזיס:</b> הסידן חזר לטווח, ולכן גם PTH חזר לרמת הבסיס.'] }[s.ph],
        prim: [4, 3, 1, 4, 3, 3, 3, 'הפרשת ההורמון מהאדנומה אינה כפופה למשוב התקין. <b>ראשוני:</b> PTH גבוה וסידן גבוה, זרחן נוטה לרדת. למרות הספיגה בכליה, מגיע לשתן הרבה סידן, ולכן אבנים.'],
        ckd: [4, 1, 4, 3, 1, 1, 0, '<b>שניוני:</b> יכולת הכליה להפריש זרחן ולהפעיל ויטמין D פוחתת (בשלב מוקדם הזרחן עוד עשוי להיות תקין). הסידן נוטה לרדת, והבלוטות מפצות ב-PTH גבוה.'],
        vitd: [3, 1, 1, 3, 3, 0, 0, '<b>שניוני:</b> בלי ויטמין D המעי לא סופג מספיק סידן. PTH עולה, הסידן נמוך או תקין, והזרחן נוטה לרדת.'],
        tert: [4, 3, 3, 4, 1, 1, 0, '<b>שלישוני:</b> אחרי גירוי ממושך הבלוטות פועלות לבד. PTH גבוה מאוד, והסידן כבר גבוה. הזרחן תלוי בתפקוד הכליה.'],
        hypo: [0, 1, 3, 1, 1, 1, 1, '<b>תת-פעילות:</b> בלי PTH הסידן יורד והזרחן עולה.'],
      }[s.c];
      const [pth, ca, p, bone, kid, gut, vd, note] = T;
      const station = (ic, n, v, txt) => `<div class="station l${v}"><span class="s-ic">${ic}</span><b>${n}</b><small>${txt[v < 2 ? 0 : v > 2 ? 2 : 1]}</small></div>`;
      const vis = `<div class="stations">${station('🦴', 'עצם', bone, ['פחות סידן יוצא', 'קצב רגיל', 'פירוק מוגבר'])}${station('🫘', 'כליה', kid, ['פחות סידן נשמר', 'קצב רגיל', 'יותר ספיגת סידן'])}${station('🌀', 'מעי', gut, ['ספיגה מופחתת', 'ספיגה רגילה', 'ספיגה מוגברת'])}</div>`;
      return { vis, rows: lvRow('PTH', pth) + lvRow('סידן בדם', ca, ca === 1 && (s.c === 'ckd' || s.c === 'vitd') ? 'נמוך או תקין' : null) + lvRow('זרחן בדם', p) + lvRow('ויטמין D פעיל', vd), note, pth, ca };
    },
    tasks: [
      { t: 'מצאו מצב עם <b>PTH גבוה וסידן גבוה</b>, שמתחיל בבלוטה עצמה.', ok: s => s.c === 'prim', sol: 'אדנומה ביותרת התריס' },
      { t: 'מצאו מצב שבו PTH גבוה <b>כפיצוי</b>, בגלל בעיה במעי.', ok: s => s.c === 'vitd', sol: 'חסר ויטמין D' },
      { t: 'מצאו מצב שבו גם PTH וגם הסידן <b>נמוכים</b>.', ok: (s, o) => o.pth <= 1 && o.ca <= 1, sol: 'בלוטות שהוסרו' },
    ],
  },
  prl: {
    intro: 'הפעילו וכבו מצבים, ועקבו אחרי הבלם (דופמין) ואחרי ציר המין.',
    controls: [
      { k: 'nurse', t: '🤱 הנקה', toggle: true }, { k: 'block', t: '💊 תרופה שחוסמת דופמין', toggle: true }, { k: 'tumor', t: '🔴 אדנומה שמפרישה פרולקטין', toggle: true },
      { k: 'cut', t: '✂️ ניתוק הקשר מההיפותלמוס', toggle: true }, { k: 'agon', t: '🟢 תרופה שמחקה דופמין', toggle: true },
    ],
    init: { nurse: false, block: false, tumor: false, cut: false, agon: false },
    compute(s) {
      let brake = 2; if (s.nurse) brake = 1; if (s.block) brake = 0; if (s.cut) brake = 0; if (s.agon && !s.block) brake = s.cut ? 3 : 4;
      let prl = [4, 3, 2, 1, 1][brake]; if (s.cut || s.block) prl = 3; if (s.nurse) prl = Math.max(prl, 3);
      if (s.tumor) prl = s.agon && !s.block ? 2 : 4;
      const gnrh = prl >= 3 ? 1 : 2, sex = gnrh === 1 ? 1 : 2, milk = prl >= 3;
      const vis = `<div class="prlvis"><div class="pv ${brake === 0 ? 'off' : ''}">🧠<small>דופמין (הבלם)</small></div><span class="pv-arr ${brake >= 2 ? 'strong' : ''}">⊣</span><div class="pv ${prl >= 3 ? 'hot' : ''}">🎯<small>תאי פרולקטין${s.tumor ? ' + אדנומה' : ''}</small></div><span class="pv-arr">←</span><div class="pv ${milk ? 'hot' : ''}">🥛<small>${milk ? 'ייצור חלב מוגבר (ייתכן גלקטוריאה)' : 'אין ייצור חלב מוגבר'}</small></div></div>`;
      const note = s.tumor && s.agon && !s.block ? 'התרופה שמחקה דופמין מפעילה את הבלם גם על תאי הגידול. הפרולקטין יורד, ובדרך כלל הגידול קטן.' : s.tumor ? 'הגידול מפריש הרבה, ופרולקטין גבוה מדכא את GnRH.' : s.cut ? 'בלי דופמין מההיפותלמוס אין בלם, והפרולקטין עולה. (אבל במצב כזה הורמונים אחרים של היותרת יורדים.)' : s.block ? 'התרופה חוסמת את הקולטן לדופמין. הבלם לא עובד.' : s.nurse ? 'היניקה מפחיתה את הדופמין, והפרולקטין עולה: זה מצב תקין.' : 'במצב רגיל הדופמין מחזיק את הפרולקטין נמוך.';
      return { vis, rows: lvRow('פעולת הדופמין', brake) + lvRow('פרולקטין', prl) + lvRow('GnRH', gnrh) + lvRow('הורמוני מין', sex), note, prl, brake };
    },
    tasks: [
      { t: 'הגיעו ל<b>פרולקטין גבוה בלי שום גידול ובלי הנקה</b>.', ok: (s, o) => o.prl >= 3 && !s.tumor && !s.nurse, sol: 'תרופה חוסמת דופמין, או ניתוק הקשר' },
      { t: 'יש אדנומה. <b>החזירו את הפרולקטין לתקין</b> בלי ניתוח.', ok: (s, o) => s.tumor && o.prl === 2, sol: 'אדנומה ותרופה שמחקה דופמין' },
      { t: 'מצאו מצב <b>תקין וטבעי</b> שבו הפרולקטין גבוה.', ok: (s, o) => s.nurse && !s.tumor && !s.block && !s.cut && o.prl >= 3, sol: 'הנקה בלבד' },
    ],
  },
};

function loopSim(root, spec) {
  const S = SIMS[spec.sim], host = cardIn(root); const st = { ...S.init }; let task = 0, attempts = 0, firstOk = 0, msg = '';
  function render() {
    const o = S.compute(st), T = S.tasks[task];
    host.innerHTML = `<p class="instr">${S.intro}</p>
      ${T ? `<div class="mission"><b>🎯 משימה ${task + 1} מתוך ${S.tasks.length}:</b> ${T.t}${IS_TEACHER ? `<div class="tnote"><b>פתרון:</b> ${T.sol}</div>` : ''}</div>` : '<div class="mission done">🏆 כל המשימות הושלמו. אפשר להמשיך לחקור או להתקדם.</div>'}
      <div class="simctl">${S.controls.map(c => c.toggle ? `<button type="button" class="toggle ${st[c.k] ? 'on' : ''}" data-tg="${c.k}" aria-pressed="${!!st[c.k]}"><span>${c.t}</span><span class="sw"></span></button>` : `<div class="ctlrow"><span class="small muted">${c.t}</span><div class="${c.wide ? 'chip-pool' : 'seg'}">${c.opts.map(([v, n]) => `<button type="button" class="${c.wide ? 'chipx ' + (st[c.k] === v ? 'pick' : '') : (st[c.k] === v ? 'on' : '')}" data-c="${c.k}" data-v="${v}">${n}</button>`).join('')}</div></div>`).join('')}</div>
      <div class="simout">${o.vis}<div class="lvrows">${o.rows}</div><div class="explain">${o.note}</div></div>
      <div class="fb">${msg}</div>
      ${T ? '<button class="btn primary block" data-chk style="margin-top:10px">✔ זה הפתרון שלי למשימה</button><button class="btn ghost sm block" data-skip style="margin-top:6px">דילוג על המשימה</button>' : '<button class="btn primary block" data-go style="margin-top:10px">המשך ←</button>'}`;
  }
  render();
  host.onclick = e => {
    const tg = e.target.closest('[data-tg]'), c = e.target.closest('[data-c]');
    if (tg) { st[tg.dataset.tg] = !st[tg.dataset.tg]; msg = ''; render(); return; }
    if (c) { st[c.dataset.c] = c.dataset.v; msg = ''; render(); return; }
    if (e.target.closest('[data-chk]')) {
      const o = S.compute(st), ok = S.tasks[task].ok(st, o); attempts++;
      if (ok) { if (attempts === 1) firstOk++; else firstOk += .5; task++; attempts = 0; msg = exBox(true, '✅ השגתם את המטרה!'); Snd.play('ok'); }
      else { msg = exBox(false, '🤔 עדיין לא. בדקו שוב את המטרה מול הערכים.'); Snd.play('no'); Store.mistake(spec.sim === 'pth' ? 'pth' : spec.sim); }
      render(); return;
    }
    if (e.target.closest('[data-skip]')) { task++; attempts = 0; msg = ''; render(); return; }
    if (e.target.closest('[data-go]')) spec.onDone(Math.round(100 * firstOk / S.tasks.length));
  };
}
ACT_KEYS.loopSim = s => `<p class="small"><b>משימות בסימולטור:</b></p><ol class="small">${SIMS[s.sim].tasks.map(t => `<li>${t.t} <b>${t.sol}</b></li>`).join('')}</ol>`;

/* ===== מעבדת הצירים המונפשת (עותק מוטמע של הסימולטור של אורי) ===== */
function axisFrame(root, done) {
  const host = cardIn(root);
  if (typeof AXIS_LAB === 'undefined') { host.innerHTML = '<p>הסימולטור לא נטען בקובץ הזה.</p>'; goBtn(host, 'המשך ←', () => done(null)); return; }
  host.innerHTML = '<p class="instr">בחרו ציר, צפו ב"מצב למידה" במחלה אחת לפחות מכל ציר, ואז נסו את "מצב אבחון".</p><div class="simframe"></div><p class="small muted center">הסימולטור נגלל בתוך המסגרת.</p>';
  const fr = document.createElement('iframe'); fr.title = 'מעבדת הצירים ההורמונליים'; fr.setAttribute('loading', 'lazy'); fr.srcdoc = AXIS_LAB;
  $('.simframe', host).appendChild(fr);
  const full = el('<button class="btn block" style="margin-top:8px">⛶ פתיחה במסך מלא</button>'); host.appendChild(full);
  full.onclick = () => { const on = host.classList.toggle('simfull'); full.textContent = on ? '✕ יציאה ממסך מלא' : '⛶ פתיחה במסך מלא'; document.body.classList.toggle('noscroll', on); };
  goBtn(host, 'סיימתי לחקור, המשך ←', () => { document.body.classList.remove('noscroll'); done(null); });
}

/* ---- sugarmodel.js ---- */
'use strict';
let MEAL = 200;
/* ===== מודל איכותי של איזון הגלוקוז (להמחשה בלבד). צעד = 5 דקות =====
   beta: יכולת ההפרשה של תאי בטא. sensM: רגישות שריר ושומן. sensL: רגישות הכבד. */
const SUGAR_STATES = {
  normal: { n: 'אדם בריא', beta: 1, sensM: 1, sensL: 1, g0: 90 },
  t1: { n: 'סוכרת סוג 1', beta: 0.004, sensM: 1, sensL: 1, g0: 300, k0: 3 },
  t2e: { n: 'סוכרת סוג 2 בתחילתה', beta: 1.12, sensM: 0.03, sensL: 0.09, g0: 131 },
  t2l: { n: 'סוכרת סוג 2 מתקדמת', beta: 0.37, sensM: 0.03, sensL: 0.08, g0: 180 },
  gdm: { n: 'סוכרת היריון', beta: 1.95, sensM: 0.13, sensL: 0.21, g0: 102 },
  hypo: { n: 'היפוגליקמיה מעודף אינסולין', beta: 1, sensM: 1, sensL: 1, g0: 90, ext: 3 },
  pre: { n: 'טרום-סוכרת', beta: 1.71, sensM: 0.18, sensL: 0.17, g0: 104 },
};
function sugarRun(o) {
  const base = SUGAR_STATES[o.state || 'normal'], bm = o.betaMul != null ? o.betaMul : 1, sm = o.sensMul != null ? o.sensMul : 1;
  const S = { ...base, beta: base.beta * bm, sensM: base.sensM * sm, sensL: base.sensL * sm }, steps = o.steps || 72; // 6 שעות
  let G = o.g0 != null ? o.g0 : S.g0, Ie = null, glyc = 60, ket = S.k0 || 0.1;
  const out = [];
  const secretion = g => S.beta * clamp(10 + 1.15 * (g - 90), 1.5, 82);
  Ie = S.beta < 0.05 ? 0.2 : secretion(G);
  const warm = o.noWarm ? 0 : 144; // מתייצבים לפני תחילת התרחיש
  for (let t = -warm; t <= steps; t++) {
    const on = t >= 0;
    const meal = on && o.meal != null ? o.meal : null;
    let carbs = 0;
    if (meal != null) { const m = t - meal; if (m >= 0 && m < 30) carbs = (m / 36) * Math.exp(-m / 6) * MEAL * (o.lowCarb ? 0.55 : 1); }
    const ex = on && o.exercise != null && t >= o.exercise && t < o.exercise + 12;
    const stress = on && o.stress != null && t >= o.stress && t < o.stress + 24;
    let ext = 0;
    const dose = o.insulin || base.ext || 0;
    if (dose && on) { const at = o.insulinAt != null ? o.insulinAt : 0, m = t - at; if (m >= 0) ext = [0, 18, 45, 110][dose] * (m / 12) * Math.exp(1 - m / 12); }
    if (o.insulinBasal) ext += o.insulinBasal;
    Ie += (secretion(G) - Ie) * 0.3;
    const I = Ie + ext;
    const boostM = (o.active ? 1.35 : 1) * (o.metformin ? 1.12 : 1) * (stress ? 0.65 : 1);
    const xM = S.sensM * boostM * I / 10, xL = S.sensL * (o.metformin ? 1.15 : 1) * (o.active ? 1.22 : 1) * (stress ? 0.7 : 1) * I / 10;
    let gn = clamp(1 + (92 - G) / 55, 0.35, 2.6) + 0.75 * Math.max(0, 1 - Math.min(1, I / 8));
    if (stress) gn += 0.5;
    let hgp = 1.9 * (0.4 + 0.6 * gn) / (0.42 + 0.58 * Math.min(xL, 6));
    if (o.metformin) hgp *= 0.78;
    if (stress) hgp += 2.4;
    const brain = G > 55 ? 1.0 : 1.0 * Math.max(0, (G - 20) / 35);
    const muscle = Math.min(xM, 11) * G / 100 * 0.9;
    const exUp = ex ? 2.1 * Math.min(1.6, G / 100) * (ext > 8 ? 1.5 : 1) : 0;
    const renal = G > 180 ? (G - 180) * 0.022 : 0;
    const mass = Math.max(0, G - 92) * 0.012 * (o.active ? 1.45 : 1); // קליטה שתלויה בריכוז עצמו
    const dG = carbs + hgp - brain - muscle - exUp - renal - mass;
    G = clamp(G + dG, 25, 600);
    const xF = S.sensM * I / 10 + (S.beta > 0.3 ? 0.35 : 0);
    ket = clamp(ket + (xF < 0.35 ? (0.35 - xF) * 0.5 : -0.12 * Math.min(2, xF)), 0.1, 6);
    const store = xL > 1.4 && G > 100, release = !store && (gn > 1.05 || xL < 0.8 || ex || stress);
    glyc = clamp(glyc + (store ? 1.1 : release ? -0.8 : -0.15), 4, 100);
    if (on) out.push({ t, G, I: I * (S.beta < 0.05 && !ext ? 1 : 1), Ie, ext, gn, hgp, muscle: muscle + exUp, renal, brain, ket, glyc, store, release, ex, stress, carbs });
  }
  return out;
}
function sugarStats(run) {
  const at = i => run[Math.min(i, run.length - 1)];
  return { start: run[0].G, peak: Math.max(...run.map(p => p.G)), h2: at(24).G, min: Math.min(...run.map(p => p.G)), insStart: run[0].I, insPeak: Math.max(...run.map(p => p.I)), ket: Math.max(...run.map(p => p.ket)) };
}

/* ---- sugarlab.js ---- */
'use strict';
/* ===== מעבדת הסוכר: חוקרים, מנבאים, משווים, "מי המטופל" ===== */
const SL_STATES = ['normal', 'pre', 't1', 't2e', 't2l', 'gdm', 'hypo'];
const SL_PCT = [0, 10, 25, 50, 75, 100, 125, 150];
const slName = k => SUGAR_STATES[k].n;
const slTime = t => `${Math.floor(t * 5 / 60)}:${String(t * 5 % 60).padStart(2, '0')}`;

/* גרף: series [{pts, cls}], עד אינדקס upto */
function slChart(title, series, { yMax, yMin = 0, lines = [], upto = 72, marks = [], h = 118 }) {
  const W = 340, H = h, X = k => 30 + (W - 40) * k / 72, Y = v => H - 18 - (H - 30) * (clamp(v, yMin, yMax) - yMin) / (yMax - yMin);
  return `<svg class="chart slch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">
    ${lines.map(l => `<line x1="30" x2="${W - 10}" y1="${Y(l.v)}" y2="${Y(l.v)}" class="ch-ref"/><text x="28" y="${Y(l.v) + 3}" text-anchor="end" class="ch-t">${l.v}</text>`).join('')}
    ${marks.map(m => `<line x1="${X(m.at)}" x2="${X(m.at)}" y1="14" y2="${H - 18}" class="ch-mark"/><text x="${X(m.at) + 2}" y="${H - 20}" class="ch-t">${m.t}</text>`).join('')}
    ${series.map(s => `<polyline class="${s.cls}" points="${s.pts.slice(0, upto + 1).map((v, k) => X(k) + ',' + Y(v)).join(' ')}"/>`).join('')}
    ${[0, 24, 48, 72].map(k => `<text x="${X(k)}" y="${H - 5}" text-anchor="middle" class="ch-t">${slTime(k)}</text>`).join('')}
    <text x="${W - 6}" y="11" text-anchor="end" class="ch-t ch-title">${title}</text></svg>`;
}
const slGlu = (runs, upto, marks, labels) => slChart('גלוקוז (mg/dL)', runs.map((r, i) => ({ pts: r.map(p => p.G), cls: i ? 'ch-base2' : 'ch-line' })), { yMax: 450, yMin: 0, lines: [{ v: 70 }, { v: 180 }], upto, marks, h: 150 });
const slIns = (runs, upto) => slChart('אינסולין בדם (יחסי)', runs.map((r, i) => ({ pts: r.map(p => p.I), cls: i ? 'ch-base2' : 'ch-ins' })), { yMax: Math.max(100, ...runs.flatMap(r => r.map(p => p.I))), upto, h: 92 });
const slGn = (runs, upto) => slChart('גלוקגון (יחסי)', runs.map((r, i) => ({ pts: r.map(p => p.gn), cls: i ? 'ch-base2' : 'ch-gn' })), { yMax: 3, upto, h: 92 });

function slOrgans(p, opts) {
  const lv = (v, a, b) => v < a ? 'l1' : v > b ? 'l3' : 'l2';
  const org = (ic, n, cls, txt) => `<div class="organ ${cls}"><span class="o-ic">${ic}</span><b>${n}</b><small>${txt}</small></div>`;
  const insTxt = p.Ie < 2 ? 'תאי בטא לא מפרישים' : p.Ie > 40 ? 'מפריש הרבה אינסולין' : p.Ie > 14 ? 'מפריש אינסולין' : p.G < 80 ? 'מפריש בעיקר גלוקגון' : 'הפרשת בסיס';
  const liver = (p.store ? 'בונה גליקוגן' : p.release ? 'מפרק גליקוגן' : 'מאזן') + (p.hgp > 2.1 ? ', ומייצר הרבה גלוקוז (גלוקוניאוגנזה)' : '');
  return `<div class="organs">
    ${org('🫀', 'לבלב', lv(p.Ie, 8, 25), insTxt)}
    ${org('🟤', 'כבד', p.hgp > 2.4 ? 'warn' : '', `${liver}<span class="glyc"><i style="width:${p.glyc}%"></i></span><em>מאגר גליקוגן</em>`)}
    ${org('💪', 'שריר', p.muscle < .6 ? 'l1' : p.muscle > 2.2 ? 'l3' : 'l2', p.ex ? 'במאמץ: קולט גלוקוז גם בלי להסתמך על אינסולין' : p.muscle < .6 ? 'כמעט לא קולט גלוקוז' : p.muscle > 2.2 ? 'קולט הרבה גלוקוז' : 'קליטה מתונה')}
    ${org('🟡', 'רקמת שומן', p.ket > .8 ? 'warn' : '', p.ket > .8 ? 'מפרקת שומן, והכבד מייצר גופי קטו' : p.I > 20 ? 'אוגרת שומן' : 'פירוק מתון')}
    ${org('🧠', 'מוח', p.G < 54 ? 'danger' : p.G < 70 ? 'warn' : '', p.G < 54 ? '⚠️ חסר דלק: בלבול וסכנה' : p.G < 70 ? 'אספקת הדלק בירידה' : 'קולט גלוקוז בלי אינסולין')}
    ${org('🫘', 'כליה', p.renal > 0 ? 'warn' : '', p.renal > 0 ? 'מעבר לסף: גלוקוז בשתן, ואיתו מים' : 'כל הגלוקוז נספג בחזרה')}
  </div>
  <div class="slvals"><span>🩸 <b>${Math.round(p.G)}</b></span><span>אינסולין <b>${Math.round(p.I)}</b></span><span>גלוקגון <b>${p.gn.toFixed(1)}</b></span><span>קטונים <b class="${p.ket > 1.5 ? 'H' : ''}">${p.ket < .5 ? 'אין' : p.ket < 1.5 ? 'מעט' : p.ket < 3.5 ? 'הרבה' : 'כמות גדולה מאוד'}</b></span></div>
  <p class="small muted center">🩸 גלוקוז בדם במ"ג/ד"ל. נורמה בצום: 70–99. שעתיים אחרי העמסה: מתחת ל-140.</p>
  ${p.G < 54 ? '<div class="explain bad">🚨 היפוגליקמיה משמעותית (מתחת ל-54). המוח תלוי בגלוקוז.</div>' : p.G < 70 ? '<div class="explain bad">⚠️ היפוגליקמיה (מתחת ל-70). אצל מי שמטופל בסוכרת זה מחייב טיפול.</div>' : p.G > 250 && p.ket > 2.5 ? '<div class="explain bad">🚨 סוכר גבוה עם הרבה קטונים: סכנה לקטואצידוזיס.</div>' : ''}`;
}

/* ---- 1. חקירה חופשית ---- */
function sugarExplore(root, spec) {
  const host = cardIn(root);
  const st = { state: 'normal', event: 'meal', exercise: false, stress: false, insulin: 0, metformin: false, active: false, lowCarb: false, beta: 100, sens: 100 };
  const seen = new Set(); let run = null, upto = 72, timer = null, prev = null;
  const opts = () => ({ state: st.state, meal: st.event === 'meal' ? 3 : null, exercise: st.exercise ? 12 : null, stress: st.stress ? 6 : null, insulin: st.insulin, insulinAt: 0, insulinBasal: st.state === 't1' && st.insulin ? 9 : 0, metformin: st.metformin, active: st.active, lowCarb: st.lowCarb, betaMul: st.beta / 100, sensMul: st.sens / 100 });
  const marks = () => [st.event === 'meal' ? { at: 3, t: '🍽️' } : null, st.exercise ? { at: 12, t: '🏃' } : null, st.stress ? { at: 6, t: '😰' } : null, st.insulin || st.state === 'hypo' ? { at: 0, t: '💉' } : null].filter(Boolean);
  const tgl = (k, n) => `<button type="button" class="chipx ${st[k] ? 'pick' : ''}" data-tg="${k}" aria-pressed="${st[k]}">${n}</button>`;
  function draw() {
    host.innerHTML = `<p class="instr">בונים ניסוי: בוחרים אדם, אירוע וטיפול, ומריצים 6 שעות. אחר כך גוררים את סרגל הזמן ורואים מה עושה כל איבר.</p>
      <div class="ctlrow"><span class="small muted">מי האדם?</span><div class="chip-pool">${SL_STATES.map(k => `<button type="button" class="chipx ${st.state === k ? 'pick' : ''}" data-st="${k}">${slName(k)}</button>`).join('')}</div></div>
      <div class="ctlrow"><span class="small muted">🔧 תקלות: מזיזים ביחס לאדם שנבחר (100% = בלי שינוי)</span>
        ${[['beta', 'תפקוד תאי בטא'], ['sens', 'רגישות התאים לאינסולין']].map(([k, n]) => `<div class="slider"><label><span>${n}: <b data-pct="${k}">${st[k]}%</b></span></label><input type="range" min="0" max="${SL_PCT.length - 1}" step="1" value="${SL_PCT.indexOf(st[k])}" data-fault="${k}" aria-label="${n}"></div>`).join('')}</div>
      <div class="ctlrow"><span class="small muted">מה קורה?</span><div class="seg"><button data-ev="meal" class="${st.event === 'meal' ? 'on' : ''}">🍽️ ארוחה</button><button data-ev="fast" class="${st.event === 'fast' ? 'on' : ''}">⏳ צום</button></div></div>
      <div class="chip-pool">${tgl('exercise', '🏃 מאמץ (אחרי שעה)')}${tgl('stress', '😰 מצב דחק')}${tgl('lowCarb', '🥗 פחות פחמימות')}${tgl('active', '🚴 פעילות קבועה')}${tgl('metformin', '💊 מטפורמין')}</div>
      <div class="ctlrow"><span class="small muted">💉 אינסולין מבחוץ ${st.state === 't1' ? '(בסוג 1 מוסיפים גם אינסולין בסיס)' : ''}</span><div class="seg">${['ללא', 'מעט', 'בינוני', 'הרבה'].map((n, i) => `<button data-in="${i}" class="${st.insulin === i ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <button class="btn primary block" data-run style="margin-top:8px">▶ מריצים</button>
      <div class="slout"></div>
      <p class="small muted">⚠️ מודל מפושט להמחשה. הערכים אינם נתונים של מטופל ואינם הנחיה לטיפול.</p>
      <div class="small muted">חקרתם ${seen.size} מצבים שונים${seen.size < 3 && !IS_TEACHER ? ' (לפחות 3 כדי להמשיך)' : ''}.</div>
      ${seen.size >= 3 || IS_TEACHER ? '<button class="btn block" data-go style="margin-top:8px">ממשיכים לאתגר הניבוי ←</button>' : ''}`;
    $$('[data-fault]', host).forEach(r => r.oninput = () => { const k = r.dataset.fault; st[k] = SL_PCT[+r.value]; $(`[data-pct="${k}"]`, host).textContent = st[k] + '%'; });
    if (run) output();
  }
  function output() {
    const o = $('.slout', host); if (!o) return;
    const runs = prev ? [run, prev] : [run];
    o.innerHTML = `${slGlu(runs, upto, marks())}${slIns(runs, upto)}${slGn(runs, upto)}${prev ? '<div class="chleg"><span><i class="k1"></i>הניסוי הנוכחי</span><span><i class="k4"></i>הניסוי הקודם</span></div>' : ''}
      <div class="slider"><label><span>🕒 זמן: ${slTime(upto)} שעות</span></label><input type="range" min="0" max="72" value="${upto}" data-time aria-label="זמן בניסוי"></div><div class="slorg">${slOrgans(run[upto])}</div>`;
    $('[data-time]', o).oninput = e => {
      upto = +e.target.value; clearInterval(timer);
      $$('.slch', o).forEach(x => x.remove()); o.insertAdjacentHTML('afterbegin', slGlu(runs, upto, marks()) + slIns(runs, upto) + slGn(runs, upto));
      $('.slider label span', o).textContent = `🕒 זמן: ${slTime(upto)} שעות`; $('.slorg', o).innerHTML = slOrgans(run[upto]);
    };
  }
  draw();
  host.addEventListener('click', e => {
    const s = e.target.closest('[data-st]'), ev = e.target.closest('[data-ev]'), tg = e.target.closest('[data-tg]'), ins = e.target.closest('[data-in]');
    if (s) { st.state = s.dataset.st; draw(); }
    else if (ev) { st.event = ev.dataset.ev; draw(); }
    else if (tg) { st[tg.dataset.tg] = !st[tg.dataset.tg]; draw(); }
    else if (ins) { st.insulin = +ins.dataset.in; draw(); }
    else if (e.target.closest('[data-run]')) {
      prev = run; run = sugarRun(opts()); seen.add(st.state + st.event + [st.exercise, st.stress, st.insulin, st.metformin, st.active, st.lowCarb, st.beta, st.sens].join());
      upto = 0; draw(); clearInterval(timer);
      const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
      if (reduce) { upto = 72; output(); }
      else timer = setInterval(() => { if (!document.body.contains(host)) { clearInterval(timer); return; } upto = Math.min(72, upto + 3); output(); if (upto >= 72) clearInterval(timer); }, 160);
      $('.slout', host).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    else if (e.target.closest('[data-go]')) { clearInterval(timer); spec.onDone(null); }
  });
}
ACT_KEYS.sugarExplore = () => '<p class="small"><b>חקירה חופשית:</b> בלי ציון.</p>';

/* ---- 2. מנבאים ואז מריצים ---- */
const SL_PRED = [
  { q: 'אדם עם <b>סוכרת סוג 1 ללא טיפול</b> אוכל ארוחה. מה צפוי בהשוואה לאדם בריא?', a: { state: 't1', meal: 3 }, b: { state: 'normal', meal: 3 }, ans: { G: 1, I: -1, gn: 1 }, why: 'אין אינסולין, ולכן קליטת הגלוקוז בשריר ובשומן פוחתת מאוד. בלי אינסולין גם הגלוקגון לא מדוכא, והכבד ממשיך לשחרר גלוקוז.' },
  { q: 'אדם עם <b>סוכרת סוג 2 בתחילתה</b> אוכל את אותה ארוחה. בהשוואה לאדם בריא:', a: { state: 't2e', meal: 3 }, b: { state: 'normal', meal: 3 }, ans: { G: 1, I: 1 }, why: 'יש הרבה אינסולין, אבל התאים מגיבים מעט (תנגודת). לכן גם אינסולין גבוה וגם סוכר גבוה.' },
  { q: 'אדם בריא <b>מקבל מנת אינסולין גדולה ולא אוכל</b>. בהשוואה לצום רגיל:', a: { state: 'normal', insulin: 3 }, b: { state: 'normal' }, ans: { G: -1, I: 1, gn: 1 }, why: 'האינסולין מכניס גלוקוז לתאים ומעכב את הכבד, והסוכר יורד. הגוף מנסה להתגונן בגלוקגון.' },
  { q: 'אדם בריא נמצא ב<b>דחק חריף</b> בזמן צום. בהשוואה לצום רגוע:', a: { state: 'normal', stress: 2 }, b: { state: 'normal' }, ans: { G: 1, I: 1 }, why: 'אדרנלין וקורטיזול מגבירים שחרור וייצור של גלוקוז ומפחיתים רגישות. הלבלב הבריא מגיב ביותר אינסולין, ולכן העלייה מוגבלת.' },
];
const SL_VARS = { G: 'גלוקוז', I: 'אינסולין', gn: 'גלוקגון' };
function sugarPredict(root, spec) {
  const host = cardIn(root); let i = 0; const scores = [];
  function draw() {
    if (i >= SL_PRED.length) { spec.onDone(mean(scores)); return; }
    const P = SL_PRED[i], keys = Object.keys(P.ans), sel = {}; keys.forEach(k => sel[k] = IS_TEACHER ? P.ans[k] : null); let done = false;
    function render() {
      host.innerHTML = `${roundHead(i, SL_PRED.length)}<div class="q">🔮 ${P.q}</div><div class="pred">${keys.map(k => `<div class="pred-row"><b>${SL_VARS[k]}</b><div class="seg">${[[1, '↑ יותר גבוה'], [0, '↔ דומה'], [-1, '↓ יותר נמוך']].map(([v, n]) => `<button type="button" data-k="${k}" data-v="${v}" class="${sel[k] === v ? 'on' : ''} ${done && P.ans[k] === v ? 'okx' : ''} ${done && sel[k] === v && P.ans[k] !== v ? 'nox' : ''}" ${done ? 'disabled' : ''}>${n}</button>`).join('')}</div></div>`).join('')}</div><div class="fb"></div>${done ? '' : `<button class="btn primary block" data-chk ${keys.every(k => sel[k] != null) ? '' : 'disabled'}>▶ מריצים</button>`}`;
    }
    render();
    host.onclick = e => {
      const b = e.target.closest('[data-v]'); if (b && !done) { sel[b.dataset.k] = +b.dataset.v; render(); return; }
      if (e.target.closest('[data-chk]') && !done) {
        done = true; const right = keys.filter(k => sel[k] === P.ans[k]).length, pct = Math.round(100 * right / keys.length); scores.push(pct); if (pct < 100) Store.mistake('dm'); Snd.play(pct === 100 ? 'ok' : 'no'); render();
        const A = sugarRun(P.a), B = sugarRun(P.b), runs = [A, B];
        $('.fb', host).innerHTML = `${slGlu(runs, 72, [])}${slIns(runs, 72)}${keys.includes('gn') ? slGn(runs, 72) : ''}<div class="chleg"><span><i class="k1"></i>התרחיש</span><span><i class="k4"></i>להשוואה</span></div>${exBox(pct === 100, `${pct === 100 ? '✅ ' : `🤔 ${right} מתוך ${keys.length}. `}${P.why}`)}`;
        goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); host.scrollIntoView({ block: 'start' }); });
      }
    };
  }
  draw();
}
ACT_KEYS.sugarPredict = () => `<p class="small"><b>ניבוי:</b></p><ul class="small">${SL_PRED.map(P => `<li>${P.q} <b>${Object.keys(P.ans).map(k => SL_VARS[k] + ' ' + LVL_ICON[P.ans[k]]).join(' · ')}</b></li>`).join('')}</ul>`;

/* ---- 3. השוואה זה לצד זה ---- */
function sugarCompare(root, spec) {
  const host = cardIn(root); let a = 't1', b = 't2e';
  const sel = (cur, k) => `<select data-sel="${k}" aria-label="בחירת אדם">${SL_STATES.map(s => `<option value="${s}" ${s === cur ? 'selected' : ''}>${slName(s)}</option>`).join('')}</select>`;
  function draw() {
    const A = sugarRun({ state: a, meal: 3 }), B = sugarRun({ state: b, meal: 3 }), sa = sugarStats(A), sb = sugarStats(B);
    host.innerHTML = `<p class="instr">אותה ארוחה, שני אנשים. בחרו את מי להשוות.</p><div class="row" style="gap:8px"><div class="grow"><span class="small"><i class="dotk k1"></i> אדם א׳</span>${sel(a, 'a')}</div><div class="grow"><span class="small"><i class="dotk k4"></i> אדם ב׳</span>${sel(b, 'b')}</div></div>
      ${slGlu([A, B], 72, [{ at: 3, t: '🍽️' }])}${slIns([A, B], 72)}
      <table class="cmp small"><thead><tr><th></th><th>${slName(a)}</th><th>${slName(b)}</th></tr></thead><tbody>${[['סוכר בצום', 'start'], ['סוכר אחרי שעתיים', 'h2'], ['שיא אינסולין (יחסי)', 'insPeak']].map(([n, k]) => `<tr><th>${n}</th><td>${Math.round(sa[k])}</td><td>${Math.round(sb[k])}</td></tr>`).join('')}<tr><th>קטונים</th><td>${sa.ket > 1.5 ? 'הרבה' : 'אין'}</td><td>${sb.ket > 1.5 ? 'הרבה' : 'אין'}</td></tr></tbody></table>
      <div class="q2" style="margin-top:12px"></div>`;
    $$('[data-sel]', host).forEach(s => s.onchange = () => { if (s.dataset.sel === 'a') a = s.value; else b = s.value; draw(); });
    mcq($('.q2', host), { q: 'השוו בין סוכרת סוג 2 בתחילתה לסוג 2 מתקדמת. מה השתנה?', tag: 'dm', options: [opt('תאי בטא נשחקו: פחות אינסולין, ולכן סוכר גבוה עוד יותר. זה עדיין סוג 2', true, 'התנגודת נשארה, ונוסף לה חסר יחסי.'), opt('המחלה הפכה לסוכרת סוג 1', false, 'סוג 1 נגרם מהרס אוטואימוני. כאן זה תהליך אחר.'), opt('התנגודת נעלמה והאינסולין עלה', false, 'בגרף האינסולין דווקא נמוך יותר.')], onDone: ok => goBtn($('.q2', host), 'המשך ←', () => spec.onDone(ok ? 100 : 40)) });
  }
  draw();
}
ACT_KEYS.sugarCompare = () => '<p class="small"><b>השוואה:</b> בסוג 2 מתקדמת תאי בטא נשחקים, ועדיין זו סוכרת סוג 2.</p>';

/* ---- 4. מי המטופל? ---- */
const SL_WHO = {
  t1: { why: 'סוכר גבוה מאוד כבר בצום, אינסולין ו-C-peptide כמעט אפסיים, וקטונים.', cpep: 'C-peptide: <b>0.1 ng/mL</b> (נמוך מאוד)', ket: 'קטונים בשתן: <b>+++</b>', ins: 'אחרי מנת אינסולין הסוכר <b>יורד בבירור</b>: התאים מגיבים.' },
  t2e: { why: 'סוכר גבוה למרות אינסולין ו-C-peptide גבוהים, ותגובה חלשה לאינסולין: תנגודת.', cpep: 'C-peptide: <b>4.8 ng/mL</b> (גבוה)', ket: 'קטונים בשתן: <b>שלילי</b>', ins: 'אחרי מנת אינסולין הסוכר <b>יורד מעט בלבד</b>: תנגודת.' },
  pre: { why: 'ערכי צום ושעתיים בטווח הביניים, עם אינסולין גבוה.', cpep: 'C-peptide: <b>3.6 ng/mL</b> (מעט גבוה)', ket: 'קטונים בשתן: <b>שלילי</b>', ins: 'אחרי מנת אינסולין הסוכר יורד <b>פחות מהצפוי</b>.' },
  normal: { why: 'צום תקין וחזרה לטווח בתוך שעתיים.', cpep: 'C-peptide: <b>1.6 ng/mL</b> (תקין)', ket: 'קטונים בשתן: <b>שלילי</b>', ins: 'אחרי מנת אינסולין הסוכר <b>יורד מהר</b>, אפילו מתחת לטווח.' },
};
function sugarWho(root, spec) {
  const host = cardIn(root); const list = shuffle(['t1', 't2e', 'pre', 'normal']).slice(0, 3); let i = 0; const scores = [];
  function draw() {
    if (i >= list.length) { spec.onDone(mean(scores)); return; }
    const k = list[i]; let test = null, answered = false;
    const A = sugarRun({ state: k, meal: 3 });
    function render() {
      const tests = { cpep: '🧬 C-peptide', ket: '🧪 קטונים', ins: '💉 ניסוי: מנת אינסולין' };
      host.innerHTML = `${roundHead(i, list.length)}<div class="q">🕵️ מטופל ללא שם שתה תמיסת סוכר. זה הגרף שלו.</div>${slGlu([A], 72, [{ at: 3, t: '🥤' }])}
        <p class="small muted">מותר לבצע <b>בדיקה אחת</b> נוספת. בחרו בחוכמה.</p><div class="chip-pool">${Object.entries(tests).map(([t, n]) => `<button type="button" class="chipx ${test === t ? 'pick' : ''}" data-t="${t}" ${test ? 'disabled' : ''}>${n}</button>`).join('')}</div>
        ${test ? `<div class="slip">${SL_WHO[k][test]}</div>` : ''}<div class="col" style="margin-top:10px">${['normal', 'pre', 't1', 't2e'].map(s => `<button type="button" class="opt ${IS_TEACHER && s === k ? 't-ok' : ''}" data-a="${s}"><span>${slName(s)}</span></button>`).join('')}</div><div class="fb"></div>`;
    }
    render();
    host.onclick = e => {
      const t = e.target.closest('[data-t]'), a = e.target.closest('[data-a]');
      if (t && !test && !answered) { test = t.dataset.t; render(); return; }
      if (a && !answered) {
        answered = true; const ok = a.dataset.a === k; scores.push(ok ? 100 : 0); if (!ok) Store.mistake('dmdx'); Snd.play(ok ? 'ok' : 'no');
        $$('[data-a]', host).forEach(x => { x.disabled = true; if (x.dataset.a === k) x.classList.add('ok'); }); if (!ok) a.classList.add('no');
        const s = sugarStats(A);
        $('.fb', host).innerHTML = exBox(ok, `${ok ? '✅ ' : '🤔 '}<b>${slName(k)}.</b> צום ${Math.round(s.start)}, אחרי שעתיים ${Math.round(s.h2)}. ${SL_WHO[k].why}`);
        goBtn($('.fb', host), 'המשך ←', () => { i++; draw(); host.scrollIntoView({ block: 'start' }); });
      }
    };
  }
  draw();
}
ACT_KEYS.sugarWho = () => `<p class="small"><b>מי המטופל:</b> שלושה מקרים אקראיים מתוך בריא, טרום-סוכרת, סוג 1 וסוג 2.</p><ul class="small">${Object.entries(SL_WHO).map(([k, v]) => `<li><b>${slName(k)}:</b> ${v.why}</li>`).join('')}</ul>`;

function sugarStages() {
  return [stage('חוקרים', sugarExplore, {}), stage('מנבאים', sugarPredict, {}), stage('משווים', sugarCompare, {}), stage('מי המטופל?', sugarWho, {})];
}

/* ---- g1_basics.js ---- */
'use strict';
/* ===== חלק א׳, קטע 1: יסודות ===== */

/* ---- סימולציית תא: איפה הקולטן, ומה קורה אחרי הקשירה ---- */
const CELL_H = [
  { k: 'ins', n: 'אינסולין', type: 'חלבון', rec: 0, speed: 'דקות', steps: ['האינסולין, חלבון מסיס במים, מגיע בדם ולא יכול לחצות את קרום התא השומני.', 'הוא נקשר לקולטן שעל <b>קרום התא</b>.', 'הקולטן מפעיל <b>שליחים בתוך התא</b>.', 'בתאי שריר ושומן, המסלול גורם לשילוב <b>נשאי גלוקוז (GLUT4)</b> בקרום, והגלוקוז נכנס בדיפוזיה מזורזת. הפעולה מהירה, כי היא משתמשת בחלבונים שכבר קיימים.'] },
  { k: 'cor', n: 'קורטיזול', type: 'סטרואיד', rec: 1, speed: 'שעות', steps: ['הקורטיזול בנוי מכולסטרול. הוא מסיס בשומן, ובדם נישא על חלבון.', 'הוא <b>חוצה את קרום התא</b>.', 'בתוך התא הוא נקשר לקולטן, והקומפלקס <b>נכנס לגרעין</b>.', 'בגרעין הוא משנה אילו גנים פעילים, ונוצרים חלבונים חדשים. לכן ההשפעה מתחילה לאט ונמשכת זמן רב.'] },
  { k: 'adr', n: 'אדרנלין', type: 'אמיני', rec: 0, speed: 'שניות', steps: ['האדרנלין הוא הורמון אמיני (נוצר מחומצת אמינו) ומסיס במים.', 'הוא נקשר לקולטן שעל <b>קרום התא</b>.', 'בתוך התא נוצר <b>שליח משני</b> שמגביר את האות.', 'תוך שניות משתנה פעילות התא, למשל פירוק גליקוגן.'] },
  { k: 't3', n: 'T3 (הורמון התריס)', type: 'אמיני', rec: 1, speed: 'שעות עד ימים', steps: ['T3 נוצר מחומצת האמינו טירוזין, ולכן הוא הורמון אמיני.', 'למרות זאת הוא <b>נכנס לתא</b> (בעזרת נשאים).', 'הקולטן שלו נמצא <b>בגרעין</b>.', 'הוא משנה פעילות גנים, ומגביר את קצב חילוף החומרים לאורך ימים. זה היוצא מן הכלל בין ההורמונים האמיניים.'] },
];
function cellSVG(h, step) {
  const inside = h.rec === 1;
  const pos = inside ? [[34, 40], [96, 78], [168, 108], [214, 112]][step] : [[34, 40], [96, 52], [96, 52], [96, 52]][step];
  return `<svg viewBox="0 0 320 200" class="cellsvg" role="img" aria-label="מסלול ${h.n} בתא">
    <rect x="0" y="0" width="320" height="52" class="c-blood"/><text x="312" y="18" text-anchor="end" class="ch-t">דם</text>
    <rect x="16" y="56" width="288" height="134" rx="34" class="c-cell"/><text x="294" y="178" text-anchor="end" class="ch-t">תוך התא</text>
    <circle cx="222" cy="126" r="42" class="c-nuc"/><text x="222" y="162" text-anchor="middle" class="ch-t">גרעין</text><path d="M200 128 q8 -14 16 0 t16 0 t16 0" class="c-dna"/>
    ${inside ? `<path d="${h.k === 't3' ? 'M200 104 h26 v14 h-26z' : 'M150 96 h26 v14 h-26z'}" class="c-rec ${step >= 2 ? 'lit' : ''}"/>` : `<path d="M84 52 q12 20 24 0 v16 h-24z" class="c-rec ${step >= 1 ? 'lit' : ''}"/>`}
    ${!inside && step >= 2 ? '<g class="c-msg"><circle cx="110" cy="92" r="6"/><circle cx="132" cy="112" r="6"/><circle cx="92" cy="122" r="6"/></g>' : ''}
    ${!inside && step >= 3 ? '<path d="M100 130 L110 168" class="c-arrow"/><text x="80" y="184" class="ch-t">שינוי מהיר בתא</text>' : ''}
    ${inside && step >= 3 ? '<path d="M180 128 L120 160" class="c-arrow"/><text x="66" y="176" class="ch-t">חלבונים חדשים</text>' : ''}
    <g transform="translate(${pos[0]},${pos[1]})" class="c-horm"><circle r="11"/><text y="4" text-anchor="middle">${h.n[0]}</text></g></svg>`;
}
function cellSim(root, spec) {
  const host = cardIn(root); let i = 0; const scores = [];
  const list = CELL_H;
  function draw() {
    if (i >= list.length) { spec.onDone(mean(scores)); return; }
    const h = list[i]; let step = 0, guess = IS_TEACHER ? h.rec : null;
    function render() {
      host.innerHTML = `${roundHead(i, list.length)}<div class="q">🔬 ${h.n}: הורמון מסוג <b>${h.type}</b>. ${guess == null ? 'איפה לדעתכם נמצא הקולטן שלו?' : ''}</div>
        ${guess == null ? `<div class="row"><button class="btn grow" data-guess="0">על קרום התא</button><button class="btn grow" data-guess="1">בתוך התא (ציטופלזמה או גרעין)</button></div>` : `${cellSVG(h, step)}<div class="explain ${guess === h.rec ? 'good' : 'bad'}">${step === 0 ? (guess === h.rec ? '✅ ניחוש נכון. ' : '🤔 התשובה אינה נכונה. עקבו אחר ההסבר. ') : ''}${h.steps[step]}</div><div class="row" style="margin-top:10px"><button class="btn grow" data-prev ${step === 0 ? 'disabled' : ''}>→ שלב קודם</button><button class="btn primary grow" data-next>${step < h.steps.length - 1 ? 'שלב הבא ←' : (i < list.length - 1 ? 'להורמון הבא ←' : 'המשך ←')}</button></div><p class="small muted center">זמן עד להשפעה: ${step === h.steps.length - 1 ? h.speed : '?'}</p>`}`;
    }
    render();
    host.onclick = e => {
      const g = e.target.closest('[data-guess]');
      if (g) { guess = +g.dataset.guess; scores.push(guess === h.rec ? 100 : 0); if (guess !== h.rec) Store.mistake('htype'); Snd.play(guess === h.rec ? 'ok' : 'no'); render(); return; }
      if (e.target.closest('[data-prev]')) { step--; render(); }
      else if (e.target.closest('[data-next]')) { if (step < h.steps.length - 1) { step++; render(); } else { if (IS_TEACHER) scores.push(100); i++; draw(); } }
    };
  }
  draw();
}
ACT_KEYS.cellSim = () => `<p class="small"><b>סימולציית תא:</b></p><ul class="small">${CELL_H.map(h => `<li><b>${h.n}</b> (${h.type}): קולטן ${h.rec ? 'בתוך התא' : 'על הקרום'}, השפעה תוך ${h.speed}.</li>`).join('')}</ul>`;

/* ---- אתם יותרת המוח: מווסתים את T4 במו ידיכם ---- */
function regulatorGame(root, spec) {
  const host = cardIn(root);
  const EV = { 3: ['🧊 גל קור: הגוף צורך יותר הורמון תריס.', -2.2], 6: ['💊 מישהו בלע בטעות כדור תירוקסין.', 3], 9: ['🥗 תקופה ארוכה עם מעט יוד: הבלוטה מייצרת פחות מכל גירוי.', -2.4] };
  const N = 12; let t = 0, t4 = 8, tsh = 2, hist = [8], inRange = 0, msg = 'T4 בטווח. מה תפרישו?';
  function chart() {
    const W = 320, H = 130, X = k => 28 + (W - 40) * k / N, Y = v => H - 18 - (H - 30) * clamp(v, 0, 18) / 18;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="רמת T4 לאורך הזמן"><rect x="28" y="${Y(12)}" width="${W - 40}" height="${Y(4.5) - Y(12)}" class="ch-band"/><polyline class="ch-line" points="${hist.map((v, k) => X(k) + ',' + Y(v)).join(' ')}"/>${hist.map((v, k) => `<circle cx="${X(k)}" cy="${Y(v)}" r="3.5" class="ch-dot"/>`).join('')}<text x="${W - 4}" y="11" text-anchor="end" class="ch-t">T4 בדם (הפס: טווח תקין 4.5–12)</text></svg>`;
  }
  function draw() {
    const over = t >= N;
    host.innerHTML = `<p class="instr">אתם ממלאים את תפקיד <b>יותרת המוח</b>. בכל תור בוחרים כמה TSH יופרש, כדי להשאיר את T4 בטווח. המטרה: לגלות את כלל ההפעלה שלכם.</p>${chart()}
      <div class="kpi"><div><b>${t4.toFixed(1)}</b><span>T4 עכשיו</span></div><div><b>${['נמוך מאוד', 'נמוך', 'בינוני', 'גבוה', 'גבוה מאוד'][tsh]}</b><span>TSH שלכם</span></div><div><b>${t}/${N}</b><span>תור</span></div></div>
      <div class="explain ${t4 > 12 || t4 < 4.5 ? 'bad' : ''}">${msg}</div>
      ${over ? `<div class="q" style="margin-top:12px">סיימתם. ${inRange} מתוך ${N} תורות בטווח. מה היה הכלל שעבד?</div><div class="q2"></div>` : `<div class="row" style="margin-top:10px"><button class="btn grow" data-d="1">⬆ יותר TSH</button><button class="btn grow" data-d="0">⏸ כמו עכשיו</button><button class="btn grow" data-d="-1">⬇ פחות TSH</button></div>`}`;
    if (over) mcq($('.q2', host), { q: 'על פי מה גדלה או קטנה הפרשת TSH מיותרת מוח בריאה?', tag: 'feedback', options: [opt('לפי רמת T4: כש-T4 גבוה הפרשת TSH קטנה, וכש-T4 נמוך היא גדלה', true, 'זה משוב שלילי: התוצאה פועלת נגד הכיוון שיצר אותה, ולכן הרמה נשארת יציבה.'), opt('לפי רמת T4: כש-T4 גבוה הפרשת TSH גדלה ומחזקת את המגמה', false, 'זה משוב חיובי: הרמה הייתה עולה עוד ועוד.'), opt('ההפרשה לא משתנה: כמות TSH קבועה, בלי קשר לרמת T4', false, 'כמות קבועה לא מתקנת שום הפרעה, כמו קור או כדור שנבלע.')], onDone: ok => { const pct = Math.round(60 * inRange / N + (ok ? 40 : 0)); goBtn($('.q2', host), 'המשך ←', () => spec.onDone(pct)); } });
  }
  draw();
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-d]'); if (!b || t >= N) return;
    tsh = clamp(tsh + +b.dataset.d, 0, 4); t++;
    t4 = t4 + ([-2.2, -1.1, 0, 1.1, 2.2][tsh]); const ev = EV[t]; if (ev) t4 += ev[1];
    t4 = clamp(t4, 1, 17); hist.push(t4); if (t4 >= 4.5 && t4 <= 12) inRange++;
    msg = ev ? ev[0] : t4 > 12 ? 'T4 גבוה מדי!' : t4 < 4.5 ? 'T4 נמוך מדי!' : 'T4 בטווח.';
    Snd.play(t4 >= 4.5 && t4 <= 12 ? 'ok' : 'no'); draw();
  });
}
ACT_KEYS.regulatorGame = () => '<p class="small"><b>משחק הוויסות:</b> התלמיד מווסת TSH. הכלל: T4 גבוה ← פחות TSH, T4 נמוך ← יותר TSH (משוב שלילי). בתורות 3, 6 ו-9 יש הפרעות.</p>';

/* ================= משחקים ================= */
registerGame({
  id: 'a_mystery', part: 'A', sec: 'basics', icon: '🕵️', title: 'ההורמון המסתורי', desc: 'חוקרים בלוטה לא מוכרת בעזרת ניסויים, ומגלים איך שולחים מסר בדם.',
  learned: ['בלוטה אנדוקרינית מפרישה אל הסביבה הפנימית של הגוף (הנוזל שבין התאים, ומשם לדם).', 'הורמון מגיע לכל הגוף, אבל פועל רק על תאי מטרה שיש להם קולטן מתאים.', 'בלוטה אקסוקרינית מפרישה אל פני הגוף, או אל חלל שמחובר לסביבה החיצונית (כמו חלל מערכת העיכול), ולא אל הסביבה הפנימית. ברוב הבלוטות האלה ההפרשה עוברת בצינור.', 'אם השתלה במקום אחר או הזרקת תמצית מחזירות את הפעולה, המסר הוא כימי ועובר בדם.'],
  teacherNote: 'חקירה בסגנון ההיסטוריה של גילוי ההורמונים. "בלוטת X" היא בלוטה בדיונית, כדי שהתלמידים יסיקו מהראיות ולא מזיכרון.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('חקירה', mysteryLab, { tag: 'glands', min: 4, intro: '🧬 אתם חוקרים בעכברי מעבדה איבר קטן ולא מוכר: <b>"בלוטת X"</b> (בלוטה בדיונית).<br><br><b>📌 נתון פתיחה: בעכברים בריאים הפרווה צומחת כרגיל.</b><br><br>ערכו ניסויים וגלו איך הבלוטה משפיעה על זקיקי השיער.', experiments: [
        { t: '✂️ מסירים את הבלוטה', r: 'אחרי שבועיים הפרווה מפסיקה לצמוח.' },
        { t: '🔀 משתילים את הבלוטה בגב, בלי לחבר שום צינור או עצב (רק כלי דם צומחים אליה)', r: 'בעכבר שהבלוטה הוסרה ממנו והושתלה בגבו, הפרווה חוזרת לצמוח.' },
        { t: '💉 מזריקים לעכבר בלי בלוטה תמצית מהבלוטה', r: 'הצמיחה חוזרת לכמה ימים, ואחר כך נעצרת עד להזרקה הבאה.' },
        { t: '🩸 לוקחים דם מעכבר בריא ומעבירים לעכבר בלי בלוטה', r: 'מופיעה צמיחה חלקית.' },
        { t: '🔬 מסמנים את החומר מהתמצית ובודקים לאן הוא מגיע', r: 'הוא מגיע בדם לכל האיברים, אבל נקשר רק לתאים בזקיקי השיער ובעוד רקמה אחת.' },
        { t: '🧩 בודקים עכבר עם בלוטה תקינה שבתאי הזקיק שלו חסר חלבון קולט לחומר', r: 'רמת החומר בדם תקינה ואף גבוהה, אבל הפרווה לא צומחת.' },
      ], questions: [
        Q('מה מוכיח שהבלוטה לא צריכה צינור כדי להשפיע?', 'ההשתלה בגב: בלי צינור ובלי עצבים, והפעולה חזרה', 'רק הדם מחבר את הבלוטה המושתלת לגוף, ולכן המסר עובר בדם.', [['ההסרה: בלי בלוטה הפרווה לא צומחת', 'ההסרה מראה שהבלוטה חשובה, אבל לא איך המסר עובר.'], ['העובדה שהבלוטה קטנה מאוד', 'גודל לא מלמד איך מסר עובר.']], 'glands'),
        Q('החומר מגיע לכל הגוף. למה הוא משפיע רק על חלק מהתאים?', 'רק לתאי המטרה יש קולטן מתאים', 'קולטן הוא חלבון שהחומר מתאים לו. בלעדיו התא לא מקבל את המסר.', [['הדם מזרים אותו רק לזקיקים', 'בניסוי הסימון הוא הגיע לכל האיברים.'], ['תאים אחרים מפרקים אותו לפני שהוא מגיע אליהם', 'הוא הגיע אליהם, אבל לא נקשר.']], 'glands'),
        Q('בעכבר מהניסוי האחרון רמת החומר גבוהה והפרווה לא צומחת. איפה התקלה?', 'בתאי המטרה: אין להם קולטן תקין', 'ההורמון קיים אבל אין מי שיקבל את המסר. את הרעיון הזה תפגשו שוב במחלות.', [['בבלוטה: היא לא מייצרת את החומר', 'הרמה בדם גבוהה, ולכן הבלוטה מייצרת.'], ['בדם: הוא לא מוביל את החומר', 'החומר נמצא בדם.']], 'glands'),
      ] }),
      stage('פנימית או חיצונית?', binGame, { tag: 'glands', title: 'מיינו כל הפרשה: אל הסביבה הפנימית של הגוף (אנדוקרינית), או אל מחוץ לה: אל פני הגוף או אל חלל שמחובר לסביבה החיצונית (אקסוקרינית).', buckets: ['אנדוקרינית (אל הסביבה הפנימית)', 'אקסוקרינית (אל מחוץ לסביבה הפנימית)'], items: [
        { t: 'זיעה', e: '💧', b: 1, why: 'מופרשת אל פני העור, כלומר אל מחוץ לגוף.' }, { t: 'אינסולין', e: '🍬', b: 0, why: 'מופרש מאיי לנגרהנס ישירות לדם.' }, { t: 'אנזימי עיכול של הלבלב', e: '🍽️', b: 1, why: 'מופרשים אל חלל התריסריון. חלל מערכת העיכול מחובר לסביבה החיצונית. הלבלב הוא גם אנדוקריני וגם אקסוקריני.' },
        { t: 'תירוקסין', e: '🦋', b: 0, why: 'מופרש מבלוטת התריס לדם.' }, { t: 'רוק', e: '👄', b: 1, why: 'מופרש אל חלל הפה, שמחובר לסביבה החיצונית.' }, { t: 'קורטיזול', e: '⛰️', b: 0, why: 'מופרש מקליפת יותרת הכליה לדם.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_glands', part: 'A', sec: 'basics', icon: '🗺️', title: 'מפת הבלוטות', desc: 'איפה כל בלוטה, מה היא מפרישה, ומה קורה כשמשהו משתבש.',
  learned: ['ההיפותלמוס ויותרת המוח מפקדים על בלוטות רבות.', 'בלוטת התריס בצוואר, ויותרות התריס מאחוריה.', 'יותרות הכליה מעל הכליות, והלבלב בבטן העליונה, מאחורי הקיבה.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('חוקרים את המפה', bodyMap, { title: 'לחצו על כל בלוטה כדי להכיר אותה.', spots: [
        { n: 'היפותלמוס (Hypothalamus)', ic: '🧠', x: 50, y: 6, html: '<p>חלק במוח. מקשר בין מערכת העצבים למערכת ההורמונלית.</p><p><b>מפריש:</b> הורמונים משחררים ומעכבים (TRH, CRH, GHRH, GnRH, סומטוסטטין, דופמין), ומייצר גם ADH ואוקסיטוצין.</p>' },
        { n: 'יותרת המוח, היפופיזה (Pituitary)', ic: '🎯', x: 50, y: 11.5, html: '<p>בגודל אפון, בשקע בעצם בסיס הגולגולת ("האוכף הטורקי").</p><p><b>קדמית:</b> GH, פרולקטין, TSH, ACTH, FSH, LH. <b>אחורית:</b> משחררת ADH ואוקסיטוצין.</p>' },
        { n: 'בלוטת התריס (Thyroid)', ic: '🦋', x: 47, y: 19.5, html: '<p>בצורת פרפר, בקדמת הצוואר, לפני קנה הנשימה.</p><p><b>מפרישה:</b> T4, T3 וקלציטונין.</p>' },
        { n: 'יותרות התריס (Parathyroid)', ic: '🔸', x: 59, y: 19.5, html: '<p>בדרך כלל ארבע בלוטות זעירות, מאחורי בלוטת התריס.</p><p><b>מפרישות:</b> PTH, שמעלה את הסידן בדם.</p>' },
        { n: 'לבלב (Pancreas)', ic: '🍬', x: 50, y: 46, html: '<p>בבטן העליונה, מאחורי הקיבה.</p><p><b>איי לנגרהנס מפרישים:</b> אינסולין, גלוקגון וסומטוסטטין. רוב הלבלב אקסוקריני: הוא מפריש אנזימי עיכול אל חלל התריסריון.</p>' },
        { n: 'יותרות הכליה (Adrenal)', ic: '⛰️', x: 62, y: 42, html: '<p>מעל כל כליה.</p><p><b>קליפה:</b> אלדוסטרון, קורטיזול, אנדרוגנים. <b>ליבה:</b> אדרנלין ונוראדרנלין.</p>' },
        { n: 'שחלות ואשכים', ic: '⚪', x: 40, y: 62, html: '<p>בלוטות המין. מפרישות אסטרוגן, פרוגסטרון וטסטוסטרון, בפיקוד LH ו-FSH. הנושא נלמד בהרחבה בגינקולוגיה.</p>' },
      ] }),
      stage('מי מפריש מה?', binGame, { tag: 'glands', title: 'לאיזו בלוטה שייך כל הורמון?', buckets: ['יותרת המוח הקדמית', 'בלוטת התריס', 'יותרת הכליה', 'לבלב'], items: [
        { t: 'TSH', b: 0, why: 'מגרה את בלוטת התריס, אבל מופרש מיותרת המוח.' }, { t: 'T4', b: 1, why: 'ההורמון העיקרי של בלוטת התריס.' }, { t: 'ACTH', b: 0, why: 'מגרה את קליפת יותרת הכליה, ומופרש מיותרת המוח.' }, { t: 'קורטיזול', b: 2, why: 'מקליפת יותרת הכליה.' },
        { t: 'גלוקגון', b: 3, why: 'מתאי אלפא באיי לנגרהנס.' }, { t: 'קלציטונין', b: 1, why: 'מתאי C בבלוטת התריס.' }, { t: 'אדרנלין', b: 2, why: 'מליבת יותרת הכליה.' }, { t: 'פרולקטין', b: 0, why: 'מהאונה הקדמית.' }, { t: 'אינסולין', b: 3, why: 'מתאי בטא באיי לנגרהנס.' },
      ] }),
      stage('השם הלועזי', matchGame, { tag: 'glands', leftTitle: 'בלוטה', rightTitle: 'שם לועזי', pairs: [
        ['יותרת המוח', 'Pituitary'], ['בלוטת התריס', 'Thyroid'], ['יותרת התריס', 'Parathyroid'], ['יותרת הכליה', 'Adrenal'], ['לבלב', 'Pancreas'], ['היפותלמוס', 'Hypothalamus'],
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_hormones', part: 'A', sec: 'basics', icon: '🔐', title: 'מפתח ומנעול: איך הורמון פועל', desc: 'סוגי הורמונים, קולטנים, ומה קורה בתוך התא.',
  learned: ['סטרואידים (מכולסטרול) חוצים את הקרום, פועלים על הגרעין, ומשפיעים לאט ולזמן ארוך.', 'הורמונים חלבוניים נקשרים לקולטנים בקרום ומפעילים מסלולי העברת אותות בתוך התא (בחלקם עם שליח משני). במקרים רבים התגובה מהירה.', 'אמיניים נוצרים מחומצת אמינו: אדרנלין פועל על קולטן בקרום, והורמוני התריס פועלים בגרעין.', 'בלי קולטן תקין אין תגובה, גם כשרמת ההורמון גבוהה.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('בתוך התא', cellSim, {}),
      stage('מיון לפי סוג', binGame, { tag: 'htype', title: 'לאיזו משפחה כימית שייך כל הורמון?', buckets: ['סטרואיד', 'חלבוני (פפטיד)', 'אמיני'], items: [
        { t: 'קורטיזול', b: 0, why: 'נבנה מכולסטרול.' }, { t: 'אלדוסטרון', b: 0, why: 'נבנה מכולסטרול, בקליפת יותרת הכליה.' }, { t: 'אסטרוגן', b: 0, why: 'הורמון מין סטרואידי.' },
        { t: 'אינסולין', b: 1, why: 'שרשרת של 51 חומצות אמינו.' }, { t: 'PTH', b: 1, why: 'שרשרת של 84 חומצות אמינו.' }, { t: 'הורמון הגדילה', b: 1, why: 'חלבון.' },
        { t: 'אדרנלין', b: 2, why: 'נוצר מחומצת האמינו טירוזין.' }, { t: 'תירוקסין', b: 2, why: 'נוצר מטירוזין ומיוד.' }, { t: 'דופמין', b: 2, why: 'נוצר מטירוזין.' },
      ] }),
      stage('מה לא ישתנה?', unchangedGame, { tag: 'htype', rounds: [
        { change: 'אדם נולד עם מוטציה ש<b>מבטלת את הקולטן לאינסולין</b> בתאי השריר.', items: [
          { t: 'היכולת של הלבלב לייצר אינסולין', same: true, why: 'התקלה בתא המטרה, לא בלבלב.' }, { t: 'המבנה של מולקולת האינסולין', same: true, why: 'המוטציה היא בקולטן.' }, { t: 'כניסת הגלוקוז לשריר בתגובה לאינסולין', same: false, why: 'בלי קולטן אין אות.' }, { t: 'רמת הגלוקוז בדם', same: false, why: 'הגלוקוז נשאר בדם ורמתו עולה.' }, { t: 'כמות האינסולין שהלבלב מפריש', same: false, why: 'סוכר גבוה מגרה את תאי בטא להפריש יותר.' },
        ], why: 'כשהתקלה בקולטן, ההורמון עצמו תקין ואף עולה.' },
        { change: 'נותנים לאדם תרופה ש<b>חוסמת יצירת חלבונים חדשים</b> בתאים.', items: [
          { t: 'קשירת הקורטיזול לקולטן שלו', same: true, why: 'הקולטן כבר קיים, והקשירה לא דורשת ייצור חדש.' }, { t: 'ההשפעה של קורטיזול שדורשת הפעלת גנים', same: false, why: 'בלי ייצור חלבונים אין תוצאה להפעלת הגנים.' }, { t: 'קשירת אדרנלין לקולטן בקרום', same: true, why: 'קולטן קיים ופעולה מהירה על חלבונים קיימים.' },
        ], why: 'סטרואיד פועל בעיקר דרך חלבונים חדשים, והמסר המהיר משתמש בחלבונים קיימים.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_feedback', part: 'A', sec: 'basics', icon: '♻️', title: 'משוב: הגוף מווסת את עצמו', desc: 'משחקים את תפקיד יותרת המוח, ומבדילים בין משוב שלילי לחיובי.',
  learned: ['משוב שלילי מחזיר את הרמה לטווח: תוצאה גבוהה מעכבת, ותוצאה נמוכה מסירה את העיכוב.', 'כמעט כל הצירים ההורמונליים פועלים במשוב שלילי.', 'משוב חיובי מגביר את עצמו עד לאירוע מסיים, כמו אוקסיטוצין בלידה.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('אתם יותרת המוח', regulatorGame, {}),
      stage('שלילי או חיובי?', sortGame, { tag: 'feedback', buckets: ['משוב שלילי', 'משוב חיובי'], items: [
        { t: 'בלידה, ראש העובר לוחץ על צוואר הרחם, אוקסיטוצין מופרש, הצירים מתחזקים, והלחץ גדל עוד', b: 1, why: 'התוצאה מגבירה את מה שגרם לה, עד הלידה.' },
        { t: 'אחרי ארוחה הסוכר עולה, אינסולין מופרש, והסוכר יורד', b: 0, why: 'הפעולה מורידה את הגורם שעורר אותה.' },
        { t: 'תינוק יונק, אוקסיטוצין ופרולקטין מופרשים, והתינוק ממשיך לינוק ומגביר עוד', b: 1, why: 'היניקה מגבירה את ההפרשה, שמאפשרת עוד יניקה.' },
        { t: 'קורטיזול גבוה מפחית את הפרשת CRH ו-ACTH', b: 0, why: 'התוצר מעכב את השלבים שמעליו.' },
        { t: 'הסידן בדם עולה, והפרשת PTH יורדת', b: 0, why: 'ההורמון שמעלה סידן יורד כשהסידן גבוה.' },
      ] }),
      stage('סוגרים את הלולאה', chainGame, { tag: 'feedback', rounds: [
        { title: 'מה קורה כשרמת הורמוני התריס יורדת?', chain: ['T4 ו-T3 בדם יורדים', 'העיכוב על ההיפותלמוס ויותרת המוח נחלש', 'עולה הפרשת TRH ו-TSH', 'TSH מגרה את בלוטת התריס', 'T4 ו-T3 עולים חזרה', 'העיכוב מתחזק, ו-TSH חוזר לרמתו'], blanks: [1, 2, 4], extra: ['העיכוב על יותרת המוח מתחזק', 'TSH יורד', 'T4 ו-T3 יורדים עוד'], why: 'במשוב שלילי, ירידה בתוצר מסירה את הבלם, והציר מגביר את עצמו עד שהתוצר חוזר.' },
      ] }),
    ]);
  },
});

/* ---- g2_pituitary.js ---- */
'use strict';
/* ===== חלק א׳, קטע 2: היפותלמוס ויותרת המוח ===== */
const GH_AXIS = [
  { id: 'hyp', n: 'היפותלמוס', ic: '🧠', h: 'GHRH', key: 'ghrh' },
  { id: 'pit', n: 'יותרת המוח הקדמית', ic: '🎯', h: 'GH', key: 'gh' },
  { id: 'liv', n: 'כבד', ic: '🟤', h: 'IGF-1', key: 'igf' },
];

registerGame({
  id: 'a_pitmap', part: 'A', sec: 'pit', icon: '🧠', title: 'המפקדה: היפותלמוס ויותרת המוח', desc: 'מזהים מבנים בתרשים, ומגלים שתי דרכים שונות לשלוח פקודה.',
  learned: ['לאונה הקדמית ההיפותלמוס שולח הורמונים דרך מערכת כלי השער.', 'ADH ואוקסיטוצין נוצרים בהיפותלמוס, נעים באקסונים ומשתחררים מהאונה האחורית.', 'הורמונים טרופיים (TSH, ACTH, FSH, LH) מפעילים בלוטה אחרת. GH ופרולקטין פועלים ישירות על רקמות.', 'דופמין מעכב פרולקטין, וסומטוסטטין מעכב GH.'],
  teacherNote: 'GnRH הוא הורמון של ההיפותלמוס (בספר הרשמי הוא מופיע בטעות גם ברשימת הורמוני יותרת המוח).',
  mount(root, ctx) {
    runStages(root, ctx, [
      { title: 'תיוג המבנים', run: (box, done) => labelStage(box, 'pit', done) },
      stage('שתי דרכי שליחה', binGame, { tag: 'pituitary', title: 'איך מגיעה ההוראה? מיינו לפי הדרך.', buckets: ['דרך כלי הדם של מערכת השער, אל האונה הקדמית', 'לאורך אקסונים, ושחרור מהאונה האחורית'], items: [
        { t: 'TRH', b: 0, why: 'הורמון משחרר שמגיע לתאי האונה הקדמית בדם.' }, { t: 'ADH', b: 1, why: 'נוצר בגוף תא עצב בהיפותלמוס ונע באקסון.' }, { t: 'CRH', b: 0, why: 'מפעיל את תאי ה-ACTH דרך כלי השער.' },
        { t: 'אוקסיטוצין', b: 1, why: 'כמו ADH, נשמר בקצות האקסונים באונה האחורית.' }, { t: 'דופמין (כמעכב פרולקטין)', b: 0, why: 'יורד בכלי השער ומעכב את תאי הפרולקטין.' }, { t: 'GnRH', b: 0, why: 'מההיפותלמוס, ומפעיל את הפרשת LH ו-FSH.' },
      ] }),
      stage('מי פוקד על מי', predictTable, { tag: 'pituitary', title: 'לכל הורמון של ההיפותלמוס: על איזה הורמון באונה הקדמית הוא משפיע, ולאיזה כיוון?', cols: ['משפיע על', 'השפעה'], rows: [
        { label: 'CRH', cells: [{ opts: ['ACTH', 'TSH', 'GH', 'פרולקטין'], ok: 0 }, { opts: ['מגביר', 'מעכב'], ok: 0 }] },
        { label: 'TRH', cells: [{ opts: ['TSH', 'ACTH', 'GH', 'LH ו-FSH'], ok: 0 }, { opts: ['מגביר', 'מעכב'], ok: 0 }] },
        { label: 'GHRH', cells: [{ opts: ['GH', 'TSH', 'ACTH', 'פרולקטין'], ok: 0 }, { opts: ['מגביר', 'מעכב'], ok: 0 }] },
        { label: 'סומטוסטטין', cells: [{ opts: ['GH', 'פרולקטין', 'ACTH', 'LH ו-FSH'], ok: 0 }, { opts: ['מגביר', 'מעכב'], ok: 1 }] },
        { label: 'דופמין', cells: [{ opts: ['פרולקטין', 'ACTH', 'TSH', 'LH ו-FSH'], ok: 0 }, { opts: ['מגביר', 'מעכב'], ok: 1 }] },
        { label: 'GnRH', cells: [{ opts: ['LH ו-FSH', 'GH', 'TSH', 'ACTH'], ok: 0 }, { opts: ['מגביר', 'מעכב'], ok: 0 }] },
      ] }),
      quizStage('בדיקת הבנה', [
        Q('גידול חתך את גבעול יותרת המוח, וניתק את הקשר עם ההיפותלמוס. הורמון אחד של האונה הקדמית <b>יעלה</b>. איזה, ולמה?', 'פרולקטין, כי הוא בדרך כלל נמצא תחת עיכוב של דופמין מההיפותלמוס', 'בלי דופמין אין בלם. שאר ההורמונים תלויים בגירוי מההיפותלמוס, ולכן יורדים.', [['TSH, כי נעלם המשוב השלילי של T4', 'בלי TRH, ‏TSH יורד.'], ['ACTH, כי CRH מצטבר ביותרת המוח', 'CRH לא מגיע, ולכן ACTH יורד.'], ['GH, כי נעלם הסומטוסטטין ורק הוא מווסת אותו', 'GH תלוי בגירוי של GHRH, ולכן בסך הכול יורד.']], 'pituitary'),
        Q('מהו הורמון טרופי?', 'הורמון שהמטרה שלו היא בלוטה אנדוקרינית אחרת', 'למשל TSH מפעיל את בלוטת התריס.', [['הורמון שפועל ישירות על כל תאי הגוף', 'זה תיאור של הורמון סומטי כמו GH.'], ['הורמון שנוצר רק בהיפותלמוס', 'הטרופיים של יותרת המוח נוצרים באונה הקדמית.']], 'pituitary'),
      ]),
    ]);
  },
});

registerGame({
  id: 'a_gh', part: 'A', sec: 'pit', icon: '📏', title: 'אותו עודף, גיל אחר: הורמון הגדילה', desc: 'ענקות מול אקרומגליה, ולמה בדיקה אחת לא מספיקה.',
  learned: ['לפני סגירת לוחיות הגדילה עודף GH גורם לענקות, ואחריה לאקרומגליה.', 'GH פועל במידה רבה דרך IGF-1 מהכבד.', 'GH נוגד אינסולין, ולכן עודף שלו מעלה סוכר.', 'GH מופרש בגלים: מאבחנים בעזרת IGF-1 ותגובה להעמסת סוכר.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('ילד מול מבוגר', predictTable, { tag: 'gh', title: 'שני אנשים עם אדנומה שמפרישה GH: ילד בן 9 ומבוגר בן 45. מלאו מה צפוי אצל כל אחד.', cols: ['ילד בן 9', 'מבוגר בן 45'], rows: [
        { label: 'לוחיות הגדילה', cells: [{ opts: ['פתוחות', 'סגורות'], ok: 0 }, { opts: ['פתוחות', 'סגורות'], ok: 1 }], why: 'אצל ילד העצמות הארוכות עדיין יכולות להתארך.' },
        { label: 'גובה', cells: [{ opts: ['צמיחה חריגה', 'לא משתנה'], ok: 0 }, { opts: ['צמיחה חריגה', 'לא משתנה'], ok: 1 }], why: 'אחרי סגירת הלוחיות אי אפשר להתארך.' },
        { label: 'לסת, כפות ידיים ורגליים', cells: [{ opts: ['חלק מצמיחה כללית של כל הגוף', 'ללא שינוי'], ok: 0 }, { opts: ['גדלות ומתעבות באופן בולט', 'ללא שינוי'], ok: 0 }], why: 'אצל המבוגר רק קצות הגוף והרקמות הרכות יכולים לגדול.' },
        { label: 'רמת IGF-1', cells: [{ opts: ['גבוהה', 'נמוכה', 'תקינה'], ok: 0 }, { opts: ['גבוהה', 'נמוכה', 'תקינה'], ok: 0 }], why: 'בשני הגילים GH מגרה את הכבד.' },
        { label: 'סוכר בדם', cells: [{ opts: ['נוטה לעלות', 'נוטה לרדת'], ok: 0 }, { opts: ['נוטה לעלות', 'נוטה לרדת'], ok: 0 }], why: 'GH נוגד אינסולין.' },
      ] }),
      stage('למה? שרשרת', chainGame, { tag: 'gh', rounds: [
        { title: 'איך אדנומה שמפרישה GH גורמת לסוכרת?', chain: ['אדנומה מפרישה GH בעודף', 'GH מגביר בכבד יצירת גלוקוז ומקשה על הרקמות לקלוט אותו', 'הגלוקוז בדם נוטה לעלות', 'תאי בטא מפרישים יותר אינסולין כדי לפצות', 'לאורך זמן הפיצוי לא מספיק', 'מתפתחת סוכרת'], blanks: [1, 3, 4], extra: ['GH מגביר את כניסת הגלוקוז לשרירים', 'תאי בטא מפסיקים מיד לייצר אינסולין', 'GH הורס את הקולטנים לגלוקגון'], why: 'GH הוא הורמון נוגד-אינסולין. בתחילה הלבלב מפצה, ורק כשהפיצוי נכשל הסוכר עולה בקביעות.' },
        { title: 'למה אדנומה גדולה עלולה לפגוע בראייה?', chain: ['האדנומה גדלה', 'היא יוצאת כלפי מעלה מהאוכף הטורקי', 'היא לוחצת על תצלובת הראייה', 'נפגעים הסיבים שמעבירים את שדה הראייה ההיקפי'], blanks: [2, 3], extra: ['היא לוחצת על עצב השמיעה', 'נפגעת עדשת העין', 'GH פוגע ישירות ברשתית'], why: 'תצלובת הראייה נמצאת ממש מעל יותרת המוח.' },
      ] }),
      stage('האם זה מספיק?', enoughGame, { tag: 'next_test', rounds: [
        { story: 'גבר בן 47 מתלונן שהנעליים והטבעת כבר לא מתאימות. נבדקה דגימת דם אחת בצהריים.', vals: { GH: 3.2 }, claim: 'ה-GH בטווח, ולכן אין לו עודף GH', enough: false, why: 'GH מופרש בגלים. דגימה אחת יכולה ליפול בין גלים, גם אצל חולה.', follow: { q: 'איזו בדיקה תתאים עכשיו?', options: [opt('IGF-1, שרמתו יציבה לאורך היום', true, 'הוא משקף את החשיפה ל-GH לאורך זמן.'), opt('עוד דגימת GH אחת באותה שעה למחרת', false, 'אותה בעיה.'), opt('TSH', false, 'לא קשור לשאלה.')] } },
        { story: 'אצל אותו גבר נמצא IGF-1 גבוה. עשו לו העמסת סוכר ומדדו GH.', vals: { IGF1: 640, GHOGTT: 4.8 }, claim: 'יש הפרשת GH שלא מדוכאת, והממצאים מתאימים לאקרומגליה', enough: true, why: 'אצל בריא הסוכר מדכא את GH לערך נמוך מאוד. כאן אין דיכוי, וגם IGF-1 גבוה. עכשיו שלב ההדמיה (MRI) למציאת המקור.' },
      ] }),
      stage('ניבוי על גרף', curveGame, { tag: 'gh', rounds: [
        { q: 'איזה גרף מתאר את רמת GH אצל <b>אדם עם אקרומגליה</b> אחרי שתיית גלוקוז? (הקו האפור: אדם בריא)', yMin: 0, yMax: 10, yLabel: 'GH', marks: [{ at: 1, t: 'גלוקוז' }], ok: 1, curves: [
          { pts: [3, 3, 1, .4, .4, .6], base: [3, 3, 1, .4, .4, .6], d: 'ירידה כמו אצל בריא' }, { pts: [7, 7.2, 6.8, 7.1, 6.9, 7], base: [3, 3, 1, .4, .4, .6], d: 'נשאר גבוה, בלי דיכוי' }, { pts: [7, 4, 2, .5, .4, .4], base: [3, 3, 1, .4, .4, .6], d: 'גבוה ואז דיכוי מלא' }], why: 'GH מהאדנומה לא מגיב לבלם של הסוכר, ולכן נשאר גבוה.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_laron', part: 'A', sec: 'pit', icon: '🔑', title: 'חסר GH או לרון? אותה קומה, בדיקות הפוכות', desc: 'שוברים את ציר הגדילה, ומחפשים מה יציל את הגדילה.',
  learned: ['בחסר GH: ‏GH ו-IGF-1 נמוכים.', 'בתסמונת לרון: ‏GH גבוה ו-IGF-1 נמוך, כי הקולטן ל-GH פגום.', 'מתן GH עוזר בחסר GH, ולא עוזר בלרון. בלרון נותנים IGF-1.', 'אותם תסמינים יכולים לנבוע מתקלות בתחנות שונות בציר.'],
  teacherNote: 'המשוב בציר הגדילה: IGF-1 (וגם GH) מעכבים את ההפרשה. לכן בלרון, שבו IGF-1 נמוך, ‏GH עולה.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('שוברים את הציר', breakAxis, { tag: 'ghlow', title: 'ציר הגדילה', nodes: GH_AXIS, target: '🦴 עצם, שריר וסחוס', feedback: 'IGF-1 מעכב את ההפרשה שמעליו (משוב שלילי)', items: [
        { q: '💥 תקלה: יותרת המוח נפגעה בחבלה ו<b>לא מצליחה לייצר GH</b>.', hit: { pit: 'block' }, ans: { ghrh: 1, gh: -1, igf: -1 }, why: 'פחות GH, פחות IGF-1. בלי המשוב, ההיפותלמוס מגביר GHRH.' },
        { q: '💥 תקלה: <b>ההיפותלמוס</b> פגוע ולא מפריש GHRH.', hit: { hyp: 'block' }, ans: { ghrh: -1, gh: -1, igf: -1 }, why: 'כל השרשרת שמתחת לתקלה יורדת.' },
        { q: '💥 תקלה: <b>הקולטן ל-GH בכבד</b> פגום (תסמונת לרון).', hit: { liv: 'block' }, ans: { ghrh: 1, gh: 1, igf: -1 }, why: 'תאי הכבד אינם מגיבים ל-GH, ולכן IGF-1 נמוך. בלי המשוב של IGF-1 ההפרשה שמעליו עולה.' },
        { q: '💥 תקלה: <b>אדנומה</b> ביותרת המוח מפרישה GH בלי בקרה.', hit: { pit: 'extra' }, ans: { ghrh: -1, gh: 1, igf: 1 }, why: 'IGF-1 גבוה מעכב את ההיפותלמוס, אבל האדנומה לא נשמעת למשוב.' },
      ] }),
      stage('חסימה והצלה', rescueGame, { tag: 'ghlow', rounds: [
        { story: 'ילדה נמוכה מאוד. בדיקות: <b>GH נמוך, IGF-1 נמוך</b>. התקלה ביותרת המוח.', path: ['היפותלמוס מפריש GHRH', 'יותרת המוח מפרישה GH', 'GH נקשר לקולטן בכבד', 'הכבד מפריש IGF-1', 'העצם גדלה'], block: 1, options: [
          { t: 'זריקות GH סינתטי', ok: true, at: 2, why: 'GH מבחוץ מדלג על התקלה, והשאר תקין.' }, { t: 'תוספת GHRH', ok: false, at: 0, why: 'היותרת לא מסוגלת להגיב לו, והוא נמצא לפני החסימה.' }, { t: 'תוספת יוד', ok: false, why: 'יוד קשור לבלוטת התריס, לא לציר הזה.' }], lesson: 'טיפול שנכנס <b>אחרי</b> החסימה יכול לעקוף אותה.' },
        { story: 'ילד נמוך מאוד. בדיקות: <b>GH גבוה, IGF-1 נמוך</b>. הקולטן ל-GH פגום.', path: ['היפותלמוס מפריש GHRH', 'יותרת המוח מפרישה GH', 'GH נקשר לקולטן בכבד', 'הכבד מפריש IGF-1', 'העצם גדלה'], block: 2, options: [
          { t: 'זריקות GH במינון כפול', ok: false, at: 2, why: 'הקולטן פגום, ולכן גם הרבה GH לא נשמע.' }, { t: 'זריקות IGF-1', ok: true, at: 3, why: 'IGF-1 נכנס אחרי החסימה ופועל ישירות על העצם.' }, { t: 'ניתוח להסרת יותרת המוח', ok: false, why: 'היותרת תקינה. הסרתה תגרום לחסר בהורמונים רבים.' }], lesson: 'בלרון יש הרבה GH בדם, ולכן עוד GH לא יעזור. חשוב לאבחן לפני שמטפלים.' },
      ] }),
      stage('מצאו את הטעות', errorGame, { tag: 'ghlow', rounds: [
        { sentences: ['בתסמונת לרון הקולטן להורמון הגדילה פגום.', 'בגלל הפגם הכבד כמעט לא מייצר IGF-1.', 'לכן רמת הורמון הגדילה בדם נמוכה מאוד.', 'התוצאה היא גדילה איטית וקומה נמוכה.'], bad: 2, fix: 'רמת הורמון הגדילה בדם גבוהה.', why: 'IGF-1 נמוך, ולכן אין משוב שלילי שיעצור את יותרת המוח.' },
        { sentences: ['בבדיקת ילד עם חשד לחסר GH עוקבים אחרי עקומת הגדילה.', 'אצל אדם בריא, ירידה בסוכר אמורה לעורר הפרשת GH.', 'לכן במבחן גירוי עם אינסולין, עלייה גדולה ב-GH מוכיחה שיש חסר.', 'גם IGF-1 עוזר בהערכה.'], bad: 2, fix: 'אם GH <u>לא</u> עולה כמצופה, זה מצביע על חסר.', why: 'מבחן גירוי בודק אם המערכת מסוגלת להגיב.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_prl', part: 'A', sec: 'pit', icon: '🥛', title: 'פרולקטין: כשהבלם משתחרר', desc: 'סימולטור פרולקטין, שרשרת עם חוליות חסרות, וחקירת פרולקטין גבוה.',
  learned: ['דופמין מההיפותלמוס מעכב את הפרולקטין.', 'פרולקטין גבוה מדכא את GnRH, ולכן יורדים LH, FSH והורמוני המין.', 'לפני שקובעים שמקור ההפרעה בגידול, שוללים היריון, תרופות ותת-פעילות תריס.', 'בפרולקטינומה הטיפול הראשון הוא תרופה שמחקה דופמין.'],
  teacherNote: 'הספר הרשמי מסביר את תת-פעילות בלוטות המין בפעילות היתר של התאים. ההסבר המקובל: פרולקטין גבוה מדכא את הפרשת GnRH (ובגידול גדול יש גם לחץ על תאי LH ו-FSH).',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('סימולטור', loopSim, { sim: 'prl' }),
      stage('שרשרת התסמינים', chainGame, { tag: 'prl', rounds: [
        { title: 'אישה עם פרולקטינומה: למה הווסת נפסקה?', chain: ['האדנומה מפרישה פרולקטין בעודף', 'פרולקטין גבוה מדכא את הפרשת GnRH בהיפותלמוס', 'יורדת הפרשת LH ו-FSH', 'השחלות מייצרות פחות אסטרוגן ואין ביוץ סדיר', 'הווסת נפסקת, והפוריות נפגעת'], blanks: [1, 2, 3], extra: ['פרולקטין גבוה מגביר את הפרשת GnRH', 'עולה הפרשת LH ו-FSH', 'השחלות מייצרות עודף אסטרוגן'], why: 'הפרולקטין מדכא את ראש ציר המין, וכל מה שמתחתיו יורד.' },
      ] }),
      stage('חקירה: למה הפרולקטין גבוה?', dxUpdate, { tag: 'prl', cases: [
        { title: 'אישה בת 24 עם הפרשת חלב ופרולקטין 70 ng/mL (נורמה: 4–25)', options: ['היריון', 'תופעת לוואי של תרופה', 'תת-פעילות של בלוטת התריס', 'פרולקטינומה'], steps: [
          { label: 'נתון פתיחה', info: 'הווסת לא הופיעה כבר חודשיים. פעילה מינית.', best: 0, also: [3, 1, 2], why: 'בשלב הזה כמה אפשרויות פתוחות, אבל <b>היריון נבדק ראשון</b>.' },
          { label: 'בדיקת היריון', info: 'שלילית.', best: 3, also: [1, 2], why: 'היריון נפסל. עדיין צריך לברר תרופות ותפקודי תריס.' },
          { label: 'שאלה על תרופות', info: 'לפני חודשיים התחילה תרופה נוגדת פסיכוזה, שחוסמת קולטנים לדופמין.', best: 1, why: 'התרופה חוסמת את הבלם של הדופמין, ולכן הפרולקטין עולה. זה מסביר את העיתוי.' },
          { label: 'אחרי שיחה עם הרופא המטפל', info: 'התרופה הוחלפה. אחרי חודש הפרולקטין 16 ng/mL (נורמה: 4–25) והחלב נפסק.', best: 1, why: 'ההסבר אושר: הפרולקטין חזר לטווח. אין צורך בטיפול בגידול.' },
        ] },
        { title: 'אישה בת 38 עם כאבי ראש שהחמירו והפסקת וסת', options: ['תופעת לוואי של תרופה', 'מיקרופרולקטינומה', 'מאקרופרולקטינומה', 'גידול שאינו מפריש פרולקטין ולוחץ על גבעול יותרת המוח'], steps: [
          { label: 'בדיקות דם', info: 'פרולקטין 68 ng/mL (נורמה: 4–25). TSH 1.8 mIU/L (נורמה: 0.27–4.2). בדיקת היריון שלילית. לא נוטלת תרופות.', best: 1, also: [2, 3], why: 'תרופות והיריון נשללו, ותפקוד התריס תקין. עלייה מתונה יכולה להתאים לגידול קטן שמפריש פרולקטין, ולכן צריך הדמיה.' },
          { label: 'MRI', info: 'גוש בקוטר 28 מ"מ ביותרת המוח, שלוחץ על הגבעול ועל תצלובת הראייה.', best: 3, also: [2], why: 'משהו לא מסתדר: גוש כל כך גדול שמפריש פרולקטין מלווה בדרך כלל ברמה גבוהה בהרבה (מאות). כאן העלייה מתונה.' },
          { label: 'בדיקת פרולקטין חוזרת, אחרי דילול הדגימה', info: 'פרולקטין 70 ng/mL (נורמה: 4–25). כמעט אין שינוי.', best: 3, why: 'כשריכוז הפרולקטין עצום, המעבדה עלולה לקבל תוצאה נמוכה בטעות. הדילול שולל זאת, והרמה באמת מתונה.' },
          { label: 'שדה ראייה ושאר הורמוני יותרת המוח', info: 'פגיעה בשדה הראייה ההיקפי בשתי העיניים. LH, FSH ו-IGF-1 נמוכים.', best: 3, why: 'הגוש לא מפריש פרולקטין. הוא לוחץ על הגבעול, הדופמין לא מגיע ליותרת המוח, והבלם משתחרר. הלחץ פוגע גם בתאים אחרים ובראייה. לכן הטיפול העיקרי בגוש כזה הוא בדרך כלל ניתוח, ולא רק תרופה שמחקה דופמין.' },
        ] },
      ] }),
      quizStage('טיפול', [
        Q('למה תרופה שמחקה דופמין מטפלת בפרולקטינומה?', 'היא מפעילה את הבלם הטבעי על תאי הפרולקטין, וגם מקטינה את הגידול', 'זו תרופה אגוניסטית לדופמין, והיא הטיפול הראשון.', [['היא חוסמת את קולטני הפרולקטין בשד בלבד', 'זה לא היה משפיע על הגידול ולא על הרמה בדם.'], ['היא מגבירה את הפרשת GnRH ישירות', 'הפוריות חוזרת כי הפרולקטין יורד.'], ['היא הורסת את תאי יותרת המוח הקדמית', 'היא לא הורסת תאים אלא מעכבת הפרשה.']], 'treatment'),
      ]),
    ]);
  },
});

registerGame({
  id: 'a_adh', part: 'A', sec: 'pit', icon: '💧', title: 'ADH ותפלת השתן', desc: 'סימולטור צינור מאסף, תבחין ADH, וחיפוש התערבות שתעזור.',
  learned: ['ADH מוסיף תעלות מים לצינור המאסף, והמים חוזרים לדם.', 'בתפלת השתן: שתן רב ומדולל, צמא, ובלי גלוקוז בשתן.', 'מרכזית: חסר ADH, והשתן מתרכז אחרי מתן ADH.', 'כלייתית: ADH קיים והכליה מגיבה מעט או לא מגיבה, והשתן כמעט לא מתרכז גם אחרי מתן ADH.', 'כאן מוצגות שתי הצורות הקלאסיות והמלאות. במציאות יש גם צורות חלקיות, ושתייה מופרזת מסיבה אחרת מקשה על האבחנה.'],
  teacherNote: 'לפי החלטת הוראה, לא נכנסים כאן לאשלגן. אשלגן נמוך הוא אחת הסיבות לצורה הכלייתית הנרכשת, ולא תוצאה של המחלה.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('סימולטור צינור מאסף', loopSim, { sim: 'adh' }),
      stage('תבחין ADH', curveGame, { tag: 'adh', rounds: [
        { q: 'מטופל עם <b>תפלת השתן מרכזית</b> מקבל ADH. איך תשתנה אוסמולריות השתן שלו?', yMin: 0, yMax: 800, yLabel: 'ריכוז השתן', marks: [{ at: 2, t: 'ADH' }], ok: 0, curves: [
          { pts: [100, 100, 100, 350, 520, 600], d: 'עולה בבירור אחרי המתן' }, { pts: [100, 100, 100, 110, 105, 110], d: 'כמעט לא משתנה' }, { pts: [100, 100, 100, 70, 50, 40], d: 'יורדת' }], why: 'הכליה תקינה. היה חסר רק ההורמון, וכשנותנים אותו היא מרכזת את השתן.' },
        { q: 'ומה יקרה אצל מטופל עם <b>תפלת השתן כלייתית</b>?', yMin: 0, yMax: 800, yLabel: 'ריכוז השתן', marks: [{ at: 2, t: 'ADH' }], ok: 1, curves: [
          { pts: [100, 100, 100, 350, 520, 600], d: 'עולה בבירור' }, { pts: [110, 105, 110, 120, 115, 120], d: 'כמעט לא משתנה' }, { pts: [600, 600, 600, 650, 700, 700], d: 'גבוהה מראש ועולה' }], why: 'הכליה לא מגיבה להורמון, ולכן גם הורמון מבחוץ לא עוזר.' },
      ] }),
      stage('חסימה והצלה', rescueGame, { tag: 'adh', rounds: [
        { story: 'אחרי ניתוח במוח, אישה מפרישה 9 ליטרים שתן ביום. <b>ADH בדם נמוך מאוד.</b>', path: ['ריכוז הדם העולה מגרה את ההיפותלמוס', 'ADH משתחרר מהאונה האחורית', 'ADH נקשר לקולטן בצינור המאסף', 'תעלות מים נכנסות לקרום', 'מים חוזרים לדם והשתן מתרכז'], block: 1, options: [
          { t: 'ADH סינתטי (דסמופרסין)', ok: true, at: 2, why: 'מחליף את ההורמון החסר.' }, { t: 'הגבלת שתייה', ok: false, why: 'מסוכן: איבוד המים בשתן יימשך, והיא תתייבש.' }, { t: 'אינסולין', ok: false, why: 'אין כאן בעיה של סוכר.' }], lesson: 'שתייה היא ההגנה של הגוף. לא מגבילים אותה כשאיבוד המים נמשך.' },
        { story: 'אדם שנוטל ליתיום שנים מפריש 6 ליטרים ביום. <b>ADH בדם תקין עד גבוה.</b>', path: ['ריכוז הדם העולה מגרה את ההיפותלמוס', 'ADH משתחרר מהאונה האחורית', 'ADH נקשר לקולטן בצינור המאסף', 'תעלות מים נכנסות לקרום', 'מים חוזרים לדם והשתן מתרכז'], block: 2, options: [
          { t: 'ADH סינתטי', ok: false, at: 1, why: 'כבר יש מספיק ADH. הבעיה היא בתגובת הכליה.' }, { t: 'בדיקה מחודשת של התרופה עם הרופא, שתייה מספקת, ולפי הצורך משתן תיאזידי', ok: true, why: 'מטפלים בגורם ומפחיתים את נפח השתן. נשמע מוזר, אבל תיאזידים מקטינים את כמות השתן בתפלת השתן כלייתית.' }, { t: 'ניתוח ביותרת המוח', ok: false, why: 'יותרת המוח תקינה.' }], lesson: 'בצורה הכלייתית עוד הורמון לא יעקוף את החסימה.' },
      ] }),
      stage('האם זה מספיק?', enoughGame, { tag: 'next_test', rounds: [
        { story: 'צעיר שותה המון ומשתין המון. נמדדו נפח השתן וריכוזו.', vals: { UVOL: 7.5, UOSM: 110 }, claim: 'יש לו תפלת השתן מרכזית', enough: false, why: 'שתן רב ומדולל לא מבדיל בין מרכזית לכלייתית (וגם צריך לוודא שאין שתייה מופרזת מסיבה אחרת).', follow: { q: 'מה יבדיל בין מרכזית לכלייתית?', options: [opt('תבחין ADH ומדידת ADH בדם', true, 'בודקים אם הכליה מגיבה להורמון.'), opt('בדיקת HbA1c', false, 'שימושית כשחושדים בסוכרת, ולא להבדלה בין סוגי תפלת השתן.'), opt('צילום חזה', false, 'לא קשור.')] } },
      ] }),
    ]);
  },
});

/* ---- g3_thyroid.js ---- */
'use strict';
/* ===== חלק א׳, קטע 3: בלוטת התריס ===== */
const THY_AXIS = [
  { id: 'hyp', n: 'היפותלמוס', ic: '🧠', h: 'TRH', key: 'trh' },
  { id: 'pit', n: 'יותרת המוח', ic: '🎯', h: 'TSH', key: 'tsh' },
  { id: 'gl', n: 'בלוטת התריס', ic: '🦋', h: 'T3 / T4', key: 't4' },
];

registerGame({
  id: 'a_thyanat', part: 'A', sec: 'thyroid', icon: '🦋', title: 'בלוטת התריס מקרוב', desc: 'מבנה, זקיקים, תאי C, ומה עושים הורמוני התריס.',
  learned: ['שתי אונות שמחוברות במיצר, בקדמת הצוואר ולפני קנה הנשימה.', 'תאי הזקיק מייצרים T4 ו-T3 מטירוזין ומיוד, ותאי C מייצרים קלציטונין.', 'רוב מה שהבלוטה מפרישה הוא T4. בגוף חלקו הופך ל-T3, הפעיל יותר.', 'הורמוני התריס קובעים את קצב חילוף החומרים, וחיוניים לגדילה ולהתפתחות המוח.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      { title: 'תיוג המבנים', run: (box, done) => labelStage(box, 'thyroid', done) },
      stage('מה הגוף עושה עם יוד', orderGame, { tag: 'thyanat', hint: 'סדרו את הדרך מצלחת האוכל ועד לפעולה בתא.', steps: ['יוד נספג מהמזון לדם', 'תאי הזקיק קולטים יוד מהדם', 'היוד מחובר לטירוזין שעל תירוגלובולין, שנאגר בזקיק', 'בגירוי TSH משתחררים T4 ו-T3 אל הדם', 'ברקמות חלק מ-T4 הופך ל-T3', 'T3 נקשר לקולטן בגרעין ומשנה פעילות גנים'] }),
      stage('מפת ההשפעות', bodyMap, { title: 'חקרו: מה עושים הורמוני התריס בכל מערכת? זה המפתח להבנת התסמינים.', spots: [
        { n: 'חום וחילוף חומרים', ic: '🔥', x: 50, y: 34, html: '<p>מגבירים צריכת חמצן, ייצור אנרגיה וחום.</p><p><b>עודף:</b> חם, מזיעים, יורדים במשקל. <b>חסר:</b> קר, עולים במשקל.</p>' },
        { n: 'לב', ic: '❤️', x: 58, y: 30, html: '<p>מגבירים את קצב הלב ואת הרגישות לאדרנלין.</p><p><b>עודף:</b> דופק מהיר ופרפור עליות. <b>חסר:</b> דופק איטי.</p>' },
        { n: 'מוח ועצבים', ic: '🧠', x: 50, y: 7, html: '<p>משפיעים על ערנות, מצב רוח, ובילדות על התפתחות המוח.</p><p><b>עודף:</b> עצבנות ונדודי שינה. <b>חסר:</b> איטיות, ריכוז ירוד, דיכאון.</p>' },
        { n: 'מערכת העיכול', ic: '🌀', x: 50, y: 47, html: '<p>מגבירים את תנועת המעי.</p><p><b>עודף:</b> יציאות תכופות. <b>חסר:</b> עצירות.</p>' },
        { n: 'שרירים', ic: '💪', x: 22, y: 36, html: '<p><b>עודף:</b> פירוק חלבון, חולשה ורעד. <b>חסר:</b> כאבי שרירים ואיטיות.</p>' },
        { n: 'עור ושיער', ic: '🖐️', x: 16, y: 53, html: '<p><b>עודף:</b> עור חם ולח, שיער דק. <b>חסר:</b> עור יבש, שיער שביר, נפיחות בפנים.</p>' },
      ] }),
      quizStage('בדיקת הבנה', [
        Q('בבדיקת דם נמצא שרוב ההורמון של בלוטת התריס הוא T4, אבל הפעילות בתאים נובעת בעיקר מ-T3. איך זה מסתדר?', 'T4 משמש בעיקר כמאגר: ברקמות מסירים ממנו אטום יוד והוא הופך ל-T3', 'T4 הוא מעין "פרו-הורמון", ו-T3 הוא הצורה הפעילה יותר.', [['T3 הופך ל-T4 בתוך התאים כדי לפעול', 'הכיוון הפוך.'], ['T4 לא עושה כלום והוא פסולת', 'הוא המקור לרוב ה-T3.']], 'thyanat'),
        Q('אילו תאים מפרישים קלציטונין, ומה הוא עושה?', 'תאי C. הוא מוריד סידן בדם, בעיקר בעיכוב פירוק העצם', 'קלציטונין נוגד את PTH, והשפעתו באדם מועטה.', [['תאי הזקיק. הוא מעלה את קצב חילוף החומרים', 'זה התפקיד של T4 ו-T3.'], ['תאי אלפא. הוא מעלה סוכר בדם', 'תאי אלפא בלבלב מפרישים גלוקגון.']], 'thyanat'),
      ]),
    ]);
  },
});

registerGame({
  id: 'a_thyaxis', part: 'A', sec: 'thyroid', icon: '🔧', title: 'שוברים את ציר התריס', desc: 'שמונה תקלות. מנבאים את TRH, ‏TSH ו-T4, ואז רואים מה קורה.',
  learned: ['תקלה בבלוטה: TSH הולך הפוך מ-T4.', 'תקלה ביותרת המוח או בהיפותלמוס: TSH לא מתאים ל-T4 (באותו כיוון, או "תקין" כשצריך היה לעלות).', 'ראשוני = הבלוטה עצמה. שניוני = יותרת המוח. שלישוני = היפותלמוס.', 'גירוי חיצוני שלא כפוף למשוב (נוגדנים, גידול, כדורים) משנה את כל התמונה.'],
  teacherNote: 'זו הפעילות המרכזית להבנת הציר. כלל האצבע שכדאי להגיע אליו עם התלמידים: קודם T4 (מה המצב בגוף), ואז TSH (איפה התקלה).',
  mount(root, ctx) {
    const base = { tag: 'thyaxis', title: 'ציר התריס', nodes: THY_AXIS, target: '🔥 רקמות הגוף', feedback: 'T4 ו-T3 מעכבים את ההיפותלמוס ואת יותרת המוח' };
    runStages(root, ctx, [
      stage('תקלות בסיסיות', breakAxis, { ...base, shuffle: false, items: [
        { q: '💥 <b>הבלוטה נהרסה</b> (למשל בניתוח כריתה מלאה).', hit: { gl: 'block' }, ans: { trh: 1, tsh: 1, t4: -1 }, why: 'בלי T4 אין בלם, ולכן TRH ו-TSH עולים. רמת TSH עולה, אך הבלוטה אינה מסוגלת להגיב. <b>תת-פעילות ראשונית.</b>' },
        { q: '💥 <b>גוש בבלוטה</b> מפריש T4 ו-T3 בלי תלות ב-TSH.', hit: { gl: 'extra' }, ans: { trh: -1, tsh: -1, t4: 1 }, why: 'המשוב השלילי מדכא את הפרשת TRH ו-TSH, והגוש ממשיך להפריש. <b>יתר פעילות ראשונית.</b>' },
        { q: '💥 <b>יותרת המוח נפגעה</b> ולא מפרישה TSH.', hit: { pit: 'block' }, ans: { trh: 1, tsh: -1, t4: -1 }, why: 'הבלוטה תקינה, אבל לא מקבלת הוראה. TRH עולה כי אין משוב. <b>תת-פעילות שניונית.</b>' },
        { q: '💥 <b>ההיפותלמוס נפגע</b> ולא מפריש TRH.', hit: { hyp: 'block' }, ans: { trh: -1, tsh: -1, t4: -1 }, why: 'כל הציר שמתחת לתקלה נכבה. <b>תת-פעילות שלישונית.</b>' },
      ] }),
      stage('מזהים את התקלה מהבדיקות', gridPlace, { tag: 'thyaxis', title: 'מקמו כל תוצאה בטבלה, לפי TSH ולפי T4.', xTitle: 'TSH', yTitle: 'T4', x: ['TSH נמוך', 'TSH גבוה'], y: ['T4 גבוה', 'T4 נמוך'], patients: [
        { t: 'בלוטה שנהרסה אחרי טיפול ביוד רדיואקטיבי', tag: 'תת ראשונית', x: 1, y: 1, why: 'T4 נמוך ו-TSH גבוה.' },
        { t: 'גוש אוטונומי בבלוטה', tag: 'יתר ראשוני', x: 0, y: 0, why: 'T4 גבוה ו-TSH מדוכא.' },
        { t: 'גידול שהרס את תאי ה-TSH ביותרת המוח', tag: 'תת שניונית', x: 0, y: 1, why: 'שניהם נמוכים.' },
        { t: 'אדנומה שמפרישה TSH', tag: 'יתר שניוני', x: 1, y: 0, why: 'שניהם גבוהים.' },
      ] }),
      stage('תקלות מתוחכמות', breakAxis, { ...base, items: [
        { q: '💥 <b>אדנומה ביותרת המוח</b> מפרישה TSH בלי בקרה. (נדיר)', hit: { pit: 'extra' }, ans: { trh: -1, tsh: 1, t4: 1 }, why: 'TSH ו-T4 גבוהים <b>יחד</b>: סימן שהתקלה מעל הבלוטה. <b>יתר פעילות שניונית.</b>' },
        { q: '💥 <b>גרייבס:</b> נוגדנים שמפעילים את הקולטן של TSH.', hit: { gl: 'extra' }, ans: { trh: -1, tsh: -1, t4: 1 }, why: 'TSH נמוך, אבל הנוגדנים "מתחזים" אליו ולא מושפעים מהמשוב.' },
        { q: '💥 אדם בריא לוקח <b>כדורי תירוקסין במינון גבוה</b>.', ans: { trh: -1, tsh: -1, t4: 1 }, why: 'מבחינת הציר זה נראה כמו עודף: TSH מדוכא. ההבדל מגרייבס: אין נוגדנים, והבלוטה עצמה "נחה".' },
        { q: '💥 <b>חסר יוד</b> ממושך וחמור.', hit: { gl: 'block' }, ans: { trh: 1, tsh: 1, t4: -1 }, why: 'אין חומר גלם. TSH עולה ומגרה את הבלוטה לגדול: כך נוצר <b>זפק</b>.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_axissim', part: 'A', sec: 'thyroid', icon: '🛰️', title: 'מעבדת הצירים המונפשת', desc: 'סימולטור אנימציה של שלושה צירים: תריס, קורטיזול והורמון גדילה. מצב למידה ומצב אבחון.',
  learned: ['באותו היגיון עובדים שלושה צירים: מפקדה, בלוטה, הורמון ומשוב.', 'כדי לאבחן שואלים: מה רמת ההורמון הסופי, והאם ההורמון שמעליו מתאים לה?'],
  teacherNote: 'זה סימולטור "מעבדת הצירים ההורמונליים" שבנית, מוטמע כעותק. בסימולטור יש מצב למידה ומצב אבחון. הניקוד כאן ניתן על שאלות הסיכום שאחריו.',
  mount(root, ctx) {
    runStages(root, ctx, [
      { title: 'הסימולטור', run: (box, done) => axisFrame(box, done) },
      quizStage('מה לקחתם מהסימולטור?', [
        Q('בשלושת הצירים: באיזה מקרה ההורמון הסופי גבוה, וההורמון של יותרת המוח נמוך?', 'כשמקור העודף הוא הבלוטה עצמה, או מקור חיצוני שלא כפוף למשוב', 'המשוב מדכא את יותרת המוח, והמקור ממשיך.', [['כשמקור העודף הוא אדנומה ביותרת המוח', 'אז גם ההורמון של יותרת המוח גבוה.'], ['כשהבלוטה נהרסה', 'אז ההורמון הסופי נמוך.']], 'thyaxis'),
        Q('נמצא קורטיזול נמוך ו-ACTH נמוך. איפה התקלה הסבירה?', 'מעל קליפת יותרת הכליה: ביותרת המוח, בהיפותלמוס, או בדיכוי מסטרואידים', 'אם הבלוטה הייתה התקולה, ACTH היה עולה.', [['בקליפת יותרת הכליה, שנהרסה', 'אז ACTH היה גבוה.'], ['בקולטני הקורטיזול בלבד', 'תנגודת בקולטנים הייתה מעלה את ההורמונים.']], 'thyaxis'),
      ]),
    ]);
  },
});

registerGame({
  id: 'a_thysigns', part: 'A', sec: 'thyroid', icon: '🪞', title: 'תמונת ראי: יתר מול תת', desc: 'ממלאים את טבלת הראי, ומסבירים את המנגנון שמאחורי כל תסמין.',
  learned: ['יתר פעילות מאיצה את חילוף החומרים, ותת-פעילות מאטה אותו.', 'זפק יכול להופיע בשני המצבים, ולכן הוא לא מבדיל ביניהם.', 'בלט עיניים (על רקע מחלת עיניים של בלוטת התריס) אופייני במיוחד לגרייבס, ולא לכל יתר פעילות.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('טבלת ראי', predictTable, { tag: 'hyperthy', title: 'השלימו: מה צפוי ביתר פעילות ומה בתת-פעילות?', cols: ['יתר פעילות', 'תת-פעילות'], rows: [
        { label: 'משקל', cells: [{ opts: ['ירידה', 'עלייה'], ok: 0 }, { opts: ['ירידה', 'עלייה'], ok: 1 }], why: 'שריפת אנרגיה מוגברת מול מופחתת.' },
        { label: 'תחושת טמפרטורה', cells: [{ opts: ['קשה בחום', 'קשה בקור'], ok: 0 }, { opts: ['קשה בחום', 'קשה בקור'], ok: 1 }], why: 'ייצור החום תלוי בקצב חילוף החומרים.' },
        { label: 'דופק במנוחה', cells: [{ opts: ['מהיר', 'איטי'], ok: 0 }, { opts: ['מהיר', 'איטי'], ok: 1 }], why: 'הורמוני התריס מגבירים את קצב הלב, וגם את מספר הקולטנים לאדרנלין בלב.' },
        { label: 'עור', cells: [{ opts: ['חם ולח', 'יבש'], ok: 0 }, { opts: ['חם ולח', 'יבש'], ok: 1 }], why: 'ביתר פעילות נוצר יותר חום, והגוף מפנה אותו בהזעה ובהרחבת כלי דם בעור. בתת-פעילות הזעה פוחתת, ומצטברים ברקמה חומרים שקושרים מים (מיקסדמה).' },
        { label: 'יציאות', cells: [{ opts: ['תכופות', 'עצירות'], ok: 0 }, { opts: ['תכופות', 'עצירות'], ok: 1 }], why: 'תנועתיות המעי.' },
        { label: 'מצב עצבי', cells: [{ opts: ['אי-שקט ונדודי שינה', 'איטיות ודיכאון'], ok: 0 }, { opts: ['אי-שקט ונדודי שינה', 'איטיות ודיכאון'], ok: 1 }], why: 'ההורמונים משפיעים על רמת הפעילות והרגישות של מערכת העצבים.' },
        { label: 'שרירים', cells: [{ opts: ['חולשה בשרירי הירכיים', 'כאבים והחזרים איטיים'], ok: 0 }, { opts: ['חולשה בשרירי הירכיים', 'כאבים והחזרים איטיים'], ok: 1 }], why: 'בעודף גובר פירוק החלבון בשריר. בחסר השריר מתכווץ, ובעיקר מתרפה, לאט יותר.' },
        { label: 'כולסטרול LDL', cells: [{ opts: ['נוטה לרדת', 'נוטה לעלות'], ok: 0 }, { opts: ['נוטה לרדת', 'נוטה לעלות'], ok: 1 }], why: 'בתת-פעילות פינוי ה-LDL מהדם איטי.' },
      ] }),
      stage('מנגנון: למה?', chainGame, { tag: 'hyperthy', rounds: [
        { title: 'למה אדם עם יתר פעילות יורד במשקל למרות שהוא אוכל יותר?', chain: ['עודף T4 ו-T3', 'התאים צורכים יותר חמצן ואנרגיה', 'מתפרקים מאגרי שומן וחלבון', 'ההוצאה האנרגטית עולה על מה שנאכל', 'ירידה במשקל, למרות תיאבון מוגבר'], blanks: [1, 2, 3], extra: ['התאים מפסיקים לצרוך חמצן', 'המזון לא נספג כלל', 'נבנים מאגרי שומן'], why: 'הגוף "שורף" מהר יותר ממה שהוא מקבל.' },
        { title: 'למה בתת-פעילות ראשונית יכול להיווצר זפק?', chain: ['הבלוטה לא מצליחה לייצר מספיק T4', 'המשוב השלילי נחלש', 'TSH עולה ונשאר גבוה', 'TSH מגרה את תאי הבלוטה לגדול', 'הבלוטה גדלה: זפק'], blanks: [1, 2, 3], extra: ['TSH יורד', 'המשוב השלילי מתחזק', 'תאי C מתרבים'], why: 'הזפק הוא ניסיון פיצוי. בגרייבס יש זפק מסיבה אחרת: הנוגדנים מגרים את הקולטן.' },
      ] }),
      stage('מה לא ישתנה?', unchangedGame, { tag: 'hypothy', rounds: [
        { change: 'אישה עם <b>תת-פעילות ראשונית</b> מתחילה טיפול בתירוקסין במינון מתאים.', items: [
          { t: 'הנזק שנגרם לרקמת הבלוטה', same: true, why: 'הטיפול מחליף הורמון ולא משקם את הבלוטה.' }, { t: 'הצורך לקחת את התרופה בהמשך', same: true, why: 'בדרך כלל הטיפול קבוע.' }, { t: 'רמת TSH', same: false, why: 'המשוב חוזר, ו-TSH יורד לטווח.' }, { t: 'הדופק האיטי והעייפות', same: false, why: 'משתפרים כשההורמון חוזר.' }, { t: 'רמת הכולסטרול', same: false, why: 'משתפרת עם הטיפול.' },
        ] },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_thyd', part: 'A', sec: 'thyroid', icon: '⚔️', title: 'גרייבס מול השימוטו (ומשבר תירוטוקסי)', desc: 'שתי מחלות אוטואימוניות עם תוצאה הפוכה.',
  learned: ['גרייבס: נוגדנים שמפעילים את הקולטן של TSH, ולכן יתר פעילות.', 'השימוטו: מערכת החיסון הורסת את רקמת הבלוטה, ולכן תת-פעילות.', 'משבר תירוטוקסי הוא מצב חירום.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('מי זה מי?', binGame, { tag: 'hyperthy', title: 'לאיזו מחלה שייך כל מאפיין?', buckets: ['גרייבס', 'השימוטו', 'שתיהן'], items: [
        { t: 'מחלה אוטואימונית', b: 2, why: 'בשתיהן מערכת החיסון פוגעת בבלוטה.' }, { t: 'שכיחה יותר בנשים', b: 2, why: 'כמו רוב המחלות האוטואימוניות.' }, { t: 'עשוי להופיע זפק', b: 2, why: 'בגרייבס מגירוי הקולטן, ובהשימוטו מתסנין תאי חיסון ומ-TSH גבוה.' },
        { t: 'נוגדנים שמפעילים את הקולטן', b: 0, why: 'זה המנגנון של גרייבס.' }, { t: 'בלט עיניים', b: 0, why: 'אופייני במיוחד לגרייבס.' }, { t: 'TSH גבוה', b: 1, why: 'כי T4 נמוך.' },
        { t: 'נוגדנים (בעיקר נגד האנזים תירואיד פראוקסידאז, anti-TPO) והרס הדרגתי', b: 1, why: 'הסמן האופייני להשימוטו.' }, { t: 'טיפול בתירוקסין', b: 1, why: 'משלים הורמון חסר.' }, { t: 'טיפול בתרופה שחוסמת ייצור הורמונים', b: 0, why: 'כמו מתימאזול.' },
      ] }),
      stage('מצאו את הטעות', errorGame, { tag: 'hyperthy', rounds: [
        { sentences: ['במחלת גרייבס מערכת החיסון מייצרת נוגדנים.', 'הנוגדנים נקשרים לקולטן של TSH בתאי הבלוטה.', 'הם הורסים את הקולטן, ולכן הבלוטה מפרישה יותר.', 'רמת TSH בדם יורדת בגלל המשוב.'], bad: 2, fix: 'הנוגדנים <u>מפעילים</u> את הקולטן באופן מתמשך, ולא הורסים אותו.', why: 'אילו הקולטן היה נהרס, הבלוטה הייתה מפרישה פחות.' },
        { sentences: ['אחרי טיפול ביוד רדיואקטיבי, היוד נקלט בבלוטת התריס.', 'הקרינה הורסת תאים בבלוטה.', 'לכן אחרי כמה חודשים עלולה להתפתח תת-פעילות.', 'בגלל תת-הפעילות נותנים תרופה שחוסמת את ייצור ההורמונים.'], bad: 3, fix: 'בתת-פעילות <u>משלימים</u> את ההורמון בתירוקסין.', why: 'תרופה חוסמת ייצור מתאימה ליתר פעילות.' },
      ] }),
      stage('משבר תירוטוקסי', dxUpdate, { tag: 'urgent', cases: [
        { title: 'אישה בת 31 עם גרייבס שהפסיקה את התרופות', options: ['זיהום רגיל עם חום', 'משבר תירוטוקסי', 'היפוגליקמיה', 'משבר אדיסוני'], steps: [
          { label: 'בקבלה', info: 'חום 39.8. לפני יומיים התחילה דלקת בדרכי הנשימה.', best: 0, also: [1], why: 'עם נתון בודד אפשר לחשוב על זיהום, אבל הרקע חשוב.' },
          { label: 'סימנים חיוניים והתנהגות', info: 'דופק 168 לא סדיר, אי-שקט קיצוני ובלבול, הזעה, הקאות ושלשול. זפק ובלט עיניים.', best: 1, why: 'דופק מהיר מאוד, חום ושינוי במצב ההכרה אצל חולת גרייבס: משבר תירוטוקסי, שזיהום יכול להצית.' },
          { label: 'בדיקות', info: 'TSH לא מדיד, T4 ו-T3 גבוהים מאוד. גלוקוז 128 מ"ג/ד"ל (נורמה בדגימה אקראית: 70–139).', best: 1, why: 'הבדיקות תומכות. <b>לא מחכים</b> לתוצאות כדי להתחיל לטפל.' },
        ] },
      ] }),
      quizStage('טיפול בחירום', [
        Q('מה עושים במשבר תירוטוקסי?', 'אשפוז דחוף: חוסמי בטא, תרופות שחוסמות ייצור ושחרור הורמונים, סטרואידים, נוזלים, הורדת חום וטיפול בגורם שהצית', 'מטפלים בו זמנית בדופק, בהורמון ובגורם.', [['תירוקסין במינון גבוה', 'זה יחמיר את המצב.'], ['מנוחה בבית ומעקב אחרי שבוע', 'זהו מצב מסכן חיים.'], ['רק אנטיביוטיקה, והבלוטה תירגע לבד', 'האנטיביוטיקה לא מטפלת בסערת ההורמונים.']], 'urgent'),
      ]),
    ]);
  },
});

registerGame({
  id: 'a_thyfollow', part: 'A', sec: 'thyroid', icon: '📅', title: 'מעקב לאורך זמן', desc: 'שני מטופלים לאורך חודשים: מתאימים טיפול לפי הבדיקות.',
  learned: ['בתת-פעילות ראשונית מתאימים את מינון התירוקסין לפי TSH.', 'אחרי שינוי מינון בודקים שוב אחרי כ-6 שבועות.', 'אחרי טיפול הורס ביתר פעילות עוקבים, כי עלולה להתפתח תת-פעילות.', 'בתחילת טיפול TSH יכול להישאר מדוכא זמן מה גם כשה-T4 כבר ירד.'],
  teacherNote: 'ההתאמה כאן מופשטת (עולים/יורדים/נשארים). מינון מדויק הוא החלטה של רופא.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('מיכל מתחילה טיפול', followUp, { tag: 'hypothy', sex: 'F', intro: '👩 מיכל, 42. עייפות, עלייה במשקל ועצירות. אובחנה עם השימוטו והתחילה תירוקסין (אלטרוקסין).', track: { key: 'TSH', min: 0, max: 40 }, visits: [
        { when: 'אבחון', short: 'אבחון', text: 'לפני תחילת הטיפול.', vals: { TSH: 38, T4: 2.9 }, q: 'איזו בדיקה תשמש אותנו בעיקר למעקב ולהתאמת המינון אצל מיכל?', options: [opt('TSH, כי התקלה בבלוטה ויותרת המוח תקינה', true, 'TSH רגיש ומראה אם כמות ההורמון מתאימה לצורכי הגוף.'), opt('נוגדני anti-TPO, כדי לראות אם המחלה נרפאה', false, 'הנוגדנים לא משמשים להתאמת מינון.'), opt('גלוקוז בצום', false, 'לא קשור.')] },
        { when: 'אחרי 6 שבועות', short: '6 ש׳', text: 'מרגישה קצת יותר טוב. נוטלת בקביעות.', vals: { TSH: 14, T4: 5.8 }, q: 'מה תמליצו?', options: [opt('להעלות מעט את המינון ולבדוק שוב בעוד כ-6 שבועות', true, 'TSH עדיין גבוה: הגוף מבקש עוד הורמון.'), opt('להוריד את המינון, כי T4 כבר בטווח', false, 'TSH עדיין גבוה. T4 לבדו לא מספיק כאן.'), opt('להפסיק, כי הטיפול לא עובד', false, 'יש שיפור ברור.')] },
        { when: 'אחרי 3 חודשים', short: '3 חד׳', text: 'מרגישה מצוין.', vals: { TSH: 2.1, T4: 8.4 }, q: 'ועכשיו?', options: [opt('להמשיך באותו מינון, עם מעקב תקופתי', true, 'TSH בטווח והתסמינים חלפו.'), opt('להפסיק את התרופה, כי הבלוטה החלימה', false, 'הבלוטה לא החלימה. הבדיקות תקינות <b>בזכות</b> התרופה.'), opt('להעלות מינון כדי להוריד עוד את TSH', false, 'זה היה מוביל לעודף.')] },
        { when: 'אחרי שנה', short: 'שנה', text: 'דפיקות לב ונדודי שינה. מספרת שהתחילה לקחת "עוד חצי כדור כדי לרזות".', vals: { TSH: 0.04, T4: 13.8 }, q: 'מה קורה?', options: [opt('עודף תרופה: צריך לחזור למינון שנקבע ולבדוק שוב', true, 'TSH מדוכא ו-T4 גבוה: יתר פעילות מבחוץ. זה מסוכן ללב ולעצם.'), opt('התפתחה אצלה מחלת גרייבס', false, 'יש הסבר ברור יותר: היא הגדילה את המינון.'), opt('צריך להוסיף יוד', false, 'חסר יוד לא מסביר TSH מדוכא.')] },
      ] }),
      stage('אפשר כבר להחליט?', enoughGame, { tag: 'next_test', rounds: [
        { story: 'מטופלת עם תת-פעילות ראשונית התחילה תירוקסין <b>לפני שבוע</b>. היום ה-TSH שלה עדיין גבוה.', claim: 'המינון נמוך מדי וצריך להעלות אותו', enough: false, why: 'ה-TSH מגיב לאט. בודקים אותו שוב אחרי כ-6 שבועות מתחילת הטיפול או משינוי המינון.' },
        { story: 'אחרי טיפול ביוד רדיואקטיבי, מטופל מדווח על עייפות, קור ועלייה במשקל. בבדיקה: <b>TSH גבוה ו-T4 נמוך</b>.', claim: 'נוצרה תת-פעילות ראשונית', enough: true, why: 'T4 נמוך יחד עם TSH גבוה מראים שהבלוטה לא מייצרת מספיק, ושיותרת המוח מגיבה כמצופה.' },
      ] }),
      stage('נועם אחרי יוד רדיואקטיבי', followUp, { tag: 'hyperthy', sex: 'M', intro: '👨 נועם, 36. מחלת גרייבס. לאחר שתרופות לא הספיקו, קיבל טיפול ביוד רדיואקטיבי.', track: { key: 'T4', min: 0, max: 22 }, visits: [
        { when: 'לפני הטיפול', short: 'לפני', text: 'דופק 110, ירידה במשקל.', vals: { TSH: 0.01, T4: 19.5 }, q: 'למה דווקא יוד רדיואקטיבי פוגע בעיקר בבלוטת התריס?', options: [opt('תאי הבלוטה קולטים יוד ומרכזים אותו', true, 'הקרינה פוגעת בתאים שקלטו את היוד.'), opt('היוד נקשר לקולטן של TSH ומחליף את הנוגדנים', false, 'היוד נקלט לתוך התא כחומר גלם.'), opt('היוד הורס את תאי החיסון שמייצרים את הנוגדנים', false, 'הטיפול מכוון לבלוטה, ולא למערכת החיסון.')] },
        { when: 'אחרי 6 שבועות', short: '6 ש׳', text: 'הדופק ירד ל-84.', vals: { TSH: 0.01, T4: 9.8 }, q: 'T4 חזר לטווח, אבל TSH עדיין כמעט אפס. איך זה אפשרי?', options: [opt('לוקח זמן ליותרת המוח להתאושש אחרי דיכוי ממושך', true, 'בתקופה הזו T4 מהימן יותר מ-TSH, ולכן ממשיכים במעקב.'), opt('יש שגיאה במעבדה, כי TSH ו-T4 תמיד משתנים יחד ובאותו רגע', false, 'TSH מגיב בהשהיה.'), opt('יותרת המוח נהרסה מהקרינה', false, 'היוד נקלט בבלוטת התריס, לא ביותרת המוח.')] },
        { when: 'אחרי 5 חודשים', short: '5 חד׳', text: 'עייף, קר לו, עלה 4 ק"ג.', vals: { TSH: 24, T4: 2.4 }, q: 'מה קרה, ומה עושים?', options: [opt('התפתחה תת-פעילות אחרי הרס הרקמה: מתחילים תירוקסין', true, 'זו תוצאה צפויה ושכיחה של הטיפול, והיא ניתנת לטיפול פשוט.'), opt('גרייבס חזרה, ונותנים שוב יוד', false, 'T4 נמוך ו-TSH גבוה: זה מצב הפוך מיתר פעילות.'), opt('מחכים, כי הבלוטה תתאושש בוודאות', false, 'אין ודאות, והוא סובל מתסמינים.')] },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_cretin', part: 'A', sec: 'thyroid', icon: '👶', title: 'יוד, תינוקות וסקר', desc: 'תת-פעילות מולדת, בדיקת העקב, ומתי TSH לבדו לא מספיק.',
  learned: ['הורמוני התריס חיוניים להתפתחות המוח, והנזק מחסר בינקות אינו הפיך.', 'לכל יילוד עושים בדיקת סקר מדקירה בעקב, ומטפלים מוקדם.', 'מניעה: מספיק יוד בתזונה.', 'כשחושדים בתקלה ביותרת המוח, TSH לבדו עלול להטעות.'],
  teacherNote: 'בתוכנית הלימודים מצוינת בדיקת TSH ביילוד. בתוכנית הסקר הישראלית נמדד קודם T4 הכולל, ו-TSH נמדד כשה-T4 בעשירון התחתון. לכן הניסוח בכלי: "הורמוני התריס ו-TSH".',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('למה לא מחכים לתסמינים?', orderGame, { tag: 'thyprev', hint: 'סדרו את הדרך מהלידה ועד התוצאה, כשהמערכת עובדת.', steps: ['תינוק נולד ונראה בריא', 'דוקרים בעקב ולוקחים טיפות דם לסקר', 'במעבדה מתגלה תוצאה חריגה: T4 נמוך ו-TSH גבוה', 'מאשרים בבדיקת דם נוספת', 'מתחילים תירוקסין בשבועות הראשונים', 'המוח והגוף מתפתחים באופן תקין'] }),
      stage('האם TSH לבדו מספיק?', enoughGame, { tag: 'next_test', rounds: [
        { story: 'אישה בת 66 עם עייפות. הרופא הזמין סקר.', vals: { TSH: 11.4 }, claim: 'יש לה תת-פעילות שניונית', enough: false, why: 'TSH גבוה מצביע בכיוון של בעיה <u>בבלוטה</u>, ולא ביותרת המוח. ועדיין צריך לדעת מה רמת ההורמון.', follow: { q: 'מה תוסיפו?', options: [opt('T4, ובהמשך נוגדני anti-TPO', true, 'T4 קובע אם זו תת-פעילות מלאה, והנוגדנים מכוונים לסיבה.'), opt('MRI של המוח', false, 'אין כרגע סימן לבעיה ביותרת המוח.'), opt('סידן ו-PTH', false, 'לא קשור לשאלה.')] } },
        { story: 'גבר שנותח בעבר להסרת גידול ביותרת המוח מתלונן על עייפות ואי-סבילות לקור.', vals: { TSH: 1.6 }, claim: 'ה-TSH תקין, ולכן בלוטת התריס מתפקדת היטב', enough: false, why: 'כשיותרת המוח פגועה, TSH יכול להיות "תקין" אף ש-T4 נמוך. TSH שאינו עולה הוא בעצמו חלק מהתקלה.', follow: { q: 'איזו בדיקה חיונית?', options: [opt('T4 (חופשי)', true, 'כך מגלים תת-פעילות שניונית.'), opt('TSH חוזר בעוד שבוע', false, 'אותה מגבלה.'), opt('נוגדנים לקולטן TSH', false, 'קשורים לגרייבס.')] } },
        { story: 'צעירה בלי תלונות עשתה בדיקות שגרתיות.', vals: { TSH: 1.8, T4: 8.1 }, claim: 'אין כאן עדות להפרעה בתפקוד התריס', enough: true, why: 'שני הערכים בטווח, אין תסמינים ואין רקע שמעלה חשד ליותרת המוח.' },
      ] }),
      quizStage('מניעה', [
        Q('למה מעשירים מלח ביוד?', 'כדי לספק את חומר הגלם לייצור T4 ו-T3 לכל האוכלוסייה', 'חסר יוד הוא הסיבה השכיחה בעולם לתת-פעילות ולזפק, ופוגע בהתפתחות העובר.', [['כדי לטפל במחלת גרייבס', 'יוד לא מטפל בגרייבס.'], ['כדי למנוע את מחלת השימוטו, שנגרמת מחסר יוד', 'השימוטו היא מחלה אוטואימונית.']], 'thyprev'),
      ]),
    ]);
  },
});

/* ---- g4_adrenal.js ---- */
'use strict';
/* ===== חלק א׳, קטע 4: יותרת הכליה ===== */
const HPA = [
  { id: 'hyp', n: 'היפותלמוס', ic: '🧠', h: 'CRH', key: 'crh' },
  { id: 'pit', n: 'יותרת המוח', ic: '🎯', h: 'ACTH', key: 'acth' },
  { id: 'gl', n: 'קליפת יותרת הכליה', ic: '⛰️', h: 'קורטיזול', key: 'cort' },
];

registerGame({
  id: 'a_adrmap', part: 'A', sec: 'adrenal', icon: '🧅', title: 'שכבה אחרי שכבה', desc: 'מבנה יותרת הכליה, ומה מופרש מכל שכבה.',
  learned: ['מבחוץ פנימה: קופסית, קליפה (שלוש שכבות), ליבה.', 'קליפה: אלדוסטרון (מלחים), קורטיזול (סוכר ודחק), אנדרוגנים. כולם סטרואידים.', 'ליבה: אדרנלין ונוראדרנלין, תגובה מהירה לדחק.', 'קורטיזול תלוי ב-ACTH. אלדוסטרון מווסת בעיקר באמצעות אנגיוטנסין II וריכוז האשלגן בדם.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      { title: 'תיוג המבנים', run: (box, done) => labelStage(box, 'adrenal', done) },
      stage('מה מפריש כל חלק', matchGame, { tag: 'adranat', leftTitle: 'אזור', rightTitle: 'תוצר', pairs: [
        ['השכבה החיצונית של הקליפה', 'אלדוסטרון'], ['השכבה האמצעית של הקליפה', 'קורטיזול'], ['השכבה הפנימית של הקליפה', 'אנדרוגנים'], ['הליבה (Medulla)', 'אדרנלין ונוראדרנלין'] ] }),
      stage('מי שולט במי', predictTable, { tag: 'adranat', title: 'לכל הורמון: מה הגורם העיקרי שמווסת אותו, ומה קורה לו כשיותרת המוח נהרסת?', cols: ['ויסות עיקרי', 'אחרי הרס יותרת המוח'], rows: [
        { label: 'קורטיזול', cells: [{ opts: ['ACTH', 'אנגיוטנסין II ואשלגן', 'מערכת העצבים הסימפתטית'], ok: 0 }, { opts: ['יורד מאוד', 'כמעט לא משתנה'], ok: 0 }] },
        { label: 'אלדוסטרון', cells: [{ opts: ['ACTH', 'אנגיוטנסין II ואשלגן', 'מערכת העצבים הסימפתטית'], ok: 1 }, { opts: ['יורד מאוד', 'כמעט לא משתנה'], ok: 1 }], why: 'לכן באי-ספיקה שניונית האשלגן לרוב תקין. הנתרן עלול לרדת, כי חסר קורטיזול מגביר הפרשת ADH ואגירת מים.' },
        { label: 'אדרנלין', cells: [{ opts: ['ACTH', 'אנגיוטנסין II ואשלגן', 'מערכת העצבים הסימפתטית'], ok: 2 }], why: 'הוויסות העיקרי עצבי. עם זאת, קורטיזול תורם לייצור אדרנלין בליבה, ולכן חסר ממושך בקורטיזול עלול לפגוע בייצור.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_cortisol', part: 'A', sec: 'adrenal', icon: '🌅', title: 'מה עושה קורטיזול?', desc: 'מערכת אחר מערכת: הבסיס להבנת קושינג ואדיסון.',
  learned: ['קורטיזול מעלה את רמת הגלוקוז בדם (גלוקוניאוגנזה), ומפרק חלבון.', 'מדכא חיסון ודלקת, ולכן משמש כתרופה.', 'עוזר לשמור על לחץ דם, ועולה במצבי דחק.', 'יש לו קצב יומי: גבוה בבוקר, נמוך בלילה.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('חוקרים מערכת אחר מערכת', bodyMap, { title: 'לחצו על כל מערכת. שימו לב: כל פעולה כאן תהפוך לתסמין בקושינג (בעודף) או באדיסון (בחסר).', spots: [
        { n: 'כבד וסוכר', ic: '🍬', x: 44, y: 43, html: '<p>מגביר גלוקוניאוגנזה (ייצור גלוקוז מחומצות אמינו ומגליצרול) ובניית גליקוגן, ומפחית קליטת גלוקוז בשריר.</p><p><b>עודף:</b> היפרגליקמיה. <b>חסר:</b> היפוגליקמיה.</p>' },
        { n: 'שריר, עור ורקמת חיבור', ic: '💪', x: 22, y: 38, html: '<p>מפרק חלבון ומשחרר חומצות אמינו.</p><p><b>עודף:</b> גפיים דקות, חולשה, עור דק, פסי מתיחה, ריפוי איטי.</p>' },
        { n: 'שומן', ic: '🟡', x: 50, y: 50, html: '<p>משפיע על פירוק ופיזור השומן.</p><p><b>עודף:</b> שומן נאגר בבטן, בפנים ובעורף.</p>' },
        { n: 'חיסון ודלקת', ic: '🛡️', x: 50, y: 26, html: '<p>מדכא תאי חיסון ומפחית דלקת.</p><p><b>עודף:</b> זיהומים. לכן סטרואידים משמשים כתרופה במחלות אוטואימוניות ובדלקות.</p>' },
        { n: 'לחץ דם', ic: '❤️', x: 58, y: 31, html: '<p>מגביר את ההשפעה של אדרנלין ונוראדרנלין על כלי הדם והלב.</p><p><b>עודף:</b> יתר לחץ דם. <b>חסר:</b> לחץ דם נמוך.</p>' },
        { n: 'עצם', ic: '🦴', x: 38, y: 74, html: '<p>מדכא בניית עצם.</p><p><b>עודף:</b> אוסטאופורוזיס ושברים.</p>' },
        { n: 'מוח', ic: '🧠', x: 50, y: 7, html: '<p>משפיע על מצב רוח, שינה וערנות.</p><p><b>עודף:</b> שינויי מצב רוח. <b>חסר:</b> עייפות ובלבול.</p>' },
      ] }),
      stage('ניבוי על גרף: הקצב היומי', curveGame, { tag: 'cortisol', rounds: [
        { q: 'איזה גרף מתאר קורטיזול של אדם בריא שישן בלילה, מ-6 בבוקר ועד 6 בבוקר שלמחרת?', yMin: 0, yMax: 25, yLabel: 'קורטיזול', xLabel: '06:00 ← 06:00', ok: 2, curves: [
          { pts: [5, 8, 12, 15, 18, 20, 15, 9], d: 'עולה לאורך היום ושיא בלילה' }, { pts: [12, 12, 12, 12, 12, 12, 12, 12], d: 'קבוע' }, { pts: [20, 14, 10, 8, 5, 3, 6, 18], d: 'גבוה בבוקר ונמוך בלילה' }], why: 'הקצב היומי גורם לכך שאותו ערך יכול להיות תקין בבוקר וחריג בלילה. לכן בדיקה אחת אינה מספיקה.' },
      ] }),
      quizStage('דחק', [
        Q('למה בזמן מחלה קשה או ניתוח הגוף מפריש יותר קורטיזול?', 'כדי להעלות את זמינות הגלוקוז ולתמוך בלחץ הדם בזמן דחק', 'לכן מי שאין לו קורטיזול משלו חייב תוספת במצבים כאלה.', [['כדי לחזק את מערכת החיסון בזמן זיהום', 'קורטיזול מדכא את החיסון.'], ['כדי להוריד את הסוכר ולנוח', 'קורטיזול מעלה סוכר.']], 'cortisol'),
      ]),
    ]);
  },
});

registerGame({
  id: 'a_cush', part: 'A', sec: 'adrenal', icon: '🌕', title: 'קושינג: ארבעה מקורות', desc: 'מנבאים קורטיזול ו-ACTH בכל מקור, ומפעילים מבחן דקסמתזון.',
  learned: ['בכל צורות הקושינג יש עודף פעילות גלוקוקורטיקואידית (של קורטיזול, או של תרופה שפועלת כמוהו).', 'ACTH מבדיל: גבוה או תקין-גבוה בגידול שמפריש ACTH, ונמוך כשהמקור ביותרת הכליה או בתרופה.', 'מבחן דקסמתזון לבירור קושינג ממקור פנימי: אצל בריא הקורטיזול יורד, ובקושינג כזה לא יורד כמצופה.', 'התסמינים נובעים מהפעולות הרגילות של קורטיזול, בהגזמה.'],
  teacherNote: 'מבחן דקסמתזון: נותנים סטרואיד סינתטי שמפעיל משוב ולא נמדד בבדיקת קורטיזול. כאן מוצגת ההבחנה הבסיסית (דיכוי או אי-דיכוי), ובהעשרה: במינון גבוה, אדנומה ביותרת המוח לרוב מדוכאת חלקית, ומקור ביותרת הכליה או אקטופי לא. בספר הרשמי, בבדיקת שתן 24 שעות מצופה ערכים נמוכים אחרי דקסמתזון; בפועל איסוף שתן לקורטיזול משמש להוכחת העודף.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('שוברים את הציר', breakAxis, { tag: 'cushing', title: 'ציר הקורטיזול', nodes: HPA, target: '🧍 רקמות הגוף', feedback: 'קורטיזול מעכב CRH ו-ACTH', items: [
        { q: '🌕 <b>אדנומה ביותרת המוח</b> מפרישה ACTH.', hit: { pit: 'extra' }, ans: { crh: -1, acth: 1, cort: 1 }, why: 'ACTH מגרה את שתי הבלוטות, והקורטיזול מדכא את CRH. (בפועל ACTH כאן יכול להיות גם בתחום התקין-הגבוה.)' },
        { q: '🌕 <b>גידול בקליפת יותרת כליה אחת</b> מפריש קורטיזול.', hit: { gl: 'extra' }, ans: { crh: -1, acth: -1, cort: 1 }, why: 'הקורטיזול מדכא את הציר. הבלוטה השנייה, בלי ACTH, מתנוונת.' },
        { q: '🌕 אדם לוקח <b>סטרואידים</b> במינון גבוה חודשים. (מה קורה לקורטיזול <u>שהגוף עצמו</u> מייצר?)', ans: { crh: -1, acth: -1, cort: -1 }, why: 'התרופה מפעילה משוב שלילי ומדכאת את כל הציר, ולכן הייצור העצמי נמוך, אף שהתסמינים הם של עודף. זו מלכודת קלאסית.' },
        { q: '🌕 <b>גידול בריאה</b> מפריש ACTH (אקטופי).', nodes: HPA, hit: { pit: 'block' }, ans: { crh: -1, acth: 1, cort: 1 }, why: 'ACTH בדם גבוה, אבל מקורו מחוץ ליותרת המוח, שדווקא מדוכאת.' },
      ] }),
      stage('למה התסמינים?', chainGame, { tag: 'cushing', rounds: [
        { title: 'למה בקושינג יש גפיים דקות ופסי מתיחה סגולים?', chain: ['עודף ממושך של קורטיזול', 'פירוק מוגבר של חלבונים', 'פחות שריר ופחות קולגן בעור', 'העור נעשה דק, וכלי הדם שמתחתיו נראים ונפגעים', 'גפיים דקות, שטפי דם ופסים סגולים'], blanks: [1, 2, 3], extra: ['בנייה מוגברת של חלבון', 'עודף קולגן בעור', 'העור מתעבה ומסתיר את כלי הדם'], why: 'האפקט הקטבולי (המפרק) של קורטיזול.' },
        { title: 'למה בקושינג יכולים להופיע יתר לחץ דם ואשלגן נמוך?', chain: ['רמת קורטיזול גבוהה מאוד', 'הקורטיזול מפעיל גם את הקולטנים של אלדוסטרון', 'הכליה שומרת נתרן ומים ומפרישה אשלגן', 'נפח הדם עולה והאשלגן בדם יורד'], blanks: [1, 2], extra: ['הקורטיזול חוסם את הקולטנים של אלדוסטרון', 'הכליה מאבדת נתרן ושומרת אשלגן'], why: 'הקורטיזול ואלדוסטרון דומים במבנה. בעודף ניכר, מנגנון שמגן על הקולטן של אלדוסטרון לא מספיק, והקורטיזול מפעיל גם אותו.' },
      ] }),
      stage('מבחן דקסמתזון', curveGame, { tag: 'cushing', rounds: [
        { q: 'אדם <b>בריא</b> מקבל דקסמתזון. איך תשתנה רמת הקורטיזול שלו?', legend: 'דקסמתזון הוא סטרואיד סינתטי. הוא לא נמדד בבדיקת הקורטיזול.', yMin: 0, yMax: 40, yLabel: 'קורטיזול', marks: [{ at: 1, t: 'דקסמתזון' }], ok: 1, curves: [
          { pts: [15, 15, 22, 28, 32, 34], d: 'עולה' }, { pts: [15, 15, 8, 3, 1, 1], d: 'יורדת מאוד' }, { pts: [15, 15, 15, 15, 15, 15], d: 'לא משתנה' }], why: 'הדקסמתזון מפעיל משוב שלילי, כמו כמות גדולה של קורטיזול. ACTH יורד, ולכן הייצור העצמי יורד.' },
        { q: 'ואצל אדם עם <b>גידול ביותרת הכליה</b> שמפריש קורטיזול?', yMin: 0, yMax: 50, yLabel: 'קורטיזול', marks: [{ at: 1, t: 'דקסמתזון' }], ok: 0, curves: [
          { pts: [40, 41, 39, 40, 41, 40], d: 'נשארת גבוהה' }, { pts: [40, 40, 20, 8, 3, 2], d: 'יורדת לאפס' }, { pts: [10, 10, 8, 3, 1, 1], d: 'נמוכה ויורדת' }], why: 'הגידול לא תלוי ב-ACTH, ולכן דיכוי ACTH לא משפיע עליו.' },
      ] }),
      stage('איזו ראיה מכריעה?', enoughGame, { tag: 'diag_key', rounds: [
        { story: 'אישה עם פני ירח, השמנה בטנית ופסים. נבדק קורטיזול בבוקר.', vals: { CORT: 19 }, claim: 'הקורטיזול בטווח, ולכן אין לה קושינג', enough: false, why: 'בגלל הקצב היומי, ערך בוקר תקין לא שולל עודף.', follow: { q: 'מה יוכיח או ישלול עודף קורטיזול?', options: [opt('קורטיזול בשתן 24 שעות או מבחן דיכוי בדקסמתזון', true, 'שניהם מתגברים על התנודות לאורך היום.'), opt('עוד בדיקת בוקר זהה', false, 'אותה מגבלה.'), opt('MRI של יותרת המוח מיד', false, 'קודם מוכיחים עודף, ורק אז מחפשים מקור.')] } },
        { story: 'הוכח עודף קורטיזול. עכשיו מחפשים את המקור.', vals: { ACTH: 2 }, claim: 'המקור אינו ביותרת המוח, ויש לברר שימוש בסטרואידים ולבדוק את יותרות הכליה', enough: true, why: 'ACTH מדוכא מראה שהעודף לא תלוי ב-ACTH. לכן מבררים קודם תרופות. אם הוכח עודף קורטיזול שמקורו בגוף ונשלל שימוש בגלוקוקורטיקואידים, ACTH נמוך מכוון למקור ביותרת הכליה.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_addison', part: 'A', sec: 'adrenal', icon: '🟤', title: 'אדיסון: למה העור כהה?', desc: 'שרשראות סיבתיות, ציר, מבחן ACTH, ונתרן מול אשלגן.',
  learned: ['באדיסון ראשוני: קורטיזול נמוך, ACTH גבוה, נתרן נמוך, אשלגן גבוה.', 'העור כהה כי ACTH (והמולקולות שנוצרות איתו) מגרה את יצירת המלנין.', 'בתת-פעילות שניונית אין עור כהה, כי ACTH נמוך.', 'במבחן ACTH, בלוטה פגועה לא מגיבה.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('שתי שרשראות', chainGame, { tag: 'addison', rounds: [
        { title: 'למה העור והחניכיים כהים?', chain: ['קליפת יותרת הכליה נהרסת', 'הקורטיזול בדם יורד', 'המשוב השלילי על יותרת המוח נעלם', 'ACTH (וקטעים שנוצרים איתו, כמו MSH) עולה', 'תאים בעור מייצרים יותר מלנין', 'העור והחניכיים מתכהים'], blanks: [2, 3, 4], extra: ['המשוב השלילי מתחזק', 'ACTH יורד', 'הקורטיזול עצמו צובע את העור'], why: 'ההתכהות היא סימן ל-ACTH גבוה, ולכן היא מופיעה רק כשהתקלה בבלוטה עצמה.' },
        { title: 'למה לחץ הדם נמוך?', chain: ['חסר באלדוסטרון', 'הכליה לא סופגת מספיק נתרן', 'נתרן ומים הולכים לאיבוד בשתן', 'נפח הדם קטן', 'לחץ הדם יורד'], blanks: [1, 2, 3], extra: ['הכליה סופגת יותר מדי נתרן', 'מים נאגרים בגוף', 'נפח הדם גדל'], why: 'גם חסר קורטיזול תורם, כי הוא עוזר לאדרנלין לשמור על לחץ הדם.' },
      ] }),
      stage('ראשוני מול שניוני', predictTable, { tag: 'addison', title: 'שני מטופלים עם קורטיזול נמוך. מלאו את ההבדלים.', cols: ['הבעיה ביותרת הכליה (ראשוני)', 'הבעיה ביותרת המוח (שניוני)'], rows: [
        { label: 'ACTH', cells: [{ opts: ['גבוה', 'נמוך'], ok: 0 }, { opts: ['גבוה', 'נמוך'], ok: 1 }] },
        { label: 'עור כהה', cells: [{ opts: ['כן', 'לא'], ok: 0 }, { opts: ['כן', 'לא'], ok: 1 }], why: 'תלוי ב-ACTH.' },
        { label: 'אלדוסטרון', cells: [{ opts: ['נמוך', 'כמעט תקין'], ok: 0 }, { opts: ['נמוך', 'כמעט תקין'], ok: 1 }], why: 'אלדוסטרון מווסת בעיקר באנגיוטנסין II ובאשלגן, ולא ב-ACTH.' },
        { label: 'אשלגן בדם', cells: [{ opts: ['גבוה', 'בדרך כלל תקין'], ok: 0 }, { opts: ['גבוה', 'בדרך כלל תקין'], ok: 1 }] },
        { label: 'גלוקוז', cells: [{ opts: ['נוטה לרדת', 'נוטה לעלות'], ok: 0 }, { opts: ['נוטה לרדת', 'נוטה לעלות'], ok: 0 }], why: 'בשניהם חסר קורטיזול.' },
      ] }),
      stage('מבחן ACTH', curveGame, { tag: 'addison', rounds: [
        { q: 'מזריקים ACTH לאדם עם <b>אדיסון ראשוני</b>. איזה גרף מתאר את הקורטיזול שלו? (באפור: אדם בריא)', yMin: 0, yMax: 35, yLabel: 'קורטיזול', marks: [{ at: 1, t: 'ACTH' }], ok: 2, curves: [
          { pts: [4, 4, 14, 22, 26, 27], base: [12, 12, 20, 26, 28, 28], d: 'עולה כמעט כמו בריא' }, { pts: [4, 4, 3, 2, 1, 1], base: [12, 12, 20, 26, 28, 28], d: 'יורדת' }, { pts: [4, 4, 4, 5, 4, 4], base: [12, 12, 20, 26, 28, 28], d: 'נשארת נמוכה' }], why: 'הבלוטה עצמה פגועה, ולכן גם ACTH מבחוץ לא מוציא ממנה קורטיזול.' },
      ] }),
      stage('מה גרם לזה?', sortGame, { tag: 'addison', buckets: ['יכול לגרום למחלת אדיסון (אי-ספיקה ראשונית)', 'יכול לגרום לאי-ספיקה שניונית'], items: [
        { t: 'מחלה אוטואימונית שפוגעת בקליפה', b: 0, why: 'הסיבה השכיחה לצורה הראשונית.' }, { t: 'שחפת שמגיעה ליותרות הכליה', b: 0, why: 'זיהום שהורס את הבלוטה.' }, { t: 'זיהום מנינגוקוק קשה עם דימום ביותרות הכליה', b: 0, why: 'Neisseria meningitidis. הרס חריף, ולכן עלול להופיע משבר.' },
        { t: 'גידול שהורס את תאי ה-ACTH', b: 1, why: 'התקלה ביותרת המוח.' }, { t: 'הפסקה פתאומית אחרי חודשים של פרדניזון', b: 1, why: 'הציר מדוכא: אין ACTH, והקליפה מנוונת וכמעט לא מייצרת.' },
      ] }),
    ]);
  },
});

/* ---- ציר זמן של הפסקת סטרואידים ---- */
function taperSim(root, spec) {
  const host = cardIn(root); let mode = null, week = 0, timer = null;
  const data = {
    stop: { drug: [20, 0, 0, 0, 0, 0, 0, 0], own: [5, 5, 10, 20, 35, 50, 70, 85] },
    taper: { drug: [20, 15, 11, 8, 5, 3, 1, 0], own: [5, 14, 25, 40, 55, 70, 85, 95] },
  };
  const need = 45;
  function chart() {
    const d = data[mode], W = 320, H = 150, X = k => 26 + (W - 38) * k / 7, Y = v => H - 20 - (H - 34) * v / 130;
    const total = d.drug.map((v, k) => v * 5 + d.own[k]);
    const line = (a, cls) => `<polyline class="${cls}" points="${a.slice(0, week + 1).map((v, k) => X(k) + ',' + Y(v)).join(' ')}"/>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="סך הפעילות הסטרואידלית לאורך זמן"><line x1="26" x2="${W - 12}" y1="${Y(need)}" y2="${Y(need)}" class="ch-ref"/><text x="${W - 12}" y="${Y(need) - 4}" text-anchor="end" class="ch-t">המינימום שהגוף צריך</text>${line(d.drug.map(v => v * 5), 'ch-base')}${line(d.own, 'ch-own')}${line(total, 'ch-line')}<text x="${W - 12}" y="${H - 5}" text-anchor="end" class="ch-t">שבועות</text><text x="26" y="${H - 5}" class="ch-t">שבוע ${week}</text></svg>
      <div class="chleg"><span><i class="k1"></i>סך הכול</span><span><i class="k2"></i>מהתרופה</span><span><i class="k3"></i>ייצור עצמי</span></div>`;
  }
  const seen = new Set();
  function draw() {
    const d = mode && data[mode], tot = d ? d.drug[week] * 5 + d.own[week] : 0;
    host.innerHTML = `<div class="story">דני נוטל מינון גבוה של פרדניזון כבר 5 חודשים. הציר שלו מדוכא: הייצור העצמי כמעט אפס. עכשיו מפסיקים. הריצו את שתי הדרכים.</div>
      <div class="row"><button class="btn grow ${mode === 'stop' ? 'primary' : ''}" data-m="stop">✋ הפסקה בבת אחת</button><button class="btn grow ${mode === 'taper' ? 'primary' : ''}" data-m="taper">📉 הפחתה הדרגתית</button></div>
      ${mode ? `${chart()}<p class="small muted">מודל להמחשה בלבד, ולא תוכנית להפחתת מינון. משך ההתאוששות של הציר משתנה בין מטופלים, ועשוי להימשך שבועות, חודשים ואף יותר.</p><div class="explain ${tot < need ? 'bad' : 'good'}">${tot < need ? '🚨 אין מספיק קורטיזול: חולשה, בחילה, לחץ דם נמוך, היפוגליקמיה. סכנה למשבר אדיסוני.' : '✅ יש מספיק פעילות סטרואידלית בגוף.'}</div>` : '<p class="muted small">בחרו דרך.</p>'}
      ${seen.size === 2 || IS_TEACHER ? '<div class="q2" style="margin-top:12px"></div>' : '<p class="small muted">כדי להמשיך, הריצו את שתי הדרכים עד הסוף.</p>'}`;
    if ((seen.size === 2 || IS_TEACHER) && !host._q) host._q = el('<div></div>');
    if (host._q) { $('.q2', host) && $('.q2', host).appendChild(host._q); if (!host._q.childElementCount) mcq(host._q, { q: 'למה ההפחתה ההדרגתית בטוחה יותר?', tag: 'crisis', options: [opt('היא נותנת לציר זמן להתאושש ולחדש ייצור עצמי, בזמן שהתרופה עדיין מכסה את החסר', true, 'ההתאוששות לוקחת שבועות עד חודשים.'), opt('היא מונעת מהתרופה להצטבר בכבד', false, 'הבעיה אינה הצטברות אלא ציר מדוכא.'), opt('היא גורמת ליותרת המוח להפריש פחות ACTH', false, 'המטרה הפוכה: ש-ACTH יחזור.')], onDone: ok => goBtn(host._q, 'המשך ←', () => spec.onDone(ok ? 100 : 40)) }); }
  }
  function run(m) {
    mode = m; week = 0; clearInterval(timer); draw();
    timer = setInterval(() => { if (!document.body.contains(host)) { clearInterval(timer); return; } week++; if (week >= 7) { week = 7; clearInterval(timer); seen.add(m); } draw(); }, 550);
  }
  draw();
  host.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) run(b.dataset.m); });
}
ACT_KEYS.taperSim = () => '<p class="small"><b>סימולציית הפסקת סטרואידים:</b> בהפסקה בבת אחת סך הפעילות הסטרואידלית נופל מתחת למינימום. בהפחתה הדרגתית הייצור העצמי מתאושש בזמן שהתרופה מכסה.</p>';

registerGame({
  id: 'a_crisis', part: 'A', sec: 'adrenal', icon: '🚨', title: 'משבר אדיסוני והפסקת סטרואידים', desc: 'מריצים את הפסקת הטיפול בשתי דרכים, ומטפלים במשבר.',
  learned: ['סטרואידים מבחוץ מדכאים את הציר, ולכן לא מפסיקים אותם בבת אחת.', 'משבר אדיסוני: לחץ דם נמוך והלם, היפוגליקמיה, אשלגן גבוה, הקאות ובלבול. מסכן חיים.', 'טיפול דחוף: הידרוקורטיזון ונוזלים עם מלח וגלוקוז לווריד.', 'מטופל עם חסר קורטיזול מגדיל מינון בזמן מחלה או ניתוח, ונושא צמיד.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('סימולציה', taperSim, {}),
      stage('בחדר המיון', dxUpdate, { tag: 'crisis', cases: [
        { title: 'נער בן 17 שהגיע במצב קשה', options: ['היפוגליקמיה בלבד', 'משבר אדיסוני', 'משבר תירוטוקסי', 'התייבשות רגילה'], steps: [
          { label: 'קבלה', info: 'חלש מאוד ומבולבל. לחץ דם 80/50.', best: 3, also: [1, 0], why: 'עם מידע ראשוני יש כמה אפשרויות.' },
          { label: 'בדיקות ראשונות', info: 'גלוקוז 48 (נורמה בדגימה אקראית: 70–139). נתרן 128 (נורמה: 135–145). אשלגן 6.1 (נורמה: 3.5–5.1).', best: 1, why: 'היפוגליקמיה <u>לבדה</u> לא מסבירה נתרן נמוך עם אשלגן גבוה. הצירוף מצביע על חסר קורטיזול ואלדוסטרון.' },
          { label: 'מידע נוסף', info: 'חום גבוה, פריחה של נקודות דימום. אובחן זיהום מנינגוקוק.', best: 1, why: 'המנינגוקוק יכול לגרום לדימום בשתי יותרות הכליה, ולכן משבר חריף.' },
        ] },
      ] }),
      stage('סדר הפעולות', orderGame, { tag: 'urgent', hint: 'סדרו את הטיפול במשבר. כשהחשד גבוה, לא מחכים לאישור המעבדה.', steps: ['מזהים חשד למשבר ומנטרים סימנים חיוניים', 'לוקחים דם לקורטיזול, ACTH, אלקטרוליטים וגלוקוז', 'נותנים מיד הידרוקורטיזון, נוזלים עם מלח, וגלוקוז לווריד', 'מטפלים בגורם שהצית, למשל אנטיביוטיקה לזיהום', 'אחרי הייצוב עוברים לטיפול קבוע ומדריכים את המטופל'] }),
      stage('מצאו את הטעות', errorGame, { tag: 'crisis', rounds: [
        { who: 'מטופל עם אדיסון', sentences: ['אני לוקח תחליף סטרואידים כל יום.', 'אני עונד צמיד שמציין את המחלה.', 'כשיש לי חום גבוה, אני מפסיק את התרופה כדי לא להעמיס על הגוף.', 'לפני ניתוח אני מעדכן את הרופאים.'], bad: 2, fix: 'בזמן חום, מחלה או ניתוח <u>מגדילים</u> את המינון לפי הנחיית הרופא.', why: 'בדחק הגוף צריך יותר קורטיזול, והוא לא יכול לייצר אותו.' },
      ] }),
    ]);
  },
});

/* ---- g5_calcium.js ---- */
'use strict';
/* ===== חלק א׳, קטע 5: משק הסידן ויותרת התריס ===== */
registerGame({
  id: 'a_cabal', part: 'A', sec: 'calcium', icon: '⚖️', title: 'שלוש תחנות לסידן', desc: 'סימולטור עצם, כליה ומעי: איך PTH מחזיר את הסידן לטווח.',
  learned: ['PTH מעלה סידן: משחרר מהעצם, שומר בכליה, ובעזרת ויטמין D פעיל מגביר ספיגה במעי.', 'PTH מוריד זרחן, כי הוא מגביר את הפרשתו בשתן.', 'קלציטונין פועל בכיוון ההפוך, והשפעתו באדם קטנה.', 'כאן אין יותרת מוח: תאי הבלוטה רגישים בעצמם לריכוז הסידן בדם.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      { title: 'תיוג המבנים', run: (box, done) => labelStage(box, 'parathyroid', done) },
      stage('סימולטור', loopSim, { sim: 'pth' }),
      stage('ויטמין D: מהשמש למעי', orderGame, { tag: 'calcium', hint: 'סדרו את הדרך של ויטמין D עד לפעולה.', steps: ['העור נחשף לקרינת UVB, או שוויטמין D מגיע מהמזון', 'בכבד הוא עובר שינוי ראשון', 'בכליה, בעידוד PTH, הוא הופך לצורה הפעילה', 'ויטמין D הפעיל גורם לתאי המעי לייצר חלבון שנושא סידן', 'ספיגת הסידן מהמזון אל הדם עולה'] }),
      stage('מה יקרה לכל מדד?', predictTable, { tag: 'calcium', title: 'מזריקים PTH לאדם בריא. מה יקרה בהמשך לכל מדד?', cols: ['שינוי צפוי'], rows: [
        { label: 'סידן בדם', cells: [{ opts: ['עולה', 'יורד', 'לא משתנה'], ok: 0 }] },
        { label: 'זרחן בדם', cells: [{ opts: ['עולה', 'יורד', 'לא משתנה'], ok: 1 }], why: 'הפרשת הזרחן בשתן גדלה.' },
        { label: 'פירוק עצם', cells: [{ opts: ['עולה', 'יורד', 'לא משתנה'], ok: 0 }] },
        { label: 'הפעלת ויטמין D בכליה', cells: [{ opts: ['עולה', 'יורד', 'לא משתנה'], ok: 0 }] },
        { label: 'ספיגת סידן במעי', cells: [{ opts: ['עולה', 'יורד', 'לא משתנה'], ok: 0 }], why: 'בעקיפין, דרך ויטמין D.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_pthpuzzle', part: 'A', sec: 'calcium', icon: '🧩', title: 'חידת PTH וסידן', desc: 'ממקמים כל מטופל בטבלה, ומסבירים את ההבדל בין ראשוני, שניוני ושלישוני.',
  learned: ['ראשוני: PTH גבוה וסידן גבוה.', 'שניוני: PTH גבוה כפיצוי, וסידן נמוך או תקין.', 'שלישוני: אחרי גירוי ממושך הבלוטה אוטונומית, והסידן בדרך כלל גבוה.', 'תת-פעילות: PTH נמוך וסידן נמוך.'],
  teacherNote: 'בספר הרשמי, במילון המונחים, שניוני מתואר גם עם סידן גבוה. הנוסח המקובל: בשניוני הסידן נמוך או תקין.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('ממקמים בטבלה', gridPlace, { tag: 'pth', title: 'מקמו כל מטופל לפי PTH ולפי הסידן.', xTitle: 'PTH', yTitle: 'סידן', x: ['PTH נמוך', 'PTH גבוה'], y: ['סידן גבוה', 'סידן נמוך או תקין'], patients: [
        { t: 'אדנומה באחת מבלוטות יותרת התריס', tag: 'ראשוני', x: 1, y: 0, why: 'האדנומה לא נשמעת לבלם של הסידן.' },
        { t: 'מחלת כליות כרונית: זרחן גבוה, ופחות ויטמין D פעיל', tag: 'שניוני', x: 1, y: 1, why: 'הבלוטות תקינות ומגיבות לבעיה.' },
        { t: 'שנים של מחלת כליות, ועכשיו הבלוטות מפרישות בלי קשר לסידן', tag: 'שלישוני', x: 1, y: 0, why: 'ההפרשה נעשתה עצמאית.' },
        { t: 'כמה ימים אחרי כריתה מלאה של בלוטת התריס: נימול סביב הפה', tag: 'תת-פעילות', x: 0, y: 1, why: 'כנראה נפגעו בלוטות יותרת התריס בניתוח.' },
        { t: 'נטילה מופרזת של ויטמין D', tag: 'סידן גבוה שלא מ-PTH', x: 0, y: 0, why: 'הסידן הגבוה מדכא את הפרשת PTH. כך מבדילים מסיבה בבלוטה.' },
      ] }),
      stage('מה ההבדל?', enoughGame, { tag: 'pth', rounds: [
        { story: 'בבדיקה נמצא PTH גבוה.', vals: { PTH: 180 }, claim: 'זו יתר פעילות <u>ראשונית</u> של יותרת התריס', enough: false, why: 'PTH גבוה מופיע בראשוני, בשניוני ובשלישוני.', follow: { q: 'איזו בדיקה תבדיל בין ראשוני לשניוני?', options: [opt('סידן בדם (ובהמשך תפקודי כליה וויטמין D)', true, 'גבוה: מתאים לראשוני או לשלישוני. נמוך או תקין: מכוון לשניוני.'), opt('TSH', false, 'לא קשור.'), opt('גלוקוז', false, 'לא קשור.')] } },
        { story: 'חולה בדיאליזה שנים רבות.', vals: { PTH: 640, CA: 11.4, PHOS: 6.1, CREA: 6.8 }, claim: 'מתאים ליתר פעילות <u>שלישונית</u>', enough: true, why: 'רקע של מחלת כליות ממושכת, PTH גבוה מאוד, ועכשיו גם סידן גבוה: ההפרשה כבר לא מגיבה למשוב.' },
      ] }),
      stage('מה לא ישתנה?', unchangedGame, { tag: 'pth', rounds: [
        { change: 'לחולה עם <b>היפרפאראתירואידיזם שניוני</b> מחסר ויטמין D נותנים ויטמין D עד לתיקון.', items: [
          { t: 'בלוטות יותרת התריס עצמן תקינות', same: true, why: 'הן רק הגיבו. הבעיה לא הייתה בהן.' }, { t: 'ספיגת הסידן במעי', same: false, why: 'משתפרת.' }, { t: 'רמת PTH', same: false, why: 'יורדת כשאין יותר צורך בפיצוי.' }, { t: 'קצב פירוק העצם', same: false, why: 'יורד עם הירידה ב-PTH.' },
        ] },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_cadis', part: 'A', sec: 'calcium', icon: '⚡', title: 'יותר מדי ופחות מדי סידן', desc: 'למה התכווצויות? למה אבנים? ומה מסכן חיים.',
  learned: ['סידן נמוך מגביר את עוררות העצבים: נימול, טטניה, פרכוסים והפרעות קצב.', 'סידן גבוה מרגיע יתר על המידה: עייפות, חולשה, עצירות, וגם אבנים בכליה.', 'תת-פעילות אחרי ניתוח בצוואר היא מצב שכיח יחסית, והחריף מטופל בסידן לווריד.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('לאיזה צד?', binGame, { tag: 'pth', title: 'מה אופייני ליתר פעילות של יותרת התריס, ומה לתת-פעילות?', buckets: ['יתר פעילות (סידן גבוה)', 'תת-פעילות (סידן נמוך)'], items: [
        { t: 'אבנים בכליות', b: 0, why: 'הרבה סידן מסונן לשתן ושוקע.' }, { t: 'נימול סביב הפה ובאצבעות', b: 1, why: 'עוררות יתר של עצבים.' }, { t: 'עצירות ועייפות', b: 0, why: 'הפעילות העצבית-שרירית מואטת.' },
        { t: 'התכווצויות שרירים (טטניה)', b: 1, why: 'השרירים מגורים מדי.' }, { t: 'שברים ודלדול עצם', b: 0, why: 'PTH מפרק עצם.' }, { t: 'זרחן גבוה בדם', b: 1, why: 'בלי PTH פחות זרחן מופרש בשתן.' },
      ] }),
      stage('למה? שרשראות', chainGame, { tag: 'pth', rounds: [
        { title: 'למה אחרי כריתת בלוטת התריס עלולות להופיע התכווצויות?', chain: ['בניתוח נפגעות או מוסרות בלוטות יותרת התריס', 'רמת PTH יורדת', 'פחות סידן משתחרר ונספג, והסידן בדם יורד', 'תאי עצב ושריר מגורים בקלות רבה מדי', 'נימול והתכווצויות'], blanks: [1, 2, 3], extra: ['רמת PTH עולה', 'הסידן בדם עולה', 'תאי העצב מפסיקים להגיב לגמרי'], why: 'סידן חוץ-תאי מייצב את קרום תא העצב. כשהוא חסר, הקרום "קל להדלקה".' },
        { title: 'למה יתר פעילות גורמת לשברים וגם לאבנים?', chain: ['עודף PTH', 'פעילות מוגברת של תאים מפרקי עצם (אוסטאוקלסטים)', 'סידן יוצא מהעצם לדם, והעצם נחלשת', 'כמות גדולה של סידן מסוננת בכליה', 'חלק מהסידן שוקע בשתן ויוצר אבנים'], blanks: [1, 2, 4], extra: ['פעילות מוגברת של תאים בוני עצם', 'סידן נכנס מהדם לעצם', 'הכליה לא מסננת סידן בכלל'], why: 'אף ש-PTH מגביר ספיגה חוזרת בכליה, העומס המסונן גדול כל כך שיותר סידן מגיע לשתן.' },
      ] }),
      stage('חירום', dxUpdate, { tag: 'urgent', cases: [
        { title: 'אישה בת 50, יום אחרי ניתוח בצוואר', options: ['חרדה אחרי ניתוח', 'היפוקלצמיה', 'היפוגליקמיה', 'משבר תירוטוקסי'], steps: [
          { label: 'תלונה', info: 'אי-שקט ותחושת נימול.', best: 1, also: [0, 2], why: 'אחרי ניתוח בצוואר, נימול צריך להעלות חשד לסידן נמוך.' },
          { label: 'בדיקה', info: 'נימול סביב הפה, התכווצות בכף היד, לחץ דם 94/60.', best: 1, why: 'סימנים של עוררות עצבית-שרירית.' },
          { label: 'מעבדה', info: 'סידן 6.6 (נורמה: 8.5–10.5), זרחן 5.8 (נורמה: 2.5–4.5), PTH 4 (נורמה: 15–65). גלוקוז 96 (נורמה בדגימה אקראית: 70–139).', best: 1, why: 'סידן ו-PTH נמוכים וזרחן גבוה: תת-פעילות יותרת התריס. <b>טיפול:</b> סידן לווריד, ניטור קצב לב, ובהמשך סידן וויטמין D פעיל.' },
        ] },
      ] }),
      stage('מצאו את הטעות', errorGame, { tag: 'pth', rounds: [
        { sentences: ['בתת-פעילות כרונית של יותרת התריס הסידן בדם נמוך.', 'הטיפול כולל סידן וויטמין D פעיל.', 'מכיוון שהזרחן גבוה, מגבירים מאוד את ויטמין D הפעיל כדי להוריד אותו.', 'עוקבים גם אחרי הסידן בשתן.'], bad: 2, fix: 'ויטמין D פעיל מגביר גם את <u>ספיגת הזרחן</u>. להורדת זרחן משתמשים בתזונה דלת זרחן ובסידן שקושר זרחן.', why: 'ויטמין D פועל על שני המינרלים.' },
      ] }),
    ]);
  },
});

/* ---- g6_pancreas.js ---- */
'use strict';
/* ===== חלק א׳, קטע 6: לבלב וסוכרת ===== */
registerGame({
  id: 'a_panc', part: 'A', sec: 'pancreas', icon: '🫀', title: 'לבלב: שתי בלוטות באחת', desc: 'מבנה, איי לנגרהנס, ומי עושה מה בין אינסולין לגלוקגון.',
  learned: ['רוב הלבלב אקסוקריני (מפריש אנזימי עיכול אל חלל התריסריון, שמחובר לסביבה החיצונית), ואיי לנגרהנס אנדוקריניים (מפרישים אל הסביבה הפנימית).', 'בטא: אינסולין. אלפא: גלוקגון. דלתא: סומטוסטטין.', 'אינסולין מוריד סוכר: כניסה לתאים, בניית גליקוגן, שומן וחלבון, ועיכוב ייצור גלוקוז.', 'גלוקגון מעלה סוכר: פירוק גליקוגן וגלוקוניאוגנזה בכבד.'],
  teacherNote: 'מאגר הגליקוגן בשריר אינו משחרר גלוקוז לדם, כי בשריר חסר האנזים הדרוש. הוא משמש את השריר עצמו. גלוקגון פועל בעיקר על הכבד.',
  mount(root, ctx) {
    runStages(root, ctx, [
      { title: 'תיוג המבנים', run: (box, done) => labelStage(box, 'pancreas', done) },
      stage('אינסולין או גלוקגון?', sortGame, { tag: 'pancreas', buckets: ['אינסולין', 'גלוקגון'], items: [
        { t: 'מכניס גלוקוז לתאי שריר ושומן', b: 0, why: 'מזיז נשאי גלוקוז לקרום.' }, { t: 'מפרק גליקוגן בכבד ומשחרר גלוקוז לדם', b: 1, why: 'גליקוגנוליזה.' }, { t: 'מעודד בניית גליקוגן', b: 0, why: 'אגירה אחרי ארוחה.' },
        { t: 'מופרש בעיקר בין ארוחות ובזמן מאמץ', b: 1, why: 'כשהסוכר נוטה לרדת.' }, { t: 'מעודד אגירת שומן ובניית חלבון', b: 0, why: 'הורמון בונה.' }, { t: 'מגביר ייצור גלוקוז חדש מחומצות אמינו', b: 1, why: 'גלוקוניאוגנזה.' },
        { t: 'מעכב פירוק שומן', b: 0, why: 'לכן כשהוא חסר, שומן מתפרק ונוצרים גופי קטו.' },
      ] }),
      quizStage('נקודות חשובות', [
        Q('איזה איבר קולט גלוקוז <b>בלי</b> להזדקק לאינסולין?', 'המוח', 'המוח תלוי בגלוקוז, ולכן היפוגליקמיה פוגעת בו מהר.', [['שריר במנוחה', 'שריר במנוחה תלוי באינסולין. בזמן פעילות הוא קולט גם בלעדיו.'], ['רקמת השומן', 'תלויה באינסולין.']], 'pancreas'),
        Q('מה עושה סומטוסטטין בלבלב?', 'מעכב את הפרשת האינסולין והגלוקגון', 'מעין "ווסת עוצמה" מקומי.', [['מעלה סוכר ישירות', 'זה לא תפקידו.'], ['מפעיל אנזימי עיכול', 'הוא מעכב הפרשות.']], 'pancreas'),
      ]),
    ]);
  },
});

registerGame({
  id: 'a_metab', part: 'A', sec: 'pancreas', icon: '🔥', title: 'מאיפה מגיע הסוכר?', desc: 'גליקוגנוליזה, גלוקוניאוגנזה, קטוגנזה, וההורמונים שנוגדים אינסולין.',
  learned: ['גליקוגנוליזה: פירוק גליקוגן. גלוקוניאוגנזה: ייצור גלוקוז ממקורות שאינם פחמימה. גליקוגנזה: בניית גליקוגן.', 'קטוגנזה: ייצור גופי קטו משומן, כשחסר אינסולין או בצום ממושך.', 'גלוקגון, אדרנלין, קורטיזול ו-GH מעלים את רמת הגלוקוז בדם. רק אינסולין מוריד אותה.', 'לכן קושינג ואקרומגליה עלולים לגרום לסוכרת.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('הגדרות במעשה', binGame, { tag: 'metab', title: 'איזה תהליך מתואר?', buckets: ['גליקוגנוליזה', 'גלוקוניאוגנזה', 'גליקוגנזה', 'קטוגנזה'], items: [
        { t: 'אחרי ארוחה הכבד מחבר מולקולות גלוקוז למאגר', b: 2, why: 'בניית גליקוגן.' }, { t: 'כמה שעות אחרי ארוחה הכבד מפרק את המאגר ומשחרר סוכר', b: 0, why: 'פירוק גליקוגן.' }, { t: 'בצום ארוך הכבד בונה גלוקוז מחומצות אמינו ומגליצרול', b: 1, why: '"ייצור מחדש" של גלוקוז.' },
        { t: 'כשאין אינסולין, הכבד הופך חומצות שומן לחומרים שמשמשים כדלק, ורובם חומציים', b: 3, why: 'גופי קטו: שתי חומצות, ואצטון, שאינו חומצה ונפלט בנשיפה.' },
      ] }),
      stage('ציר הזמן של הצום', orderGame, { tag: 'metab', hint: 'אכלתם ארוחה ואז לא אוכלים שלושה ימים. סדרו את מה שקורה.', steps: ['אינסולין גבוה: תאים קולטים גלוקוז ובונים גליקוגן', 'הסוכר חוזר לטווח, ואינסולין יורד', 'גלוקגון עולה, והכבד מפרק גליקוגן', 'מאגר הגליקוגן בכבד מתדלדל, וגלוקוניאוגנזה נעשית המקור העיקרי', 'פירוק שומן וייצור גופי קטו גדלים, והמוח מתחיל להשתמש גם בהם'] }),
      stage('מי מעלה ומי מוריד?', unchangedGame, { tag: 'metab', rounds: [
        { change: 'אדם בריא נמצא ב<b>מצב דחק חריף</b>: אדרנלין וקורטיזול עולים.', items: [
          { t: 'מספר תאי בטא בלבלב', same: true, why: 'דחק קצר לא משנה את מספר התאים.' }, { t: 'פירוק הגליקוגן בכבד', same: false, why: 'עולה בהשפעת אדרנלין.' }, { t: 'ייצור גלוקוז בכבד', same: false, why: 'קורטיזול מגביר גלוקוניאוגנזה.' }, { t: 'רמת הסוכר בדם', same: false, why: 'נוטה לעלות.' }, { t: 'המבנה של הקולטן לאינסולין', same: true, why: 'לא משתנה.' },
        ] },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_sugarlab', part: 'A', sec: 'pancreas', icon: '🧪', title: 'מעבדת הסוכר', desc: 'גלוקוז, אינסולין וגלוקגון בגרף חי. חוקרים, מנבאים, משווים ומאבחנים.',
  learned: ['אצל בריא הסוכר עולה אחרי ארוחה וחוזר לטווח בתוך כשעתיים.', 'בסוג 1 אין אינסולין. בסוג 2 מוקדם יש הרבה אינסולין והתאים לא מגיבים.', 'פעילות גופנית מכניסה גלוקוז לשריר ומשפרת רגישות.', 'עודף אינסולין בלי אוכל גורם להיפוגליקמיה.'],
  teacherNote: 'מודל איכותי ומפושט להמחשה. הערכים אינם נתוני מטופל. ארבעה מצבים: חקירה חופשית, ניבוי, השוואה, "מי המטופל". הציון ניתן על משימות הניבוי והזיהוי. תלמידים שרוצים לחקור יכולים להישאר בלשונית "חוקרים" כמה שירצו.',
  mount(root, ctx) { runStages(root, ctx, sugarStages()); },
});

registerGame({
  id: 'a_dmtypes', part: 'A', sec: 'pancreas', icon: '🧬', title: 'ארבעה מצבים של סוכר גבוה', desc: 'סוג 1, סוג 2, היריון וטרום-סוכרת: אותו סוכר, סיפור אחר.',
  learned: ['סוג 1: הרס אוטואימוני של תאי בטא, ותלות באינסולין.', 'סוג 2: תנגודת לאינסולין, ובהמשך שחיקה של תאי בטא. גם עם אינסולין זה נשאר סוג 2.', 'היריון: הורמוני השליה יוצרים תנגודת. העובר מקבל הרבה סוכר ומפריש הרבה אינסולין.', 'טרום-סוכרת היא חלון להתערבות.'],
  teacherNote: 'בתוכנית ובספר כתוב שסוג 2 מתקדם "הופך" לסוג 1. תוקן: סוג 2 שנזקק לאינסולין נשאר סוג 2, כי אין כאן הרס אוטואימוני.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('בלי אינסולין: בונים את השרשרת', chainGame, { tag: 'dm', rounds: [
        { title: 'למה בסוכרת סוג 1 יש שתן מרובה וצמא?', chain: ['תאי בטא נהרסים ואין אינסולין', 'תאי שריר ושומן קולטים מעט, הכבד משחרר יותר, והגלוקוז בדם עולה', 'הסוכר עובר את סף הכליה', 'גלוקוז נשאר בתסנין ומושך איתו מים', 'נפח השתן גדל', 'הגוף מאבד מים, ומופיע צמא'], blanks: [2, 3, 5], extra: ['הכליה סופגת את כל הגלוקוז חזרה', 'מים עוברים מהתסנין לדם בעודף', 'נוצרת בצקת ונעלם הצמא'], why: 'זה נקרא שִׁתּוּן אוסמוטי: מומס בשתן "מחזיק" מים.' },
        { title: 'ולמה ירידה במשקל ורעב?', chain: ['אין אינסולין', 'תאי שריר ושומן קולטים מעט גלוקוז, אף שיש ממנו הרבה בדם', 'מתפתחים רעב ואכילה מרובה', 'הגוף מפרק שומן וחלבון לאנרגיה', 'גלוקוז (קלוריות) הולך לאיבוד גם בשתן', 'ירידה במשקל'], blanks: [1, 3, 4], extra: ['התאים מקבלים עודף גלוקוז', 'הגוף בונה שומן וחלבון', 'כל הגלוקוז נאגר בכבד'], why: '"רעב בתוך שפע".' },
      ] }),
      stage('מי שייך למי?', predictTable, { tag: 'dm', title: 'השוו בין סוג 1 לסוג 2 בתחילתו.', cols: ['סוג 1', 'סוג 2 (בתחילתו)'], rows: [
        { label: 'הבעיה העיקרית', cells: [{ opts: ['אין אינסולין', 'תנגודת לאינסולין'], ok: 0 }, { opts: ['אין אינסולין', 'תנגודת לאינסולין'], ok: 1 }] },
        { label: 'אינסולין בדם', cells: [{ opts: ['נמוך מאוד', 'גבוה'], ok: 0 }, { opts: ['נמוך מאוד', 'גבוה'], ok: 1 }], why: 'בסוג 2 הלבלב מפצה בהפרשת יתר.' },
        { label: 'C-peptide', cells: [{ opts: ['נמוך מאוד', 'תקין או גבוה'], ok: 0 }, { opts: ['נמוך מאוד', 'תקין או גבוה'], ok: 1 }] },
        { label: 'התחלה', cells: [{ opts: ['מהירה', 'איטית'], ok: 0 }, { opts: ['מהירה', 'איטית'], ok: 1 }] },
        { label: 'מבנה גוף טיפוסי', cells: [{ opts: ['לעתים קרובות ירידה במשקל', 'לעתים קרובות עודף משקל'], ok: 0 }, { opts: ['לעתים קרובות ירידה במשקל', 'לעתים קרובות עודף משקל'], ok: 1 }] },
        { label: 'DKA', cells: [{ opts: ['שכיחה יותר', 'נדירה יחסית'], ok: 0 }, { opts: ['שכיחה יותר', 'נדירה יחסית'], ok: 1 }], why: 'מעט אינסולין מספיק כדי לעצור פירוק שומן מופרז.' },
      ] }),
      stage('חסימה והצלה: תנגודת', rescueGame, { tag: 'dm', rounds: [
        { story: 'אישה עם סוכרת סוג 2 בתחילתה: <b>אינסולין גבוה וסוכר גבוה</b>.', path: ['תאי בטא מפרישים אינסולין', 'אינסולין נקשר לקולטן בתא השריר', 'אות עובר בתוך התא', 'נשאי גלוקוז עוברים לקרום', 'גלוקוז נכנס לתא'], block: 2, q: 'מה ישפר את כניסת הגלוקוז <u>דרך שיפור התגובה של התאים</u>?', options: [
          { t: 'פעילות גופנית קבועה וירידה במשקל', ok: true, at: 3, why: 'שריר פעיל מעביר נשאים לקרום גם בלי להסתמך על אותו אות, והרגישות לאינסולין משתפרת.' }, { t: 'רק להזריק עוד ועוד אינסולין', ok: false, at: 0, why: 'כבר יש הרבה אינסולין. תוספת אינסולין לא מתקנת את התנגודת עצמה, גם אם היא יכולה לשפר את איזון הגלוקוז.' }, { t: 'לשתות יותר מים', ok: false, why: 'לא משפיע על כניסת הגלוקוז.' }], lesson: 'כשהתקלה בתגובה של התא, הפתרון הטוב ביותר משפר את התגובה.' },
        { story: 'ילד עם סוכרת סוג 1: <b>כמעט אין אינסולין</b>.', path: ['תאי בטא מפרישים אינסולין', 'אינסולין נקשר לקולטן בתא השריר', 'אות עובר בתוך התא', 'נשאי גלוקוז עוברים לקרום', 'גלוקוז נכנס לתא'], block: 0, options: [
          { t: 'אינסולין בזריקה או במשאבה', ok: true, at: 1, why: 'ההורמון החסר מגיע מבחוץ, וכל השאר תקין.' }, { t: 'רק פעילות גופנית', ok: false, why: 'פעילות לא מחליפה אינסולין, ובלעדיו היא אף מסוכנת.' }, { t: 'אינסולין בכדור', ok: false, why: 'אינסולין הוא חלבון, ומתפרק בעיכול.' }] },
      ] }),
      stage('בהיריון', chainGame, { tag: 'dm', rounds: [
        { title: 'למה תינוק לאם עם סוכרת היריון לא מאוזנת נולד גדול, ועלול לסבול מסוכר נמוך אחרי הלידה?', chain: ['הורמוני השליה יוצרים תנגודת לאינסולין אצל האם', 'הסוכר בדם האם עולה', 'הגלוקוז עובר את השליה אל העובר', 'לבלב העובר מפריש הרבה אינסולין', 'האינסולין פועל כהורמון בונה, והעובר גדל מאוד', 'בלידה אספקת הסוכר נפסקת, אבל האינסולין עדיין גבוה: היפוגליקמיה'], blanks: [2, 3, 5], extra: ['האינסולין של האם עובר את השליה אל העובר', 'לבלב העובר מפסיק להפריש אינסולין', 'בלידה הסוכר של היילוד עולה בחדות'], why: 'גלוקוז עובר את השליה. האינסולין של האם לא עובר.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_dmdx', part: 'A', sec: 'pancreas', icon: '📈', title: 'מאבחנים סוכרת', desc: 'קריאת עקומות העמסה, HbA1c, ומתי צריך בדיקה חוזרת.',
  learned: ['צום: מתחת ל-100 תקין, 100–125 טרום-סוכרת, 126 ומעלה סוכרת.', 'שעתיים אחרי העמסה: מתחת ל-140 תקין, 140–199 טרום-סוכרת, 200 ומעלה סוכרת.', 'HbA1c: מתחת ל-5.7% תקין, 5.7–6.4% טרום-סוכרת, 6.5% ומעלה סוכרת.', 'כשאין היפרגליקמיה חד-משמעית נדרשות שתי תוצאות חריגות: משתי בדיקות שונות מאותה דגימה (למשל גלוקוז בצום ו-HbA1c), או מאותה בדיקה בשני מועדים.'],
  teacherNote: 'הערכים לפי המקובל היום (ADA). בספר הרשמי מופיעים ספים לא אחידים לצום (100–120, מעל 120, מעל 126), וטווח HbA1c תקין 4%–5.5%. בסוכרת היריון הספים אחרים, ומופיעים בכרטיס המחלה: שיטה דו-שלבית (50 גרם, ואז 100 גרם לפי Carpenter–Coustan), לפי ADA 2026. הספר הרשמי מתאר את אותו מבנה (סף סקר 140, ושני ערכים חריגים), אבל מציין גם צום מעל 120.',
  mount(root, ctx) {
    root.insertAdjacentHTML('beforeend', '<details class="explain" style="margin-bottom:12px"><summary>📘 בספר כתובים ערכים אחרים?</summary><p class="small">כאן מופיעים הספים המקובלים היום. בספר הרשמי מופיעים ספים לא אחידים לגלוקוז בצום (100–120, מעל 120, מעל 126), וטווח HbA1c תקין של 4%–5.5%. כאן: צום 126 ומעלה הוא בטווח הסוכרת, ו-HbA1c תקין הוא מתחת ל-5.7%. בסוכרת היריון הספים שונים, והם מופיעים בכרטיס המחלה "סוכרת היריון".</p></details>');
    runStages(root, ctx, [
      stage('מיון תוצאות', binGame, { tag: 'dmdx', title: 'איך מסווגים כל תוצאה (אדם שאינו בהיריון)?', buckets: ['תקין', 'טרום-סוכרת', 'בטווח הסוכרת'], items: [
        { t: 'צום 94', b: 0, why: 'מתחת ל-100.' }, { t: 'צום 112', b: 1, why: 'בין 100 ל-125.' }, { t: 'צום 131', b: 2, why: '126 ומעלה.' }, { t: 'שעתיים אחרי העמסה 128', b: 0, why: 'מתחת ל-140.' }, { t: 'שעתיים אחרי העמסה 176', b: 1, why: 'בין 140 ל-199.' }, { t: 'שעתיים אחרי העמסה 238', b: 2, why: '200 ומעלה.' }, { t: 'HbA1c 5.4%', b: 0, why: 'מתחת ל-5.7%.' }, { t: 'HbA1c 6.1%', b: 1, why: 'בין 5.7% ל-6.4%.' }, { t: 'HbA1c 7.9%', b: 2, why: '6.5% ומעלה.' },
      ] }),
      stage('עקומות העמסה', curveGame, { tag: 'dmdx', rounds: [
        { q: 'איזו עקומה מתאימה ל<b>טרום-סוכרת</b>?', legend: 'העמסת 75 גרם. ציר הזמן: צום, חצי שעה, שעה, שעה וחצי, שעתיים. הקו המקווקו: 140.', yMin: 60, yMax: 320, yLabel: 'גלוקוז', ref: 140, ok: 1, curves: [
          { pts: [88, 142, 132, 112, 96], d: 'עלייה קטנה וחזרה לצום' }, { pts: [108, 172, 190, 178, 164], d: 'בשעתיים בין 140 ל-199' }, { pts: [168, 248, 292, 284, 262], d: 'גבוהה מאוד ונשארת' }], why: 'ערך השעתיים, בין 140 ל-199, קובע טרום-סוכרת.' },
        { q: 'ואיזו מתאימה ל<b>אדם בריא</b>?', yMin: 60, yMax: 320, yLabel: 'גלוקוז', ref: 140, ok: 0, curves: [
          { pts: [86, 140, 128, 108, 94], d: 'חזרה לטווח' }, { pts: [86, 90, 88, 86, 87], d: 'כמעט אין עלייה, קו שטוח' }, { pts: [112, 180, 196, 170, 150], d: 'חזרה חלקית' }], why: 'אצל בריא יש עלייה מתונה, ואינסולין מחזיר את הסוכר לטווח בתוך שעתיים.' },
      ] }),
      stage('האם זה מספיק?', enoughGame, { tag: 'dmdx', rounds: [
        { story: 'גבר בן 50 בלי תלונות. בדיקה שגרתית ראשונה:', vals: { GLU: 131 }, claim: 'אפשר לקבוע שיש לו סוכרת', enough: false, why: 'בלי תסמינים אופייניים, תוצאה חריגה אחת צריכה אישור.', follow: { q: 'מה עושים?', options: [opt('בדיקה חוזרת (צום או HbA1c)', true, 'שתי תוצאות בטווח הסוכרת מאשרות. אפשר גם שתי בדיקות שונות מאותה דגימה, ולא רק בדיקה במועד נוסף.'), opt('מתחילים מיד אינסולין', false, 'לפני אבחנה לא מטפלים באינסולין.'), opt('מחכים 10 שנים', false, 'צריך לברר עכשיו.')] } },
        { story: 'ילדה בת 9 שותה ומשתינה המון, ירדה 4 ק"ג בשבועיים. בדיקה אקראית:', vals: { GLUR: 412 }, claim: 'יש לה סוכרת, וצריך לטפל בדחיפות', enough: true, why: 'תסמינים אופייניים עם סוכר גבוה מאוד מספיקים. לא מחכים לבדיקה חוזרת, ובודקים מיד קטונים וחומציות.' },
        { story: 'אישה עם אנמיה שזה עתה קיבלה עירוי דם.', vals: { A1C: 5.2 }, claim: 'ה-HbA1c תקין, ולכן לא הייתה לה בעיית סוכר בחודשים האחרונים', enough: false, why: 'HbA1c תלוי באורך חיי תאי הדם האדומים. עירוי דם או אנמיה משפיעים עליו, ואז הוא לא מהימן.', follow: { q: 'על מה נסתמך?', options: [opt('מדידות גלוקוז בדם (צום או העמסה)', true, 'הן לא תלויות בגיל תאי הדם.'), opt('עוד HbA1c מחר', false, 'אותה בעיה.'), opt('בדיקת TSH', false, 'לא קשור.')] } },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_dmcomp', part: 'A', sec: 'pancreas', icon: '🚨', title: 'סיבוכים: מידיים ומאוחרים', desc: 'היפוגליקמיה מול קטואצידוזיס, כלי דם קטנים מול גדולים, ומניעה.',
  learned: ['היפוגליקמיה מופיעה מהר: הזעה, רעד, רעב, בלבול. בהכרה ויכולת בליעה בטוחה: סוכר מהיר. מחוסר הכרה: לא נותנים בפה, אלא גלוקגון או גלוקוז לווריד.', 'DKA: חסר אינסולין, גופי קטו, חמצת, נשימת קוסמאול, ריח אצטון והתייבשות.', 'כלי דם קטנים: רשתית, כליה, עצבים. גדולים: לב, מוח, גפיים.', 'איזון טוב מקטין את הסיכון לסיבוכים.'],
  teacherNote: 'בספר ובתוכנית מופיעה המלצה לאכול דל פחמימות אחרי הזרקת אינסולין. זה מסוכן: אחרי אינסולין צריך לאכול ארוחה שמתאימה למנה. כך זה מנוסח בכלי.',
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('מי זה מי?', binGame, { tag: 'dmcomp', title: 'היפוגליקמיה או קטואצידוזיס?', buckets: ['היפוגליקמיה', 'קטואצידוזיס (DKA)'], items: [
        { t: 'מתפתחת בתוך דקות', b: 0, why: 'ירידת סוכר היא מהירה.' }, { t: 'מתפתחת בתוך שעות עד ימים', b: 1, why: 'הצטברות הדרגתית של קטונים.' }, { t: 'הזעה קרה ורעד', b: 0, why: 'שחרור אדרנלין.' }, { t: 'נשימה עמוקה ומהירה', b: 1, why: 'קוסמאול: הגוף מנסה לפלוט CO₂ ולהקטין חומציות.' },
        { t: 'ריח פירותי של אצטון בנשיפה', b: 1, why: 'אצטון הוא אחד מגופי הקטו.' }, { t: 'דילוג על ארוחה אחרי הזרקת אינסולין', b: 0, why: 'יש אינסולין ואין סוכר שמגיע.' }, { t: 'הפסקת הזרקות האינסולין בזמן מחלה', b: 1, why: 'בלי אינסולין, פירוק שומן יוצא משליטה.' }, { t: 'מאמץ ממושך בלי תוספת אוכל', b: 0, why: 'השריר צורך הרבה גלוקוז.' },
      ] }),
      stage('בשטח', dxUpdate, { tag: 'urgent', cases: [
        { title: 'חבר לכיתה עם סוכרת מתנהג מוזר בשיעור ספורט', options: ['עייפות רגילה', 'היפוגליקמיה', 'קטואצידוזיס', 'התקף חרדה'], steps: [
          { label: 'מה רואים', info: 'חיוור, מזיע, רועד, עונה לאט.', best: 1, also: [3], why: 'אצל אדם עם סוכרת, בזמן מאמץ, התמונה הזו היא היפוגליקמיה עד שיוכח אחרת.' },
          { label: 'מד סוכר', info: '48 מ"ג/ד"ל (נורמה: 70–139). הוא בהכרה ויכול לבלוע בבטחה.', best: 1, why: '<b>נותנים מיד סוכר מהיר</b> (למשל מיץ או טבליות גלוקוז, כ-15 גרם), בודקים שוב אחרי כ-15 דקות (אם הסוכר עדיין נמוך, נותנים שוב), ואחרי השיפור אוכלים. מזמינים מבוגר. אילו איבד הכרה: לא נותנים כלום בפה, מזעיקים עזרה, וגלוקגון אם יש מי שהוכשר.' },
        ] },
      ] }),
      stage('מפת הנזק', bodyMap, { title: 'חקרו איפה סוכר גבוה לאורך שנים פוגע, ואיך עוקבים.', spots: [
        { n: 'רשתית העין (כלי דם קטנים)', ic: '👁️', x: 50, y: 7, html: '<p><b>רטינופתיה:</b> חסימות ודליפות, צמיחת כלי דם חדשים ושבירים, ואפילו עיוורון.</p><p><b>מעקב:</b> בדיקת עיניים קבועה, לרוב פעם בשנה. הרופא קובע את התדירות (לעתים פעם בשנתיים כשאין פגיעה והסוכר מאוזן).</p>' },
        { n: 'כליה (כלי דם קטנים)', ic: '🫘', x: 40, y: 47, html: '<p><b>נפרופתיה:</b> נזק לגלומרולוסים, חלבון (אלבומין) בשתן, ובהמשך אי-ספיקה ודיאליזה.</p><p><b>מעקב:</b> אלבומין בשתן ותפקודי כליה.</p>' },
        { n: 'עצבים', ic: '⚡', x: 38, y: 78, html: '<p><b>נוירופתיה:</b> נימול, כאב או איבוד תחושה, בעיקר בכפות הרגליים.</p><p><b>רגל סוכרתית:</b> פצע שלא מרגישים, עם אספקת דם לקויה וזיהום.</p>' },
        { n: 'לב (כלי דם גדולים)', ic: '❤️', x: 58, y: 29, html: '<p><b>טרשת בעורקים הכליליים:</b> אנגינה ואוטם. הסיכון גבוה פי כמה.</p>' },
        { n: 'מוח (כלי דם גדולים)', ic: '🧠', x: 61, y: 11, html: '<p><b>שבץ מוחי.</b></p>' },
        { n: 'רגליים (כלי דם גדולים וקטנים)', ic: '🦶', x: 62, y: 92, html: '<p>מחלת כלי דם היקפיים. יחד עם נוירופתיה וזיהום עלולה להוביל לקטיעה.</p><p><b>מניעה:</b> בדיקה יומית של כפות הרגליים, היגיינה ונעליים מתאימות.</p>' },
      ] }),
      stage('מניעה: ראשונית או שניונית?', sortGame, { tag: 'dmcomp', buckets: ['מניעה ראשונית (לפני שיש מחלה)', 'מניעה שניונית (כשכבר יש מחלה)'], items: [
        { t: 'ילד עם עודף משקל מתחיל לשחק כדורסל פעמיים בשבוע', b: 0, why: 'מקטין את הסיכון להופעת המחלה.' }, { t: 'חולה סוכרת בודק כל ערב את כפות הרגליים', b: 1, why: 'מונע סיבוך אצל מי שכבר חולה.' }, { t: 'חולה סוכרת מאזן את לחץ הדם והשומנים', b: 1, why: 'מקטין נזק לכלי הדם.' }, { t: 'אדם עם טרום-סוכרת יורד במשקל ומשנה תזונה', b: 0, why: 'מפחית את הסיכון למעבר לסוכרת, או דוחה אותו.' }, { t: 'בדיקת עיניים שנתית למטופל עם סוכרת', b: 1, why: 'גילוי מוקדם של רטינופתיה.' },
      ] }),
    ]);
  },
});

registerGame({
  id: 'a_polyuria', part: 'A', sec: 'pancreas', icon: '🚰', title: 'שלושה מטופלים, אותו תסמין', desc: 'כולם משתינים המון. בוחרים בדיקות בחסכנות ומגלים למה אצל כל אחד.',
  learned: ['ריבוי שתן יכול לנבוע מגלוקוז בשתן, מחסר בפעולת ADH, או מסידן גבוה.', 'גלוקוז בשתן מצביע על שִׁתּוּן אוסמוטי מסוכר גבוה.', 'בתפלת השתן השתן מדולל מאוד ואין בו גלוקוז.', 'סידן גבוה מפריע לכליה לרכז שתן.'],
  mount(root, ctx) {
    runStages(root, ctx, [
      stage('חקירה', sameSymptom, { tag: 'polyuria', par: 7, intro: 'שלושה אנשים הגיעו למרפאה באותו שבוע עם אותה תלונה: <b>"אני משתין/ה כל הזמן ושותה בלי סוף"</b>. לכל אחד סיבה אחרת.', tests: [
        { k: 'glu', n: 'גלוקוז בדם' }, { k: 'dip', n: 'סטיק שתן' }, { k: 'uosm', n: 'אוסמולריות שתן' }, { k: 'na', n: 'נתרן' }, { k: 'ca', n: 'סידן ו-PTH' }, { k: 'adh', n: 'תבחין ADH' }, { k: 'tsh', n: 'TSH' },
      ], patients: [
        { name: 'אורי', age: 'בן 14', story: 'ירד במשקל בחודש האחרון, רעב ועייף.', dx: 0, results: { glu: '<b>386</b> מ"ג/ד"ל (דגימה אקראית, נורמה: 70–139)', dip: 'גלוקוז +++, קטונים ++', uosm: '620 mOsm/L (נורמה: 300–900): גבוהה יחסית לשתן כל כך רב (בגלל הגלוקוז)', na: '134 mEq/L (נורמה: 135–145)', ca: 'סידן 9.6 (נורמה: 8.5–10.5), PTH 38 (נורמה: 15–65)', adh: 'אין צורך: השתן מכיל הרבה מומסים', tsh: '2.0 (נורמה: 0.27–4.2)' }, why: 'גלוקוז גבוה בדם ובשתן: שִׁתּוּן אוסמוטי. הירידה במשקל והקטונים מתאימים לסוג 1.' },
        { name: 'תמר', age: 'בת 33', story: 'לפני חודש עברה חבלת ראש בתאונה. מעדיפה מים קרים, קמה כל שעה בלילה.', dx: 1, results: { glu: '92 מ"ג/ד"ל (נורמה: 70–139)', dip: 'ללא גלוקוז. שתן שקוף כמו מים', uosm: '<b>95</b> mOsm/L (נורמה: 300–900): מדולל מאוד', na: '<b>147</b> mEq/L (נורמה: 135–145)', ca: 'סידן 9.4 (נורמה: 8.5–10.5), PTH 35 (נורמה: 15–65)', adh: 'אחרי מתן ADH האוסמולריות עלתה ל-<b>560</b> mOsm/L (נורמה: 300–900)', tsh: '1.6 (נורמה: 0.27–4.2)' }, why: 'שתן מדולל מאוד, בלי גלוקוז, והתרכזות אחרי ADH: תפלת השתן מרכזית.' },
        { name: 'יוסף', age: 'בן 61', story: 'עצירות, עייפות, ולפני שנה הייתה לו אבן בכליה.', dx: 2, results: { glu: '98 מ"ג/ד"ל (נורמה: 70–139)', dip: 'ללא גלוקוז', uosm: '240 mOsm/L (נורמה: 300–900): נמוכה מהצפוי', na: '141 mEq/L (נורמה: 135–145)', ca: 'סידן <b>12.1</b> (נורמה: 8.5–10.5), PTH <b>168</b> (נורמה: 15–65)', adh: 'שיפור קטן בלבד', tsh: '2.4 (נורמה: 0.27–4.2)' }, why: 'סידן ו-PTH גבוהים: יתר פעילות ראשונית של יותרת התריס. סידן גבוה מקשה על הכליה לרכז שתן.' },
      ], options: ['סוכרת (שִׁתּוּן אוסמוטי מגלוקוז)', 'תפלת השתן מרכזית', 'סידן גבוה מיתר פעילות יותרת התריס', 'תפלת השתן כלייתית', 'יתר פעילות בלוטת התריס'], table: '<table class="cmp small"><thead><tr><th></th><th>סוכרת</th><th>תפלת השתן</th><th>סידן גבוה</th></tr></thead><tbody><tr><th>גלוקוז בשתן</th><td>יש</td><td>אין</td><td>אין</td></tr><tr><th>ריכוז השתן</th><td>גבוה יחסית</td><td>נמוך מאוד</td><td>נמוך</td></tr><tr><th>בדיקה מכריעה</th><td>גלוקוז בדם</td><td>תבחין ADH</td><td>סידן ו-PTH</td></tr></tbody></table>' }),
      stage('למה כל אחד משתין הרבה?', chainGame, { tag: 'polyuria', rounds: [
        { title: 'סוכרת לא מאוזנת', chain: ['חסר בפעולת אינסולין', 'הגלוקוז בדם עולה מעל סף הכליה', 'גלוקוז נשאר בנוזל שבצינוריות', 'הגלוקוז מושך ומחזיק מים', 'נפח השתן גדל'], blanks: [1, 3], extra: ['הפרשת ADH נפסקת', 'הכליה מפסיקה לסנן'], why: 'זהו שִׁתּוּן אוסמוטי: השתן מרובה ויש בו גלוקוז.' },
        { title: 'תפלת השתן מרכזית', chain: ['פגיעה בהפרשת ADH', 'בצינור המאסף אין מספיק תעלות מים בקרום', 'מים לא נספגים בחזרה לדם', 'שתן רב ומדולל', 'אוסמולריות הדם עולה והאדם צמא'], blanks: [1, 3], extra: ['גלוקוז מופיע בשתן', 'שתן מועט ומרוכז'], why: 'בלי ADH הצינור המאסף כמעט אטום למים.' },
        { title: 'סידן גבוה', chain: ['יתר PTH', 'הסידן בדם עולה', 'הסידן פוגע בתגובת הכליה ל-ADH', 'ספיגת המים בחזרה פוחתת', 'ריבוי שתן וצמא'], blanks: [2, 3], extra: ['הסידן מגביר הפרשת אינסולין', 'ספיגת המים בחזרה גדלה'], why: 'סידן גבוה גורם לתנגודת חלקית של הכליה ל-ADH.' },
      ] }),
    ]);
  },
});

/* ---- ddx.js ---- */
'use strict';
/* ===== אבחנה מבדלת: אבחנה, ראיות תומכות, נימוק במילים (בשיטה של תרגיל הקושינג) ===== */
function ddxGame(root, spec) {
  const host = cardIn(root); const order = shuffle(spec.cases.map((_, i) => i)), optOrder = shuffle(Object.keys(spec.options));
  let i = 0; const scores = [];
  function draw() {
    if (i >= order.length) { spec.onDone(mean(scores)); return; }
    const c = spec.cases[order[i]]; let dx = IS_TEACHER ? c.dx : null, done = false, text = ''; const ev = new Set();
    if (IS_TEACHER) c.evidence.forEach((x, k) => { if (x.ok) ev.add(k); });
    const evOrder = shuffle(c.evidence.map((_, k) => k));
    const img = (n, cap) => n && IMG[n] ? `<figure class="ddxfig"><img class="zoomable" src="${IMG[n]}" alt="${cap || ''}" loading="lazy"><figcaption class="small muted">${cap || ''} · להמחשה · לחיצה להגדלה</figcaption></figure>` : '';
    function render() {
      host.innerHTML = `${roundHead(i, order.length)}<h3 style="margin:0">${c.name}</h3><p>${c.story}</p>${img(c.img, c.imgCap)}
        <div class="q">🧪 בדיקות</div>${c.labsHTML || labMini(c.vals, c.sex)}${c.report || c.img2 ? `<div class="slip"><b>🩻 הדמיה</b>${c.report ? `<div>${c.report}</div>` : ''}${img(c.img2, 'תמונת הדמיה להמחשה. הדוח הכתוב הוא הקובע')}</div>` : ''}
        <div class="q" style="margin-top:12px">1. מה האבחנה?</div><div class="col">${optOrder.map(k => `<button type="button" class="opt ${dx === k ? 'sel' : ''} ${done && k === c.dx ? 'ok' : ''} ${done && dx === k && k !== c.dx ? 'no' : ''} ${IS_TEACHER && k === c.dx ? 't-ok' : ''}" data-dx="${k}" ${done ? 'disabled' : ''}><span>${spec.options[k]}</span></button>`).join('')}</div>
        <div class="q" style="margin-top:14px">2. אילו ממצאים <u>מכריעים</u> לטובת האבחנה? (בחרו כל מה שמבדיל אותה מהאחרות)</div><div class="col">${evOrder.map(k => { const x = c.evidence[k]; return `<button type="button" class="sort-item ${ev.has(k) ? 'pick' : ''} ${done ? (x.ok === ev.has(k) ? 'okline' : 'noline') : ''}" data-ev="${k}" ${done ? 'disabled' : ''}>${ev.has(k) ? '☑' : '☐'} ${x.t}${done ? `<small>${x.ok ? '✔ מכריע. ' : '✖ לא מכריע. '}${x.why}</small>` : ''}</button>`; }).join('')}</div>
        <div class="q" style="margin-top:14px">3. במילים שלכם: למה? <span class="muted small">(לא נבדק אוטומטית. תוכלו להשוות להסבר.)</span></div><textarea data-tx rows="3" placeholder="לדוגמה: ההורמון X גבוה ו-Y נמוך, ולכן..." ${done ? 'readonly' : ''}></textarea><div class="fb"></div>${done ? '' : `<button class="btn primary block" data-chk style="margin-top:10px" ${dx && ev.size ? '' : 'disabled'}>בדיקה ✔</button>`}`;
      $('[data-tx]', host).value = text;
      $('[data-tx]', host).oninput = e => { text = e.target.value; };
    }
    render();
    host.onclick = e => {
      if (done) return;
      const d = e.target.closest('[data-dx]'), v = e.target.closest('[data-ev]');
      if (d) { dx = d.dataset.dx; const y = window.scrollY; render(); window.scrollTo(0, y); }
      else if (v) { const k = +v.dataset.ev; ev.has(k) ? ev.delete(k) : ev.add(k); const y = window.scrollY; render(); window.scrollTo(0, y); }
      else if (e.target.closest('[data-chk]')) {
        done = true; const okDx = dx === c.dx, evRight = c.evidence.filter((x, k) => x.ok === ev.has(k)).length / c.evidence.length;
        const pct = Math.round((okDx ? 65 : 0) + 35 * evRight); scores.push(pct); if (!okDx) Store.mistake(spec.tag); else if (evRight < 1) Store.mistake('diag_key'); Snd.play(okDx ? 'ok' : 'no');
        const y = window.scrollY; render(); window.scrollTo(0, y);
        $('.fb', host).innerHTML = exBox(okDx, `${okDx ? '✅ ' : '🤔 '}<b>${spec.options[c.dx]}.</b> ${c.explain}`);
        goBtn($('.fb', host), i === order.length - 1 ? 'המשך ←' : 'למטופל הבא ←', () => { i++; draw(); host.scrollIntoView({ block: 'start' }); });
      }
    };
  }
  draw();
}
ACT_KEYS.ddxGame = s => (s.cases || []).map(c => `<p class="small"><b>${c.name}:</b> ${s.options[c.dx]}<br>ראיות מכריעות: ${c.evidence.filter(x => x.ok).map(x => x.t).join(' · ')}<br><span class="muted">${c.explain}</span></p>`).join('');

/* ---------- קושינג: ארבעת המקרים של אורי ---------- */
const cushLab = rows => `<table class="lab"><thead><tr><th>בדיקה</th><th>תוצאה</th><th>טווח</th></tr></thead><tbody>${rows.map(r => `<tr class="abn${r[2]}"><td>${r[0]}</td><td class="v ${r[2]}">${r[1]}</td><td class="r"><bdi>${r[3]}</bdi></td></tr>`).join('')}</tbody></table>`;
const CUSH_OPTS = { pit: "אדנומה ביותרת המוח (Cushing's Disease)", adr: 'אדנומה ביותרת הכליה (Adrenal Adenoma)', iat: 'קושינג יטרוגני (סטרואידים מבחוץ)', ect: 'הפרשה אקטופית של ACTH' };
registerGame({
  id: 'a_cushddx', part: 'A', sec: 'adrenal', icon: '🔎', title: 'ארבעה עם קושינג: מי מאיפה?', desc: 'ארבעה מטופלים, אותה תסמונת, ארבעה מקורות. סיפור, בדיקות והדמיה.',
  learned: ['כשיש עודף קורטיזול, ACTH הוא נקודת הפיצול.', 'כשהוכח עודף קורטיזול שמקורו בגוף ונשלל שימוש בגלוקוקורטיקואידים, ACTH נמוך מכוון ליותרת הכליה. לכן שואלים תחילה על תרופות: גם תרופה מורידה ACTH.', 'ACTH גבוה: יותרת המוח או מקור אקטופי. ההדמיה, חומרת הממצאים והרקע מבדילים.'],
  teacherNote: 'מבוסס על תרגיל הקושינג שבנית: אותם ארבעה מטופלים ואותן תמונות (תמונות AI להמחשה, והדוח הכתוב קובע). CRH הוסר מדף המעבדה, כי הוא לא נבדק שגרתית בדם. באקטופי נוסף אשלגן נמוך כפי שהיה בסיפור. אצל המטופל היטרוגני מוצג שהקורטיזול העצמי נמוך.',
  mount(root, ctx) {
    runStages(root, ctx, [stage('אבחנה מבדלת', ddxGame, { tag: 'cushing', options: CUSH_OPTS, cases: [
      { name: 'נועה, בת 34', sex: 'F', dx: 'pit', story: 'עלייה של 11 ק"ג בבטן ובצוואר בשמונה חודשים, פנים עגולות ואדמומיות וסימני מתיחה סגולים רחבים בבטן. לא נוטלת תרופות קבועות.', img: 'pituitary_patient', img2: 'pituitary_imaging', imgCap: 'איור המטופלת', report: 'עודף קורטיזול שמקורו בגוף כבר הוכח בבדיקות מתאימות (קורטיזול בשתן 24 שעות ומבחן דקסמתזון). CT בטן: שתי בלוטות יותרת הכליה מוגדלות. MRI מוח: מיקרואדנומה בקוטר 6 מ"מ ביותרת המוח.', labsHTML: cushLab([['קורטיזול (בוקר)', '42 µg/dL', 'H', '5–23'], ['ACTH', '96 pg/mL', 'H', '10–60']]), evidence: [
        { t: 'ACTH גבוה לצד קורטיזול גבוה', ok: true, why: 'מכוון למקור שמפריש ACTH.' }, { t: 'אדנומה ביותרת המוח ב-MRI', ok: true, why: 'ממצא תומך. לעתים נדרש בירור נוסף כדי לאשר שזה מקור ה-ACTH.' }, { t: 'פסי מתיחה סגולים', ok: false, why: 'מופיעים בכל סוגי הקושינג.' }, { t: 'עלייה במשקל בבטן', ok: false, why: 'משותף לכולם.' }], explain: 'ACTH גבוה, ואדנומה ביותרת המוח כממצא תומך: הנתונים מתאימים למחלת קושינג (במציאות לעתים נדרש בירור נוסף). שתי הבלוטות מוגדלות כי ה-ACTH מגרה את שתיהן.' },
      { name: 'יוסי, בן 48', sex: 'M', dx: 'adr', story: 'לחץ דם 165/100, השמנה בטנית עם גפיים דקות, פנים סמוקות ועגולות וקושי לעלות במדרגות. שולל משאפים, כדורים או זריקות של סטרואידים.', img: 'adrenal_patient', img2: 'adrenal_imaging', imgCap: 'איור המטופל', report: 'עודף קורטיזול שמקורו בגוף כבר הוכח בבדיקות מתאימות (קורטיזול בשתן 24 שעות ומבחן דקסמתזון). CT בטן: גוש מוגדר בקוטר 2.8 ס"מ ביותרת הכליה השמאלית. הימנית דקה ומנוונת.', labsHTML: cushLab([['קורטיזול (בוקר)', '48 µg/dL', 'H', '5–23'], ['ACTH', 'מתחת ל-3 pg/mL', 'L', '10–60']]), evidence: [
        { t: 'ACTH מדוכא', ok: true, why: 'המקור לא מ-ACTH.' }, { t: 'גוש ביותרת כליה אחת, והשנייה מנוונת', ok: true, why: 'הגוש מפריש לבד, והבלוטה השנייה לא מקבלת ACTH.' }, { t: 'יתר לחץ דם', ok: false, why: 'מופיע בכל סוגי הקושינג.' }, { t: 'חולשת שרירי הירכיים', ok: false, why: 'משותף לכולם (פירוק חלבון).' }], explain: 'קורטיזול גבוה ו-ACTH מדוכא, גוש בבלוטה אחת וניוון בשנייה: אדנומה ביותרת הכליה.' },
      { name: 'דוד, בן 55', sex: 'M', dx: 'iat', story: 'סובל מדלקת מפרקים שגרונית, ומזה חצי שנה נוטל תרופה קבועה בכדורים במינון גבוה. לאחרונה שטפי דם באמות, פנים עגולות, כרס והצטברות שומן בעורף.', img: 'iatrogenic_patient', img2: 'iatrogenic_imaging', imgCap: 'איור המטופל', report: 'CT בטן: שתי בלוטות יותרת הכליה דקות ומנוונות. אין גושים.', labsHTML: cushLab([['קורטיזול שהגוף מייצר', 'נמוך מאוד', 'L', '5–23'], ['ACTH', 'מתחת ל-2 pg/mL', 'L', '10–60']]), evidence: [
        { t: 'נטילה ממושכת של תרופה במינון גבוה', ok: true, why: 'יש לברר איזו. התמונה מתאימה לסטרואיד.' }, { t: 'שתי הבלוטות מנוונות, בלי גוש', ok: true, why: 'הציר כולו מדוכא.' }, { t: 'קורטיזול עצמי נמוך עם סימני עודף', ok: true, why: 'הסטרואיד מגיע מבחוץ.' }, { t: 'שטפי דם באמות', ok: false, why: 'עור דק מופיע בכל קושינג.' }], explain: 'תסמיני עודף, אבל הגוף עצמו כמעט לא מייצר קורטיזול: הסטרואיד מגיע מבחוץ. בבדיקת התרופות התברר שזה <b>פרדניזון</b>. תרופה כזו עלולה להצטלב בבדיקת הקורטיזול ולהעלות את התוצאה בטעות, ולכן הדגימה נלקחה לפני המנה היומית. <b>אסור להפסיק בבת אחת.</b>' },
      { name: 'רחל, בת 62', sex: 'F', dx: 'ect', story: 'מעשנת כבדה 40 שנה. חולשת שרירים שהחמירה מהר בשלושה חודשים, ירידה קלה במשקל, עור כהה יותר, ויתר לחץ דם וסוכרת חדשים. אינה נוטלת סטרואידים.', img: 'ectopic_patient', img2: 'ectopic_imaging', imgCap: 'איור המטופלת', report: 'עודף קורטיזול שמקורו בגוף כבר הוכח בבדיקות מתאימות (קורטיזול בשתן 24 שעות ומבחן דקסמתזון). MRI מוח: יותרת המוח תקינה. CT בטן: שתי בלוטות יותרת הכליה מוגדלות.', labsHTML: cushLab([['קורטיזול (בוקר)', '61 µg/dL', 'H', '5–23'], ['ACTH', '240 pg/mL', 'H', '10–60'], ['אשלגן', '2.9 mmol/L', 'L', '3.5–5.1']]), evidence: [
        { t: 'ACTH גבוה מאוד', ok: true, why: 'מקור שמפריש הרבה ACTH.' }, { t: 'יותרת מוח תקינה ב-MRI', ok: true, why: 'מחליש את האפשרות שהמקור שם. (אדנומה זעירה לא תמיד נראית, ולכן משלבים נתונים.)' }, { t: 'התקדמות מהירה, עור כהה ועישון כבד', ok: true, why: 'מתאים לגידול מחוץ ליותרת המוח, למשל בריאה.' }, { t: 'שתי בלוטות מוגדלות', ok: false, why: 'קורה גם באדנומה ביותרת המוח.' }], explain: 'ACTH גבוה מאוד, יותרת מוח תקינה ורקע של עישון מכוונים למקור אקטופי, אך לא מוכיחים אותו: MRI תקין לא שולל מחלת קושינג. ההמשך: הדמיית חזה. הקורטיזול הגבוה מאוד מוריד אשלגן, ו-ACTH הגבוה מכהה את העור.' },
    ] }),
      stage('למה זו הראיה המכריעה?', chainGame, { tag: 'cushing', rounds: [
        { title: 'למה בגידול ביותרת הכליה ה-ACTH נמוך?', chain: ['הגידול בקליפה מפריש קורטיזול בלי בקרה', 'הקורטיזול בדם גבוה', 'המשוב השלילי על ההיפותלמוס ויותרת המוח מתחזק', 'הפרשת ACTH יורדת'], blanks: [2, 3], extra: ['יותרת המוח מפרישה יותר ACTH', 'המשוב השלילי נחלש'], why: 'ACTH נמוך עם קורטיזול גבוה מצביע על מקור שאינו תלוי ב-ACTH. כך גם בנטילת סטרואידים, ושם ההיסטוריה של התרופות מבדילה.' },
      ] }),
    ]);
  },
});

/* ---------- תריס ---------- */
registerGame({
  id: 'a_thyddx', part: 'A', sec: 'thyroid', icon: '🔎', title: 'אבחנה מבדלת בתריס', desc: 'שישה מטופלים. יתר או תת, ואיפה התקלה?',
  learned: ['קודם קובעים את המצב לפי T4, ואז את מקום התקלה לפי TSH.', 'נוגדנים לקולטן ובלט עיניים מכוונים לגרייבס. anti-TPO מכוון להשימוטו.', 'TSH מדוכא עם T4 גבוה לא תמיד גרייבס: גם גוש, דלקת או כדורים.'],
  mount(root, ctx) {
    const O = { graves: 'מחלת גרייבס', nodule: 'גוש אוטונומי בבלוטה (אדנומה רעילה)', exo: 'נטילת תירוקסין בעודף', hashi: 'השימוטו (תת-פעילות ראשונית)', second: 'תת-פעילות שניונית (יותרת המוח)', tshoma: 'אדנומה ביותרת המוח שמפרישה TSH' };
    runStages(root, ctx, [stage('אבחנה מבדלת', ddxGame, { tag: 'thyaxis', options: O, cases: [
      { name: 'שירה, בת 27', sex: 'F', dx: 'graves', story: 'ירדה במשקל, דפיקות לב, קשה לה בחום. בבדיקה: זפק אחיד, והעיניים נראות בולטות.', vals: { TSH: 0.01, T4: 21.4, T3: 340, TRAB: 14 }, evidence: [{ t: 'נוגדנים לקולטן TSH', ok: true, why: 'סמן אופייני.' }, { t: 'בלט עיניים', ok: true, why: 'אופייני במיוחד לגרייבס.' }, { t: 'TSH נמוך', ok: false, why: 'מופיע בכל יתר פעילות שמקורה בבלוטה או מבחוץ.' }, { t: 'דפיקות לב', ok: false, why: 'משותף לכל יתר פעילות.' }], explain: 'יתר פעילות עם נוגדנים לקולטן ובלט עיניים.' },
      { name: 'אברהם, בן 64', sex: 'M', dx: 'nodule', story: 'ירידה במשקל ופרפור עליות. בצוואר נמוש גוש בודד. אין בלט עיניים.', vals: { TSH: 0.03, T4: 15.8, TRAB: 0.4 }, report: 'מיפוי: קליטת יוד מוגברת בגוש בלבד, ושאר הבלוטה כמעט לא קולטת.', evidence: [{ t: 'קליטה רק בגוש', ok: true, why: 'הגוש פועל לבד, והשאר מדוכא.' }, { t: 'נוגדנים לקולטן תקינים', ok: true, why: 'לא מתאים לגרייבס.' }, { t: 'פרפור עליות', ok: false, why: 'אפשרי בכל יתר פעילות.' }, { t: 'T4 גבוה', ok: false, why: 'לא מבדיל בין הסיבות ליתר פעילות.' }], explain: 'גוש "חם" יחיד, בלי נוגדנים: אדנומה רעילה.' },
      { name: 'ליאת, בת 31', sex: 'F', dx: 'exo', story: 'עצבנות ודפיקות לב. עובדת בבית מרקחת. הבלוטה קטנה ולא נמושה. בשאלה ישירה: לוקחת "כדורים לירידה במשקל" שקנתה באינטרנט.', vals: { TSH: 0.02, T4: 17.2, TRAB: 0.3 }, report: 'מיפוי: הבלוטה כולה כמעט לא קולטת יוד.', evidence: [{ t: 'הבלוטה כמעט לא קולטת יוד', ok: true, why: 'היא "נחה", כי ההורמון מגיע מבחוץ. (גם בדלקת הקליטה נמוכה, ולכן הסיפור חשוב.)' }, { t: 'נטילת תכשיר לא מוכר לירידה במשקל', ok: true, why: 'תכשירים כאלה עלולים להכיל הורמון תריס.' }, { t: 'עצבנות', ok: false, why: 'משותף.' }, { t: 'TSH נמוך', ok: false, why: 'משותף.' }], explain: 'מקור חיצוני: TSH מדוכא ובלוטה לא פעילה.' },
      { name: 'מרים, בת 52', sex: 'F', dx: 'hashi', story: 'עייפות, עלייה במשקל, עצירות ועור יבש. בלוטת תריס מעט מוגדלת וקשה. אחותה עם מחלה אוטואימונית.', vals: { TSH: 18.5, T4: 3.4, TPO: 610 }, evidence: [{ t: 'TSH גבוה עם T4 נמוך', ok: true, why: 'התקלה בבלוטה.' }, { t: 'נוגדני anti-TPO', ok: true, why: 'מצביעים על תהליך אוטואימוני.' }, { t: 'עייפות', ok: false, why: 'תסמין כללי מאוד.' }, { t: 'עצירות', ok: false, why: 'מופיעה בכל תת-פעילות.' }], explain: 'תת-פעילות ראשונית עם נוגדנים: השימוטו.' },
      { name: 'רון, בן 45', sex: 'M', dx: 'second', story: 'עייפות, קשה לו בקור, ירידה בחשק המיני. כאבי ראש בחודשים האחרונים.', vals: { TSH: 0.8, T4: 3.1, PRL: 38, CORT: 4.2 }, evidence: [{ t: 'T4 נמוך ו-TSH שאינו עולה', ok: true, why: 'יותרת מוח תקינה הייתה מעלה TSH מאוד.' }, { t: 'הפרעות בהורמונים נוספים (קורטיזול ופרולקטין)', ok: true, why: 'מכוונות לבעיה באזור יותרת המוח.' }, { t: 'קושי בקור', ok: false, why: 'משותף לכל תת-פעילות.' }, { t: 'T4 נמוך לבדו', ok: false, why: 'לא מבדיל בין ראשוני לשניוני.' }], explain: 'TSH "תקין" שאינו מתאים: תת-פעילות שניונית. צריך MRI ובדיקת כל צירי היותרת, ובמיוחד קורטיזול.' },
      { name: 'עדי, בת 39', sex: 'F', dx: 'tshoma', story: 'תסמיני יתר פעילות, זפק, כאבי ראש וירידה בשדה הראייה. אין בלט עיניים.', vals: { TSH: 8.6, T4: 17.9, TRAB: 0.2 }, evidence: [{ t: 'TSH ו-T4 גבוהים יחד', ok: true, why: 'במשוב תקין TSH היה מדוכא.' }, { t: 'כאב ראש ופגיעה בשדה הראייה', ok: true, why: 'מכוונים לגוש ביותרת המוח.' }, { t: 'זפק', ok: false, why: 'מופיע בהרבה מצבים.' }, { t: 'T4 גבוה לבדו', ok: false, why: 'משותף.' }], explain: 'נדיר אבל מלמד: אדנומה שמפרישה TSH.' },
    ] }),
      stage('למה זו הראיה המכריעה?', chainGame, { tag: 'thyaxis', rounds: [
        { title: 'למה בתת-פעילות שניונית ה-TSH אינו גבוה, אף שה-T4 נמוך?', chain: ['יותרת המוח פגועה', 'היא לא מצליחה להפריש TSH כנדרש', 'בלוטת התריס מקבלת פחות גירוי', 'ה-T4 נמוך, וה-TSH נמוך או "תקין" שאינו מתאים'], blanks: [1, 2], extra: ['בלוטת התריס מגורה בעוצמה', 'היא מפרישה כמות רבה של TSH'], why: 'ערך TSH בטווח התקין אינו תקין כשה-T4 נמוך: יותרת מוח בריאה הייתה מעלה אותו.' },
      ] }),
    ]);
  },
});

/* ---------- סידן ---------- */
registerGame({
  id: 'a_caddx', part: 'A', sec: 'calcium', icon: '🔎', title: 'אבחנה מבדלת בסידן', desc: 'חמישה מטופלים עם סידן או PTH חריגים.',
  learned: ['קוראים את הסידן ואת PTH יחד.', 'זרחן, ויטמין D ותפקודי כליה מבדילים בין הסיבות לשניוני.', 'הרקע (ניתוח, מחלת כליות, תרופות) הוא חלק מהאבחנה.'],
  mount(root, ctx) {
    const O = { prim: 'יתר פעילות ראשונית של יותרת התריס', ckd: 'יתר פעילות שניונית ממחלת כליות', vitd: 'יתר פעילות שניונית מחסר ויטמין D', tert: 'יתר פעילות שלישונית', hypo: 'תת-פעילות של יותרת התריס' };
    runStages(root, ctx, [stage('אבחנה מבדלת', ddxGame, { tag: 'pth', options: O, cases: [
      { name: 'חנה, בת 56', sex: 'F', dx: 'prim', story: 'אבן שנייה בכליה בתוך שנתיים, עצירות ועייפות. תפקוד כליות תקין.', vals: { CA: 11.8, PHOS: 2.2, PTH: 154, CREA: 0.8, VITD: 34 }, evidence: [{ t: 'סידן גבוה ו-PTH גבוה', ok: true, why: 'PTH היה אמור להיות מדוכא.' }, { t: 'תפקוד כליות תקין', ok: true, why: 'אין רקע לשלישוני.' }, { t: 'עייפות', ok: false, why: 'לא ספציפי.' }, { t: 'עצירות', ok: false, why: 'תסמין של סידן גבוה מכל סיבה.' }], explain: 'סידן ו-PTH גבוהים בלי מחלת כליות: ראשוני, לרוב מאדנומה.' },
      { name: 'משה, בן 68', sex: 'M', dx: 'ckd', story: 'מחלת כליות כרונית מתקדמת, עדיין בלי דיאליזה. כאבי עצמות.', vals: { CA: 8.1, PHOS: 6.3, PTH: 310, CREA: 4.2, VITD: 22 }, evidence: [{ t: 'קריאטינין גבוה וזרחן גבוה', ok: true, why: 'יכולת הכליה להפריש זרחן ולהפעיל ויטמין D פוחתת.' }, { t: 'PTH גבוה עם סידן נמוך', ok: true, why: 'תגובה מפצה.' }, { t: 'כאבי עצמות', ok: false, why: 'מופיעים בכל עודף PTH ממושך.' }, { t: 'גיל', ok: false, why: 'לא מבדיל.' }], explain: 'פיצוי של בלוטות תקינות על סידן נמוך: שניוני ממחלת כליות.' },
      { name: 'נור, בת 24', sex: 'F', dx: 'vitd', story: 'חולשה וכאבים בעצמות. כמעט לא נחשפת לשמש, ויש לה מחלת מעי שפוגעת בספיגה. תפקוד כליות תקין.', vals: { CA: 8.6, PHOS: 2.4, PTH: 118, CREA: 0.6, VITD: 8 }, evidence: [{ t: 'ויטמין D נמוך מאוד', ok: true, why: 'מסביר את הספיגה הירודה.' }, { t: 'זרחן נמוך-תקין ותפקוד כליות תקין', ok: true, why: 'שונה מהתמונה במחלת כליות.' }, { t: 'PTH גבוה', ok: false, why: 'מופיע בכל סוגי היתר.' }, { t: 'חולשה', ok: false, why: 'לא ספציפי.' }], explain: 'חסר ויטמין D עם PTH מפצה: שניוני.' },
      { name: 'יעקב, בן 59', sex: 'M', dx: 'tert', story: 'שבע שנים בדיאליזה. גרד, כאבי עצמות. בשנה האחרונה הסידן עלה ונשאר גבוה גם אחרי שינוי הטיפול.', vals: { CA: 11.5, PHOS: 5.8, PTH: 890, CREA: 7.1 }, evidence: [{ t: 'מחלת כליות ממושכת ברקע', ok: true, why: 'גירוי של שנים.' }, { t: 'סידן שהפך גבוה, עם PTH גבוה מאוד', ok: true, why: 'ההפרשה אוטונומית.' }, { t: 'זרחן גבוה', ok: false, why: 'מתאים גם לשניוני.' }, { t: 'כאבי עצמות', ok: false, why: 'לא מבדילים.' }], explain: 'אחרי שנים של שניוני, הבלוטות הפכו עצמאיות: שלישוני.' },
      { name: 'סיגל, בת 43', sex: 'F', dx: 'hypo', story: 'שנתיים אחרי כריתת בלוטת התריס. מדי פעם נימול באצבעות והתכווצויות.', vals: { CA: 7.4, PHOS: 5.6, PTH: 6, CREA: 0.7 }, evidence: [{ t: 'PTH נמוך למרות סידן נמוך', ok: true, why: 'בלוטה תקינה הייתה מעלה PTH.' }, { t: 'ניתוח בצוואר ברקע', ok: true, why: 'הסיבה השכיחה.' }, { t: 'התכווצויות', ok: false, why: 'מעידות על סידן נמוך מכל סיבה.' }, { t: 'תפקוד כליות תקין', ok: false, why: 'כשלעצמו לא מצביע על תת-פעילות.' }], explain: 'סידן ו-PTH נמוכים וזרחן גבוה: תת-פעילות.' },
    ] }),
      stage('למה זו הראיה המכריעה?', chainGame, { tag: 'pth', rounds: [
        { title: 'למה בסידן גבוה שאינו מיותרת התריס ה-PTH נמוך?', chain: ['מקור אחר מעלה את הסידן בדם', 'הרמה הגבוהה מפעילה את קולטני הסידן ביותרת התריס', 'הפרשת PTH מעוכבת', 'ה-PTH נמוך'], blanks: [1, 2], extra: ['יותרת התריס מגבירה הפרשה', 'הקולטנים מגיבים כמו בחסר סידן'], why: 'PTH נמוך מראה שהבלוטות מגיבות כראוי, ושמקור הבעיה במקום אחר.' },
      ] }),
    ]);
  },
});

/* ---- mixq.js ---- */
'use strict';
/* ===== מאגר שאלות לתרגולים המעורבים ולמיני בחינה ===== */
const MIXQ = {
  basics: [
    Q('מה מאפיין בלוטה אנדוקרינית?', 'היא מפרישה הורמון אל הסביבה הפנימית של הגוף, ומשם הוא מגיע לדם', 'ההורמון נישא בדם אל תאי המטרה.', [['היא מפרישה אל פני העור, מחוץ לסביבה הפנימית', 'זו בלוטה אקסוקרינית.'], ['היא פועלת רק על תאים שצמודים אליה', 'הורמון מגיע גם רחוק.']], 'glands'),
    Q('איזה איבר הוא גם אנדוקריני וגם אקסוקריני?', 'הלבלב', 'איי לנגרהנס מפרישים לדם, ושאר הרקמה מפרישה אנזימים אל חלל התריסריון, מחוץ לסביבה הפנימית.', [['בלוטת התריס', 'אנדוקרינית.'], ['יותרת המוח', 'אנדוקרינית.']], 'glands'),
    Q('למה הורמון סטרואידי יכול לחצות את קרום התא?', 'הוא מסיס בשומן, והקרום בנוי בעיקר משומנים', 'לכן הקולטן שלו יכול להיות בתוך התא.', [['הוא קטן ממולקולת מים', 'הגודל אינו ההסבר.'], ['הוא עובר רק דרך נשאי גלוקוז', 'הם מעבירים גלוקוז, ולא את ההורמון.']], 'htype'),
    Q('מהו שליח משני?', 'מולקולה בתוך התא שמעבירה את האות אחרי שההורמון נקשר לקולטן בקרום', 'כך הורמון שלא נכנס לתא בכל זאת משפיע בתוכו.', [['הורמון שמופרש אחרי הורמון אחר', 'זה לא המונח.'], ['החלבון שנושא סטרואידים בדם', 'זה חלבון נשא.']], 'htype'),
    Q('איזה מהבאים צפוי להשפיע <b>מהר יותר</b>?', 'הורמון שפועל על קולטן בקרום ומפעיל חלבונים קיימים', 'אין צורך לייצר חלבונים חדשים.', [['הורמון שמשנה פעילות גנים', 'דורש ייצור חלבונים, ולכן איטי.'], ['שניהם באותה מהירות תמיד', 'המנגנון קובע את המהירות.']], 'htype'),
    Q('למה הורמון משפיע רק על חלק מהתאים?', 'רק לתאי המטרה יש קולטן שמתאים לו', 'התאמה של מבנה בין ההורמון לקולטן.', [['הוא מגיע בדם רק אליהם', 'הוא מגיע לכל הגוף.'], ['שאר התאים אטומים לכל הורמון', 'לתאים אחרים יש קולטנים להורמונים אחרים.']], 'glands'),
    Q('אחרי שהסידן בדם עולה, הפרשת PTH יורדת. זו דוגמה ל:', 'משוב שלילי', 'התוצאה מדכאת את מה שגרם לה.', [['משוב חיובי', 'בחיובי התוצאה מגבירה את עצמה.'], ['ויסות עצבי בלבד', 'הבלוטה מגיבה לרמת הסידן.']], 'feedback'),
    Q('מה יקרה בציר עם משוב שלילי אם ההורמון הסופי נעלם?', 'ההורמונים בתחנות שמעליו יעלו', 'הבלם הוסר.', [['כל הציר ייעצר', 'להפך: הציר מתאמץ יותר.'], ['לא ישתנה דבר', 'המשוב תלוי בהורמון הסופי.']], 'feedback'),
    Q('מהי התכונה של משוב חיובי?', 'הוא מגביר את עצמו עד לאירוע שמסיים את התהליך', 'כמו אוקסיטוצין בלידה.', [['הוא שומר רמה קבועה לאורך זמן', 'זה משוב שלילי.'], ['הוא תמיד מזיק לגוף', 'בלידה הוא חיוני.']], 'feedback'),
    Q('אילו הורמונים נוצרים מחומצת האמינו טירוזין?', 'אדרנלין והורמוני בלוטת התריס', 'אלה הורמונים אמיניים.', [['קורטיזול ואלדוסטרון', 'סטרואידים, מכולסטרול.'], ['אינסולין וגלוקגון', 'הורמונים חלבוניים.']], 'htype'),
  ],
  pit: [
    Q('אילו הורמונים משתחררים מהאונה האחורית של יותרת המוח?', 'ADH ואוקסיטוצין', 'הם נוצרים בהיפותלמוס ומגיעים באקסונים.', [['GH ופרולקטין', 'מהאונה הקדמית.'], ['TSH ו-ACTH', 'מהאונה הקדמית.']], 'pituitary'),
    Q('מהו "האוכף הטורקי"?', 'שקע בעצם בסיס הגולגולת שבו יושבת יותרת המוח', 'Sella turcica.', [['החיבור בין שתי אונות בלוטת התריס', 'זה המיצר.'], ['תצלובת עצבי הראייה', 'זו הכיאזמה, שנמצאת בסמוך.']], 'pituitary'),
    Q('למבוגר עם אקרומגליה כפות הידיים גדלות אבל הוא לא מתארך. למה?', 'לוחיות הגדילה בעצמות הארוכות כבר סגורות', 'העצמות כבר לא מתארכות, אבל יכולות להתעבות ולשנות צורה, וגם רקמות רכות גדלות.', [['אצל מבוגרים GH לא מגיע לעצמות הארוכות', 'הוא מגיע.'], ['IGF-1 לא נוצר אצל מבוגרים', 'הוא נוצר ואף גבוה.']], 'gh'),
    Q('מה היתרון של בדיקת IGF-1 על פני בדיקת GH בודדת?', 'רמתו יציבה לאורך היום', 'GH מופרש בגלים.', [['הוא נמדד בשתן ולכן פשוט יותר', 'נמדד בדם.'], ['הוא מופרש ישירות מיותרת המוח', 'הוא נוצר בעיקר בכבד.']], 'gh'),
    Q('ילד עם GH גבוה, IGF-1 נמוך וקומה נמוכה מאוד. מה ההסבר?', 'תסמונת לרון: פגם בקולטן ל-GH', 'הכבד לא מגיב ל-GH.', [['חסר בהפרשת GH', 'אז GH היה נמוך.'], ['ענקות', 'בענקות IGF-1 גבוה.']], 'ghlow'),
    Q('למה תרופות מסוימות נגד פסיכוזה מעלות פרולקטין?', 'הן חוסמות את קולטני הדופמין, שמעכב את הפרולקטין', 'בלי בלם, ההפרשה עולה.', [['הן מגבירות את הפרשת GnRH', 'GnRH לא מעלה פרולקטין.'], ['הן מחליפות את הפרולקטין בדם', 'לא כך.']], 'prl'),
    Q('איזה תסמין של פרולקטינומה נובע מ<b>גודל</b> הגידול ולא מההורמון?', 'פגיעה בשדה הראייה ההיקפי', 'לחץ על תצלובת הראייה.', [['הפרשת חלב', 'מההורמון.'], ['הפסקת וסת', 'מדיכוי GnRH.']], 'prl'),
    Q('איפה פועל ADH, ומה הוא עושה?', 'בצינור המאסף: מגביר ספיגה חוזרת של מים', 'על ידי הוספת תעלות מים לקרום.', [['בגלומרולוס: מגביר את הסינון', 'לא זה התפקיד.'], ['בשלפוחית: מעכב ריקון', 'לא פועל שם.']], 'adh'),
    Q('מה מבדיל בין תפלת השתן לבין ריבוי שתן בסוכרת?', 'בתפלת השתן אין גלוקוז בשתן, והשתן מדולל מאוד', 'בסוכרת הגלוקוז הוא שמושך את המים.', [['בתפלת השתן אין צמא', 'יש צמא חזק.'], ['בתפלת השתן הסוכר בדם גבוה', 'הוא תקין.']], 'adh'),
    Q('איזה הורמון מעכב את הפרשת הורמון הגדילה?', 'סומטוסטטין', 'לכן תרופות דמויות סומטוסטטין משמשות באקרומגליה.', [['GHRH', 'הוא מגביר.'], ['TRH', 'משפיע על TSH.']], 'pituitary'),
  ],
  thyroid: [
    Q('בבדיקה: TSH גבוה ו-T4 נמוך. היכן התקלה הסבירה?', 'בבלוטת התריס עצמה', 'יותרת המוח מגיבה כצפוי ומעלה TSH.', [['ביותרת המוח', 'אז TSH לא היה עולה.'], ['בהיפותלמוס', 'אז TSH לא היה גבוה.']], 'thyaxis'),
    Q('מהו זפק (Goiter)?', 'הגדלה של בלוטת התריס, שיכולה להופיע ביתר פעילות, בתת-פעילות או עם תפקוד תקין', 'הזפק עצמו לא מלמד על רמת ההורמון.', [['הגדלה שמופיעה רק ביתר פעילות', 'מופיע גם בחסר יוד.'], ['דלקת בבלוטת יותרת התריס', 'מדובר בבלוטת התריס.']], 'thyanat'),
    Q('איזה ממצא מיוחד לגרייבס?', 'בלט עיניים', 'התהליך החיסוני פוגע גם ברקמות מאחורי העין.', [['דופק מהיר', 'בכל יתר פעילות.'], ['ירידה במשקל', 'בכל יתר פעילות.']], 'hyperthy'),
    Q('למה נותנים חוסמי בטא בתחילת טיפול ביתר פעילות?', 'להאט את הדופק ולהפחית רעד ודפיקות לב, עד שרמת ההורמון תרד', 'הם מטפלים בתסמינים.', [['כדי לחסום את ייצור התירוקסין', 'לשם כך יש תרופות אנטי-תירואידיות.'], ['כדי להרוס את הנוגדנים', 'הם לא משפיעים על הנוגדנים.']], 'treatment'),
    Q('מהו הסמן האופייני להשימוטו?', 'נוגדנים נגד רקמת בלוטת התריס (anti-TPO)', 'מעידים על תהליך אוטואימוני.', [['נוגדנים שמפעילים את הקולטן של TSH', 'גרייבס.'], ['T3 גבוה', 'ההפך מהצפוי.']], 'hypothy'),
    Q('מה הסיבה השכיחה בעולם לתת-פעילות של התריס?', 'חסר ביוד', 'במערב, שבו יש מספיק יוד, השימוטו שכיחה יותר.', [['גרייבס', 'גורמת ליתר פעילות.'], ['אדנומה ביותרת המוח', 'נדירה יחסית.']], 'thyprev'),
    Q('איזה צירוף מתאים לתת-פעילות שניונית?', 'T4 נמוך ו-TSH נמוך או לא מתאים', 'יותרת המוח לא מגיבה.', [['T4 נמוך ו-TSH גבוה מאוד', 'ראשונית.'], ['T4 גבוה ו-TSH נמוך', 'יתר פעילות.']], 'thyaxis'),
    Q('למה חשוב לטפל בתת-פעילות מולדת מוקדם מאוד?', 'כי הורמוני התריס חיוניים להתפתחות המוח, והנזק אינו הפיך', 'לכן עושים סקר לכל יילוד.', [['כי אחרת תתפתח גרייבס', 'אין קשר.'], ['כי התרופה לא פועלת אחרי גיל שנה', 'היא פועלת, אבל הנזק כבר נעשה.']], 'thyprev'),
    Q('למה בחולה עם יתר פעילות קשה יש סכנה ללב?', 'הלב עובד מהר וחזק לאורך זמן, ועלולים להופיע פרפור עליות ואי-ספיקה', 'ופרפור עליות מעלה סיכון לשבץ.', [['ההורמון חוסם את העורקים הכליליים מיד', 'זה לא המנגנון.'], ['הדופק נעשה איטי מדי', 'הוא מהיר.']], 'hyperthy'),
  ],
  adrenal: [
    Q('מהי הסיבה השכיחה ביותר לתסמונת קושינג?', 'טיפול ממושך בסטרואידים', 'קושינג יטרוגני.', [['אדנומה ביותרת הכליה', 'שכיחה פחות.'], ['ACTH אקטופי', 'שכיח פחות.']], 'cushing'),
    Q('מה ההבדל בין "תסמונת קושינג" ל"מחלת קושינג"?', 'מחלת קושינג היא התסמונת שנגרמת מאדנומה ביותרת המוח שמפרישה ACTH', 'התסמונת היא השם הכללי לעודף.', [['אין הבדל', 'יש הבדל במקור.'], ['מחלת קושינג היא חסר בקורטיזול', 'זה אדיסון.']], 'cushing'),
    Q('למה בקושינג יש נטייה לזיהומים?', 'קורטיזול בעודף מדכא את מערכת החיסון', 'זו גם הסיבה שסטרואידים משמשים כתרופה.', [['קורטיזול מגביר ייצור נוגדנים', 'להפך.'], ['לחץ דם גבוה מחדיר חיידקים', 'לא המנגנון.']], 'cushing'),
    Q('באיזו שכבה של יותרת הכליה נוצר אלדוסטרון?', 'בשכבה החיצונית של הקליפה', 'ומתחתיה השכבה שמייצרת בעיקר קורטיזול.', [['בליבה', 'שם אדרנלין.'], ['בשכבה הפנימית של הקליפה', 'שם בעיקר אנדרוגנים.']], 'adranat'),
    Q('מה אלדוסטרון עושה בכליה?', 'שומר נתרן ומים ומגביר הפרשת אשלגן', 'לכן בחסר יש נתרן נמוך ואשלגן גבוה.', [['שומר אשלגן ומפריש נתרן', 'הפוך.'], ['מוריד את לחץ הדם', 'מעלה.']], 'adranat'),
    Q('למה באדיסון ראשוני העור מתכהה?', 'ACTH גבוה (והקטעים שנוצרים איתו) מגרה ייצור מלנין', 'כי אין משוב מקורטיזול.', [['קורטיזול נמוך צובע את העור ישירות', 'ההשפעה דרך ACTH.'], ['אשלגן גבוה שוקע בעור', 'לא נכון.']], 'addison'),
    Q('איזה חיידק יכול לגרום למשבר אדיסוני חריף בגלל דימום ביותרות הכליה?', 'Neisseria meningitidis (מנינגוקוק)', 'אותו חיידק שגורם דלקת קרום המוח.', [['E. coli', 'לא אופייני.'], ['Helicobacter pylori', 'קשור לקיבה.']], 'addison'),
    Q('מה הטיפול הדחוף במשבר אדיסוני?', 'הידרוקורטיזון ונוזלים עם מלח וגלוקוז לווריד', 'מחליפים מיד את מה שחסר.', [['אינסולין', 'יחמיר היפוגליקמיה.'], ['תרופה שחוסמת קורטיזול', 'מסוכן מאוד.']], 'urgent'),
    Q('מדוע בדיקת קורטיזול יחידה בשעה לא ידועה אינה מספיקה?', 'לקורטיזול קצב יומי והוא עולה בדחק', 'לכן משתמשים באיסוף שתן, ברוק בלילה או במבחן דיכוי.', [['כי הקורטיזול לא נמצא בדם', 'הוא נמצא.'], ['כי הוא קבוע ואינו משתנה', 'הוא משתנה.']], 'cortisol'),
  ],
  calcium: [
    Q('מהן שלוש דרכי הפעולה של PTH להעלאת הסידן?', 'שחרור מהעצם, ספיגה חוזרת בכליה, וספיגה במעי דרך ויטמין D פעיל', 'ובמקביל הוא מגביר הפרשת זרחן.', [['הפרשה מבלוטת התריס, מהלבלב ומהכבד', 'לא נכון.'], ['עיכוב אוסטאוקלסטים, הפרשת סידן בשתן ועיכוב המעי', 'זה היה מוריד סידן.']], 'calcium'),
    Q('מה קורה לזרחן בדם בעודף PTH ראשוני?', 'נוטה לרדת', 'כי הכליה מפרישה יותר זרחן.', [['נוטה לעלות מאוד', 'זה בתת-פעילות.'], ['תמיד לא משתנה', 'PTH משפיע עליו.']], 'calcium'),
    Q('איזה ממצא מתאים לתת-פעילות של יותרת התריס?', 'סידן נמוך וזרחן גבוה', 'בלי PTH.', [['סידן גבוה וזרחן נמוך', 'יתר פעילות.'], ['סידן גבוה וזרחן גבוה', 'לא התמונה.']], 'pth'),
    Q('מה הסיבה השכיחה לתת-פעילות של יותרת התריס?', 'פגיעה בבלוטות בניתוח בצוואר', 'למשל כריתת בלוטת התריס.', [['עודף יוד', 'לא קשור.'], ['צריכת חלב מרובה', 'לא קשור.']], 'pth'),
    Q('למה מחלת כליות כרונית גורמת ל-PTH גבוה?', 'זרחן מצטבר, ופחות ויטמין D מופעל, ולכן הסידן נוטה לרדת', 'הבלוטות מפצות.', [['הכליה מפרישה PTH בעצמה', 'לא.'], ['הסידן עולה ומגרה את הבלוטות', 'סידן גבוה מדכא PTH.']], 'pth'),
    Q('מה עושה קלציטונין?', 'מוריד את הסידן בדם, בעיקר בהפחתת פירוק עצם', 'השפעתו באדם קטנה ביחס ל-PTH.', [['מעלה סידן כמו PTH', 'הפוך.'], ['מפעיל ויטמין D', 'זה PTH.']], 'calcium'),
    Q('איזה תסמין יכול להופיע בסידן גבוה?', 'עצירות, עייפות ואבנים בכליה', 'פעילות עצבית-שרירית מואטת, והרבה סידן בשתן.', [['טטניה ונימול סביב הפה', 'סידן נמוך.'], ['שלשול ורעד', 'לא אופייני.']], 'pth'),
    Q('למה חסר חמור במגנזיום יכול לגרום להיפוקלצמיה?', 'מגנזיום נדרש להפרשת PTH', 'תיקון המגנזיום מתקן את הבעיה.', [['מגנזיום הוא סוג של סידן', 'מינרל אחר.'], ['מגנזיום מפעיל ויטמין D בעור', 'לא.']], 'calcium'),
  ],
  pancreas: [
    Q('אילו תאים מפרישים גלוקגון?', 'תאי אלפא באיי לנגרהנס', 'תאי בטא מפרישים אינסולין.', [['תאי בטא', 'אינסולין.'], ['תאי C', 'קלציטונין.']], 'pancreas'),
    Q('מהו סף הכליה לגלוקוז בקירוב?', 'כ-180 מ"ג/ד"ל', 'מעליו גלוקוז מופיע בשתן.', [['כ-100 מ"ג/ד"ל', 'זה תחום תקין.'], ['כ-500 מ"ג/ד"ל', 'הרבה מעל.']], 'dm'),
    Q('למה בסוכרת יש צמא?', 'גלוקוז בשתן מושך מים, והגוף מאבד נוזלים', 'שִׁתּוּן אוסמוטי.', [['כי אינסולין מייבש את הפה ישירות', 'לא המנגנון.'], ['כי הכליה מפסיקה לעבוד מיד', 'לא.']], 'dm'),
    Q('מה מעיד C-peptide נמוך מאוד?', 'הגוף כמעט לא מייצר אינסולין בעצמו', 'מתאים לסוג 1.', [['יש תנגודת חזקה לאינסולין', 'אז C-peptide לרוב גבוה.'], ['הסוכר בדם נמוך', 'לא מעיד על זה.']], 'dmdx'),
    Q('מה משקפת בדיקת HbA1c?', 'את רמת הגלוקוז הממוצעת בכשלושת החודשים האחרונים', 'כי תא דם אדום חי כ-120 יום.', [['את הסוכר ברגע הדגימה', 'זה גלוקוז בדם.'], ['את כמות האינסולין', 'לא.']], 'dmdx'),
    Q('מאיפה מגיעים גופי הקטו?', 'מפירוק שומן בכבד כשחסר אינסולין או בצום ממושך', 'רובם חומציים, והצטברותם עלולה לגרום לחמצת. אצטון אינו חומצה.', [['מפירוק גליקוגן', 'שם נוצר גלוקוז.'], ['מהכליה כשיש סוכר גבוה', 'נוצרים בכבד.']], 'metab'),
    Q('מהי נשימת קוסמאול?', 'נשימות עמוקות ומהירות, שמפנות CO₂ ומפחיתות חומציות', 'פיצוי על חמצת מטבולית.', [['נשימה איטית ושטחית', 'הפוך.'], ['הפסקות נשימה בשינה', 'דום נשימה.']], 'dmcomp'),
    Q('חולה סוכרת מחוסר הכרה. מה <b>לא</b> עושים?', 'לא מכניסים לו אוכל או שתייה לפה', 'סכנת שאיפה לריאות. מזעיקים עזרה, וגלוקגון או גלוקוז לווריד.', [['לא מזעיקים עזרה, כי יתעורר לבד', 'חייבים להזעיק.'], ['לא בודקים סוכר כשאפשר', 'כדאי לבדוק.']], 'urgent'),
    Q('איזה מהבאים הוא סיבוך בכלי הדם <b>הקטנים</b>?', 'רטינופתיה', 'כמו נפרופתיה ונוירופתיה.', [['אוטם בשריר הלב', 'כלי דם גדולים.'], ['שבץ מוחי', 'כלי דם גדולים.']], 'dmcomp'),
    Q('איך מטפורמין עוזר בסוכרת סוג 2?', 'מפחית את ייצור הגלוקוז בכבד ומשפר את הרגישות לאינסולין', 'בדרך כלל לא גורם היפוגליקמיה כשניתן לבדו.', [['מחליף את האינסולין החסר', 'הוא לא אינסולין.'], ['גורם ללבלב להפריש הרבה יותר אינסולין', 'לא זו פעולתו.']], 'treatment'),
    Q('מתי בדרך כלל עושים סקר לסוכרת היריון?', 'בשבועות 24–28', 'אז התנגודת של ההיריון כבר בולטת.', [['רק אחרי הלידה', 'מאוחר מדי.'], ['רק כשמופיעים תסמינים', 'לרוב אין תסמינים.']], 'dmdx'),
  ],
};

/* ---- review.js ---- */
'use strict';
/* ===== תרגולים מעורבים, התאמה משולשת, חזרה על טעויות ומיני בחינה ===== */
let _quizPool = null;
const isMeta = id => id === 'a_review' || id === 'a_exam' || id === 'a_match' || id.startsWith('a_mix');
function quizPool(sec) {
  if (!sec && _quizPool) return _quizPool;
  const list = GAMES.filter(g => g.part === 'A' && !isMeta(g.id) && (!sec || g.sec === sec));
  const out = [], seen = new Set();
  collectKey(list).forEach(d => d.q.forEach(it => {
    if (!it || !it.options || it.options.length < 2 || it.options.filter(o => o.ok).length !== 1 || !it.q) return;
    if (seen.has(it.q)) return; seen.add(it.q); out.push(it);
  }));
  const extra = typeof MIXQ !== 'undefined' ? (sec ? (MIXQ[sec] || []) : Object.values(MIXQ).flat()) : [];
  extra.forEach(it => { if (!seen.has(it.q)) { seen.add(it.q); out.push(it); } });
  if (!sec) _quizPool = out; return out;
}
function mixRun(root, ctx, pool, n) {
  const all = shuffle(pool); let pos = 0;
  const ctx2 = Object.assign({}, ctx, { finish: (pct, extra) => { ctx.finish(pct, extra); const mb = $('#moreq', root); if (mb) mb.onclick = () => { root.innerHTML = ''; round(); window.scrollTo(0, 0); }; } });
  function round() {
    const chunk = all.slice(pos, pos + n); pos += n; const left = all.length - pos;
    const after = left > 0 ? `<div class="card center"><b>עברתם על ${pos} מתוך ${all.length} שאלות.</b><button class="btn primary block" id="moreq" style="margin-top:10px">➡ עוד ${Math.min(n, left)} שאלות (נשארו ${left})</button></div>` : `<div class="card center">🎉 עברתם על כל ${all.length} השאלות!</div>`;
    runQuiz(root, ctx2, chunk, { after });
  }
  round();
}

registerGame({
  id: 'a_match', part: 'A', sec: 'review', icon: '🧩', title: 'תמונה, מעבדה וסיפור', desc: 'לכל ממצא מוצאים את דף המעבדה ואת הסיפור של אותו אדם.',
  learned: ['אבחנה היא התאמה בין מה שרואים, מה ששומעים ומה שמודדים.', 'ממצא אחד יכול לרמוז, אבל שלושת המקורות יחד מבססים.'],
  mount(root, ctx) {
    const L = o => `<table class="lab small"><tbody>${Object.entries(o).map(([k, v]) => `<tr><td>${LAB[k].n}</td><td class="v ${labFlag(k, v, 'F')}">${labFmt(k, v)}</td></tr>`).join('')}</tbody></table>`;
    runStages(root, ctx, [stage('התאמה משולשת', tripleMatch, { tag: 'diag_key', items: [
      { pic: 'find_exoph', ic: '👁️', finding: 'עיניים בולטות, והלובן נראה מעל ומתחת לקשתית.', lab: L({ TSH: 0.01, T4: 19.8, TRAB: 11 }), story: 'בת 29. ירדה 6 ק"ג למרות שאוכלת יותר, לא נרדמת, והידיים רועדות.', dx: 'מחלת גרייבס', why: 'בלט עיניים עם יתר פעילות ונוגדנים לקולטן.' },
      { pic: 'find_moon', ic: '🌕', finding: 'פנים עגולות, ושומן שהצטבר בעורף.', lab: L({ CORT: 38, ACTH: 3, GLU: 148, K: 3.3 }), story: 'בת 50. עלתה במשקל, מתקשה לקום מכיסא, ונחבלת בקלות.', dx: 'תסמונת קושינג שמקורה ביותרת הכליה', why: 'עודף קורטיזול עם ACTH מדוכא.' },
      { pic: 'ill_pigment', ic: '🟤', finding: 'קמטי כף היד כהים במיוחד. גם בחניכיים יש התכהות.', lab: L({ CORT: 2.8, ACTH: 380, NA: 128, K: 5.9 }), story: 'בת 36. חלשה, ירדה במשקל, מסוחררת כשקמה, ומחפשת אוכל מלוח.', dx: 'מחלת אדיסון', why: 'היפרפיגמנטציה, נתרן נמוך ואשלגן גבוה, ו-ACTH גבוה.' },
      { pic: 'find_acro', ic: '🖐️', finding: 'תווי פנים גסים: אף ושפתיים עבים ורווחים בין השיניים. גם הטבעת כבר לא עוברת את הפרק.', lab: L({ IGF1: 690, GHOGTT: 5.2, GLU: 118 }), story: 'בן 46. בתמונות מלפני עשר שנים הפנים נראות אחרת. נוחר מאוד, והנעליים קטנו עליו.', dx: 'אקרומגליה', why: 'צמיחת קצות הגוף, IGF-1 גבוה ו-GH שלא מדוכא.' },
      { pic: 'ill_goiter', ic: '🦋', finding: 'נפיחות בקדמת הצוואר, והפנים מעט נפוחות.', lab: L({ TSH: 22, T4: 3.0, TPO: 480 }), story: 'בת 55. קר לה תמיד, עייפה, עלתה במשקל ויש לה עצירות.', dx: 'השימוטו', why: 'תת-פעילות ראשונית עם נוגדנים, ואפשרי זפק.' },
    ] })]);
  },
});

registerGame({
  id: 'a_review', part: 'A', sec: 'review', icon: '🔁', title: 'חזרה על מה שטעיתי', desc: 'חידון קצר שנבנה מהנושאים שבהם טעיתם',
  teacherNote: 'המשחק בוחר שאלות מהנושאים שהתלמיד טעה בהם הכי הרבה (לפי רישום הטעויות במכשיר שלו). אם עוד אין טעויות, מוצגות שאלות מעורבות.',
  learned: ['חזרה ממוקדת על הנקודות החלשות חוסכת זמן לימוד.', 'כל טעות היא מידע: היא מראה בדיוק איפה צריך לחזק.'],
  mount(root, ctx) {
    const pool = quizPool(), ptags = new Set(pool.map(q => q.tag)), mis = Object.entries(Store.d.mistakes).sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(k => ptags.has(k)), top = mis.slice(0, 4);
    let items = shuffle(pool.filter(q => top.includes(q.tag))).slice(0, 8);
    if (items.length < 5) items = items.concat(shuffle(pool.filter(q => !items.includes(q))).slice(0, 6 - items.length));
    const msg = top.length ? `לפי הטעויות שלכם, נחזור על: <b>${top.map(k => TAGS[k] || k).join(', ')}</b>.` : 'עוד אין לכם טעויות רשומות (או שאתם פשוט מצוינים). הנה שאלות מעורבות לחזרה.';
    root.insertAdjacentHTML('afterbegin', say(msg, 'think'));
    runQuiz(root, ctx, items);
  },
});

registerGame({
  id: 'a_exam', part: 'A', sec: 'review', icon: '📝', title: 'מיני בחינה מסכמת', desc: 'שתים עשרה שאלות מעורבות מכל הקטעים. ציון ותעודה',
  teacherNote: 'בחינה קצרה של 12 שאלות שנבחרות אקראית מכל שאלות חלק א׳. תלמיד שציונו 70 ומעלה יכול להוריד תעודת הצטיינות.',
  learned: ['שאלות מכל נושאי החלק מראות מה כבר יושב ומה עדיין דורש חיזוק.', 'מי שציונו נמוך כדאי שישחק שוב את המשחק של הנושא וישוב לבחינה.'],
  mount(root, ctx) {
    root.insertAdjacentHTML('afterbegin', say('בחינה מסכמת! שאלות מכל הנושאים. בהצלחה!', 'wink'));
    runQuiz(root, ctx, shuffle(quizPool()).slice(0, 12));
  },
});

const MIXES = [
  ['a_mix_basics', 'basics', 'תרגול מעורב: יסודות'], ['a_mix_pit', 'pit', 'תרגול מעורב: יותרת המוח'], ['a_mix_thyroid', 'thyroid', 'תרגול מעורב: בלוטת התריס'],
  ['a_mix_adrenal', 'adrenal', 'תרגול מעורב: יותרת הכליה'], ['a_mix_calcium', 'calcium', 'תרגול מעורב: סידן'], ['a_mix_pancreas', 'pancreas', 'תרגול מעורב: לבלב וסוכרת'], ['a_mix_all', 'review', 'תרגול מעורב: הכול ביחד'],
];
MIXES.forEach(([id, sec, title]) => registerGame({
  id, part: 'A', sec, icon: id === 'a_mix_all' ? '🎲' : '🎯', title, desc: id === 'a_mix_all' ? 'כל שאלות הרב-ברירה, בלי לדעת מראש מאיזה נושא' : 'כל שאלות הרב-ברירה של הקטע, בסדר אקראי',
  teacherNote: 'חידון רב-ברירה שכולל את כל השאלות של הנושא, בסדר אקראי ובתשובות מעורבבות, ב-20 שאלות בכל פעם. אפשר לשלוח לתלמידים קישור ישיר (בדף המורה).',
  learned: ['תרגול מעורב מחזק זיכרון לטווח ארוך.', 'שאלות בסדר לא צפוי מראות מה באמת יושב.'],
  mount(root, ctx) {
    const pool = id === 'a_mix_all' ? quizPool() : quizPool(sec);
    root.insertAdjacentHTML('afterbegin', say(`כאן ${pool.length} שאלות רב-ברירה, בסדר אקראי. נעבור עליהן ב-20 בכל סבב.`, 'wink'));
    mixRun(root, ctx, pool, 20);
  },
}));

/* ===== מפתח תשובות: נאסף אוטומטית מהמשחקים (חלק א׳) + סיכום לחלקים ב׳ וג׳ ===== */
/* חילוץ שאלות שמוסתרות מאחורי שלבי משחק: קוראים את מערכי השאלות מקוד הפונקציה עצמה */
function litEnd(src, start) {
  let d = 0, q = null;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; }
    else if (c === "'" || c === '"' || c === '`') q = c;
    else if (c === '[' || c === '{' || c === '(') d++;
    else if (c === ']' || c === '}' || c === ')') { d--; if (d === 0) return i + 1; }
  }
  return -1;
}
function litItems(src) {
  const out = [], re = /runQuiz\(\s*\w+\s*,\s*\w+\s*,\s*\[/g; let m;
  while ((m = re.exec(src))) {
    const st = m.index + m[0].length - 1, en = litEnd(src, st);
    if (en < 0) continue;
    try { const arr = new Function('fig', 'return ' + src.slice(st, en))(fig); arr.forEach(x => out.push(x)); } catch (e) { }
  }
  return out;
}
function collectKey(list) {
  const names = ['runStages', 'runQuiz', 'mcq', 'orderGame', 'binGame', 'matchGame', 'sortGame', 'predictTable'].concat(Object.keys(ACT_KEYS));
  const saved = {}; names.forEach(n => saved[n] = window[n]);
  const res = []; let cur = null;
  const dummy = () => document.createElement('div');
  const go = fn => { try { fn(); } catch (e) { } };
  window.runStages = (root, ctx, stages) => { stages.forEach(st => go(() => st.run(dummy(), () => { }))); };
  window.runQuiz = (root, ctx, items) => { items.forEach(it => cur.q.push(it)); };
  window.mcq = (p, spec) => { cur.q.push(spec); return dummy(); };
  window.orderGame = (r, o) => { cur.o.push(o.steps); go(() => o.onDone && o.onDone(100)); };
  window.binGame = (r, o) => { cur.b.push(o); go(() => o.onDone && o.onDone(100)); };
  window.sortGame = (r, o) => { cur.b.push(o); go(() => o.onDone && o.onDone(100)); };
  window.matchGame = (r, o) => { cur.m.push(o.pairs); go(() => o.onDone && o.onDone(100)); };
  window.predictTable = (r, o) => { (cur.p = cur.p || []).push(o); go(() => o.onDone && o.onDone(100)); };
  Object.keys(ACT_KEYS).forEach(n => { window[n] = (r, o) => { cur.x.push(ACT_KEYS[n](o || {})); go(() => o && o.onDone && o.onDone(100)); }; });
  (list || GAMES.filter(g => g.part === 'A' && g.id !== 'a_review' && g.id !== 'a_exam' && !g.id.startsWith('a_mix'))).forEach(g => {
    cur = { g, q: [], o: [], b: [], m: [], x: [] };
    const root = dummy();
    go(() => g.mount(root, { game: g, root, teacher: true, finish() { } }));
    go(() => litItems(g.mount.toString()).forEach(it => { if (!cur.q.some(x => x.q === it.q)) cur.q.push(it); }));
    res.push(cur);
  });
  names.forEach(n => window[n] = saved[n]);
  return res;
}

/* ---- main.js ---- */
'use strict';
/* ===== ניווט ומסכים ראשיים ===== */
const PARTS = {
  A: { l: 'א׳', t: 'לומדים לפי צירים', d: 'הורמונים, צירים ומחלות: סימולטורים, חידות וחקירות', col: 'var(--primary)', ic: '📘' },
  B: { l: 'ב׳', t: 'מעבדה אבחנתית', d: 'מקבלים בדיקות ומחליטים מה האבחנה. כל הנושאים מעורבים', col: 'var(--teal)', ic: '🧪' },
  C: { l: 'ג׳', t: 'משמרת במיון', d: 'מטופלים שלמים: שיחה, בדיקות, אבחנה וטיפול', col: 'var(--violet)', ic: '🚑' },
};
const SECS = {
  basics: ['🧬 יסודות: שליחים בגוף', 'מהו הורמון, איך הוא פועל, ואיך הגוף שומר על איזון'],
  pit: ['🧠 היפותלמוס ויותרת המוח', 'המפקדה: GH, פרולקטין, ADH ותפלת השתן'],
  thyroid: ['🦋 בלוטת התריס', 'ציר התריס, יתר ותת-פעילות, יוד וסקר'],
  adrenal: ['⛰️ יותרת הכליה', 'קליפה וליבה, קושינג, אדיסון ומשבר'],
  calcium: ['🦴 משק הסידן ויותרת התריס', 'PTH, ויטמין D וקלציטונין'],
  pancreas: ['🍬 לבלב וסוכרת', 'מעבדת הסוכר, סוגי סוכרת, אבחון וסיבוכים'],
  review: ['🏁 מחברים הכול', 'חזרה על טעויות ובחינה מסכמת'],
};
const view = () => $('#view');
const activeParts = () => Object.keys(PARTS).filter(k => GAMES.some(g => g.part === k));

function themeInit() { try { const t = localStorage.getItem('endolab_theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) { } }
function setTheme(t) { try { if (t === 'auto') { localStorage.removeItem('endolab_theme'); delete document.documentElement.dataset.theme; } else { localStorage.setItem('endolab_theme', t); document.documentElement.dataset.theme = t; } } catch (e) { } }
themeInit();

function shell() {
  document.title = CFG.TITLE;
  document.body.classList.toggle("tmode", IS_TEACHER);
  document.body.innerHTML = `${IS_TEACHER ? '<div class="tbanner" role="status"><b>🎓 מצב מורה</b><span>עם הערות למורה וסימון תשובות נכונות</span></div>' : ''}<header class="topbar"><div class="brand" id="logo"><span style="width:34px;height:34px;display:inline-block">${ART.mascot_happy ? `<img src="${ART.mascot_happy}" alt="" style="width:100%;height:100%">` : mascotSVG('happy')}</span><span>${CFG.TITLE}</span></div><div class="sp"></div>${IS_TEACHER ? '<span class="chip t">🎓 דף מורה</span>' : ''}<span class="chip" id="stars" ${IS_TEACHER ? 'style="display:none"' : ''}>⭐ 0</span><button class="chip" id="snd" type="button" aria-label="צלילים">${Snd.on ? '🔊' : '🔇'}</button></header>
  <main class="page" id="view"></main>
  <footer class="credit">פותח על ידי אורי העליון</footer>
  <nav class="nav" aria-label="ניווט ראשי" ${TLOCK ? 'style="display:none"' : ''}>${((IS_TEACHER ? [['home', '🎓', 'מורה'], ['a', '📘', 'חלק א׳'], ['b', '🧪', 'חלק ב׳'], ['c', '🚑', 'חלק ג׳'], ['key', '📋', 'מפתח']] : [['home', '🏠', 'בית'], ['a', '📘', 'א׳ חזרה'], ['b', '🧪', 'ב׳ אבחון'], ['c', '🚑', 'ג׳ מיון'], ['me', '👤', 'אני']]).filter(n => !/^[abc]$/.test(n[0]) || activeParts().includes(n[0].toUpperCase())).filter(n => !LOCK || n[0] === 'me' || (n[0] !== 'home' && allowedParts().includes(n[0])))).map(n => `<a href="#/${n[0]}" data-n="${n[0]}"><span class="ic">${n[1]}</span><span>${n[2]}</span></a>`).join('')}</nav>`;
  $('#snd').onclick = () => { const on = Snd.toggle(); $('#snd').textContent = on ? '🔊' : '🔇'; if (on) Snd.play('ok'); };
  $('#logo').onclick = () => location.hash = LOCK ? '#/' + allowedParts()[0] : '#/home';
}
function updateTop(route) {
  if (!IS_TEACHER) $('#stars').textContent = '⭐ ' + Store.totalStars();
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.n === route));
}

const gameAllowed = g => !LOCK || ONLY.includes(g.part.toLowerCase()) || ONLY.includes(g.id.toLowerCase());
const allowedParts = () => ['a', 'b', 'c'].filter(p => activeParts().includes(p.toUpperCase())).filter(p => GAMES.some(g => g.part.toLowerCase() === p && gameAllowed(g)));
function gamesOfPart(p) { return GAMES.filter(g => g.part === p && gameAllowed(g) && (IS_TEACHER || !g.teacherOnly)); }
function nameCard(redraw) {
  return Store.d.name ? '' : `<div class="card"><h3>איך קוראים לך?</h3><p class="muted small">אפשר גם כינוי. השם נשמר רק במכשיר שלך, ונשלח למורה רק אם תלחצו על "שליחת תוצאות".</p><input type="text" id="nm" placeholder="שם או כינוי" maxlength="30" autocomplete="off"><div style="height:8px"></div><input type="text" id="cl" placeholder="כיתה (לא חובה)" maxlength="12" autocomplete="off"><button class="btn primary block" id="sv" style="margin-top:10px">נתחיל! 🚀</button></div>`;
}
function bindName(redraw) { const sv = $('#sv'); if (sv) sv.onclick = () => { const n = $('#nm').value.trim(); if (!n) { toast('כתבו שם או כינוי'); return; } Store.setName(n, $('#cl').value); redraw(); }; }
function partProgress(p) { const g = gamesOfPart(p); const d = g.filter(x => Store.stars(x.id) > 0).length; return { d, n: g.length, pct: g.length ? Math.round(100 * d / g.length) : 0 }; }
function tile(g) { const done = Store.stars(g.id) > 0; return `<button class="tile${done ? ' done' : ''}" data-g="${g.id}">${done ? '<span class="chk" aria-label="הושלם">✓</span>' : ''}${starsHTML(Store.stars(g.id))}<span class="ic">${g.icon}</span><span class="t">${g.title}</span><span class="d">${g.desc}</span></button>`; }

function heroBg(g) { return ART.hero_bg ? `background:linear-gradient(135deg,${g}),url(${ART.hero_bg}) center/cover` : ''; }
function home() {
  if (IS_TEACHER) { teacherPage(view()); return; }
  const hasName = !!Store.d.name;
  const prog = activeParts().map(k => ({ k, ...partProgress(k) }));
  const next = GAMES.find(g => !g.teacherOnly && !Store.stars(g.id));
  view().innerHTML = `<div class="hero" style="${heroBg('rgba(67,53,143,.66),rgba(10,120,130,.5)')}">${mascot('wow')}<div><h1>${hasName ? 'היי ' + esc(Store.d.name) + '! 👋' : 'ברוכים הבאים למעבדה האנדוקרינית'}</h1><p>לומדים את ההורמונים והצירים: שוברים, חוקרים, מאבחנים ומטפלים.</p></div></div>
    ${hasName ? '' : `<div class="card"><h3>איך קוראים לך?</h3><p class="muted small">אפשר גם כינוי. השם נשמר רק במכשיר שלך, ונשלח למורה רק אם תלחצו על "שליחת תוצאות".</p>
      <input type="text" id="nm" placeholder="שם או כינוי" maxlength="30" autocomplete="off"><div style="height:8px"></div><input type="text" id="cl" placeholder="כיתה (לא חובה)" maxlength="12" autocomplete="off">
      <button class="btn primary block" id="sv" style="margin-top:10px">נתחיל! 🚀</button></div>`}
    ${next ? `<button class="tile" data-g="${next.id}" style="width:100%;min-height:0;flex-direction:row;align-items:center;gap:14px"><span class="ic">${next.icon}</span><span><span class="d">המשך מהמקום שעצרת</span><br><span class="t">${next.title}</span></span></button>` : '<div class="card center">🎉 סיימתם את כל המשחקים! אפשר לשפר ציונים או לשלוח למורה.</div>'}
    <div class="part"><h2 style="margin:0">${activeParts().length > 1 ? 'החלקים' : 'חלק א׳'}</h2></div>
    ${prog.map(p => `<a href="#/${p.k.toLowerCase()}" class="card" style="display:block;text-decoration:none;color:inherit;border-inline-start:6px solid ${PARTS[p.k].col}"><div class="row sp"><div class="row"><span style="font-size:2rem">${PARTS[p.k].ic}</span><div><h3 style="margin:0">חלק ${PARTS[p.k].l} – ${PARTS[p.k].t}</h3><div class="muted small">${PARTS[p.k].d}</div></div></div></div><div class="bar" style="margin-top:12px"><i style="width:${p.pct}%"></i></div><div class="small muted" style="margin-top:4px">${p.d} מתוך ${p.n} הושלמו</div></a>`).join('')}
    ${hasName && Object.keys(Store.d.games).length ? '<button class="btn block" id="shr">📤 שליחת התוצאות למורה</button>' : ''}
    <p class="small muted center" style="margin-top:18px">כלי לימוד המבוסס על תוכנית הלימודים, על ספר הלימוד הרשמי באנדוקרינולוגיה ועל ספר המגמה. המקרים והערכים להמחשה לימודית בלבד ואינם תחליף לייעוץ רפואי.</p>`;
  const sv = $('#sv'); if (sv) sv.onclick = () => { const n = $('#nm').value.trim(); if (!n) { toast('כתבו שם או כינוי'); return; } Store.setName(n, $('#cl').value); home(); };
  const sh = $('#shr'); if (sh) sh.onclick = shareResultsModal;
}

function journeyMap(gs) {
  const nodes = gs.filter(g => g.sec !== 'review' && !g.id.startsWith('a_mix')); if (!nodes.length) return '';
  const done = nodes.map(g => Store.stars(g.id) > 0), nowI = done.indexOf(false), nd = done.filter(Boolean).length;
  return `<div class="card journey"><h3 style="margin-top:0">🗺️ מסע ההורמון</h3><p class="small muted" style="margin-top:0">כל משחק הוא תחנה. ${nowI < 0 ? 'סיימתם את כל המסע! 🎉' : `ההורמון ממשיך לתחנה הבאה (${nd} מתוך ${nodes.length} הושלמו).`}</p>
    <div class="jmap">${nodes.map((g, i) => `<button class="jn ${done[i] ? 'done' : ''} ${i === nowI ? 'now' : ''}" data-g="${g.id}" aria-label="${g.title}">${i === nowI && (ART.mascot_happy) ? `<img class="jdemi" src="${ART.mascot_happy}" alt="">` : ''}<span class="jic">${done[i] ? '✅' : g.icon}</span><span class="jt">${g.title.split(':')[0]}</span></button>`).join('')}</div></div>`;
}
function partPage(p) {
  const P = PARTS[p], gs = gamesOfPart(p);
  let h = `<div class="hero" style="${ART.hero_bg ? heroBg(p === 'A' ? 'rgba(67,53,143,.66),rgba(10,120,130,.5)' : p === 'B' ? 'rgba(15,110,115,.65),rgba(26,90,150,.5)' : 'rgba(110,70,200,.65),rgba(60,40,140,.5)') : 'background:linear-gradient(135deg,' + (p === 'A' ? '#5b4bb7,#35296f' : p === 'B' ? '#0f9b95,#1a6fa0' : '#7a4fd6,#4b2f9c') + ')'}">${mascot(p === 'C' ? 'think' : 'happy')}<div><h1>חלק ${P.l}: ${P.t}</h1><p>${P.d}</p></div></div>`;
  if (p === 'A') {
    h += `<div class="card soft small">📘 כאן לומדים ומתרגלים לפי צירים. בכל קטע יש כרטיסי סיכום לכל מחלה, משחקים וסימולטורים, ובסופו תרגול מעורב. אפשר לעבוד לפי הסדר או לדלג.</div>`;
    h += `<div class="card soft small">⭐ <b>מה אומרים הכוכבים?</b> הם הציון הכי גבוה שקיבלתם במשחק: שלושה כוכבים מ-90%, שניים מ-70%, כוכב אחד מ-40%. אפשר לשחק שוב כדי להשיג עוד. בסוף כל נושא יש גם תרגול מעורב.</div>`;
    Object.keys(SECS).forEach(s => { const g = gs.filter(x => x.sec === s); if (!g.length) return; h += `<div class="part" id="sec-${s}"><h2 style="margin:0">${SECS[s][0]}</h2></div><p class="muted small" style="margin-top:0">${SECS[s][1]}</p>${typeof sectionCardsBtn === 'function' ? sectionCardsBtn(s) : ''}<div class="grid">${g.map(tile).join('')}</div>`; });
  } else if (p === 'B') {
    h += `<div class="card soft"><b>איך זה עובד?</b> מקבלים תוצאות בדיקות דם ושתן ובוחרים: מה האבחנה? כל רמה קשה יותר מקודמתה.</div><div class="grid">${gs.map(tile).join('')}</div>
      <details class="card" style="margin-top:14px"><summary><b>📋 כרטיס עזר: ערכי ייחוס</b></summary><div style="margin-top:10px">${refTable()}<p class="small muted">הטווחים להמחשה ומשתנים בין מעבדות. T4, T3 ו-TSH לפי הטבלה בספר הלימוד.</p></div></details>`;
  } else {
    h += `<div class="card soft small">🚑 לכל מטופל: אנמנזה, בדיקה גופנית ותוצאות בדיקות, ואז אבחנה, סיבה וטיפול.</div><div class="grid">${gs.map(tile).join('')}</div>`;
  }
  if (LOCK && !IS_TEACHER) h = h.replace('</div></div>', '</div></div>' + nameCard(), 1);
  view().innerHTML = h;
  if (LOCK && !IS_TEACHER) bindName(() => partPage(p));
}
function refTable() {
  const keys = REF_KEYS;
    return `<div class="small muted" style="margin-bottom:6px">הטווחים משתנים בין מעבדות, והמוצגים כאן הם ערכים מקובלים להמחשה. לחצו על ? להסבר.</div><table class="lab"><thead><tr><th>בדיקה</th><th>נשים</th><th>גברים</th></tr></thead><tbody>${keys.map(k => { const f = labRange(k, 'F'), m = labRange(k, 'M'); return `<tr><td>${LAB[k].n} <span class="muted small">${LAB[k].u}</span> ${labQ(k)}</td><td class="r"><bdi>${f[0]}–${f[1]}</bdi></td><td class="r"><bdi>${m[0]}–${m[1]}</bdi></td></tr>${labHelpRow(k, 3)}`; }).join('')}</tbody></table>`;
}

function mePage() {
  const d = Store.d, gs = GAMES.filter(g => d.games[g.id]);
  const mis = Object.entries(d.mistakes).sort((a, b) => b[1] - a[1]).slice(0, 6);
  view().innerHTML = `<h1>👤 אני</h1>
    <div class="card"><h3>הפרטים שלי</h3><input type="text" id="nm" value="${esc(d.name)}" placeholder="שם או כינוי" maxlength="30"><div style="height:8px"></div><input type="text" id="cl" value="${esc(d.cls)}" placeholder="כיתה (לא חובה)" maxlength="12"><button class="btn primary block" id="sv" style="margin-top:10px">שמירה</button></div>
    <div class="card"><h3>ההתקדמות שלי · ⭐ ${Store.totalStars()}</h3>${gs.length ? gs.map(g => `<div class="meter"><div class="nm small">${g.title}</div><div class="bar"><i style="width:${d.games[g.id].best}%"></i></div><b class="small" style="width:44px;text-align:end">${d.games[g.id].best}%</b></div>`).join('') : '<p class="muted">עוד לא שיחקתם. בואו נתחיל! 🎮</p>'}</div>
    ${mis.length ? `<div class="card"><h3>על מה כדאי לחזור?</h3>${mis.map(([k, n]) => `<div class="row sp" style="margin:6px 0"><span>${TAGS[k] || k}</span><span class="pill y">${n} טעויות</span></div>`).join('')}</div>` : ''}
    <button class="btn block" id="shr">📤 שליחת התוצאות למורה</button>
    <div class="card" style="margin-top:14px"><h3>מראה</h3><div class="seg"><button data-th="auto">אוטומטי</button><button data-th="light">בהיר</button><button data-th="dark">כהה</button></div></div>
    <button class="btn ghost block" id="rs">🗑️ איפוס כל הנתונים במכשיר</button>
    <p class="small muted center" style="margin-top:14px">הנתונים שלכם נשמרים רק בדפדפן במכשיר הזה.</p>`;
  $('#sv').onclick = () => { Store.setName($('#nm').value, $('#cl').value); toast('נשמר ✅'); updateTop('me'); };
  $('#shr').onclick = () => { if (!Store.d.name) { toast('הוסיפו קודם שם'); return; } shareResultsModal(); };
  $('#rs').onclick = () => { if (confirm('למחוק את השם, הציונים וההתקדמות במכשיר הזה?')) { Store.reset(); mePage(); updateTop('me'); } };
  on(view(), 'click', '[data-th]', (e, b) => { setTheme(b.dataset.th); toast('עודכן'); });
}

function router() {
  const h = location.hash.replace(/^#\/?/, '') || 'home', [r, id] = h.split('/');
  window.scrollTo(0, 0);
  if (LOCK) { const ap = allowedParts(), okG = r === 'g' && gameById(id) && gameAllowed(gameById(id)); if (!(r === 'me' || okG || ap.includes(r))) { location.replace('#/' + ap[0]); return; } }
  if (TGAME) { mountGame(BAKED, view()); return; }
  if (TPART && !(r === 'g' || r === BAKED)) { location.replace('#/' + BAKED); return; }
  if (r === 'g') { updateTop('a'); const g = gameById(id); $$('.nav a').forEach(a => a.classList.toggle('on', g && a.dataset.n === g.part.toLowerCase())); mountGame(id, view()); return; }
  updateTop(r);
  if (r === 'home') home(); else if (r === 'a' || r === 'b' || r === 'c') partPage(r.toUpperCase()); else if (r === 'me') mePage(); else if (r === 'key' && IS_TEACHER) keyPage(view()); else if (r === 'certs' && IS_TEACHER) certsPage(view()); else home();
}
document.addEventListener('click', e => { const q = e.target.closest('.qm'); if (q) { const nx = q.closest('tr').nextElementSibling; if (nx && nx.classList.contains('hrow')) { nx.hidden = !nx.hidden; q.setAttribute('aria-expanded', String(!nx.hidden)); } return; } const t = e.target.closest('[data-g]'); if (t) { location.hash = '#/g/' + t.dataset.g; } });
window.addEventListener('hashchange', router);
shell(); router();
