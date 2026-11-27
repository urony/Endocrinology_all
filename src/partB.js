'use strict';
/* ===== חלק ב׳: מעבדה אבחנתית (מעורב) ===== */
const dxLabel = k => `${DXS[k].ic} ${DXS[k].s}`;
function resetLabNote() { _labNoteShown = false; }
function panelCardB(p, keys, title) {
  p.sid = p.sid || (1000 + Math.floor(Math.random() * 9000));
  const shown = keys.filter(k => p.vals[k] != null);
  return shown.length ? `<div class="card flat labform"><div class="lf-head"><span style="font-size:1.5rem">🧪</span><div><h3 style="margin:0">${title}</h3><div class="small muted">🏥 מעבדה מרכזית · דגימה ${p.sid}</div></div></div>${labRows(shown, p.vals, p.sex)}</div>` : '';
}
const textCard = (ic, t, x) => x ? `<div class="slip"><b>${ic} ${t}</b><div>${x}</div></div>` : '';
function allPanelsB(p) {
  resetLabNote();
  return textCard('🩺', 'ממצאים בבדיקה', p.exam) + panelCardB(p, SYS_PANEL[p.sys].keys, SYS_PANEL[p.sys].t) + textCard('🚽', 'בדיקת שתן', p.urine) + textCard('📡', 'בדיקות נוספות', p.extra);
}
/* אפשרויות אבחנה: הנכונה, עד 4 מאותה מערכת, ושתיים ממערכות אחרות */
function dxOptions(type) {
  const same = shuffle(DKEYS.filter(k => k !== type && DXS[k].sys === DXS[type].sys)).slice(0, 5);
  const other = shuffle(DKEYS.filter(k => DXS[k].sys !== DXS[type].sys)).slice(0, Math.max(2, 6 - same.length - 1));
  return [type, ...same, ...other];
}
function feedbackDx(p, ok, chosen) {
  const D = DXS[p.type];
  return `<div class="explain ${ok ? 'good' : 'bad'}">${ok ? '✅ נכון! ' : `🤔 לא בדיוק. זו <b>${D.s}</b>. `}${!ok && chosen ? `<br><b>${DXS[chosen].s}</b> הייתה מתאימה אם היינו רואים: ${DXS[chosen].key}.` : ''}<br><b>הממצא המכריע:</b> ${D.key}.<br><b>למה:</b> ${D.why}</div>${CARD_OF[p.type] ? `<button type="button" class="btn sm block" data-card="${CARD_OF[p.type]}" style="margin-top:6px">📇 לכרטיס המחלה</button>` : ''}`;
}
const CARD_OF = { graves: 'graves', nodule: 'graves', hashi: 'hashimoto', thy2: 'hashimoto', cush_pit: 'cushing', cush_adr: 'cushing', cush_ect: 'cushing', cush_iat: 'cushing', addison: 'addison', adr2: 'addison', pth1: 'hyperpth', pth2: 'hyperpth', hypopth: 'hypopth', t1d: 't1d', t2d: 't2d', prediab: 'prediab', di_c: 'di', di_n: 'di', acro: 'giant', ghd: 'ghd', laron: 'laron', prlm: 'prolactinoma' };
function keyFindQB(type) {
  const same = shuffle(DKEYS.filter(k => k !== type && DXS[k].sys === DXS[type].sys)).slice(0, 3);
  const more = shuffle(DKEYS.filter(k => DXS[k].sys !== DXS[type].sys)).slice(0, 3 - same.length);
  return { q: 'איזה ממצא <u>הכריע</u> לטובת האבחנה?', tag: 'diag_key', options: [{ t: DXS[type].key, ok: true, why: DXS[type].why }].concat(same.concat(more).map(k => ({ t: DXS[k].key, ok: false, why: `זה אופייני ל${DXS[k].s}, ולא מה שרואים כאן.` }))) };
}
function pickTypes(n) {
  const bySys = {}; shuffle(DKEYS).forEach(k => (bySys[DXS[k].sys] = bySys[DXS[k].sys] || []).push(k));
  const out = []; const syss = shuffle(Object.keys(bySys));
  let r = 0; while (out.length < n && r < 10) { syss.forEach(s => { if (out.length < n && bySys[s][r]) out.push(bySys[s][r]); }); r++; }
  return shuffle(out);
}

