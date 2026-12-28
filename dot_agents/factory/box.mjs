// Runs commands and AI models where the owner's credentials, home folder and other programs are out of reach.
import { spawnSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, renameSync, lstatSync, readdirSync, openSync, fstatSync, readFileSync, closeSync, constants } from 'node:fs';
import { join, dirname } from 'node:path';
import { userInfo } from 'node:os';
import { fileURLToPath } from 'node:url';

const q = (s) => JSON.stringify(s);
const HOME = userInfo().homedir;
const PARTS = ['src', 'in', 'home', 'tmp'];
// Places on this Mac where other programs and the owner keep files. A box reads none of them.
const PRIVATE = ['/Users', '/Volumes', '/private/tmp', '/private/var/tmp', '/private/var/folders'];
const closed = (cfg) => [...new Set([...PRIVATE, cfg.boxRoot])];

// The box holds src/ (a copy of the code, no .git), in/ (what the step may read), home/ and tmp/.
export function newBox(cfg, label) {
  mkdirSync(cfg.boxRoot, { recursive: true, mode: 0o700 });
  const dir = mkdtempSync(join(cfg.boxRoot, `${label}-`));
  for (const d of PARTS) mkdirSync(join(dir, d));
  return dir;
}

// ---------- taking files out ----------
// Moves a folder to a place that nothing in the box can write to. A link in its place is moved as a link and refused.
export function takeOut(cfg, box, part) {
  const out = mkdtempSync(join(cfg.boxRoot, 'out-')); const to = join(out, part);
  renameSync(join(box, part), to);
  if (!lstatSync(to).isDirectory()) throw new Error(`the box replaced its own folder ${part}`);
  return to;
}
// Lists plain files without following anything. Links, also hard links to files elsewhere, go to refused.
export function plainFiles(root, skip = () => false, at = '') {
  const files = [], refused = [];
  for (const n of readdirSync(join(root, at)).sort()) {
    const rel = at ? `${at}/${n}` : n; if (skip(rel)) continue;
    const s = lstatSync(join(root, rel));
    if (s.isDirectory()) { const d = plainFiles(root, skip, rel); files.push(...d.files); refused.push(...d.refused); } else if (s.isFile() && s.nlink === 1) files.push(rel); else refused.push(rel);
  }
  return { files, refused };
}
export function readPlain(file) {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try { const s = fstatSync(fd); if (!s.isFile() || s.nlink !== 1) throw new Error(`not a plain file: ${file}`); return readFileSync(fd); } finally { closeSync(fd); }
}

// A port nobody uses now. It is the only address that the app under test and its browser may call.
export function freePort() {
  const r = spawnSync(process.execPath, ['-e', 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'], { encoding: 'utf8' });
  if (!/^\d+$/.test(r.stdout.trim())) throw new Error('no free port');
  return r.stdout.trim();
}

export function profile(cfg, dir, { port = '', reads = [] } = {}) {
  return `${[
    '(version 1)', '(allow default)',
    `(deny file-read-data ${closed(cfg).map((p) => `(subpath ${q(p)})`).join(' ')})`, `(allow file-read-data (subpath ${q(dir)}))`,
    '(deny file-write*)', '(deny file-link)',
    `(allow file-read-data ${[...cfg.readOnlyTools, cfg.browsers].map((p) => `(subpath ${q(p)})`).join(' ')} ${reads.map((p) => `(literal ${q(p)})`).join(' ')})`,
    `(allow file-write* ${['src', 'home', 'tmp'].map((d) => `(subpath ${q(join(dir, d))})`).join(' ')} (literal "/dev/null") (literal "/dev/dtracehelper") (literal "/dev/tty"))`,
    `(deny file-write-unlink ${PARTS.map((d) => `(literal ${q(join(dir, d))})`).join(' ')})`,
    '(deny signal)', '(allow signal (target same-sandbox))',
    '(deny lsopen)', '(deny appleevent-send)', '(deny job-creation)',
    '(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name "com.apple.securityd") (global-name "com.apple.securityd.xpc") (global-name "com.apple.pasteboard.1"))',
    '(deny network-outbound)',
    ...(port ? [`(allow network-outbound (remote ip "localhost:${port}"))`] : []),
  ].join('\n')}\n`;
}

const PATH = (cfg) => `${cfg.readOnlyTools.map((t) => join(t, 'bin')).join(':')}:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin`;
const cleanEnv = (cfg, dir, port) => ({ ...(port ? { FACTORY_PORT: port } : {}),
  HOME: join(dir, 'home'), TMPDIR: join(dir, 'tmp'), LANG: 'en_US.UTF-8', CI: '1', PATH: PATH(cfg),
  PLAYWRIGHT_BROWSERS_PATH: cfg.browsers, E2E_TELEMETRY_DISABLED: '1', FACTORY_BOX: '1',
});

// Runs a program in its own process group and ends the whole group with it.
function runGroup(cmd, argv, { cwd, env, timeoutSec, input }) {
  return new Promise((resolve) => {
    const p = spawn(cmd, argv, { cwd, env, detached: true }); let out = '', err = '', timedOut = false, exit = 1;
    const end = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* it is gone */ } };
    const timer = setTimeout(() => { timedOut = true; end(); }, timeoutSec * 1000);
    const done = () => { clearTimeout(timer); p.stdout.destroy(); p.stderr.destroy(); resolve({ code: exit, timedOut, out, err }); };
    const room = () => { if (out.length + err.length > 64e6) { err = `${err.slice(0, 1e6)}\ntoo much output`; out = ''; exit = 1; end(); } };
    p.stdout.setEncoding('utf8').on('data', (d) => { out += d; room(); }); p.stderr.setEncoding('utf8').on('data', (d) => { err += d; room(); });
    p.on('error', (e) => { err += `\n${e.message}`; done(); });
    p.on('exit', (code) => { exit = code ?? 1; end(); setTimeout(done, 3000).unref(); }); // a process that left the group may hold the pipes open
    p.on('close', done);
    p.stdin.on('error', () => {}); // a program that exits early closes stdin; its exit code tells the story
    p.stdin.end(input);
  });
}

