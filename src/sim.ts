// sim.ts — simulators with KNOWN ground truth, so every detector and estimator here can be scored, not just displayed.
import * as S from "./stats";
const { mulberry32, gauss } = S;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// ───────────── 1. annotators ─────────────
export const CLASSES = ["pick", "place", "open", "close", "pour", "wipe", "idle"];
const PARTNER = [1, 0, 3, 2, 5, 4, 0];
export interface AnnParams { items: number; R: number; acc: number; bad: boolean; lazy: boolean; seed: number; }
export interface AnnResult {
  truth: number[]; labels: number[][]; consensus: number[]; agreeFrac: number[]; adjudicate: number[];
  kappa: number[][]; meanKappa: number[]; fleiss: number; alpha: number; goldN: number;
  goldAcc: { acc: number; lo: number; hi: number }[]; consGold: { acc: number; lo: number; hi: number }; confusion: number[][]; outlier: number;
}
export function simAnnotators(p: AnnParams): AnnResult {
  const rnd = mulberry32(p.seed), K = CLASSES.length; const prior = [0.22, 0.2, 0.12, 0.12, 0.1, 0.1, 0.14];
  const draw = () => { let u = rnd(), k = 0; while (k < K - 1 && u > prior[k]) { u -= prior[k]; k++; } return k; };
  const truth = Array.from({ length: p.items }, draw);
  const accs = Array.from({ length: p.R }, (_, i) => clamp(p.acc + (rnd() - 0.5) * 0.04, 0.5, 0.995));
  if (p.bad) accs[p.R - 1] = 0.58;
  const labels = accs.map((a, r) => truth.map((t) => {
    if (p.lazy && r === 0 && rnd() < 0.4) return 6;
    if (rnd() < a) return t;
    if (rnd() < 0.6) return PARTNER[t];
    let w = Math.floor(rnd() * (K - 1)); if (w >= t) w++; return w;
  }));
  const consensus: number[] = [], agreeFrac: number[] = [], adjudicate: number[] = [];
  for (let i = 0; i < p.items; i++) {
    const cnt = new Array(K).fill(0); labels.forEach((l) => cnt[l[i]]++); let best = 0; for (let k = 1; k < K; k++) if (cnt[k] > cnt[best]) best = k;
    consensus.push(best); agreeFrac.push(cnt[best] / p.R); if (cnt[best] / p.R < 0.6) adjudicate.push(i);
  }
  const kappa = labels.map((a) => labels.map((b) => S.cohenKappa(a, b, K)));
  const meanKappa = kappa.map((row, i) => row.reduce((s, v, j) => s + (j === i ? 0 : v), 0) / (p.R - 1));
  const counts = truth.map((_, i) => { const c = new Array(K).fill(0); labels.forEach((l) => c[l[i]]++); return c; });
  const goldN = Math.round(p.items * 0.25);
  const acc = (arr: number[]) => { let x = 0; for (let i = 0; i < goldN; i++) if (arr[i] === truth[i]) x++; const [lo, hi] = S.wilson(x, goldN); return { acc: x / goldN, lo, hi }; };
  const confusion = Array.from({ length: K }, () => new Array(K).fill(0)); const worst = meanKappa.indexOf(Math.min(...meanKappa));
  labels[worst].forEach((l, i) => confusion[consensus[i]][l]++);
  return { truth, labels, consensus, agreeFrac, adjudicate, kappa, meanKappa, fleiss: S.fleissKappa(counts), alpha: S.krippendorffAlpha(labels, K), goldN, goldAcc: labels.map(acc), consGold: acc(consensus), confusion, outlier: worst };
}

