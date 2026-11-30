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

/* ---- partC.js ---- */
'use strict';
/* ===== חלק ג׳: משמרת במיון. 10 מטופלים: 5 קלאסיים ו-5 מאתגרים (מצבי חירום).
   ניקוד: אבחנה 50, סיבה 20, טיפול 30. הערכים להמחשה. ===== */
const TESTS = {
  gluc: { n: 'גלוקוז וקטונים', ic: '🍬' }, lytes: { n: 'אלקטרוליטים ותפקוד כליה', ic: '🩸' }, gas: { n: 'גזים בדם', ic: '🫁' }, thy: { n: 'תפקודי תריס', ic: '🦋' },
  adr: { n: 'קורטיזול ו-ACTH', ic: '⛰️' }, ca: { n: 'סידן, זרחן ו-PTH', ic: '🦴' }, a1c: { n: 'HbA1c ו-C-peptide', ic: '📊' }, urine: { n: 'בדיקת שתן', ic: '🧪' }, cbc: { n: 'ספירת דם ותרביות', ic: '🔴' }, ecg: { n: 'א.ק.ג', ic: '💓' }, img: { n: 'הדמיה', ic: '📡' },
};
const TEST_KEYS = { gluc: ['GLUR'], lytes: ['NA', 'K', 'CREA'], gas: ['PH', 'HCO3'], thy: ['TSH', 'T4', 'T3', 'TRAB', 'TPO'], adr: ['CORT', 'ACTH'], ca: ['CA', 'PHOS', 'PTH'], a1c: ['A1C', 'CPEP'] };
const CDX = {
  graves: 'מחלת גרייבס', hashi: 'תת-פעילות תריס (השימוטו)', t2d: 'סוכרת מסוג 2', cush: 'תסמונת קושינג מנטילת סטרואידים', pth1: 'יתר פעילות ראשונית של יותרת התריס',
  crisis: 'משבר אדיסוני', storm: 'משבר תירוטוקסי', dka: 'קטואצידוזיס סוכרתית (DKA)', hypogly: 'היפוגליקמיה', hypoca: 'היפוקלצמיה מתת-פעילות יותרת התריס',
};
const CDX_TAG = { graves: 'hyperthy', hashi: 'hypothy', t2d: 'dm', cush: 'cushing', pth1: 'pth', crisis: 'crisis', storm: 'urgent', dka: 'dmcomp', hypogly: 'dmcomp', hypoca: 'pth' };
const CDX_CARD = { graves: 'graves', hashi: 'hashimoto', t2d: 't2d', cush: 'cushing', pth1: 'hyperpth', crisis: 'addison', storm: 'graves', dka: 't1d', hypogly: 't1d', hypoca: 'hypopth' };
const CKEY = {
  graves: 'TSH מדוכא ו-T4 גבוה, יחד עם נוגדנים לקולטן ובלט עיניים.', hashi: 'TSH גבוה ו-T4 נמוך עם נוגדני anti-TPO.', t2d: 'סוכר ו-HbA1c בטווח הסוכרת, עם C-peptide גבוה ובלי קטונים.', cush: 'מראה של עודף קורטיזול עם קורטיזול עצמי ו-ACTH נמוכים, ונטילת סטרואידים.', pth1: 'סידן ו-PTH גבוהים יחד, עם תפקוד כליה תקין.',
  crisis: 'לחץ דם נמוך, היפוגליקמיה, נתרן נמוך ואשלגן גבוה, על רקע חסר קורטיזול.', storm: 'חום, דופק מהיר מאוד ושינוי בהכרה אצל מי שיש לו יתר פעילות תריס.', dka: 'סוכר גבוה, קטונים וחמצת.', hypogly: 'תסמינים עצביים והזעה עם גלוקוז נמוך מאוד, שמשתפרים עם סוכר.', hypoca: 'סידן ו-PTH נמוכים וזרחן גבוה אחרי ניתוח בצוואר.',
};
const O = (t, ok, why) => ({ t, ok: !!ok, why: why || '' });

