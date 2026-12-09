#!/usr/bin/env node
// Taifoon on Starknet. Reads only: nothing here signs, sends or needs a key. Node 18+, no packages.
//   npx @taifoon/starknet [all|terms|proof|bounds|plan|help] [--json]
import { readFileSync } from 'node:fs';

// every sentence the CLI prints, by key (bin/text.json)
const TEXT = JSON.parse(readFileSync(new URL('./text.json', import.meta.url), 'utf8'));
const COORD = process.env.COORD ?? 'https://coord.taifoon.dev';
const MAIN_RPC = process.env.STARKNET_RPC ?? 'https://starknet-rpc.publicnode.com';
const SEPOLIA_RPC = process.env.STARKNET_SEPOLIA_RPC ?? 'https://starknet-sepolia-rpc.publicnode.com';
const CHAIN = 1000007;
const DEPLOY_BLOCK = 19080713;
const WALL = 'data.onchain_query';
const CLAIMS = '0x07907e29bdd85b5d7466896fab340d8f22b735edbb5fdec669ac955f5dff0c80';
const SEL = {
  caps: '0x150cfd309742b232758f6fd020ab8fe6f527ff8e28e77b90916195cf48db753',
  paused: '0x235723ac350a69d2a92d3703f17439cbaadf2f093a21ba5bf5f1a53eb2a14d9',
  funds_from: '0x211a871fc85e050290db16635ff9b9b5e1d9cb6ca8498a1892fe3cc30658613',
  token: '0x39b0454cadcb5884dd3faa6ba975da4d2459aa3f11d31291a25a8358f84946d',
  allowance: '0x1e888a1026b19c8c0b57c72d63ed1737106aa10034105b980ba117bd0c29fe1',
};
const EVENT = {
  CapsSet: '0x19969ff1eb00bfdec69a9aba46b39977d76563a535c450eb88c1abd5fc220b5',
  SignerSet: '0x28d9bf968c3395c82bbeffef2fe10d4d3b8bc70c72e0d3784364b5a7dd609b4',
  RootPublished: '0x124096499edb97f4cb9f665baae37d57121bca69163b2ad3642b0304e1c8c5e',
  Claimed: '0x35cc0235f835cc84da50813dc84eb10a75e24a21d74d6d86278c0f037cb7429',
};

const JSON_OUT = process.argv.includes('--json');
const ARGS = process.argv.slice(2).filter((a) => a !== '--json');
const norm = (h) => `0x${BigInt(h).toString(16)}`;
const u256 = (lo, hi) => BigInt(lo) + (BigInt(hi) << 128n);
const unit = (n, dec, sym) => `${Number(n) / 10 ** dec} ${sym}`;

async function coord(path) {
  const r = await fetch(`${COORD}${path}`);
  return r.json();
}

async function rpc(url, method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
}

async function terms() {
  const d = await coord(`/v1/x402/starknet/terms/${WALL}`);
  if (!d.ok) throw new Error(`terms: ${JSON.stringify(d).slice(0, 120)}`);
  return {
    network: d.network, open: d.open, ...(d.open ? {} : { reason: d.reason }),
    accepts: d.accepts.map((a) => ({ scheme: a.scheme, network: a.network, amount: a.amount, asset: a.asset, payTo: a.payTo, maxTimeoutSeconds: a.maxTimeoutSeconds, feePayer: a.extra?.feePayer })),
    read: `${COORD}/v1/x402/starknet/terms/${WALL}`,
  };
}

/** the transaction to prove: the one you name, else the first one of the newest block accepted on L1 */
async function proofTx() {
  if (ARGS[0] === 'proof' && ARGS[1]) return ARGS[1];
  const b = await rpc(MAIN_RPC, 'starknet_getBlockWithTxHashes', ['l1_accepted']);
  if (!b.transactions?.length) throw new Error(`proof: block ${b.block_number} carries no transaction; name one: proof <tx>`);
  return b.transactions[0];
}

async function proof() {
  const PROOF_TX = await proofTx();
  const d = await coord(`/v1/proof/tx/${CHAIN}/${PROOF_TX}`);
  const s = await coord(`/v1/x402/starknet/settlement/${PROOF_TX}`);
  const c = await coord(`/v1/clock/${CHAIN}`);
  const b = await coord(`/v1/root/proof/${CHAIN}/${d.block_number}`);
  return {
    tx: PROOF_TX, explorer: `https://voyager.online/tx/${PROOF_TX}`,
    ok: d.ok, block: d.block_number, finalized: d.is_finalized, proven: d.proven, proof_state: d.proof_state, checks: d.checks,
    settlement: { final: s.final, accepted_on_l1: s.accepted_on_l1 },
    block_proof: { hash: b?.block_hash, siblings_to_root: b?.block_siblings?.length },
    clock: { status: c.status, ours: c.ours, block_time_s: c.block_time_s },
  };
}

