import * as S from "./stats";
import * as M from "./sim";

declare const __SRC__: Record<string, string>;
const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const pct = (v: number, d = 1) => (v * 100).toFixed(d) + "%";
let P: M.Params = M.defaults(true); let scenario: "healthy" | "problem" = "healthy";
const COL = { a: "#22d3ee", g: "#34d399", w: "#f59e0b", r: "#f87171", v: "#a78bfa", m: "#7c8597", grid: "#1b2430" };

function cv(id: string, w: number, h: number) { const c = $(id) as HTMLCanvasElement; const d = window.devicePixelRatio || 1; c.width = w * d; c.height = h * d; c.style.width = "100%"; c.style.maxWidth = w + "px"; c.style.aspectRatio = `${w}/${h}`; const x = c.getContext("2d")!; x.scale(d, d); x.clearRect(0, 0, w, h); x.font = "11px JetBrains Mono, monospace"; return x; }
function axes(x: CanvasRenderingContext2D, w: number, h: number, pad: number[], xl: string, yl: string, xt: [number, string][], yt: [number, string][], X: (v: number) => number, Y: (v: number) => number) {
  x.strokeStyle = COL.grid; x.fillStyle = COL.m; x.lineWidth = 1;
  for (const [v, s] of yt) { x.beginPath(); x.moveTo(pad[3], Y(v)); x.lineTo(w - pad[1], Y(v)); x.stroke(); x.textAlign = "right"; x.fillText(s, pad[3] - 5, Y(v) + 4); }
  for (const [v, s] of xt) { x.textAlign = "center"; x.fillText(s, X(v), h - pad[2] + 14); }
  x.textAlign = "center"; x.fillText(xl, (w + pad[3] - pad[1]) / 2, h - 3); x.save(); x.translate(11, (h + pad[0] - pad[2]) / 2); x.rotate(-Math.PI / 2); x.fillText(yl, 0, 0); x.restore();
}
const row = (...cells: string[]) => `<div class="row wrap">${cells.join("")}</div>`;
const slider = (id: string, label: string, min: number, max: number, step: number, val: number, fmt = (v: number) => String(v)) => `<label>${label}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><b id="${id}v">${fmt(val)}</b></label>`;
function bind(id: string, set: (v: number) => void, fmt: (v: number) => string, redraw: () => void) { const e = $(id) as HTMLInputElement; e.oninput = () => { const v = +e.value; set(v); $(id + "v").textContent = fmt(v); redraw(); }; }

const TABS: [string, string][] = [["dec", "Release Decision"], ["labels", "Label Agreement"], ["lot", "Lot Inspection"], ["ops", "Operator Scoring"], ["sensors", "Sensor Faults"], ["drift", "Drift"], ["triage", "Review Triage"], ["src", "Code & Proofs"]];
let tab = "dec";
function shell() { $("nav").innerHTML = TABS.map(([k, n]) => `<button class="nb ${k === tab ? "on" : ""}" data-k="${k}">${n}</button>`).join(""); document.querySelectorAll<HTMLButtonElement>(".nb[data-k]").forEach((b) => (b.onclick = () => go(b.dataset.k!))); }
function go(k: string) { tab = k; shell(); views[k](); $("view").scrollTop = 0; }
const views: Record<string, () => void> = { dec, labels, lot, ops, sensors, drift, triage, src };