const CASES = [
  { id: 'c1', name: 'מאיה', age: 26, sex: 'F', emoji: '👩', dx: 'graves', cc: 'דפיקות לב כבר כמה שבועות, וירדתי במשקל בלי לנסות.', quip: 'לא מצליחה לשבת בשקט על המיטה.',
    vitals: { hr: 118, bp: '138/70', spo2: 99, temp: 37.2 },
    hist: [['למה עוד שמת לב?', '"חם לי כל הזמן, אני מזיעה, והידיים רועדות."'], ['איך התיאבון והמשקל?', '"אוכלת המון, וירדתי 6 קילו."'], ['איך השינה ומצב הרוח?', '"כמעט לא ישנה. עצבנית בלי סיבה."'], ['יש מחלות במשפחה?', '"לאמא יש מחלה אוטואימונית."']],
    exam: ['זפק אחיד ורך', 'עיניים בולטות', 'עור חם ולח', 'רעד עדין בידיים. הדופק סדיר ומהיר'], examArt: 'find_exoph',
    vals: { TSH: 0.01, T4: 20.6, T3: 330, TRAB: 12.4, GLUR: 102, NA: 139, K: 4.1, CREA: 0.6 }, res: { ecg: 'קצב סינוס מהיר, 118 לדקה. אין פרפור.', cbc: 'ספירת דם תקינה.' },
    must: ['thy'], useful: ['thy', 'gluc', 'lytes', 'ecg', 'cbc'],
    cause: ['מה הסיבה?', [O('נוגדנים שמפעילים את הקולטן ל-TSH', 1, 'הם מגרים את הבלוטה בלי תלות במשוב.'), O('אדנומה ביותרת המוח שמפרישה TSH', 0, 'אז TSH היה גבוה.'), O('נטילת תירוקסין בעודף', 0, 'הנוגדנים, הזפק ובלט העיניים לא מתאימים.'), O('חסר ביוד בתזונה', 0, 'חסר יוד גורם לתת-פעילות.')]],
    tx: [O('תרופה שחוסמת ייצור הורמוני תריס, וחוסם בטא להאטת הדופק, עם מעקב', 1, 'מטפלים בהורמון ובתסמינים. בהמשך שוקלים גם יוד רדיואקטיבי או ניתוח.'), O('תירוקסין יומי', 0, 'יחמיר את העודף.'), O('כדורי יוד במינון גבוה כטיפול יחיד לאורך זמן', 0, 'זה לא טיפול ארוך טווח בגרייבס.'), O('חוסם בטא בלבד, בלי מעקב', 0, 'מרגיע תסמינים אבל לא מוריד את ההורמון.')],
    teach: 'גרייבס: יתר פעילות עם נוגדנים לקולטן. בלט עיניים אופייני במיוחד לה. TSH נמוך כי המשוב עובד, אבל לא משפיע על הנוגדנים.' },
  { id: 'c2', name: 'ציפורה', age: 63, sex: 'F', emoji: '👵', dx: 'hashi', cc: 'אני עייפה כל כך שאני נרדמת באמצע היום, וקר לי תמיד.', quip: 'עטופה בשני סוודרים באמצע אוגוסט.',
    vitals: { hr: 52, bp: '132/94', spo2: 97, temp: 35.9 },
    hist: [['כמה זמן זה נמשך?', '"כמה חודשים, ומחמיר לאט."'], ['שינוי במשקל או בעיכול?', '"עליתי 7 קילו, ויש לי עצירות, אף שאני אוכלת פחות."'], ['איך הריכוז ומצב הרוח?', '"שוכחת דברים, ואין לי חשק לכלום."'], ['אילו תרופות?', '"רק משהו ללחץ דם."']],
    exam: ['בלוטת תריס מעט מוגדלת וקשה', 'עור יבש וקר, שיער דליל', 'נפיחות בפנים ובעפעפיים', 'קול נמוך וצרוד, דופק איטי'], examArt: 'ill_goiter',
    vals: { TSH: 34, T4: 2.4, T3: 58, TPO: 720, GLUR: 92, NA: 133, K: 4.3, CREA: 0.9 }, res: { cbc: 'אנמיה קלה.', ecg: 'קצב סינוס איטי, 52 לדקה.' },
    must: ['thy'], useful: ['thy', 'lytes', 'cbc', 'ecg', 'gluc'],
    cause: ['מה הסיבה?', [O('דלקת אוטואימונית שהורסת את רקמת הבלוטה', 1, 'נוגדני anti-TPO ו-TSH גבוה.'), O('פגיעה ביותרת המוח', 0, 'אז TSH לא היה עולה.'), O('נוגדנים שמפעילים את הקולטן', 0, 'זה היה גורם ליתר פעילות.'), O('עודף יוד שמייצר יותר מדי הורמון', 0, 'ההורמון נמוך.')]],
    tx: [O('תירוקסין (Levothyroxine) בהדרגה, ובדיקת TSH אחרי כ-6 שבועות', 1, 'בגיל מבוגר מתחילים בזהירות ומעלים לפי TSH.'), O('תרופה שחוסמת ייצור הורמוני תריס', 0, 'תחמיר.'), O('כריתת הבלוטה', 0, 'הבלוטה כבר לא מתפקדת.'), O('משתנים להורדת המשקל', 0, 'לא מטפלים בסיבה.')],
    teach: 'תת-פעילות ראשונית: כל הגוף "בהילוך איטי". TSH גבוה כי אין משוב. מעקב לפי TSH.' },
  { id: 'c3', name: 'סלים', age: 54, sex: 'M', emoji: '👨', dx: 't2d', cc: 'פצע בכף הרגל שלא מחלים כבר חודש.', quip: 'אומר שזה "סתם שפשוף מהנעל".',
    vitals: { hr: 84, bp: '148/92', spo2: 98, temp: 36.9 },
    hist: [['עוד משהו שהשתנה?', '"אני קם בלילה להשתין, וצמא יותר. וגם הראייה קצת מטושטשת."'], ['הרגשת את הפצע כשנוצר?', '"האמת, לא. אשתי ראתה."'], ['אורח חיים ומשקל?', '"עבודה בישיבה. עליתי הרבה בשנים האחרונות."'], ['מחלות במשפחה?', '"לאבא ולאחות יש סוכרת."']],
    exam: ['BMI 33, השמנה בטנית', 'פצע בכף הרגל עם אודם סביבו', 'תחושה מופחתת בשתי כפות הרגליים'], examArt: 'find_foot',
    vals: { GLUR: 218, A1C: 9.1, CPEP: 4.6, NA: 138, K: 4.4, CREA: 1.1, PH: 7.39, HCO3: 24 }, res: { urine: 'גלוקוז ++, בדיקה שלילית לקטונים, מעט אלבומין.', cbc: 'לויקוציטים מעט מוגברים.' },
    must: ['gluc', 'a1c'], useful: ['gluc', 'a1c', 'urine', 'lytes', 'cbc', 'gas'],
    cause: ['מה המנגנון העיקרי?', [O('תנגודת לאינסולין, שהלבלב כבר לא מצליח לפצות עליה', 1, 'C-peptide גבוה: יש אינסולין, והתאים לא מגיבים מספיק.'), O('הרס אוטואימוני מוחלט של תאי בטא', 0, 'אז C-peptide היה נמוך מאוד.'), O('חסר ב-ADH', 0, 'לא מעלה סוכר.'), O('גידול שמפריש אינסולין', 0, 'היה גורם לסוכר נמוך.')]],
    tx: [O('טיפול בפצע ובזיהום, איזון סוכר (אורח חיים ומטפורמין, ולפי הצורך תרופות נוספות), ובדיקות עיניים, כליות ורגליים', 1, 'כבר יש סימנים לסיבוכים, ולכן הטיפול כולל מעקב רחב.'), O('רק משחה לפצע וחזרה הביתה', 0, 'הסוכר הגבוה מעכב ריפוי.'), O('דיאטה בלי שום פחמימות ובלי מעקב', 0, 'לא בטוח ולא מספיק.'), O('אנטיביוטיקה בלבד', 0, 'לא מטפלת בגורם.')],
    teach: 'סוכרת סוג 2 מתגלה לעתים רק בגלל סיבוך. נוירופתיה, זרימת דם לקויה ופגיעה בחיסון יוצרות "רגל סוכרתית".' },
  { id: 'c4', name: 'אליהו', age: 58, sex: 'M', emoji: '🧔', dx: 'cush', cc: 'אני מתקשה לקום מהכיסא, ומקבל שטפי דם מכל מכה קטנה.', quip: 'הביא שקית עם קופסאות תרופות.',
    vitals: { hr: 82, bp: '164/98', spo2: 97, temp: 36.7 },
    hist: [['מתי זה התחיל?', '"בחצי השנה האחרונה. גם הפנים התעגלו והבטן גדלה."'], ['אילו מחלות יש לך?', '"אסתמה קשה ודלקת מפרקים."'], ['אילו תרופות, כולל משאפים?', '"כבר שבעה חודשים כדורי פרדניזון במינון גבוה. לא ירדתי במינון."'], ['משהו נוסף?', '"אמרו לי שהסוכר עלה, וחטפתי שני זיהומים."']],
    exam: ['פני ירח, שומן בעורף', 'עור דק, שטפי דם ופסים סגולים', 'חולשה של שרירי הירכיים', 'השמנה בטנית וגפיים דקות'], examArt: 'ill_moon',
    vals: { CORT: 1.6, ACTH: 2, GLUR: 164, NA: 143, K: 3.6, CREA: 1.0 }, res: { img: 'CT בטן: שתי יותרות הכליה דקות. אין גוש.' },
    must: ['adr'], useful: ['adr', 'gluc', 'lytes', 'img', 'cbc'],
    cause: ['מה הסיבה?', [O('טיפול ממושך בסטרואיד במינון גבוה', 1, 'הציר מדוכא, ולכן קורטיזול עצמי ו-ACTH נמוכים.'), O('אדנומה ביותרת המוח', 0, 'ACTH היה גבוה או תקין-גבוה.'), O('גידול ביותרת הכליה', 0, 'אין גוש, והקורטיזול העצמי נמוך.'), O('מקור ACTH אקטופי', 0, 'ACTH היה גבוה מאוד.')]],
    tx: [O('הפחתה <u>הדרגתית</u> של הסטרואיד בפיקוח רופא, תוך חיפוש חלופה למחלות הרקע, ומעקב סוכר, לחץ דם ועצם', 1, 'הפסקה בבת אחת עלולה לגרום למשבר אדיסוני.'), O('להפסיק את הפרדניזון מהיום', 0, 'מסוכן מאוד: הציר מדוכא.'), O('ניתוח להסרת יותרות הכליה', 0, 'הן לא המקור.'), O('להגדיל את מינון הסטרואיד', 0, 'יחמיר.')],
    teach: 'פרדניזון עלול להצטלב בבדיקת הקורטיזול ולהעלות את התוצאה בטעות, ולכן הדגימה נלקחה לפני המנה היומית. קושינג מתרופות הוא הסוג השכיח ביותר. הסתירה "נראה כמו עודף, ובבדיקה העצמי נמוך" היא המפתח. לעולם לא מפסיקים בבת אחת.' },
  { id: 'c5', name: 'דליה', age: 57, sex: 'F', emoji: '👩‍🦳', dx: 'pth1', cc: 'כאב חזק בצד הגב, שבא בגלים.', quip: 'אומרת שזו כבר האבן השנייה.',
    vitals: { hr: 96, bp: '150/94', spo2: 99, temp: 36.8 },
    hist: [['היו לך אבנים בעבר?', '"כן, לפני שנה."'], ['איך את מרגישה בחודשים האחרונים?', '"עייפה, מצוברחת, ויש לי עצירות."'], ['שתייה והשתנה?', '"אני שותה ומשתינה הרבה."'], ['כאבים נוספים או שברים?', '"כואבות לי העצמות. שברתי את פרק היד מנפילה קטנה."']],
    exam: ['רגישות בהקשה במותן', 'ללא חום', 'חולשת שרירים קלה'],
    vals: { CA: 12.0, PHOS: 2.1, PTH: 171, CREA: 0.9, NA: 140, K: 3.8, GLUR: 96 }, res: { urine: 'דם ++. ללא ניטריט.', img: 'אולטרסאונד: אבן בשופכן. צפיפות עצם נמוכה.', ecg: 'מקטע QT מקוצר.' },
    must: ['ca'], useful: ['ca', 'lytes', 'urine', 'img', 'ecg'],
    cause: ['מה הסיבה הסבירה ביותר?', [O('אדנומה באחת מבלוטות יותרת התריס', 1, 'הסיבה השכיחה לצורה הראשונית.'), O('מחלת כליות כרונית ממושכת', 0, 'תפקוד הכליה תקין, וזה היה מתחיל כשניוני עם סידן נמוך.'), O('חסר בוויטמין D', 0, 'היה גורם לסידן נמוך או תקין.'), O('כריתת בלוטת התריס בעבר', 0, 'גורמת לתת-פעילות.')]],
    tx: [O('הקלה בכאב ונוזלים, טיפול באבן, ובירור להסרה ניתוחית של הבלוטה החולה', 1, 'הניתוח הוא הטיפול המועדף ומונע סיבוכים.'), O('תוספי סידן וויטמין D במינון גבוה', 0, 'יעלו עוד את הסידן.'), O('הגבלת שתייה', 0, 'מגבירה סיכון לאבנים.'), O('רק משככי כאבים', 0, 'הגורם יישאר.')],
    teach: 'אבנים חוזרות, עצם חלשה, עצירות ומצב רוח: חשבו על סידן. בדיקת סידן ו-PTH יחד.' },
  { id: 'c6', name: 'נטע', age: 34, sex: 'F', emoji: '👩', dx: 'crisis', urgent: true, cc: 'התעלפתי. יש לי כאבי בטן והקאות, ואני חלשה מאוד.', quip: 'בן הזוג הביא אותה על הידיים.',
    vitals: { hr: 128, bp: '76/44', spo2: 97, temp: 38.4 },
    hist: [['מה קרה בימים האחרונים?', '"יש לי שפעת קשה מאז יום ראשון."'], ['יש לך מחלות ידועות?', '"יש לי אדיסון. אני לוקחת כדורים."'], ['לקחת את הכדורים כרגיל?', '"לקחתי את המינון הרגיל, ואתמול הקאתי אותם."'], ['העלית מינון בגלל המחלה?', '"לא ידעתי שצריך."']],
    exam: ['מבולבלת וישנונית', 'לחץ דם נמוך מאוד, גפיים קרות', 'עור כהה בקפלים ובחניכיים', 'סימני התייבשות, בטן רגישה'], examArt: 'ill_pigment',
    vals: { GLUR: 46, NA: 124, K: 6.3, CREA: 1.5, CORT: 1.9, ACTH: 410 }, res: { ecg: 'גלי T גבוהים ומחודדים (אשלגן גבוה).', cbc: 'ספירה לבנה מעט מוגברת.' },
    must: ['gluc', 'lytes'], useful: ['gluc', 'lytes', 'adr', 'ecg', 'cbc'],
    cause: ['מה הצית את המשבר?', [O('מחלה חריפה בלי הגדלת מינון, ואיבוד התרופה בהקאה', 1, 'בדחק הצורך בקורטיזול עולה, והגוף לא יכול לייצר.'), O('עודף תרופת סטרואידים', 0, 'התמונה היא של חסר.'), O('אכילת יותר מדי מלח', 0, 'נתרן נמוך, לא גבוה.'), O('זריקת אינסולין בטעות', 0, 'לא מסביר את הנתרן והאשלגן.')]],
    tx: [O('מיד: הידרוקורטיזון, נוזלים עם מלח וגלוקוז לווריד, ניטור קצב לב, טיפול דחוף באשלגן הגבוה (סידן לווריד לייצוב הלב, כי יש שינויים באק"ג), וטיפול בזיהום', 1, 'לא מחכים לתוצאות קורטיזול. סידן מייצב את שריר הלב. אם צריך אינסולין להורדת האשלגן, רק יחד עם גלוקוז, כי הסוכר כבר נמוך.'), O('מחכים לתוצאות הקורטיזול ורק אז מטפלים', 0, 'העיכוב מסכן חיים.'), O('אינסולין להורדת האשלגן בלי גלוקוז', 0, 'הסוכר כבר נמוך. מסוכן מאוד.'), O('כדורים דרך הפה ושחרור הביתה', 0, 'היא מקיאה ובמצב הלם.')],
    teach: 'משבר אדיסוני: הלם, היפוגליקמיה, נתרן נמוך, אשלגן גבוה. אשלגן גבוה עם שינויים באק"ג מסכן את הלב ומטופל מיד. מניעה: הגדלת מינון במחלה, זריקת חירום וצמיד.' },
  { id: 'c7', name: 'מוחמד', age: 41, sex: 'M', emoji: '👨', dx: 'storm', urgent: true, cc: 'חום גבוה, והלב דופק כאילו הוא יוצא מהחזה.', quip: 'מנסה לקום מהמיטה שוב ושוב.',
    vitals: { hr: 174, bp: '152/64', spo2: 94, temp: 40.1 },
    hist: [['מה קרה לאחרונה?', 'אשתו: "לפני יומיים עבר טיפול שיניים עם זיהום, ומאז החמיר."'], ['יש לו מחלות?', 'אשתו: "יש לו גרייבס. הוא הפסיק את הכדורים לפני חודש."'], ['איך הוא מתנהג?', 'אשתו: "מבולבל ואגרסיבי, זה לא הוא."'], ['תסמינים נוספים?', 'אשתו: "הקאות ושלשול מהבוקר."']],
    exam: ['אי-שקט ובלבול', 'הזעה מרובה, עור חם מאוד', 'זפק ובלט עיניים', 'דופק מהיר ולא סדיר'], examArt: 'find_exoph_m',
    vals: { TSH: 0.01, T4: 24.8, T3: 520, GLUR: 138, NA: 141, K: 3.9, CREA: 1.1 }, res: { ecg: 'פרפור עליות מהיר.', cbc: 'לויקוציטוזיס.' },
    must: ['thy', 'ecg'], useful: ['thy', 'ecg', 'gluc', 'lytes', 'cbc'],
    cause: ['מה גרם להתפרצות?', [O('גרייבס לא מטופלת, וזיהום שהצית את המשבר', 1, 'הפסקת התרופה ועקה חריפה יחד.'), O('עודף תירוקסין בטעות', 0, 'הוא לא נוטל תירוקסין.'), O('חסר ביוד', 0, 'גורם לתת-פעילות.'), O('היפוגליקמיה', 0, 'אין היפוגליקמיה.')]],
    tx: [O('אשפוז בטיפול נמרץ: חוסמי בטא, תרופה אנטי-תירואידית, סטרואידים, נוזלים, הורדת חום וטיפול בזיהום. יוד מוסיפים רק אחרי התרופה האנטי-תירואידית', 1, 'מטפלים בו זמנית בכל המוקדים. יוד ניתן לפחות כשעה אחרי התרופה האנטי-תירואידית, כדי שלא ישמש חומר גלם לייצור הורמון.'), O('תרופה להורדת חום ושחרור', 0, 'מצב מסכן חיים.'), O('תירוקסין לווריד', 0, 'קטלני.'), O('רק אנטיביוטיקה והמתנה', 0, 'לא מטפלת בסערת ההורמונים.')],
    teach: 'משבר תירוטוקסי: חום, טכיקרדיה קיצונית, שינוי הכרה, עיכול. אבחנה קלינית, ולא מחכים.' },
  { id: 'c8', name: 'תומר', age: 12, sex: 'M', emoji: '🧒', dx: 'dka', urgent: true, cc: 'כואבת לי הבטן, הקאתי, ואין לי כוח לעמוד.', quip: 'ההורים חושבים שזה וירוס בטן.',
    vitals: { hr: 132, bp: '92/58', spo2: 99, temp: 37.0 },
    hist: [['איך היה בשבועות האחרונים?', 'אמא: "שותה בלי סוף, הולך לשירותים כל שעה, אפילו בלילה."'], ['שינוי במשקל?', 'אמא: "ירד 5 קילו, אף שאכל המון."'], ['מה קרה היום?', 'אבא: "הקאות, כאב בטן, והוא ישנוני."'], ['מחלות או תרופות?', 'אמא: "בריא. אין תרופות."']],
    exam: ['נשימות עמוקות ומהירות', 'ריח פירותי מהפה', 'ריריות יבשות מאוד', 'ישנוני'],
    vals: { GLUR: 486, PH: 7.12, HCO3: 8, NA: 131, K: 5.3, CREA: 1.0, A1C: 12.4, CPEP: 0.1 }, res: { urine: 'גלוקוז +++, קטונים +++.', cbc: 'ספירה לבנה מוגברת.', ecg: 'קצב סינוס מהיר.' },
    must: ['gluc', 'gas'], useful: ['gluc', 'gas', 'lytes', 'urine', 'a1c', 'cbc', 'ecg'],
    cause: ['מה גרם למצב?', [O('חסר כמעט מוחלט באינסולין (סוכרת סוג 1 חדשה), שגרם לפירוק שומן ולהצטברות גופי קטו', 1, 'C-peptide נמוך מאוד.'), O('וירוס בטן עם התייבשות בלבד', 0, 'לא מסביר סוכר 486, חמצת וירידה של שבועות.'), O('תנגודת לאינסולין', 0, 'C-peptide נמוך מאוד.'), O('מנת יתר של אינסולין', 0, 'היה גורם לסוכר נמוך.')]],
    tx: [O('אשפוז: נוזלים לווריד, אינסולין בעירוי, ותיקון אשלגן בניטור צמוד, ובהמשך טיפול קבוע באינסולין והדרכה', 1, 'מתחילים בנוזלים, ורק כעבור שעה לפחות את עירוי האינסולין. מאגרי האשלגן בגוף לרוב מדולדלים, אף שרמתו בדם בקבלה גבוהה. כשנותנים אינסולין האשלגן נכנס לתאים ורמתו עלולה לרדת מהר, ולכן עוקבים אחריו מקרוב.'), O('שתייה ממותקת להחזרת כוח', 0, 'הסוכר כבר גבוה מאוד.'), O('מטפורמין והביתה', 0, 'אין לו אינסולין, ומצבו מסכן חיים.'), O('אינסולין בלבד, בלי נוזלים ובלי ניטור אשלגן', 0, 'מסוכן.')],
    teach: 'DKA יכולה להיות ההופעה הראשונה של סוג 1. "וירוס בטן" עם צמא, ריבוי שתן וירידה במשקל: בודקים סוכר.' },
  { id: 'c9', name: 'רועי', age: 21, sex: 'M', emoji: '🧑', dx: 'hypogly', urgent: true, cc: 'החברים אומרים שפתאום התחלתי לדבר שטויות ולהזיע.', quip: 'שואל שוב ושוב איזה יום היום.',
    vitals: { hr: 112, bp: '128/76', spo2: 99, temp: 36.4 },
    hist: [['מה עשית היום?', 'חבר: "שיחק כדורסל שעתיים."'], ['הוא אכל?', 'חבר: "דילג על ארוחת צהריים כי איחר."'], ['מחלות ותרופות?', 'חבר: "יש לו סוכרת. הוא מזריק אינסולין, וראיתי שהזריק לפני המשחק."'], ['איך זה התחיל?', 'חבר: "בתוך כמה דקות: רעד, זיעה ובלבול."']],
    exam: ['מבולבל אבל בהכרה ומסוגל לבלוע', 'חיוור ומזיע', 'רעד', 'דופק מהיר, נשימה רגילה'],
    vals: { GLUR: 38, NA: 139, K: 3.7, CREA: 0.9, PH: 7.40, HCO3: 24 }, res: { urine: 'ללא גלוקוז, ללא קטונים.', ecg: 'קצב סינוס מהיר.' },
    must: ['gluc'], useful: ['gluc', 'lytes', 'urine', 'ecg', 'gas'],
    cause: ['למה זה קרה?', [O('אינסולין, מאמץ ממושך ודילוג על ארוחה', 1, 'שלושה גורמים שמורידים סוכר יחד.'), O('מחסור באינסולין', 0, 'אז הסוכר היה גבוה.'), O('אכילת יתר לפני המשחק', 0, 'הוא לא אכל.'), O('התייבשות בלבד', 0, 'לא מסבירה סוכר 38.')]],
    tx: [O('מיד סוכר מהיר בפה (הוא מסוגל לבלוע), בדיקה חוזרת אחרי כ-15 דקות (אם הסוכר עדיין נמוך, נותנים שוב), ארוחה, והדרכה להתאמת אינסולין ואוכל לפעילות', 1, 'אילו לא היה מסוגל לבלוע: גלוקוז לווריד או גלוקגון.'), O('מנת אינסולין נוספת', 0, 'מסוכן מאוד.'), O('לחכות ולראות אם זה עובר', 0, 'המוח תלוי בגלוקוז.'), O('מים בלבד', 0, 'אין בהם סוכר.')],
    teach: 'בלבול והזעה אצל מי שמטופל באינסולין: בודקים סוכר מיד. בהכרה ובולעים בבטחה: סוכר בפה. מחוסר הכרה או בלי בליעה בטוחה: שום דבר בפה.' },
  { id: 'c10', name: 'יעל', age: 47, sex: 'F', emoji: '👩', dx: 'hypoca', urgent: true, cc: 'הידיים שלי מתכווצות ואני לא מצליחה לפתוח אותן, ויש לי נימול סביב הפה.', quip: 'יש לה צלקת טרייה בצוואר.',
    vitals: { hr: 96, bp: '98/62', spo2: 99, temp: 36.7 },
    hist: [['עברת משהו לאחרונה?', '"לפני יומיים הסירו לי את כל בלוטת התריס."'], ['מתי התחיל הנימול?', '"אתמול בלילה, וזה מחמיר."'], ['אילו תרופות קיבלת בשחרור?', '"אלטרוקסין."'], ['תסמינים נוספים?', '"אני מרגישה לחוצה, והלב מדלג."']],
    exam: ['צלקת ניתוח טרייה בצוואר, בלי נפיחות', 'התכווצות של כף היד', 'הקשה לפני האוזן גורמת לעווית בזווית הפה (סימן חבוסטק)', 'אי-שקט'], examArt: 'find_tetany',
    vals: { CA: 6.4, PHOS: 6.0, PTH: 4, NA: 140, K: 4.1, CREA: 0.8, GLUR: 98, TSH: 0.9, T4: 8.0 }, res: { ecg: 'מקטע QT מוארך.' },
    must: ['ca'], useful: ['ca', 'ecg', 'lytes', 'thy', 'gluc'],
    cause: ['מה הסיבה?', [O('פגיעה בבלוטות יותרת התריס או הסרתן בזמן הניתוח', 1, 'PTH נמוך מאוד, ולכן הסידן יורד.'), O('מינון חסר של אלטרוקסין', 0, 'תפקודי התריס תקינים, וזה לא גורם לטטניה.'), O('חסר קלציטונין', 0, 'חסר בקלציטונין לא מוריד סידן.'), O('תגובה לחרדה בלבד', 0, 'הבדיקות מראות סידן נמוך מאוד.')]],
    tx: [O('סידן (קלציום גלוקונט) לווריד בניטור קצב לב, ובהמשך סידן וויטמין D פעיל, ובדיקת מגנזיום', 1, 'חירום, בגלל סיכון להפרעת קצב ולפרכוס.'), O('תרופה להרגעה ושחרור', 0, 'מסוכן.'), O('הגדלת מינון האלטרוקסין', 0, 'לא קשור.'), O('משתנים להורדת הזרחן', 0, 'לא מתקן את הסידן.')],
    teach: 'אחרי כריתת תריס, נימול והתכווצויות הם היפוקלצמיה עד שיוכח אחרת. QT ארוך מסכן חיים.' },
];
Object.assign(EXAMCAP, { c1: 'בלט עיניים.', c2: 'זפק ופנים נפוחות.', c3: 'פצע בכף הרגל.', c4: 'פני ירח.', c6: 'היפרפיגמנטציה בקפלי כף היד.', c7: 'בלט עיניים.', c10: 'התכווצות כף היד.' });
function casePatient(c) { return { sex: c.sex, vals: c.vals, res: c.res || {} }; }
function testHTML(c, p, k) {
  _labNoteShown = true;
  const keys = (TEST_KEYS[k] || []).filter(x => p.vals[x] != null);
  let h = keys.length ? labRows(keys, p.vals, p.sex) : '';
  const extra = { urine: p.res.urine || 'תקין.', cbc: p.res.cbc || 'תקין.', ecg: p.res.ecg || 'תקין.', img: p.res.img || 'לא בוצעה הדמיה רלוונטית.' }[k];
  if (extra) h += `<p><b>${extra}</b></p>`;
  if (k === 'gluc') h += `<p class="small">${c.dx === 'dka' ? 'קטונים בדם: <b>גבוהים מאוד</b>.' : 'קטונים בדם: שלילי.'}</p>`;
  return h || '<p class="muted">לא נבדק.</p>';
}
const caseShown = c => Object.keys(TESTS).filter(k => c.must.includes(k) || c.useful.includes(k));

