// After the first version was sent: corrections, conversations and the question about the merge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setup, title } from './setup.mjs';
import { opt, make, ready, okay, offered, merged, talk, settings, problems, extra } from './helpers.mjs';
const say = (n) => [{ state: 'COMMENTED', body: `**Devin Review** found ${n} potential issue.` }], none = [{ state: 'COMMENTED', body: '' }];
const finding = (words, o = {}) => ({ path: 'server.mjs', body: `<!-- devin-review-comment {"kind":"bug"} -->\n${words}`, ...o });
const go = (f) => f.step('answer'); // as in the workflow when no question was shown
// The version that GitHub already holds may be pushed again: that sends nothing.
const refused = async (f, sha) => { const a = await go(f); assert.equal(a.go, 'false'); assert.equal(a.send, 'false'); const p = await f.step('push'); if (JSON.parse(readFileSync(join(f.arts, 'state.json'))).head !== sha) assert.equal(p.code, 1); assert.equal(f.pushed(), sha); };
const failed = async (f) => { const r = await ready(f); await okay(f, r); const s = await f.ship(); assert.equal(s.status, 'failed', s.err + s.why); assert.equal(s.settled, 'failed'); assert.deepEqual(talk(f), {}); return r; };
const good = async (f) => { const a = await go(f); assert.equal(a.go, 'true', a.err); assert.equal(a.send, 'true'); const s = await f.ship(); assert.equal(s.settled, 'good', s.err + s.why); return s; };
const noted = { 'docs/decisions/corrections.md': '# 過去の指摘\n\n## 見出し\n' };

