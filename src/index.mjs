// Taifoon on Starknet: discover the walls, read a wall's 402, plan the SNIP-9 outside execution the payer's own account signs, have the
// facilitator check it, send it to the wall, then read the grade, the listing, the sale and the proof. Nothing here holds a key, signs
// or settles: the payer signs with its own account (SNIP-12 typed data), and the wall settles through the facilitator its 402 names.
import { readFileSync } from 'node:fs';

/** the network, chain, RPC, token and facilitator, vendored from the coord language (scripts/vendor.mjs) */
export const RAIL = JSON.parse(readFileSync(new URL('../coord-lang/starknet.json', import.meta.url), 'utf8'));
export const SCHEME = RAIL.facilitator.scheme;
/** every asset a wall may quote on this network: the pay token, then the quote tokens */
export const ASSETS = [RAIL.token, ...RAIL.quote_tokens];
/** the ERC-20 `balanceOf` entry point (sn_keccak of its name) */
const BALANCE_OF = '0x2e4263afad30923c891518314c3c95dbe830a16874e8abc5777a9a20b54c76e';

const COORD = () => process.env.TAIFOON_COORD ?? 'https://coord.taifoon.dev';
const FELT = /^0x[0-9a-fA-F]{1,64}$/;
const isFelt = (a) => FELT.test(a ?? '');
export const same = (a, b) => isFelt(a) && isFelt(b) && BigInt(a) === BigInt(b);
const hex = (v) => `0x${BigInt(v).toString(16)}`;
const b64json = (s) => JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
const toB64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');

async function getJson(url, init = {}) {
  const key = process.env.TAIFOON_API_KEY;
  const headers = { ...(key && url.startsWith(COORD()) ? { 'x-api-key': key } : {}), ...init.headers };
  const r = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(30_000) });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = { text: text.slice(0, 500) }; } // a non-JSON answer is kept as text for the refusal reason
  return { status: r.status, headers: r.headers, body };
}
export const coord = async (path, init) => (await getJson(`${COORD()}${path}`, init)).body;

