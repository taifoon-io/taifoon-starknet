// every step of an x402 payment on Starknet as its own public /v1 read (coord lang/cue/api-operations.cue
// x402/starknet/*): the account, the wall's terms, the unsigned outside execution, the wall's own checks of a signed one, and the
// settlement as the chain reads it. Each answer names the next op (`next`) and where its logic lives (`code`). Every decision is the
// one Starknet rail's (lib/x402-starknet: starknetPaymentProblem, receiptProblem, transfersOf, starknetOutsideExecutionOf) and the
// one class wall's (lib/resale-wall: resaleAnswer, resaleOpen, ownRailClasses); nothing here signs, sends or settles.
// The words a person reads are src/data/copy/starknet-x402.json; an answer carries a reason of the closed set and its text.
import { NextResponse } from 'next/server';
import COPY from '@/data/copy/starknet-x402.json';
import CHAIN_KINDS from '@/data/coord-lang/chain-kinds.json';
import SETTLE_RULE from '@/data/coord-lang/settle-rule.json';
import PAY_IN_DOC from '@/data/coord-lang/pay-in.json';
import { PAYEES } from './addresses.ops.generated';
import { opRef, siteRef } from './op-ref';
import { COORD } from './chain-pages';
import { canonicalClass } from './class-id';
import { resaleAnswer, resaleOpen, ownRailClasses } from './resale-wall';
import { STARKNET_CODES, starknetAddress, isStarknetTxHash, starknetAccountOf, starknetReceiptOf, receiptTransfers, finalityOf, receiptProblem,
  starknetOutsideExecutionOf, starknetPaymentProblem, starknetPayerOf, starknetAuthorizationId, sameFelt, type StarknetAccept,
  type StarknetCode, type StarknetReceipt } from './x402-starknet';

// ── the rail, from the registers ──────────────────────────────────────────────────────────────────────────────────────
type StarknetRow = { network: string; rpc: string; spinner_id: number; final_status: string; classes?: Record<string, { name: string; release: string | null; source: string; match: string; read_at: string }> };
const KINDS = (CHAIN_KINDS as unknown as { chains: Record<string, { family: string; devnet?: boolean; starknet?: StarknetRow }> }).chains;
const PAY_TOKENS = (SETTLE_RULE as unknown as { pay_tokens: Record<string, { symbol: string; address: string; decimals: number }> }).pay_tokens;
type PayIn = { facilitators: Record<string, { fee_payer?: Record<string, string> }>; own_rails?: Record<string, { facilitators: string[] }> };
const PAY_IN = PAY_IN_DOC as unknown as PayIn;
/** the Starknet network the rail settles on: the one coord's settle rule names a pay token for (commerce.cue pay_tokens) */
export const RAIL_NETWORK: string = Object.keys(PAY_TOKENS).find((n) => KINDS[n]?.family === 'starknet' && !KINDS[n]?.devnet) ?? '';
const ROW: StarknetRow | null = KINDS[RAIL_NETWORK]?.starknet ?? null;
/** the number the spinner files the rail's chain under (chains.cue starknet.spinner_id): its /v1/chain and /v1/root/proof id */
export const RAIL_CHAIN_ID: number | null = ROW?.spinner_id ?? null;
/** the chain-kinds row of a /v1/chain/{chain} id that names a Starknet chain, else null */
export const starknetChainOf = (raw: string): { network: string; row: StarknetRow } | null => {
  const hit = Object.entries(KINDS).find(([, k]) => k.family === 'starknet' && String(k.starknet?.spinner_id) === String(raw).trim());
  return hit ? { network: hit[0], row: hit[1].starknet! } : null;
};
/** our payee on the rail (the address registry's starknet payee row, whatever its state) */
const PAYEE = PAYEES.find((p) => p.caip2 === RAIL_NETWORK) ?? null;
const PAY_TOKEN = PAY_TOKENS[RAIL_NETWORK] ?? null;
/** the fee payers of the facilitators the register names for the rail (pay-in.cue own_rails, x402_facilitators fee_payer) */
const railFeePayers = (): string[] => (PAY_IN.own_rails?.[RAIL_NETWORK]?.facilitators ?? []).map((id) => PAY_IN.facilitators[id]?.fee_payer?.[RAIL_NETWORK]).filter((x): x is string => Boolean(x));
/** the class wall classes the rail is offered on (pay-in.json own_rails door_classes) */
export const railClasses = (): string[] => ownRailClasses(RAIL_NETWORK);
/** a class the chain table pins, by class hash, else null */
export const classOf = (hash: string | null) => (hash && ROW?.classes?.[hash]) || null;

