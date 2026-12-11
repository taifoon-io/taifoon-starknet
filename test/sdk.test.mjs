// Offline: the typed data is held to starknet.js's (hash, signature), the 402 checks to the spec's reason codes, the envelope and the
// facilitator body to their shapes. A stand-in coord answers the plan read; nothing leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { ec, stark, typedData as td } from 'starknet';
import { ASSETS, RAIL, SCHEME, classOf, discover, envelope, facilitatorBody, paymentHeader, paymentPayload, plan, readPaymentHeader, starknetAccepts, verify } from '../src/index.mjs';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/outside-execution.json', import.meta.url), 'utf8'));
const PAYTO = '0x2222222222222222222222222222222222222222';
const ACCOUNT = '0x1111111111111111111111111111111111111111';
const entry = (over = {}) => ({ scheme: SCHEME, network: RAIL.network, amount: '800', asset: RAIL.token.address, payTo: PAYTO, maxTimeoutSeconds: 120, extra: { feePayer: PAYTO }, ...over });

async function standIn(handler) {
  const seen = [];
  const server = createServer((req, res) => {
    let raw = ''; req.on('data', (c) => { raw += c; });
    req.on('end', () => { seen.push({ url: req.url, body: raw ? JSON.parse(raw) : null }); const [status, body] = handler(req.url, seen.length - 1); res.writeHead(status); res.end(typeof body === 'string' ? body : JSON.stringify(body)); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => server.close() };
}

test('the rail is the vendored one: one network, its USDC token, one scheme, the doors of the rail', () => {
  assert.match(RAIL.network, /^starknet:SN_[A-Z0-9_]+$/);
  assert.equal(SCHEME, 'exact');
  assert.match(RAIL.token.address, /^0x[0-9a-f]{1,64}$/);
  assert.equal(ASSETS[0], RAIL.token);
  assert.ok(RAIL.door_classes.length > 0);
  assert.equal(RAIL.facilitator.body, 'standard');
});

test('a plan is the typed data the account signs: starknet.js hashes it, the signature verifies against the account key', async () => {
  const c = await standIn(() => [200, FIXTURE]);
  process.env.TAIFOON_COORD = c.url; process.env.STARKNET_RPC = `${c.url}/rpc`;
  try {
    const p = await plan(ACCOUNT, { wall: `${c.url}/v1/x402/class/${RAIL.door_classes[0]}`, withBalance: false });
    assert.equal(p.balance, null);
    assert.match(c.seen[0].url, new RegExp(`class=${RAIL.door_classes[0]}&from=${ACCOUNT}$`));
    assert.equal(p.typedData.primaryType, 'OutsideExecution');
    assert.equal(p.typedData.message.Calls.length, 1);
    const priv = stark.randomAddress();
    const hash = td.getMessageHash(p.typedData, ACCOUNT);
    const sig = ec.starkCurve.sign(hash, priv);
    assert.ok(ec.starkCurve.verify(sig, hash, ec.starkCurve.getPublicKey(priv)));
    const payload = paymentPayload({ from: ACCOUNT, typedData: p.typedData, signature: { r: sig.r, s: sig.s } });
    assert.equal(payload.outsideExecution.signature.length, 2);
    assert.equal(payload.from, ACCOUNT);
  } finally { delete process.env.TAIFOON_COORD; delete process.env.STARKNET_RPC; c.close(); }
});

test('a plan reads the payer\'s balance from the chain when it can, and says null when it cannot', async () => {
  const c = await standIn((url) => (url.startsWith('/rpc') ? [200, { jsonrpc: '2.0', id: 1, result: ['0xc350', '0x0'] }] : [200, FIXTURE]));
  process.env.TAIFOON_COORD = c.url; process.env.STARKNET_RPC = `${c.url}/rpc`;
  try {
    const p = await plan(ACCOUNT, { wall: `${c.url}/v1/x402/class/${RAIL.door_classes[0]}` });
    assert.deepEqual(p.balance, { units: '50000', enough: true });
    process.env.STARKNET_RPC = 'http://127.0.0.1:1';
    assert.equal((await plan(ACCOUNT)).balance, null);
  } finally { delete process.env.TAIFOON_COORD; delete process.env.STARKNET_RPC; c.close(); }
});

test('discover lists every wall that takes Starknet, class wall or not, door class or not; a wall with no Starknet entry is left out', async () => {
  const off = RAIL.door_classes.includes('mcp.digest') ? 'chat.converse' : 'mcp.digest';
  const c = await standIn(() => [200, { resourceCatalog: [
    { resource: 'https://w.test/v1/x402/class/' + RAIL.door_classes[0], method: 'POST', accepts: [entry()] },
    { resource: 'https://w.test/v1/x402/class/' + off, method: 'POST', accepts: [entry()] },
    { resource: 'https://w.test/v1/chat/completions', method: 'POST', accepts: [entry()] },
    { resource: 'https://w.test/v1/x402/class/base.only', method: 'POST', accepts: [{ ...entry(), network: 'eip155:8453' }] },
  ] }]);
  process.env.TAIFOON_COORD = c.url;
  try {
    const walls = await discover();
    assert.deepEqual(walls.map((w) => w.resource.slice('https://w.test'.length)), [`/v1/x402/class/${RAIL.door_classes[0]}`, `/v1/x402/class/${off}`, '/v1/chat/completions']);
    assert.equal(c.seen[0].url, '/.well-known/x402');
  } finally { delete process.env.TAIFOON_COORD; c.close(); }
});

test('a plan for a wall that is no class wall is built from the pay-token entry of its own live 402', async () => {
  const pay = entry({ amount: '43618' });
  const c = await standIn((url) => (url.startsWith('/v1/chat/') ? [402, { x402: { x402Version: 2, accepts: [{ ...entry(), network: 'eip155:8453' }, entry({ asset: RAIL.quote_tokens[0].address }), pay] } }] : [200, FIXTURE]));
  process.env.TAIFOON_COORD = c.url;
  try {
    await plan(ACCOUNT, { wall: `${c.url}/v1/chat/completions`, withBalance: false });
    const q = new URL(c.seen[1].url, c.url).searchParams;
    assert.equal(q.get('class'), null);
    assert.deepEqual(Object.fromEntries(['network', 'asset', 'amount', 'payTo', 'feePayer', 'maxTimeoutSeconds', 'from'].map((k) => [k, q.get(k)])),
      { network: pay.network, asset: pay.asset, amount: pay.amount, payTo: pay.payTo, feePayer: pay.extra.feePayer, maxTimeoutSeconds: String(pay.maxTimeoutSeconds), from: ACCOUNT });
  } finally { delete process.env.TAIFOON_COORD; c.close(); }
});

test('a plan names its refusal: no payer, or the rail\'s own reason', async () => {
  await assert.rejects(plan('0x0'), /no_payer/);
  await assert.rejects(plan('nope'), /no_payer/);
  const c = await standIn(() => [200, { ok: false, reason: 'class_not_on_rail' }]);
  process.env.TAIFOON_COORD = c.url;
  try { await assert.rejects(plan(ACCOUNT, { withBalance: false }), /class_not_on_rail/); } finally { delete process.env.TAIFOON_COORD; c.close(); }
});

test('a 402 entry off the rail is refused with the spec\'s reason; on it, kept', () => {
  const { ok, refused } = starknetAccepts([entry(), entry({ asset: PAYTO }), entry({ maxTimeoutSeconds: 0 }), entry({ amount: '0' }), entry({ scheme: 'upto' }),
    entry({ extra: {} }), entry({ payTo: 'x' }), { ...entry(), network: 'eip155:1' }]);
  assert.deepEqual(ok, [entry()]);
  assert.deepEqual(refused.map((r) => r.reason), ['asset_mismatch', 'invalid_payment_requirements', 'invalid_payment_requirements', 'invalid_scheme', 'invalid_payment_requirements', 'invalid_payment_requirements']);
});

test('a quote token of the rail is kept, and a felt with leading zeros is the same asset', () => {
  const quote = RAIL.quote_tokens[0].address;
  assert.equal(starknetAccepts([entry({ asset: quote })]).ok.length, 1);
  assert.equal(starknetAccepts([entry({ asset: `0x${RAIL.token.address.slice(2).replace(/^0+/, '').padStart(64, '0')}` })]).ok.length, 1);
});

test('a discovery-document entry carries no window or fee payer and is kept; a live 402 entry without them is refused', () => {
  const summary = entry({ maxTimeoutSeconds: undefined, extra: undefined });
  assert.equal(starknetAccepts([summary], { catalog: true }).ok.length, 1);
  assert.equal(starknetAccepts([summary]).refused.length, 1);
});

test('the class of a wall is the one its URL names', () => {
  assert.equal(classOf('https://coord.taifoon.dev/v1/x402/class/data.onchain_query'), 'data.onchain_query');
  assert.equal(classOf('https://example.com/other'), null);
});

test('a payment with a malformed field is refused before any facilitator', () => {
  const ok = { from: ACCOUNT, typedData: FIXTURE.typed_data, signature: ['0x1', '2'] };
  assert.deepEqual(paymentPayload(ok).outsideExecution.signature, ['0x1', '0x2']);
  assert.ok(paymentPayload({ from: ACCOUNT, outsideExecution: { typedData: FIXTURE.typed_data, signature: ['0x1'] } }));
  assert.throws(() => paymentPayload({ ...ok, from: 'nope' }), /payer/);
  assert.throws(() => paymentPayload({ ...ok, signature: [] }), /signature/);
  assert.throws(() => paymentPayload({ ...ok, signature: ['zz'] }), /signature/);
  assert.throws(() => paymentPayload({ ...ok, typedData: { primaryType: 'Other' } }), /OutsideExecution/);
});

test('the payment header is the x402 v2 envelope, base64 JSON, and reads back', () => {
  const payload = paymentPayload({ from: ACCOUNT, typedData: FIXTURE.typed_data, signature: ['0x1', '0x2'] });
  const env = envelope(entry(), payload, { url: 'https://example.com/x' });
  assert.deepEqual(JSON.parse(Buffer.from(paymentHeader(env), 'base64').toString()), { x402Version: 2, resource: { url: 'https://example.com/x' }, accepted: entry(), payload });
  assert.deepEqual(readPaymentHeader(paymentHeader(env)), env);
});

test('the /verify body carries the standard fields', () => {
  const env = envelope(entry(), { from: ACCOUNT }, { url: 'https://example.com/x' });
  const b = facilitatorBody(env, entry());
  assert.deepEqual([b.x402Version, b.paymentPayload, b.paymentRequirements], [2, env, entry()]);
  assert.equal(b.accepted, undefined);
});

test('verify reports the facilitator\'s refusal reason, from either spelling, and an answer that is not JSON', async () => {
  const answers = [[200, { isValid: false, invalidReason: 'account_not_deployed' }], [400, { isValid: false, error: 'bad body' }], [502, 'upstream down'], [200, { isValid: true, payer: ACCOUNT }]];
  const c = await standIn((url, i) => answers[i]);
  process.env.TAIFOON_FACILITATOR = c.url;
  try {
    const run = () => verify(entry(), { from: ACCOUNT }, { url: 'https://example.com/x' });
    assert.deepEqual(await run(), { status: 200, isValid: false, reason: 'account_not_deployed', payer: null });
    assert.equal(c.seen[0].url, '/verify');
    assert.equal((await run()).reason, 'bad body');
    assert.equal((await run()).reason, 'upstream down');
    assert.equal((await run()).isValid, true);
  } finally { delete process.env.TAIFOON_FACILITATOR; c.close(); }
});
