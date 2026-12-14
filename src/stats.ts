// stats.ts — the statistics a data-quality lead has to be able to defend. Pure TypeScript, no dependencies.

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

// ── special functions ──
const LG = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
export function lgamma(x: number): number {
  let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t);
  let s = 1.000000000190015; for (const c of LG) s += c / ++y;
  return -t + Math.log((2.5066282746310005 * s) / x);
}
const logC = (n: number, k: number) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);

function betacf(a: number, b: number, x: number) {
  const FP = 1e-300; let c = 1, d = 1 - ((a + b) * x) / (a + 1); if (Math.abs(d) < FP) d = FP; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m; let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-15) break;
  }
  return h;
}
/** Regularized incomplete beta I_x(a,b). */
export function betai(a: number, b: number, x: number): number {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}
export function betaQuantile(a: number, b: number, q: number): number {
  let lo = 0, hi = 1; for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; betai(a, b, m) < q ? (lo = m) : (hi = m); } return (lo + hi) / 2;
}
export function binomCdf(x: number, n: number, p: number): number { return x < 0 ? 0 : x >= n ? 1 : 1 - betai(x + 1, n - x, p); }

// ── intervals ──
/** Exact one-sided upper bound on a defect rate: x defects in n samples, confidence 1-alpha. */
export const cpUpper = (x: number, n: number, alpha = 0.05) => (x >= n ? 1 : betaQuantile(x + 1, n - x, 1 - alpha));
export const cpLower = (x: number, n: number, alpha = 0.05) => (x <= 0 ? 0 : betaQuantile(x, n - x + 1, alpha));
export function wilson(x: number, n: number, z = 1.96): [number, number] {
  if (!n) return [0, 1]; const p = x / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - r) / d, (c + r) / d];
}

// ── inter-annotator agreement ──
export function cohenKappa(a: number[], b: number[], K: number): number {
  const n = a.length; const m = Array.from({ length: K }, () => new Array(K).fill(0));
  for (let i = 0; i < n; i++) m[a[i]][b[i]]++;
  let po = 0, pe = 0; for (let k = 0; k < K; k++) { po += m[k][k]; pe += (m[k].reduce((s, v) => s + v, 0) / n) * (m.reduce((s, r) => s + r[k], 0) / n); }
  po /= n; return pe === 1 ? 1 : (po - pe) / (1 - pe);
}
/** counts[i][k] = raters who put item i in category k (equal raters per item). */
export function fleissKappa(counts: number[][]): number {
  const N = counts.length, K = counts[0].length, n = counts[0].reduce((s, v) => s + v, 0);
  const pj = new Array(K).fill(0); let Pbar = 0;
  for (const row of counts) { let s = 0; row.forEach((v, k) => { pj[k] += v; s += v * v; }); Pbar += (s - n) / (n * (n - 1)); }
  Pbar /= N; const Pe = pj.reduce((s, v) => s + (v / (N * n)) ** 2, 0);
  return (Pbar - Pe) / (1 - Pe);
}
/** Krippendorff's alpha, nominal, any number of raters, missing values = null. data[rater][unit]. */
export function krippendorffAlpha(data: (number | null)[][], K: number): number {
  const U = data[0].length; const o = Array.from({ length: K }, () => new Array(K).fill(0));
  for (let u = 0; u < U; u++) {
    const v = data.map((r) => r[u]).filter((x): x is number => x !== null); const m = v.length; if (m < 2) continue;
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (i !== j) o[v[i]][v[j]] += 1 / (m - 1);
  }
  const nc = o.map((r) => r.reduce((s, x) => s + x, 0)); const n = nc.reduce((s, x) => s + x, 0);
  let off = 0, exp = 0; for (let c = 0; c < K; c++) for (let k = 0; k < K; k++) if (c !== k) { off += o[c][k]; exp += nc[c] * nc[k]; }
  return exp === 0 ? 1 : 1 - ((n - 1) * off) / exp;
}