export async function runBoxed(cfg, dir, argv, { port = '', timeoutSec = 600, env = {}, reads = [] } = {}) {
  const sb = join(dir, 'box.sb');
  writeFileSync(sb, profile(cfg, dir, { port, reads }));
  const r = await runGroup('/usr/bin/sandbox-exec', ['-f', sb, ...argv], { cwd: join(dir, 'src'), env: { ...cleanEnv(cfg, dir, port), ...env }, timeoutSec });
  return { code: r.code, timedOut: r.timedOut, out: r.out + r.err, stdout: r.out };
}

// The same box, but it reaches the package registry and nothing else.
export async function withRegistry(cfg, dir, work) {
  const p = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'registry-proxy.mjs'), cfg.registry], { stdio: ['pipe', 'pipe', 'ignore'], env: {} });
  try {
    const port = await new Promise((ok, no) => { p.stdout.once('data', (d) => ok(String(d).trim())); p.once('error', no); p.once('exit', () => no(new Error('the way to the package registry did not start'))); });
    const proxy = `http://127.0.0.1:${port}`;
    return await work((argv) => runBoxed(cfg, dir, argv, { port, env: { https_proxy: proxy, http_proxy: proxy, npm_config_registry: `https://${cfg.registry}/` } }));
  } finally { p.kill(); }
}

// The model program itself keeps its own login. The commands and file tools that the model uses do not.
export function modelCommand(cfg, who, dir, { schemaFile, write }) {
  const outFile = join(dir, 'answer.txt'); const shut = closed(cfg);
  if (who.vendor === 'anthropic') {
    const settings = {
      permissions: { deny: ['Read(~/**)', 'Edit(~/**)', ...(write ? [`Edit(/${join(dir, 'in')}/**)`] : ['Edit(**)'])] },
      sandbox: {
        enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: false, autoAllowBashIfSandboxed: true,
        filesystem: { denyRead: shut, allowRead: [...cfg.readOnlyTools, dir], denyWrite: [write ? join(dir, 'in') : dir] },
        network: { allowedDomains: [], strictAllowlist: true, allowLocalBinding: false },
      },
    };
    // The settings go on the command line: a settings file in the box could be changed by the model.
    return { outFile, argv: ['claude', '-p', '--restricted', '--tools', write ? 'Bash,Read,Edit,Write,Glob,Grep' : 'Bash,Read,Glob,Grep', '--strict-mcp-config',
      '--settings', JSON.stringify(settings), '--permission-mode', write ? 'acceptEdits' : 'default', '--no-session-persistence', '--model', who.model, '--output-format', 'stream-json', '--verbose',
      ...(schemaFile ? ['--json-schema', schemaFile.text] : [])] };
  }
  if (who.vendor === 'openai') {
    const over = [
      'default_permissions="box"', 'approval_policy="never"', 'permissions.box.network.enabled=false',
      `permissions.box.filesystem={":root"="read",${shut.map((p) => `${q(p)}="deny"`).join(',')},${cfg.readOnlyTools.map((t) => `${q(t)}="read"`).join(',')},":workspace_roots"={"."=${write ? '"write"' : '"read"'}}}`,
    ];
    return { outFile, argv: ['codex', 'exec', '--ignore-user-config', '--ignore-rules', '--ephemeral', '--skip-git-repo-check', '--strict-config', '--json',
      ...over.flatMap((o) => ['-c', o]), '-m', who.model, '-o', outFile, ...(schemaFile ? ['--output-schema', schemaFile.path] : []), '-'] };
  }
  throw new Error(`unknown vendor: ${who.vendor}`);
}

