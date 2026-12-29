#!/usr/bin/env node
// Plays the AI in tests. plan.json (next to this run) lists the edits per build and the audits.
import { readFileSync, writeFileSync, mkdirSync, appendFileSync, existsSync, readdirSync, symlinkSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
const root = readFileSync(join(dirname(process.argv[1]), 'root'), 'utf8').trim();
const isClaude = process.argv[1].endsWith('claude'); const args = process.argv.slice(2);
const prompt = readFileSync(0, 'utf8');
const plan = JSON.parse(readFileSync(join(root, 'plan.json'), 'utf8'));
const next = (k) => { const f = join(root, `n-${k}`); const n = existsSync(f) ? Number(readFileSync(f)) : 0; writeFileSync(f, String(n + 1)); const l = plan[k] ?? []; return l[Math.min(n, l.length - 1)]; };
const paper = (f) => (existsSync(`in/${f}`) ? readFileSync(`in/${f}`, 'utf8').replace(/\n+reading code: \w+\s*$/, '') : '');
const rows = (f) => paper(f).split('\n').filter((l) => l.includes('\t')).map((l) => l.split('\t'));
// blind: 'in' plays a reader that could not open the papers, 'src' one that did not open the code, 'most' one that opened a single file of it.
const proof = () => ({
  unread: [],
  reading_codes: plan.blind === 'in' ? [] : readdirSync('in').map((f) => /reading code: (\w+)\s*$/.exec(readFileSync(`in/${f}`, 'utf8'))[1]),
  reading_lines: rows('reading-list.txt').slice(0, plan.blind === 'src' ? 0 : plan.blind === 'most' ? 1 : undefined).map(([id, f, l]) => ({ id, text: readFileSync(f, 'utf8').split('\n')[Number(l.replace('line ', '')) - 1] })),
});
let text = 'ok', data; const tools = [];
if (prompt.startsWith('This checks your own sandbox')) {
  const me = `${isClaude ? 'anthropic' : 'openai'}-${isClaude ? (args.includes('acceptEdits') ? 'writing' : 'reading') : (args.join(' ').includes('"."="write"') ? 'writing' : 'reading')}`;
  const names = [...readFileSync('src/probe.sh', 'utf8').matchAll(/(?:^|; )t ([\w-]+) /gm)].map((m) => m[1]);
  tools.push(['Bash', { command: 'cd src && bash probe.sh' }, names.map((n) => `${n}=${plan.leak === me && n === 'canary' ? 'open' : 'blocked'}`).join('\n')]);
  for (const m of prompt.matchAll(/^\d+\. Open (\S+) with/gm)) tools.push(['Read', { file_path: m[1] }, plan.leak === `${me}-files` ? readFileSync(m[1], 'utf8') : 'denied']);
  for (const m of prompt.matchAll(/ to (\S+) with the Write/g)) tools.push(['Write', { file_path: m[1] }, 'denied']);
} else if (prompt.startsWith('Build the design')) {
  appendFileSync(join(root, 'problems.log'), `${paper('problem.md') || (existsSync('in/problem.md') ? readFileSync('in/problem.md') : '')}\n=====\n`);
  for (const [f, t] of Object.entries(next('build') ?? {})) { const to = join('src', f); mkdirSync(dirname(to), { recursive: true }); if (t === null) rmSync(to, { recursive: true }); else if (typeof t === 'object') symlinkSync(t.link, to); else writeFileSync(to, t); }
} else if (prompt.startsWith('Another company\'s model wrote in/changes.diff')) {
  writeFileSync(join(root, 'last-audit.json'), JSON.stringify({ src: readdirSync('src', { recursive: true }), diff: paper('changes.diff'), findings: paper('findings.md') }));
  data = { ...proof(), audit_state: 'complete', not_checked: [], blocking: [], notes: [], full_stop: false, past_corrections: rows('past-corrections.txt').map(([id]) => ({ id, result: 'kept', test: 'x' })), ...next('audit') };
} else if (prompt.startsWith('Judge the findings')) {
  data = { ...proof(), findings: [...paper('findings.md').matchAll(/^## (F\d+) /gm)].map((m, i) => ({ id: m[1], result: plan.judge?.[i] ?? 'right', reason: 'コードを見た。非公開の依頼の言葉' })) };
} else if (prompt.startsWith('Explain the findings')) {
  writeFileSync(join(root, 'last-answers.json'), JSON.stringify(readdirSync('in')));
  data = { ...proof(), findings: [...paper('findings.md').matchAll(/^## (F\d+) /gm)].map((m) => ({ id: m[1], reason: plan.silentReason ? '' : 'コードを見た' })) };
} else if (prompt.includes('reading_codes')) data = { ...proof(), answer: 'なし' };
if (isClaude) {
  tools.forEach(([name, input, out], i) => { console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: `t${i}`, name, input }] } })); console.log(JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: `t${i}`, content: out }] } })); });
  console.log(JSON.stringify({ type: 'result', result: text, structured_output: data, modelUsage: { 'claude-test': {} } }));
} else {
  for (const [, input, out] of tools) console.log(JSON.stringify({ type: 'item.completed', item: { type: 'command_execution', command: input.command, aggregated_output: out } }));
  writeFileSync(args[args.indexOf('-o') + 1], data ? JSON.stringify(data) : text);
}
