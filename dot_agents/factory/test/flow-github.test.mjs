// Runs the real program with a played AI and a played GitHub. Tests, E2E, recording and the box are real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setup, title, html, unit } from './setup.mjs';
import { opt, start, make, ready, okay, offered, merged, settings, problems, history, extra, past, one } from './helpers.mjs';

test('flow on GitHub', opt, async (t) => {
  await Promise.all([
    t.test('without automatic sending a fix after a failed check stays on this Mac until the OK for that version', async () => {
      const cfg = { maxAutoFixes: 0 };
      const red = [{ name: 'b', conclusion: 'failure' }], more = (n) => ({ [`tests/unit/more${n}.test.mjs`]: extra(`追加${n}`) });
      const f = setup({ build: [title('E'), more(1), more(2)], checks: [['failure'], red, ['success']], cfg });
      const g = setup({ cfg, build: [title('E'), title('F')], checks: [['failure'], ['success']] });
      await Promise.all([[f, true], [g, false]].map(async ([x, twice]) => {
        const r = await ready(x); writeFileSync(join(x.co, 'mine.txt'), 'the owner works here'); const at = x.g('rev-parse', 'HEAD');
        await okay(x, r); const s = await x.ship(); assert.equal(s.status, 'failed', s.err); assert.equal(s.round.status, 'again');
        let n = await make(x, 'ready'), sent = [r.sha]; assert.notEqual(n.sha, r.sha); assert.equal(x.pushed(), r.sha); assert.ok(existsSync(n.videos)); // nobody saw the first version
        for (const step of ['push', 'merge']) assert.equal((await x.step(step)).code, 1); assert.equal(x.pushed(), r.sha);
        // The owner saw that one, so a version with the same app content comes without a video.
        if (twice) { await okay(x, n); assert.equal((await x.ship()).status, 'failed'); sent.unshift(n.sha); n = await make(x, 'ready'); assert.equal(n.videos, 'なし'); assert.match(n.why, /動画は省きました/); assert.equal(x.pushed(), sent[0]); }
        await okay(x, n); const u = await x.ship(); assert.equal(u.settled, 'good', u.err + u.why); assert.equal(x.pushed(), n.sha);
        assert.deepEqual(history(x, n.sha), [n.sha, ...sent]); const { body } = JSON.parse(readFileSync(join(x.root, 'pr.json'))); assert.match(body, new RegExp(n.sha)); assert.doesNotMatch(body, new RegExp(r.sha));
        assert.equal(x.g('rev-parse', 'HEAD'), at); assert.equal(readFileSync(join(x.co, 'mine.txt'), 'utf8'), 'the owner works here');
      }));
    }),
    t.test('rejected tries never reach GitHub', async () => {
      const f = setup({ build: [{ ...title('A'), ...settings, 'secret-try.txt': 'x' }, { ...title('B'), 'secret-try.txt': null, 'docs/decisions/corrections.md': '# 過去の指摘\n\n## 見出し\n' }] }); const r = await ready(f, 'ready');
      f.g('commit', '--allow-empty', '-qm', 'mine'); await f.answer(r, 'reject', '余分なファイルを消して'); const n = await make(f, 'ready'); await okay(f, n); assert.equal((await f.step('push')).code, 0);
      assert.deepEqual(history(f, f.pushed()), [n.sha]); assert.equal(f.g('log', '--format=%H', f.pushed(), '--', 'secret-try.txt'), '');
    }),
    t.test('unreadable GitHub, a moved PR and a skipped check all stop', async () => {
      await Promise.all([{ unreadable: true }, { checks: [['skipped']] }, { checks: [[]] }, { checks: [['success', { name: 'other', conclusion: 'cancelled' }]] }, { reviews: [['DISMISSED']] }].map(async (p) => {
        const f = setup({ build: [title('G')], ...p }); const r = await ready(f); await okay(f, r); const s = await f.ship();
        assert.equal(s.status, 'stopped', JSON.stringify(p)); assert.equal((await f.step('merge')).code, 1); assert.equal(s.round.status, 'again');
        const w = await make(f, 'stopped'); assert.match(w.why, /GitHubのチェックで止まりました/); assert.equal(w.sha, r.sha); assert.match(w.question, /この版は送り直しません。.*直した版をもう一度聞かずに送る/);
        const a = await f.answer(w); assert.equal(a.go, 'true'); assert.equal(a.send, 'false'); const log = () => readFileSync(join(f.root, 'gh.log'), 'utf8').split('\n').filter((l) => /^pr (create|edit|merge)/.test(l)).length; const n = log();
        for (const step of ['push', 'pr']) assert.match((await f.step(step)).err, /was not allowed/); assert.equal(log(), n); assert.equal((await f.step('checks')).status, 'stopped');
      }));
    }),
    t.test('a pull request that holds another version is not touched', async () => {
      const f = setup({ build: [title('G')], movedHead: true }); await okay(f, await ready(f)); const s = await f.ship(); assert.equal(s.code, 1); assert.match(s.err, /holds another version/);
      assert.doesNotMatch(readFileSync(join(f.root, 'gh.log'), 'utf8'), /^pr edit/m); assert.equal((await f.step('merge')).code, 1);
    }),
    t.test('right before sending the address, private and main are asked again', async () => {
      const at = (f, ...a) => execFileSync('git', ['--git-dir', join(f.root, 'origin.git'), ...a], { encoding: 'utf8' }).trim();
      const replan = (f, o) => { const p = join(f.root, 'plan.json'); writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p)), ...o })); };
      const moveMain = (f) => { const c = f.g('commit-tree', `${f.g('rev-parse', 'origin/main')}^{tree}`, '-p', 'origin/main', '-m', 'someone else'); f.g('push', '-q', join(f.root, 'origin.git'), `${c}:refs/heads/main`); };
      const cases = [
        [(f) => replan(f, { repository: { private: false } }), /not private/], [(f) => replan(f, { repository: { name: 'someone/else' } }), /another repository/], [(f) => replan(f, { repository: { archived: true } }), /archived/],
        [moveMain, /main on GitHub is another version/], [(f) => f.g('config', 'url.https://github.com/someone/.pushInsteadOf', 'https://github.com/example/'), /somewhere else/], [(f) => f.g('config', 'remote.origin.pushurl', 'https://github.com/someone/else.git'), /somewhere else/],
      ];
      await Promise.all(cases.map(async ([change, why]) => { const f = setup({ build: [title('G')] }); await okay(f, await ready(f)); change(f); const p = await f.step('push'); assert.equal(p.code, 1, String(why)); assert.match(p.err, why); assert.equal(f.pushed(), ''); }));
      // The same again before the pull request and before the merge, and tags stay here.
      const f = setup({ build: [title('G')] }); const r = await ready(f); f.g('config', 'push.followTags', 'true'); f.g('tag', '-am', 'x', 'mine', 'origin/main'); await okay(f, r); assert.equal((await f.step('push')).code, 0); assert.equal(at(f, 'tag'), '');
      replan(f, { repository: { private: false } }); assert.match((await f.step('pr')).err, /not private/); assert.ok(!existsSync(join(f.root, 'pr.json'))); replan(f, { repository: {} });
      const s = await f.ship(); assert.equal(s.settled, 'good', s.err); await merged(f); moveMain(f); assert.match((await f.step('merge')).err, /main on GitHub is another version/);
      const late = setup({ build: [title('G')] }); moveMain(late); assert.match((await late.step('preflight')).err, /fetch and start again/);
    }),
    t.test('the text on GitHub is the short one that the owner saw', async () => {
      const f = setup({ build: [title('G')], request: '見出しを変える。鍵は token-FAKE-123' }); const r = await ready(f); await okay(f, r); await f.ship();
      const p = JSON.parse(readFileSync(join(f.root, 'pr.json'))); assert.equal(`${p.title}\n\n${p.body}`, r.pr_text); assert.doesNotMatch(r.pr_text, /FAKE|鍵|なし/); assert.match(r.to, /example\/practice の work → main\([0-9a-f]{40}\)/);
    }),
    t.test('Devin asking for changes is a failure even without a comment', async () => {
      const f = setup({ build: [title('G'), title('H')], reviews: [['CHANGES_REQUESTED', 'COMMENTED'], ['APPROVED']] }); await okay(f, await ready(f)); const s = await f.ship(); assert.equal(s.status, 'failed', s.why);
      assert.equal((await make(f)).ask, 'false'); assert.equal((await f.ship()).settled, 'good');
    }),
    t.test('a sensitive change is named at the merge even when a later audit forgets it', async () => {
      const f = setup({ build: [title('H'), title('I')], audit: [{ full_stop: true, blocking: [{ file: 'a', kind: 'security', problem: 'x' }] }, {}] }); const r = await ready(f); assert.equal(r.full_stop, true);
      await okay(f, r); await f.ship(); assert.equal((await offered(f)).full_stop, true); assert.equal((await f.step('merge')).code, 1); assert.equal((await f.step('merge', { DECISION: 'approve' })).code, 1);
      await merged(f); assert.equal((await f.step('merge')).code, 0);
    }),
    t.test('a merge is reported as what GitHub says afterwards', async () => {
      const on = async (p) => { const f = setup({ build: [title('H')], ...p }); await okay(f, await ready(f)); await f.ship(); await merged(f); return f; };
      const [a, b, c] = await Promise.all([on({ mergeErrors: true }), on({ mergeRefused: true }), on({ silentAfterMerge: true })]);
      assert.equal((await a.step('merge')).status, 'merged');
      const n = await b.step('merge'); assert.equal(n.code, 1); assert.match(n.err, /not merged/);
      const u = await c.step('merge'); assert.equal(u.code, 1); assert.match(u.err, /結果を確かめられていません/); assert.doesNotMatch(u.err, /not merged/);
      writeFileSync(join(c.root, 'speaks'), ''); assert.equal((await c.step('merge')).status, 'merged');
      assert.equal(readFileSync(join(c.root, 'gh.log'), 'utf8').split('\n').filter((l) => l.startsWith('pr merge')).length, 1);
      // The owner merged this version by hand on GitHub: nothing is sent again.
      const d = await on({}), pr = join(d.root, 'pr.json'); writeFileSync(pr, JSON.stringify({ ...JSON.parse(readFileSync(pr)), state: 'MERGED' })); assert.equal((await d.step('merge')).status, 'merged'); assert.doesNotMatch(readFileSync(join(d.root, 'gh.log'), 'utf8'), /^pr merge/m);
    }),
    t.test('what GitHub would not merge is not offered', async () => {
      await Promise.all([['CONFLICTING', 'DIRTY'], ['MERGEABLE', 'BLOCKED'], ['MERGEABLE', 'BEHIND'], ['UNKNOWN', 'UNKNOWN']].map(async ([mergeable, mergeStateStatus]) => {
        const f = setup({ build: [title('G')], merge: [{ mergeable, mergeStateStatus }], cfg: { pollSec: 0.05 } }); await okay(f, await ready(f)); const s = await f.ship(); assert.equal(s.status, 'good'); assert.equal(s.settled, 'stopped', mergeStateStatus);
        const w = await make(f, 'stopped'); assert.match(w.why, /まだマージできません/); assert.equal((await f.step('merge')).code, 1);
        const p = join(f.root, 'plan.json'); writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p)), merge: [{}] })); assert.equal((await f.answer(w)).send, 'false'); assert.equal((await f.step('checks')).status, 'good'); assert.equal((await f.step('settle')).status, 'good'); await offered(f);
      }));
    }),
  ]);
});
