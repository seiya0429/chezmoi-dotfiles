import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { install, configProblem, isRepo, appChanged, guardedFiles, readTap, e2eProblems, judgeChecks, listTests, parseList, loadConfig, auditCause, readingProblem, linesProblem, auditGaps, cameBack, gone, testFileProblems, lockProblem, pastCorrections, reviewVerdict, publicText, heading, firstRunProblem, rewrites, askAnyway, findingGaps, findingText } from '../factory.mjs';
const [shared, own] = ['../config.json', 'practice.json'].map((f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))), cfg = { ...shared, ...own };
const run = (o) => ({ id: 1, name: 'validate', app: 'github-actions', status: 'completed', conclusion: 'success', ...o });
const devin = { reviewed: true, open: [] };

test('settings: blank checks, one vendor or a forbidden owner stop the run', () => {
  assert.equal(configProblem(cfg), '');
  for (const requiredChecks of [undefined, [], [{ name: ' ', app: 'x' }], [{ name: 'validate' }]]) assert.match(configProblem({ ...cfg, requiredChecks }), /required checks/);
  assert.match(configProblem({ ...cfg, reviewer: cfg.builder }), /different companies/);
  assert.match(configProblem({ ...cfg, repo: 'riseltd/x' }), /forbidden/);
});
test('settings: the repository comes from the file that stays on this Mac, and without it nothing starts', () => {
  const at = mkdtempSync(join(tmpdir(), 'factory-config-')), before = process.env.FACTORY_CONFIG; delete process.env.FACTORY_CONFIG;
  try {
    assert.equal(shared.repo, undefined); writeFileSync(join(at, 'config.json'), JSON.stringify(shared));
    assert.match(configProblem(loadConfig(at)), /no repository/);
    writeFileSync(join(at, 'config.local.json'), JSON.stringify(own)); assert.deepEqual(loadConfig(at), cfg); assert.equal(configProblem(loadConfig(at)), '');
    // Everything about one app is in the file of this Mac, and none of it can be left out.
    for (const k of Object.keys(own)) { assert.equal(shared[k], undefined, k); const { [k]: _, ...rest } = own; writeFileSync(join(at, 'config.local.json'), JSON.stringify(rest)); assert.notEqual(configProblem(loadConfig(at)), '', k); }
    for (const p of ['.github/', 'tests/', 'package.json', 'package-lock.json']) assert.match(configProblem({ ...cfg, guarded: own.guarded.filter((x) => x !== p) }), /guarded must/); assert.match(configProblem({ ...cfg, notApp: 'tests/' }), /notApp/); assert.equal(configProblem({ ...cfg, notApp: [] }), '');
    writeFileSync(join(at, 'config.local.json'), '{"repo":'); assert.throws(() => loadConfig(at), SyntaxError);
  } finally { rmSync(at, { recursive: true }); if (before !== undefined) process.env.FACTORY_CONFIG = before; }
});
test('only the registered repository matches', () => {
  assert.ok(isRepo('git@github.com:a/b.git', 'a/b'));
  for (const u of ['https://github.com/a/b-c', 'https://github.com/x/a/b', 'https://evil.test/github.com/a/b']) assert.ok(!isRepo(u, 'a/b'));
});
test('checks: good only when every required one passed for the right app', () => {
  const j = (runs, st = [], d = devin) => judgeChecks(cfg, runs, st, d).state;
  assert.equal(j([run()]), 'good');
  assert.equal(j([]), 'wait');
  assert.equal(j([run({ app: 'someone-else' })]), 'wait');
  assert.equal(j([run({ conclusion: 'skipped' })]), 'stopped');
  assert.equal(j([run({ conclusion: 'cancelled' })]), 'stopped');
  assert.equal(j([run(), run({ id: 2, conclusion: 'failure' })]), 'fix');
  assert.equal(j([run({ id: 2 }), run({ id: 1, conclusion: 'failure' })]), 'good');
  assert.equal(j([run(), run({ id: 3, name: 'other', conclusion: 'failure' })]), 'fix');
  assert.equal(j([run()], [{ context: 'x', state: 'failure' }]), 'fix');
  assert.equal(j([run()], [], { reviewed: false, open: [] }), 'wait');
  assert.equal(j([run()], [], { reviewed: true, open: [{ path: 'a', body: 'b' }] }), 'fix');
});
test('app content: unknown files count as the app', () => {
  assert.deepEqual(appChanged(['tests/a', '.github/w.yml', 'docs/x', 'README.md'], cfg), []);
  assert.deepEqual(appChanged(['server.mjs', 'new.txt', 'package-lock.json'], cfg), ['server.mjs', 'new.txt', 'package-lock.json']);
});
test('added check files are shown', () => {
  assert.equal(guardedFiles(['A\t.github/workflows/x.yml', 'M\tserver.mjs', 'A\tpackage-lock.json'], cfg).length, 2);
});
test('tap output', () => {
  const t = readTap('ok 1 - a\nnot ok 2 - b\nok 3 - c # SKIP\n# tests 3\n# skipped 1\n# todo 0\n');
  assert.deepEqual(t, { tests: 3, skipped: 1, names: ['a', 'c'], failed: ['b'] });
  assert.equal(readTap('').tests, null);
});
test('e2e: missing, repeated, skipped and unrecorded tests are all caught', () => {
  const t = (id, runs = true) => ({ id, name: id, runs }); const r = (id, o) => ({ id, testId: id, selected: true, status: 'passed', ...o });
  const v = (id, plays = true) => ({ id, plays }); const rep = (...results) => ({ run: { results } });
  assert.deepEqual(e2eProblems([t('a')], rep(r('a')), [v('a')]), []);
  assert.match(e2eProblems([], rep(), []).join(), /no E2E test/);
  assert.match(e2eProblems([t('a'), t('b')], rep(r('a')), [v('a')]).join(), /did not run: b/);
  assert.match(e2eProblems([t('a', false)], rep(r('a')), [v('a')]).join(), /did not run/);
  assert.match(e2eProblems([t('a')], rep(r('a'), r('a')), [v('a')]).join(), /two results/);
  assert.match(e2eProblems([t('a'), t('b')], rep(r('a'), r('b')), [v('a'), v('a')]).join(), /no recording: b/);
  assert.match(e2eProblems([t('a')], rep(r('a')), [v('a', false)]).join(), /does not play/);
  assert.match(e2eProblems([t('a')], rep(r('a', { status: 'failed' })), [v('a')]).join(), /failed: a/);
  assert.match(e2eProblems([t('a')], null, []).join(), /did not run/); assert.match(e2eProblems([t('a')], rep(r('a', { selected: 'false' }), null), [v('a')]).join(), /did not run/);
  assert.deepEqual(listTests('garbage'), []);
});

