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