function runLabRounds(root, ctx, mode, types) {
  const BKEY = 'endolab_b_' + (ctx.game ? ctx.game.id : 'x');
  let sv = null; try { sv = JSON.parse(localStorage.getItem(BKEY) || 'null'); } catch (e) { }
  const okSv = !IS_TEACHER && sv && sv.mode === mode && Array.isArray(sv.types) && sv.types.length === types.length && sv.types.every(t => DXS[t]);
  if (okSv) types = sv.types;
  let i = 0; const scores = types.map((_, k) => okSv && sv.scores[k] != null ? sv.scores[k] : null), pats = okSv ? (sv.pats || []).slice() : [];
  if (okSv) { const f = scores.findIndex(x => x == null); i = f < 0 ? 0 : f; }
  const hadSaved = okSv && scores.some(x => x != null);
  const saveB = () => { try { localStorage.setItem(BKEY, JSON.stringify({ mode, types, scores, pats: types.map((_, k) => pats[k] || null) })); } catch (e) { } };
  const sum = () => scores.reduce((a, b) => a + (b || 0), 0);
  const host = el('<div></div>'); root.appendChild(host);
  if (hadSaved) root.insertAdjacentHTML('afterbegin', '<div class="explain small">✓ מסומנים המטופלים שכבר אבחנתם (נשמר במכשיר). אפשר להמשיך, או ללחוץ "התחל מחדש".</div>');
  function round_() {
    if (i >= types.length) {
      try { localStorage.removeItem(BKEY); } catch (e) { }
      const per = scores.filter(x => x != null && x >= .999).length, rk = diagRank(per, types.length); ctx.rank = rk;
      const extra = `<div class="card"><table class="lab"><thead><tr><th>מטופל</th><th>אבחנה</th><th>ניקוד</th></tr></thead><tbody>${types.map((t, k) => `<tr><td>${k + 1}</td><td>${dxLabel(t)}</td><td class="v">${Math.round(100 * (scores[k] || 0))}%</td></tr>`).join('')}</tbody></table><button class="btn block" id="sharebtn" style="margin-top:12px">📤 שליחת התוצאות למורה</button></div>`;
      ctx.finish(Math.round(100 * sum() / types.length), rankCard(rk, per, types.length) + extra);
      const sb = $('#sharebtn', root); if (sb) sb.onclick = shareResultsModal; return;
    }
    const type = types[i], p = pats[i] || (pats[i] = genEndo(type, Math.random, { edge: mode === 2 })); host.innerHTML = '';
    const done = scores.filter(x => x != null).length;
    const head = el(`<div><div class="row sp small muted"><span>מטופל ${i + 1} מתוך ${types.length}</span><span>⭐ ${Math.round(sum() * 10) / 10}</span></div><div class="bar" style="margin:8px 0"><i style="width:${100 * done / types.length}%"></i></div></div>`);
    head.appendChild(jumpBar(types.length, i, scores.map(x => x != null), j => { i = j; round_(); window.scrollTo(0, 0); }));
    const hide = mode === 2 && !IS_TEACHER && !p.hinted;
    const story = () => `<div class="cc"><span class="cct">תלונה</span>${p.complaint}</div><div class="qa"><span class="muted small">אנמנזה</span><br>${p.history}</div>`;
    const who = el(`<div class="card"><div class="patient-head"><div class="avatar">${p.age < 14 ? '🧒' : p.sex === 'F' ? '👩' : '👨'}</div><div><h3 style="margin:0">${p.sex === 'F' ? 'בת' : 'בן'} ${p.age}</h3><div class="muted small">${mode === 3 ? 'בדיקות ראשונות' : 'דף תוצאות'}</div></div></div><div class="ccbox">${hide ? '<button class="btn teal block" data-hint style="margin-top:10px">🗣️ בקשו תלונה ואנמנזה (רמז: מוריד 10% מניקוד המטופל, ובתחרות 20 שניות)</button>' : story()}</div></div>`);
    host.append(head, who);
    if (IS_TEACHER) who.insertAdjacentHTML('beforeend', `<div class="tnote"><b>מפתח:</b> ${DXS[type].s}. ${DXS[type].key}</div>`);
    const hb = $('[data-hint]', who); if (hb) hb.onclick = () => { p.hinted = true; if (ctx.penalty) ctx.penalty(20); $('.ccbox', who).innerHTML = story(); };
    const labs = el('<div></div>'), q = el('<div class="card"></div>'), fb = el('<div></div>'); host.append(labs, q, fb);
    const finish = pts => {
      if (p.hinted) pts = Math.max(0, pts - .1);
      if (scores[i] == null) { scores[i] = pts; saveB(); }
      const left = types.map((_, k) => k).filter(k => scores[k] == null), nxt = left.find(k => k > i), last = left.length === 0;
      const sm = el(`<div class="card" style="margin-top:12px"><div class="row sp"><b>${pts >= .999 ? 'מטופל מושלם! 🌟' : 'סיימתם את המטופל'}</b><span>${Math.round(pts * 100)}%</span></div>${pts >= .999 ? expertCard('great') : ''}<button class="btn primary block" data-nx style="margin-top:10px">${last ? 'לסיכום 🏁' : 'המטופל הבא ←'}</button></div>`);
      fb.appendChild(sm); sm.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      $('[data-nx]', sm).onclick = () => { i = last ? types.length : (nxt != null ? nxt : left[0]); round_(); window.scrollTo(0, 0); };
    };
    function dxStep(box, label, w, wk, base) {
      mcq(box, { q: label, tag: DXS[type].tag, options: dxOptions(type).map(k => ({ t: dxLabel(k), ok: k === type, tag: DXS[k].tag, _k: k })), onDone: (ok, o) => {
        fb.innerHTML = feedbackDx(p, ok, ok ? null : o._k);
        if (ok) { const q2 = el('<div class="card" style="margin-top:10px"></div>'); fb.appendChild(q2); mcq(q2, { ...keyFindQB(type), onDone: ok2 => finish(base + w + wk * (ok2 ? 1 : 0)) }); }
        else finish(base);
      } });
    }
    if (mode !== 3) {
      labs.innerHTML = allPanelsB(p);
      if (mode === 2) q.insertAdjacentHTML('afterbegin', '<div class="explain" style="margin-bottom:12px">⚠️ רמה 2: הערכים קרובים יותר לגבולות, והתלונה מוסתרת. אפשר לאבחן מהבדיקות. קראו את כל הדפוס.</div>');
      dxStep(q, 'מהי האבחנה?', .7, .3, 0);
    } else {
      const L = L3[type];
      resetLabNote(); labs.innerHTML = textCard('🩺', 'ממצאים בבדיקה', p.exam) + panelCardB(p, L.basic, 'בדיקות ראשונות');
      mcq(q, { q: L.q, tag: 'next_test', options: L.opts.map(o => ({ ...o })), onDone: okN => {
        resetLabNote();
        const keys = L.reveal.filter(k => LAB[k]);
        let rev = panelCardB(p, keys, 'תוצאות הבדיקה הבאה');
        L.reveal.forEach(k => { if (k === 'extra') rev += textCard('📡', 'בדיקות נוספות', p.extra); else if (k === 'urine') rev += textCard('🚽', 'בדיקת שתן', p.urine); else if (k.startsWith('extra:')) rev += textCard('📋', 'ממצא נוסף', k.slice(6)); });
        labs.insertAdjacentHTML('beforeend', rev);
        const q2 = el('<div class="card" style="margin-top:10px"></div>'); host.insertBefore(q2, fb);
        dxStep(q2, 'ועכשיו: מהי האבחנה?', .5, .2, okN ? .3 : 0);
      } });
    }
  }
  round_();
}
const B_N = 8;
[
  { id: 'b_l1', mode: 1, icon: '🧪', title: 'רמה 1: כל הבדיקות מול העיניים', desc: 'תלונה, אנמנזה ובדיקות. 8 מטופלים מכל המערכות.', note: 'כל מטופל נוצר אקראית מ-22 אבחנות, ובכל סבב מיוצגות מערכות שונות. שלב 1: אבחנה (70%). שלב 2: הממצא המכריע (30%).', intro: ['קיבלתי דפי תוצאות מכל המערכות. אין כותרת שאומרת מאיזה נושא. אתם מוכנים?', 'think'],
    learned: ['קודם קוראים את ההורמון הסופי, ואז את ההורמון שמעליו.', 'אותו תסמין יכול להגיע ממערכות שונות.', 'הממצא המכריע הוא זה שמבדיל מהאבחנות הדומות.'] },
  { id: 'b_l2', mode: 2, icon: '⚖️', title: 'רמה 2: בלי תלונה, וערכים גבוליים', desc: 'האנמנזה מוסתרת מאחורי רמז. 8 מטופלים.', note: 'התלונה והאנמנזה מוסתרות. בקשת רמז מורידה 10% מניקוד המטופל (ו-20 שניות בתחרות). הערכים קרובים יותר לגבולות.', intro: ['עכשיו בלי סיפור. רק מספרים. מי שרוצה סיפור יכול לבקש, במחיר קטן.', 'wink'],
    learned: ['ערך גבולי מקבל משמעות רק יחד עם שאר הערכים.', 'ערך "תקין" יכול להיות חריג כשהוא לא מתאים לשאר.'] },
  { id: 'b_l3', mode: 3, icon: '🧭', title: 'רמה 3: מה הבדיקה הבאה?', desc: 'בדיקות ראשונות בלבד. בוחרים את הצעד הבא ואז מאבחנים.', note: 'מוצגות רק בדיקות בסיס. בחירת הבדיקה הבאה שווה 30%, האבחנה 50% והממצא המכריע 20%.', intro: ['רופא טוב לא מזמין הכול. הוא בוחר את הבדיקה שתזיז את האבחנה.', 'happy'],
    learned: ['בוחרים בדיקה לפי השאלה הפתוחה: איפה התקלה, או מה הסיבה.', 'מבחן דיכוי מתאים לחשד לעודף, ומבחן גירוי לחשד לחסר.'] },
].forEach(L => registerGame({
  id: L.id, part: 'B', icon: L.icon, title: L.title, desc: L.desc, teacherNote: L.note, learned: L.learned,
  mount(root, ctx) { root.insertAdjacentHTML('afterbegin', say(L.intro[0], L.intro[1])); runLabRounds(root, ctx, L.mode, pickTypes(B_N)); },
}));

