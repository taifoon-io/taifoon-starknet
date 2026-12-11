// The CLI against a stand-in coord and facilitator: each verb's exit code, its last line and --json. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAIL } from '../src/index.mjs';

const CLI = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/outside-execution.json', import.meta.url), 'utf8'));
const CLASS = RAIL.door_classes[0];
const PAYTO = '0x2222222222222222222222222222222222222222';
const ACCOUNT = '0x1111111111111111111111111111111111111111';
const accept = { ...FIXTURE.accepted };

async function standIn() {
  const state = { verify: { isValid: false, invalidReason: 'account_not_deployed' }, settle: null, block: true };
  const server = createServer((req, res) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const send = (status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
    const wall = `${base}/v1/x402/class/${CLASS}`;
    const required = { x402Version: 2, resource: { url: wall }, accepts: [{ ...accept, resource: wall, payTo: PAYTO }] };
    if (req.url === '/.well-known/x402') return send(200, { resourceCatalog: [{ resource: wall, method: 'POST', accepts: [accept] }] });
    if (req.url === `/v1/x402/class/${CLASS}`) {
      if (req.headers['payment-signature']) return state.settle ? send(200, { ok: true }, { 'payment-response': Buffer.from(JSON.stringify(state.settle)).toString('base64') }) : send(402, { error: 'payment_invalid' });
      return send(402, {}, { 'payment-required': Buffer.from(JSON.stringify(required)).toString('base64') });
    }
    if (req.url.startsWith('/v1/x402/starknet/outside-execution')) return send(200, FIXTURE);
    if (req.url === '/facilitator/verify') return send(200, state.verify);
    if (req.url.startsWith('/v1/clock/')) return send(200, { status: 'collecting', ours: 100, block_time_s: 2 });
    if (req.url.startsWith('/v1/root/proof/')) return send(200, state.block ? { block_number: 100, block_hash: '0xabc', block_siblings: ['0x1', '0x2'] } : { proven: false });
    if (req.url.startsWith('/v1/jev/jobs')) return send(200, { jobs: [{ decision_id: 'd1', verdict: 'complete', code_checks: [{ ok: true }], digest: '0xd' }] });
    return send(404, { ok: false });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, state, close: () => server.close() };
}

const run = (c, args) => new Promise((resolve) => {
  execFile(process.execPath, [CLI, ...args], { env: { ...process.env, TAIFOON_COORD: c.url, TAIFOON_FACILITATOR: `${c.url}/facilitator`, STARKNET_RPC: 'http://127.0.0.1:1', TAIFOON_API_KEY: '' } },
    (err, stdout) => resolve({ code: err?.code ?? 0, stdout }));
});
const last = (stdout) => stdout.trim().split('\n').at(-1);
const paymentFile = (content) => { const f = join(mkdtempSync(join(tmpdir(), 'tfn-')), 'payment.json'); writeFileSync(f, JSON.stringify(content)); return f; };

test('every verb ends with one line that starts with an arrow', async () => {
  const c = await standIn();
  try {
    for (const args of [['discover'], ['terms'], ['plan', ACCOUNT], ['grade'], ['list', 'https://example.com/card.json'], ['prove']]) {
      const r = await run(c, args);
      assert.equal(r.code, 0, args.join(' '));
      assert.match(last(r.stdout), /^→ /, args.join(' '));
    }
  } finally { c.close(); }
});

test('--json prints the answer alone: one object with no heading', async () => {
  const c = await standIn();
  try {
    const t = JSON.parse((await run(c, ['terms', '--json'])).stdout);
    assert.equal(t.status, 402);
    assert.equal(t.accepts[0].network, RAIL.network);
    const p = JSON.parse((await run(c, ['plan', ACCOUNT, '--json'])).stdout);
    assert.equal(p.plan.typedData.primaryType, 'OutsideExecution');
  } finally { c.close(); }
});

test('verify prints the facilitator\'s refusal reason and exits 2; an accepted payment exits 0 and names pay', async () => {
  const c = await standIn();
  try {
    const f = paymentFile({ from: ACCOUNT, signature: ['0x1', '0x2'] });
    const refused = await run(c, ['verify', '--signed', f]);
    assert.equal(refused.code, 2);
    assert.match(last(refused.stdout), /account_not_deployed/);
    c.state.verify = { isValid: true, payer: ACCOUNT };
    const ok = await run(c, ['verify', '--signed', f]);
    assert.equal(ok.code, 0);
    assert.match(last(ok.stdout), /pay --signed /);
  } finally { c.close(); }
});

test('verify with no payment named stops with a reason and exits 1', async () => {
  const c = await standIn();
  try { assert.equal((await run(c, ['verify'])).code, 1); } finally { c.close(); }
});

test('pay exits 2 when the wall settles nothing, and 0 with the settlement transaction when it does', async () => {
  const c = await standIn();
  try {
    const f = paymentFile({ from: ACCOUNT, typedData: FIXTURE.typed_data, signature: ['0x1', '0x2'] });
    assert.equal((await run(c, ['pay', '--signed', f])).code, 2);
    c.state.settle = { success: true, transaction: '0xabc123' };
    const ok = await run(c, ['pay', '--signed', f]);
    assert.equal(ok.code, 0);
    assert.match(last(ok.stdout), /prove 0xabc123$/);
  } finally { c.close(); }
});

test('prove exits 2 and says so when the block is not under the root', async () => {
  const c = await standIn();
  try {
    c.state.block = false;
    const r = await run(c, ['prove', '99']);
    assert.equal(r.code, 2);
    assert.match(last(r.stdout), /is not under the Taifoon root/);
  } finally { c.close(); }
});

test('plan without an account, and an unknown verb, stop with help or a reason', async () => {
  const c = await standIn();
  try {
    assert.equal((await run(c, ['plan'])).code, 1);
    const h = await run(c, ['nope']);
    assert.equal(h.code, 1);
    assert.match(h.stdout, /taifoon-starknet <verb>/);
    assert.equal((await run(c, ['help'])).code, 0);
  } finally { c.close(); }
});