const SHIFTS = {
  s1: { id: 'c_s1', icon: '🌆', title: 'משמרת ערב: חמישה מטופלים', desc: 'חמישה מקרים קלאסיים, עם תלונה מרכזית.', t0: '20:30', ids: ['c1', 'c2', 'c3', 'c4', 'c5'] },
  s2: { id: 'c_s2', icon: '🌃', title: 'משמרת חצות: מאתגרים עם תלונה', desc: 'חמשת המקרים המאתגרים, עם תלונה מרכזית. לשליחה על ידי המורה בלבד.', t0: '00:10', ids: ['c6', 'c7', 'c8', 'c9', 'c10'], teacherOnly: true },
  s4: { id: 'c_s4', icon: '🔦', title: 'משמרת לילה: בלי תלונה מרכזית', desc: 'חמישה מטופלים אחרים, בלי תלונה מרכזית. חייבים לקחת אנמנזה כדי להבין מה קרה.', t0: '02:30', ids: ['c6', 'c7', 'c8', 'c9', 'c10'], nocc: true },
  s3: { id: 'c_s3', icon: '🏆', title: 'מרתון: כל עשרת המטופלים', desc: 'כל עשרת המטופלים בסדר אקראי.', t0: '08:00', ids: CASES.map(c => c.id) },
};
Object.values(SHIFTS).forEach(S => registerGame({
  id: S.id, part: 'C', icon: S.icon, title: S.title, desc: S.desc, teacherOnly: !!S.teacherOnly,
  learned: ['אנמנזה, בדיקה גופנית ובדיקות יחד, ולא מדד אחד.', 'במצב חירום אנדוקריני מטפלים מיד, ולא מחכים לאישור המעבדה.', 'לברר תרופות: מה נוטלים, מה הפסיקו, ומה שינו.', 'הסיבה קובעת את הטיפול.'],
  teacherNote: S.nocc ? 'בלי תלונה מרכזית: מוצגים רק גיל ומין. התלונה מתגלה רק בהקלטת האנמנזה, ואי אפשר לאבחן לפני שפותחים אותה. ניקוד: אבחנה 50, סיבה 20, טיפול 30.' : 'לכל מטופל אנמנזה, בדיקה גופנית, בדיקות, אבחנה, סיבה וטיפול. ניקוד: אבחנה 50, סיבה 20, טיפול 30. הערכים והטיפולים מוצגים ברמה לימודית ואינם הנחיה קלינית. המטופלים שטופלו נשמרים במכשיר.',
  mount(root, ctx) { runShift(root, ctx, S.ids, S.t0, { nocc: !!S.nocc }); },
}));