/** the RPC of the network: the coord language's, or STARKNET_RPC */
export const rpcUrl = () => process.env.STARKNET_RPC ?? RAIL.rpc;
export async function rpc(method, params = []) {
  const { body } = await getJson(rpcUrl(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
}

/**
 * The accepts entries of a 402 that pay on Starknet, each checked against the vendored rail; `refused` names the ones that do not.
 * A discovery-document entry is a summary without the window and the fee payer, so `catalog` checks only what it carries.
 */
export function starknetAccepts(accepts = [], { catalog = false } = {}) {
  const ok = []; const refused = [];
  for (const a of accepts) {
    if (a.network !== RAIL.network) continue;
    const why = a.scheme !== SCHEME ? 'invalid_scheme'
      : !ASSETS.some((t) => same(a.asset, t.address)) ? 'asset_mismatch'
      : !/^[1-9][0-9]*$/.test(String(a.amount)) ? 'invalid_payment_requirements'
      : !isFelt(a.payTo) ? 'invalid_payment_requirements'
      : !catalog && !(Number(a.maxTimeoutSeconds) > 0) ? 'invalid_payment_requirements'
      : !catalog && !isFelt(a.extra?.feePayer) ? 'invalid_payment_requirements'
      : null;
    (why ? refused : ok).push(why ? { scheme: a.scheme, reason: why } : a);
  }
  return { ok, refused };
}

/** Every wall in Taifoon's x402 discovery document that takes a payment on Starknet (every wall's Starknet offer is priced at the
 *  facilitator's minimum and settles), with its Starknet accepts entries. */
export async function discover() {
  const d = await coord('/.well-known/x402');
  return (d.resourceCatalog ?? []).map((r) => ({ resource: r.resource, method: r.method, description: r.description, accepts: starknetAccepts(r.accepts, { catalog: true }).ok }))
    .filter((r) => r.accepts.length);
}

/** A wall's live 402: called with no payment, its PAYMENT-REQUIRED terms decoded and its Starknet entries checked. */
export async function terms(url, { method = 'POST', body = {} } = {}) {
  const init = { method, headers: { 'content-type': 'application/json' }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) };
  const r = await getJson(url, init);
  const header = r.headers.get('payment-required');
  const req = header ? b64json(header) : r.body?.x402 ?? r.body;
  const { ok, refused } = starknetAccepts(req?.accepts);
  return { status: r.status, x402Version: req?.x402Version ?? null, resource: req?.resource ?? { url }, accepts: ok, refused };
}

/** the class a class wall's URL names (/v1/x402/class/<class>), or null */
export const classOf = (url) => /\/v1\/x402\/class\/([A-Za-z0-9._-]+)\/?$/.exec(url ?? '')?.[1] ?? null;

/** an account's balance of a token in its units, or null when the chain cannot be read */
export async function balanceOf(account, token = RAIL.token.address) {
  try {
    const [low, high] = await rpc('starknet_call', [{ contract_address: token, entry_point_selector: BALANCE_OF, calldata: [account] }, 'latest']);
    return BigInt(low) + (BigInt(high) << 128n);
  } catch { return null; } // a plan stays readable when the RPC is down: the balance is then null
}

/**
 * The SNIP-9 v2 outside execution the payer's own account signs, as SNIP-12 typed data (starknet.js `account.signMessage`): one transfer
 * of the pay token to the payee, Caller the fee payer the 402 names, a fresh nonce and a window the wall accepts. Built by the coord read
 * /v1/x402/starknet/outside-execution: for a class wall from the wall's own terms (by its class), for any other wall from the pay-token
 * entry of its live 402. Nothing is signed or sent here.
 */
export async function plan(account, { wall, method = 'POST', body = {}, withBalance = true } = {}) {
  if (!isFelt(account) || BigInt(account) === 0n) throw new Error('no_payer');
  const d = await coord(`/v1/x402/starknet/outside-execution?${await termsQuery(wall, { method, body })}&from=${account}`);
  if (!d.ok) throw new Error(d.wall_reason ?? d.reason ?? d.code ?? 'plan_refused');
  const balance = withBalance ? await balanceOf(account, d.accepted.asset) : null;
  return {
    scheme: SCHEME, payer: account, accepted: d.accepted, sign: d.sign,
    balance: balance === null ? null : { units: balance.toString(), enough: balance >= BigInt(d.accepted.amount) },
    typedData: d.typed_data,
  };
}

/** the outside-execution query of a wall: its class for a class wall (or the rail's first door class with no wall), else the fields
 *  of its live 402's Starknet entry in the pay token (or its first Starknet entry) */
async function termsQuery(wall, { method, body }) {
  const cls = classOf(wall);
  if (cls || !wall) return new URLSearchParams({ class: cls ?? RAIL.door_classes[0] }).toString();
  const t = await terms(wall, { method, body });
  const a = t.accepts.find((x) => same(x.asset, RAIL.token.address)) ?? t.accepts[0];
  if (!a) throw new Error('no_starknet_accept');
  return new URLSearchParams({ network: a.network, asset: a.asset, amount: String(a.amount), payTo: a.payTo, feePayer: a.extra.feePayer,
    maxTimeoutSeconds: String(a.maxTimeoutSeconds) }).toString();
}

/** a signature as an array of 0x felts: an array of felts, or the { r, s } of a Stark curve signer */
function feltsOf(signature) {
  const raw = Array.isArray(signature) ? signature : signature?.r !== undefined && signature?.s !== undefined ? [signature.r, signature.s] : null;
  if (!raw?.length || raw.length > 32 || !raw.every((x) => isFelt(String(x)) || /^\d+$/.test(String(x)))) throw new Error('a signature is an array of felts (or { r, s })');
  return raw.map((x) => hex(BigInt(x)));
}

/** the x402 payload of a signed payment: the payer and the outside execution with its signature, checked for shape */
export function paymentPayload({ from, typedData, signature, outsideExecution }) {
  if (!isFelt(from)) throw new Error('the payment needs the payer account in `from`');
  const td = outsideExecution?.typedData ?? typedData;
  if (td && td.primaryType !== 'OutsideExecution') throw new Error('the typed data is not an OutsideExecution');
  return { from, outsideExecution: { ...(td ? { typedData: td } : {}), signature: feltsOf(outsideExecution?.signature ?? signature) } };
}

/** the x402 v2 payment envelope of an accepts entry and its payload */
export const envelope = (accept, payload, resource) => ({ x402Version: 2, ...(resource ? { resource } : {}), accepted: accept, payload });
export const paymentHeader = (env) => toB64(env);
/** the envelope inside a PAYMENT-SIGNATURE value */
export const readPaymentHeader = (value) => b64json(value);

/** The body /verify takes: the standard x402 v2 fields. */
export const facilitatorBody = (env, accept) => ({ x402Version: env.x402Version, paymentPayload: env, paymentRequirements: accept });

/** The facilitator's /verify of a payment: read-only, it changes no state and settles nothing. A refusal comes back as its reason, never a throw. */
export async function verify(accept, payload, resource) {
  const { status, body } = await getJson(`${process.env.TAIFOON_FACILITATOR ?? RAIL.facilitator.url}/verify`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(facilitatorBody(envelope(accept, payload, resource), accept)) });
  const reason = body.invalidReason ?? body.invalid_reason ?? body.invalidMessage ?? body.error ?? body.message ?? body.text ?? null;
  return { status, isValid: body.isValid === true, ...(body.isValid === true ? {} : { reason: String(reason ?? `http_${status}`) }), payer: body.payer ?? null };
}

