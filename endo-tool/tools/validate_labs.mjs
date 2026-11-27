// ולידציה סטטיסטית למחולל: 2,000 מטופלים × כל אבחנה × רגיל וגבולי. המסווג חייב להחזיר בדיוק את האבחנה הנכונה.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(root, 'src', f), 'utf8').replace("'use strict';", '');
const pre = 'const between=(lo,hi,r)=>lo+(hi-lo)*r();const round=(x,d=0)=>{const m=Math.pow(10,d);return Math.round(x*m)/m};';
const { genEndo, classifyEndo, DKEYS, DXS, L3, SYS_PANEL, LAB } = new Function(pre + rd('data.js') + rd('labgen.js') + ';return {genEndo,classifyEndo,DKEYS,DXS,L3,SYS_PANEL,LAB};')();
let bad = 0, n = 0; const seen = {};
for (const dx of DKEYS) for (const edge of [false, true]) for (let i = 0; i < 2000; i++) {
  const p = genEndo(dx, Math.random, { edge }); n++;
  const c = classifyEndo(p);
  if (c.length !== 1 || c[0] !== dx) { bad++; const k = dx + (edge ? ' (גבולי)' : '') + ' → ' + JSON.stringify(c); if (!seen[k]) seen[k] = p.vals; }
}
for (const [k, v] of Object.entries(seen)) console.log('✗', k, JSON.stringify(v));
let cfg = 0;
for (const dx of DKEYS) {
  const l = L3[dx]; if (!l) { console.log('✗ אין רמה 3:', dx); cfg++; continue; }
  if (l.opts.filter(o => o.ok).length !== 1) { console.log('✗ לא בדיוק תשובה אחת ברמה 3:', dx); cfg++; }
  const p = genEndo(dx);
  for (const k of [...l.basic, ...l.reveal]) if (!k.startsWith('extra') && k !== 'urine' && p.vals[k] == null) { console.log('✗ ערך חסר ברמה 3:', dx, k); cfg++; }
  if (l.reveal.includes('extra') && !p.extra) { console.log('✗ אין טקסט extra:', dx); cfg++; }
  if (l.reveal.includes('urine') && !p.urine) { console.log('✗ אין שתן:', dx); cfg++; }
  for (const k of Object.keys(p.vals)) if (!SYS_PANEL[p.sys].keys.includes(k)) { console.log('✗ ערך לא מוצג בלוח:', dx, k); cfg++; }
}
console.log(`${n} מטופלים נבדקו, ${bad} סיווגים שגויים, ${cfg} בעיות תצורה`); process.exit(bad || cfg ? 1 : 0);
