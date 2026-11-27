/* בוט בדיקה: רץ בתוך dist/teacher.html (או index.html). משחק כל יחידה עד מסך הסיום.
   טעינה: fetch + eval מתוך כלי הבדיקה. תוצאה: window.BOT_RESULT */
window.__errs = window.__errs || [];
if (!window.__errHook) { window.__errHook = true; window.addEventListener('error', e => window.__errs.push(String(e.message))); const ce = console.error; console.error = (...a) => { window.__errs.push(a.join(' ')); ce.apply(console, a); }; }
window.runBot = async function (ids, opt = {}) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const realST = window.setInterval;
  const vis = el => el && !el.disabled && !el.hidden && !el.classList.contains('hide') && el.getClientRects().length > 0;
  const results = [];
  for (const id of ids) {
    const g = gameById(id); const errs0 = window.__errs.length;
    const view = document.querySelector('#view'); view.innerHTML = ''; const root = document.createElement('div'); view.appendChild(root);
    let finished = null;
    const ctx = makeCtx(g, root); const orig = ctx.finish.bind(ctx); ctx.finish = (pct, extra) => { finished = pct; try { orig(pct, extra); } catch (e) { window.__errs.push(id + ' finish: ' + e.message); } };
    try { g.mount(root, ctx); } catch (e) { results.push({ id, finished: null, err: 'mount: ' + e.message }); continue; }
    let steps = 0, stuck = 0, last = '', clicked = new WeakSet();
    const click = el => { clicked.add(el); el.click(); };
    while (finished == null && steps < (opt.max || 1500)) {
      steps++;
      if (opt.onStep) opt.onStep(id, root);
      if (steps % 25 === 0) await wait(5);
      const all = s => [...root.querySelectorAll(s)].filter(vis);
      const btnText = re => all('button').find(b => re.test(b.textContent.trim()));
      let el = null;
      const sig = root.innerHTML.length + ':' + root.textContent.slice(0, 300);
      if (sig === last) stuck++; else { stuck = 0; last = sig; }
      /* משחקים מיוחדים */
      const lg = root.querySelector('.lgame');
      if (lg && vis(lg)) {
        const chip = all('.lg-chip')[0];
        if (chip) { const c = chip.dataset.c; click(chip); const d = lg.querySelector(`.lg-dot[data-d="${c}"]`); d && d.click(); continue; }
      }
      /* גרירה אל הגוף: בוחרים תסמין ומנסים איברים עד שמונח */
      const oc = all('.ochip')[0];
      if (oc) { const c = oc.dataset.c, n = root.querySelectorAll('[data-z]').length; for (let z = 0; z < n && root.querySelector('.ochip[data-c="' + c + '"]'); z++) { root.querySelector('.ochip[data-c="' + c + '"]').click(); root.querySelector('[data-z="' + z + '"]').click(); } continue; }
      if (root.querySelector('.odrag')) { const nx = all('[data-next]')[0]; if (nx) { click(nx); continue; } }
      const modeBtn = all('[data-m="he"]')[0]; if (modeBtn) { click(modeBtn); continue; }
      const gone = btnText(/^(המשך|הבא|לסיכום|למטופל הבא|לתקלה הבאה|להורמון הבא|לביקור הבא|לסיום המעקב|לקבל מידע נוסף|ממשיכים|סיימתי לחקור|חקרתי הכול)|ממשיכים|המשך ←|הבא ←|לסיכום|המשמרת/);
      if (gone && !gone.matches('[data-next]')) { click(gone); continue; }
      const sk = all('.mission:not(.done)').length && all('[data-skip]')[0]; if (sk) { click(sk); continue; }
      /* שרשרת */
      if (all('.chain-blank').length && all('[data-o].chipx').length) { const chk = all('[data-chk]')[0]; if (chk) { click(chk); continue; } const o = all('.chipx[data-o]:not(.placed)'); if (o.length) { click(o[Math.floor(Math.random() * o.length)]); continue; } }
      /* מיון לתיבות */
      const bins = all('.bin[data-b]');
      if (bins.length) { const c = all('.chip-pool > .chipx:not(.placed)')[0]; if (c) { const label = c.textContent; click(c); const k = Math.floor(Math.random() * bins.length); const b = root.querySelectorAll('.bin[data-b]')[k]; b && b.click(); continue; } }
      /* התאמת זוגות */
      if (all('[data-l]').length && all('[data-r]').length && all('.sort-item[data-l]').length) { const l = all('.sort-item[data-l]')[0]; if (l) { const i = l.dataset.l; click(l); const r = root.querySelector(`[data-r="${i}"]`); r && r.click(); continue; } }
      /* סידור */
      const pool = all('#pool .sort-item'); if (pool.length) { pool.sort((a, b) => +a.dataset.i - +b.dataset.i); click(pool[0]); continue; }
      /* טבלת ניבוי */
      const pc = all('.pcell.empty')[0]; if (pc) { pc.click(); continue; }
      /* ניבוי רמות */
      const preds = all('.pred-row'); if (preds.length && all('[data-chk]').length === 0) { const row = preds.find(r => !r.querySelector('button.on')); if (row) { click(row.querySelector('button')); continue; } }
      /* טווח זמן ובחירות */
      const chk0 = (root.querySelector('[data-tx]') || root.querySelector('.match-grid')) && all('[data-chk]')[0]; if (chk0) { click(chk0); continue; }
      const talk = root.querySelector('[data-nightnote]') && all('[data-t="talk"]')[0]; if (talk) { click(talk); continue; }
      const tok = all('.t-ok').find(b => !clicked.has(b) && b.matches('button:not(.pcell):not(.pick)'));
      if (tok) { click(tok); continue; }
      const chk = all('[data-chk]')[0] || btnText(/בדיקה ✔|▶ מריצים|▶$/); if (chk) { click(chk); continue; }
      const nx = all('[data-next]')[0]; if (nx) { click(nx); continue; }
      const goB = all('[data-go]')[0] || all('[data-nx]')[0]; if (goB) { click(goB); continue; }
      const skip = all('[data-skip]')[0]; if (skip) { click(skip); continue; }
      const run = all('[data-run]')[0];
      let cands = all('button').filter(b => !b.matches('[data-prev], .back, [data-act], .certbtn, [data-card], .qm'));
      const fresh = cands.filter(b => !clicked.has(b));
      if (fresh.length) cands = fresh;
      if (run && stuck > 3) el = run;
      if (!el && cands.length) el = cands[Math.floor(Math.random() * cands.length)];
      if (!el) { await wait(250); stuck++; if (stuck > 40) break; continue; }
      click(el);
      if (stuck > 60) await wait(100);
    }
    results.push({ id, finished, steps, errs: window.__errs.slice(errs0), tail: finished == null ? root.textContent.replace(/\s+/g, ' ').slice(-260) : '' });
  }
  window.BOT_RESULT = results; return results;
};
