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
