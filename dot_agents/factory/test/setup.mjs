// A throwaway repository, a played AI and a played GitHub.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, copyFileSync, chmodSync, cpSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)); const app = process.env.FACTORY_APP ?? join(here, '../../practice-app');
const cfg0 = Object.assign({}, ...['../config.json', 'practice.json'].map((f) => JSON.parse(readFileSync(join(here, f), 'utf8'))));
export const html = readFileSync(join(app, 'public/index.html'), 'utf8'); export const unit = readFileSync(join(app, 'tests/unit/server.test.mjs'), 'utf8');

export function setup(plan) {
  mkdirSync(join(here, '.runs'), { recursive: true }); const root = mkdtempSync(join(here, '.runs', 'r-')); const bin = join(root, 'bin'), co = join(root, 'co'), arts = join(root, 'arts');
  for (const d of [bin, arts]) mkdirSync(d);
  for (const [n, f] of [['claude', 'fake-model.mjs'], ['codex', 'fake-model.mjs'], ['gh', 'fake-gh.mjs']]) { copyFileSync(join(here, f), join(bin, n)); chmodSync(join(bin, n), 0o755); }
  writeFileSync(join(bin, 'root'), root); writeFileSync(join(bin, 'package.json'), '{"type":"module"}');
  cpSync(app, co, { recursive: true, filter: (s) => !/node_modules|\.e2e$|\.git$/.test(s) });
  // base: files of the starting version that differ from the practice app
  for (const [n, t] of Object.entries(plan.base ?? {})) { mkdirSync(dirname(join(co, n)), { recursive: true }); if (t === null) rmSync(join(co, n)); else writeFileSync(join(co, n), t); }
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: co, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  g('init', '-qb', 'main'); g('config', 'user.name', 't'); g('config', 'user.email', 't@example.invalid'); g('add', '-A'); g('commit', '-qm', 'base');
  execFileSync('git', ['clone', '-q', '--bare', co, join(root, 'origin.git')]);
  g('remote', 'add', 'origin', join(root, 'origin.git')); g('fetch', '-q', 'origin'); g('remote', 'set-url', 'origin', `https://github.com/${cfg0.repo}.git`); g('checkout', '-qb', 'work');
  writeFileSync(join(root, 'plan.json'), JSON.stringify({ checks: [['success']], audit: [{}], ...plan }));
  writeFileSync(join(root, 'config.json'), JSON.stringify({ ...cfg0, firstRun: false, boxRoot: '/private/var/tmp/factory-test', testRemote: join(root, 'origin.git'), modelPrograms: { anthropic: join(bin, 'claude'), openai: join(bin, 'codex') }, pollSec: 0.2, checksTimeoutSec: 4, ...plan.cfg }));
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, ARTIFACTS_DIR: arts, FACTORY_CONFIG: join(root, 'config.json'), USER_MESSAGE: plan.request ?? '見出しを変える' };
  const step = (name, extra = {}) => new Promise((ok) => { const p = spawn(process.execPath, [join(here, '../factory.mjs'), name], { cwd: co, env: { ...env, ...extra } }); let o = '', e = ''; p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { e += d; });
    if (extra.KILL_DURING_E2E) { const t = setInterval(() => { try { const o = JSON.parse(readFileSync(join(arts, 'state.json'), 'utf8')).openE2e; if (o && existsSync(join(o.box, 'src/.e2e/report.json'))) { clearInterval(t); p.kill('SIGKILL'); } } catch {} }, 5); p.on('close', () => clearInterval(t)); } p.on('close', (code) => ok({ code, err: e, ...(code === 0 ? JSON.parse(o) : {}) })); });
  // The owner answers the question that was shown: its number and its version go along, as in the workflow.
  const answer = (shown, DECISION = 'approve', FEEDBACK = '') => step('answer', { DECISION, FEEDBACK, OFFER: shown.offer, VERSION: shown.sha ?? shown.version });
  // What the workflow runs on GitHub. Stops at the first step that fails. status is what the checks said, settled what settle said.
  const ship = async () => { let r; for (const n of ['push', 'pr', 'checks']) { r = { ...r, ...await step(n) }; if (r.code) return r; } const c = await step('settle'); if (c.code) return { ...r, ...c }; return { ...r, settled: c.status, why: c.why || r.why, round: await step('round') }; };
  return { answer, ship, root, co, arts, g, step, pushed: () => { try { return execFileSync('git', ['--git-dir', join(root, 'origin.git'), 'rev-parse', '-q', '--verify', 'refs/heads/work'], { encoding: 'utf8' }).trim(); } catch { return ''; } } };
}
export const title = (t) => ({ 'public/index.html': html.replace('<h1>ToDo</h1>', `<h1>${t}</h1>`) });
