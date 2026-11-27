'use strict';
/* ===== תיוג על איורים: x,y באחוזים מהתמונה (כויל אחרי יצירת האיורים) ===== */
const LABEL_SETS = {
  pit: { title: 'היפותלמוס ויותרת המוח', img: 'anat_pit', maxW: 520, ratio: '1/1', tag: 'pituitary', parts: [
    { x: 50, y: 18, l: 'היפותלמוס', e: 'Hypothalamus', d: 'מייצר הורמונים משחררים ומעכבים, וגם ADH ואוקסיטוצין.' },
    { x: 50, y: 45, l: 'גבעול יותרת המוח', e: 'Pituitary stalk', ha: ['גבעול ההיפופיזה', 'גבעול'], ea: ['stalk', 'infundibulum'], d: 'מחבר את ההיפותלמוס ליותרת המוח.' },
    { x: 38, y: 70, l: 'האונה הקדמית', e: 'Anterior pituitary', ha: ['אדנוהיפופיזה', 'אונה קדמית'], ea: ['adenohypophysis'], d: 'מפרישה GH, פרולקטין, TSH, ACTH, FSH, LH.' },
    { x: 63, y: 70, l: 'האונה האחורית', e: 'Posterior pituitary', ha: ['נוירוהיפופיזה', 'אונה אחורית'], ea: ['neurohypophysis'], d: 'משחררת ADH ואוקסיטוצין שהגיעו באקסונים.' },
    { x: 50, y: 86, l: 'האוכף הטורקי', e: 'Sella turcica', ha: ['אוכף טורקי'], d: 'שקע בעצם בסיס הגולגולת שבו יושבת הבלוטה.' },
    { x: 24, y: 40, l: 'תצלובת הראייה', e: 'Optic chiasm', ha: ['כיאזמה אופטית', 'כיאזמה'], d: 'גידול גדול ביותרת עלול ללחוץ עליה.' },
  ] },
  thyroid: { title: 'בלוטת התריס', img: 'anat_thyroid', maxW: 520, ratio: '1/1', tag: 'thyanat', parts: [
    { x: 33, y: 55, l: 'אונה ימנית', e: 'Right lobe', ha: ['אונה', 'אונה ימנית של בלוטת התריס'], ea: ['lobe'], d: 'אחת משתי האונות (ימין של האדם נמצא בצד שמאל של התמונה).' },
    { x: 50, y: 62, l: 'מיצר', e: 'Isthmus', d: 'מחבר בין שתי האונות.' },
    { x: 67, y: 55, l: 'אונה שמאלית', e: 'Left lobe', ha: ['אונה שמאלית של בלוטת התריס'], d: 'האונה השנייה.' },
    { x: 50, y: 26, l: 'סחוס התריס', e: 'Thyroid cartilage', ha: ['סחוס בלוטת התריס', 'גרוגרת'], ea: ["adam's apple"], d: 'הסחוס שיוצר את הגרוגרת, מעל הבלוטה.' },
    { x: 50, y: 82, l: 'קנה הנשימה', e: 'Trachea', ha: ['קנה'], d: 'הבלוטה עוטפת אותו מלפנים ומהצדדים.' },
  ] },
  adrenal: { title: 'חתך ביותרת הכליה', img: 'anat_adrenal', maxW: 520, ratio: '1/1', tag: 'adranat', parts: [
    { x: 20, y: 30, l: 'קופסית', e: 'Capsule', ha: ['קפסולה'], d: 'מעטפת דקה מרקמת חיבור.' },
    { x: 34, y: 45, l: 'קליפה', e: 'Cortex', ha: ['קורטקס', 'קליפת יותרת הכליה'], d: 'מפרישה קורטיקוסטרואידים ואנדרוגנים.' },
    { x: 55, y: 55, l: 'ליבה', e: 'Medulla', ha: ['מדולה', 'ליבת יותרת הכליה'], d: 'מפרישה אדרנלין ונוראדרנלין.' },
    { x: 72, y: 82, l: 'כליה', e: 'Kidney', d: 'הבלוטה יושבת מעליה.' },
  ] },
  pancreas: { title: 'לבלב', img: 'anat_pancreas', maxW: 600, ratio: '4/3', tag: 'pancreas', parts: [
    { x: 22, y: 50, l: 'ראש הלבלב', e: 'Head of pancreas', ha: ['ראש'], ea: ['head'], d: 'צמוד לתריסריון.' },
    { x: 50, y: 44, l: 'גוף הלבלב', e: 'Body of pancreas', ha: ['גוף'], ea: ['body'], d: 'מאחורי הקיבה.' },
    { x: 78, y: 36, l: 'זנב הלבלב', e: 'Tail of pancreas', ha: ['זנב'], ea: ['tail'], d: 'מגיע לכיוון הטחול.' },
    { x: 12, y: 62, l: 'תריסריון', e: 'Duodenum', d: 'אליו מגיעים אנזימי העיכול דרך צינור הלבלב.' },
    { x: 68, y: 80, l: 'אי לנגרהנס', e: 'Islet of Langerhans', ha: ['איי לנגרהנס', 'אי של לנגרהנס'], ea: ['islet', 'islets of langerhans'], d: 'קבוצת התאים האנדוקריניים: אלפא, ביתא ודלתא.' },
  ] },
};
function labelStage(box, key, done) {
  const set = LABEL_SETS[key];
  const host = el(`<div class="card"><h3 style="margin-top:0">🏷️ ${set.title}</h3><p class="instr">איך תרצו לתרגל?</p><div class="col">${LABEL_MODES.map(m => `<button type="button" class="sort-item" data-m="${m.k}"><b>${m.ic} ${m.t}</b><small>${m.d}</small></button>`).join('')}</div></div>`);
  box.appendChild(host);
  if (IS_TEACHER) host.insertAdjacentHTML('beforeend', `<div class="tnote"><b>למורה:</b> ${set.parts.map(p => `${p.l} (${p.e})`).join(' · ')}</div>`);
  host.onclick = e => { const b = e.target.closest('[data-m]'); if (b) { host.remove(); labelGame(box, set, b.dataset.m, done); } };
}