function seenLoad(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
function seenSave(key, list, results) { try { localStorage.setItem(key, JSON.stringify({ ids: list.map(c => c.id), res: results.map(r => r ? { pts: r.pts, dx: r.dx, cause: r.cause, tx: r.tx } : null) })); } catch (e) { } }
function seenClear(key) { try { localStorage.removeItem(key); } catch (e) { } }
const caseAvatar = c => ART['patient_' + c.id] ? `<img class="avatar" src="${ART['patient_' + c.id]}" alt="${c.name}" title="לחצו להגדלה">` : `<div class="avatar">${c.emoji}</div>`;
const caseExamFig = c => c.examArt && ART[c.examArt] ? `<figure style="margin:0 0 12px"><img class="zoomable" src="${ART[c.examArt]}" alt="ממצאי הבדיקה הגופנית" style="width:100%;max-width:420px;border-radius:14px"><figcaption class="small muted" style="margin-top:6px">${EXAMCAP[c.id] || ''} (איור להמחשה)</figcaption></figure>` : '';

/* תמליל ההקלטות (audio/hist_<id>.mp3). שינוי כאן מחייב יצירה מחדש של ההקלטה. שורה עם דובר: [דובר, טקסט] */
const HIST_TALK = {
  c1: [['', 'יש לי דפיקות לב כבר כמה שבועות, וירדתי במשקל בלי לנסות. חם לי כל הזמן, אני מזיעה, והידיים רועדות. אוכלת המון, וירדתי שישה קילו. כמעט לא ישנה. עצבנית בלי סיבה. לאמא שלי יש מחלה אוטואימונית.']],
  c2: [['', 'אני עייפה כל כך, שאני נרדמת באמצע היום, וקר לי תמיד. זה נמשך כבר כמה חודשים, ומחמיר לאט. עליתי שבעה קילו, ויש לי עצירות, אף שאני אוכלת פחות. אני שוכחת דברים, ואין לי חשק לכלום. תרופות? רק משהו ללחץ דם.']],
  c3: [['', 'יש לי פצע בכף הרגל, שלא מחלים כבר חודש. ואני קם בלילה להשתין, וצמא יותר. וגם הראייה קצת מטושטשת. האמת, לא הרגשתי את הפצע כשהוא נוצר. אשתי ראתה. העבודה שלי בישיבה. עליתי הרבה בשנים האחרונות. לאבא שלי ולאחות שלי יש סוכרת.']],
  c4: [['', 'אני מתקשה לקום מהכיסא, ומקבל שטפי דם מכל מכה קטנה. זה התחיל בחצי השנה האחרונה. גם הפנים התעגלו, והבטן גדלה. יש לי אסתמה קשה ודלקת מפרקים. כבר שבעה חודשים אני על כדורי פרדניזון, במינון גבוה. לא ירדתי במינון. ואמרו לי שהסוכר עלה, וחטפתי שני זיהומים.']],
  c5: [['', 'יש לי כאב חזק בצד הגב, שבא בגלים. כבר הייתה לי אבן, לפני שנה. בחודשים האחרונים אני עייפה, מצוברחת, ויש לי עצירות. אני שותה ומשתינה הרבה. וכואבות לי העצמות. שברתי את פרק היד מנפילה קטנה.']],
  c6: [['', 'התעלפתי... יש לי כאבי בטן והקאות, ואני חלשה מאוד. יש לי שפעת קשה מאז יום ראשון. יש לי אדיסון. אני לוקחת כדורים. לקחתי את המינון הרגיל... ואתמול הקאתי אותם. לא ידעתי שצריך להעלות מינון.']],
  c7: [['מוחמד', 'יש לי חום גבוה... והלב דופק כאילו הוא יוצא מהחזה!'], ['אשתו', 'אני אשתו. לפני יומיים הוא עבר טיפול שיניים עם זיהום, ומאז הוא החמיר. יש לו גרייבס. הוא הפסיק את הכדורים לפני חודש. הוא מבולבל ואגרסיבי, זה לא הוא. ומהבוקר יש לו הקאות ושלשול.']],
  c8: [['תומר', 'כואבת לי הבטן... הקאתי... ואין לי כוח לעמוד.'], ['אמא', 'בשבועות האחרונים הוא שותה בלי סוף, והולך לשירותים כל שעה, אפילו בלילה. הוא ירד חמישה קילו, אף שאכל המון. חוץ מזה הוא בריא. אין תרופות.'], ['אבא', 'והיום היו לו הקאות וכאב בטן, והוא ישנוני.']],
  c9: [['רועי', 'החברים אומרים... שפתאום התחלתי... לדבר שטויות... ולהזיע.'], ['חבר', 'אני חבר שלו. הוא שיחק כדורסל שעתיים. הוא דילג על ארוחת צהריים, כי איחר. יש לו סוכרת. הוא מזריק אינסולין, וראיתי שהוא הזריק לפני המשחק. זה התחיל בתוך כמה דקות: רעד, זיעה ובלבול.']],
  c10: [['', 'הידיים שלי מתכווצות, ואני לא מצליחה לפתוח אותן, ויש לי נימול סביב הפה. לפני יומיים הסירו לי את כל בלוטת התריס. הנימול התחיל אתמול בלילה, וזה מחמיר. בשחרור קיבלתי אלטרוקסין. ואני מרגישה לחוצה, והלב מדלג.']],
};
const caseTranscript = c => (HIST_TALK[c.id] || []).map(([who, t]) => `<p style="margin:8px 0">${who ? `<b>${who}:</b> ` : ''}${t}</p>`).join('');
const caseAudio = c => ART['hist_' + c.id] ? `<audio controls preload="metadata" src="${ART['hist_' + c.id]}" style="width:100%"></audio>` : '';

function runShift(root, ctx, ids, t0 = '21:00', opt = {}) {
  const NIGHT = !!opt.nocc, SEEN_KEY = 'endolab_seen_' + (ctx.game ? ctx.game.id : 'x');
  const sv = seenLoad(SEEN_KEY);
  const okSaved = sv && sv.ids && sv.ids.length === ids.length && ids.every(i => sv.ids.includes(i));
  const list = okSaved ? sv.ids.map(id => CASES.find(c => c.id === id)) : shuffle(ids.map(id => CASES.find(c => c.id === id)));
  let idx = 0; const results = list.map((c, k) => okSaved && sv.res[k] ? Object.assign({ c }, sv.res[k]) : null);
  if (okSaved) { const first = results.findIndex(r => !r); idx = first < 0 ? 0 : first; }
  const hadSaved = okSaved && results.some(Boolean);
  const doneN = () => results.filter(Boolean).length;
  const host = el('<div></div>'); root.appendChild(host);
  root.insertAdjacentHTML('afterbegin', say(NIGHT ? 'משמרת לילה 🌙 אין תלונה מרכזית. קחו אנמנזה כדי להבין מה קרה, ורק אז אבחנו.' : 'ברוכים הבאים למיון! 🚑 לכל מטופל: אנמנזה, בדיקה גופנית, בדיקות, ואז אבחנה וטיפול.', 'happy') + (hadSaved ? '<div class="explain small">✓ מסומנים המטופלים שכבר טיפלתם בהם (נשמר במכשיר).</div>' : ''));
  const vit = (k, v, bad) => `<div><b style="${bad ? 'color:var(--bad)' : ''}"><bdi>${v}</bdi></b>${k}</div>`;
  const lowBP = bp => parseInt(bp, 10) < 95;
  function patient() {
    if (idx >= list.length) { summary(); return; }
    const cur = idx, c = list[idx], p = casePatient(c), st = { dx: null, cause: null, tx: null, talked: !NIGHT }; host.innerHTML = '';
    const v = c.vitals;
    const head = el(`<div><div class="row sp small muted"><span>מטופל ${idx + 1} מתוך ${list.length}</span><span>🕘 ${erClock(t0, idx)} · חדר מיון</span></div><div class="nurse">👩‍⚕️ <b>אחות:</b> "${pick(NURSE)}"</div><div class="bar" style="margin:8px 0"><i style="width:${100 * doneN() / list.length}%"></i></div></div>`);
    head.appendChild(jumpBar(list.length, idx, list.map((_, k) => !!results[k]), j => { idx = j; patient(); window.scrollTo(0, 0); }));
    const card = el(`<div class="card"><div class="patient-head">${caseAvatar(c)}<div><h3 style="margin:0">${c.name}, ${c.sex === 'F' ? 'בת' : 'בן'} ${c.age}</h3>${NIGHT ? '' : `<div class="muted small">${c.quip}</div>`}</div></div>
      ${NIGHT ? '<div class="cc cc0"><span class="cct">סיבת הפנייה</span>הובא/ה למיון בתחושה לא טובה. הפרטים יתבררו בשיחה.</div>' : `<div class="cc"><span class="cct">תלונה מרכזית</span>${c.cc}</div>`}
      <div class="vitals">${vit('דופק', v.hr, v.hr > 100 || v.hr < 55)}${vit('לחץ דם', v.bp, lowBP(v.bp) || parseInt(v.bp, 10) >= 140)}${vit('סטורציה', v.spo2 + '%', v.spo2 < 95)}${vit('חום', v.temp, v.temp >= 38 || v.temp < 36)}</div>
      ${IS_TEACHER ? `<div class="tnote"><b>מפתח:</b> ${CDX[c.dx]}${c.urgent ? ' · <b>חירום</b>' : ''}. ${c.teach}</div>` : ''}</div>`);
    const tabs = el(`<div class="tabs"><button data-t="talk"${NIGHT ? '' : ' class="on"'}>💬 אנמנזה</button><button data-t="exam">🩺 בדיקה גופנית</button><button data-t="tests">🧪 בדיקות</button><button data-t="dx">✅ אבחנה וטיפול</button></div>`);
    const P = { talk: el(NIGHT ? '<div class="card hide"></div>' : '<div class="card"></div>'), exam: el('<div class="card hide"></div>'), tests: el('<div class="card hide"></div>'), dx: el('<div class="card hide"></div>') };
    host.append(head, card, tabs, ...Object.values(P));
    if (NIGHT) host.insertBefore(el('<div class="explain" data-nightnote>🔦 אין תלונה מרכזית. פתחו את לשונית <b>אנמנזה</b>. אי אפשר לאבחן לפני כן.</div>'), tabs);
    P.talk.innerHTML = `<button type="button" class="btn primary block" data-play>▶️ להאזנה לאנמנזה</button><div style="margin-top:10px">${caseAudio(c)}</div><details style="margin-top:10px"><summary class="small">📝 תמליל (למי שלא יכול להאזין)</summary>${caseTranscript(c)}</details>`;
    const au = $('audio', P.talk), playBtn = $('[data-play]', P.talk);
    const playTalk = () => { if (au) au.play().catch(() => { }); };
    if (au) {
      const label = () => { playBtn.textContent = au.paused ? (au.currentTime > 0 && !au.ended ? '▶️ המשך האזנה' : '▶️ להאזנה לאנמנזה') : '⏸️ השהיה'; };
      ['play', 'pause', 'ended'].forEach(ev => au.addEventListener(ev, label));
      playBtn.onclick = () => au.paused ? playTalk() : au.pause();
    } else { playBtn.remove(); $('details', P.talk).open = true; }
    P.exam.innerHTML = `${caseExamFig(c)}<ul style="padding-inline-start:20px;margin:0">${c.exam.map(x => `<li style="margin:6px 0">${x}</li>`).join('')}</ul>`;
    P.tests.innerHTML = caseShown(c).map(k => `<div class="slip"><b>${TESTS[k].ic} ${TESTS[k].n}</b>${testHTML(c, p, k)}</div>`).join('');
    P.dx.innerHTML = '<p class="muted small">אחרי שאספתם מספיק מידע: אבחנו. אפשר לחזור ללשוניות הקודמות בכל עת.</p>';
    const dxHost = el('<div></div>'); P.dx.appendChild(dxHost);
    const dxBtn = el('<button class="btn primary block" data-startdx>אני מוכן/ה לאבחן ←</button>'); P.dx.appendChild(dxBtn);
    dxBtn.onclick = () => {
      if (!st.talked) { toast('קודם קחו אנמנזה: פתחו את לשונית "אנמנזה"'); return; }
      dxBtn.remove();
      mcq(dxHost, { q: 'מהי האבחנה?', tag: CDX_TAG[c.dx], options: Object.keys(CDX).map(k => ({ t: CDX[k], ok: k === c.dx, tag: CDX_TAG[k], why: k === c.dx ? CKEY[k] : '' })),
        onDone: ok => { st.dx = ok; const b2 = el('<div style="margin-top:16px"></div>'); dxHost.appendChild(b2); mcq(b2, { q: c.cause[0], tag: 'cause', options: c.cause[1], onDone: ok2 => { st.cause = ok2; const b3 = el('<div style="margin-top:16px"></div>'); dxHost.appendChild(b3); mcq(b3, { q: 'מה הטיפול המתאים?', tag: c.urgent ? 'urgent' : 'treatment', options: c.tx, onDone: ok3 => { st.tx = ok3; done(); } }); } }); } });
    };
    function done() {
      const pts = (st.dx ? 50 : 0) + (st.cause ? 20 : 0) + (st.tx ? 30 : 0);
      if (!results[cur]) { results[cur] = { c, pts, dx: st.dx, cause: st.cause, tx: st.tx }; seenSave(SEEN_KEY, list, results); }
      const left = list.map((_, k) => k).filter(k => !results[k]); const nxt = left.find(k => k > cur); const last = left.length === 0;
      const sm = el(`<div class="card" style="margin-top:14px"><h3>סיכום המטופל: ${pts}/100</h3><div class="kpi"><div><b>${st.dx ? 50 : 0}/50</b><span>אבחנה</span></div><div><b>${st.cause ? 20 : 0}/20</b><span>סיבה</span></div><div><b>${st.tx ? 30 : 0}/30</b><span>טיפול</span></div></div>
        <div class="explain">📌 ${c.teach}</div><button type="button" class="btn sm block" data-card="${CDX_CARD[c.dx]}" style="margin-top:6px">📇 לכרטיס המחלה</button>${pts >= 70 ? expertCard(pts === 100 ? 'great' : 'good') : ''}<button class="btn primary block" data-nx style="margin-top:12px">${last ? 'לסיכום המשמרת 🏁' : 'המטופל הבא ←'}</button></div>`);
      P.dx.appendChild(sm); sm.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      $('[data-nx]', sm).onclick = () => { idx = last ? list.length : (nxt != null ? nxt : left[0]); patient(); window.scrollTo(0, 0); };
    }
    tabs.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'talk') { st.talked = true; const nn = $('[data-nightnote]', host); if (nn) nn.remove(); } $$('button', tabs).forEach(x => x.classList.toggle('on', x === b)); Object.keys(P).forEach(k => P[k].classList.toggle('hide', k !== b.dataset.t)); if (b.dataset.t === 'talk') playTalk(); else if (au) au.pause(); });
  }
  function summary() {
    const rs = results.filter(Boolean); const avg = Math.round(rs.reduce((s, r) => s + r.pts, 0) / rs.length);
    const rank = avg >= 90 ? ['🏅 אנדוקרינולוג/ית על', 'כמעט בלי טעויות.'] : avg >= 75 ? ['🥇 רופא/ה מצטיינ/ת', 'עבודה מקצועית.'] : avg >= 55 ? ['🩺 מתמחה מבטיח/ה', 'בסיס טוב. כדאי לחזור על הצירים ועל מצבי החירום.'] : ['🎓 סטודנט/ית שנה א׳', 'כולם התחילו כאן. נסו שוב.'];
    const extra = `<div class="card"><h3>${rank[0]}</h3><p>${rank[1]}</p><div class="kpi"><div><b>${avg}</b><span>ממוצע למטופל</span></div><div><b>${rs.filter(r => r.dx).length}/${rs.length}</b><span>אבחנות נכונות</span></div></div><table class="lab"><thead><tr><th>מטופל</th><th>אבחנה</th><th>ניקוד</th></tr></thead><tbody>${rs.map(r => `<tr><td>${r.c.emoji} ${r.c.name}</td><td>${r.dx ? '✅' : '❌'} ${CDX[r.c.dx]}</td><td class="v">${r.pts}</td></tr>`).join('')}</tbody></table><button class="btn block" id="sharebtn" style="margin-top:12px">📤 שליחת התוצאות למורה</button></div>`;
    const per = rs.filter(r => r.pts === 100).length, rk = diagRank(per, rs.length); ctx.rank = rk;
    seenClear(SEEN_KEY);
    ctx.finish(avg, rankCard(rk, per, rs.length) + extra);
    const sb = $('#sharebtn', root); if (sb) sb.onclick = shareResultsModal;
  }
  patient();
}