async function bounds() {
  const block = await rpc(SEPOLIA_RPC, 'starknet_blockNumber', []);
  const at = { block_number: block };
  const call = (to, sel, data = []) => rpc(SEPOLIA_RPC, 'starknet_call', [{ contract_address: to, entry_point_selector: sel, calldata: data }, at]);
  const [caps, paused, fundsFrom, token] = await Promise.all([call(CLAIMS, SEL.caps), call(CLAIMS, SEL.paused), call(CLAIMS, SEL.funds_from), call(CLAIMS, SEL.token)]);
  const allowance = await call(token[0], SEL.allowance, [fundsFrom[0], CLAIMS]);
  const events = [];
  let continuation;
  do {
    const page = await rpc(SEPOLIA_RPC, 'starknet_getEvents', [{ address: CLAIMS, from_block: { block_number: DEPLOY_BLOCK }, to_block: at, chunk_size: 100, ...(continuation ? { continuation_token: continuation } : {}) }]);
    events.push(...page.events);
    continuation = page.continuation_token;
  } while (continuation);
  const named = (e) => Object.keys(EVENT).find((k) => norm(EVENT[k]) === norm(e.keys[0]));
  const history = events.filter((e) => named(e) === 'CapsSet').map((e) => ({
    event: 'CapsSet', block: e.block_number, tx: e.transaction_hash, per_claim_cap: u256(e.data[0], e.data[1]).toString(), per_day_cap: u256(e.data[2], e.data[3]).toString(),
  }));
  return {
    network: 'starknet:SN_SEPOLIA', contract: CLAIMS, read_at: new Date().toISOString(), block: Number(block),
    per_claim_cap: u256(caps[0], caps[1]).toString(), per_day_cap: u256(caps[2], caps[3]).toString(),
    paused: BigInt(paused[0]) === 1n,
    allowance: u256(allowance[0], allowance[1]).toString(),
    roots_published: events.filter((e) => named(e) === 'RootPublished').length,
    claims_paid: events.filter((e) => named(e) === 'Claimed').length,
    history,
    who_can_change: TEXT.who_can_change,
    read_page: `https://sepolia.voyager.online/contract/${CLAIMS}`,
  };
}

async function plan() {
  const from = ARGS[0] === 'plan' ? ARGS[1] : undefined;
  if (!from) return { note: TEXT.plan_needs_account };
  const d = await coord(`/v1/x402/starknet/outside-execution?class=${WALL}&from=${from}`);
  if (!d.ok && d.reason === 'wall_not_open') return { open: false, reason: d.wall_reason ?? d.reason, note: TEXT.wall_closed, terms: d.terms };
  if (!d.ok) throw new Error(`outside-execution: ${JSON.stringify(d).slice(0, 160)}`);
  const a = d.accepted;
  return {
    note: TEXT.plan_typed_data,
    payer: d.payer, pays: { amount: a.amount, asset: a.asset, payTo: a.payTo, feePayer: a.extra?.feePayer }, typed_data: d.typed_data,
  };
}

const sections = { terms, proof, bounds, plan };
const arg = ARGS[0] ?? 'all';
if (arg === 'help' || arg === '--help' || !(arg === 'all' || sections[arg])) {
  console.log('npx @taifoon/starknet [all|terms|proof|bounds|plan [your-account]] [--json]\n  terms   the live HTTP 402 terms of a wall on Starknet (USDC and STRK)\n  proof [tx]  a Starknet transaction (yours, or one of the newest L1-final block) and its proof under the Taifoon root\n  bounds  the seller-claims contract\'s caps, pause state, allowance and CapsSet history, read from Sepolia\n  plan    the payment your account would sign; nothing is signed or sent\n  --json  one compact JSON object per command, {"<command>": result} or {"<command>": {"error": …}}');
  process.exit(arg === 'help' || arg === '--help' ? 0 : 1);
}
for (const name of arg === 'all' ? Object.keys(sections) : [arg]) {
  if (!JSON_OUT) console.log(`# ${name}`);
  try {
    const r = await sections[name]();
    console.log(JSON_OUT ? JSON.stringify({ [name]: r }) : JSON.stringify(r, null, 2));
  } catch (e) {
    console.log(JSON_OUT ? JSON.stringify({ [name]: { error: e.message } }) : `# ${name} failed: ${e.message}`);
    process.exitCode = 1;
  }
}