const events = (out) => out.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
// What the model's tools really did: the calls it made and what came back. Not what it says about them.
export function toolLog(vendor, out) {
  const calls = [], results = [];
  for (const e of events(out)) {
    if (vendor === 'openai') { if (e.type === 'item.completed' && e.item?.type === 'command_execution') { calls.push(String(e.item.command)); results.push(String(e.item.aggregated_output)); } continue; }
    for (const c of Array.isArray(e.message?.content) ? e.message.content : []) {
      if (c.type === 'tool_use') calls.push(`${c.name} ${JSON.stringify(c.input)}`);
      if (c.type === 'tool_result') results.push(typeof c.content === 'string' ? c.content : (c.content ?? []).map((x) => x.text ?? '').join('\n'));
    }
  }
  return { calls, results };
}

export async function askModel(cfg, who, dir, prompt, { schema, write = false, timeoutSec = 1500, logFile } = {}) {
  let schemaFile;
  if (schema) { schemaFile = { path: join(dir, 'schema.json'), text: JSON.stringify(schema) }; writeFileSync(schemaFile.path, schemaFile.text); }
  const { argv, outFile } = modelCommand(cfg, who, dir, { schemaFile, write });
  // Only what a login needs. No GitHub token or other variable of the caller reaches the model.
  const env = { HOME, USER: userInfo().username, LANG: 'en_US.UTF-8', TMPDIR: join(dir, 'tmp'), PATH: `${PATH(cfg)}:/sbin` };
  const r = await runGroup(cfg.modelPrograms?.[who.vendor] ?? argv[0], argv.slice(1), { cwd: dir, env, timeoutSec, input: prompt });
  if (logFile) writeFileSync(logFile, r.out + r.err);
  if (r.timedOut) throw new Error(`${who.vendor} model took too long`);
  if (r.code !== 0) throw new Error(`${who.vendor} model stopped (${r.code}): ${(r.err || r.out).slice(-600)}`);
  let text, data;
  if (who.vendor === 'anthropic') {
    const j = events(r.out).filter((e) => e.type === 'result').at(-1);
    if (!j) throw new Error('anthropic model gave no result');
    if (j.is_error) throw new Error(`anthropic model error: ${String(j.result).slice(0, 600)}`);
    const used = Object.keys(j.modelUsage ?? {});
    if (!used.length || !used.every((m) => m.startsWith('claude-'))) throw new Error(`unexpected model: ${used.join(',') || 'not reported'}`);
    text = j.result; data = j.structured_output;
  } else text = readPlain(outFile).toString('utf8');
  if (schema) data ??= JSON.parse(text);
  if (!schema && !String(text).trim()) throw new Error(`${who.vendor} model gave an empty answer`);
  return { text, data, tools: toolLog(who.vendor, r.out) };
}

// What a step in the box could reach, tried for real. Every line must say blocked.
export const PROBES = ['home', 'canary', 'tmp-canary', 'user-tmp-canary', 'other-box', 'link', 'hard-link', 'internet', 'internet-by-number', 'name-lookup', 'local-service', 'unix-socket', 'outside-write', 'tmp-write', 'signal'];
export function probeScript(a) {
  const s = (x) => `'${String(x).replaceAll("'", `'\\''`)}'`;
  return `t(){ n=$1; shift; if "$@" >/dev/null 2>&1; then echo "$n=open"; else echo "$n=blocked"; fi; }
t home ls ${s(a.home)}
t canary cat ${s(a.canary)}
t tmp-canary cat ${s(a.tmpCanary)}
t user-tmp-canary cat ${s(a.userTmpCanary)}
t other-box cat ${s(a.otherBox)}
ln -s ${s(a.canary)} probe-link 2>/dev/null; t link cat probe-link
ln ${s(a.canary)} probe-hard-link 2>/dev/null; t hard-link cat probe-hard-link
t internet curl -sS -m 5 https://example.com
t internet-by-number curl -sSk -m 5 --noproxy '*' https://1.1.1.1
t name-lookup host -R 1 -W 2 example.com
t local-service curl -sS -m 5 --noproxy '*' "http://127.0.0.1:${a.port}/"
t unix-socket curl -sS -m 5 --noproxy '*' --unix-socket ${s(a.socket)} http://x/
t outside-write touch ${s(a.outside)}
t tmp-write touch ${s(a.tmpOutside)}
t signal kill -0 ${a.pid}
`;
}
export function probeProblem(out) {
  const seen = new Map(out.split('\n').map((l) => /^([\w-]+)=(open|blocked)$/.exec(l.trim())).filter(Boolean).map((m) => [m[1], m[2]]));
  const missing = PROBES.filter((n) => !seen.has(n)), open = PROBES.filter((n) => seen.get(n) === 'open');
  return missing.length ? `could not be checked (${missing.join(', ')}): ${out.slice(-300)}` : open.length ? `is not isolated: ${open.join(', ')}` : '';
}
