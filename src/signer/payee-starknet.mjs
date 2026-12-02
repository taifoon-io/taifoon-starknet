// coord-sign/payee-starknet.mjs — (coord lang/cue/pay-in.cue own_rail_payees["starknet:SN_MAIN"], the purpose
// payee.starknet of sign-board.cue): the rule sign-payee-starknet of the one signer. The ONE vault funds the Starknet payee's deployment
// over CCTP V2 from Base, and this rule signs only that leg's two Base calls, each checked word by word against the register:
//   approve(token_messenger, units)  on the fund's asset, 0 < units <= fund.max_units;
//   depositForBurn(units, destination_domain, payee, asset, payee, max_fee, min_finality_threshold)  on the token messenger, the payee both
//   mint recipient and destination caller, max_fee <= fund.max_fee_units.
// Any other target, function or byte is refused. The asker sends the calldata; the signer signs it only when it equals the canonical
// encoding it rebuilds from the register, so a dirty high bit, a trailing byte or a hook never reaches KMS. Each call is signed once per
// payee network (fund.times is 1), at the vault's nonce read by the signer.
// or the payee's own DEPLOY_ACCOUNT v3 ({ network, resource_bounds }), whose hash the signer recomputes from
// payee_fund.deploy (starknet-deploy.mjs) and signs once per payee network, the bounds' most fee at most max_fee_fri. Pure.
import { addrWord, sel, word } from './eip712.mjs';
import { boundsOf, chainIdOf, deployAccountHash, deployOf, maxFeeOf } from './starknet-deploy.mjs';
import { evmTx, vaultNonceKey } from './rules.mjs'; // used at call time only, so the import cycle with rules.mjs resolves

const G = 'sign-payee-starknet';
/** the fields a payee funding request carries, and nothing else */
export const PAYEE_FUND_KEYS = 'chain,data,to';
/** the fields a payee deploy request carries, and nothing else */
export const PAYEE_DEPLOY_KEYS = 'network,resource_bounds';
/** the reasons a payee funding request is refused (a closed set) */
export const PAYEE_FUND_REFUSALS = Object.freeze(['fund_unread', 'body_rejected', 'chain_not_source', 'call_not_allowed', 'calldata_not_canonical',
  'amount_rejected', 'amount_cap', 'spender_not_messenger', 'token_not_pinned', 'domain_not_pinned', 'recipient_not_payee', 'caller_not_payee',
  'fee_cap', 'finality_not_pinned', 'no_read', 'gas_cap', 'deploy_unread', 'deploy_key_not_vault', 'network_not_payee', 'bounds_rejected', 'deploy_fee_cap']);
export const PAYEE_FUND_SEL = Object.freeze({
  approve: sel('approve(address,uint256)'),
  burn: sel('depositForBurn(uint256,uint32,bytes32,address,bytes32,uint256,uint32)'),
});
const no = (reason, extra = {}) => ({ ok: false, guard: G, why: reason, reason, ...extra });
const lc = (a) => String(a ?? '').toLowerCase();
const ADDR = /^0x[0-9a-f]{40}$/;
const FELT = /^0x[0-9a-f]{64}$/;
const HEX = /^0x(?:[0-9a-f]{2})*$/;
const WORD = 32;

/** the payee as a bytes32 word (a Starknet address is a felt, 32 bytes big-endian) */
const feltWord = (felt) => Buffer.from(felt.slice(2), 'hex');
const wordAt = (args, i) => args.subarray(i * WORD, (i + 1) * WORD);
const uintAt = (args, i) => BigInt(`0x${wordAt(args, i).toString('hex')}`);
const addrAt = (args, i) => `0x${wordAt(args, i).subarray(12).toString('hex')}`;

/** the register's block of a payee funding, checked for the fields the rule reads: { ok, pf, chain } or a refusal (pure) */
export function payeeFundOf(purpose) {
  const pf = purpose?.payee_fund; const f = pf?.fund;
  if (!pf || !f || f.protocol !== 'cctp-v2' || f.mint_recipient !== 'payee' || f.destination_caller !== 'payee' || f.times !== 1) return no('fund_unread');
  if (!FELT.test(lc(pf.payee)) || !ADDR.test(lc(pf.from)) || !ADDR.test(lc(f.asset)) || !ADDR.test(lc(f.token_messenger))) return no('fund_unread');
  const chain = /^eip155:([1-9][0-9]*)$/.exec(String(f.network ?? ''))?.[1];
  if (!chain || !pf.networks?.[chain]) return no('fund_unread');
  // every whole number of the fund block the rule reads is present, whole and not negative; the cap is above 0
  if (![f.destination_domain, f.source_domain, f.min_finality_threshold, f.max_fee_units, f.max_units].every((n) => Number.isSafeInteger(n) && n >= 0)) return no('fund_unread');
  if (f.max_units <= 0) return no('fund_unread');
  return { ok: true, pf, chain };
}

/** approve(token_messenger, units) on the fund's asset: { ok, kind, units } or a refusal (pure) */
function approveOf(f, args) {
  if (args.length !== 2 * WORD) return no('calldata_not_canonical');
  const spender = addrAt(args, 0); const units = uintAt(args, 1);
  if (!Buffer.concat([addrWord(spender), word(units)]).equals(args)) return no('calldata_not_canonical');
  if (spender !== lc(f.token_messenger)) return no('spender_not_messenger');
  if (units === 0n) return no('amount_rejected');
  if (units > BigInt(f.max_units)) return no('amount_cap', { cap: String(f.max_units) });
  return { ok: true, kind: 'approve', units };
}

