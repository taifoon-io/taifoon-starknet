// Sign the payment that `plan` prints with your own key, and print the signature. Nothing is sent.
//   cd examples && npm install
//   AGENT_KEY=0x… AGENT_ACCOUNT=0x… node sign-plan.mjs [class]
// AGENT_KEY is the Stark key of AGENT_ACCOUNT. It is read from the environment only; never write it into a file.
const key = process.env.AGENT_KEY;
const account = process.env.AGENT_ACCOUNT;
if (!key || !account) {
  console.error('set AGENT_KEY (your Stark key) and AGENT_ACCOUNT (its account address); nothing is signed without them');
  process.exit(2);
}
const COORD = process.env.COORD ?? 'https://coord.taifoon.dev';
const cls = process.argv[2] ?? 'data.onchain_query';

const d = await (await fetch(`${COORD}/v1/x402/starknet/outside-execution?class=${cls}&from=${account}`)).json();
if (!d.ok) {
  console.log(JSON.stringify({ signed: false, reason: d.wall_reason ?? d.reason }, null, 2));
  process.exit(0);
}

const { Account, RpcProvider, stark } = await import('starknet');
const signer = new Account(new RpcProvider({ nodeUrl: process.env.STARKNET_RPC ?? 'https://starknet-rpc.publicnode.com' }), account, key);
const signature = stark.formatSignature(await signer.signMessage(d.typed_data));
console.log(JSON.stringify({
  signed: true,
  payer: account,
  pays: { amount: d.accepted.amount, asset: d.accepted.asset },
  typed_data_hash: await signer.hashMessage(d.typed_data),
  signature,
  next: 'put the signature and the typed data in the payment header of the retried call (skills/pay-a-taifoon-wall); this script sends nothing',
}, null, 2));
