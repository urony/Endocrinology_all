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