/* ===== צד מורה: חלק ב׳ ===== */
function teacherLabView(g, body) {
  const mode = { b_l1: 1, b_l2: 2, b_l3: 3 }[g.id] || 1;
  let cur = 0; const types = DKEYS.slice(), pats = [];
  const host = el('<div></div>'); body.appendChild(host);
  function render() {
    host.innerHTML = '<p class="small muted">לצפייה: מטופל לדוגמה מכל אחת מ-22 האבחנות. אצל התלמיד כל מטופל נוצר מחדש.</p>';
    host.appendChild(jumpBar(types.length, cur, [], j => { cur = j; render(); }, 'אבחנה'));
    const type = types[cur], p = pats[cur] || (pats[cur] = genEndo(type, Math.random, { edge: mode === 2 })), L = L3[type];
    resetLabNote();
    let h = `<div class="card"><h3 style="margin:0">${dxLabel(type)}</h3><div class="muted">${p.sex === 'F' ? 'בת' : 'בן'} ${p.age} · ${p.complaint}</div><p class="small">${p.history}</p></div>`;
    h += allPanelsB(p);
    if (mode === 3) h += `<div class="card flat"><div class="q">${L.q}</div>${L.opts.map(o => `<div class="${o.ok ? 'explain good' : 'small muted'}" style="margin:6px 0">${o.ok ? '✅' : '✗'} <b>${o.t}</b> ${o.why}</div>`).join('')}<p class="small">בדיקות בסיס שמוצגות: ${L.basic.map(k => LAB[k].n).join(', ')}</p></div>`;
    h += `<div class="explain good"><b>הממצא המכריע:</b> ${DXS[type].key}. ${DXS[type].why}</div><button class="btn block" data-new style="margin-top:8px">🔄 מטופל חדש לאותה אבחנה</button>`;
    host.insertAdjacentHTML('beforeend', h);
    $('[data-new]', host).onclick = () => { pats[cur] = null; render(); };
  }
  render();
}
function keyPartB() {
  return `<h2>🧪 חלק ב׳: מעבדה אבחנתית</h2><p class="small muted">המטופלים נוצרים אקראית, ולכן כאן מופיעים הדפוסים.</p><div class="card" style="overflow-x:auto"><table class="cmp small"><thead><tr><th>אבחנה</th><th>הממצא המכריע</th><th>למה</th></tr></thead><tbody>${DKEYS.map(k => `<tr><th>${DXS[k].s}</th><td>${DXS[k].key}</td><td>${DXS[k].why}</td></tr>`).join('')}</tbody></table></div>`;
}