// ───────────── 2. lot inspection ─────────────
export interface InspParams { N: number; p1: number; p2: number; alpha: number; beta: number; pTrue: number; seed: number; }
export function inspect(p: InspParams) {
  const plan = S.findPlan(p.N, p.p1, p.p2, p.alpha, p.beta); if (!plan) return null;
  const rnd = mulberry32(p.seed); const D = Math.round(p.N * p.pTrue);
  const lot = new Uint8Array(p.N); for (let i = 0; i < D; i++) lot[i] = 1;
  for (let i = p.N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [lot[i], lot[j]] = [lot[j], lot[i]]; }
  let d = 0; for (let i = 0; i < plan.n; i++) d += lot[i]; // lot is shuffled, first n = a simple random sample
  const accept = d <= plan.c;
  const mc = (pt: number) => { const Dd = Math.round(p.N * pt); let acc = 0; const T = 2000; for (let t = 0; t < T; t++) { const hit = new Set<number>(); let dd = 0; while (hit.size < plan.n) { const j = Math.floor(rnd() * p.N); if (!hit.has(j)) { hit.add(j); if (j < Dd) dd++; } } if (dd <= plan.c) acc++; } return acc / T; };
  return { plan, D, d, accept, upper95: S.cpUpper(d, plan.n, 0.05), lower95: S.cpLower(d, plan.n, 0.05), oc: S.ocCurve(p.N, plan.n, plan.c, Math.max(p.p2 * 2, 0.1)), truthOk: p.pTrue <= p.p2, mcP1: mc(p.p1), mcP2: mc(p.p2), theoryP1: plan.paAtP1, theoryP2: plan.paAtP2 };
}

// ───────────── 3. operators, empirical Bayes ─────────────
export interface OpRow { name: string; n: number; x: number; truth: number; naive: number; post: number; lo: number; hi: number; pBelow: number; }
export function simOperators(seed: number, threshold = 0.88) {
  const rnd = mulberry32(seed); const rows: OpRow[] = [];
  for (let i = 0; i < 36; i++) {
    const bad = rnd() < 0.12; const truth = bad ? 0.68 + rnd() * 0.1 : clamp(0.95 - Math.abs(gauss(rnd)) * 0.04, 0.8, 0.99);
    const n = Math.max(4, Math.round(Math.exp(2.6 + gauss(rnd) * 1.0))); let x = 0; for (let k = 0; k < n; k++) if (rnd() < truth) x++;
    rows.push({ name: `OP-${String(i + 1).padStart(2, "0")}`, n, x, truth, naive: x / n, post: 0, lo: 0, hi: 0, pBelow: 0 });
  }
  const pr = S.fitBetaPrior(rows.map((r) => r.x), rows.map((r) => r.n));
  for (const r of rows) { const a = pr.a + r.x, b = pr.b + r.n - r.x; r.post = a / (a + b); r.lo = S.betaQuantile(a, b, 0.05); r.hi = S.betaQuantile(a, b, 0.95); r.pBelow = S.betai(a, b, threshold); }
  const mae = (f: (r: OpRow) => number) => rows.reduce((s, r) => s + Math.abs(f(r) - r.truth), 0) / rows.length;
  const rank = (f: (r: OpRow) => number) => [...rows].sort((a, b) => f(a) - f(b)).slice(0, 5).filter((r) => r.truth < 0.8).length;
  return { rows, prior: pr, maeNaive: mae((r) => r.naive), maeEB: mae((r) => r.post), badTotal: rows.filter((r) => r.truth < 0.8).length, naiveCatch: rank((r) => r.naive), ebCatch: rank((r) => r.post), threshold, flagged: rows.filter((r) => r.pBelow >= 0.8) };
}

