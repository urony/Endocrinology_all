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
