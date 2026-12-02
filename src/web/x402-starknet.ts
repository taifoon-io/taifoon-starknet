// the Starknet rail of our OWN x402 walls — x402 v2 `exact` on Starknet (x402 specs/schemes/exact/
// scheme_exact_starknet.md). The payer signs a SNIP-12 rev 1 typed message of a SNIP-9 v2 OutsideExecution holding exactly one
// transfer(payTo, amount) of the asset, with Caller = the facilitator's fee payer; the facilitator checks it, calls
// execute_from_outside_v2 on the payer's account, pays the gas and answers the transaction hash (POST /verify, POST /settle).
//
// What we check ourselves before any facilitator is asked (starknetPaymentProblem): the message moves exactly the price of OUR asset
// to OUR payee, it is bound to the fee payer the 402 named, its window is the one the spec allows. After /settle, the chain's word
// (confirmStarknetSettlement): the receipt is accepted, SUCCEEDED, and carries exactly one Transfer of the asset from the payer, to the
// payee, of the price. The facilitator is trusted for liveness, never for the money (the rule of the EVM and Solana rails).
//
// Every refusal is one of the spec's stable codes (STARKNET_CODES), never a sentence. Pure helpers, no Starknet library: the
// Workers bundle stays small. Addresses and felts compare as numbers (the spec: no canonical padding or case).
import { keccak_256 } from '@noble/hashes/sha3';
import chainKinds from '@/data/coord-lang/chain-kinds.json';

type Env = Record<string, string | undefined>;

/** the refusal codes of the scheme (spec: Error Codes) that this side can name */
export const STARKNET_CODES = Object.freeze({
  payload: 'invalid_payload',
  requirements: 'invalid_payment_requirements',
  caller: 'invalid_exact_starknet_payload_caller',
  asset: 'invalid_exact_starknet_payload_asset_mismatch',
  recipient: 'invalid_exact_starknet_payload_recipient_mismatch',
  amount: 'invalid_exact_starknet_payload_amount_mismatch',
  expired: 'outside_execution_expired',
  window: 'outside_execution_window_exceeds_max_timeout',
  state: 'invalid_transaction_state',
  pending: 'settlement_pending',
  rpc: 'unexpected_verify_error',
});
export type StarknetCode = (typeof STARKNET_CODES)[keyof typeof STARKNET_CODES];

/** sn_keccak: keccak256 of the ASCII name, cut to 250 bits (a Cairo selector or event key) */
export const snKeccak = (name: string): bigint => BigInt('0x' + Buffer.from(keccak_256(name)).toString('hex')) & ((1n << 250n) - 1n);
const SELECTOR_TRANSFER = snKeccak('transfer');
const EVENT_TRANSFER = snKeccak('Transfer');
/** the SNIP-9 wildcard caller, the short string ANY_CALLER: a payment bound to it is a bearer one, refused */
const ANY_CALLER = BigInt('0x' + Buffer.from('ANY_CALLER').toString('hex'));
const U128 = 1n << 128n;
/** the spec's margins: sequencer clock lag, and the least window left for a settlement in flight */
export const SKEW_MARGIN_S = 60;
export const MIN_SETTLE_MARGIN_S = 30;
const MAX_SIGNATURE_FELTS = 32;
const DOMAIN_NAME = 'Account.execute_from_outside';
const DOMAIN_KEYS = ['chainId', 'name', 'revision', 'version'];
const MESSAGE_KEYS = ['Calls', 'Caller', 'Execute After', 'Execute Before', 'Nonce'];

/** a felt from a hex or decimal string or a number; null when it is not one (never throws) */
export function feltOf(x: unknown): bigint | null {
  if (typeof x === 'number') return Number.isSafeInteger(x) && x >= 0 ? BigInt(x) : null;
  if (typeof x !== 'string' && typeof x !== 'bigint') return null;
  const s = String(x).trim();
  if (!/^(0x[0-9a-fA-F]{1,64}|[0-9]{1,78})$/.test(s)) return null;
  const v = BigInt(s);
  return v < (1n << 252n) ? v : null;
}
/** a short string (≤ 31 ASCII chars) as its felt */
export const shortStringFelt = (s: string): bigint => BigInt('0x' + (Buffer.from(s, 'ascii').toString('hex') || '0'));
/** the chain id felt of a CAIP-2 Starknet network (starknet:SN_MAIN → 'SN_MAIN' as a short string), or null */
export function chainIdOf(caip2: string): bigint | null {
  const m = /^starknet:([A-Z0-9_]{1,31})$/.exec(String(caip2));
  return m ? shortStringFelt(m[1]!) : null;
}
/** a chainId the typed data may carry: the hex felt, its decimal, or the raw short string */
const chainFelt = (x: unknown): bigint | null => feltOf(x) ?? (typeof x === 'string' && /^[A-Z0-9_]{1,31}$/.test(x) ? shortStringFelt(x) : null);
/** an address as the one lower-case 0x form a record keeps (64 hex digits), or null */
export const starknetAddress = (x: unknown): string | null => { const v = feltOf(x); return v === null || v === 0n ? null : '0x' + v.toString(16).padStart(64, '0'); };
export const sameFelt = (a: unknown, b: unknown): boolean => { const x = feltOf(a); return x !== null && x === feltOf(b); };
/** a Starknet transaction hash (a felt in hex) */
export const isStarknetTxHash = (s: unknown): boolean => typeof s === 'string' && /^0x[0-9a-fA-F]{1,64}$/.test(s) && feltOf(s) !== null && feltOf(s) !== 0n;

