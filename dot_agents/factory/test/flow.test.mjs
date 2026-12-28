// Runs the real program with a played AI and a played GitHub. Tests, E2E, recording and the box are real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setup, title, html, unit } from './setup.mjs';
import { opt, start, make, ready, okay, offered, merged, settings, problems, history, extra, past, one } from './helpers.mjs';

test('flow', opt, async (t) => {
  await Promise.all([
    t.test('whole way; no question between the design and the merge, and no merge without the OK', async () => {
      const f = setup({ build: [title('A')] }); await start(f);
      for (const s of ['push', 'pr', 'checks', 'settle', 'merge']) assert.equal((await f.step(s)).code, 1, s);
      const r = await make(f); assert.equal(r.ask, 'false'); assert.equal(r.offer, '');
      assert.equal(r.videos.split('\n').length, 1); assert.ok(existsSync(r.videos)); assert.equal(f.pushed(), '');
      for (const s of ['pr', 'checks', 'settle', 'merge']) assert.equal((await f.step(s)).code, 1, s);
      assert.equal(f.pushed(), ''); assert.ok(!existsSync(join(f.root, 'gh.log')));
      await okay(f, r); const s = await f.ship(); assert.equal(s.settled, 'good', s.err + s.why); assert.equal(s.round.status, 'again'); assert.equal(f.pushed(), r.sha);
      assert.match(JSON.parse(readFileSync(join(f.root, 'pr.json'))).body, new RegExp(r.sha));
      assert.match(f.g('log', '-1', '--format=%ae %ce', r.sha), /^\S+noreply\.github\.com \S+noreply\.github\.com$/);
      assert.match((await f.step('merge')).err, /own approval/); const o = await offered(f); assert.equal(o.ask, 'true'); assert.equal(o.sha, r.sha); assert.equal(o.videos, r.videos); assert.match(o.url, /pr\/7/); assert.match(o.question, /マージしていいですか/); assert.equal((await offered(f)).offer, o.offer);
      assert.equal((await f.answer({ ...o, sha: 'a'.repeat(40) })).code, 1); assert.match((await f.step('merge')).err, /own approval/); await merged(f); const m = await f.step('merge'); assert.equal(m.code, 0, m.err); assert.equal(m.status, 'merged');
    }),
    t.test('an OK counts only for the question and the version that were shown', async () => {
      const f = setup({ build: [{ ...title('A'), ...settings }, { ...title('B'), 'docs/decisions/corrections.md': '# 過去の指摘\n\n## 見出し\n' }] }); const r = await ready(f, 'ready'); assert.match(r.why, /AGENTS.md/); assert.match(r.question, /送り/); assert.equal((await f.step('push')).code, 1);
      f.g('commit', '--allow-empty', '-qm', 'later');
      assert.equal((await f.answer({ ...r, sha: f.g('rev-parse', 'HEAD') })).code, 1);
      assert.equal((await f.answer(r, 'reject', 'Bにして')).go, 'false');
      const n = await make(f, 'ready'); assert.notEqual(n.sha, r.sha);
      assert.equal((await f.answer(r)).code, 1); assert.equal((await f.answer({ ...n, sha: r.sha })).code, 1); assert.equal((await f.answer({ ...r, sha: n.sha })).code, 1);
      assert.equal((await f.step('push', { APPROVED_SHA: n.sha, DECISION: 'approve' })).code, 1); assert.equal(f.pushed(), '');
      await okay(f, n); await okay(f, n); assert.equal((await f.step('push')).code, 0); assert.equal(f.pushed(), n.sha);
    }),
    t.test('building needs the design that the owner approved', async () => {
      const f = setup({ build: [title('A')] }); await f.step('preflight'); const d = await f.step('design');
      assert.equal((await f.step('make')).code, 1); await f.answer(d); writeFileSync(join(f.arts, 'design.md'), 'something else'); assert.equal((await f.step('make')).code, 1);
    }),
    t.test('the same cause twice stops', async () => {
      const broken = { 'tests/unit/new.test.mjs': extra('壊れている', 'throw new Error("x");') };
      const f = setup({ build: [broken, title('B'), title('C')] }); await start(f); const r = await make(f, 'stopped');
      assert.match(r.why, /same cause/); assert.match(r.guarded, /A\ttests\/unit\/new/);
      assert.equal((await f.step('push')).code, 1); assert.equal(f.pushed(), '');
    }),
    t.test('one cause that comes back stops, also beside others', async () => {
      const b = (...l) => ({ blocking: l.map((file) => ({ file, kind: 'security', problem: file })) });
      const f = setup({ build: [title('B'), title('C'), title('D'), title('E')], audit: [b('a'), b('b'), b('a', 'c'), {}] }); await start(f); const r = await make(f, 'stopped');
      assert.match(r.why, /same cause came back \(audit:a\/security\)/);
    }),
    t.test('a failed E2E keeps its recording and is fixed', async () => {
      const f = setup({ build: [{ 'public/index.html': html.replace('残り ${', 'のこり ${') }, title('D')] }); const r = await ready(f);
      const dirs = readdirSync(join(f.arts, 'e2e')); assert.equal(dirs.length, 2);
      for (const d of dirs) assert.ok(readdirSync(join(f.arts, 'e2e', d)).some((n) => n.startsWith('watch-')), d); assert.ok(r.videos);
    }),
    t.test('an interrupted run keeps its recording', async () => {
      const f = setup({ build: [title('L'), title('M')] }); await start(f);
      const r = await f.step('make', { KILL_DURING_E2E: '1' }); assert.notEqual(r.code, 0);
      const again = await f.step('make'); assert.equal(again.status, 'sending', again.why);
      const cut = readdirSync(join(f.arts, 'e2e')).map((d) => readdirSync(join(f.arts, 'e2e', d))).filter((l) => l.includes('INTERRUPTED'));
      assert.equal(cut.length, 1); assert.ok(cut[0].some((n) => /webm$/.test(n)));
    }),
    t.test('changed settings, links and .npmrc are refused', async () => {
      const f = setup({ build: [{ '.npmrc': 'registry=https://example.invalid' }] }); await start(f); await make(f, 'stopped');
      const g = setup({ build: [{ ...title('A'), 'public/x.txt': { link: '/etc/hosts' } }] }); await start(g); assert.match((await make(g, 'stopped')).why, /links are not allowed: public\/x.txt/);
      writeFileSync(join(f.root, 'config.json'), readFileSync(join(f.root, 'config.json'), 'utf8').replace('"validate"', '"other"')); assert.equal((await f.step('make')).code, 1);
    }),
    t.test('a model that is not shut in stops the run before anything is built', async () => {
      await Promise.all(['anthropic-writing', 'anthropic-reading', 'openai-writing', 'openai-reading', 'anthropic-reading-files'].map(async (leak) => { const f = setup({ build: [title('A')], leak }); const p = await f.step('preflight'); assert.equal(p.code, 1, leak); assert.match(p.err, /not isolated/); assert.ok(!existsSync(join(f.arts, 'state.json'))); }));
    }),
  ]);
});
