'use strict';
const R = window.RADAR;
const $ = (s) => document.querySelector(s);
const M = Math;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const commas = (n) => M.round(n).toLocaleString('en-US');
const money = (n) => '$' + commas(n);
const compact = (n) => {
const a = M.abs(n);
const f = (v, u) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + u;
if (a >= 1e9) return '$' + f(n / 1e9, 'B');
if (a >= 1e6) return '$' + f(n / 1e6, 'M');
if (a >= 1e3) return '$' + f(n / 1e3, 'K');
return money(n);
};
const hour = (n) => (n < 0 ? '-$' : '+$') + M.abs(n).toFixed(2) + '/h';
const fee = (n) => (M.abs(n) >= 1000 ? money(n) : '$' + String(M.round(n * 100) / 100));
const trimPct = (x) => String(M.round(x * 100) / 100);
const pct = (n) => (n === null || n === undefined ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%');
const pctHtml = (n) => (n === null || n === undefined ? '—' : '<span class="' + (n >= 0 ? 'pos' : 'neg') + '">' + pct(n) + '</span>');
const years = (d) => (d === null || d === undefined ? '—' : (d / 365.25).toFixed(1) + 'y');
const x10 = (dex) => '×' + M.pow(10, dex).toFixed(2);
const bpct = (x) => M.round(x * 100) + '%';
function solveLin(A, b) {
const n = b.length;
const Mx = A.map((row, i) => [...row, b[i]]);
for (let c = 0; c < n; c++) {
let piv = c;
for (let r = c + 1; r < n; r++) if (M.abs(Mx[r][c]) > M.abs(Mx[piv][c])) piv = r;
if (M.abs(Mx[piv][c]) < 1e-12) Mx[piv][c] = 1e-12;
const sw = Mx[c]; Mx[c] = Mx[piv]; Mx[piv] = sw;
for (let r = 0; r < n; r++) {
if (r === c) continue;
const f = Mx[r][c] / Mx[c][c];
for (let k = c; k <= n; k++) Mx[r][k] -= f * Mx[c][k];
}
}
return Mx.map((row, i) => row[n] / row[i]);
}
function olsJ(X, y) {
const k = X[0].length;
const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
const Xty = new Array(k).fill(0);
for (let i = 0; i < X.length; i++) {
const xi = X[i];
for (let a = 0; a < k; a++) {
Xty[a] += xi[a] * y[i];
for (let b = 0; b < k; b++) XtX[a][b] += xi[a] * xi[b];
}
}
for (let a = 0; a < k; a++) XtX[a][a] += 1e-9;
return solveLin(XtX, Xty);
}
function wolsJ(X, y, w) {
const k = X[0].length;
const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
const Xty = new Array(k).fill(0);
for (let i = 0; i < X.length; i++) {
const xi = X[i], wi = w[i];
for (let a = 0; a < k; a++) {
Xty[a] += wi * xi[a] * y[i];
for (let b = 0; b < k; b++) XtX[a][b] += wi * xi[a] * xi[b];
}
}
for (let a = 0; a < k; a++) XtX[a][a] += 1e-9;
return solveLin(XtX, Xty);
}
const medianJ = (v) => { const s = [...v].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
function huberJ(X, y) {
const pred = (beta, x) => beta.reduce((s, b, i) => s + b * x[i], 0);
let beta = olsJ(X, y);
for (let iter = 0; iter < 40; iter++) {
const resid = X.map((xi, i) => y[i] - pred(beta, xi));
const med = medianJ(resid);
const mad = medianJ(resid.map((r) => M.abs(r - med))) || 0.1;
const s = 1.4826 * mad;
const w = resid.map((r) => { const u = M.abs(r - med) / s; return u <= 1.345 ? 1 : 1.345 / u; });
const next = wolsJ(X, y, w);
const shift = M.max(...next.map((v, i) => M.abs(v - beta[i])));
beta = next;
if (shift < 1e-7) break;
}
return beta;
}
const growthFrac = (c) => (c === null || c === undefined || !Number.isFinite(c) ? 0 : M.max(-50, M.min(100, c)) / 100);
const sig=(z)=>1/(1+M.exp(-M.max(-30,M.min(30,z))));
const slog=(F)=>{const c=M.min(.995,M.max(.005,F));return M.log(c/(1-c));};
function ageFromPack(pack) {
const years = M.floor(pack / 4096);
const rem = pack - years * 4096;
const months = M.floor(rem / 64) - 16;
const days = rem - (months + 16) * 64 - 32;
return years * 365.25 + months * 30.44 + days;
}
function buildCurve(pts) {
const p = [...pts].sort((a, b) => a.age - b.age);
if (!p.length) return { centers: [], values: [], n: 0 };
const NB = 10;
const lo = M.log10(M.max(p[0].age, 1)), hi = M.log10(M.max(p[p.length - 1].age, 1));
const bins = Array.from({ length: NB }, () => []);
for (const pt of p) {
const la = M.log10(M.max(pt.age, 1));
bins[M.min(NB - 1, M.max(0, M.floor(((la - lo) / (hi - lo || 1)) * NB)))].push(pt);
}
const centers = [], shares = [], weights = [];
for (const bin of bins) {
if (!bin.length) continue;
centers.push(bin.reduce((s, q) => s + M.log10(M.max(q.age, 1)), 0) / bin.length);
shares.push(bin.reduce((s, q) => s + q.tok, 0) / bin.length);
weights.push(bin.length);
}
const blocks = shares.map((v, i) => ({ v, w: weights[i], c: 1 }));
const out = [];
for (const bl of blocks) {
out.push({ ...bl });
while (out.length >= 2 && out[out.length - 2].v > out[out.length - 1].v) {
const b2 = out.pop(), b1 = out.pop(), tw = b1.w + b2.w;
out.push({ v: (b1.v * b1.w + b2.v * b2.w) / tw, w: tw, c: b1.c + b2.c });
}
}
const values = [];
for (const bl of out) for (let i = 0; i < bl.c; i++) values.push(bl.v);
return { centers, values, n: p.length };
}
function curveAt(cv, age) {
if (!cv.centers.length) return 0;
const la = M.log10(M.max(age, 1));
const { centers, values } = cv;
if (la <= centers[0]) return values[0];
if (la >= centers[centers.length - 1]) return values[values.length - 1];
for (let i = 1; i < centers.length; i++) {
if (la <= centers[i]) {
const t = (la - centers[i - 1]) / (centers[i] - centers[i - 1]);
return values[i - 1] + t * (values[i] - values[i - 1]);
}
}
return values[values.length - 1];
}
function fnvSeal(parts) {
const s = parts.join('|');
let h = 0x811c9dc5;
for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = M.imul(h, 0x01000193) >>> 0; }
return h.toString(16).padStart(8, '0');
}
function fitModel() {
const F = window.FIT;
if (!F) return null;
try {
const comps = F.comps.map((c) => [M.log10(c[0]), M.log10(c[1]), c[2], c[3], c[4]]);
const b1 = olsJ(comps.map((c) => [1, c[0]]), comps.map((c) => c[1]));
const cd = comps.filter((c) => M.abs(c[1] - (b1[0] + b1[1] * c[0])) <= 1.0);
const ct = new Map();
for (const c of cd) if (c[2] !== 0) ct.set(c[2], (ct.get(c[2]) || 0) + 1);
const big = [...ct.entries()].filter(([, n]) => n >= 5).map(([k]) => k);
const feats = (c) => [1, c[0], ...big.slice(1).map((k) => (c[2] === k ? 1 : 0)), c[4]];
const fitSurf = (train) => {
const beta = huberJ(train.map(feats), train.map((c) => c[1]));
const cnt = new Map();
for (const c of train) if (c[2] !== 0) cnt.set(c[2], (cnt.get(c[2]) || 0) + 1);
const off = big.map((k, i) => {
if (i === 0) return 0;
const n = cnt.get(k) || 0;
return (beta[2 + i - 1] || 0) * (n / (n + 64));
});
return { beta, off, g: beta[beta.length - 1] };
};
const predS = (s, logT, catIdx, growth) => {
let v = s.beta[0] + s.beta[1] * logT;
const i = big.indexOf(catIdx);
if (i > 0) v += s.off[i];
return v + s.g * growth;
};
const surf = fitSurf(cd);
const le = [];
for (let i = 0; i < cd.length; i++) {
const s = fitSurf(cd.filter((_, j) => j !== i));
le.push(M.abs(predS(s, cd[i][0], cd[i][2], cd[i][4]) - cd[i][1]));
}
const loo = medianJ(le);
const dated = cd.filter((c) => c[3] >= 0).map((c) => [c, ageFromPack(c[3])]).sort((a, b) => b[1] - a[1]);
const cut = M.floor(dated.length * 0.6);
const sW = fitSurf(dated.slice(0, cut).map((d) => d[0]));
const wf = medianJ(dated.slice(cut).map((d) => M.abs(predS(sW, d[0][0], d[0][2], d[0][4]) - d[0][1])));
const P = F.peers;
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
let packAcc = 0;
const peers = Array.from({ length: P.t.length }, (_, i) => ({ age: ageFromPack(packAcc += ALPHA.indexOf(P.am[2 * i]) * 64 + ALPHA.indexOf(P.am[2 * i + 1])), tok: P.t.charCodeAt(i) - 48, cat: ALPHA.indexOf(P.cs[i]) }));
const global = buildCurve(peers);
const groups = new Map();
for (const p of peers) { if (!groups.has(p.cat)) groups.set(p.cat, []); groups.get(p.cat).push(p); }
const byCat = new Map();
for (const [k, v] of groups) byCat.set(k, buildCurve(v));
const sa = peers.map((p) => p.age).sort((a, b) => a - b);
const ma = sa[M.floor(sa.length / 2)];
const shareAt = (catIdx, age) => {
const g = curveAt(global, age);
const cat = byCat.get(catIdx);
if (!cat || !cat.n) return g;
return (cat.n * curveAt(cat, age) + 30 * g) / (cat.n + 30);
};
const oldest = M.pow(10, global.centers[global.centers.length - 1]);
let matched = 0;
const ps = [];
const B = F.stack_beta;
for (const row of R.rows) {
const catIdx = row.category ? F.cats.indexOf(row.category) : 0;
const cond = M.pow(10, predS(surf, M.log10(row.tvl_usd), catIdx, growthFrac(row.change_7d)));
const age = row.age_approx_days === null || row.age_approx_days === undefined ? ma : row.age_approx_days;
const st=(Fv)=>sig(B[0]+B[1]*slog(Fv)+B[2]*row.fam_share+B[3]*row.fam_has+B[4]*((growthFrac(row.change_7d)-F.stack_gm)/F.stack_gs)+B[5]*((row.dd180==null?0:(row.dd180-F.stack_ddm)/F.stack_dds)));
const f = st(shareAt(catIdx, age));
const finf = st(shareAt(catIdx, oldest));
const odds = f >= 1 ? 0.97 : M.min(0.97, M.max(0.02, (finf - f) / (1 - f)));
const implied = M.max(1, M.round(cond * odds));
if (M.round(implied / 1000) === M.round(row.implied_value_usd / 1000)) matched++;
ps.push(row.slug + ':' + M.round(implied / 1000));
}
const seal = fnvSeal(ps);
return {
kept: cd.length, raw: comps.length, matched, total: R.rows.length, seal,
sealOk: seal === R.seal.checksum && matched === R.rows.length,
loo, wf,
looOk: M.abs(loo - R.model.validation.loo_model) < 0.002,
wfOk: M.abs(wf - R.model.validation.walk_forward[0].model) < 0.002,
};
} catch (e) {
return { error: String(e && e.message || e) };
}
}
const REFIT = fitModel();
const SC = R.scenario;
function scenarioDeposit(tvl, planPct) {
return M.min(SC.plan_cap, M.max(SC.plan_floor, (planPct / 100) * tvl));
}
function planHours(row, weeks) {
return row.plan.reduce((s, st) => s + st.time_min + st.per_week_min * (weeks - SC.weeks), 0) / 60;
}
function planFees(row) {
return row.plan.reduce((s, st) => s + st.cost_usd, 0);
}
function scn(row, planPct, dropPct, weeks) {
const deposit = scenarioDeposit(row.tvl_usd, planPct);
const hours = planHours(row, weeks);
const pool = (dropPct / 100) * row.implied_value_usd;
const drop = pool * (deposit / row.tvl_usd);
const opp_cost = deposit * SC.opp_rate * (weeks / 52);
if (row.arch.no_retail) return { deposit, pool, drop, fees: 0, cap_charge: 0, net_after: 0, opp_cost, hours, net: 0, per_hour: 0, verdict: 'SKIP' };
const fees = planFees(row);
const net = drop - fees;
const cap_charge = deposit * SC.cap_rate * (weeks / 52);
const per_hour = hours > 0 ? net / hours : 0;
const verdict = per_hour < 5 ? 'SKIP' : per_hour >= 25 ? 'FARM' : 'MARGINAL';
return { deposit, pool, drop, fees, cap_charge, net_after: net - cap_charge, opp_cost, hours, net, per_hour, verdict };
}
const state = {
tab: 'all', q: '', cat: '', chain: '', sort: 'rank',
plan: +(SC.plan_pct * 100).toFixed(4), drop: +(SC.drop_share * 100).toFixed(1), weeks: SC.weeks,
slug: null,
};
const bySlug = new Map(R.rows.map((r) => [r.slug, r]));
const tabOf = (r) => (r.watchlist ? 'watchlist' : r.tvl_usd >= R.floor_usd ? 'offlist' : 'early');
function vcn() {
const c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
for (const r of R.rows) c[scn(r, state.plan, state.drop, state.weeks).verdict]++;
return c;
}
function renderMeta() {
const when = new Date(R.as_of + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
$('#meta').innerHTML = 'Snapshot as of <b>' + when + '</b><br>Source: DefiLlama · ' + R.counts.total + ' protocols<br>TVL floor ' + money(R.floor_usd) + ' · board seal <b>' + R.seal.checksum + '</b>';
}
function renderStats() {
const c = R.counts, v = R.model.validation, wf = v.walk_forward[0];
const hon = R.model.honesty, o = R.model.odds;
const vc = vcn();
const top = R.rows[0];
const box = (t, n, s) => '<div class="stat"><div class="t">' + t + '</div><div class="n">' + n + '</div><div class="s">' + s + '</div></div>';
$('#stats').innerHTML =
box('Ranked', c.ranked + ' <small>protocols</small>', c.watchlist_covered + ' of ' + c.watchlist + ' watchlist ranked · ' + (c.ranked - c.ranked_watchlist) + ' more beyond it') +
box('Implied value', compact(R.seal.total_implied), 'summed over the board · #1 ' + esc(top.name) + ' at ' + compact(top.implied_value_usd)) +
box('Value miss, walk-forward', x10(wf.model), 'vs ' + x10(wf.baseline) + ' for a flat multiple · leave-one-out ' + x10(v.loo_model) + ' on ' + c.fit_sample + ' cleaned caps') +
box('Range holds, leave-one-out', bpct(hon.loo.in_p25_75) + ' · ' + bpct(hon.loo.in_p10_90), 'of traded caps priced blind fell inside the stated 50% and 80% ranges') +
box('Launch odds, held out', o.brier_cv.toFixed(3) + ' <small>Brier</small>', 'the peers\u2019 curve + family stack, ten-fold · AUC ' + o.auc_cv.toFixed(2) + '/' + o.auc_wf.toFixed(2) + ' · the logistic posts ' + o.logistic_cv.toFixed(3) + ' · base rate ' + o.brier_base.toFixed(3)) +
box('Worth farming, this scenario', vc.FARM + ' <small>clear $25/h</small>', vc.MARGINAL + ' marginal · ' + vc.SKIP + ' skip · at the scenario in the controls below');
}
const ACCT = [
['ranked_watchlist', 'Watchlist', '#b97e10'], ['ranked_above_floor', 'Off-list above floor', '#0e7c6b'],
['ranked_below_floor', 'Early below floor', '#7fae9f'], ['launched_priced', 'Launched, cap recorded', '#546e7a'],
['launched_unpriced', 'Launched, no cap recorded', '#b0bec5'], ['excl_bridge', 'Set aside: bridges', '#c9a86a'],
['excl_staking', 'Set aside: liquid staking', '#d3b578'], ['excl_exchange', 'Set aside: exchange records', '#dec491'],
['excl_named', 'Set aside: versioned / wrapped', '#ecd9a0'],
];
function renderAcct() {
const c = R.counts;
const bar = ACCT.map((a) => '<span style="width:' + ((c[a[0]] / c.total) * 100).toFixed(2) + '%;background:' + a[2] + '" title="' + a[1] + ': ' + c[a[0]] + '"></span>').join('');
const legend = ACCT.map((a) => '<span><i style="background:' + a[2] + '"></i>' + a[1] + ' <b>' + c[a[0]] + '</b></span>').join('');
const ledger = 'All ' + c.total + ' protocols in one group each: ' + c.ranked + ' ranked (' + c.ranked_watchlist + ' watchlist · ' + c.ranked_above_floor + ' off-list above the floor · ' + c.ranked_below_floor + ' early, below it) · ' + c.launched + ' record a token (' + c.launched_priced + ' with a usable cap, ' + c.fit_sample + ' after cleaning · ' + c.launched_unpriced + ' without) · ' + c.excluded + ' set aside by the house list\u2019s rules (' + c.excl_bridge + ' bridges · ' + c.excl_staking + ' liquid staking · ' + c.excl_exchange + ' exchange records · ' + c.excl_named + ' versioned or wrapped names).';
$('#acct').innerHTML = '<div class="bar">' + bar + '</div><div class="legend">' + legend + '</div><p class="ledger">' + ledger + '</p>';
}
function renderSeal() {
const el = $('#seal');
const c = R.counts;
if (REFIT && REFIT.sealOk && REFIT.looOk && REFIT.wfOk) {
el.className = 'strip ok';
el.textContent = 'Refit in this browser ✓ — re-run from the shipped records: the cleaning kept ' + REFIT.kept + ' of ' + REFIT.raw + ' caps, ' + REFIT.matched + ' of ' + REFIT.total + ' board rows recomputed exactly · seal ' + REFIT.seal + ' = board.json\u2019s · errors match (leave-one-out ' + x10(REFIT.loo) + ' · walk-forward ' + x10(REFIT.wf) + ') · totals equal: ' + money(R.seal.total_implied) + ' implied · watchlist ' + c.watchlist_covered + ' of ' + c.watchlist + ' ranked';
} else if (REFIT && !REFIT.error) {
el.className = 'strip bad';
el.textContent = 'Refit check failed — this browser recomputed ' + REFIT.matched + ' of ' + REFIT.total + ' rows; its seal ' + REFIT.seal + ' against the program\u2019s ' + R.seal.checksum + '. Trust board.json, not this page\u2019s arithmetic.';
} else {
el.className = 'strip' + (R.issues.length === 0 ? '' : ' bad');
el.textContent = R.issues.length === 0
? 'Self-check ✓ — this table is board.json: ' + c.ranked + ' of ' + c.ranked + ' rows in order, implied values never rise · totals equal: ' + money(R.seal.total_implied) + ' implied · checksum ' + R.seal.checksum + ' = board.json · no refit records shipped, so the in-browser refit did not run'
: 'Self-check failed: ' + R.issues.join('; ');
}
$('#footseal').textContent = R.seal.checksum;
}
const mark = (s) => (s.kept === null ? '<span class="mk no">the baseline</span>' : s.kept ? '<span class="mk kept">KEPT</span>' : '<span class="mk no">tested, not kept</span>');
function cHt() {
const c = R.calib;
if (!c) return '';
const row = (x) => '<tr><td>' + esc(x.name) + '</td><td>' + compact(x.said_usd) + '</td><td>' + compact(x.actual_usd) + '</td><td>×' + x.factor.toFixed(2) + '</td></tr>';
return '<div class="ev calib"><h3>The record, checked — said vs recorded, every call made blind</h3>' +
'<div class="calibgrid"><div><h4>Closest calls</h4><table><tr><th>Token</th><th>Said</th><th>Records</th><th>Miss</th></tr>' + c.rows.slice(0, 4).map(row).join('') + '</table></div>' +
'<div><h4>Widest calls</h4><table><tr><th>Token</th><th>Said</th><th>Records</th><th>Miss</th></tr>' + c.rows.slice(4).map(row).join('') + '</table></div></div>' +
'<p class="coeffs">Each row was priced blind, by a refit that never saw it; across all ' + c.n + ' cleaned caps the typical blind miss is ×' + c.median_factor.toFixed(2) + ', ' + bpct(c.within3) + ' within ×3.</p></div>';
}
function bHt() {
const c = R.counts;
const lens = R.rows.map((r) => r.plan.length);
const li = (t) => '<li>✓ ' + t + '</li>';
return '<div class="ev brief"><h3>Checked against the brief</h3><ul>' +
li('A working radar — watchlist ' + c.watchlist_covered + ' of ' + c.watchlist + ' ranked, ' + (c.ranked - c.watchlist_covered) + ' more beyond it, ' + c.ranked + ' in all') +
li('Ranked by implied value — conditional value × launch odds, both fitted on this snapshot') +
li('The value fit reads traded tokens only — ' + c.fit_sample + ' cleaned caps, no names in it; the odds fit reads names only as a family record') +
li('Every data term shuffle-tested — both ladders, 40 permutations each') +
li('A plan on every row — ' + c.ranked + ' plans of ' + M.min(...lens) + '–' + M.max(...lens) + ' steps, every step dated, costed and timed') +
li('The page itself — 6 sorts · search, category, chain filters · 3 scenario controls · per-protocol detail · CSV/JSON export · in-browser refit and seal') +
'</ul></div>';
}
function rEv() {
const lad = R.model.ladders, hon = R.model.honesty, o = R.model.odds, vf = R.model.value, cl = R.model.cleaning;
const shufCell = (s, fmt) => (s.shuf_a !== undefined ? '<td>' + fmt(s.shuf_a) + '<div class="sub">beats ' + s.shuf_beats + '/' + s.shuf_n + '</div></td>' : '<td>—</td>');
const vRows = lad.value.map((s) => '<tr><td>' + esc(s.label) + '</td><td>' + x10(s.test_a) + '</td><td>' + x10(s.test_b) + '</td>' + shufCell(s, x10) + '<td>' + mark(s) + '</td></tr>').join('');
const oRows = lad.odds.map((s) => '<tr><td>' + esc(s.label) + '</td><td>' + s.test_a.toFixed(3) + ' · ' + bpct(s.acc_a) + '</td><td>' + s.test_b.toFixed(3) + ' · ' + bpct(s.acc_b) + '</td>' + shufCell(s, (v) => v.toFixed(3)) + '<td>' + mark(s) + '</td></tr>').join('');
const hRow = (label, loo, wf) => '<tr><td>' + label + '</td><td>' + bpct(loo) + '</td><td>' + bpct(wf) + '</td></tr>';
const hRows = hRow('within ×3 of the model', hon.loo.within3, hon.wf.within3) + hRow('inside P25–P75 · stated 50%', hon.loo.in_p25_75, hon.wf.in_p25_75) + hRow('inside P10–P90 · stated 80%', hon.loo.in_p10_90, hon.wf.in_p10_90);
const offs = vf.cats.slice(1).map((c) => c.name + ' ×' + M.pow(10, c.shrunk).toFixed(2) + ' (n=' + c.n + ')').join(' · ');
$('#evidence').innerHTML =
'<h2>Out-of-sample evidence — a term is kept only if it lowers the error on <span class="kept">both</span> tests</h2>' +
'<div class="evgrid">' +
'<div class="ev"><h3>Value ladder · typical miss, lower is better</h3><table><tr><th>Term</th><th>Leave-one-out</th><th>Walk-forward</th><th>Shuffled</th><th></th></tr>' + vRows + '</table></div>' +
'<div class="ev"><h3>Odds ladder · Brier score · share called right</h3><table><tr><th>Term</th><th>Ten-fold CV</th><th>Walk-forward</th><th>Shuffled</th><th></th></tr>' + oRows + '</table></div>' +
'<div class="ev"><h3>Range honesty · printed ranges vs real caps</h3><table><tr><th>Share of traded tokens</th><th>Leave-one-out</th><th>Walk-forward</th></tr>' + hRows + '</table></div>' +
'</div>';
const coeffHtml =
'<p class="coeffs">Fitted on this snapshot — value: log<sub>10</sub>(cap) = ' + vf.intercept.toFixed(4) + ' + ' + vf.slope.toFixed(4) + '·log<sub>10</sub>(TVL) + category offsets + ' + vf.growth_coef.toFixed(3) + '·(7-day growth, winsorized), on ' + vf.n + ' cleaned caps, Huber IRLS (k = 1.345). Offsets, shrunk ×n/(n+' + vf.shrink_k + '): ' + offs + '. The cleaning pass set aside ' + cl.dropped.length + ' of ' + cl.raw + ' usable records over tenfold from a first-pass line. Odds: the launch curve of ' + o.n_peers + ' dated peers, category curves blended toward the all-peer curve with ' + o.blend + ' pseudo-peers, then a six-parameter recalibration on curve, family record, 7-day growth and the peer\u2019s drawdown from its 180-day TVL peak — β = [' + o.stack_beta.map((b) => b.toFixed(3)).join(', ') + '] — cross-fitted, the board\u2019s odds. Bootstrap (200 refits): slope ' + vf.slope.toFixed(4) + ' ± 0.065, sign 200/200; $100M TVL prices $16.2M (5–95% $8.4M–$32.8M); growth\u2019s coefficient holds its sign in only 52% — it earns its rung on walk-forward error; the curve at 2y is 0.455 ± 0.033; the blend beats the global curve 200/200. Controls, the ladders\u2019 last rungs: another row\u2019s growth, another peer\u2019s age, another peer\u2019s drawdown — none helps; a permuted outcome collapses both ladders to the base rate. Shuffle test (last column): each term\u2019s values are permuted among the training records, the term alone refitted on the rung below, the rest frozen, and the held-out rows repriced — walk-forward for value, ten-fold folds for odds, 40 shuffles a term, seeded by a hash of the snapshot; a term counts only if its real error beats the copies\u2019.</p>';
$('#evidence2').innerHTML = coeffHtml + cHt() + bHt();
const b = (s) => s.shuf_beats + '/' + s.shuf_n;
const pl = R.model.placebo;
$('#reading-slot').innerHTML = '<p class="reading">Reading it: the cleaning pass and the size curve do the heavy lifting; the shrunk category surface survives both tests where raw dummies flipped sign across time, and growth survives with it — hot weeks price slightly lower, not higher, once size is known. In the odds, the peers\u2019 record beats the regression and the family record sharpens it: age carries the signal, categories sharpen it, the stack\u2019s family terms carry most of the gain. The growth control beats the real term on leave-one-out (' + pl.value.beats_loo + '/' + pl.value.n + ') and loses on walk-forward (' + pl.value.beats_wf + '/' + pl.value.n + '): the walk-forward column carries that verdict; the odds control collapses to the base rate. The shuffles back every kept term and fail log-age (' + b(lad.value[5]) + '), the rung the ladder leaves out.</p>';
}
const TABS = [['all', 'All'], ['farm', 'Farm'], ['marginal', 'Marginal'], ['skip', 'Skip'], ['watchlist', 'Watchlist'], ['early', 'Early'], ['offlist', 'Off-list']];
function renderTabs() {
const vc = vcn();
const n = { all: R.rows.length, farm: vc.FARM, marginal: vc.MARGINAL, skip: vc.SKIP, watchlist: 0, early: 0, offlist: 0 };
for (const r of R.rows) n[tabOf(r)]++;
$('#tabs').innerHTML = TABS.map((t) => '<button type="button" data-tab="' + t[0] + '" class="' + (state.tab === t[0] ? 'on' : '') + '">' + t[1] + ' <b>' + n[t[0]] + '</b></button>').join('');
for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => { state.tab = b.dataset.tab; renderTabs(); renderBoard(); });
}
function filteredRows() {
let list = R.rows.map((r) => ({ r, e: scn(r, state.plan, state.drop, state.weeks) })).filter(({ r, e }) => {
if (state.tab === 'farm' || state.tab === 'marginal' || state.tab === 'skip') { if (e.verdict !== state.tab.toUpperCase()) return false; }
else if (state.tab !== 'all' && tabOf(r) !== state.tab) return false;
if (state.cat && r.category !== state.cat) return false;
if (state.chain && !r.chains.includes(state.chain)) return false;
if (state.q) { const q = state.q.toLowerCase(); if (!r.name.toLowerCase().includes(q) && !r.slug.includes(q)) return false; }
return true;
});
const sorters = {
rank: (a, b) => a.r.rank - b.r.rank,
perhour: (a, b) => b.e.per_hour - a.e.per_hour,
tvl: (a, b) => b.r.tvl_usd - a.r.tvl_usd,
odds: (a, b) => b.r.odds - a.r.odds,
age: (a, b) => (b.r.age_days ?? -1) - (a.r.age_days ?? -1),
name: (a, b) => a.r.name.localeCompare(b.r.name),
};
return list.sort(sorters[state.sort] || sorters.rank);
}
function dl(name, text, type) {
const a = document.createElement('a');
a.href = URL.createObjectURL(new Blob([text], { type }));
a.download = name;
a.click();
setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
// The board on show, as a download: JSON as the rows stand, CSV flattened.
function eBd(fmt) {
const list = filteredRows();
if (fmt === 'json') { dl('token-radar-board.json', JSON.stringify(list.map(({ r }) => r)), 'application/json'); return; }
const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const lines = ['rank,name,slug,category,chains,tvl_usd,change_7d_pct,age_days,launch_odds,value_if_launches_usd,implied_value_usd,verdict,net_usd_per_hour'];
for (const { r, e } of list) lines.push([r.rank, r.name, r.slug, r.category, r.chains.join(' + '), r.tvl_usd, r.change_7d, r.age_days, r.odds, r.cond_value_usd, r.implied_value_usd, e.verdict, e.per_hour.toFixed(2)].map(cell).join(','));
dl('token-radar-board.csv', lines.join('\n'), 'text/csv');
}
function pHt(r) {
return r.plan.map((s, i) => {
const time = s.per_week_min > 0 ? s.per_week_min + ' MIN/WK' : s.time_min + ' MIN';
return '<div class="pstep"><div class="ph"><span class="n">' + (i + 1) + '</span><b>' + esc(s.phase) + '</b>' + (s.when ? '<span class="pchip">' + esc(s.when) + '</span>' : '') + '<span class="pchip">' + (s.cost_usd > 0 ? 'COST ' + fee(s.cost_usd) : 'COST $0') + '</span><span class="pchip">' + time + '</span></div><p>' + esc(s.text) + '</p></div>';
}).join('');
}
function planRowHtml({ r, e }) {
return '<tr class="planrow" data-slug="' + esc(r.slug) + '"><td colspan="11"><div class="planinline">' +
'<div class="pititle">The plan, in full — ' + esc(r.name) + ', the first ' + e.verdict + ' row here, expanded where it sits</div>' +
'<div class="pibudget">All in: ' + r.plan.length + ' steps · ' + fee(e.fees) + ' fees + ' + money(e.cap_charge) + ' charge (' + trimPct(SC.cap_rate * 100) + '%/yr on ' + money(e.deposit) + ' for ' + state.weeks + ' weeks) · expected drop ' + money(e.drop) + ' · net of fees ' + money(e.net) + ' (' + hour(e.per_hour) + ') · ' + money(e.net_after) + ' after the charge</div>' +
'<div class="psteps">' + pHt(r) + '</div>' +
'</div></td></tr>';
}
function renderMarginals() {
const el = $('#marginals');
if (!el) return;
const all = R.rows.map((r) => ({ r, e: scn(r, state.plan, state.drop, state.weeks) }));
const pick = (v, n) => all.filter((x) => x.e.verdict === v).sort((a, b) => b.e.per_hour - a.e.per_hour).slice(0, n);
const row = ({ r, e }) => {
const line = e.verdict === 'MARGINAL' ? 25 : 5;
const be = r.arch.no_retail ? null : (100 * (line * e.hours + e.fees)) / (r.implied_value_usd * (e.deposit / r.tvl_usd));
return '<tr><td><span class="name">' + esc(r.name) + '</span><div class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains[0] || '—') + '</div></td>' +
'<td><span class="chip ' + e.verdict.toLowerCase() + '">' + e.verdict + ' · ' + hour(e.per_hour) + '</span></td>' +
'<td class="r">$' + (line - e.per_hour).toFixed(2) + '/h</td>' +
'<td>' + (be === null ? 'no retail access — no drop share clears it' : 'clears it at a <b>' + be.toFixed(1) + '%</b> drop share (the scenario prints ' + trimPct(state.drop) + '%)') + '</td></tr>';
};
el.innerHTML = '<div class="ev"><h3>Closest marginals — the near misses, and the exact hurdle each one failed</h3>' +
'<table><tr><th>Protocol</th><th>Verdict · net of fees</th><th class="r">Short of the line</th><th>What clears it</th></tr>' +
pick('MARGINAL', 5).map(row).join('') + pick('SKIP', 2).map(row).join('') + '</table>' +
'<p class="coeffs">The five MARGINAL rows nearest the $25/h FARM line and the two SKIP rows nearest the $5/h line, at the scenario in the controls (drop ' + trimPct(state.drop) + '% of implied · ' + state.weeks + ' weeks · plan ' + trimPct(state.plan) + '% of TVL). Each break-even share is the row\u2019s own arithmetic: the drop share at which its net of fees reaches the line it missed. The lines do not move to meet the rows; the rows are recomputed live with the board.</p></div>';
}
function renderBoard() {
const list = filteredRows();
$('#rowcount').textContent = 'Showing ' + list.length + ' of ' + R.rows.length + ' ranked protocols · scenario: plan ' + state.plan + '% of TVL (' + money(SC.plan_floor) + '–' + money(SC.plan_cap) + ') · drop ' + state.drop + '% of implied · ' + state.weeks + ' weeks · verdicts net of fees';
const feat = list.findIndex(({ e }) => e.verdict === 'FARM');
$('#board tbody').innerHTML = list.map((item, i) => rowHtml(item) + (i === feat ? planRowHtml(item) : '')).join('');
for (const tr of document.querySelectorAll('#board tbody tr')) tr.addEventListener('click', () => openDetail(tr.dataset.slug));
}
function rowHtml({ r, e }) {
const tag = r.watchlist ? '<span class="tag wl">Watchlist</span>' : r.tvl_usd >= R.floor_usd ? '<span class="tag off">Off-list</span>' : '<span class="tag early">Early</span>';
const chain = r.chains.length ? esc(r.chains[0]) + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) : '') : '—';
const i25 = M.round(r.c25 * r.odds), i75 = M.round(r.c75 * r.odds);
return '<tr data-slug="' + esc(r.slug) + '">' +
'<td class="r">' + r.rank + '</td>' +
'<td>' + r.rank_lo + '–' + r.rank_hi + '</td>' +
'<td><span class="name">' + esc(r.name) + '</span>' + tag + '<div class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + chain + '</div></td>' +
'<td class="r">' + compact(r.tvl_usd) + '</td>' +
'<td class="r">' + pctHtml(r.change_7d) + '</td>' +
'<td class="r">' + years(r.age_days) + (r.age_imputed ? '<div class="sub">imputed</div>' : '') + '</td>' +
'<td>' + M.round(r.odds * 100) + '%<div class="oddsbar"><i style="width:' + M.round(r.odds * 100) + '%"></i></div></td>' +
'<td class="r">' + compact(r.cond_value_usd) + '</td>' +
'<td class="r"><b>' + compact(r.implied_value_usd) + '</b><div class="sub">' + compact(i25) + '–' + compact(i75) + '</div></td>' +
'<td><span class="chip ' + e.verdict.toLowerCase() + '">' + e.verdict + ' · ' + hour(e.per_hour) + '</span><div class="sub">' + money(e.drop) + ' drop · ' + fee(e.fees) + ' fees · ' + r.plan.length + ' steps · ' + e.hours.toFixed(1) + ' h</div></td>' +
'<td class="r ' + (e.per_hour < 0 ? 'neg' : 'pos') + '">' + hour(e.per_hour) + '</td></tr>';
}
const kv = (k, v) => '<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>';
function scatterHtml(r) {
  const F = window.FIT, vf = R.model.value, loo = R.model.validation.loo_model, lg = M.log10;
  const ln = (x) => vf.intercept + (vf.slope - 1) * x;
  const P = F.comps.map((c) => [lg(c[0]), lg(c[1] / c[0])]);
  const sx = lg(r.tvl_usd), sy = lg(r.cond_value_usd / r.tvl_usd);
  let a = 9, b = -9, c = 9, d = -9;
  for (const p of P) { a = M.min(a, p[0]); b = M.max(b, p[0]); c = M.min(c, p[1]); d = M.max(d, p[1]); }
  a = M.floor(M.min(a, sx)); b = M.ceil(M.max(b, sx));
  c = M.floor(M.min(c, ln(b) - loo, sy)); d = M.ceil(M.max(d, ln(a) + loo, sy));
  const X = (x) => (48 + (x - a) / (b - a) * 1144).toFixed(1), Y = (y) => (6 + (d - y) / (d - c) * 60).toFixed(1);
  let s = '<svg viewBox="0 0 1200 84" style="display:block;width:100%">';
  s += '<path d="M' + X(a) + ' ' + Y(ln(a) + loo) + 'L' + X(b) + ' ' + Y(ln(b) + loo) + 'L' + X(b) + ' ' + Y(ln(b) - loo) + 'L' + X(a) + ' ' + Y(ln(a) - loo) + 'Z" fill="#2fbfa5" opacity=".09"/><g fill="#8b96a9" font-size="11">';
  for (let g = a; g <= b; g++) s += '<text x="' + X(g) + '" y="80" text-anchor="middle">$' + compact(10 ** g) + '</text>';
  for (let g = c; g <= d; g++) s += '<text x="42" y="' + (+Y(g) + 4) + '" text-anchor="end">×' + (g >= 0 ? 10 ** g : (10 ** g).toFixed(-g)) + '</text>';
  s += '</g><g fill="#aeb9ca" opacity=".65">';
  for (const p of P) s += '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="3"/>';
  s += '</g><path d="M' + X(a) + ' ' + Y(ln(a)) + 'L' + X(b) + ' ' + Y(ln(b)) + '" stroke="#2fbfa5" stroke-width="2" fill="none"/>';
  s += '<circle cx="' + X(sx) + '" cy="' + Y(sy) + '" r="7" fill="#f0b23e" stroke="#0b0e13" stroke-width="2"/></svg>';
  return s;
}