// ── the reasons, the words, the links ────────────────────────────────────────────────────────────────────────────────
/** the refusals of these ops past the scheme's own codes (STARKNET_CODES); each has its text in the copy */
export const STARKNET_OP_REASONS = Object.freeze(['bad_address', 'bad_tx', 'bad_class', 'class_not_on_rail', 'bad_body', 'need_terms', 'wall_not_open',
  'network_not_listed', 'starknet_rail_off', 'starknet_payee_not_deployed', 'tx_not_found', 'rpc_unavailable'] as const);
export type StarknetOpReason = (typeof STARKNET_OP_REASONS)[number] | StarknetCode;
export type StarknetOp = Exclude<keyof typeof COPY.ops, 'terms_closed'>;
const REASONS = COPY.reasons as Record<string, string>;
export const reasonWords = (r: StarknetOpReason): string => REASONS[r] ?? REASONS[STARKNET_CODES.rpc]!;
const STATUS: Partial<Record<StarknetOpReason, number>> = { bad_address: 400, bad_tx: 400, bad_class: 400, bad_body: 400, need_terms: 400,
  class_not_on_rail: 404, tx_not_found: 404, wall_not_open: 409, rpc_unavailable: 503, [STARKNET_CODES.rpc]: 503 };

/** where the logic of an op lives: its path in the public taifoon-starknet repo (src/<file>); the file runs today from a private
 *  repository (source: private), and the unsigned builder is byte for byte the public CLI's (same_as) */
const PUBLIC_REPO = 'https://github.com/taifoon-io/taifoon-starknet/blob/master/src/';
const CLI_BUILDER = 'https://github.com/taifoon-io/cli/blob/0a15547af11d620dbf56367e3b5f11226db648b3/src/chains/starknet.mjs';
const FILES: Record<StarknetOp, string[]> = {
  account: ['x402-starknet.ts', 'starknet-x402-ops.ts'], terms: ['resale-wall.ts', 'x402-facilitator.ts', 'starknet-x402-ops.ts'],
  outside_execution: ['x402-starknet.ts'], verify: ['x402-starknet.ts'], settlement: ['x402-starknet.ts', 'starknet-x402-ops.ts'], receipt: ['x402-starknet.ts'],
};
export const codeOf = (op: StarknetOp) => ({ public: FILES[op].map((f) => PUBLIC_REPO + f), source: 'private' as const,
  ...(op === 'outside_execution' ? { same_as: CLI_BUILDER } : {}) });
/** the ops of the rail and the two reads they link (each name recorded by opRef, checked against the one table) */
export const OP = Object.freeze({ account: opRef('x402/starknet/account/:address'), terms: opRef('x402/starknet/terms/:class'),
  outside: opRef('x402/starknet/outside-execution'), verify: opRef('x402/starknet/verify'), settlement: opRef('x402/starknet/settlement/:tx'),
  receipt: opRef('chain/:chain/tx/:hash/receipt'), proof: opRef('root/proof/:chain/:block') });
/** an op's public URL (an OP path) with its path parameters filled and its query set */
export function opUrl(path: string, params: Record<string, string> = {}, query: Record<string, string> = {}): string {
  const filled = path.replace(/:([a-z_]+)/g, (m, k: string) => params[k] ?? `{${k}}`);
  const q = new URLSearchParams(query).toString();
  return `${COORD}${filled}${q ? `?${q}` : ''}`;
}
const next = (method: 'GET' | 'POST', url: string) => ({ method, url });

