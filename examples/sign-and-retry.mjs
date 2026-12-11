// Sign the payment that `plan` prints with your own key. Writes payment.json (for `verify --signed` and `pay --signed`) and prints the
// PAYMENT-SIGNATURE value of the retried call. Nothing is sent.
//   cd examples && npm ci          (installs starknet.js, the signer, once)
//   AGENT_KEY=0x… AGENT_ACCOUNT=0x… node sign-and-retry.mjs
// AGENT_KEY is the Stark key of AGENT_ACCOUNT. It is read from the environment only; never write it into a file.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const key = process.env.AGENT_KEY;
const from = process.env.AGENT_ACCOUNT;
if (!/^0x[0-9a-fA-F]{1,64}$/.test(key ?? '') || !/^0x[0-9a-fA-F]{1,64}$/.test(from ?? '')) {
  console.error('set AGENT_KEY (your Stark key) and AGENT_ACCOUNT (its account address); nothing is signed without them');
  process.exit(2);
}
const { Account, RpcProvider, stark } = await import('starknet');
const { rpcUrl } = await import('../src/index.mjs');

const CLI = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const cli = (...args) => JSON.parse(execFileSync(process.execPath, [CLI, ...args, '--json'], { encoding: 'utf8' }));
const { wall, plan } = cli('plan', from);

const account = new Account(new RpcProvider({ nodeUrl: rpcUrl() }), from, key);
const signature = stark.formatSignature(await account.signMessage(plan.typedData));
const payload = { from, typedData: plan.typedData, signature };
writeFileSync('payment.json', `${JSON.stringify(payload, null, 2)}\n`);

const payment = { x402Version: 2, resource: { url: wall }, accepted: plan.accepted, payload: { from, outsideExecution: { typedData: plan.typedData, signature } } };
console.log(JSON.stringify({
  signed: true,
  payer: from,
  wrote: 'payment.json',
  'PAYMENT-SIGNATURE': Buffer.from(JSON.stringify(payment)).toString('base64'),
  next: 'check it with: npx -y @taifoon/starknet verify --signed payment.json; this script sends nothing',
}, null, 2));
