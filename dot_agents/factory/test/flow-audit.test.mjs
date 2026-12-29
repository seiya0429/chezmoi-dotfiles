// Runs the real program with a played AI and a played GitHub. Tests, E2E, recording and the box are real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setup, title, html, unit } from './setup.mjs';
import { opt, start, make, ready, okay, settings, problems, history, extra, past, one } from './helpers.mjs';

test('flow of the checks', opt, async (t) => {
  await Promise.all([
    t.test('a removed test stops until the owner allows that one', async () => {
      const f = setup({ build: [{ 'tests/unit/server.test.mjs': unit.replace('ページを返す', '別の名前') }, title('A')] }); await start(f); const r = await make(f, 'stopped');
      assert.match(problems(f), /gone or renamed/); assert.match(r.removed_tests, /ページを返す/); assert.equal((await f.answer(r)).go, 'false');
      const n = await make(f); assert.match(n.removed_tests, /ページを返す/);
    }),
    t.test('an E2E list that cannot be read is an error, not a removed test', async () => {
      const f = setup({ build: [{ ...title('A'), 'tests/new.e2e.ts': 'import "./nowhere.mjs";' }, title('B')] }); await start(f); const r = await make(f, 'stopped'); assert.match(r.why, /could not be read/); assert.equal(r.removed_tests, 'なし'); assert.doesNotMatch(r.question, /消すこと/); assert.match(problems(f), /could not be read/);
    }),
    t.test('a test file without a test is no pass', async () => {
      const f = setup({ build: [{ ...title('A'), 'tests/unit/empty.test.mjs': '' }, { 'tests/unit/empty.test.mjs': extra('中身がある'), 'tests/other.test.mjs': extra('動かない') }, { 'tests/other.test.mjs': null }] }); await ready(f);
      assert.match(problems(f), /holds no test: tests\/unit\/empty/); assert.match(problems(f), /never runs: tests\/other/);
    }),
    t.test('starting tests that cannot be read stop the run', async () => {
      const f = setup({ build: [title('A')], base: { 'tests/unit/server.test.mjs': 'throw new Error("x")' } }); await start(f); const r = await make(f, 'stopped'); assert.match(r.why, /元のテスト/);
      const g = setup({ build: [title('A')], base: { 'tests/todo.e2e.ts': 'throw new Error("x")' } }); await start(g); assert.match((await make(g, 'stopped')).why, /元のテスト/);
    }),
    t.test('the owner\'s correction must be recorded', async () => {
      const f = setup({ build: [{ ...title('J'), ...settings }, title('K'), { ...title('K'), 'docs/decisions/corrections.md': '# 過去の指摘\n\n## 見出し\n' }] }); const r0 = await ready(f, 'ready');
      await f.answer(r0, 'reject'); assert.match((await make(f, 'stopped')).why, /書かれていません/);
      const s = JSON.parse(readFileSync(join(f.arts, 'state.json'))).offer; await f.answer({ offer: s.id, sha: s.version }, 'reject', '見出しはKにして'); await make(f, 'ready');
      assert.match(problems(f), /not recorded/); assert.match(readFileSync(join(f.arts, 'corrections.jsonl'), 'utf8'), /見出しはK/);
    }),
    t.test('nothing in the change is hidden from the audit', async () => {
      const f = setup({ build: [{ '.gitattributes': 'hidden.mjs export-ignore\nhidden.mjs -diff\n', 'hidden.mjs': 'export const secretChange = 1;\n' }] }); const r = await ready(f, 'ready');
      const a = JSON.parse(readFileSync(join(f.root, 'last-audit.json'))); assert.ok(a.src.includes('hidden.mjs')); assert.match(a.diff, /secretChange/); assert.match(r.guarded, /gitattributes/);
    }),
    ...['in', 'src', 'most'].map((blind) => t.test(`an audit or design review that could not read stops: ${blind}`, async () => {
      const replan = (f, o) => { const p = join(f.root, 'plan.json'); writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p)), ...o })); };
      const f = setup({ build: [title('N')], blind }); assert.equal((await f.step('preflight')).code, 0);
      const d = await f.step('design'); assert.equal(d.code, 1); assert.match(d.err, /not really done/); assert.ok(!existsSync(join(f.arts, 'design.md')));
      replan(f, { blind: '' }); await f.answer(await f.step('design')); replan(f, { blind });
      const r = await make(f, 'stopped'); assert.match(r.why, /監査ができていません/); assert.equal((await f.step('push')).code, 1); assert.equal(f.pushed(), '');
    })),
    ...[{ unread: ['src/x: Operation not permitted'] }, { audit_state: 'partial' }, { not_checked: ['server.mjs'] }, { notes: ['E2Eの監査は未実施です。'] }, one('could-not-judge'), { past_corrections: [] }].map((audit) => t.test(`an audit with a gap is no audit: ${JSON.stringify(audit)}`, async () => {
      const g = setup({ build: [title('N')], base: past, audit: [audit] }); await start(g); assert.match((await make(g, 'stopped')).why, /監査ができていません/);
    })),
    t.test('a past correction that is broken or removed is a fault, whatever the verdict', async () => {
      const g = setup({ build: [title('N'), title('O')], base: past, audit: [one('broken'), {}] }), h = setup({ build: [{ 'docs/decisions/corrections.md': '# 過去の指摘\n\n## 二つ目\n' }, { ...past, ...title('P') }], base: past });
      await Promise.all([ready(g), ready(h)]); assert.match(problems(g), /二つ目」が守られていません/); assert.match(problems(h), /"一つ目" was removed/);
    }),
  ]);
});