const CORS = { 'access-control-allow-origin': '*' };
/** an answer: `cache` names its s-maxage (none: no-store) */
export const answer = (op: StarknetOp, body: Record<string, unknown>, cacheS: number | null = null, words: keyof typeof COPY.ops = op) =>
  NextResponse.json({ ok: true, op, ...body, words: COPY.ops[words], code: codeOf(op) }, { status: 200,
    headers: { ...CORS, 'cache-control': cacheS ? `public, max-age=${Math.min(cacheS, 60)}, s-maxage=${cacheS}` : 'no-store' } });
export const refuse = (op: StarknetOp, reason: StarknetOpReason, extra: Record<string, unknown> = {}, status?: number) =>
  NextResponse.json({ ok: false, op, reason, words: reasonWords(reason), ...extra, code: codeOf(op) }, { status: status ?? STATUS[reason] ?? 422, headers: { ...CORS, 'cache-control': 'no-store' } });

// ── 1. account ───────────────────────────────────────────────────────────────────────────────────────────────────────
export async function accountAnswer(raw: string, deps: { fetchImpl?: typeof fetch; rpcs?: readonly string[] } = {}) {
  const address = starknetAddress(raw);
  if (!address || !/^0x[0-9a-fA-F]{1,64}$/.test(raw)) return refuse('account', 'bad_address');
  const a = await starknetAccountOf(address, { ...deps, network: RAIL_NETWORK });
  if (!a) return refuse('account', 'rpc_unavailable');
  const cls = railClasses()[0];
  return answer('account', { network: RAIL_NETWORK, chain_id: RAIL_CHAIN_ID, ...a, class: classOf(a.class_hash), read_at: new Date().toISOString(),
    next: cls ? next('GET', opUrl(OP.terms, { class: cls })) : null }, 60);
}

// ── 2. terms ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const CLS = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/;
/** the class wall's own route on this site */
const CLASS_WALL = siteRef('x402/class/:class');
type Accept = StarknetAccept & Record<string, unknown>;
/** the wall's own 402 for a class (a bare GET: no key, no payment), its accepts */
async function wallAccepts(cls: string, origin: string): Promise<Accept[]> {
  const res = await resaleAnswer({ method: 'GET', url: `${origin}${CLASS_WALL.replace(':class', cls)}`, headers: new Headers() }, cls, null);
  if (res.status !== 402) return [];
  const body = (await res.json().catch(() => null)) as { x402?: { accepts?: Accept[] } } | null; // a 402 without a JSON body offers nothing
  return body?.x402?.accepts ?? [];
}
/** the terms of a class on the rail: the wall's Starknet accepts when it takes Starknet, else why not and the register's terms */
export async function railTerms(raw: string, origin: string) {
  if (!CLS.test(raw)) return { refusal: 'bad_class' as const };
  const cls = canonicalClass(raw);
  if (!railClasses().includes(cls)) return { refusal: 'class_not_on_rail' as const, cls };
  const open = resaleOpen(RAIL_NETWORK);
  const all = await wallAccepts(cls, origin);
  const accepts = all.filter((a) => String(a.network ?? '').startsWith('starknet:'));
  const price = all[0];
  const rail = { scheme: 'exact', network: RAIL_NETWORK, asset: PAY_TOKEN?.address ?? null, amount: price?.amount ?? null, payTo: PAYEE?.address ?? null,
    payee_state: PAYEE?.state ?? null, maxTimeoutSeconds: price?.maxTimeoutSeconds ?? null, extra: { feePayer: railFeePayers()[0] ?? null } };
  return { cls, open: open.open && accepts.length > 0, why: open.open ? (accepts.length ? null : ('wall_not_open' as const)) : (open.why as StarknetOpReason), accepts, rail };
}
export async function termsAnswer(raw: string, origin: string) {
  const t = await railTerms(raw, origin);
  if ('refusal' in t) return refuse('terms', t.refusal!, t.refusal === 'class_not_on_rail' ? { classes: railClasses() } : {});
  const out = { class: t.cls, network: RAIL_NETWORK, open: t.open, accepts: t.accepts,
    next: next('GET', `${opUrl(OP.outside, {}, { class: t.cls })}&from={your_account}`) };
  return t.open ? answer('terms', out, 300) : answer('terms', { ...out, reason: t.why, reason_words: reasonWords(t.why!), rail: t.rail }, 300, 'terms_closed');
}

