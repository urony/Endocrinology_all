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
