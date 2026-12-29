#!/usr/bin/env node
// Plays GitHub in tests: one pull request, checks from plan.json per pushed version.
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
const root = readFileSync(join(dirname(process.argv[1]), 'root'), 'utf8').trim(); const a = process.argv.slice(2); const all = a.join(' ');
const plan = JSON.parse(readFileSync(join(root, 'plan.json'), 'utf8')); const F = join(root, 'pr.json');
appendFileSync(join(root, 'gh.log'), `${all.slice(0, 90).replace(/\n/g, ' ')}\n`);
const pr = existsSync(F) ? JSON.parse(readFileSync(F)) : null; const put = (o) => writeFileSync(F, JSON.stringify({ ...pr, ...o })); const arg = (n) => a[a.indexOf(n) + 1];
const head = () => execFileSync('git', ['--git-dir', join(root, 'origin.git'), 'rev-parse', 'refs/heads/work'], { encoding: 'utf8' }).trim();
const versions = () => { const f = join(root, 'heads.json'); const l = existsSync(f) ? JSON.parse(readFileSync(f)) : []; const h = head(); if (!l.includes(h)) { l.push(h); writeFileSync(f, JSON.stringify(l)); } return l.indexOf(h); };
const now = (l) => l[Math.min(versions(), l.length - 1)];
const view = () => ({ number: 7, url: 'https://example.invalid/pr/7', state: pr.state, title: pr.title, body: pr.body, headRefOid: plan.movedHead ? 'f'.repeat(40) : head(), baseRefName: 'main', isDraft: false, isCrossRepository: false, mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', ...now(plan.merge ?? [{}]), mergeCommit: pr.state === 'MERGED' ? { oid: 'e'.repeat(40) } : null });
const boom = () => { console.error('boom'); process.exit(1); };
if (a[0] === 'pr' && a[1] === 'list') console.log(JSON.stringify(pr?.state === 'OPEN' ? [view()] : []));
else if (a[0] === 'pr' && a[1] === 'create') put({ state: 'OPEN', title: arg('--title'), body: arg('--body') });
else if (a[0] === 'pr' && a[1] === 'edit') put({ title: arg('--title'), body: arg('--body') });
else if (a[0] === 'pr' && a[1] === 'comment') { if (plan.commentFails && !existsSync(join(root, 'speaks'))) boom(); appendFileSync(join(root, 'comments.log'), `${head()} ${arg('--body')}\n`); }
else if (a[0] === 'pr' && a[1] === 'view') { if (pr.state === 'MERGED' && plan.silentAfterMerge && !existsSync(join(root, 'speaks'))) boom(); console.log(JSON.stringify(view())); }
else if (a[0] === 'pr' && a[1] === 'merge') { if (plan.mergeRefused) boom(); if (arg('--match-head-commit') !== head()) boom(); put({ state: 'MERGED' }); if (plan.mergeErrors) boom(); }
else if (/^api repos\/[^/]+\/[^/ ]+( |$)/.test(all)) console.log(JSON.stringify({ name: a[1].replace('repos/', ''), private: true, archived: false, ...plan.repository }));
else if (all.includes('check-runs')) { if (plan.unreadable) boom(); for (const [i, r] of now(plan.checks).entries()) console.log(JSON.stringify({ id: i + 1, suite: i + 1, name: 'validate', app: 'github-actions', status: 'completed', ...(typeof r === 'string' ? { conclusion: r } : r) })); }
else if (all.includes('/status?')) { if (plan.devinBegan) console.log(JSON.stringify({ context: 'Devin Review', state: 'success' })); }
else if (all.includes('/reviews?')) { if (versions() && plan.reviewsOnlyWhenAsked && !(existsSync(join(root, 'comments.log')) && readFileSync(join(root, 'comments.log'), 'utf8').includes(head()))) process.exit(0); for (const [i, r] of now(plan.reviews ?? [['COMMENTED']]).entries()) console.log(JSON.stringify({ id: i + 1, at: `2026-01-01T00:00:0${i}Z`, login: 'devin-ai-integration[bot]', sha: head(), body: '', ...(typeof r === 'string' ? { state: r } : r) })); }
else if (a[1] === 'graphql' && all.includes('mutation(')) {
  // Conversations: replies and closing are kept, and shown when the threads are read again.
  const f = join(root, 'talk.json'), talk = existsSync(f) ? JSON.parse(readFileSync(f)) : {}, v = Object.fromEntries(a.flatMap((x, i) => (/^-[fF]$/.test(x) ? [[a[i + 1].slice(0, a[i + 1].indexOf('=')), a[i + 1].slice(a[i + 1].indexOf('=') + 1)]] : [])));
  if (plan.talkFails && !existsSync(join(root, 'speaks'))) boom(); const t = talk[v.t] ??= { replies: [], resolved: false };
  if (all.includes('addPullRequestReviewThreadReply(')) t.replies.push(v.b); else if (all.includes('resolveReviewThread(')) t.resolved = true; else boom();
  writeFileSync(f, JSON.stringify(talk)); console.log(JSON.stringify({ data: { addPullRequestReviewThreadReply: { comment: { id: `${v.t}-r${t.replies.length}` } } } }));
} else if (a[1] === 'graphql') { const f = join(root, 'talk.json'), talk = existsSync(f) ? JSON.parse(readFileSync(f)) : {}; console.log(JSON.stringify({ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: now(plan.threads ?? [[]]).map((x, i) => ({ x, id: x.id ?? `T${i}` })).map(({ x, id }) => ({ id, isResolved: talk[id]?.resolved || (x.resolved ?? false), path: x.path, comments: { totalCount: 1 + (x.reply ? 1 : 0) + (talk[id]?.replies.length ?? 0), nodes: [{ id: `${id}-1`, author: x.by ? { __typename: 'User', login: x.by } : { __typename: 'Bot', login: 'devin-ai-integration' }, body: x.body, originalCommit: { oid: x.old ? 'a'.repeat(40) : head() } }, ...(x.reply ? [{ id: `${id}-p`, author: { __typename: 'User', login: x.reply }, body: '別の話' }] : []), ...(talk[id]?.replies ?? []).map((b, n) => ({ id: `${id}-r${n + 1}`, author: { __typename: 'User', login: 'owner' }, body: b }))] } })) } } } } })); }
else process.exit(1);