/* ===== צד מורה: חלק ג׳ ===== */
function teacherShiftView(g, body) {
  const S = Object.values(SHIFTS).find(x => x.id === g.id), cases = S.ids.map(id => CASES.find(c => c.id === id));
  let cur = 0; const host = el('<div></div>'); body.appendChild(host);
  function render() {
    host.innerHTML = '';
    host.appendChild(jumpBar(cases.length, cur, [], j => { cur = j; render(); window.scrollTo(0, 0); }));
    const c = cases[cur], p = casePatient(c), v = c.vitals; resetLabNote();
    host.insertAdjacentHTML('beforeend', `<div class="card"><div class="patient-head">${caseAvatar(c)}<div><h3 style="margin:0">מטופל ${cur + 1} מתוך ${cases.length}: ${c.name}, ${c.sex === 'F' ? 'בת' : 'בן'} ${c.age}</h3><div class="muted small">${c.quip}</div></div></div>
      <div class="cc"><span class="cct">${S.nocc ? 'תלונה (במשמרת הזו מתגלה רק באנמנזה)' : 'תלונה מרכזית'}</span>${c.cc}</div><p class="small muted">דופק ${v.hr} · לחץ דם <bdi>${v.bp}</bdi> · סטורציה ${v.spo2}% · חום ${v.temp}</p><div class="explain good"><b>האבחנה:</b> ${CDX[c.dx]}${c.urgent ? ' · <b>🚨 חירום</b>' : ''}<div class="small">📌 ${c.teach}</div></div></div>
      <div class="card"><h3>💬 אנמנזה</h3>${caseAudio(c)}${(S.nocc ? [['מה הביא אותך למיון?', '"' + c.cc + '"']].concat(c.hist) : c.hist).map(h => `<div class="qa"><span class="muted small">${h[0]}</span><br>${h[1]}</div>`).join('')}</div>
      <div class="card"><h3>🩺 בדיקה גופנית</h3>${caseExamFig(c)}<ul style="padding-inline-start:20px;margin:0">${c.exam.map(x => `<li style="margin:6px 0">${x}</li>`).join('')}</ul></div>
      <div class="card"><h3>🧪 בדיקות</h3><p class="small muted">בדיקות חיוניות מסומנות ב-⭐</p>${caseShown(c).map(k => `<div class="slip"><b>${TESTS[k].ic} ${TESTS[k].n}${c.must.includes(k) ? ' ⭐' : ''}</b>${testHTML(c, p, k)}</div>`).join('')}</div>
      <div class="card"><h3>✅ אבחנה, סיבה וטיפול</h3>${optsKey('מהי האבחנה?', Object.keys(CDX).map(k => ({ t: CDX[k], ok: k === c.dx })))}${optsKey(c.cause[0], c.cause[1])}${optsKey('מה הטיפול המתאים?', c.tx)}</div>`);
  }
  render();
}
function keyPartC() {
  let h = '<h2>🚑 חלק ג׳: משמרת במיון (10 מטופלים)</h2><p class="small muted">אבחנה 50, סיבה 20, טיפול 30. ערב: c1–c5. לילה: c6–c10 בלי תלונה מרכזית. מרתון: כולם.</p>';
  CASES.forEach(c => { h += `<div class="card"><h3>${c.emoji} ${c.name}, ${c.sex === 'F' ? 'בת' : 'בן'} ${c.age}${c.urgent ? ' · 🚨 חירום' : ''}</h3><p class="small"><b>תלונה:</b> ${c.cc}</p><p class="small"><b>אבחנה:</b> ${CDX[c.dx]}</p><p class="small"><b>סיבה:</b> ${c.cause[1].find(o => o.ok).t}</p><p class="small"><b>טיפול:</b> ${c.tx.find(o => o.ok).t}</p><p class="small"><b>בדיקות חיוניות:</b> ${c.must.map(k => TESTS[k].n).join(' · ')}</p><p class="small muted">📌 ${c.teach}</p></div>`; });
  return h;
}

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