// ───────────── 4. sensor faults + detectors ─────────────
export type FaultType = "gap" | "reversal" | "spike" | "flatline" | "clipping" | "drift";
export const FAULTS: FaultType[] = ["gap", "reversal", "spike", "flatline", "clipping", "drift"];
export interface Ev { type: FaultType; t0: number; t1: number; }
export const FS = 100, RAIL = 8;
export function simSensor(seed: number) {
  const rnd = mulberry32(seed), n = 30 * FS; const t: number[] = [], x: number[] = [];
  for (let i = 0; i < n; i++) { const s = i / FS; t.push(s); x.push(2.2 * Math.sin(2 * Math.PI * 0.5 * s) + 1.1 * Math.sin(2 * Math.PI * 1.5 * s + 1) + 0.5 * Math.sin(2 * Math.PI * 5 * s) + gauss(rnd) * 0.15); }
  const truth: Ev[] = []; const J = () => (rnd() - 0.5) * 0.4; const idx = (s: number) => Math.round(s * FS);
  const d0 = 3 + J(); for (let i = idx(d0); i < idx(d0 + 4); i++) x[i] += (4 * (i - idx(d0))) / (4 * FS); truth.push({ type: "drift", t0: d0, t1: d0 + 4 });
  for (const s of [9, 20]) { const a = s + J(); for (let i = idx(a); i < idx(a + 0.8); i++) x[i] = clamp(x[i] * 5, -RAIL, RAIL); truth.push({ type: "clipping", t0: a, t1: a + 0.8 }); }
  for (const s of [12, 24]) { const a = s + J(), v = x[idx(a)]; for (let i = idx(a); i < idx(a + 0.6); i++) x[i] = v; truth.push({ type: "flatline", t0: a, t1: a + 0.6 }); }
  for (const s of [2, 8.4, 11.2, 14, 15.1, 21.9, 25.8, 28.5]) { const a = s + J() * 0.5, i = idx(a); x[i] += (rnd() < 0.5 ? -1 : 1) * (7 + rnd() * 4); truth.push({ type: "spike", t0: i / FS, t1: i / FS }); }
  const rev = idx(18 + J()); t[rev] = t[rev - 1] - 0.002; truth.push({ type: "reversal", t0: t[rev], t1: t[rev] });
  const drop: [number, number][] = [[10.5 + J() * 0.4, 25], [16 + J() * 0.4, 30], [27 + J() * 0.4, 20]];
  const keep = new Array(n).fill(true);
  for (const [s, len] of drop) { const i0 = idx(s); for (let i = i0; i < i0 + len; i++) keep[i] = false; truth.push({ type: "gap", t0: t[i0 - 1], t1: t[i0 + len] }); }
  return { t: t.filter((_, i) => keep[i]), x: x.filter((_, i) => keep[i]), truth };
}
export interface DetParams { spikeZ: number; flatMin: number; clipMin: number; gapF: number; driftThr: number; }
export function detect(t: number[], x: number[], p: DetParams): Ev[] {
  const out: Ev[] = []; const n = x.length; const dts = t.slice(1).map((v, i) => v - t[i]); const med = [...dts].sort((a, b) => a - b)[dts.length >> 1];
  for (let i = 1; i < n; i++) { const dt = t[i] - t[i - 1]; if (dt <= 0) out.push({ type: "reversal", t0: t[i], t1: t[i] }); else if (dt > p.gapF * med) out.push({ type: "gap", t0: t[i - 1], t1: t[i] }); }
  const w = 6, z: number[] = new Array(n).fill(0);
  for (let i = w; i < n - w; i++) { const win = x.slice(i - w, i + w + 1).sort((a, b) => a - b), m = win[w]; const mad = win.map((v) => Math.abs(v - m)).sort((a, b) => a - b)[w]; z[i] = Math.abs(x[i] - m) / (1.4826 * mad + 1e-6); }
  const stuck = new Uint8Array(n); for (let i = 1; i < n; i++) if (Math.abs(x[i] - x[i - 1]) < 1e-9) { for (let k = Math.max(0, i - 3); k < Math.min(n, i + 4); k++) stuck[k] = 1; } // edges of flatline / clipping are not spikes
  for (let i = w; i < n - w; i++) if (!stuck[i] && z[i] > p.spikeZ && z[i - 1] <= p.spikeZ && z[i + 1] <= p.spikeZ) out.push({ type: "spike", t0: t[i], t1: t[i] });
  const runs = (pred: (i: number) => boolean, min: number, type: FaultType) => { let s = -1; for (let i = 1; i <= n; i++) { const ok = i < n && pred(i); if (ok && s < 0) s = i - 1; if (!ok && s >= 0) { if (i - s >= min) out.push({ type, t0: t[s], t1: t[i - 1] }); s = -1; } } };
  runs((i) => Math.abs(x[i] - x[i - 1]) < 1e-9 && Math.abs(x[i]) < RAIL - 1e-6, p.flatMin, "flatline");
  runs((i) => Math.abs(x[i]) >= RAIL - 1e-9, p.clipMin, "clipping");
  // drift = sustained shift of the rolling MEDIAN over a 2 s window (robust to spikes, clipping and stuck values)
  const W = 200; let s0 = -1, last = -1;
  for (let i = W; i <= n; i += 10) {
    const med2 = [...x.slice(i - W, i)].sort((a, b) => a - b)[W >> 1]; const hot = Math.abs(med2) > p.driftThr;
    if (hot) { if (s0 < 0) s0 = i - W; last = i - 1; }
    if ((!hot || i + 10 > n) && s0 >= 0) { if (last - s0 > 100) out.push({ type: "drift", t0: t[s0], t1: t[Math.min(last, n - 1)] }); s0 = -1; }
  }
  return out;
}
export function scoreDetections(truth: Ev[], det: Ev[], tol = 0.06) {
  const hit = (a: Ev, b: Ev) => a.type === b.type && a.t0 - tol <= b.t1 && b.t0 - tol <= a.t1;
  return FAULTS.map((f) => {
    const T = truth.filter((e) => e.type === f), D = det.filter((e) => e.type === f);
    const tp = T.filter((e) => D.some((d) => hit(e, d))).length, fp = D.filter((d) => !T.some((e) => hit(e, d))).length, fn = T.length - tp;
    const pr = tp + fp ? tp / (tp + fp) : 1, rc = T.length ? tp / T.length : 1; return { type: f, truth: T.length, tp, fp, fn, precision: pr, recall: rc, f1: pr + rc ? (2 * pr * rc) / (pr + rc) : 0 };
  });
}

