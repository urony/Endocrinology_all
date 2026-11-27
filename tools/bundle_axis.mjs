// אורז את "מעבדת הצירים ההורמונליים" המקורית לקובץ אחד: embed/axis_sim.html
// המקור לא משתנה. שימוש: node tools/bundle_axis.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.resolve(root, '..', '..', 'צירים של מערכת ההורמנלית');
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${read(f)}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${read(f).split('</script').join('<\\/script')}\n</script>`);
// התאמה לתצוגה מוטמעת בטלפון: בלי כותרת כפולה
html = html.replace('</head>', '<style>.topbar .credit{font-size:.75rem}.hero{padding-block:8px}.hero h1{font-size:1.25rem}</style>\n</head>');
if (/src="js\/|href="css\//.test(html)) throw new Error('נשארו קבצים חיצוניים');
fs.mkdirSync(path.join(root, 'embed'), { recursive: true });
fs.writeFileSync(path.join(root, 'embed/axis_sim.html'), html);
console.log('embed/axis_sim.html', Math.round(html.length / 1024), 'KB');
