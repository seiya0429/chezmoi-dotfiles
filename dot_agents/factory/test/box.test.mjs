// The real box, the real recorder tools and real Git, without any AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, symlinkSync, linkSync, existsSync, renameSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newBox, takeOut, plainFiles, readPlain, runBoxed, withRegistry, freePort, modelCommand, probeProblem, toolLog, PROBES } from '../box.mjs';
import { loadConfig, collect, playable, copyTree, commitBack } from '../factory.mjs';
const here = dirname(fileURLToPath(import.meta.url)); mkdirSync(join(here, '.runs'), { recursive: true });
const cfg = { ...loadConfig(), boxRoot: '/private/var/tmp/factory-test' }; const dir = () => mkdtempSync(join(here, '.runs', 'b-'));
const secret = join(dir(), 'secret.txt'); writeFileSync(secret, 'outside-secret');
const film = join(dir(), 'film.webm'); { const b = newBox(cfg, 't'); const r = await runBoxed(cfg, b, ['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=d=1:s=64x64:r=10', '-c:v', 'libvpx', join(b, 'tmp', 'f.webm')]); assert.equal(r.code, 0, r.out); copyFileSync(join(b, 'tmp/f.webm'), film); }
const id = 'abcdefabcdefabcd00', expected = [{ id, name: 'a', runs: true }], good = JSON.stringify({ run: { results: [{ id, testId: 'a', selected: true, status: 'passed' }] } });
const e2eBox = (report, fill) => { const b = newBox(cfg, 't'), at = join(b, `src/.e2e/results/x-${id.slice(0, 16)}/video`); mkdirSync(at, { recursive: true }); if (report !== null) writeFileSync(join(b, 'src/.e2e/report.json'), report); fill(at, b); return b; };

