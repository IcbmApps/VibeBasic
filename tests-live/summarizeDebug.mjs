// Sums up Debug-mode live results (tests-live/debugMode.live.ts) as Markdown tables: per setup (model, mode, Effort) and per case.
//   node tests-live/summarizeDebug.mjs tests-live/results/part7-*.jsonl
import { readFileSync } from 'node:fs';

const rows = process.argv.slice(2).flatMap(f => readFileSync(f, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l)));
if (!rows.length) { console.log('No results.'); process.exit(0); }
const setup = r => `${r.model} | ${r.mode ?? 'debug'} | ${r.effort}`;
const avg = (xs, d = 1) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(d) : '-');
const groups = new Map();
for (const r of rows) groups.set(setup(r), [...(groups.get(setup(r)) ?? []), r]);

console.log('| Model | Mode | Effort | Fixed | Requests (avg) | Probe rounds | Fix checks sent back | Seconds (avg) |');
console.log('|---|---|---|---|---|---|---|---|');
for (const [k, rs] of groups) {
  console.log(`| ${k} | ${rs.filter(r => r.fixed).length} of ${rs.length} | ${avg(rs.map(r => r.requests))} | ${rs.reduce((a, r) => a + (r.probeRounds ?? 0), 0)} | ${rs.reduce((a, r) => a + (r.verifyRounds ?? 0), 0)} | ${avg(rs.map(r => r.seconds), 0)} |`);
}
const cases = [...new Set(rows.map(r => r.case))];
console.log('\n| Case | ' + [...groups.keys()].map(k => k.replace(/ \| /g, ' ')).join(' | ') + ' |');
console.log('|---|' + [...groups.keys()].map(() => '---').join('|') + '|');
for (const c of cases) {
  console.log(`| ${c} | ${[...groups.values()].map(rs => { const x = rs.filter(r => r.case === c); return x.length ? `${x.filter(r => r.fixed).length}/${x.length}${x.some(r => r.probeRounds) ? ' P' : ''}${x.some(r => r.verifyRounds) ? ' V' : ''}` : '-'; }).join(' | ')} |`);
}
console.log('\nP: the AI probed first in a run; V: a fix check sent an unchanged answer back.');
