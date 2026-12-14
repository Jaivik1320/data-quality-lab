import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const sh = (c) => { try { return execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return (e.stdout || "") + (e.stderr || ""); } };
await build({ entryPoints: ["src/test.ts"], bundle: true, platform: "node", outfile: "dist/test.js", logLevel: "warning" });
const tsOut = sh("node dist/test.js");
const pyOut = sh("python3 -I python/crosscheck.py 2>&1");
const SRC = {
  "stats.ts": readFileSync("src/stats.ts", "utf8"),
  "sim.ts": readFileSync("src/sim.ts", "utf8"),
  "main.ts": readFileSync("src/main.ts", "utf8"),
  "test.ts": readFileSync("src/test.ts", "utf8"),
  "crosscheck.py": readFileSync("python/crosscheck.py", "utf8"),
  "test-results (recorded at build)": "# node dist/test.js\n" + tsOut + "\n# python3 -I python/crosscheck.py\n" + pyOut,
};
const r = await build({ entryPoints: ["src/main.ts"], bundle: true, minify: true, format: "iife", target: "es2022", write: false, define: { __SRC__: JSON.stringify(SRC).replace(/</g, "\\u003c") }, logLevel: "warning" });
const js = r.outputFiles[0].text.replace(/<\/script/g, "<\\/script");
const css = `
:root{--bg:#07090d;--p:#0d1117;--p2:#131922;--b:#222b38;--t:#e6edf5;--m:#7c8597;--a:#22d3ee;--g:#34d399;--w:#f59e0b;--r:#f87171;--v:#a78bfa}
*{box-sizing:border-box;margin:0}html,body{height:100%;background:var(--bg);color:var(--t);font:13px/1.5 Inter,system-ui,sans-serif}
.app{display:flex;height:100vh}.side{width:200px;background:var(--p);border-right:1px solid var(--b);padding:14px 10px;display:flex;flex-direction:column;gap:3px;flex-shrink:0}
.brand{font-weight:800;font-size:15px;padding:2px 8px 12px}.brand small{display:block;color:var(--m);font:500 9.5px 'JetBrains Mono',monospace;letter-spacing:.8px;text-transform:uppercase;margin-top:2px}
.nb{background:none;border:0;color:var(--m);text-align:left;padding:7px 10px;border-radius:6px;font:inherit;cursor:pointer}.nb:hover{background:var(--p2);color:var(--t)}.nb.on{background:rgba(34,211,238,.1);color:var(--a);box-shadow:inset 2px 0 var(--a)}
.main{flex:1;overflow:auto;padding:22px 28px}h2{font-size:20px;letter-spacing:-.3px;margin-bottom:6px}h3{font-size:12px;text-transform:uppercase;letter-spacing:.8px;color:var(--m);margin-bottom:10px;display:flex;justify-content:space-between;align-items:center}h4{font-size:11px;color:var(--m);margin:12px 0 6px;text-transform:uppercase;letter-spacing:.7px}
.lead{color:var(--m);max-width:820px;margin-bottom:16px}code,.mono{font-family:'JetBrains Mono',monospace;font-size:12px}code{background:var(--p2);padding:1px 5px;border-radius:4px;color:var(--a)}
.card{background:var(--p);border:1px solid var(--b);border-radius:10px;padding:16px;margin-bottom:14px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:1000px){.grid2{grid-template-columns:1fr}}
.row{display:flex;gap:8px;align-items:center;margin:10px 0}.wrap{flex-wrap:wrap}
.btn{background:var(--p2);color:var(--t);border:1px solid var(--b);border-radius:7px;padding:7px 12px;font:600 12px Inter,sans-serif;cursor:pointer}.btn:hover{border-color:var(--a)}.btn:disabled{opacity:.4;cursor:wait}
.btn.pri{background:var(--a);color:#04121a;border-color:var(--a)}.btn.danger{color:var(--r)}.btn.sm{padding:3px 8px;font-size:11px}
label{display:flex;align-items:center;gap:10px;margin:8px 0;color:var(--m);flex-wrap:wrap}label b{color:var(--t);font-family:'JetBrains Mono',monospace;min-width:44px}
select,input[type=range]{accent-color:var(--a)}select{background:var(--p2);color:var(--t);border:1px solid var(--b);border-radius:6px;padding:4px 8px}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:12px}.k{background:var(--p);border:1px solid var(--b);border-radius:9px;padding:12px}.k span{display:block;color:var(--m);font-size:10px;text-transform:uppercase;letter-spacing:.7px}.k b{font:700 22px 'JetBrains Mono',monospace}.k i{display:block;font-style:normal;color:var(--m);font-size:11px}
.stages{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:12px 0}.stage{background:var(--p);border:1px solid var(--b);border-radius:9px;padding:10px;display:flex;flex-direction:column;gap:3px;min-height:92px}.stage span{color:var(--m);font-size:11px}.stage em{font-style:normal;font-size:11px;color:var(--g);margin-top:auto}.stage.run{border-color:var(--a);animation:pl 1s infinite}.stage.ok{border-color:rgba(52,211,153,.5)}@keyframes pl{50%{box-shadow:0 0 12px rgba(34,211,238,.35)}}
.logbox{background:#05070a;border:1px solid var(--b);border-radius:7px;padding:10px;font:11.5px/1.7 'JetBrains Mono',monospace;max-height:230px;overflow:auto}.logbox.tall{max-height:340px;min-height:200px}.dim{color:var(--m)}.g{color:var(--g)}.w{color:var(--w)}.r{color:var(--r)}
.cells{display:flex;flex-wrap:wrap;gap:3px;min-height:60px}.cells i,.legend i{width:14px;height:14px;border-radius:3px;display:inline-block;background:#1b2430}.legend{margin:8px 0;color:var(--m);font-size:11px}.legend i{margin:0 4px 0 10px;vertical-align:-2px}
.c-h{background:#6366f1!important}.c-u{background:var(--a)!important}.c-r{background:var(--w)!important}.c-d{background:var(--g)!important}.c-x{background:#334155!important;outline:1px solid var(--g)}
.stats{display:flex;gap:18px;margin:10px 0}.stats div{display:flex;flex-direction:column}.stats b{font:700 20px 'JetBrains Mono',monospace}.stats span{color:var(--m);font-size:10px;text-transform:uppercase;letter-spacing:.6px}
.drop{border:1px dashed var(--b);border-radius:8px;padding:12px;color:var(--m);margin-top:10px}.drop.hot{border-color:var(--a);background:rgba(34,211,238,.05)}.drop input,.filebtn input{display:block;margin-top:6px;color:var(--m)}.filebtn{display:block;margin-top:10px}
.tbl{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px}.tbl th{text-align:left;color:var(--m);font-weight:600;font-size:10px;text-transform:uppercase;letter-spacing:.6px;padding:6px 8px;border-bottom:1px solid var(--b)}.tbl td{padding:6px 8px;border-bottom:1px solid #151c26}
canvas{max-width:100%}canvas.px{width:100%;image-rendering:pixelated;border-radius:6px;border:1px solid var(--b);aspect-ratio:4/3;background:#000}
.clist{max-height:300px;overflow:auto}.citem{display:flex;gap:10px;padding:6px 8px;border-radius:6px;cursor:pointer;align-items:center}.citem:hover{background:var(--p2)}.citem.on{background:rgba(34,211,238,.1)}.citem b{font:600 12px 'JetBrains Mono',monospace}.citem span{color:var(--m);flex:1}.citem em{font:700 12px 'JetBrains Mono',monospace;font-style:normal}
.strip{display:flex;height:14px;margin:10px 0;border-radius:3px;overflow:hidden}.strip i{flex:1}
.verdict{border:1px solid var(--b);border-left:3px solid var(--b);border-radius:7px;padding:10px 12px;margin:10px 0;font-weight:600}.verdict.g{border-left-color:var(--g)}.verdict.r{border-left-color:var(--r)}
.pill{font:600 10px 'JetBrains Mono',monospace;padding:1px 6px;border-radius:5px;border:1px solid var(--b)}.pill.g{color:var(--g);border-color:rgba(52,211,153,.4)}.pill.r{color:var(--r);border-color:rgba(248,113,113,.4)}.pill.w{color:var(--w);border-color:rgba(245,158,11,.4)}
.chk{display:inline-flex;gap:5px;margin-right:10px;align-items:center}.code{background:#05070a;border:1px solid var(--b);border-radius:8px;padding:12px;font:11.5px/1.55 'JetBrains Mono',monospace;overflow:auto;white-space:pre;color:#c9d4e3}.code.tall{max-height:70vh}.hid{display:none}.tabs{display:flex;gap:4px;margin-bottom:10px;flex-wrap:wrap}.tabs .nb{border:1px solid var(--b)}

.seg{display:inline-flex;border:1px solid var(--b);border-radius:8px;overflow:hidden}.seg button{background:var(--p2);color:var(--m);border:0;padding:7px 14px;font:600 12px Inter,sans-serif;cursor:pointer}.seg button.on{background:var(--a);color:#04121a}
.decision{display:flex;align-items:center;gap:16px;border:1px solid var(--b);border-left:5px solid var(--b);border-radius:10px;padding:16px 20px;margin:14px 0;background:var(--p)}.decision b{font:800 30px 'JetBrains Mono',monospace}.decision.go{border-left-color:var(--g)}.decision.go b{color:var(--g)}.decision.nogo{border-left-color:var(--r)}.decision.nogo b{color:var(--r)}.decision.sm{padding:8px 14px;margin:8px 0}.decision.sm b{font-size:18px}
.gate{display:flex;gap:12px;align-items:center;padding:9px 4px;border-bottom:1px solid #151c26;flex-wrap:wrap}.gate b{min-width:150px}.gate .val{min-width:180px}.gate .rule{flex:1}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}@media(max-width:1000px){.grid3{grid-template-columns:1fr}}
.stats{flex-wrap:wrap}tr.hot td{background:rgba(248,113,113,.07)}input[type=range]{width:150px}
@media(max-width:800px){.app{flex-direction:column;height:auto}.side{width:auto;flex-direction:row;flex-wrap:wrap}.main{padding:14px}}
`;
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Data Quality Lab</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet"><style>${css}</style></head>
<body><div class="app"><aside class="side"><div class="brand">Data Quality Lab<small>measure · prove · release</small></div><div id="nav" style="display:flex;flex-direction:column;gap:3px"></div></aside><main class="main" id="view"></main></div>
<script>${js}</script></body></html>`;
writeFileSync("docs/index.html", html);
console.log("built", (html.length / 1024).toFixed(0) + " KB");
console.log(tsOut.split("\n").slice(-3).join("\n"), pyOut.split("\n").slice(-3).join("\n"));