export type StarknetRequirement = { network: string; payTo: string; asset: string; amount: string; feePayer: string; maxTimeoutSeconds: number };
type OutsideExecution = { typedData?: { primaryType?: unknown; domain?: Record<string, unknown>; message?: Record<string, unknown> }; signature?: unknown };
const sameKeys = (o: Record<string, unknown> | undefined, keys: readonly string[]) => Boolean(o) && JSON.stringify(Object.keys(o!).sort()) === JSON.stringify([...keys].sort());

/** null when the payload is a payment of exactly the requirement (spec rules 1, 2, 4, 5, 7 and the payer's own fields), else the
 *  code of the first rule it breaks. The signature itself, the nonce and the balance are the facilitator's (rules 3, 6, 8). */
export function starknetPaymentProblem(payload: Record<string, unknown> | undefined, req: StarknetRequirement, nowS = Math.floor(Date.now() / 1000)): StarknetCode | null {
  const C = STARKNET_CODES;
  const chainId = chainIdOf(req.network); const fee = feltOf(req.feePayer); const from = feltOf(payload?.from);
  let need: bigint; try { need = /^[0-9]+$/.test(req.amount) ? BigInt(req.amount) : -1n; } catch { need = -1n; }
  if (chainId === null || fee === null || fee === 0n || fee === ANY_CALLER || need < 0n || !Number.isInteger(req.maxTimeoutSeconds) || req.maxTimeoutSeconds <= MIN_SETTLE_MARGIN_S) return C.requirements;
  if (from === null || from === 0n || from === fee) return C.payload;
  const oe = payload?.outsideExecution as OutsideExecution | undefined;
  const sig = oe?.signature;
  if (!Array.isArray(sig) || !sig.length || sig.length > MAX_SIGNATURE_FELTS || sig.some((x) => feltOf(x) === null)) return C.payload;
  const td = oe?.typedData; const d = td?.domain; const m = td?.message;
  if (!td || td.primaryType !== 'OutsideExecution' || !sameKeys(d, DOMAIN_KEYS) || !sameKeys(m, MESSAGE_KEYS)) return C.payload;
  if (d!.name !== DOMAIN_NAME || feltOf(d!.version) !== 2n || feltOf(d!.revision) !== 1n || chainFelt(d!.chainId) !== chainId) return C.payload;
  if (feltOf(m!.Caller) !== fee) return C.caller;
  if (feltOf(m!.Nonce) === null) return C.payload;
  const after = feltOf(m!['Execute After']); const before = feltOf(m!['Execute Before']);
  if (after === null || before === null) return C.payload;
  if (after >= BigInt(nowS - SKEW_MARGIN_S)) return C.payload;
  if (before <= BigInt(nowS + MIN_SETTLE_MARGIN_S) || before < BigInt(nowS + req.maxTimeoutSeconds - SKEW_MARGIN_S)) return C.expired;
  if (before > BigInt(nowS + req.maxTimeoutSeconds + SKEW_MARGIN_S)) return C.window;
  const calls = m!.Calls;
  if (!Array.isArray(calls) || calls.length !== 1) return C.payload;
  const call = calls[0] as Record<string, unknown>;
  if (!sameKeys(call, ['Calldata', 'Selector', 'To'])) return C.payload;
  if (!sameFelt(call.To, req.asset)) return C.asset;
  if (feltOf(call.Selector) !== SELECTOR_TRANSFER) return C.payload;
  const cd = call.Calldata;
  if (!Array.isArray(cd) || cd.length !== 3) return C.payload;
  const [to, low, high] = cd.map(feltOf);
  if (to === null || low === null || high === null || low >= U128 || high >= U128) return C.payload;
  if (to !== feltOf(req.payTo)) return C.recipient;
  if (low + (high << 128n) !== need) return C.amount;
  return null;
}
/** the payer (the account that signed) of a Starknet payment, in the one record form, or null */
export const starknetPayerOf = (payload: Record<string, unknown> | undefined): string | null => starknetAddress(payload?.from);
/** the replay key of a Starknet payment: the payer's account and its SNIP-9 nonce (one authorization, whatever its bytes) */
export function starknetAuthorizationId(payload: Record<string, unknown> | undefined, network: string): string | null {
  const from = starknetAddress(payload?.from);
  const nonce = feltOf((payload?.outsideExecution as OutsideExecution | undefined)?.typedData?.message?.Nonce);
  return from && nonce !== null ? `stark|${network}|${from}|0x${nonce.toString(16)}` : null;
}

