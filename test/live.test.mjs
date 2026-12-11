// Live, against Starknet mainnet and Taifoon's public endpoints (LIVE=1). Reads only: nothing is signed, sent or paid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAIL, SCHEME, balanceOf, discover, plan, prove, rpc, terms, verify } from '../src/index.mjs';

const live = { skip: process.env.LIVE !== '1' && 'set LIVE=1 to read the live endpoints' };
const PAYER = '0x1111111111111111111111111111111111111111';
const first = async () => {
  const walls = await discover();
  assert.ok(walls.length > 0);
  return walls.find((x) => x.method === 'POST' && x.resource.includes('/v1/x402/class/')) ?? walls[0];
};
const payEntry = (t) => t.accepts.find((a) => BigInt(a.asset) === BigInt(RAIL.token.address));

test('the chain answers as the vendored rail says: its chain id and the token\'s decimals', live, async () => {
  assert.equal(await rpc('starknet_chainId'), `0x${Buffer.from(RAIL.network.split(':')[1]).toString('hex')}`);
  const d = await rpc('starknet_call', [{ contract_address: RAIL.token.address, entry_point_selector: '0x4c4fb1ab068f6039d5780c68dd0fa2f8742cceb3426d19667778ca7f3518a9', calldata: [] }, 'latest']);
  assert.equal(Number(BigInt(d[0])), RAIL.token.decimals);
});

test('the discovery document lists walls that take Starknet, and a wall answers 402 with an exact entry', live, async () => {
  const w = await first();
  const t = await terms(w.resource, { method: w.method });
  assert.equal(t.status, 402);
  assert.ok(t.accepts.some((a) => a.scheme === SCHEME));
  assert.ok(payEntry(t));
});

test('a plan is typed data for the account, its balance is read from the chain, and nothing is signed', live, async () => {
  const w = await first();
  const p = await plan(PAYER, { wall: w.resource });
  assert.equal(p.typedData.primaryType, 'OutsideExecution');
  assert.equal(p.typedData.domain.chainId, `0x${Buffer.from(RAIL.network.split(':')[1]).toString('hex')}`);
  assert.equal(typeof p.balance.units, 'string');
  assert.equal(await balanceOf(PAYER), BigInt(p.balance.units));
});

test('the facilitator refuses an unsigned payment with a reason, and does not crash', live, async () => {
  const w = await first();
  const t = await terms(w.resource, { method: w.method });
  const accept = payEntry(t);
  const p = await plan(PAYER, { wall: w.resource, withBalance: false });
  const v = await verify(accept, { from: PAYER, outsideExecution: { typedData: p.typedData, signature: ['0x1', '0x1'] } }, t.resource);
  assert.equal(v.isValid, false);
  assert.ok(v.reason.length > 0);
});

test('a Starknet block is proven under the Taifoon root', live, async () => {
  const p = await prove();
  assert.equal(p.network, RAIL.network);
  assert.match(p.block.hash, /^0x[0-9a-f]+$/);
  assert.ok(p.block.siblings_to_root > 0);
  assert.equal(p.proven, true);
});
