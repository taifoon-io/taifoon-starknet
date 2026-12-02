// coord-sign/starknet-deploy.mjs — (coord lang/cue/sign.cue payee.starknet payee_fund.deploy): the Starknet payee's
// own DEPLOY_ACCOUNT v3, signed once by the ONE vault key, which is the account's signer (OpenZeppelin EthAccountUpgradeable). The signer
// recomputes the transaction hash itself from the register (class hash, salt, public key, the network's chain id, nonce 0, tip 0, no
// paymaster data, both data availability modes L1) and the request's resource bounds only, and signs that hash read as a u256. The
// bounds' most fee is at most the register's max_fee_fri. Poseidon is StarkWare's Hades permutation (width 3, 8 full and 83 partial
// rounds, x^3, round constants sha256("Hades" i) mod p), written here so the bundle needs no npm dependency; its test holds every hash
// equal to starknet.js. Pure.
import { createHash } from 'node:crypto';
import { addressOf } from './secp.mjs';

/** the Starknet field: 2^251 + 17 * 2^192 + 1 */
export const FELT_P = 2n ** 251n + 17n * 2n ** 192n + 1n;
const md = (a) => ((a % FELT_P) + FELT_P) % FELT_P;
const FULL = 8; const PARTIAL = 83;
const MDS = [[3n, 1n, 1n], [1n, -1n, 1n], [1n, 1n, -2n]];
let RC = null;
const roundConstants = => (RC ??= Array.from({ length: FULL + PARTIAL }, (_, i) => [0, 1, 2].map((j) => md(BigInt(`0x${createHash('sha256').update(`Hades${3 * i + j}`).digest('hex')}`)))));
const cube = (x) => md(x * x * x);

/** the Hades permutation of a width-3 state */
export function hades(state) {
  const rc = roundConstants(); let s = state.map(md);
  for (let r = 0; r < FULL + PARTIAL; r++) {
    const full = r < FULL / 2 || r >= FULL / 2 + PARTIAL;
    s = s.map((x, j) => md(x + rc[r][j]));
    s = full ? s.map(cube) : [s[0], s[1], cube(s[2])];
    s = MDS.map((row) => md(row.reduce((t, m, j) => t + m * s[j], 0n)));
  }
  return s;
}

/** Poseidon of many felts: rate 2, padded with 1 and then 0 to an even length */
export function poseidonMany(values) {
  const v = [...values.map(BigInt), 1n]; if (v.length % 2) v.push(0n);
  let s = [0n, 0n, 0n];
  for (let i = 0; i < v.length; i += 2) s = hades([s[0] + v[i], s[1] + v[i + 1], s[2]]);
  return s[0];
}

const feltOf = (text) => BigInt(`0x${Buffer.from(text, 'utf8').toString('hex')}`);
const DEPLOY_ACCOUNT = feltOf('deploy_account');
const GAS = Object.freeze({ l1_gas: feltOf('L1_GAS'), l2_gas: feltOf('L2_GAS'), l1_data_gas: feltOf('L1_DATA') });
const DA = Object.freeze({ L1: 0n, L2: 1n });
/** the resource names a deploy's bounds carry, in the order the fee field hashes them */
export const BOUND_KEYS = Object.freeze(Object.keys(GAS));

/** the chain id felt of a starknet:<name> network (the chain names itself by that short string) */
export const chainIdOf = (network) => feltOf(String(network).replace(/^starknet:/, ''));

/** the EthAccount constructor calldata: the uncompressed key's x and y, each a u256 as (low, high) */
export function ethAccountCalldata(publicKey) {
  const h = String(publicKey).toLowerCase(); if (!/^0x04[0-9a-f]{128}$/.test(h)) throw new Error('public_key_not_uncompressed');
  const lo = (n) => n & (2n ** 128n - 1n); const hi = (n) => n >> 128n;
  const x = BigInt(`0x${h.slice(4, 68)}`); const y = BigInt(`0x${h.slice(68)}`);
  return [lo(x), hi(x), lo(y), hi(y)];
}

/** the most a transaction may cost under its bounds, in fri */
export const maxFeeOf = (bounds) => BOUND_KEYS.reduce((t, k) => t + BigInt(bounds[k].max_amount) * BigInt(bounds[k].max_price_per_unit), 0n);

/** the DEPLOY_ACCOUNT v3 transaction hash */
export function deployAccountHash({ address, class_hash, salt, calldata, chain_id, nonce = 0n, tip = 0n, bounds, nonce_da = 'L1', fee_da = 'L1', paymaster_data = [] }) {
  const fee = poseidonMany([BigInt(tip), ...BOUND_KEYS.map((k) => (GAS[k] << 192n) + (BigInt(bounds[k].max_amount) << 128n) + BigInt(bounds[k].max_price_per_unit))]);
  return poseidonMany([DEPLOY_ACCOUNT, 3n, BigInt(address), fee, poseidonMany(paymaster_data), BigInt(chain_id), BigInt(nonce),
    (DA[nonce_da] << 32n) + DA[fee_da], poseidonMany(calldata), BigInt(class_hash), BigInt(salt)]);
}

const UINT = /^(0|[1-9][0-9]{0,38})$/;
/** a request's resource bounds, each a decimal amount under 2^64 and a decimal price under 2^128: { ok, bounds } | { ok: false, field } */
export function boundsOf(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).sort().join(',') !== [...BOUND_KEYS].sort().join(',')) return { ok: false, field: 'resource_bounds' };
  const out = {};
  for (const k of BOUND_KEYS) {
    const r = b[k];
    if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).sort().join(',') !== 'max_amount,max_price_per_unit') return { ok: false, field: k };
    if (!UINT.test(String(r.max_amount)) || !UINT.test(String(r.max_price_per_unit))) return { ok: false, field: k };
    const amount = BigInt(r.max_amount); const price = BigInt(r.max_price_per_unit);
    if (amount >= 2n ** 64n || price >= 2n ** 128n) return { ok: false, field: k };
    out[k] = { max_amount: amount, max_price_per_unit: price };
  }
  return { ok: true, bounds: out };
}

/** the register's deploy block, checked: its key is the ONE vault's (`from`), every word pinned: { ok, d, calldata } | { ok: false } */
export function deployOf(pf) {
  const d = pf?.deploy; const felt = (x) => /^0x[0-9a-f]{1,64}$/.test(String(x ?? '')) && BigInt(x) < FELT_P;
  if (!d || !felt(d.class_hash) || !felt(d.salt) || !felt(pf.payee) || !/^starknet:[A-Z0-9_]{1,31}$/.test(String(pf.network ?? ''))) return { ok: false };
  if (d.version !== 3 || d.nonce !== 0 || d.tip !== 0 || d.nonce_da !== 'L1' || d.fee_da !== 'L1' || !Number.isInteger(d.max_fee_fri) || d.max_fee_fri <= 0) return { ok: false };
  let calldata; try { calldata = ethAccountCalldata(d.public_key); } catch { return { ok: false }; } // a key that is not one: the block is unread
  const h = String(d.public_key).toLowerCase();
  if (addressOf([BigInt(`0x${h.slice(4, 68)}`), BigInt(`0x${h.slice(68)}`)]) !== String(pf.from).toLowerCase()) return { ok: false, key: true };
  return { ok: true, d, calldata };
}