test('audit: a moved line is the same cause; an unproven reading is a problem', () => {
  const c = (file, kind = 'correctness') => auditCause([{ file, kind }]);
  assert.equal(c('src/public/index.html:14'), c('public/index.html:20-22')); assert.notEqual(c('a.js'), c('b.js')); assert.notEqual(c('a.js'), c('a.js', 'security'));
  assert.equal(readingProblem({ 'in/a': 'abc' }, { reading_codes: ['reading code: abc'], unread: [] }), '');
  for (const d of [undefined, {}, { reading_codes: ['abc'] }, { reading_codes: [], unread: [] }, { reading_codes: ['abc'], unread: ['src/x'] }]) assert.notEqual(readingProblem({ 'in/a': 'abc' }, d), '');
});

test('checks: an extra check that was cancelled or never finished is not good; a skipped one is named', () => {
  const j = (o) => judgeChecks(cfg, [run(), run({ id: 2, name: 'other', suite: 2, ...o })], [], devin);
  for (const conclusion of ['cancelled', 'stale', 'something-new', null]) assert.equal(j({ conclusion }).state, 'stopped', String(conclusion));
  assert.equal(j({ conclusion: 'neutral' }).state, 'good'); assert.deepEqual(j({ conclusion: 'skipped' }).notRun, ['other (skipped)']);
  assert.equal(judgeChecks(cfg, [run({ suite: 1, conclusion: 'failure' }), run({ id: 2, suite: 2 })], [], devin).state, 'fix');
  assert.deepEqual(judgeChecks(cfg, [run({ conclusion: 'failure' }), run({ id: 2, name: 'b', conclusion: 'failure' })], [], devin).causes, ['check:b', 'check:validate']);
});
test('Devin: only a review that stands for this version counts', () => {
  const me = 'devin-ai-integration[bot]'; const r = (state, id = 1, o = {}) => ({ login: me, sha: 'A', state, at: `2026-01-0${id}`, id, ...o });
  const v = (reviews, threads = []) => { const d = reviewVerdict(reviews, threads, 'A', me); return judgeChecks(cfg, [run()], [], d).state; };
  assert.equal(v([r('APPROVED')]), 'good'); assert.equal(v([r('COMMENTED')]), 'good');
  for (const s of ['DISMISSED', 'PENDING']) assert.equal(v([r(s)]), 'wait', s);
  assert.equal(v([]), 'wait'); assert.equal(v([r('APPROVED', 1, { sha: 'B' })]), 'wait'); assert.equal(v([r('APPROVED', 1, { login: 'someone' })]), 'wait');
  assert.equal(v([r('CHANGES_REQUESTED')]), 'fix'); assert.equal(v([r('CHANGES_REQUESTED'), r('COMMENTED', 2)]), 'fix'); assert.equal(v([r('CHANGES_REQUESTED'), r('APPROVED', 2)]), 'good');
  assert.equal(v([r('CHANGES_REQUESTED', 1, { sha: 'B' }), r('COMMENTED', 2)]), 'stopped'); assert.equal(v([r('APPROVED'), r('CHANGES_REQUESTED', 2, { login: 'owner' })]), 'stopped');
  const t = (o) => ({ resolved: false, login: me, path: 'a', body: 'b', ...o });
  assert.equal(v([r('COMMENTED')], [t()]), 'fix'); assert.equal(v([r('COMMENTED')], [t({ resolved: true })]), 'good'); assert.equal(v([r('COMMENTED')], [t({ login: 'owner' })]), 'stopped');
});
test('Devin: the shape it really has. A green status is no pass, and every finding it names must be readable', () => {
  const me = 'devin-ai-integration[bot]', said = (n) => [{ login: me, sha: 'A', state: 'COMMENTED', at: '1', id: 1, body: `**Devin Review** found ${n} potential issue.` }], green = [{ context: 'Devin Review', state: 'success' }];
  const t = { id: 'T', count: 1, sha: 'A', resolved: false, login: me, path: 'a.js', body: '<!-- devin-review-comment {"kind":"bug"} -->\nWrong' };
  const v = (n, threads, handled) => judgeChecks(cfg, [run()], green, reviewVerdict(said(n), threads, 'A', me, handled));
  assert.equal(v(1, [t]).state, 'fix'); assert.deepEqual(v(1, [t]).causes, ['devin:a.js: Wrong']); assert.equal(v(1, []).state, 'stopped'); assert.equal(v(2, [t]).state, 'stopped'); assert.equal(v(1, [{ ...t, sha: 'B' }]).state, 'stopped');
  assert.equal(v(1, [{ ...t, resolved: true }]).state, 'good'); assert.equal(judgeChecks(cfg, [run()], [{ context: 'Devin Review', state: 'pending' }], reviewVerdict([], [], 'A', me)).state, 'wait');
  // A finding that a later version fixed no longer counts, until somebody writes in it again.
  const next = (x) => judgeChecks(cfg, [run()], green, reviewVerdict([{ ...said(0)[0], body: '' }], [{ ...t, sha: 'B', ...x }], 'A', me, ['T:1'])).state; assert.equal(next({}), 'good'); assert.equal(next({ count: 2 }), 'fix'); assert.equal(next({ id: 'U' }), 'fix');
  // A person who answered in a conversation is heard first, whatever else is wrong.
  const person = reviewVerdict(said(1), [{ ...t, people: ['someone'] }], 'A', me, ['T:1']); assert.deepEqual(person.open, []); for (const conclusion of ['success', 'failure']) assert.equal(judgeChecks(cfg, [run({ conclusion })], green, person).state, 'stopped', conclusion);
  // Words that nobody saw before are no pass, and a person who has the name of the app is not the app.
  const says = (body, login = me) => judgeChecks(cfg, [run()], green, reviewVerdict([{ ...said(0)[0], body, login }], [], 'A', me)).state;
  assert.equal(says('## ✅ Devin Review: No Issues Found'), 'good'); assert.equal(says('Review not finished'), 'stopped'); assert.equal(says('', 'devin-ai-integration'), 'wait'); assert.equal(v(1, [{ ...t, login: 'devin-ai-integration' }]).state, 'stopped');
});
test('a version asks before it is sent when it changes the checks or packages, or after too many corrections', () => {
  const why = (o) => askAnyway(cfg, { sinceSent: ['M\tserver.mjs', 'A\ttests/unit/x.test.mjs'], sent: 0, ...o }).length;
  assert.equal(why({}), 0); assert.equal(why({ sent: cfg.maxAutoFixes }), 1);
  for (const f of ['.github/workflows/validate.yml', 'package.json', 'package-lock.json', 'e2e.config.ts', 'AGENTS.md']) assert.equal(why({ sinceSent: [`M\t${f}`] }), 1, f);
  for (const maxAutoFixes of [undefined, -1, 1.5, 99, '3']) assert.match(configProblem({ ...cfg, maxAutoFixes }), /maxAutoFixes/);
});
test('every finding needs one result with a reason', () => {
  const f = (id, reason = 'x') => ({ id, result: 'right', reason }); assert.equal(findingGaps(2, { findings: [f('F1'), f('F2')] }), '');
  for (const l of [[], [f('F1')], [f('F1'), f('F1')], [f('F1'), f('F3')], [f('F1'), f('F2', ' ')]]) assert.notEqual(findingGaps(2, { findings: l }), ''); assert.equal(findingText('<!-- {"a":1} -->\n x '), 'x');
});
test('causes are compared one by one', () => {
  assert.deepEqual(cameBack(['a', 'b'], ['b', 'c']), ['b']); assert.deepEqual(cameBack(['a'], ['b']), []);
});
test('a name that was used twice must still be there twice', () => {
  assert.deepEqual(gone(['a', 'a', 'b'], ['a', 'b']), ['a']); assert.deepEqual(gone(['a'], ['b', 'a']), []);
});
test('test files: without a test, or run by no command', () => {
  assert.deepEqual(testFileProblems(['tests/unit/a.test.mjs', 'server.mjs'], cfg, ['works']), []);
  assert.match(testFileProblems(['tests/unit/a.test.mjs'], cfg, ['tests/unit/a.test.mjs']).join(), /holds no test/);
  assert.match(testFileProblems(['tests/a.spec.ts'], cfg, ['works']).join(), /never runs/);
});
test('e2e: repeated ids, stray results and an unreadable list are caught', () => {
  const t = { id: 'a', name: 'a', runs: true }, r = { id: 'a', testId: 'a', selected: true, status: 'passed' }, v = { id: 'a', plays: true };
  assert.match(e2eProblems([t, { ...t, name: 'b' }], { run: { results: [r] } }, [v]).join(), /same id/);
  assert.match(e2eProblems([t], { run: { results: [r, { ...r, id: 'x', testId: 'x' }] } }, [v, { ...v, id: 'x' }]).join(), /unknown result/);
  assert.match(e2eProblems([t], { run: { results: 'broken' } }, [v]).join(), /did not run/); assert.match(e2eProblems([t], { run: { results: [r] } }, [v, { ...v, plays: false }]).join(), /does not play/);
  assert.equal(parseList('garbage'), null); assert.deepEqual(parseList('{"pairs":[]}'), []);
});
test('audit: a line that was not given back, a gap or a doubtful note is no audit', () => {
  const asked = [{ id: 'L1', file: 'src/a', text: '  const  a = 1; ' }]; const g = (text) => linesProblem(asked, { reading_lines: [{ id: 'L1', text }] });
  assert.equal(g('const a = 1;'), ''); for (const x of ['', 'const', undefined]) assert.match(g(x), /src\/a/); assert.match(linesProblem(asked, {}), /src\/a/);
  const ok = { audit_state: 'complete', not_checked: [], notes: ['見出しが長い。'], past_corrections: [{ id: 'P1', result: 'kept' }] }, past = [{ id: 'P1', title: 'x' }];
  assert.equal(auditGaps(ok, past), ''); assert.equal(auditGaps({ ...ok, past_corrections: [{ id: 'P1', result: 'broken' }] }, past), '');
  for (const o of [{ audit_state: 'partial' }, { audit_state: undefined }, { not_checked: ['a'] }, { not_checked: undefined }, { past_corrections: [] }, { past_corrections: [ok.past_corrections[0], ok.past_corrections[0]] }, { past_corrections: [{ id: 'P1', result: 'could-not-judge' }] }, { notes: ['監査は未実施'] }, { notes: ['server.mjs の監査を見送りました'] }, { notes: ['server.mjs は確認できませんでした'] }, { notes: ['could not read src/x'] }]) assert.notEqual(auditGaps({ ...ok, ...o }, past), '', JSON.stringify(o));
});
test('past corrections are counted from the papers, not by the model', () => {
  assert.deepEqual(pastCorrections({ 'docs/decisions/_index.md': '## x', 'docs/decisions/corrections.md': '# 過去\n\n## 一\n本文\n## 二\n', 'docs/decisions/0001.md': 'x' }), ['docs/decisions/0001.md', '一', '二']);
});
test('packages come from the one registry with a checksum', () => {
  const l = (p) => lockProblem(JSON.stringify({ lockfileVersion: 3, packages: { '': {}, 'node_modules/a': p } }), 'registry.npmjs.org'); const ok = { resolved: 'https://registry.npmjs.org/a/-/a-1.tgz', integrity: 'sha512-x' };
  assert.equal(l(ok), ''); for (const p of [{ ...ok, resolved: 'https://example.invalid/a.tgz' }, { ...ok, resolved: 'git+ssh://git@github.com/a/a.git' }, { ...ok, resolved: 'https://registry.npmjs.org.evil.test/a' }, { ...ok, integrity: undefined }, { resolved: 'x', link: true }, {}]) assert.notEqual(l(p), '', JSON.stringify(p)); assert.notEqual(lockProblem('x', 'r'), '');
});
test('text for GitHub holds no path of this Mac and no address', () => {
  const t = publicText('見て /Users/someone/x.txt と /private/var/tmp/a と who@example.invalid'); assert.doesNotMatch(t, /someone|\/private|example\.invalid/);
});
test('packages: a download that broke off is tried again, any other error is not', async () => {
  const cut = { code: 1, out: 'npm error code ECONNRESET\nnpm error network aborted' }, good = { code: 0, out: '' }, tries = async (...l) => { let n = 0; const r = await install(async () => l[Math.min(n++, l.length - 1)]); return [r.code, n]; };
  assert.deepEqual(await tries(cut, cut, good), [0, 3]); assert.deepEqual(await tries(cut), [1, 4]);
  for (const code of ['EINTEGRITY', 'E404']) assert.deepEqual(await tries({ code: 1, out: `npm error code ${code}` }, good), [1, 1], code);
});
test('first run: only the words of the one heading may change', () => {
  const file = 'public/index.html', first = { ...cfg, firstRun: { file } }, page = (h, more = '') => `<p>a</p>\n<h1>${h}</h1>\n<p>b</p>${more}`, ok = [`M\t${file}`], on = (after, lines = ok, before = page('ToDo')) => firstRunProblem(lines, file, before, after);
  assert.equal(on(page('やること')), ''); assert.equal(on(page('$1 $$')), '');
  for (const lines of [[...ok, 'A\ttests/unit/x.test.mjs'], [...ok, 'M\t.github/workflows/validate.yml'], [...ok, 'M\tpackage.json'], [`D\t${file}`], []]) assert.notEqual(on(page('A'), lines), '', lines.join());
  for (const after of [page('ToDo'), page(''), page('A', '<script>x</script>'), page('A<b>x</b>'), page('A&lt;'), page('A', '<h1>B</h1>'), page('A', '<h1 class="x">B</h1>'), page('A').replace('<h1>', '<h1 onclick="x">'), page('A'.repeat(61)), '<h1>A</h1>\n<p>a</p>\n\n<p>b</p>']) assert.notEqual(on(after), '', after);
  assert.equal(heading('x'), null); const { firstRun, ...none } = first; assert.equal(cfg.firstRun, false); assert.equal(configProblem(first), ''); assert.notEqual(configProblem(none), ''); assert.equal(configProblem({ ...cfg, firstRun: false }), '');
});
test('Git settings that send the address elsewhere are found', () => {
  const url = 'https://github.com/a/b.git'; assert.deepEqual(rewrites(['url.git@github.com:.insteadof https://github.com/other/', ''], url), []);
  for (const l of ['url.https://evil.invalid/.pushinsteadof https://github.com/', 'url.x.insteadof https://github.com/a/b']) assert.equal(rewrites([l], url).length, 1, l);
});