/** Send a signed payment to the wall; the wall settles it through its facilitator and answers with the work */
export async function pay(url, env, { method = 'POST', body = {} } = {}) {
  const r = await getJson(url, { method, headers: { 'content-type': 'application/json', 'payment-signature': paymentHeader(env) }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) });
  const pr = r.headers.get('payment-response');
  return { status: r.status, settlement: pr ? b64json(pr) : null, body: r.body };
}

/** a grade: the Jev decision a delivery got; with no id, the graded jobs across the layer */
export const grade = (decisionId) => coord(decisionId ? `/v1/judge/decisions/${encodeURIComponent(decisionId)}` : '/v1/jev/jobs');

/** List an agent by the URL of its own card. Returns the request; with `send` and a key it is posted. */
export async function listAgent({ cardUrl, apiKey, send = false }) {
  const request = { method: 'POST', url: `${COORD()}/v1/agents/register`, body: { card_url: cardUrl } };
  if (!send) return { request };
  if (!apiKey) throw new Error('a key is needed to list: POST /v1/register returns a free one');
  const { status, body } = await getJson(request.url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': apiKey }, body: JSON.stringify(request.body) });
  return { request, status, answer: body };
}

/** the state of a sale: what the buyer paid, its grade and the seller's leg; with no id and a seller's key, its own sales */
export const payout = (saleId, { apiKey } = {}) => coord(saleId ? `/v1/resale/sales/${encodeURIComponent(saleId)}` : `/v1/resale/sales${apiKey ? '?mine=1' : ''}`,
  apiKey ? { headers: { 'x-api-key': apiKey } } : undefined);

/** A Starknet block (the newest under the root by default) and its proof under the Taifoon root; with a tx, the tx's proof too */
export async function prove({ block, tx } = {}) {
  const clock = await coord(`/v1/clock/${RAIL.chain_id}`);
  const txProof = tx ? await coord(`/v1/proof/tx/${RAIL.chain_id}/${tx}`) : null;
  const b = block ?? txProof?.block_number ?? clock.ours;
  const p = await coord(`/v1/root/proof/${RAIL.chain_id}/${b}`);
  return {
    network: RAIL.network, clock: { status: clock.status, ours: clock.ours, block_time_s: clock.block_time_s },
    proven: p.proven !== false && (p.block_siblings?.length ?? 0) > 0,
    block: { number: p.block_number, hash: p.block_hash, siblings_to_root: p.block_siblings?.length ?? 0, twig_root: p.twig_root, mini_mmr_root: p.mini_mmr_root },
    ...(txProof ? { tx: { hash: tx, ok: txProof.ok, proven: txProof.proven, finalized: txProof.is_finalized, proof_state: txProof.proof_state, checks: txProof.checks } } : {}),
    read: `${COORD()}/v1/root/proof/${RAIL.chain_id}/${b}`,
  };
}