// ───────────── 5. drift ─────────────
export interface DriftParams { light: number; motion: number; dur: number; mix: number; seed: number; }
export function simDrift(p: DriftParams) {
  const rnd = mulberry32(p.seed); const ref = { bright: [] as number[], motion: [] as number[], dur: [] as number[], scen: [0.4, 0.25, 0.2, 0.15] };
  const cur = { bright: [] as number[], motion: [] as number[], dur: [] as number[], scen: ref.scen.map((v, i) => v * (1 - p.mix) + [0.05, 0.1, 0.15, 0.7][i] * p.mix) };
  for (let i = 0; i < 800; i++) { ref.bright.push(115 + gauss(rnd) * 18); ref.motion.push(Math.exp(gauss(rnd) * 0.5)); ref.dur.push(clamp(45 + gauss(rnd) * 10, 8, 120)); }
  for (let i = 0; i < 400; i++) { cur.bright.push(115 + p.light + gauss(rnd) * 18); cur.motion.push(p.motion * Math.exp(gauss(rnd) * 0.5)); cur.dur.push(clamp(45 + p.dur + gauss(rnd) * 10, 8, 120)); }
  const feat = (k: "bright" | "motion" | "dur", name: string) => ({ name, key: k, psi: S.psi(ref[k], cur[k]), ks: S.ks2(ref[k], cur[k]) });
  return { ref, cur, feats: [feat("bright", "brightness"), feat("motion", "motion energy"), feat("dur", "clip duration")], js: S.jsDiv(ref.scen, cur.scen) };
}

// ───────────── 6. review triage: a real logistic regression ─────────────
export function simTriage(seed: number) {
  const rnd = mulberry32(seed), N = 3000; const X: number[][] = [], y: number[] = [];
  for (let i = 0; i < N; i++) {
    const d = rnd() < 0.07 ? 1 : 0; const a = (p: number) => (rnd() < p ? 1 : 0);
    X.push([clamp(0.92 - 0.22 * d + gauss(rnd) * 0.09, 0, 1), clamp(0.12 + 0.3 * d + gauss(rnd) * 0.13, 0, 1), a(0.08 + 0.3 * d) + a(0.08 + 0.3 * d) + a(0.05 + 0.15 * d), clamp(0.2 + 0.1 * d + gauss(rnd) * 0.12, 0, 1)]); y.push(d);
  }
  const names = ["model confidence", "annotator disagreement", "sensor anomaly count", "operator risk"];
  const split = 1500; const mu = names.map((_, j) => X.slice(0, split).reduce((s, r) => s + r[j], 0) / split);
  const sd = names.map((_, j) => Math.sqrt(X.slice(0, split).reduce((s, r) => s + (r[j] - mu[j]) ** 2, 0) / split) + 1e-9);
  const Z = X.map((r) => r.map((v, j) => (v - mu[j]) / sd[j])); const w = new Array(4).fill(0); let b = -2.5;
  const sig = (v: number) => 1 / (1 + Math.exp(-v)); const losses: number[] = [];
  for (let ep = 0; ep < 400; ep++) {
    const g = new Array(4).fill(0); let gb = 0, loss = 0;
    for (let i = 0; i < split; i++) { const p = sig(b + Z[i].reduce((s, v, j) => s + v * w[j], 0)), e = p - y[i]; for (let j = 0; j < 4; j++) g[j] += e * Z[i][j]; gb += e; loss -= y[i] ? Math.log(p + 1e-12) : Math.log(1 - p + 1e-12); }
    for (let j = 0; j < 4; j++) w[j] -= 0.3 * (g[j] / split + 0.001 * w[j]); b -= 0.3 * (gb / split); if (ep % 20 === 0) losses.push(loss / split);
  }
  const hs = Z.slice(split).map((r) => b + r.reduce((s, v, j) => s + v * w[j], 0)), hy = y.slice(split), hconf = X.slice(split).map((r) => 1 - r[0]);
  const curve = (score: number[]) => { const o = score.map((_, i) => i).sort((a, c) => score[c] - score[a]); const tot = hy.reduce((s, v) => s + v, 0); return Array.from({ length: 101 }, (_, k) => { const m = Math.round((k / 100) * o.length); let hit = 0; for (let i = 0; i < m; i++) hit += hy[o[i]]; return hit / tot; }); };
  const rr = mulberry32(seed + 5); const rand = Array.from({ length: 101 }, () => 0); for (let r = 0; r < 100; r++) { const c = curve(hy.map(() => rr())); c.forEach((v, k) => (rand[k] += v / 100)); }
  const learned = curve(hs), unc = curve(hconf);
  return { names, w, b, auc: S.auc(hs, hy), aucUnc: S.auc(hconf, hy), prevalence: hy.reduce((s, v) => s + v, 0) / hy.length, holdout: hy.length, learned, unc, rand, losses };
}