test('corrections without a question', opt, async (t) => {
  await Promise.all([
    t.test('a right finding is fixed, sent, answered and closed; the merge still asks and shows the video', async () => {
      const f = setup({ build: [title('A'), title('B')], reviews: [say(1), none], threads: [[finding('Wrong')], [finding('Wrong', { old: true })]] }); const r = await failed(f);
      const n = await make(f); assert.equal(n.ask, 'false'); assert.equal(n.offer, ''); assert.equal(f.pushed(), r.sha); assert.match(problems(f), /Wrong/); assert.match(JSON.parse(readFileSync(join(f.root, 'last-audit.json'))).findings, /F1 server.mjs\nWrong/);
      assert.equal((await make(f)).sha, n.sha); assert.deepEqual(talk(f), {}); // the same step run again builds nothing new, and nothing is closed before the new version passed
      await good(f); assert.equal(f.pushed(), n.sha); const { T0 } = talk(f); assert.equal(T0.resolved, true); assert.equal(T0.replies.length, 1); assert.match(T0.replies[0], new RegExp(`対応しました[\\s\\S]*${n.sha}`));
      assert.equal((await f.step('settle')).status, 'good'); assert.equal(talk(f).T0.replies.length, 1);
      const o = await offered(f); assert.equal(o.sha, n.sha); assert.ok(existsSync(o.videos)); assert.match(o.files, /public\/index.html/); assert.match(o.fixed, /Wrong[\s\S]*正しい/); assert.equal(o.declined, 'なし');
      const m = await f.step('merge'); assert.equal(m.code, 1); assert.match(m.err, /own approval/); assert.equal((await go(f)).go, 'false');
      await merged(f); assert.equal((await f.step('merge')).status, 'merged');
    }),
    t.test('a finding that is unclear changes nothing and asks', async () => {
      const f = setup({ build: [title('A'), title('B')], reviews: [say(2)], threads: [[finding('One'), finding('Two')]], judge: ['right', 'unsure'] }); const r = await failed(f); const n = await make(f, 'stopped');
      assert.equal(n.sha, r.sha); assert.match(n.why, /コードを見た/); assert.equal(problems(f).split('=====').length, 2); await refused(f, r.sha); assert.deepEqual(talk(f), {});
      assert.equal((await f.answer(n)).send, 'false');
    }),
    t.test('a wrong finding is answered with the reason and closed, and the owner sees it', async () => {
      const f = setup({ build: [title('A'), title('B')], reviews: [say(2), none], threads: [[finding('One'), finding('Two')], [finding('One', { old: true }), finding('Two', { old: true })]], judge: ['right', 'wrong'] }); const r = await failed(f); const n = await make(f); assert.notEqual(n.sha, r.sha);
      assert.match(problems(f), /One/); assert.doesNotMatch(problems(f), /Two/); await good(f); const said = talk(f); assert.match(said.T0.replies.join(), /対応しました/); assert.match(said.T1.replies.join(), /直していません[\s\S]*コードを見た/); assert.ok(said.T0.resolved && said.T1.resolved);
      const o = await offered(f); assert.match(o.fixed, /One/); assert.doesNotMatch(o.fixed, /Two/); assert.match(o.declined, /Two[\s\S]*正しくない[\s\S]*非公開/); assert.doesNotMatch(JSON.stringify(said), /非公開/); assert.deepEqual(JSON.parse(readFileSync(join(f.root, 'last-answers.json'))).sort(), ['findings.md', 'reading-list.txt']);
      // Only wrong ones: nothing is built, and the same version goes on.
      const g = setup({ build: [title('A'), title('B')], reviews: [say(1)], threads: [[finding('One')]], judge: ['wrong'], silentReason: true }); const q = await failed(g); assert.equal((await make(g)).sha, q.sha); assert.equal(problems(g).split('=====').length, 2); await good(g);
      assert.equal(g.pushed(), q.sha); assert.match(talk(g).T0.replies.join(), /理由: 設計の判断/); assert.match((await offered(g)).declined, /One/);
      // Asked to change something without a conversation: nothing to close, so the owner is asked.
      const h = setup({ build: [title('A')], reviews: [['CHANGES_REQUESTED']], judge: ['wrong'] }); await failed(h); await make(h, 'stopped');
    }),
    t.test('a conversation of a person stops the run and stays open', async () => {
      const f = setup({ build: [title('A')], threads: [[finding('ここは？', { by: 'someone' })]] }); await okay(f, await ready(f)); const s = await f.ship(); assert.equal(s.settled, 'stopped'); assert.match((await make(f, 'stopped')).why, /someone/); assert.deepEqual(talk(f), {}); assert.equal((await f.step('merge')).code, 1);
    }),
    t.test('a reply of a person to a finding, also beside a failed check, stops before anything is corrected', async () => {
      await Promise.all([{}, { checks: [['failure']] }].map(async (o) => {
        const f = setup({ build: [title('A'), title('B')], reviews: [say(1)], threads: [[finding('One', { reply: 'someone' })]], ...o }); const r = await ready(f); await okay(f, r); const s = await f.ship(); assert.equal(s.status, 'stopped', s.why); assert.match(s.why, /someone/);
        assert.equal((await make(f, 'stopped')).sha, r.sha); assert.equal(problems(f).split('=====').length, 2); assert.deepEqual(talk(f), {});
      }));
      // The person wrote after the finding was corrected and before the conversation was closed.
      const g = setup({ build: [title('A'), title('B')], reviews: [say(1), none], threads: [[finding('One')], [finding('One', { old: true, reply: 'someone' })]] }); await failed(g); await make(g); await go(g); assert.equal((await g.ship()).settled, 'stopped'); assert.deepEqual(talk(g), {});
    }),
    t.test('a corrected finding is audited again in every later version', async () => {
      const f = setup({ build: [title('A'), { ...title('B'), ...settings }, { ...title('C'), 'AGENTS.md': null, ...noted }], reviews: [say(1), none], threads: [[finding('One')], [finding('One', { old: true })]] }); const r = await failed(f);
      const n = await make(f, 'ready'); await f.answer(n, 'reject', '設定は変えないで'); await refused(f, r.sha); await make(f); assert.match(JSON.parse(readFileSync(join(f.root, 'last-audit.json'))).findings, /F1 server.mjs\nOne/); await good(f); assert.match(talk(f).T0.replies.join(), /対応しました/);
    }),
    t.test('an answer that did not arrive stops the step, and nothing is built or offered until it did', async () => {
      const f = setup({ build: [title('A'), title('B')], reviews: [say(1)], threads: [[finding('One')]], judge: ['wrong'], talkFails: true }); await failed(f); await make(f); await go(f); assert.equal((await f.ship()).code, 1); assert.match((await f.step('round')).err, /settle did not finish/);
      writeFileSync(join(f.root, 'speaks'), ''); assert.equal((await f.step('settle')).status, 'good'); assert.equal((await f.step('round')).status, 'again'); await offered(f); assert.equal(talk(f).T0.replies.length, 1);
    }),
    t.test('"fix it" by the owner, at a stop or at the merge, corrects the same pull request', async () => {
      const f = setup({ build: [title('A'), { ...title('B'), ...noted }], reviews: [say(1), none], threads: [[finding('One')], [finding('One', { old: true })]], judge: ['unsure'] }); const r = await failed(f);
      await f.answer(await make(f, 'stopped'), 'reject', 'Bにして'); await make(f); assert.equal(f.pushed(), r.sha); await good(f); await offered(f);
      // At the merge. Only tests changed since the owner looked: no second video.
      const g = setup({ build: [title('A'), { 'tests/unit/more.test.mjs': extra('追加'), ...noted }] }); const v = await ready(g); await good(g); const o = await offered(g); assert.ok(existsSync(o.videos));
      assert.equal((await g.answer(o, 'reject', 'テストを足して')).go, 'false'); assert.equal((await g.step('round')).status, 'again'); assert.equal((await g.step('merge')).code, 1); const n = await make(g); assert.notEqual(n.sha, v.sha); assert.equal((await g.answer(o)).code, 1); await good(g);
      const p = await offered(g); assert.equal(p.videos, 'なし'); assert.match(p.since_seen, /more.test/); assert.doesNotMatch(p.since_seen, /index.html/); await merged(g); assert.equal((await g.step('merge')).status, 'merged');
    }),
    t.test('"no" without words ends the run without a merge', async () => {
      const f = setup({ build: [title('A')] }); await ready(f); await good(f); const a = await f.answer(await offered(f), 'reject'); assert.equal(a.go, 'false', a.err); const e = await f.step('round'); assert.equal(e.status, 'over'); assert.match(e.why, /マージせずに/); assert.match(e.url, /pr\/7/);
      assert.equal((await f.step('merge')).code, 1); assert.equal(JSON.parse(readFileSync(join(f.root, 'pr.json'))).state, 'OPEN');
    }),
    t.test('a sensitive change is sent and named at the merge; changed check settings ask', async () => {
      const red = { build: [title('A'), title('B')], checks: [['failure'], ['success']] };
      const f = setup({ ...red, audit: [{}, { full_stop: true }] }); await failed(f); await make(f); await good(f); assert.equal((await offered(f)).full_stop, true);
      const g = setup({ ...red, build: [title('A'), { '.github/workflows/validate.yml': 'on: push\n' }] }); const r = await failed(g); const n = await make(g, 'ready'); assert.equal(n.ask, 'true'); assert.match(n.why, /確認なしでは送りません.*validate.yml/); await refused(g, r.sha);
    }),
    t.test('the number of corrections sent without a question is limited, and an OK starts it anew', async () => {
      const red = (name) => [{ name, conclusion: 'failure' }]; const f = setup({ build: ['A', 'B', 'C'].map(title), checks: [red('a'), red('b'), ['success']], cfg: { maxAutoFixes: 1 } }); await failed(f);
      const n = await make(f); await go(f); assert.equal((await f.ship()).status, 'failed'); const m = await make(f, 'ready'); assert.match(m.why, /使い切りました/); await refused(f, n.sha); await okay(f, m); assert.equal((await f.ship()).settled, 'good');
    }),
    t.test('the same finding again, or one that cannot be read, stops', async () => {
      const f = setup({ build: [title('A'), title('B')], reviews: [say(1)], threads: [[finding('One')], [finding('One', { old: true }), finding('One', { id: 'new' })]] }); await failed(f);
      const n = await make(f, 'sending'); await go(f); assert.equal((await f.ship()).status, 'failed'); assert.match((await make(f, 'stopped')).why, /same cause/); await refused(f, n.sha);
      const g = setup({ build: [title('A')], reviews: [say(1)] }); await okay(g, await ready(g)); assert.equal((await g.ship()).status, 'stopped');
    }),
    t.test('Devin is asked once for every corrected version, and never for the first one', async () => {
      const red = (name) => [{ name, conclusion: 'failure' }], asked = (f) => (existsSync(join(f.root, 'comments.log')) ? readFileSync(join(f.root, 'comments.log'), 'utf8') : '');
      const f = setup({ build: ['A', 'B', 'C'].map(title), checks: [red('a'), red('b'), ['success']], reviewsOnlyWhenAsked: true }); await failed(f); assert.equal((await f.step('pr')).code, 0); assert.equal(asked(f), '');
      const n = await make(f, 'sending'); await go(f); assert.equal((await f.ship()).status, 'failed'); assert.equal((await f.step('pr')).code, 0); assert.equal(asked(f), `${n.sha} /devin review\n`);
      const m = await make(f, 'sending'); await go(f); assert.equal((await f.ship()).settled, 'good'); assert.equal(asked(f), `${n.sha} /devin review\n${m.sha} /devin review\n`);
      // Already begun: no second review. A question that did not arrive stops the step and is sent when it runs again.
      const g = setup({ build: ['A', 'B'].map(title), checks: [red('a'), ['success']], devinBegan: true }); await failed(g); await make(g, 'sending'); await go(g); assert.equal((await g.ship()).settled, 'good'); assert.equal(asked(g), '');
      const h = setup({ build: ['A', 'B'].map(title), checks: [red('a'), ['success']], commentFails: true }); await failed(h); const o = await make(h, 'sending'); await go(h); assert.equal((await h.ship()).code, 1); writeFileSync(join(h.root, 'speaks'), ''); assert.equal((await h.ship()).settled, 'good'); assert.equal(asked(h), `${o.sha} /devin review\n`);
    }),
  ]);
});
