// בונה קובצי HTML עצמאיים (CSS + JS + תמונות מוטמעים). שימוש:  node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
function folderToMap(dir) {
  const out = {}; const full = path.join(root, dir);
  if (!fs.existsSync(full)) return out;
  for (const f of fs.readdirSync(full)) { const ext = path.extname(f).toLowerCase(); if (mime[ext]) out[path.basename(f, ext)] = `data:${mime[ext]};base64,` + fs.readFileSync(path.join(full, f)).toString('base64'); }
  return out;
}

const SHARED_PRE = ['core', 'extras', 'widgets', 'acts', 'data', 'cards'];
const PART = {
  a: ['labels', 'labelgame', 'sims', 'sugarmodel', 'sugarlab', 'g1_basics', 'g2_pituitary', 'g3_thyroid', 'g4_adrenal', 'g5_calcium', 'g6_pancreas', 'ddx', 'mixq', 'review'],
  b: ['labgen', 'partB'],
  c: ['partC'],
};
const SHARED_POST = ['teacher', 'main'];
const src = n => `/* ---- ${n}.js ---- */\n` + read(`src/${n}.js`);
const axis = 'const AXIS_LAB=' + JSON.stringify(read('embed/axis_sim.html')).split('</').join('<\\/') + ';\n';
const css = read('src/styles.css') + '\n' + read('src/endo.css');
// art_book: clinical photos from the track book (local only). Same file name replaces the illustration.
const imgAll = folderToMap('assets'), artOwn = folderToMap('art'), artAll = { ...artOwn, ...(fs.existsSync(path.join(root, 'art_book')) ? folderToMap('art_book') : {}) };
// ill_*: the original illustration, for patients whose sex does not match the book photo of the same finding
Object.assign(artAll, folderToMap('audio')); // hist_c*: recorded patient histories (part c)
for (const k of ['moon', 'goiter', 'pigment']) artAll['ill_' + k] = artOwn['find_' + k];

const jsFor = (parts, withAxis) => (withAxis ? axis : '') + [...SHARED_PRE, ...parts.flatMap(p => PART[p]), ...SHARED_POST].map(src).join('\n');

const mediaJs = (img, art) => `const IMG_DATA=${JSON.stringify(img)};const ART_DATA=${JSON.stringify(art)};`;

