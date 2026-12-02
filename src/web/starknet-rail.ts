// taifoon-web src/lib/x402-facilitator.ts: the Starknet terms a wall puts in its 402: asset, payee, facilitator and its fee payer,
// one accept per token (USDC, then STRK at the oracle rate when a facilitator settles it).
export type StarknetFacilitator = { id: string; url: string; feePayer: string; topLevelV2: boolean };
export type StarknetNet = { caip2: string; asset: string; payTo: string; facilitator: StarknetFacilitator; testnet: boolean };
const SETTLE_PAY_TOKENS = (SETTLE_RULE as unknown as { pay_tokens: Record<string, { address: string }> }).pay_tokens;
const isStarknetNetwork = (s: string) => /^starknet:[A-Z0-9_]{1,31}$/.test(s);
const isFeltAddress = (s: string) => /^0x[0-9a-fA-F]{1,64}$/.test(s) && !/^0x0*$/.test(s);
const sameFeltHex = (a: string, b: string) => isFeltAddress(a) && isFeltAddress(b) && BigInt(a) === BigInt(b);
export function starknetNet(env: Env = process.env, feePayer?: string | null): StarknetNet | null {
  const mode = String(env.X402_STARKNET ?? '').trim().toLowerCase();
  if (mode === 'testnet') {
    if (env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production') return null;
    const [caip2, asset, payTo, url, fee] = ['NETWORK', 'ASSET', 'PAY_TO', 'FACILITATOR', 'FEE_PAYER'].map((k) => String(env[`X402_STARKNET_${k}`] ?? '').trim());
    if (!isStarknetNetwork(caip2!) || !isFeltAddress(asset!) || !isFeltAddress(payTo!) || !isFeltAddress(fee!) || !/^https:\/\/\S+$/.test(url!)) return null;
    return { caip2: caip2!, asset: asset!, payTo: payTo!, testnet: true, facilitator: { id: 'testnet', url: url!.replace(/\/+$/, ''), feePayer: fee!, topLevelV2: false } };
  }
  if (mode !== 'mainnet') return null;
  const tok = Object.entries(SETTLE_PAY_TOKENS).find(([n]) => isStarknetNetwork(n));
  const to = payee('starknet')?.address ?? null;
  if (!tok || !to) return null;
  const [caip2, { address: asset }] = tok;
  const f = starknetRowFor(env, caip2, feePayer, null);
  return f ? { caip2, asset, payTo: to, testnet: false, facilitator: f } : null;
}
/** The facilitator row a Starknet payment in `symbol` (null: the pay token) goes to: an open row that settles the network with a fee
 *  payer (and, for a quote token, names it in quote_assets), the one whose fee payer the payment names, else X402_STARKNET_FACILITATOR,
 *  else the first. Pure but for the environment. */
function starknetRowFor(env: Env, caip2: string, feePayer: string | null | undefined, symbol: string | null): StarknetFacilitator | null {
  const closed = closedRows(env);
  const rows = Object.entries(PAY_IN.facilitators).filter(([id, f]) => !closed.has(id) && f.auth === 'none' && f.settles.v2.includes(caip2) && f.fee_payer?.[caip2]
    && (symbol === null || Boolean(f.quote_assets?.[caip2]?.symbols.includes(symbol))))
    .map(([id, f]) => ({ id, url: f.url, feePayer: f.fee_payer![caip2]!, topLevelV2: f.body === 'top-level' }));
  const want = String(env.X402_STARKNET_FACILITATOR ?? '').trim().toLowerCase();
  return (feePayer ? rows.find((x) => sameFeltHex(x.feePayer, feePayer)) : null) ?? rows.find((x) => x.id === want) ?? rows[0] ?? null;
}
/** the Starknet rail in each quote token of its network (coord quote_tokens) that a facilitator row settles for us
 *  and whose rate is usable now, as wall networks after the pay token's; none on a test network. Pure but for the environment and
 *  the rates kept (lib/x402-quote). */
export function starknetQuoteX402Nets(env: Env = process.env, feePayer?: string | null): X402Net[] {
  const base = starknetNet(env);
  if (!base || base.testnet) return [];
  return (QUOTE_TOKENS[base.caip2] ?? []).flatMap((row) => {
    const q = quoteOf(base.caip2, row); const f = q ? starknetRowFor(env, base.caip2, feePayer, row.symbol) : null;
    if (!q || !f) return [];
    const n: StarknetNet = { ...base, asset: row.address, facilitator: f };
    return [{ caip2: n.caip2, v1: n.caip2, asset: n.asset, eip712: { name: row.symbol, version: 'starknet' }, testnet: false, name: n.caip2, starknet: n, quote: q }];
  });
}
/** read the rates of the Starknet rail's quote tokens that a facilitator row settles for us, when the rail is on,
 *  before a 402 or a payment check; a token no row settles is never read. Never throws. */
export async function primeWallQuotes(env: Env = process.env): Promise<void> {
  const base = starknetNet(env);
  const symbols = base && !base.testnet ? (QUOTE_TOKENS[base.caip2] ?? []).map((r) => r.symbol).filter((s) => starknetRowFor(env, base.caip2, null, s)) : [];
  if (base && symbols.length) await primeQuoteRates(base.caip2, { env, symbols });
}
/** the Starknet rail as a wall network (starknetNet), or null when it is off */
export function starknetX402Net(env: Env = process.env, feePayer?: string | null): X402Net | null {
  const n = starknetNet(env, feePayer);
  return n ? { caip2: n.caip2, v1: n.caip2, asset: n.asset, eip712: { name: 'USDC', version: 'starknet' }, testnet: n.testnet, name: n.caip2, starknet: n } : null;
}

/** the facilitator of a Starknet payment: the one whose fee payer the requirement names; a settlement is believed only on the chain's word */
export const starknetFacilitator = (n: StarknetNet): Facilitator => ({ url: n.facilitator.url, auth: { kind: 'none' }, topLevelV2: n.facilitator.topLevelV2, confirmOnChain: true });