// ── 3. outside execution ─────────────────────────────────────────────────────────────────────────────────────────────
const rand251 = () => '0x' + Buffer.from(crypto.getRandomValues(new Uint8Array(31))).toString('hex');
export async function outsideExecutionAnswer(q: URLSearchParams, origin: string, nowS = Math.floor(Date.now() / 1000)) {
  let accept: Accept;
  const cls = q.get('class');
  if (cls) {
    const t = await railTerms(cls, origin);
    if ('refusal' in t) return refuse('outside_execution', t.refusal!, t.refusal === 'class_not_on_rail' ? { classes: railClasses() } : {});
    if (!t.open || !t.accepts[0]) return refuse('outside_execution', 'wall_not_open', { wall_reason: t.why, terms: opUrl(OP.terms, { class: t.cls }) });
    accept = t.accepts[0];
  } else {
    const need = ['asset', 'amount', 'payTo', 'feePayer'];
    if (need.some((k) => !q.get(k))) return refuse('outside_execution', 'need_terms');
    accept = { scheme: 'exact', network: q.get('network') || RAIL_NETWORK, asset: q.get('asset'), amount: q.get('amount'), payTo: q.get('payTo'),
      maxTimeoutSeconds: Number(q.get('maxTimeoutSeconds') || 300), extra: { feePayer: q.get('feePayer') } };
  }
  const from = q.get('from');
  if (!from || !starknetAddress(from)) return refuse('outside_execution', 'bad_address', { param: 'from' });
  const built = starknetOutsideExecutionOf(accept, from, nowS, q.get('nonce') || rand251());
  if (!built.ok) return refuse('outside_execution', built.reason);
  return answer('outside_execution', { accepted: accept, sign: 'account.signMessage', payer: built.signer, typed_data: built.typed_data,
    payload_shape: { from: built.signer, outsideExecution: { typedData: '<typed_data>', signature: ['<felt>'] } },
    next: next('POST', opUrl(OP.verify)) });
}

// ── 4. verify ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** the checks starknetPaymentProblem runs, in its order; what it leaves to the facilitator and the payer's account */
const CHECKED = ['terms', 'payer', 'signature_felts', 'domain', 'caller', 'window', 'one_call', 'asset', 'selector', 'recipient', 'amount'];
const LEFT = ['signature', 'nonce', 'balance'];
export async function verifyAnswer(body: unknown, origin: string, nowS = Math.floor(Date.now() / 1000)) {
  const b = (body && typeof body === 'object' ? body : {}) as { payload?: Record<string, unknown>; accepted?: Accept; class?: string };
  if (!b.payload || typeof b.payload !== 'object' || (!b.accepted && !b.class)) return refuse('verify', 'bad_body');
  let a: Accept;
  if (b.class) {
    const t = await railTerms(String(b.class), origin);
    if ('refusal' in t) return refuse('verify', t.refusal!);
    if (!t.open || !t.accepts[0]) return refuse('verify', 'wall_not_open', { wall_reason: t.why });
    a = t.accepts[0];
  } else a = b.accepted!;
  const req = { network: String(a.network ?? ''), payTo: String(a.payTo ?? ''), asset: String(a.asset ?? ''), amount: String(a.amount ?? ''),
    feePayer: String(a.extra?.feePayer ?? ''), maxTimeoutSeconds: Number(a.maxTimeoutSeconds) };
  const problem = starknetPaymentProblem(b.payload, req, nowS);
  const payer = starknetPayerOf(b.payload);
  if (problem) return refuse('verify', problem, { valid: false, checked: CHECKED, left_to_facilitator: LEFT, payer });
  return answer('verify', { valid: true, checked: CHECKED, left_to_facilitator: LEFT, payer, authorization_id: starknetAuthorizationId(b.payload, req.network),
    next: next('GET', opUrl(OP.settlement, {}, { from: payer ?? '', amount: req.amount, payTo: req.payTo, asset: req.asset })) });
}

