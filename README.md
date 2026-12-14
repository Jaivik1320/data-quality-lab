# Data Quality Lab

A statistical toolkit and interactive console for deciding whether a batch of sensor and annotation data is fit to ship. Built around egocentric capture data (video, IMU, human labels), but the methods are general.

**Live demo:** open `docs/index.html` (single self-contained file, no server needed), or enable GitHub Pages on the `docs/` folder.

Every estimator is checked three ways: against textbook values, against ground truth from a simulator with injected faults, and against an independent Python implementation.

## What it does

| Module | Question it answers | Method |
|---|---|---|
| Label agreement | Can these labels train a model? | Cohen's kappa, Fleiss' kappa, Krippendorff's alpha (missing data), gold-set accuracy with Wilson intervals, majority consensus, adjudication queue |
| Lot inspection | How many clips must a human review? | Exact hypergeometric single-sampling plan search for AQL/LTPD with producer/consumer risk, OC curve, Clopper-Pearson upper bound, Monte Carlo validation |
| Operator scoring | Who is actually weak when sample sizes differ? | Empirical-Bayes beta-binomial shrinkage, credible intervals, P(rate below threshold) |
| Sensor faults | Did the capture rig misbehave? | Gap, reversal, spike (rolling MAD), flatline, clipping, drift (rolling median) detectors scored with event-level precision, recall, F1 against injected truth, plus threshold sweeps |
| Drift | Is this still the data we validated on? | PSI, two-sample KS, Jensen-Shannon on scenario mix |
| Review triage | Where should the review budget go? | Logistic regression trained by gradient descent, holdout AUC, recall-vs-budget vs random and confidence-only |
| Release decision | Ship or not? | Seven gates computed from the modules, GO / NO-GO with evidence and a SHA-256 hashed JSON report |

The "Healthy batch" scenario passes 7 of 7 gates. The "Problem batch" (weak annotator, 7% defects, lighting and mix drift) is blocked on agreement, gold accuracy, lot inspection and drift.

## Layout

```
src/stats.ts        statistics written from scratch (betai, Clopper-Pearson, kappa, alpha, hypergeometric, PSI, KS, JS, AUC)
src/sim.ts          simulators with known ground truth, detectors, scoring, the release audit
src/main.ts         UI (canvas charts, no framework)
src/test.ts         validation suite, also exports values for the Python check
python/crosscheck.py independent recomputation with numpy/scipy
build.mjs           esbuild bundle + inline into docs/index.html
```

## Run

```bash
npm install
pip install -r requirements.txt
npm run verify     # typecheck, tests + build, Python cross-check
npm test           # TypeScript validation suite only
```

Requires Node 22+ and Python 3.10+.

## Honest limits

- All data is simulated. Ground truth is what makes the evaluation possible, but detector thresholds were tuned on the same simulator, so reported F1 shows the method works, not real-world accuracy.
- Annotators, operators and sensor traces are synthetic models, not any company's data.
- The triage model uses four hand-designed features. It demonstrates budgeted review, not a production classifier.

## License

MIT