// ── acceptance sampling on a finite lot (hypergeometric, exact) ──
export function hyperPmf(N: number, D: number, n: number, k: number) {
  if (k < 0 || k > D || k > n || n - k > N - D) return 0; return Math.exp(logC(D, k) + logC(N - D, n - k) - logC(N, n));
}
export function hyperCdf(N: number, D: number, n: number, c: number) { let s = 0; for (let k = 0; k <= c; k++) s += hyperPmf(N, D, n, k); return Math.min(1, s); }
export interface Plan { n: number; c: number; paAtP1: number; paAtP2: number; }
/** Smallest sample n and accept number c with P(accept | rate=p1) >= 1-alpha and P(accept | rate=p2) <= beta. */
export function findPlan(N: number, p1: number, p2: number, alpha = 0.05, beta = 0.1): Plan | null {
  const D1 = Math.max(0, Math.round(N * p1)), D2 = Math.min(N, Math.max(D1 + 1, Math.ceil(N * p2)));
  for (let n = 1; n <= N; n++) {
    let c = -1, cum = 0;
    for (let k = 0; k <= Math.min(n, D2); k++) { cum += hyperPmf(N, D2, n, k); if (cum <= beta) c = k; else break; }
    if (c < 0) continue;
    const pa1 = hyperCdf(N, D1, n, c); if (pa1 >= 1 - alpha) return { n, c, paAtP1: pa1, paAtP2: hyperCdf(N, D2, n, c) };
  }
  return null;
}
export function ocCurve(N: number, n: number, c: number, pmax: number, pts = 60) {
  return Array.from({ length: pts + 1 }, (_, i) => { const p = (i / pts) * pmax; return { p, pa: hyperCdf(N, Math.round(N * p), n, c) }; });
}

// ── empirical-Bayes shrinkage for rates observed with very different sample sizes ──
export function fitBetaPrior(x: number[], n: number[]): { a: number; b: number } {
  const tot = n.reduce((s, v) => s + v, 0); const m = x.reduce((s, v) => s + v, 0) / tot;
  const r = x.map((v, i) => v / n[i]); let v = 0, w = 0; r.forEach((ri, i) => { v += n[i] * (ri - m) ** 2; w += n[i]; }); v /= w;
  const nbar = tot / x.length; const sampling = (m * (1 - m)) / nbar; const pv = Math.max(v - sampling, 1e-4); // between-operator variance
  const k = Math.max((m * (1 - m)) / pv - 1, 2); return { a: m * k, b: (1 - m) * k };
}

// ── drift ──
export function quantiles(x: number[], qs: number[]) { const s = [...x].sort((a, b) => a - b); return qs.map((q) => s[Math.min(s.length - 1, Math.floor(q * s.length))]); }
export function psi(ref: number[], cur: number[], bins = 10): number {
  const edges = quantiles(ref, Array.from({ length: bins - 1 }, (_, i) => (i + 1) / bins));
  const bin = (v: number) => { let k = 0; while (k < edges.length && v > edges[k]) k++; return k; };
  const pr = new Array(bins).fill(0), pc = new Array(bins).fill(0); ref.forEach((v) => pr[bin(v)]++); cur.forEach((v) => pc[bin(v)]++);
  let s = 0; for (let k = 0; k < bins; k++) { const a = Math.max(pr[k] / ref.length, 1e-4), b = Math.max(pc[k] / cur.length, 1e-4); s += (b - a) * Math.log(b / a); } return s;
}
export function ks2(a: number[], b: number[]): { d: number; p: number } {
  const x = [...a].sort((u, v) => u - v), y = [...b].sort((u, v) => u - v); let i = 0, j = 0, d = 0;
  while (i < x.length && j < y.length) { const v = Math.min(x[i], y[j]); while (i < x.length && x[i] <= v) i++; while (j < y.length && y[j] <= v) j++; d = Math.max(d, Math.abs(i / x.length - j / y.length)); }
  const ne = (x.length * y.length) / (x.length + y.length), lam = (Math.sqrt(ne) + 0.12 + 0.11 / Math.sqrt(ne)) * d;
  let p = 0; for (let k = 1; k <= 100; k++) p += 2 * (k % 2 ? 1 : -1) * Math.exp(-2 * k * k * lam * lam); return { d, p: Math.min(1, Math.max(0, p)) };
}
export function jsDiv(p: number[], q: number[]): number {
  const m = p.map((v, i) => (v + q[i]) / 2); const kl = (a: number[], b: number[]) => a.reduce((s, v, i) => s + (v > 0 ? v * Math.log2(v / b[i]) : 0), 0);
  return (kl(p, m) + kl(q, m)) / 2;
}
export function auc(scores: number[], labels: number[]): number {
  const idx = scores.map((_, i) => i).sort((a, b) => scores[a] - scores[b]); let rankSum = 0, pos = 0;
  let i = 0; while (i < idx.length) { let j = i; while (j + 1 < idx.length && scores[idx[j + 1]] === scores[idx[i]]) j++; const r = (i + j) / 2 + 1; for (let k = i; k <= j; k++) if (labels[idx[k]]) { rankSum += r; pos++; } i = j + 1; }
  const neg = labels.length - pos; return pos && neg ? (rankSum - (pos * (pos + 1)) / 2) / (pos * neg) : 0.5;
}