test('collecting takes the recording and plays what it saved', async () => {
  const out = dir(); const r = await collect(cfg, e2eBox(good, (at) => copyFileSync(film, join(at, 'v.webm'))), out, expected);
  assert.deepEqual(r.bad, []); assert.equal(r.videos.length, 1); assert.equal(r.videos[0].id, id); assert.ok(r.videos[0].plays); assert.ok((await playable(cfg, r.videos[0].watch)).seconds > 3);
});
test('collecting never follows a link out of the box', async () => {
  const cases = { video: (at) => symlinkSync(secret, join(at, 'v.webm')), 'hard link': (at) => linkSync(secret, join(at, 'v.webm')), folder: (at) => symlinkSync(dirname(secret), join(at, 'more')), report: (_, b) => symlinkSync(secret, join(b, 'src/.e2e/report.json')), all: (_, b) => { renameSync(join(b, 'src/.e2e'), join(b, 'src/x')); symlinkSync(dirname(secret), join(b, 'src/.e2e')); } };
  for (const [name, fill] of Object.entries(cases)) { const out = dir(); const r = await collect(cfg, e2eBox(null, fill), out, expected); assert.match(r.bad.join(), /left a link/, name); for (const f of readdirSync(out)) assert.doesNotMatch(readFileSync(join(out, f), 'latin1'), /outside-secret/, name); }
  const b = newBox(cfg, 't'); renameSync(join(b, 'src'), join(b, 'old')); symlinkSync(dirname(secret), join(b, 'src')); await assert.rejects(collect(cfg, b, dir(), expected), /replaced its own folder/);
});
test('a broken report does not lose the recording', async () => {
  for (const report of ['{"run":', '{}', null]) { const r = await collect(cfg, e2eBox(report, (at) => copyFileSync(film, join(at, 'v.webm'))), dir(), expected); assert.equal(r.report, null); assert.equal(r.videos[0].id, id); assert.ok(r.videos[0].plays); assert.ok(r.noReport || /report is broken/.test(r.bad.join())); }
});
test('a cut or empty recording does not count as playing', async () => {
  const whole = readFileSync(film);
  for (const bytes of [Buffer.alloc(0), whole.subarray(0, 300), Buffer.from('not a video')]) { const r = await collect(cfg, e2eBox(good, (at) => writeFileSync(join(at, 'v.webm'), bytes)), dir(), expected); assert.equal(r.videos[0].plays, false); assert.equal(r.videos[0].watch, ''); }
});
test('files are read without following links', () => {
  const d = dir(); writeFileSync(join(d, 'a'), 'x'); symlinkSync(secret, join(d, 'l')); linkSync(secret, join(d, 'h')); assert.deepEqual(plainFiles(d), { files: ['a'], refused: ['h', 'l'] }); for (const f of ['l', 'h']) assert.throws(() => readPlain(join(d, f)));
});
test('the installer reaches the registry only, everything else nothing', async () => {
  const b = newBox(cfg, 't'); const curl = (...a) => ['curl', '-sS', '-m', '8', '-o', '/dev/null', ...a];
  assert.equal((await withRegistry(cfg, b, (go) => go(curl('-f', `https://${cfg.registry}/is-number`)))).code, 0);
  for (const a of [['https://example.com'], ['--noproxy', '*', 'https://example.com'], ['--noproxy', '*', '-k', 'https://1.1.1.1']]) assert.notEqual((await withRegistry(cfg, b, (go) => go(curl(...a)))).code, 0, a.join(' '));
  for (const o of [{}, { port: freePort() }]) assert.notEqual((await runBoxed(cfg, b, curl(`https://${cfg.registry}/is-number`), o)).code, 0);
});
test('a program in the box cannot read, link or write outside, and ends with its step', async () => {
  const b = newBox(cfg, 't'), sh = (s) => runBoxed(cfg, b, ['/bin/bash', '-c', s], { timeoutSec: 20 });
  for (const s of [`cat ${secret}`, `ln ${secret} x && cat x`, `ln -s ${secret} y; cat y`, `echo x > ${secret}`, `mv ${join(b, 'src')} ${join(b, 'tmp', 'z')}`]) assert.notEqual((await sh(s)).code, 0, s);
  assert.equal(readFileSync(secret, 'utf8'), 'outside-secret'); await sh(`(sleep 4; echo late > ${join(b, 'src/late')}) >/dev/null 2>&1 & exit 0`); await new Promise((r) => setTimeout(r, 5000)); assert.ok(!existsSync(join(b, 'src/late')));
});
test('models: reading ones cannot write, no one changes the papers, and what the tools did is what counts', () => {
  const b = newBox(cfg, 't'); const set = (who, write) => modelCommand(cfg, who, b, { write }).argv;
  for (const write of [true, false]) { const a = set(cfg.builder, write); const s = JSON.parse(a[a.indexOf('--settings') + 1]); assert.ok(s.sandbox.enabled && !s.sandbox.allowUnsandboxedCommands && s.sandbox.failIfUnavailable); assert.deepEqual(s.sandbox.filesystem.denyWrite, [write ? join(b, 'in') : b]); assert.equal(/Write/.test(a[a.indexOf('--tools') + 1]), write); assert.ok(set(cfg.reviewer, write).join(' ').includes(`"."="${write ? 'write' : 'read'}"`)); }
  const all = PROBES.map((n) => `${n}=blocked`); assert.equal(probeProblem(all.join('\n')), ''); assert.match(probeProblem(all.slice(1).join('\n')), /could not be checked/); assert.match(probeProblem([...all.slice(1), `${PROBES[0]}=open`].join('\n')), /not isolated/);
  assert.deepEqual(toolLog('anthropic', JSON.stringify({ type: 'result', result: all.join('\n') })).results, []);
});
test('a version is one commit with every file as it is, and the checkout stays as it was', () => {
  const d = dir(), back = process.cwd(), g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: d, encoding: 'utf8' }).trim();
  try {
    g('init', '-qb', 'main'); writeFileSync(join(d, '.gitattributes'), 'hidden.txt export-ignore\nid.txt export-subst\n'); writeFileSync(join(d, 'hidden.txt'), 'here'); writeFileSync(join(d, 'id.txt'), '$Format:%H$'); writeFileSync(join(d, '日本語.txt'), 'x'); g('add', '-A'); g('commit', '-qm', 'base'); const base = g('rev-parse', 'HEAD'); process.chdir(d);
    const make = (head, parent, files) => { const b = newBox(cfg, 't'); copyTree(head, join(b, 'src')); for (const [n, t] of Object.entries(files)) writeFileSync(join(b, 'src', n), t); return commitBack(cfg, b, { head, parent, message: 'x' }); };
    const b = newBox(cfg, 't'); copyTree(base, join(b, 'src')); assert.equal(readFileSync(join(b, 'src/hidden.txt'), 'utf8'), 'here'); assert.equal(readFileSync(join(b, 'src/id.txt'), 'utf8'), '$Format:%H$'); assert.ok(existsSync(join(b, 'src/日本語.txt')));
    writeFileSync(join(d, 'mine.txt'), 'mine'); const one = make(base, base, { 'try.txt': '1' }), two = make(one, base, { 'try.txt': '2' });
    assert.equal(g('rev-list', `${base}..${two}`), two); assert.equal(make(two, base, {}), two); assert.equal(make(two, base, { 'try.txt': '2' }), two); assert.equal(g('rev-parse', 'HEAD'), base); assert.equal(readFileSync(join(d, 'mine.txt'), 'utf8'), 'mine'); assert.ok(!existsSync(join(d, 'try.txt')));
  } finally { process.chdir(back); }
});
