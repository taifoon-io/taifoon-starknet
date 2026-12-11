#!/usr/bin/env node
// taifoon-starknet: Taifoon's x402 walls on Starknet from a terminal. Reads and unsigned plans by default; `pay` sends only a payment
// the payer signed with its own account. Nothing here holds a key. Every word it prints comes from src/words.json.
import { readFileSync } from 'node:fs';
import { RAIL, SCHEME, classOf, coord, discover, envelope, listAgent, pay, payout, paymentPayload, plan, prove, readPaymentHeader, same, terms, verify } from '../src/index.mjs';

const W = JSON.parse(readFileSync(new URL('../src/words.json', import.meta.url), 'utf8'));
const COORD = process.env.TAIFOON_COORD ?? 'https://coord.taifoon.dev';
const BOOL = ['send', 'json'];
const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const has = (name) => argv.includes(`--${name}`);
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && !BOOL.includes(argv[i - 1].slice(2))));
const isTx = (v) => /^0x[0-9a-fA-F]{1,64}$/.test(v ?? '') && v.length > 20;
const fill = (tpl, vars = {}) => tpl.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
const refuse = (key, vars) => { throw new Error(fill(W.refusal[key], vars)); };
/** pay-token units as a decimal amount, trailing zeros cut */
const units = (n) => { const d = RAIL.token.decimals; const s = String(n).padStart(d + 1, '0'); return `${s.slice(0, -d)}.${s.slice(-d)}`.replace(/\.?0+$/, ''); };
/** a 402 entry as a payer needs to read it: what to pay, to whom, in what window */
const shown = (a) => ({ scheme: a.scheme, network: a.network, amount: a.amount, asset: a.asset, payTo: a.payTo, maxTimeoutSeconds: a.maxTimeoutSeconds, extra: a.extra });
/** the entry that pays in the pay token (a wall also quotes the others) */
const payEntry = (accepts) => accepts.find((x) => x.scheme === SCHEME && same(x.asset, RAIL.token.address));

/** the wall a command works on: the URL given, else the first POST class wall of the discovery document that takes Starknet */
async function wallOf(url) {
  if (url) return { resource: url, method: flag('method') ?? 'POST' };
  const walls = await discover();
  const w = walls.find((x) => x.method === 'POST' && classOf(x.resource)) ?? walls.find((x) => x.method === 'POST') ?? walls[0];
  if (!w) refuse('no_wall', { network: RAIL.network });
  return { ...w, method: flag('method') ?? w.method };
}
const body = () => (flag('body') ? JSON.parse(flag('body')) : {});
async function acceptOf(url) {
  const w = await wallOf(url);
  const t = await terms(w.resource, { method: w.method, body: body() });
  const a = payEntry(t.accepts);
  if (!a) refuse('no_scheme', { scheme: SCHEME, symbol: RAIL.token.symbol, network: RAIL.network, status: t.status });
  return { wall: w, accept: a, resource: t.resource };
}
/** the signed payment named on the command line: --signed <file.json> ({from, typedData, signature}) or --payment <a PAYMENT-SIGNATURE value> */
function signed() {
  if (flag('signed')) return { payload: paymentPayload(JSON.parse(readFileSync(flag('signed'), 'utf8'))), flag: `--signed ${flag('signed')}` };
  if (flag('payment')) return { payload: paymentPayload(readPaymentHeader(flag('payment')).payload), flag: '--payment <value>' };
  return refuse('no_signed');
}