/* ext: קובצי המשחקים הנפרדים לא מטמיעים הכול, אלא טוענים קבצים משותפים מאותה תיקייה */
function makeHtml(js, img, art, baked, teacher, sbase = '', ext = null) {
  const flags = (teacher ? 'const TEACHER_BUILD=true;const STUDENT_BASE=' + JSON.stringify(sbase) + ';' : '') + (baked ? `const BAKED_ONLY=${JSON.stringify(baked)};` : '');
  const styleTag = ext ? '<link rel="stylesheet" href="_style.css">' : `<style>${css}</style>`;
  const scripts = ext
    ? [`<script>${flags}</script>`, ...ext.map(f => `<script src="${f}"></script>`)].join('')
    : `<script>${flags}${mediaJs(img, art)}</script>
<script>
${js}
</script>`;
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#5b4bb7">
<title>${teacher ? 'המעבדה האנדוקרינית: דף מורה' : 'המעבדה האנדוקרינית'}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;600;700;800&display=swap" rel="stylesheet">
${styleTag}
</head>
<body><noscript>הכלי דורש JavaScript.</noscript>
${scripts}
</body>
</html>`;
}

/* קובץ תלמיד לא כולל את teacher.js. quizPool (תרגול מעורב ובחינה) נשען על collectKey, ולכן הקטע הזה נשאר גם בקובץ התלמיד */
function teacherShared() {
  const t = read('src/teacher.js');
  const a = t.indexOf('/* ===== מפתח תשובות'), b = t.indexOf('function keyHTML()');
  if (a < 0 || b < 0) throw new Error('לא נמצא קטע collectKey ב-teacher.js');
  return t.slice(a, b);
}
const jsStudent = (parts, withAxis) => (withAxis ? axis : '') + [...SHARED_PRE, ...parts.flatMap(p => PART[p])].map(src).join('\n') + '\n' + teacherShared() + '\n' + src('main');

const dist = path.join(root, 'dist'); fs.mkdirSync(dist, { recursive: true });
const full = makeHtml(jsStudent(['a', 'b', 'c'], true), imgAll, artAll, '');
fs.writeFileSync(path.join(dist, 'index.html'), full);
console.log('dist/index.html', Math.round(full.length / 1024), 'KB | assets', Object.keys(imgAll).length, '| art', Object.keys(artAll).length);
const teacherFull = makeHtml(jsFor(['a', 'b', 'c'], true), imgAll, artAll, '', true);
fs.writeFileSync(path.join(dist, 'teacher.html'), teacherFull);

const partCode = p => (p === 'a' ? PART.a : p === 'b' ? PART.b : PART.c).map(n => read(`src/${n}.js`)).join('\n');
const sharedTxt = ['core', 'extras', 'cards'].map(n => read(`src/${n}.js`)).join('\n');
function pickMap(map, p, extra) { const txt = sharedTxt + partCode(p), out = {}; for (const k of Object.keys(map)) if (txt.includes(`'${k}'`) || extra(k)) out[k] = map[k]; return out; }
const artExtra = p => k => /^(mascot_|hero_bg|expert_|badge_)/.test(k) || (p === 'c' && /^(patient_|find_|ill_|hist_)/.test(k));
const ids = {};
for (const p of ['a', 'b', 'c']) {
  const code = partCode(p); ids[p] = [];
  for (const m of code.matchAll(new RegExp(`['"](${p}_[a-z0-9_]+)['"]`, 'g'))) {
    const id = m[1]; if (!ids[p].includes(id) && new RegExp(`(id: '${id}'|\\['${id}', '|id: \\w+\\.id)`).test(code) ) ids[p].push(id);
  }
}
ids.b = ['b_l1', 'b_l2', 'b_l3']; ids.c = ['c_s1', 'c_s2', 'c_s4', 'c_s3'];
ids.a = [...partCode('a').matchAll(/id: '(a_[a-z0-9_]+)'|\['(a_mix_[a-z]+)', /g)].map(m => m[1] || m[2]);

const pdir = path.join(dist, 'parts'); fs.rmSync(pdir, { recursive: true, force: true }); fs.mkdirSync(pdir, { recursive: true });
const tdir = path.join(dist, 'teacher-parts'); fs.rmSync(tdir, { recursive: true, force: true }); fs.mkdirSync(tdir, { recursive: true });
let n = 0, tn = 0, tot = 0;
const isMix = i => i.startsWith('a_mix') || i === 'a_review' || i === 'a_exam';
const dirSize = d => fs.readdirSync(d).reduce((t, f) => t + fs.statSync(path.join(d, f)).size, 0);
for (const d of [pdir, tdir]) { fs.writeFileSync(path.join(d, '_style.css'), css); fs.writeFileSync(path.join(d, '_axis.js'), axis); }
for (const p of ['a', 'b', 'c']) {
  const art = pickMap(artAll, p, artExtra(p)), img = pickMap(imgAll, p, () => false);
  for (const d of [pdir, tdir]) fs.writeFileSync(path.join(d, `_media-${p}.js`), mediaJs(img, art));
  fs.writeFileSync(path.join(pdir, `_app-${p}.js`), jsStudent([p], false));
  fs.writeFileSync(path.join(tdir, `_app-${p}.js`), jsFor([p], false));
  const files = [[`part-${p.toUpperCase()}.html`, p], ...ids[p].map(i => [`game-${i}.html`, i])];
  for (const [name, baked] of files) {
    const withAxis = p === 'a' && (baked === 'a' || baked === 'a_axissim');
    const ext = [...(withAxis ? ['_axis.js'] : []), `_media-${p}.js`, `_app-${p}.js`];
    fs.writeFileSync(path.join(pdir, name), makeHtml('', null, null, baked, false, '', ext)); n++;
    fs.writeFileSync(path.join(tdir, 'teacher-' + name), makeHtml('', null, null, baked, true, '', ext)); tn++;
  }
}
tot = dirSize(pdir);
console.log('dist/parts:', n, 'files,', (tot / 1048576).toFixed(1), 'MB total | teacher files:', tn, '| games:', ids.a.length, ids.b.length, ids.c.length);

const sdir = path.join(root, 'site'); fs.rmSync(sdir, { recursive: true, force: true }); fs.mkdirSync(path.join(sdir, 's/parts'), { recursive: true });
fs.writeFileSync(path.join(sdir, 'index.html'), makeHtml(jsFor(['a', 'b', 'c'], true), imgAll, artAll, '', true, 's/'));
fs.copyFileSync(path.join(dist, 'index.html'), path.join(sdir, 's/index.html'));
for (const f of fs.readdirSync(pdir)) fs.copyFileSync(path.join(pdir, f), path.join(sdir, 's/parts', f));
fs.writeFileSync(path.join(sdir, '.nojekyll'), '');
console.log('site/ built (teacher at index.html, students under s/)');