// ── the chain's own word on a settlement ─────────────────────────────────────────────────────────────────────────────
type StarknetEvent = { from_address?: string; keys?: string[]; data?: string[] };
type Receipt = { execution_status?: string; finality_status?: string; block_number?: number; events?: StarknetEvent[] };
/** the Transfers the asset emitted in a receipt, in either layout (keyed: keys [sel, from, to], data [low, high]; legacy: keys [sel],
 *  data [from, to, low, high]); null when an asset event with the Transfer key fits neither (the spec: fail closed) */
export function transfersOf(events: readonly StarknetEvent[] | undefined, asset: string): { from: bigint; to: bigint; amount: bigint }[] | null {
  const out: { from: bigint; to: bigint; amount: bigint }[] = [];
  for (const e of events ?? []) {
    if (!sameFelt(e.from_address, asset) || feltOf(e.keys?.[0]) !== EVENT_TRANSFER) continue;
    const k = (e.keys ?? []).map(feltOf); const v = (e.data ?? []).map(feltOf);
    const row = k.length === 3 && v.length === 2 ? [k[1], k[2], v[0], v[1]] : k.length === 1 && v.length === 4 ? v : null;
    if (!row || row.some((x) => x === null) || row[2]! >= U128 || row[3]! >= U128) return null;
    out.push({ from: row[0]!, to: row[1]!, amount: row[2]! + (row[3]! << 128n) });
  }
  return out;
}
/** null when the receipt is final, SUCCEEDED, and its only asset Transfer from the payer pays payTo exactly the amount, else the code */
export function receiptProblem(r: Receipt | null | undefined, c: { payTo: string; asset: string; amount: string; from: string }): StarknetCode | null {
  if (!r || typeof r.block_number !== 'number' || !/^ACCEPTED_ON_L[12]$/.test(String(r.finality_status ?? ''))) return STARKNET_CODES.pending;
  if (r.execution_status !== 'SUCCEEDED') return STARKNET_CODES.state;
  const all = transfersOf(r.events, c.asset);
  const payer = feltOf(c.from);
  if (!all || payer === null) return STARKNET_CODES.state;
  const mine = all.filter((t) => t.from === payer);
  if (mine.length !== 1 || mine[0]!.to !== feltOf(c.payTo) || mine[0]!.amount !== BigInt(c.amount)) return STARKNET_CODES.state;
  return null;
}
/** the public RPC of a Starknet network from its row of the chain table (coord chains.cue `starknet.rpc`, vendored chain-kinds.json) */
const tableRpc = (caip2: string | undefined): string => (caip2 ? (chainKinds as unknown as { chains: Record<string, { starknet?: { rpc?: string } }> }).chains[caip2]?.starknet?.rpc ?? '' : '');
/** the RPCs a Starknet read goes to: the deployment's (X402_STARKNET_RPC_URL, comma-separated https URLs) first, then the chain table's */
export const starknetRpcs = (env: Env = process.env, caip2?: string): string[] =>
  [...new Set([...String(env.X402_STARKNET_RPC_URL ?? '').split(','), tableRpc(caip2)].map((u) => u.trim()).filter((u) => /^https:\/\//.test(u)))];
/** null when the chain shows the settlement (receiptProblem), else the code. Read only; waits up to `waitMs` for a final receipt;
 *  never throws: an RPC that does not answer is `settlement_pending`, never a pass. */
export async function confirmStarknetSettlement(c: { tx: string; payTo: string; asset: string; amount: string; from: string; network?: string },
  deps: { rpcs?: readonly string[]; fetchImpl?: typeof fetch; waitMs?: number } = {}): Promise<StarknetCode | null> {
  const doFetch = deps.fetchImpl ?? fetch; const rpcs = deps.rpcs ?? starknetRpcs(process.env, c.network);
  if (!rpcs.length || !isStarknetTxHash(c.tx)) return STARKNET_CODES.rpc;
  const until = Date.now() + Math.max(0, deps.waitMs ?? 60_000);
  for (let i = 0; ; i++) {
    let got: Receipt | null = null;
    for (const u of rpcs.slice(0, 3)) {
      const res = await doFetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'starknet_getTransactionReceipt', params: { transaction_hash: c.tx } }) })
        .then((r) => r.json() as Promise<{ result?: Receipt }>).catch(() => null); // an RPC that does not answer: the next one
      if (res?.result) { got = res.result; break; }
    }
    const why = receiptProblem(got, c);
    if (why !== STARKNET_CODES.pending || Date.now() >= until) return why;
    await new Promise((r) => setTimeout(r, Math.min(4_000, 1_000 * (i + 1))));
  }
}
