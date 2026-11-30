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