// ───────────── release decision: every gate comes from a module above ─────────────
export interface Params { ann: AnnParams; insp: InspParams; opsSeed: number; det: DetParams; sensorSeed: number; drift: DriftParams; triSeed: number; }
export const defaults = (healthy: boolean): Params => ({
  ann: { items: 400, R: 4, acc: healthy ? 0.95 : 0.9, bad: !healthy, lazy: false, seed: 11 },
  insp: { N: 2000, p1: 0.01, p2: 0.05, alpha: 0.05, beta: 0.1, pTrue: healthy ? 0.008 : 0.07, seed: 3 },
  opsSeed: 4, det: { spikeZ: 6, flatMin: 15, clipMin: 4, gapF: 2.5, driftThr: 1.5 }, sensorSeed: 8,
  drift: { light: healthy ? 0 : -35, motion: 1, dur: 0, mix: healthy ? 0 : 0.7, seed: 2 }, triSeed: 21,
});
export function audit(P: Params) {
  const ann = simAnnotators(P.ann), ins = inspect(P.insp), ops = simOperators(P.opsSeed), sn = simSensor(P.sensorSeed);
  const sc = scoreDetections(sn.truth, detect(sn.t, sn.x, P.det)), dr = simDrift(P.drift), tri = simTriage(P.triSeed);
  const maxPsi = Math.max(...dr.feats.map((f) => f.psi)), f1 = sc.reduce((s, r) => s + r.f1, 0) / sc.length;
  const gates = [
    { id: "agreement", name: "Label agreement (Krippendorff α)", value: ann.alpha.toFixed(3), rule: "≥ 0.80", ok: ann.alpha >= 0.8, tab: "labels" },
    { id: "gold", name: "Consensus accuracy on gold set (95% lower bound)", value: (ann.consGold.lo * 100).toFixed(1) + "%", rule: "≥ 92%", ok: ann.consGold.lo >= 0.92, tab: "labels" },
    { id: "lot", name: "Lot inspection (exact, hypergeometric plan)", value: ins ? `${ins.d}/${ins.plan.n} defects, ≤${(ins.upper95 * 100).toFixed(1)}% @95%` : "no plan", rule: ins ? `accept if ≤ ${ins.plan.c} defects` : "", ok: !!ins && ins.accept && ins.upper95 <= P.insp.p2, tab: "lot" },
    { id: "drift", name: "Distribution drift (max PSI)", value: maxPsi.toFixed(3), rule: "< 0.25", ok: maxPsi < 0.25 && dr.js < 0.1, tab: "drift" },
    { id: "ops", name: "Operators at risk (posterior P(rate < 88%) ≥ 0.8)", value: `${ops.flagged.length} of ${ops.rows.length}`, rule: "≤ 15% (they go to 100% review)", ok: ops.flagged.length <= 0.15 * ops.rows.length, tab: "ops" },
    { id: "sensors", name: "Fault detectors validated vs injected truth (macro F1)", value: f1.toFixed(2), rule: "≥ 0.85", ok: f1 >= 0.85, tab: "sensors" },
    { id: "triage", name: "Review-prioritization model (holdout AUC)", value: tri.auc.toFixed(3), rule: "≥ 0.80", ok: tri.auc >= 0.8, tab: "triage" },
  ];
  return { gates, go: gates.every((g) => g.ok), ann, ins, ops, sc, dr, tri };
}