/** depositForBurn on the token messenger, every word the register's: { ok, kind, units } or a refusal (pure) */
function burnOf(pf, f, args) {
  if (args.length !== 7 * WORD) return no('calldata_not_canonical');
  const units = uintAt(args, 0); const domain = uintAt(args, 1); const token = addrAt(args, 3); const fee = uintAt(args, 5); const finality = uintAt(args, 6);
  const canonical = Buffer.concat([word(units), word(domain), wordAt(args, 2), addrWord(token), wordAt(args, 4), word(fee), word(finality)]);
  if (!canonical.equals(args) || domain > 0xffffffffn || finality > 0xffffffffn) return no('calldata_not_canonical');
  const payee = feltWord(lc(pf.payee));
  if (domain !== BigInt(f.destination_domain)) return no('domain_not_pinned', { domain: f.destination_domain });
  if (!wordAt(args, 2).equals(payee)) return no('recipient_not_payee');
  if (token !== lc(f.asset)) return no('token_not_pinned');
  if (!wordAt(args, 4).equals(payee)) return no('caller_not_payee');
  if (fee > BigInt(f.max_fee_units)) return no('fee_cap', { cap: String(f.max_fee_units) });
  if (finality !== BigInt(f.min_finality_threshold)) return no('finality_not_pinned', { threshold: f.min_finality_threshold });
  if (units === 0n) return no('amount_rejected');
  if (units > BigInt(f.max_units)) return no('amount_cap', { cap: String(f.max_units) });
  return { ok: true, kind: 'burn', units };
}

/** the call a request names, decoded against the register: { ok, kind, units } or a refusal (pure) */
export function payeeFundCallOf(pf, to, data) {
  const f = pf.fund; const bytes = Buffer.from(data.slice(2), 'hex');
  if (bytes.length < 4) return no('call_not_allowed');
  const head = bytes.subarray(0, 4); const args = bytes.subarray(4);
  if (to === lc(f.asset) && head.equals(PAYEE_FUND_SEL.approve)) return approveOf(f, args);
  if (to === lc(f.token_messenger) && head.equals(PAYEE_FUND_SEL.burn)) return burnOf(pf, f, args);
  return no('call_not_allowed');
}

/** the once-only key of a payee funding call: one approve and one burn per payee network, ever */
export const payeeFundKey = (purpose, kind) => `${purpose.id}:${kind}:${purpose.payee_fund.network}`;

/** the payee's DEPLOY_ACCOUNT: { network, resource_bounds } → its transaction hash to sign (read as a u256), or a reason (pure) */
export function payeeDeployOf(purpose, q) {
  const pf = purpose.payee_fund; const r = deployOf(pf);
  if (!r.ok) return no(r.key ? 'deploy_key_not_vault' : 'deploy_unread');
  if (q.network !== pf.network) return no('network_not_payee', { network: pf.network });
  const b = boundsOf(q.resource_bounds); if (!b.ok) return no('bounds_rejected', { field: b.field });
  const fee = maxFeeOf(b.bounds); if (fee > BigInt(r.d.max_fee_fri)) return no('deploy_fee_cap', { cap: String(BigInt(r.d.max_fee_fri)), fee: String(fee) });
  const h = deployAccountHash({ address: pf.payee, class_hash: r.d.class_hash, salt: r.d.salt, calldata: r.calldata, chain_id: chainIdOf(pf.network),
    nonce: BigInt(r.d.nonce), tip: BigInt(r.d.tip), bounds: b.bounds, nonce_da: r.d.nonce_da, fee_da: r.d.fee_da });
  const digest = `0x${h.toString(16).padStart(64, '0')}`;
  return { ok: true, message: Buffer.from(digest.slice(2), 'hex'), spend: [payeeFundKey(purpose, 'deploy')],
    vault_message: { kind: 'starknet.deploy_account', digest }, payee_fund: { kind: 'deploy', max_fee_fri: String(fee), network: pf.network } };
}

/** the rule: { chain, to, data } and the signer's read of the vault (facts.account: nonce, base fee) → the transaction to sign, or
 *  { network, resource_bounds } → the payee's DEPLOY_ACCOUNT hash; otherwise a reason */
export function payeeStarknetGuard({ purpose, request: q, facts }) {
  const r = payeeFundOf(purpose); if (!r.ok) return r;
  if (q && typeof q === 'object' && !Array.isArray(q) && Object.keys(q).sort().join(',') === PAYEE_DEPLOY_KEYS) return payeeDeployOf(purpose, q);
  if (!q || typeof q !== 'object' || Array.isArray(q) || Object.keys(q).sort().join(',') !== PAYEE_FUND_KEYS) return no('body_rejected', { keys: PAYEE_FUND_KEYS });
  if (String(q.chain) !== r.chain) return no('chain_not_source', { chain: r.chain });
  const to = lc(q.to); const data = lc(q.data);
  if (!ADDR.test(to) || typeof q.data !== 'string' || !HEX.test(data)) return no('body_rejected', { field: !ADDR.test(to) ? 'to' : 'data' });
  const c = payeeFundCallOf(r.pf, to, data); if (!c.ok) return c;
  const net = r.pf.networks[r.chain]; const a = facts?.account;
  if (!a) return no('no_read', { read: 'account' });
  if (BigInt(a.base_fee) > BigInt(net.max_fee_per_gas)) return no('gas_cap', { max_fee_per_gas: String(net.max_fee_per_gas) });
  const { tx, hash } = evmTx({ ...net, chain: Number(r.chain) }, to, Buffer.from(data.slice(2), 'hex'), a.nonce);
  return { ok: true, message: hash, vault_tx: tx, spend: [vaultNonceKey(purpose, r.chain, a.nonce), payeeFundKey(purpose, c.kind)],
    payee_fund: { kind: c.kind, units: String(c.units), network: r.pf.network } };
}