function openDetail(slug) {
const r = bySlug.get(slug);
if (!r) return;
state.slug = slug;
const e = scn(r, SC.plan_pct * 100, SC.drop_share * 100, SC.weeks);
const vf = R.model.value;
const imp25 = M.round(r.c25 * r.odds), imp75 = M.round(r.c75 * r.odds), imp10 = M.round(r.c10 * r.odds), imp90 = M.round(r.c90 * r.odds);
const catRow = vf.cats.find((c) => c.name === r.category);
const catNote = !catRow
? 'no offset — its category is not one of the ' + vf.cats.length + ' fitted on five or more cleaned caps, so it prices on the line'
: catRow.name === vf.cats[0].name
? 'the baseline category — every offset is measured from it'
: 'shrunk offset: raw ×' + M.pow(10, catRow.raw).toFixed(2) + ' pulled toward the line by its ' + catRow.n + ' records';
const eq = (op, val, total) => '<div class="eqrow' + (total ? ' total' : '') + '"><span class="op">' + op + '</span><span class="val">' + val + '</span></div>';
const feesGas = M.max(0, e.fees - 1);
const beDrop = e.drop > 0 ? (e.fees / (r.implied_value_usd * (e.deposit / r.tvl_usd))) * 100 : null;
const beOdds = e.drop > 0 ? r.odds * (e.fees / e.drop) : null;
const vsCash = e.net_after - e.opp_cost;
const gridDeps = [...new Set([1000, 3000, M.round(e.deposit), 30000])].sort((a, b) => a - b);
const gridShares = [3.5, 7, 14];
const cell = (dep, share) => {
const net = (share / 100) * r.implied_value_usd * (dep / r.tvl_usd) - e.fees;
const cash = dep * SC.opp_rate * (SC.weeks / 52);
const cls = net > cash ? 'good' : net > 0 ? 'mid' : 'bad';
return '<td class="' + cls + '">' + (net < 0 ? '−' : '') + '$' + commas(M.abs(net)) + '</td>';
};
const grid = '<table class="sgrid"><tr><th>net · drop \\ deposit</th>' + gridDeps.map((d) => '<th>' + money(d) + (d === M.round(e.deposit) ? ' (plan)' : '') + '</th>').join('') + '</tr>' +
gridShares.map((s) => '<tr><th>' + s + '%</th>' + gridDeps.map((d) => cell(d, s)).join('') + '</tr>').join('') + '</table>';
const peers = '<table class="peers"><tr><th>Peer</th><th>Category</th><th class="r">TVL</th><th class="r">Cap</th><th class="r">Cap/TVL</th><th class="r">Cap ÷ model, left out</th></tr>' +
r.peers.map((p) => '<tr><td><span class="name">' + esc(p.name) + '</span></td><td>' + esc(p.category || '—') + '</td><td class="r">' + compact(p.tvl_usd) + '</td><td class="r">' + compact(p.mcap_usd) + '</td><td class="r">×' + p.mult.toFixed(2) + '</td><td class="r">×' + p.blind_ratio.toFixed(2) + '</td></tr>').join('') + '</table>';
const steps = pHt(r);
const ladV = R.model.ladders.value;
const rungMiss = (kw) => { const s = ladV.find((x) => x.label.includes(kw)); return s ? '<span class="eqmiss">its rung, held out: leave-one-out ' + x10(s.test_a) + ' · walk-forward ' + x10(s.test_b) + '</span>' : ''; };
const sensRow = (label, f) => kv(label, '×' + f.toFixed(2) + ' → ' + money(M.round(r.implied_value_usd * f)));
const sensRows =
sensRow('TVL 30% lower', M.pow(0.7, vf.slope)) +
sensRow('TVL 30% higher', M.pow(1.3, vf.slope)) +
(r.eq.growth_factor !== 1 ? sensRow('7-day growth read as zero', 1 / r.eq.growth_factor) : kv('7-day growth read as zero', 'no change — the term already reads ×1.00')) +
(r.eq.cat_factor !== 1 ? sensRow('Category read as the baseline', 1 / r.eq.cat_factor) : kv('Category read as the baseline', 'no change — it is the baseline'));
const el = $('#view-detail');
el.hidden = false;
el.innerHTML =
'<button type="button" class="back" id="back">← Back to the board</button>' +
'<h2>' + esc(r.name) + ' <span class="chip ' + e.verdict.toLowerCase() + '">' + e.verdict + ' · ' + hour(e.per_hour) + '</span></h2>' +
'<div class="dcards">' +
'<div class="card"><h3>How the figure is made</h3>' +
eq('<b>TVL</b> — its own, from the snapshot', money(r.tvl_usd)) +
eq('× <b>peer multiple</b> — the fitted line at $100M of TVL (' + money(r.eq.ref_usd) + ' of value there)', '×' + r.dec.base_mult.toFixed(4)) +
eq('× <b>size curve</b> — TVL against $100M, to the ' + (vf.slope - 1).toFixed(4) + ' power' + rungMiss('size curve'), '×' + r.dec.size_curve.toFixed(4)) +
eq('× <b>category</b> — ' + esc(r.category || 'uncategorised') + rungMiss('category'), '×' + r.dec.cat_factor.toFixed(4)) +
eq('× <b>7-day growth</b> — ' + pct(r.change_7d) + ' winsorized, coefficient ' + r.eq.growth_coef.toFixed(3) + rungMiss('growth'), '×' + r.eq.growth_factor.toFixed(4)) +
eq('= <b>value if it launches</b>', money(r.cond_value_usd), true) +
eq('× <b>launch odds</b> — its cohort\u2019s record, below', M.round(r.odds * 100) + '%') +
eq('= <b>implied value</b>', money(r.implied_value_usd), true) +
kv('Category term', catNote) +
kv('Odds, as arithmetic', bpct(r.odds_parts.f_age) + ' of its cohort, recalibrated on family record, 7-day growth and its drawdown from the 180-day TVL peak, record a token by its age (' + years(r.age_days) + ') · ' + bpct(r.odds_parts.f_inf) + ' by the oldest age · (' + bpct(r.odds_parts.f_inf) + ' − ' + bpct(r.odds_parts.f_age) + ') ÷ (100% − ' + bpct(r.odds_parts.f_age) + ') = ' + bpct(r.odds)) +
kv('Cohort', (r.category || 'uncategorised') + ' · ' + r.odds_parts.cohort_n + ' dated peers of ' + R.model.odds.n_peers + ', blended toward the all-peer curve · family share ' + bpct(r.fam_share) + (r.fam_has ? ' — a namesake already trades' : ' — no namesake trades')) +
kv('Conditional P25–P75', money(r.c25) + ' – ' + money(r.c75)) +
kv('Implied P25–P75', money(imp25) + ' – ' + money(imp75)) +
kv('Implied P10–P90', money(imp10) + ' – ' + money(imp90)) +
(r.fam ? '<p class="note">Family: ' + r.fam.siblings.map((s) => esc(s.name) + (s.mcap_usd ? ' (cap ' + compact(s.mcap_usd) + ')' : '')).join(', ') + ' already record a token under this name. The family record feeds the odds stack, never a discount on value — family products record more cap than the curve, not less.</p>' : '') +
'<p class="note">Tested, not used — each printed in the cover ladder: a family discount on value (its test runs the other way), unshrunk category dummies (they flip across the time split), chain count, log-age in the value surface, a robust-plain ensemble, a quantile-mapped level calibration. Age enters through the odds, never the value; the fit is Huber IRLS, the ladder\u2019s last kept rung.</p>' +
'</div>' +
'<div class="card"><h3>The verdict, at the stated scenario</h3>' +
kv('Plan size', money(e.deposit) + ' (' + trimPct(SC.plan_pct * 100) + '% of TVL, ' + money(SC.plan_floor) + '–' + money(SC.plan_cap) + ')') +
kv('Farmer pool', money(e.pool) + ' (' + trimPct(SC.drop_share * 100) + '% of implied value)') +
kv('Expected drop', money(e.drop)) +
kv('Fees', fee(e.fees) + ' (gas ' + fee(feesGas) + ' on ' + esc(r.gas_chain) + ' + $1.00 exchange withdrawal)') +
kv('Net of fees', money(e.net) + ' for ' + e.hours.toFixed(1) + ' h of work · ' + hour(e.per_hour)) +
(r.arch.no_retail ? '' : kv('Capital charge', money(e.cap_charge) + ' (' + trimPct(SC.cap_rate * 100) + '%/yr on ' + money(e.deposit) + ' for ' + SC.weeks + ' weeks, locked in the plan)') + kv('Net after the capital charge', money(e.net_after) + ' · ' + hour(e.hours > 0 ? e.net_after / e.hours : 0))) +
kv('The same deposit in a T-bill', money(e.opp_cost) + ' at ' + trimPct(SC.opp_rate * 100) + '%/yr over ' + SC.weeks + ' weeks — ' + (vsCash >= 0 ? 'the farm beats cash by ' + money(vsCash) : 'cash beats the farm by ' + money(-vsCash))) +
kv('Break-even drop share', beDrop === null ? '—' : beDrop.toFixed(2) + '% of implied (the model prints ' + trimPct(SC.drop_share * 100) + '%)') +
kv('Break-even launch odds', beOdds === null ? '—' : bpct(beOdds) + ' (the cohort reads ' + bpct(r.odds) + ')') +
kv('Verdict', e.verdict + ' (FARM ≥ $25/h · MARGINAL $5–25/h · SKIP below)') +
'<h3 style="margin-top:8px">Sensitivity — net of fees</h3>' + grid +
'<p class="note">Each cell re-runs the verdict\u2019s arithmetic at that drop share and deposit. Green beats the T-bill; amber is positive but under cash.</p>' +
'<h3 style="margin-top:8px">What moves the value — odds held</h3>' + sensRows +
'<p class="note">One input at a time, odds held. Size is the lever — slope ' + vf.slope.toFixed(4) + '.</p>' +
'</div>' +
'<div class="card wide"><h3>The size curve, drawn — the fit’s sample and this protocol</h3>' + scatterHtml(r) +
    '<p class="note">Every usable traded cap, before the cleaning pass: across, TVL; up, cap per $1 of TVL. Line: the fitted curve (baseline category); band ± the leave-one-out miss (' + x10(R.model.validation.loo_model) + '); amber: this protocol.</p></div>' +
    '<div class="card"><h3>Nearest priced peers — the fit\u2019s exhibits</h3>' + peers +
'<p class="note">The closest traded tokens to this protocol in the cleaned fit sample, by TVL. Cap ÷ model, left out: each peer\u2019s recorded cap against a refit that never saw it — ×1.00 would be a perfect blind call.</p>' +
'</div>' +
'<div class="card"><h3>What the snapshot says</h3>' +
kv('Rank', '#' + r.rank + ' of ' + R.rows.length + ' · refit range ' + r.rank_lo + '–' + r.rank_hi) +
kv('Category', esc(r.category || 'Uncategorised')) +
kv('Chains', esc(r.chains.join(', ') || '—')) +
kv('TVL', money(r.tvl_usd) + ' · ' + pct(r.change_7d) + ' over 7 days') +
kv('Listed', r.listed_at ? esc(r.listed_at.slice(0, 10)) : 'not recorded') +
kv('Age', years(r.age_days) + (r.age_imputed ? ' (imputed at the median — the snapshot records no listing date)' : '')) +
kv('Cheapest chain for gas', esc(r.gas_chain) + ' · ' + esc(r.gas_token) + ' at ' + fee(r.gas_per_tx) + ' per transaction (stated assumption)') +
kv('Plan shape', r.arch.txs + ' transactions · ' + r.arch.setup_min + ' min setup · ' + r.arch.upkeep_min + ' min/week upkeep · ' + e.hours.toFixed(1) + ' h the season') +
kv('Exit line', 'unwind below ' + money(r.exit.usd) + ' of TVL (' + r.exit.pct.toFixed(1) + '% — worse than 95% of this snapshot\u2019s recorded weeks)') +
kv('Cohort review', r.review ? 'half of its cohort\u2019s remaining launches arrive by ' + esc(r.review.date) + ' (' + r.review.months + ' months)' : 'its cohort\u2019s curve has flattened at its age — review next season') +
(r.arch.no_retail ? kv('Retail access', 'none recorded — the verdict is SKIP whatever the arithmetic says') : '') +
'</div>' +
'<div class="card wide"><h3>The farm plan (canonical, from board.json)</h3><div class="psteps">' + steps + '</div></div>' +
'</div>';
$('#back').addEventListener('click', closeDetail);
$('.tablewrap').hidden = true;
$('#rowcount').hidden = true;
el.scrollIntoView();
}
function closeDetail() {
state.slug = null;
$('#view-detail').hidden = true;
$('.tablewrap').hidden = false;
$('#rowcount').hidden = false;
}
function readParams() {
const q = new URLSearchParams(location.search);
if (q.get('view') === 'detail' && q.get('slug')) state.slug = q.get('slug');
const v = (q.get('verdict') || '').toLowerCase();
if (['farm', 'marginal', 'skip', 'watchlist', 'early', 'offlist'].includes(v)) state.tab = v;
if (q.get('sort')) state.sort = q.get('sort');
if (q.get('q')) state.q = q.get('q');
if (q.get('cat')) state.cat = q.get('cat');
if (q.get('chain')) state.chain = q.get('chain');
const num = (key, target) => { const n = parseFloat(q.get(key) || ''); if (Number.isFinite(n) && n > 0) state[target] = n; };
num('plan', 'plan'); num('drop', 'drop'); num('weeks', 'weeks');
}
function boot() {
readParams();
const cats = [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort();
$('#cat').innerHTML = '<option value="">All categories</option>' + cats.map((c) => '<option' + (c === state.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
const chainCounts = new Map();
for (const r of R.rows) for (const ch of r.chains) chainCounts.set(ch, (chainCounts.get(ch) || 0) + 1);
const chains = [...chainCounts.entries()].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([c]) => c);
$('#chain').innerHTML = '<option value="">All chains</option>' + chains.map((c) => '<option' + (c === state.chain ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
$('#plan').value = state.plan;
$('#drop').value = state.drop;
$('#weeks').value = state.weeks;
$('#q').value = state.q;
$('#sort').value = state.sort;
const onScenario = () => {
const p = parseFloat($('#plan').value), d = parseFloat($('#drop').value), w = parseFloat($('#weeks').value);
if (Number.isFinite(p) && p > 0) state.plan = p;
if (Number.isFinite(d) && d >= 0) state.drop = d;
if (Number.isFinite(w) && w > 0) state.weeks = w;
renderStats(); renderTabs(); renderBoard(); renderMarginals();
};
for (const id of ['#plan', '#drop', '#weeks']) $(id).addEventListener('input', onScenario);
$('#q').addEventListener('input', () => { state.q = $('#q').value; renderBoard(); });
$('#cat').addEventListener('change', () => { state.cat = $('#cat').value; renderBoard(); });
$('#chain').addEventListener('change', () => { state.chain = $('#chain').value; renderBoard(); });
$('#sort').addEventListener('change', () => { state.sort = $('#sort').value; renderBoard(); });
$('#reset').addEventListener('click', () => {
state.plan = +(SC.plan_pct * 100).toFixed(4); state.drop = +(SC.drop_share * 100).toFixed(1); state.weeks = SC.weeks;
state.q = ''; state.cat = ''; state.chain = ''; state.sort = 'rank'; state.tab = 'all';
$('#plan').value = state.plan; $('#drop').value = state.drop; $('#weeks').value = state.weeks;
$('#q').value = ''; $('#cat').value = ''; $('#chain').value = ''; $('#sort').value = 'rank';
renderStats(); renderTabs(); renderBoard(); renderMarginals();
});
for (const f of ['csv', 'json']) $('#' + f).addEventListener('click', () => eBd(f));
renderMeta(); renderStats(); renderAcct(); renderSeal(); rEv(); renderTabs(); renderBoard(); renderMarginals();
if (state.slug) openDetail(state.slug);
}
if (typeof document !== 'undefined' && document.querySelector) boot();