// ───────────── Release decision ─────────────
function dec() {
  const A = M.audit(P);
  $("view").innerHTML = `<h2>Should this batch ship?</h2>
  <p class="lead">Every gate below is computed by a module in the other tabs from the same batch, with the statistical method and its limits shown there. Flip the scenario and watch the evidence change the decision. Change a slider in any tab and come back: the decision follows.</p>
  <div class="row wrap"><div class="seg"><button class="${scenario === "healthy" ? "on" : ""}" id="sh">Healthy batch</button><button class="${scenario === "problem" ? "on" : ""}" id="sp">Problem batch</button></div>
  <span class="dim">Problem batch = a weak annotator, 7% true defect rate, lighting and scenario-mix drift.</span></div>
  <div class="decision ${A.go ? "go" : "nogo"}"><b>${A.go ? "GO" : "NO-GO"}</b><span>${A.gates.filter((g) => g.ok).length} of ${A.gates.length} gates passed${A.go ? "" : ": blocked by " + A.gates.filter((g) => !g.ok).map((g) => g.id).join(", ")}</span></div>
  <div class="card"><h3>Gates and evidence</h3>${A.gates.map((g) => `<div class="gate"><span class="pill ${g.ok ? "g" : "r"}">${g.ok ? "PASS" : "FAIL"}</span><b>${g.name}</b><span class="mono val">${esc(g.value)}</span><span class="dim rule">${esc(g.rule)}</span><button class="btn sm" data-t="${g.tab}">open</button></div>`).join("")}</div>
  <div class="grid2"><div class="card"><h3>What I would do next</h3><div id="next"></div></div><div class="card"><h3>Audit report <button class="btn sm" id="dl">Download JSON</button></h3><pre class="code" id="rep" style="max-height:260px"></pre></div></div>`;
  $("sh").onclick = () => { scenario = "healthy"; P = M.defaults(true); dec(); }; $("sp").onclick = () => { scenario = "problem"; P = M.defaults(false); dec(); };
  document.querySelectorAll<HTMLButtonElement>("button[data-t]").forEach((b) => (b.onclick = () => go(b.dataset.t!)));
  const next: string[] = []; const a = A.ann;
  if (!A.gates[0].ok || !A.gates[1].ok) { const cf = a.confusion.flatMap((r, i) => r.map((v, j) => ({ i, j, v }))).filter((c) => c.i !== c.j).sort((p, q) => q.v - p.v)[0]; next.push(`<b>Labels:</b> annotator ${a.outlier + 1} agrees least with the others (mean κ ${a.meanKappa[a.outlier].toFixed(2)}). Retrain on ${M.CLASSES[cf.i]} vs ${M.CLASSES[cf.j]} (the most confused pair) and send ${a.adjudicate.length} low-agreement items to adjudication before any relabel.`); }
  if (!A.gates[2].ok && A.ins) next.push(`<b>Lot:</b> found ${A.ins.d} defects in ${A.ins.plan.n} sampled clips (allowed ${A.ins.plan.c}). With 95% confidence the lot defect rate is under ${pct(A.ins.upper95)}. Reject the lot, do not sample more to "get under".`);
  if (!A.gates[3].ok) { const w = [...A.dr.feats].sort((p, q) => q.psi - p.psi)[0]; next.push(`<b>Drift:</b> ${w.name} moved most (PSI ${w.psi.toFixed(2)}). Check capture hardware and scenario mix before training on this batch.`); }
  if (A.ops.flagged.length) next.push(`<b>Operators:</b> route clips from ${A.ops.flagged.map((o) => o.name).join(", ")} to 100% review until their interval clears ${pct(A.ops.threshold, 0)}.`);
  if (A.go) next.push("All gates pass. Release, and keep the 5% audit sample running so the next drift is caught early.");
  $("next").innerHTML = next.map((n) => `<p>${n}</p>`).join("");
  const rep = { generatedFrom: "Data Quality Lab", scenario, decision: A.go ? "GO" : "NO-GO", gates: A.gates.map(({ id, name, value, rule, ok }) => ({ id, name, value, rule, ok })), params: P };
  const text = JSON.stringify(rep, null, 2);
  crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then((d) => { const h = Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join(""); const full = JSON.stringify({ ...rep, sha256_of_report_body: h }, null, 2); $("rep").textContent = full; $("dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([full], { type: "application/json" })); a.download = `quality-audit-${h.slice(0, 8)}.json`; a.click(); }; });
}

// ───────────── Label agreement ─────────────
function labels() {
  $("view").innerHTML = `<h2>Label agreement and annotator quality</h2>
  <p class="lead">Several annotators label the same clips. Agreement is measured with chance-corrected statistics (a raw "% agree" flatters skewed classes). A 25% gold subset with known answers gives each annotator an accuracy with a confidence interval, not a guess.</p>
  <div class="card"><div class="row wrap">${slider("lr", "Annotators", 2, 7, 1, P.ann.R)}${slider("la", "Base accuracy", 60, 99, 1, Math.round(P.ann.acc * 100), (v) => v + "%")}${slider("li", "Items", 100, 1000, 50, P.ann.items)}
  <span class="chk"><input type="checkbox" id="lb" ${P.ann.bad ? "checked" : ""}>one weak annotator</span><span class="chk"><input type="checkbox" id="ll" ${P.ann.lazy ? "checked" : ""}>one lazy annotator (defaults to "idle")</span><button class="btn" id="lseed">New sample</button></div>
  <div id="lm"></div></div><div class="grid2"><div class="card"><h3>Pairwise Cohen κ</h3><canvas id="lh"></canvas></div><div class="card"><h3>Per annotator, gold set</h3><div id="lt"></div></div></div>
  <div class="grid2"><div class="card"><h3 id="lcth">Consensus vs worst-agreeing annotator</h3><canvas id="lc"></canvas></div><div class="card"><h3>Adjudication queue <span class="dim" id="lqn"></span></h3><div class="logbox tall" id="lq"></div></div></div>`;
  const draw = () => {
    const a = M.simAnnotators(P.ann); const K = M.CLASSES.length;
    const grade = (v: number) => (v >= 0.8 ? "g" : v >= 0.667 ? "w" : "r");
    $("lm").innerHTML = `<div class="stats"><div><b class="${grade(a.alpha)}">${a.alpha.toFixed(3)}</b><span>Krippendorff α</span></div><div><b class="${grade(a.fleiss)}">${a.fleiss.toFixed(3)}</b><span>Fleiss κ</span></div><div><b>${pct(a.consGold.acc)}</b><span>consensus gold acc</span></div><div><b>${pct(a.consGold.lo)}–${pct(a.consGold.hi)}</b><span>95% Wilson CI</span></div><div><b>${a.adjudicate.length}</b><span>need adjudication</span></div></div><div class="dim">Rule of thumb: α ≥ 0.80 reliable, 0.667–0.80 tentative, below that the labels should not train a model.</div>`;
    const c = cv("lh", 360, 300), R = P.ann.R, cs = Math.min(48, 250 / R);
    for (let i = 0; i < R; i++) for (let j = 0; j < R; j++) { const v = a.kappa[i][j]; c.fillStyle = i === j ? "#1b2430" : `rgba(52,211,153,${Math.max(0.05, v)})`; c.fillRect(40 + j * cs, 22 + i * cs, cs - 2, cs - 2); c.fillStyle = "#e6edf5"; c.textAlign = "center"; if (i !== j) c.fillText(v.toFixed(2), 40 + j * cs + cs / 2, 22 + i * cs + cs / 2 + 4); }
    c.fillStyle = COL.m; for (let i = 0; i < R; i++) { c.textAlign = "right"; c.fillText("A" + (i + 1), 34, 22 + i * cs + cs / 2 + 4); c.textAlign = "center"; c.fillText("A" + (i + 1), 40 + i * cs + cs / 2, 14); }
    $("lt").innerHTML = `<table class="tbl"><tr><th>Annotator</th><th>mean κ vs others</th><th>gold accuracy</th><th>95% CI</th><th></th></tr>${a.goldAcc.map((g, i) => `<tr><td>A${i + 1}</td><td class="${grade(a.meanKappa[i])}">${a.meanKappa[i].toFixed(2)}</td><td>${pct(g.acc)}</td><td class="dim">${pct(g.lo, 0)}–${pct(g.hi, 0)}</td><td>${i === a.outlier && (a.meanKappa[i] < 0.7 || g.acc < 0.85) ? '<span class="pill r">retrain / review</span>' : ""}</td></tr>`).join("")}</table><div class="dim">Gold n = ${a.goldN} per annotator. The interval is what you should quote, not the point value.</div>`;
    $("lcth").textContent = `Consensus (rows) vs annotator A${a.outlier + 1} (columns)`;
    const h = cv("lc", 380, 300), s = 31; const mx = Math.max(...a.confusion.flat());
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const v = a.confusion[i][j]; h.fillStyle = i === j ? `rgba(34,211,238,${0.15 + 0.7 * v / mx})` : `rgba(248,113,113,${Math.min(0.9, v / mx * 3)})`; h.fillRect(70 + j * s, 24 + i * s, s - 2, s - 2); h.fillStyle = "#e6edf5"; h.textAlign = "center"; if (v) h.fillText(String(v), 70 + j * s + s / 2, 24 + i * s + s / 2 + 4); }
    h.fillStyle = COL.m; M.CLASSES.forEach((n, i) => { h.textAlign = "right"; h.fillText(n, 64, 24 + i * s + s / 2 + 4); h.save(); h.translate(70 + i * s + s / 2, 20); h.rotate(-0.5); h.textAlign = "left"; h.fillText(n, 0, 0); h.restore(); });
    $("lqn").textContent = `· ${a.adjudicate.length} of ${P.ann.items} items (<60% agreement)`;
    $("lq").innerHTML = a.adjudicate.slice(0, 40).map((i) => `<div>#${i} votes: ${a.labels.map((l) => M.CLASSES[l[i]]).join(" · ")} <span class="dim">→ truth hidden from reviewer</span></div>`).join("") || '<span class="g">Nothing to adjudicate.</span>';
  };
  bind("lr", (v) => (P.ann.R = v), String, draw); bind("la", (v) => (P.ann.acc = v / 100), (v) => v + "%", draw); bind("li", (v) => (P.ann.items = v), String, draw);
  ($("lb") as HTMLInputElement).onchange = (e) => { P.ann.bad = (e.target as HTMLInputElement).checked; draw(); }; ($("ll") as HTMLInputElement).onchange = (e) => { P.ann.lazy = (e.target as HTMLInputElement).checked; draw(); }; $("lseed").onclick = () => { P.ann.seed++; draw(); }; draw();
}

// ───────────── Lot inspection ─────────────
function lot() {
  $("view").innerHTML = `<h2>How many clips must a human review?</h2>
  <p class="lead">Reviewing every clip is too slow and sampling "about 5%" is unprincipled. A single-sampling plan gives the smallest sample <code>n</code> and accept number <code>c</code> such that a good lot (defect rate = AQL) is accepted at least 1−α of the time and a bad lot (defect rate = LTPD) at most β of the time. Probabilities are exact (hypergeometric, finite lot), and the page re-checks them by Monte Carlo.</p>
  <div class="card"><div class="row wrap">${slider("sn", "Lot size N", 200, 10000, 100, P.insp.N)}${slider("s1", "AQL (good)", 0.2, 5, 0.1, P.insp.p1 * 100, (v) => v.toFixed(1) + "%")}${slider("s2", "LTPD (bad)", 1, 15, 0.5, P.insp.p2 * 100, (v) => v.toFixed(1) + "%")}${slider("sa", "α producer risk", 1, 20, 1, P.insp.alpha * 100, (v) => v + "%")}${slider("sb", "β consumer risk", 1, 20, 1, P.insp.beta * 100, (v) => v + "%")}</div>
  <div class="row wrap">${slider("st", "True defect rate in this lot (hidden from the sampler)", 0, 15, 0.1, P.insp.pTrue * 100, (v) => v.toFixed(1) + "%")}<button class="btn pri" id="sd">Draw a sample and decide</button></div><div id="sm"></div></div>
  <div class="grid2"><div class="card"><h3>Operating characteristic curve</h3><canvas id="soc"></canvas></div><div class="card"><h3>Monte Carlo vs exact theory</h3><div id="smc"></div><h3 style="margin-top:14px">Result of this inspection</h3><div id="sres"></div></div></div>`;
  const draw = () => {
    const r = M.inspect(P.insp); if (!r) { $("sm").innerHTML = '<span class="r">No plan exists for these risks and lot size: relax α, β or widen the AQL/LTPD gap.</span>'; return; }
    $("sm").innerHTML = `<div class="stats"><div><b class="g">${r.plan.n}</b><span>clips to review (n)</span></div><div><b>${r.plan.c}</b><span>accept if defects ≤ c</span></div><div><b>${pct(r.plan.n / P.insp.N)}</b><span>of lot reviewed</span></div><div><b>${r.plan.paAtP1.toFixed(3)}</b><span>P(accept) at AQL</span></div><div><b>${r.plan.paAtP2.toFixed(3)}</b><span>P(accept) at LTPD</span></div></div>`;
    const w = 560, h = 300, pad = [14, 14, 36, 48], x = cv("soc", w, h), pm = r.oc[r.oc.length - 1].p; const X = (v: number) => pad[3] + (v / pm) * (w - pad[1] - pad[3]), Y = (v: number) => h - pad[2] - v * (h - pad[0] - pad[2]);
    axes(x, w, h, pad, "true lot defect rate", "P(accept lot)", [0, 0.25, 0.5, 0.75, 1].map((f) => [f * pm, pct(f * pm, 1)] as [number, string]), [0, 0.25, 0.5, 0.75, 1].map((v) => [v, String(v)] as [number, string]), X, Y);
    x.beginPath(); x.strokeStyle = COL.a; x.lineWidth = 2.2; r.oc.forEach((q, i) => (i ? x.lineTo(X(q.p), Y(q.pa)) : x.moveTo(X(q.p), Y(q.pa)))); x.stroke();
    for (const [pv, pa, col, lab] of [[P.insp.p1, r.theoryP1, COL.g, "AQL"], [P.insp.p2, r.theoryP2, COL.r, "LTPD"], [P.insp.pTrue, M.inspect({ ...P.insp })!.plan.paAtP1 && S.hyperCdf(P.insp.N, Math.round(P.insp.N * P.insp.pTrue), r.plan.n, r.plan.c), COL.w, "this lot"]] as [number, number, string, string][]) { x.fillStyle = col; x.beginPath(); x.arc(X(pv), Y(pa), 5, 0, 7); x.fill(); x.textAlign = "left"; x.fillText(lab, X(pv) + 8, Y(pa) - 6); }
    $("smc").innerHTML = `<table class="tbl"><tr><th></th><th>exact</th><th>Monte Carlo (2000 samples)</th></tr><tr><td>accept at AQL ${pct(P.insp.p1)}</td><td>${r.theoryP1.toFixed(3)}</td><td>${r.mcP1.toFixed(3)}</td></tr><tr><td>accept at LTPD ${pct(P.insp.p2)}</td><td>${r.theoryP2.toFixed(3)}</td><td>${r.mcP2.toFixed(3)}</td></tr></table>`;
    $("sres").innerHTML = `<div class="decision ${r.accept ? "go" : "nogo"} sm"><b>${r.accept ? "ACCEPT" : "REJECT"}</b><span>${r.d} defects in ${r.plan.n} sampled (limit ${r.plan.c}). The lot really had ${r.D} defects (${pct(r.D / P.insp.N, 2)}).</span></div><div class="dim">One-sided 95% bound on the lot defect rate: ≤ ${pct(r.upper95, 2)}. Exact Clopper-Pearson, not a normal approximation, because with few defects the normal interval is wrong.</div>${r.accept && !r.truthOk ? '<div class="r">This is a consumer-risk error: a bad lot slipped through. It should happen at most β of the time; raise n or lower β.</div>' : ""}${!r.accept && r.truthOk ? '<div class="w">This is a producer-risk error: a good lot was rejected. Expected at most α of the time.</div>' : ""}`;
  };
  bind("sn", (v) => (P.insp.N = v), String, draw); bind("s1", (v) => (P.insp.p1 = Math.min(v / 100, P.insp.p2 - 0.002)), (v) => v.toFixed(1) + "%", draw); bind("s2", (v) => (P.insp.p2 = v / 100), (v) => v.toFixed(1) + "%", draw);
  bind("sa", (v) => (P.insp.alpha = v / 100), (v) => v + "%", draw); bind("sb", (v) => (P.insp.beta = v / 100), (v) => v + "%", draw); bind("st", (v) => (P.insp.pTrue = v / 100), (v) => v.toFixed(1) + "%", draw);
  $("sd").onclick = () => { P.insp.seed++; draw(); }; draw();
}

// ───────────── Operator scoring ─────────────
let opSort: "post" | "naive" = "post";
function ops() {
  $("view").innerHTML = `<h2>Ranking operators fairly when sample sizes differ</h2>
  <p class="lead">An operator with 6 reviewed clips and 6 passes is not better than one with 200 clips and 96% passes. Raw rates rank noise. An empirical-Bayes (beta-binomial) model shrinks small samples toward the crowd and gives a credible interval for each operator. Because this cohort is simulated, the true rates are known and both estimators are scored against them.</p>
  <div class="card"><div class="row wrap">${slider("os", "Flag if P(rate below threshold) ≥ 0.8; threshold", 80, 95, 1, 88, (v) => v + "%")}<button class="btn" id="oseed">New cohort</button><div class="seg"><button id="osp" class="on">sort by posterior</button><button id="osn">sort by raw rate</button></div></div><div id="osm"></div></div>
  <div class="grid2"><div class="card"><h3>90% credible intervals <span class="dim">dot = raw rate · bar = posterior · tick = hidden truth</span></h3><canvas id="oc"></canvas></div><div class="card"><h3>Operators</h3><div class="clist tall" id="ot"></div></div></div>`;
  const draw = () => {
    const o = M.simOperators(P.opsSeed, +($("os") as HTMLInputElement).value / 100); const rows = [...o.rows].sort((a, b) => (opSort === "post" ? a.post - b.post : a.naive - b.naive));
    $("osm").innerHTML = `<div class="stats"><div><b>${o.maeNaive.toFixed(3)}</b><span>raw-rate error vs truth</span></div><div><b class="g">${o.maeEB.toFixed(3)}</b><span>empirical Bayes error</span></div><div><b>${(o.maeNaive / o.maeEB).toFixed(1)}×</b><span>error reduction</span></div><div><b>${o.flagged.length}</b><span>operators flagged</span></div><div><b>${o.badTotal}</b><span>truly weak in cohort</span></div><div><b class="mono">Beta(${o.prior.a.toFixed(1)}, ${o.prior.b.toFixed(1)})</b><span>fitted prior</span></div></div>`;
    const w = 560, h = 440, pad = [8, 20, 28, 56], x = cv("oc", w, h); const X = (v: number) => pad[3] + ((v - 0.5) / 0.5) * (w - pad[3] - pad[1]); const step = (h - pad[0] - pad[2]) / rows.length;
    axes(x, w, h, pad, "pass rate", "", [0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => [v, pct(v, 0)] as [number, string]), [], X, () => 0);
    x.strokeStyle = COL.w; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(X(o.threshold), pad[0]); x.lineTo(X(o.threshold), h - pad[2]); x.stroke(); x.setLineDash([]);
    rows.forEach((r, i) => { const y = pad[0] + i * step + step / 2; const flag = r.pBelow >= 0.8; x.strokeStyle = flag ? COL.r : COL.a; x.lineWidth = 3; x.beginPath(); x.moveTo(X(r.lo), y); x.lineTo(X(r.hi), y); x.stroke(); x.fillStyle = "#e6edf5"; x.beginPath(); x.arc(X(r.naive), y, 2.6, 0, 7); x.fill(); x.strokeStyle = COL.g; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X(r.truth), y - 4); x.lineTo(X(r.truth), y + 4); x.stroke(); x.fillStyle = COL.m; x.textAlign = "right"; if (step > 9) x.fillText(r.name, pad[3] - 6, y + 3); });
    $("ot").innerHTML = `<table class="tbl"><tr><th>Operator</th><th>reviewed</th><th>raw</th><th>posterior (90%)</th><th>P(&lt;thr)</th></tr>${rows.map((r) => `<tr class="${r.pBelow >= 0.8 ? "hot" : ""}"><td>${r.name}</td><td>${r.n}</td><td>${pct(r.naive, 0)}</td><td>${pct(r.post, 1)} <span class="dim">${pct(r.lo, 0)}–${pct(r.hi, 0)}</span></td><td>${r.pBelow.toFixed(2)}</td></tr>`).join("")}</table>`;
  };
  bind("os", () => {}, (v) => v + "%", draw); $("oseed").onclick = () => { P.opsSeed++; draw(); };
  $("osp").onclick = () => { opSort = "post"; $("osp").className = "on"; $("osn").className = ""; draw(); }; $("osn").onclick = () => { opSort = "naive"; $("osn").className = "on"; $("osp").className = ""; draw(); }; draw();
}

// ───────────── Sensor faults ─────────────
function sensors() {
  $("view").innerHTML = `<h2>Sensor fault detection, scored against injected truth</h2>
  <p class="lead">Six fault types are injected into a 30 s, 100 Hz accelerometer trace, so every detector can be measured with precision and recall. Thresholds are then tuned on evidence: the sweep below runs the whole experiment on 5 different traces for each setting.</p>
  <div class="card"><div class="row wrap">${slider("zs", "Spike robust-z", 2, 12, 0.5, P.det.spikeZ)}${slider("zf", "Flatline min run (samples)", 5, 40, 1, P.det.flatMin)}${slider("zcl", "Clip min run", 2, 12, 1, P.det.clipMin)}${slider("zg", "Gap factor × median dt", 1.5, 6, 0.5, P.det.gapF)}${slider("zd", "Drift |median| threshold", 0.4, 3, 0.1, P.det.driftThr)}<button class="btn" id="zseed">New trace</button><span class="chk"><input type="checkbox" id="ztr" checked>show injected truth</span></div></div>
  <div class="card"><h3>Trace <span class="dim">bands = injected faults · marks = detections</span></h3><canvas id="zc"></canvas><div class="legend" id="zl"></div></div>
  <div class="grid2"><div class="card"><h3>Detector scorecard</h3><div id="zt"></div></div><div class="card"><h3>Threshold sweep <select id="zsel"><option value="spikeZ">spike robust-z</option><option value="driftThr">drift threshold</option></select></h3><canvas id="zsw"></canvas><div class="dim">Mean F1 for that fault over 5 traces. Pick the plateau, not the peak.</div></div></div>`;
  const colors: Record<string, string> = { gap: COL.v, reversal: "#f472b6", spike: COL.w, flatline: COL.a, clipping: COL.r, drift: COL.g };
  const draw = () => {
    const sn = M.simSensor(P.sensorSeed), det = M.detect(sn.t, sn.x, P.det), sc = M.scoreDetections(sn.truth, det);
    const w = 1000, h = 300, pad = [10, 10, 30, 42], x = cv("zc", w, h); const X = (t: number) => pad[3] + (t / 30) * (w - pad[3] - pad[1]), Y = (v: number) => h / 2 + 5 - (v / 14) * (h / 2 - 20);
    axes(x, w, h, pad, "time (s)", "m/s²", [0, 5, 10, 15, 20, 25, 30].map((v) => [v, String(v)] as [number, string]), [-8, 0, 8].map((v) => [v, String(v)] as [number, string]), X, Y);
    if (($("ztr") as HTMLInputElement).checked) for (const e of sn.truth) { x.fillStyle = colors[e.type] + "30"; x.fillRect(X(e.t0) - 2, pad[0], Math.max(4, X(e.t1) - X(e.t0) + 4), h - pad[0] - pad[2]); }
    x.beginPath(); x.strokeStyle = "#cbd5e1"; x.lineWidth = 1; let prev = -1; sn.t.forEach((t, i) => { if (i && sn.t[i] - sn.t[i - 1] > 0.05) { x.moveTo(X(t), Y(sn.x[i])); } else if (i) x.lineTo(X(t), Y(sn.x[i])); else x.moveTo(X(t), Y(sn.x[i])); prev = i; }); x.stroke();
    x.strokeStyle = COL.r; x.setLineDash([3, 3]); [M.RAIL, -M.RAIL].forEach((v) => { x.beginPath(); x.moveTo(pad[3], Y(v)); x.lineTo(w - pad[1], Y(v)); x.stroke(); }); x.setLineDash([]);
    det.forEach((d, k) => { const yy = pad[0] + 8 + (M.FAULTS.indexOf(d.type)) * 7; x.fillStyle = colors[d.type]; x.fillRect(X(d.t0) - 1, yy, Math.max(3, X(d.t1) - X(d.t0)), 5); });
    $("zl").innerHTML = M.FAULTS.map((f) => `<span><i style="background:${colors[f]}"></i>${f}</span>`).join("");
    $("zt").innerHTML = `<table class="tbl"><tr><th>fault</th><th>injected</th><th>found</th><th>false +</th><th>precision</th><th>recall</th><th>F1</th></tr>${sc.map((r) => `<tr><td style="color:${colors[r.type]}">${r.type}</td><td>${r.truth}</td><td>${r.tp}</td><td class="${r.fp ? "r" : ""}">${r.fp}</td><td>${pct(r.precision, 0)}</td><td>${pct(r.recall, 0)}</td><td><b>${r.f1.toFixed(2)}</b></td></tr>`).join("")}</table>`;
  };
  const sweep = () => {
    const key = ($("zsel") as HTMLSelectElement).value as "spikeZ" | "driftThr", fault = key === "spikeZ" ? "spike" : "drift"; const vals = key === "spikeZ" ? [1.5, 2, 3, 4, 5, 6, 8, 10, 12] : [0.4, 0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3];
    const ys = vals.map((v) => { let s = 0; for (const seed of [8, 9, 10, 11, 12]) { const sn = M.simSensor(seed); s += M.scoreDetections(sn.truth, M.detect(sn.t, sn.x, { ...P.det, [key]: v })).find((r) => r.type === fault)!.f1; } return s / 5; });
    const w = 520, h = 240, pad = [12, 12, 32, 44], x = cv("zsw", w, h), lo = vals[0], hi = vals[vals.length - 1]; const X = (v: number) => pad[3] + ((v - lo) / (hi - lo)) * (w - pad[3] - pad[1]), Y = (v: number) => h - pad[2] - v * (h - pad[0] - pad[2]);
    axes(x, w, h, pad, key, "mean F1", vals.filter((_, i) => i % 2 === 0).map((v) => [v, String(v)] as [number, string]), [0, 0.5, 1].map((v) => [v, String(v)] as [number, string]), X, Y);
    x.beginPath(); x.strokeStyle = COL.a; x.lineWidth = 2.2; vals.forEach((v, i) => (i ? x.lineTo(X(v), Y(ys[i])) : x.moveTo(X(v), Y(ys[i])))); x.stroke(); vals.forEach((v, i) => { x.fillStyle = COL.a; x.beginPath(); x.arc(X(v), Y(ys[i]), 3.5, 0, 7); x.fill(); });
    x.strokeStyle = COL.w; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(X(P.det[key]), pad[0]); x.lineTo(X(P.det[key]), h - pad[2]); x.stroke(); x.setLineDash([]);
  };
  const all = () => { draw(); sweep(); };
  bind("zs", (v) => (P.det.spikeZ = v), String, all); bind("zf", (v) => (P.det.flatMin = v), String, draw); bind("zcl", (v) => (P.det.clipMin = v), String, draw); bind("zg", (v) => (P.det.gapF = v), String, draw); bind("zd", (v) => (P.det.driftThr = v), (v) => v.toFixed(1), all);
  $("zseed").onclick = () => { P.sensorSeed++; draw(); }; ($("ztr") as HTMLInputElement).onchange = draw; ($("zsel") as HTMLSelectElement).onchange = sweep; all();
}

// ───────────── Drift ─────────────
function drift() {
  $("view").innerHTML = `<h2>Is this batch still the data we validated on?</h2>
  <p class="lead">A new batch is compared with the reference batch. PSI (population stability index) and the Kolmogorov-Smirnov test cover continuous features, Jensen-Shannon divergence covers the scenario mix. PSI &lt; 0.1 stable, 0.1 to 0.25 watch, &gt; 0.25 shifted.</p>
  <div class="card"><div class="row wrap">${slider("dl", "Lighting shift", -50, 50, 1, P.drift.light, (v) => (v > 0 ? "+" : "") + v)}${slider("dm", "Motion energy scale", 0.5, 2.5, 0.1, P.drift.motion, (v) => v.toFixed(1) + "×")}${slider("dd", "Duration shift (s)", -25, 25, 1, P.drift.dur, (v) => (v > 0 ? "+" : "") + v)}${slider("dx", "Scenario mix shift", 0, 1, 0.05, P.drift.mix, (v) => v.toFixed(2))}<button class="btn" id="dseed">New sample</button></div><div id="dsum"></div></div>
  <div class="grid3"><div class="card"><h3>brightness</h3><canvas id="d0"></canvas></div><div class="card"><h3>motion energy</h3><canvas id="d1"></canvas></div><div class="card"><h3>clip duration</h3><canvas id="d2"></canvas></div></div><div class="card"><h3>Scenario mix</h3><canvas id="d3"></canvas></div>`;
  const draw = () => {
    const d = M.simDrift(P.drift); const lab = (v: number) => (v < 0.1 ? ["g", "stable"] : v < 0.25 ? ["w", "watch"] : ["r", "shifted"]);
    $("dsum").innerHTML = `<div class="stats">${d.feats.map((f) => `<div><b class="${lab(f.psi)[0]}">${f.psi.toFixed(3)}</b><span>PSI ${f.name} · ${lab(f.psi)[1]}</span></div>`).join("")}${d.feats.map((f) => `<div><b>${f.ks.d.toFixed(2)}</b><span>KS D (${f.name}), p ${f.ks.p < 0.001 ? "<0.001" : f.ks.p.toFixed(3)}</span></div>`).join("")}<div><b class="${d.js < 0.05 ? "g" : d.js < 0.1 ? "w" : "r"}">${d.js.toFixed(3)}</b><span>JS divergence, scenario mix (bits)</span></div></div>`;
    d.feats.forEach((f, i) => {
      const w = 340, h = 180, pad = [8, 8, 22, 8], x = cv("d" + i, w, h); const all = [...d.ref[f.key], ...d.cur[f.key]]; const lo = Math.min(...all), hi = Math.max(...all), B = 30;
      const hist = (a: number[]) => { const c = new Array(B).fill(0); a.forEach((v) => c[Math.min(B - 1, Math.floor(((v - lo) / (hi - lo)) * B))]++); return c.map((v) => v / a.length); }; const hr = hist(d.ref[f.key]), hc = hist(d.cur[f.key]); const mx = Math.max(...hr, ...hc);
      const bw = (w - pad[0] - pad[1]) / B; hr.forEach((v, k) => { x.fillStyle = "rgba(124,133,151,.5)"; x.fillRect(pad[0] + k * bw, h - pad[2] - (v / mx) * (h - 20), bw - 1, (v / mx) * (h - 20)); }); x.strokeStyle = COL.a; x.lineWidth = 2; x.beginPath(); hc.forEach((v, k) => { const px = pad[0] + k * bw + bw / 2, py = h - pad[2] - (v / mx) * (h - 20); k ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); x.fillStyle = COL.m; x.textAlign = "left"; x.fillText(lo.toFixed(0), pad[0], h - 6); x.textAlign = "right"; x.fillText(hi.toFixed(0), w - pad[1], h - 6);
    });
    const x = cv("d3", 700, 150); const names = ["kitchen", "laundry", "warehouse", "assembly"]; names.forEach((n, i) => { const y = 14 + i * 32; x.fillStyle = COL.m; x.textAlign = "right"; x.fillText(n, 80, y + 10); x.fillStyle = "rgba(124,133,151,.55)"; x.fillRect(90, y, d.ref.scen[i] * 560, 11); x.fillStyle = COL.a; x.fillRect(90, y + 13, d.cur.scen[i] * 560, 11); });
  };
  bind("dl", (v) => (P.drift.light = v), (v) => (v > 0 ? "+" : "") + v, draw); bind("dm", (v) => (P.drift.motion = v), (v) => v.toFixed(1) + "×", draw); bind("dd", (v) => (P.drift.dur = v), (v) => (v > 0 ? "+" : "") + v, draw); bind("dx", (v) => (P.drift.mix = v), (v) => v.toFixed(2), draw); $("dseed").onclick = () => { P.drift.seed++; draw(); }; draw();
}

// ───────────── Triage ─────────────
function triage() {
  $("view").innerHTML = `<h2>Spend the review budget where the defects are</h2>
  <p class="lead">Human review is the expensive resource. A logistic-regression model is trained in your browser (gradient descent, 400 epochs) on half of 3,000 labeled items and evaluated on the other half. It ranks items by defect risk from four signals the pipeline already produces. The curves show the share of all defects found if reviewers only look at the top X% of items.</p>
  <div class="card"><div class="row"><button class="btn" id="tseed">Retrain on new data</button></div><div id="tsum"></div></div>
  <div class="grid2"><div class="card"><h3>Defects found vs review budget (holdout)</h3><canvas id="tc"></canvas></div><div class="card"><h3>Learned weights <span class="dim">(standardized features)</span></h3><canvas id="tw"></canvas><h3 style="margin-top:14px">Training loss</h3><canvas id="tl"></canvas></div></div>`;
  const draw = () => {
    const t = M.simTriage(P.triSeed);
    const at = (c: number[], b: number) => pct(c[b], 0);
    $("tsum").innerHTML = `<div class="stats"><div><b class="g">${t.auc.toFixed(3)}</b><span>holdout AUC (learned)</span></div><div><b>${t.aucUnc.toFixed(3)}</b><span>AUC, confidence only</span></div><div><b>${pct(t.prevalence)}</b><span>defect prevalence</span></div><div><b>${t.holdout}</b><span>holdout items</span></div></div>
    <table class="tbl"><tr><th>review budget</th><th>random</th><th>model confidence only</th><th>learned ranking</th></tr>${[5, 10, 20, 30].map((b) => `<tr><td>${b}% of items</td><td>${at(t.rand, b)}</td><td>${at(t.unc, b)}</td><td class="g"><b>${at(t.learned, b)}</b></td></tr>`).join("")}</table>`;
    const w = 560, h = 300, pad = [12, 12, 34, 46], x = cv("tc", w, h); const X = (v: number) => pad[3] + (v / 100) * (w - pad[3] - pad[1]), Y = (v: number) => h - pad[2] - v * (h - pad[0] - pad[2]);
    axes(x, w, h, pad, "% of items reviewed", "% of defects found", [0, 25, 50, 75, 100].map((v) => [v, v + "%"] as [number, string]), [0, 0.5, 1].map((v) => [v, pct(v, 0)] as [number, string]), X, Y);
    for (const [c, col, lw] of [[t.rand, COL.m, 1.5], [t.unc, COL.w, 2], [t.learned, COL.a, 2.6]] as [number[], string, number][]) { x.beginPath(); x.strokeStyle = col; x.lineWidth = lw; c.forEach((v, i) => (i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v)))); x.stroke(); }
    x.textAlign = "left"; x.fillStyle = COL.a; x.fillText("learned", X(28), Y(0.93) - 2); x.fillStyle = COL.w; x.fillText("confidence only", X(38), Y(0.78)); x.fillStyle = COL.m; x.fillText("random", X(62), Y(0.5));
    const wc = cv("tw", 520, 130), mw = Math.max(...t.w.map(Math.abs)); t.names.forEach((n, i) => { const y = 8 + i * 30; wc.fillStyle = COL.m; wc.textAlign = "right"; wc.fillText(n, 170, y + 14); wc.fillStyle = t.w[i] >= 0 ? COL.r : COL.g; const L = (Math.abs(t.w[i]) / mw) * 300; wc.fillRect(180, y + 4, L, 14); wc.fillStyle = "#e6edf5"; wc.textAlign = "left"; wc.fillText((t.w[i] >= 0 ? "+" : "") + t.w[i].toFixed(2), 186 + L, y + 15); });
    const lc = cv("tl", 520, 90), ml = Math.max(...t.losses); lc.strokeStyle = COL.a; lc.lineWidth = 2; lc.beginPath(); t.losses.forEach((v, i) => { const px = 10 + (i / (t.losses.length - 1)) * 500, py = 80 - (v / ml) * 70; i ? lc.lineTo(px, py) : lc.moveTo(px, py); }); lc.stroke();
  };
  $("tseed").onclick = () => { P.triSeed++; draw(); }; draw();
}

// ───────────── Code & proofs ─────────────
function src() {
  const files = Object.keys(__SRC__); let cur = files[0];
  $("view").innerHTML = `<h2>Code and proofs</h2><p class="lead">The statistics are written from scratch in TypeScript (no libraries) and checked two ways: against published textbook values, and against an independent Python implementation (scipy plus a from-scratch rewrite). Output below was recorded when this page was built.</p><div class="tabs" id="stabs"></div><pre class="code tall" id="scode"></pre>`;
  const paint = () => { $("stabs").innerHTML = files.map((f) => `<button class="nb ${f === cur ? "on" : ""}" data-f="${f}">${f}</button>`).join(""); $("scode").textContent = __SRC__[cur]; document.querySelectorAll<HTMLButtonElement>("#stabs .nb").forEach((b) => (b.onclick = () => { cur = b.dataset.f!; paint(); })); };
  paint();
}
shell(); dec();
