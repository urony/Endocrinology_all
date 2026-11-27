'use strict';
let MEAL = 200;
/* ===== מודל איכותי של איזון הגלוקוז (להמחשה בלבד). צעד = 5 דקות =====
   beta: יכולת ההפרשה של תאי ביתא. sensM: רגישות שריר ושומן. sensL: רגישות הכבד. */
const SUGAR_STATES = {
  normal: { n: 'אדם בריא', beta: 1, sensM: 1, sensL: 1, g0: 90 },
  t1: { n: 'סוכרת סוג 1', beta: 0.004, sensM: 1, sensL: 1, g0: 300, k0: 3 },
  t2e: { n: 'סוכרת סוג 2 בתחילתה', beta: 1.12, sensM: 0.03, sensL: 0.09, g0: 131 },
  t2l: { n: 'סוכרת סוג 2 מתקדמת', beta: 0.37, sensM: 0.03, sensL: 0.08, g0: 180 },
  gdm: { n: 'סוכרת היריון', beta: 1.95, sensM: 0.13, sensL: 0.21, g0: 102 },
  hypo: { n: 'היפוגליקמיה מעודף אינסולין', beta: 1, sensM: 1, sensL: 1, g0: 90, ext: 3 },
  pre: { n: 'טרום-סוכרת', beta: 1.71, sensM: 0.18, sensL: 0.17, g0: 104 },
};
function sugarRun(o) {
  const base = SUGAR_STATES[o.state || 'normal'], bm = o.betaMul != null ? o.betaMul : 1, sm = o.sensMul != null ? o.sensMul : 1;
  const S = { ...base, beta: base.beta * bm, sensM: base.sensM * sm, sensL: base.sensL * sm }, steps = o.steps || 72; // 6 שעות
  let G = o.g0 != null ? o.g0 : S.g0, Ie = null, glyc = 60, ket = S.k0 || 0.1;
  const out = [];
  const secretion = g => S.beta * clamp(10 + 1.15 * (g - 90), 1.5, 82);
  Ie = S.beta < 0.05 ? 0.2 : secretion(G);
  const warm = o.noWarm ? 0 : 144; // מתייצבים לפני תחילת התרחיש
  for (let t = -warm; t <= steps; t++) {
    const on = t >= 0;
    const meal = on && o.meal != null ? o.meal : null;
    let carbs = 0;
    if (meal != null) { const m = t - meal; if (m >= 0 && m < 30) carbs = (m / 36) * Math.exp(-m / 6) * MEAL * (o.lowCarb ? 0.55 : 1); }
    const ex = on && o.exercise != null && t >= o.exercise && t < o.exercise + 12;
    const stress = on && o.stress != null && t >= o.stress && t < o.stress + 24;
    let ext = 0;
    const dose = o.insulin || base.ext || 0;
    if (dose && on) { const at = o.insulinAt != null ? o.insulinAt : 0, m = t - at; if (m >= 0) ext = [0, 18, 45, 110][dose] * (m / 12) * Math.exp(1 - m / 12); }
    if (o.insulinBasal) ext += o.insulinBasal;
    Ie += (secretion(G) - Ie) * 0.3;
    const I = Ie + ext;
    const boostM = (o.active ? 1.35 : 1) * (o.metformin ? 1.12 : 1) * (stress ? 0.65 : 1);
    const xM = S.sensM * boostM * I / 10, xL = S.sensL * (o.metformin ? 1.15 : 1) * (o.active ? 1.22 : 1) * (stress ? 0.7 : 1) * I / 10;
    let gn = clamp(1 + (92 - G) / 55, 0.35, 2.6) + 0.75 * Math.max(0, 1 - Math.min(1, I / 8));
    if (stress) gn += 0.5;
    let hgp = 1.9 * (0.4 + 0.6 * gn) / (0.42 + 0.58 * Math.min(xL, 6));
    if (o.metformin) hgp *= 0.78;
    if (stress) hgp += 2.4;
    const brain = G > 55 ? 1.0 : 1.0 * Math.max(0, (G - 20) / 35);
    const muscle = Math.min(xM, 11) * G / 100 * 0.9;
    const exUp = ex ? 2.1 * Math.min(1.6, G / 100) * (ext > 8 ? 1.5 : 1) : 0;
    const renal = G > 180 ? (G - 180) * 0.022 : 0;
    const mass = Math.max(0, G - 92) * 0.012 * (o.active ? 1.45 : 1); // קליטה שתלויה בריכוז עצמו
    const dG = carbs + hgp - brain - muscle - exUp - renal - mass;
    G = clamp(G + dG, 25, 600);
    const xF = S.sensM * I / 10 + (S.beta > 0.3 ? 0.35 : 0);
    ket = clamp(ket + (xF < 0.35 ? (0.35 - xF) * 0.5 : -0.12 * Math.min(2, xF)), 0.1, 6);
    const store = xL > 1.4 && G > 100, release = !store && (gn > 1.05 || xL < 0.8 || ex || stress);
    glyc = clamp(glyc + (store ? 1.1 : release ? -0.8 : -0.15), 4, 100);
    if (on) out.push({ t, G, I: I * (S.beta < 0.05 && !ext ? 1 : 1), Ie, ext, gn, hgp, muscle: muscle + exUp, renal, brain, ket, glyc, store, release, ex, stress, carbs });
  }
  return out;
}
function sugarStats(run) {
  const at = i => run[Math.min(i, run.length - 1)];
  return { start: run[0].G, peak: Math.max(...run.map(p => p.G)), h2: at(24).G, min: Math.min(...run.map(p => p.G)), insStart: run[0].I, insPeak: Math.max(...run.map(p => p.I)), ket: Math.max(...run.map(p => p.ket)) };
}