// ── 5. settlement, and the receipt read of /v1/chain/{starknet}/tx/{hash}/receipt ──────────────────────────────────────
const tokenOf = (asset: string) => (PAY_TOKEN && sameFelt(PAY_TOKEN.address, asset) ? { symbol: PAY_TOKEN.symbol, decimals: PAY_TOKEN.decimals } : null);
const proofUrl = (block: number | undefined) => (RAIL_CHAIN_ID !== null && typeof block === 'number' ? opUrl(OP.proof, { chain: String(RAIL_CHAIN_ID), block: String(block) }) : null);
async function readReceipt(op: StarknetOp, tx: string, deps: { fetchImpl?: typeof fetch; rpcs?: readonly string[] }): Promise<StarknetReceipt | NextResponse> {
  if (!isStarknetTxHash(tx)) return refuse(op, 'bad_tx');
  const r = await starknetReceiptOf(tx, { ...deps, network: RAIL_NETWORK });
  if (r === 'not_found') return refuse(op, 'tx_not_found');
  if (!r) return refuse(op, 'rpc_unavailable');
  return r;
}
const receiptCache = (f: { accepted_on_l1: boolean; accepted_on_l2: boolean }) => (f.accepted_on_l1 ? 86_400 : f.accepted_on_l2 ? 60 : 10);
export async function settlementAnswer(tx: string, q: URLSearchParams, deps: { fetchImpl?: typeof fetch; rpcs?: readonly string[] } = {}) {
  const r = await readReceipt('settlement', tx, deps);
  if (r instanceof NextResponse) return r;
  const f = finalityOf(r);
  const payTo = starknetAddress(q.get('payTo') ?? PAYEE?.address);
  const transfers = receiptTransfers(r.events).map((t) => ({ ...t, token: tokenOf(t.asset) }));
  const amount = q.get('amount'); const from = q.get('from'); const asset = q.get('asset') ?? PAY_TOKEN?.address ?? '';
  const check = amount && from && payTo ? { asset, amount, from: starknetAddress(from), to: payTo,
    problem: receiptProblem(r, { payTo, asset, amount, from }) } : null;
  const block = r.block_number;
  return answer('settlement', { network: RAIL_NETWORK, tx: r.transaction_hash ?? tx, type: r.type ?? null, execution_status: r.execution_status ?? null,
    finality_status: r.finality_status ?? null, ...f, final: f.accepted_on_l1, block_number: block ?? null, block_hash: r.block_hash ?? null,
    actual_fee: r.actual_fee ?? null, transfers, to_payee: transfers.filter((t) => payTo && sameFelt(t.to, payTo)), check,
    links: { receipt: RAIL_CHAIN_ID !== null ? opUrl(OP.receipt, { chain: String(RAIL_CHAIN_ID), hash: tx }) : null, proof: proofUrl(block) },
    next: proofUrl(block) ? next('GET', proofUrl(block)!) : null }, receiptCache(f));
}
/** GET /v1/chain/{starknet chain}/tx/{hash}/receipt: the receipt as the chain answers it, every Transfer decoded, the block's proof linked */
export async function starknetReceiptAnswer(chainId: number, tx: string, deps: { fetchImpl?: typeof fetch; rpcs?: readonly string[] } = {}) {
  const r = await readReceipt('receipt', tx, deps);
  if (r instanceof NextResponse) return r;
  const f = finalityOf(r);
  const events = (r.events ?? []).map((e) => ({ ...e, transfer: receiptTransfers([e])[0] ?? null }));
  return answer('receipt', { chain_id: chainId, network: RAIL_NETWORK, source: 'fetched', final: f.accepted_on_l1, ...f,
    receipt: { transaction_hash: r.transaction_hash ?? tx, type: r.type ?? null, execution_status: r.execution_status ?? null, finality_status: r.finality_status ?? null,
      block_number: r.block_number ?? null, block_hash: r.block_hash ?? null, actual_fee: r.actual_fee ?? null, events },
    proof: { url: proofUrl(r.block_number) }, next: proofUrl(r.block_number) ? next('GET', proofUrl(r.block_number)!) : null }, receiptCache(f));
}
