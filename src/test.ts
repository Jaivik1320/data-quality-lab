import * as S from "./stats";
import * as M from "./sim";
import { writeFileSync } from "node:fs";
let fails = 0; const out: Record<string, number> = {};
const ok = (c: boolean, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const near = (a: number, b: number, e: number, m: string) => ok(Math.abs(a - b) <= e, `${m}: got ${a.toFixed(5)}, expected ${b} (±${e})`);

// textbook values
const ck = (() => { const a: number[] = [], b: number[] = []; const add = (n: number, x: number, y: number) => { for (let i = 0; i < n; i++) { a.push(x); b.push(y); } }; add(20, 0, 0); add(5, 0, 1); add(10, 1, 0); add(15, 1, 1); return S.cohenKappa(a, b, 2); })();
near(ck, 0.4, 1e-9, "Cohen kappa, Wikipedia 50-item example"); out.cohen = ck;
const fl = [[0,0,0,0,14],[0,2,6,4,2],[0,0,3,5,6],[0,3,9,2,0],[2,2,8,1,1],[7,7,0,0,0],[3,2,6,3,0],[2,5,3,2,2],[6,5,2,1,0],[0,2,2,3,7]];
const fk = S.fleissKappa(fl); near(fk, 0.210, 5e-4, "Fleiss kappa, Wikipedia 10x5 example"); out.fleiss = fk;
const N = null; const kd: (number | null)[][] = [[1,2,3,3,2,1,4,1,2,N,N,N],[1,2,3,3,2,2,4,1,2,5,N,3],[N,3,3,3,2,3,4,2,2,5,1,N],[1,2,3,3,2,4,4,1,2,5,1,N]];
const ka = S.krippendorffAlpha(kd, 6); near(ka, 0.743, 1e-3, "Krippendorff alpha nominal with missing data, published example"); out.kripp = ka;
near(S.cpUpper(0, 59, 0.05), 1 - Math.pow(0.05, 1 / 59), 1e-9, "Clopper-Pearson 0/59 = 1-0.05^(1/59) (the 'rule of 59')"); out.cp_0_59 = S.cpUpper(0, 59, 0.05);
out.cp_up_3_100 = S.cpUpper(3, 100, 0.05); out.cp_lo_3_100 = S.cpLower(3, 100, 0.05);
// betai vs direct binomial sum (independent path)
const direct = (x: number, n: number, p: number) => { let s = 0; for (let k = 0; k <= x; k++) { let c = 1; for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1); s += c * p ** k * (1 - p) ** (n - k); } return s; };
let worst = 0; for (const [x, n, p] of [[2, 30, 0.1], [10, 50, 0.3], [0, 20, 0.05], [7, 12, 0.6]] as const) worst = Math.max(worst, Math.abs(S.binomCdf(x, n, p) - direct(x, n, p)));
ok(worst < 1e-10, `incomplete-beta binomial CDF matches direct summation (max err ${worst.toExponential(1)})`); out.binom_10_50_03 = S.binomCdf(10, 50, 0.3);
// hypergeometric & plan
out.hyper_cdf = S.hyperCdf(2000, 100, 200, 5); const plan = S.findPlan(2000, 0.01, 0.05, 0.05, 0.1)!;
ok(plan.paAtP1 >= 0.95 && plan.paAtP2 <= 0.1, `sampling plan n=${plan.n}, c=${plan.c}: Pa(1%)=${plan.paAtP1.toFixed(3)}, Pa(5%)=${plan.paAtP2.toFixed(3)}`);
const smaller = S.hyperCdf(2000, 100, plan.n - 1, plan.c); ok(!(S.hyperCdf(2000, 20, plan.n - 1, plan.c) >= 0.95 && smaller <= 0.1), "plan is minimal in n for its c");
out.plan_n = plan.n; out.plan_c = plan.c;
// empirical Bayes beats raw rates
const op = M.simOperators(4); ok(op.maeEB < op.maeNaive, `empirical Bayes MAE ${op.maeEB.toFixed(4)} < naive ${op.maeNaive.toFixed(4)}`);
const wins = [1, 2, 3, 4, 5, 6, 7, 8].filter((s) => { const o = M.simOperators(s); return o.maeEB < o.maeNaive; }).length; ok(wins >= 7, `EB beats naive on ${wins}/8 random cohorts`);
// annotators
const good = M.simAnnotators({ items: 400, R: 4, acc: 0.95, bad: false, lazy: false, seed: 11 }), bad = M.simAnnotators({ items: 400, R: 4, acc: 0.95, bad: true, lazy: false, seed: 11 });
ok(good.alpha > 0.8 && bad.alpha < good.alpha, `alpha drops when one annotator is bad (${good.alpha.toFixed(3)} → ${bad.alpha.toFixed(3)})`);
ok(bad.outlier === 3, "worst-agreement annotator identified correctly (the injected bad one)");
ok(good.consGold.acc >= Math.max(...good.goldAcc.map((g) => g.acc)) - 0.03, "consensus at least as accurate as best single annotator");
out.alpha_good = good.alpha; out.fleiss_good = good.fleiss;
// inspection MC matches theory
const ins = M.inspect({ N: 2000, p1: 0.01, p2: 0.05, alpha: 0.05, beta: 0.1, pTrue: 0.01, seed: 3 })!;
near(ins.mcP1, ins.theoryP1, 0.03, "Monte Carlo accept rate at AQL matches exact theory"); near(ins.mcP2, ins.theoryP2, 0.03, "Monte Carlo accept rate at LTPD matches exact theory");
// sensors
const sn = M.simSensor(8), sc = M.scoreDetections(sn.truth, M.detect(sn.t, sn.x, { spikeZ: 6, flatMin: 15, clipMin: 4, gapF: 2.5, driftThr: 1.5 }));
const f1 = sc.reduce((s, r) => s + r.f1, 0) / sc.length; ok(f1 >= 0.9, `detector macro-F1 vs injected truth = ${f1.toFixed(3)} (${sc.map((r) => r.type + ":" + r.tp + "/" + r.truth + "+" + r.fp + "fp").join(" ")})`);
const lax = M.scoreDetections(sn.truth, M.detect(sn.t, sn.x, { spikeZ: 1.5, flatMin: 15, clipMin: 4, gapF: 2.5, driftThr: 1.5 })).find((r) => r.type === "spike")!;
ok(lax.fp > 5, `lowering spike threshold creates false positives (${lax.fp} fp): thresholds are measurable, not guessed`);
// drift
const d0 = M.simDrift({ light: 0, motion: 1, dur: 0, mix: 0, seed: 2 }), d1 = M.simDrift({ light: -35, motion: 1, dur: 0, mix: 0.7, seed: 2 });
ok(Math.max(...d0.feats.map((f) => f.psi)) < 0.1 && Math.max(...d1.feats.map((f) => f.psi)) > 0.25, `PSI stable=${Math.max(...d0.feats.map((f) => f.psi)).toFixed(3)} vs shifted=${Math.max(...d1.feats.map((f) => f.psi)).toFixed(3)}`);
out.psi_shift = d1.feats[0].psi; out.ks_d = d1.feats[0].ks.d; out.js = d1.js;
// triage
const tr = M.simTriage(21); ok(tr.auc > 0.85 && tr.learned[10] > tr.rand[10] * 2.5, `triage AUC ${tr.auc.toFixed(3)}; at 10% review budget catches ${(tr.learned[10] * 100).toFixed(0)}% of defects vs ${(tr.rand[10] * 100).toFixed(0)}% random`);
// release decision flips
const h = M.audit(M.defaults(true)), p = M.audit(M.defaults(false));
ok(h.go, `healthy batch → GO (${h.gates.filter((g) => g.ok).length}/7 gates)`); ok(!p.go, `problem batch → NO-GO (failed: ${p.gates.filter((g) => !g.ok).map((g) => g.id).join(", ")})`);
// export for Python
writeFileSync("dist/ts_values.json", JSON.stringify({ ...out, krippData: kd, fleissData: fl, psiRef: d1.ref.bright, psiCur: d1.cur.bright }));
console.log("healthy gates:", h.gates.map((g) => `${g.id}=${g.value}${g.ok ? "✓" : "✗"}`).join(" | ")); console.log("problem gates:", p.gates.map((g) => `${g.id}=${g.value}${g.ok ? "✓" : "✗"}`).join(" | "));
console.log(fails ? `\n${fails} FAILED` : "\nALL TESTS PASSED"); process.exit(fails ? 1 : 0);
