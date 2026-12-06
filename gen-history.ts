// V8: derive the dd180 table (each protocol's TVL drawdown from its
// trailing-180-day peak, as of the snapshot) from the frozen DefiLlama
// daily history (analysis/v9-hunt/llama-tvl-frozen.json, fetched
// 2026-12-06T18:08Z) and write it as history.json beside main.ts.
// The derivation replicates analysis/v9-hunt/exp-v9-data.ts exactly:
// the last series point at or before as_of (rejected when it is more
// than 4 days stale or not positive), the window of points dated in
// (as_of - 180d, as_of], at least 10 of them, dd180 = t0 / peak - 1.
// Nothing dated after as_of enters the table.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseSnapshot, ageDaysApprox } from './lib/model.ts';

const snap = parseSnapshot(readFileSync(new URL('../token-radar-01-kit/input/snapshot.json', import.meta.url), 'utf8'));
const asOf = snap.as_of;

interface Frozen {
  fetched_at: string;
  source: string;
  snapshot_as_of: string;
  n_slugs: number;
  n_ok: number;
  series: Record<string, [string, number][]>;
}
const fz: Frozen = JSON.parse(readFileSync(new URL('../analysis/v9-hunt/llama-tvl-frozen.json', import.meta.url), 'utf8'));
if (fz.snapshot_as_of !== asOf) throw new Error(`frozen history is as of ${fz.snapshot_as_of}, the snapshot is as of ${asOf}`);

const DAY = 86_400_000;
const asOfT = Date.parse(`${asOf}T00:00:00Z`);
const dstr = (t: number): string => new Date(t).toISOString().slice(0, 10);

interface Series { days: string[]; vals: number[] }
function seriesOf(slug: string): Series | null {
  const raw = fz.series[slug];
  return raw && raw.length ? { days: raw.map((r) => r[0]), vals: raw.map((r) => r[1]) } : null;
}

/** Last point with date <= target date string, or null. */
function valAt(s: Series, target: string): { date: string; val: number } | null {
  let lo = 0; let hi = s.days.length - 1; let ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (s.days[mid]! <= target) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans < 0 ? null : { date: s.days[ans]!, val: s.vals[ans]! };
}

function dd180For(slug: string): number | null {
  const s = seriesOf(slug);
  if (!s) return null;
  const t0 = valAt(s, asOf);
  if (!t0 || t0.date < dstr(asOfT - 4 * DAY) || !(t0.val > 0)) return null;
  const pts: number[] = [];
  for (let i = 0; i < s.days.length; i++) {
    const d = s.days[i]!;
    if (d > asOf) break;
    const t = Date.parse(`${d}T00:00:00Z`);
    if (t > asOfT - 180 * DAY) pts.push(s.vals[i]!);
  }
  if (pts.length < 10) return null;
  const peak = Math.max(...pts);
  return peak > 0 ? t0.val / peak - 1 : null;
}

const values: Record<string, number | null> = {};
for (const p of snap.protocols) values[p.slug] = dd180For(p.slug);

const dated = snap.protocols.filter((p) => ageDaysApprox(asOf, p.listed_at) !== null);
const covered = dated.filter((p) => values[p.slug] !== null).length;
console.log(`snapshot: ${snap.protocols.length} protocols as of ${asOf}; frozen series ok ${fz.n_ok}/${fz.n_slugs}`);
console.log(`dated peers: ${dated.length}; dd180 non-null among them: ${covered} (V9 expects 645 dated / 633 covered)`);
if (dated.length !== 645 || covered !== 633) {
  console.error('COVERAGE MISMATCH — not writing history.json');
  process.exit(1);
}
writeFileSync(new URL('./history.json', import.meta.url), JSON.stringify({ as_of: asOf, fetched_at: fz.fetched_at, source: fz.source, values }) + '\n');
console.log('wrote history.json');
