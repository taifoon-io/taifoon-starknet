#!/usr/bin/env node
// Every step of an x402 payment on Starknet mainnet, each called on its own. Nothing here holds a key or sends a transaction:
// the plan step returns typed data for YOUR account to sign; the trace step reads a transaction you or a facilitator sent.
//   node demo/pay-flow.mjs account [address]       the account's class hash and nonce (is it the pinned OpenZeppelin class?)
//   node demo/pay-flow.mjs quote <wall-class>      the wall's 402 terms on Starknet (asset, amount, payTo, extra.feePayer)
//   node demo/pay-flow.mjs plan <wall-class> <your-account>   the SNIP-12 typed data your account signs (unsigned)
//   node demo/pay-flow.mjs trace <tx-hash>         the receipt on Starknet, its decoded transfers, and its proof under the Taifoon root
//   node demo/pay-flow.mjs latest [depth]          a recent block (depth blocks under the tip, default 50) and its first transaction, to prove or trace
import { starknet } from '@taifoon/cli/starknet';

const RPC = process.env.STARKNET_RPC ?? 'https://starknet-rpc.publicnode.com';
const COORD = 'https://coord.taifoon.dev';
const TOKENS = { '0x4718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d': ['STRK', 18], '0x33068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb': ['USDC', 6] };
const TRANSFER = '0x99cd8bde557814842a3121e8ddfd433a539b8c9f14bf31ebf108d12e6196e9';
/** the Taifoon payee, as the wall states it in its terms */
const payee = async () => (await fetch(`${COORD}/v1/x402/starknet/terms/data.onchain_query`).then((r) => r.json())).accepts?.[0]?.payTo;
const norm = (h) => `0x${BigInt(h).toString(16)}`;

async function rpc(method, params) {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
}

const steps = {
  async latest(depth = '50') {
    const n = Number(await rpc('starknet_blockNumber', [])) - Number(depth);
    const b = await rpc('starknet_getBlockWithTxHashes', [{ block_number: n }]);
    return { block: b.block_number, tx: b.transactions?.[0] ?? null };
  },
  async account(addr) {
    addr ??= await payee();
    const [classHash, nonce] = await Promise.all([rpc('starknet_getClassHashAt', ['latest', addr]), rpc('starknet_getNonce', ['latest', addr])]);
    return { address: addr, class_hash: classHash, nonce: BigInt(nonce).toString(), source: 'cairo/openzeppelin-v3.0.0 (EthAccountUpgradeable) when class_hash is 0xb5bcc16b…3d7c' };
  },
  async quote(wall) { return starknet.quote({ wall }); },
  async plan(wall, from) { return starknet.pay({ wall, from }); },
  async trace(tx) {
    const ours = norm(await payee());
    const rc = await rpc('starknet_getTransactionReceipt', [tx]);
    const transfers = (rc.events ?? []).filter((e) => norm(e.keys?.[0] ?? '0x0') === norm(TRANSFER)).map((e) => {
      const [sym, dec] = TOKENS[norm(e.from_address)] ?? ['?', 0];
      const [from, to, low, high] = e.keys.length > 1 ? [e.keys[1], e.keys[2], e.data[0], e.data[1]] : e.data;
      const units = BigInt(low) + (BigInt(high ?? 0) << 128n);
      return { token: sym, from: norm(from), to: norm(to), amount: dec ? Number(units) / 10 ** dec : units.toString(), to_payee: norm(to) === ours };
    });
    const proof = await fetch(`${COORD}/v1/chain/1000007/tx/${tx}/receipt`).then((r) => r.json()).catch((e) => ({ error: e.message }));
    return { tx, type: rc.type, execution_status: rc.execution_status, finality: rc.finality_status, block: rc.block_number, fee: rc.actual_fee, transfers,
      taifoon_proof: proof?.proof ?? proof?.reason ?? proof?.error ?? proof, proof_url: `${COORD}/v1/chain/1000007/tx/${tx}/receipt` };
  },
};

const [step, ...args] = process.argv.slice(2);
if (!steps[step]) { console.error('steps: latest | account | quote | plan | trace (see the top of this file)'); process.exit(2); }
console.log(JSON.stringify(await steps[step](...args), (_, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