/** each verb answers { out, last, refused? }: the JSON a script reads, the one line a person shares, and exit 2 when a payment was refused */
const verbs = {
  async discover() {
    const walls = await discover();
    return { out: { network: RAIL.network, walls: walls.length, first: walls.slice(0, 8).map((w) => ({ resource: w.resource, method: w.method })) },
      last: fill(W.last.discover, { walls: walls.length, url: `${COORD}/.well-known/x402` }) };
  },
  async terms() {
    const w = await wallOf(pos[1]);
    const t = await terms(w.resource, { method: w.method, body: body() });
    const a = payEntry(t.accepts);
    return { out: { wall: w.resource, status: t.status, x402Version: t.x402Version, accepts: t.accepts.map(shown), refused: t.refused },
      last: fill(W.last.terms, { price: a ? units(a.amount) : '—', symbol: RAIL.token.symbol, url: w.resource }) };
  },
  async plan() {
    if (!pos[1]) refuse('no_payer');
    const wall = await wallOf(pos[2]);
    return { out: { wall: wall.resource, plan: await plan(pos[1], { wall: wall.resource, method: wall.method, body: body() }) }, last: W.last.plan };
  },
  async verify() {
    const s = signed();
    const { wall, accept, resource } = await acceptOf(pos[1]);
    // a payment file with no typed data is checked against a fresh plan of its payer, so a signature alone can be refused with its reason
    if (!s.payload.outsideExecution.typedData) s.payload.outsideExecution.typedData = (await plan(s.payload.from, { wall: wall.resource, method: wall.method, body: body(), withBalance: false })).typedData;
    const v = await verify(accept, s.payload, resource);
    return { out: v, refused: !v.isValid, last: v.isValid ? fill(W.last.verify_ok, { flag: s.flag }) : fill(W.last.verify_refused, { reason: v.reason }) };
  },
  async pay() {
    const s = signed();
    const { wall, accept, resource } = await acceptOf(pos[1]);
    const p = await pay(wall.resource, envelope(accept, s.payload, resource), { method: wall.method, body: body() });
    const tx = p.settlement?.transaction;
    return { out: { wall: wall.resource, ...p }, refused: !tx, last: tx ? fill(W.last.pay_ok, { tx }) : fill(W.last.pay_refused, { status: p.status }) };
  },
  async grade() {
    if (pos[1]) {
      const d = await coord(`/v1/judge/decisions/${encodeURIComponent(pos[1])}`);
      if (!d.decision) throw new Error(d.code ?? d.error ?? 'decision_not_found');
      const x = d.decision; const checks = x.code_checks ?? [];
      return { out: { id: x.id, kind: x.kind, verdict: x.verdict, reason: x.reason, code_checks: checks, rubric: x.v, digest: x.digest, verdict_digest: x.verdict_digest },
        last: fill(W.last.grade_one, { verdict: x.verdict, passed: checks.filter((c) => c.ok).length, checks: checks.length, url: `${COORD}/v1/judge/decisions/${x.id}` }) };
    }
    const j = await coord('/v1/jev/jobs?limit=5');
    if (!Array.isArray(j.jobs)) throw new Error(j.code ?? j.error ?? 'jobs_unread');
    const jobs = j.jobs.map((x) => ({ decision_id: x.decision_id, verdict: x.verdict, code_checks: `${(x.code_checks ?? []).filter((c) => c.ok).length}/${(x.code_checks ?? []).length}`, digest: x.digest }));
    return { out: { jobs }, last: fill(W.last.grade_jobs, { count: jobs.length, id: jobs[0]?.decision_id ?? '<decision-id>' }) };
  },
  async list() {
    if (!pos[1]) refuse('no_card');
    const r = await listAgent({ cardUrl: pos[1], apiKey: process.env.TAIFOON_API_KEY, send: has('send') });
    return { out: r, last: r.status ? fill(W.last.list_sent, { status: r.status, url: r.request.url }) : fill(W.last.list_plan, { register: `${COORD}/v1/register` }) };
  },
  async payout() {
    const key = process.env.TAIFOON_API_KEY;
    const p = await payout(pos[1], { apiKey: key });
    if (pos[1]) {
      if (!p.sale) throw new Error(p.code ?? p.error ?? 'sale_not_found');
      const s = p.sale;
      return { out: { id: s.id, class: s.class, network: s.payment?.network, paid: units(s.payment?.paid_units ?? 0), payout: s.payout?.state, payout_tx: s.payout?.tx ?? null,
        grade: p.delivery?.grade?.verdict ?? null }, last: fill(W.last.payout_one, { state: s.payout?.state ?? '—', url: `${COORD}/v1/resale/sales/${s.id}` }) };
    }
    if (key && Array.isArray(p.sales)) return { out: { sales: p.sales }, last: fill(W.last.payout_mine, { count: p.sales.length, url: `${COORD}/v1/resale/sales?mine=1` }) };
    const catalog = `${COORD}/v1/catalog`;
    const register = p.get_key?.http?.url ?? `${COORD}/v1/register`;
    return { out: { ok: p.ok ?? false, next_step: { catalog, register } }, last: fill(W.last.payout_none, { register, catalog }) };
  },
  async prove() {
    const p = await prove(isTx(pos[1]) ? { tx: pos[1] } : pos[1] ? { block: Number(pos[1]) } : {});
    return { out: p, refused: !p.proven, last: fill(p.proven ? W.last.prove : W.last.prove_not, { block: p.block.number, url: p.read }) };
  },
};

const help = [fill(W.usage, { network: RAIL.network, scheme: SCHEME }),
  ...Object.entries(W.verbs).map(([v, what]) => `  ${v.padEnd(62)} ${what}`), `  ${W.json}`].join('\n');

const cmd = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'demo';
if (cmd === 'help' || has('help')) { console.log(help); process.exit(0); }
if (cmd !== 'demo' && !verbs[cmd]) { console.log(help); process.exit(1); }
const json = has('json');
const names = cmd === 'demo' ? ['discover', 'terms', 'prove'] : [cmd];
const all = {};
for (const name of names) {
  try {
    const { out, last, refused } = await verbs[name]();
    if (refused) process.exitCode = 2;
    if (json) all[name] = out;
    else console.log(`# ${name}\n${JSON.stringify(out, null, 2)}\n${last}`);
  } catch (e) {
    process.exitCode = 1;
    if (json) all[name] = { ok: false, error: e.message };
    else console.log(`# ${name}\n${fill(W.last.failed, { verb: name, reason: e.message })}`);
  }
}
if (json) console.log(JSON.stringify(names.length === 1 ? all[names[0]] : all, null, 2));
