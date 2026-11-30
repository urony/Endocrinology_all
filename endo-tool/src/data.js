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
