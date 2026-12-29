import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
export const opt = { concurrency: 4, timeout: 1500000 };
export const start = async (f) => { const p = await f.step('preflight'); assert.equal(p.code, 0, p.err); const d = await f.step('design'); assert.equal(d.code, 0, d.err); const a = await f.answer(d); assert.equal(a.go, 'true', a.err); };
export const make = async (f, status = 'sending') => { const r = await f.step('make'); assert.equal(r.code, 0, r.err); assert.equal(r.status, status, r.why); return r; };
export const ready = async (f, status) => { await start(f); return make(f, status); };
// A changed file of the settings: such a version is shown before it is sent.
export const settings = { 'AGENTS.md': '# 決まり\n' };
// A version that make let through needs no answer; a question about a version gets an OK.
export const okay = async (f, r) => { const a = r.ask === 'false' ? await f.step('answer') : await f.answer(r); assert.equal(a.code, 0, a.err); assert.equal(a.go, 'true'); assert.equal(a.send, 'true'); };
// The question about the merge, and the owner's OK to it.
export const offered = (f) => make(f, 'mergeable');
export const merged = async (f) => { const r = await offered(f), a = await f.answer(r); assert.equal(a.go, 'false', a.err); assert.equal(a.send, 'false'); const n = await f.step('round'); assert.equal(n.status, 'merge', n.err); return r; };
export const talk = (f) => (existsSync(join(f.root, 'talk.json')) ? JSON.parse(readFileSync(join(f.root, 'talk.json'), 'utf8')) : {});
export const problems = (f) => readFileSync(join(f.root, 'problems.log'), 'utf8');
export const history = (f, sha) => f.g('rev-list', `origin/main..${sha}`).split('\n');
export const extra = (name, body = '') => `import test from "node:test"; test("${name}", () => {${body}});`;
export const past = { 'docs/decisions/corrections.md': '# 過去の指摘\n\n## 一つ目\n\n## 二つ目\n' }, one = (result) => ({ past_corrections: [{ id: 'P1', result: 'kept', test: 'x' }, { id: 'P2', result, test: '' }] });
