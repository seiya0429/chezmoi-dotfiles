// The first run on GitHub: only the heading, and the end after the checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setup, title, html } from './setup.mjs';
import { opt, start, make, ready, okay, extra, past } from './helpers.mjs';
const firstRun = { file: 'public/index.html' }, first = (p) => setup({ ...p, cfg: { firstRun } });
const sent = (f) => (existsSync(join(f.root, 'gh.log')) ? readFileSync(join(f.root, 'gh.log'), 'utf8') : '');

test('first run', opt, async (t) => {
  await Promise.all([
    ...['success', 'failure', 'cancelled'].map((c) => t.test(`push, PR and the checks, then the end: ${c}`, async () => {
      const f = first({ build: [title('やること')], checks: [[c]] }); const r = await ready(f); assert.match(r.pr_text, /^見出しを「やること」に変える\n\n見出し: 「ToDo」→「やること」/); assert.match(r.question, /マージしません/);
      await okay(f, r); const s = await f.ship(); assert.equal(s.code, 0, s.err); assert.equal(s.round.status, 'over', s.err); assert.equal((await f.step('answer')).go, 'false'); assert.equal(s.round.checks, { success: 'good', failure: 'failed', cancelled: 'stopped' }[c]);
      assert.equal(f.pushed(), r.sha); const m = await f.step('merge'); assert.equal(m.code, 1); assert.match(m.err, /ends before the merge/); assert.doesNotMatch(sent(f), /^pr merge/m);
      assert.equal((await f.step('checks')).code, 0); // looking again is fine and sends nothing
      assert.equal(sent(f).split('\n').filter((l) => /^pr (create|edit)/.test(l)).length, 1);
    })),
    ...Object.entries({ test: { 'tests/unit/x.test.mjs': extra('x') }, check: { '.github/workflows/validate.yml': 'on: push\n' }, document: past, script: { 'public/index.html': html.replace('<h1>ToDo</h1>', '<h1>A</h1>').replace('残り ${', 'のこり ${') }, server: { 'server.mjs': 'x' } }).map(([name, more]) => t.test(`any other change stops: ${name}`, async () => {
      const f = first({ build: [{ ...title('A'), ...more }, { ...title('B'), ...Object.fromEntries(Object.keys(more).filter((k) => k !== 'public/index.html').map((k) => [k, null])) }] }); await start(f); const r = await make(f, 'stopped'); assert.match(r.why, /heading/); assert.equal(r.videos, 'なし');
      const a = await f.answer(r); assert.equal(a.go, 'false'); assert.equal(a.send, 'false'); assert.equal((await f.step('push')).code, 1); assert.equal(f.pushed(), ''); assert.equal(sent(f), '');
    })),
    t.test('a try after a stop starts clean, and a correction needs no new file', async () => {
      const f = first({ build: [{ ...title('A'), 'x.txt': 'x' }, { ...title('B'), 'y.txt': 'y' }, title('C')] }); await start(f); const r = await make(f, 'stopped'); await f.answer(r); const n = await make(f, 'stopped'); assert.match(n.files, /y\.txt/); assert.doesNotMatch(n.files, /x\.txt/);
      await f.answer(n, 'reject', 'Cにして'); const c = await make(f); assert.equal(c.files, 'M\tpublic/index.html'); assert.match(c.pr_text, /「C」/); assert.equal((await f.answer(n)).code, 1); await okay(f, c); assert.equal((await f.step('push')).code, 0); assert.equal(f.pushed(), c.sha);
    }),
    t.test('a main without the app stops at the start', async () => { const f = setup({ build: [title('A')], base: { 'public/index.html': null }, cfg: { firstRun } }); assert.match((await f.step('preflight')).err, /does not hold public\/index.html/); }),
  ]);
});
