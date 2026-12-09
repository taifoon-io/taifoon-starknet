// The CLI against a stand-in coord: the closed-rail branch of `plan` and the --json output. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const CLOSED = { ok: false, reason: 'wall_not_open', wall_reason: 'network_not_served', terms: { open: false } };
const TERMS = { ok: true, network: 'starknet:SN_MAIN', open: false, reason: 'network_not_served', accepts: [] };

async function coord(routes) {
  const server = createServer((req, res) => {
    const hit = Object.keys(routes).find((p) => req.url.startsWith(p));
    res.writeHead(hit ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(hit ? routes[hit] : { ok: false }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

const run = (args, env) => new Promise((resolve) => {
  execFile(process.execPath, [CLI, ...args], { env: { ...process.env, ...env } }, (err, stdout) => resolve({ code: err?.code ?? 0, stdout }));
});

test('plan on a closed wall reports the read, not a failure', async () => {
  const c = await coord({ '/v1/x402/starknet/outside-execution': CLOSED });
  const { code, stdout } = await run(['plan', '0x1'], { COORD: c.url });
  c.close();
  assert.equal(code, 0);
  const r = JSON.parse(stdout.replace(/^# plan\n/, ''));
  assert.equal(r.open, false);
  assert.equal(r.reason, 'network_not_served');
  assert.deepEqual(r.terms, { open: false });
});

test('plan on an open wall prints the typed data the account signs', async () => {
  const OPEN = { ok: true, payer: '0x1', accepted: { amount: '1', asset: '0xa', payTo: '0xb', extra: { feePayer: '0xc' } }, typed_data: { primaryType: 'OutsideExecution' } };
  const c = await coord({ '/v1/x402/starknet/outside-execution': OPEN });
  const { code, stdout } = await run(['plan', '0x1'], { COORD: c.url });
  c.close();
  assert.equal(code, 0);
  const r = JSON.parse(stdout.replace(/^# plan\n/, ''));
  assert.deepEqual(r.pays, { amount: '1', asset: '0xa', payTo: '0xb', feePayer: '0xc' });
  assert.equal(r.typed_data.primaryType, 'OutsideExecution');
});

test('--json prints one compact object keyed by the command', async () => {
  const c = await coord({ '/v1/x402/starknet/terms/': TERMS, '/v1/x402/starknet/outside-execution': CLOSED });
  const terms = await run(['terms', '--json'], { COORD: c.url });
  const plan = await run(['--json', 'plan', '0x1'], { COORD: c.url });
  c.close();
  const lines = terms.stdout.trim().split('\n');
  assert.equal(lines.length, 1);
  assert.deepEqual(Object.keys(JSON.parse(lines[0])), ['terms']);
  assert.equal(JSON.parse(lines[0]).terms.open, false);
  assert.equal(JSON.parse(plan.stdout).plan.reason, 'network_not_served');
});

test('--json names a failed command as an error object and exits 1', async () => {
  const c = await coord({});
  const { code, stdout } = await run(['terms', '--json'], { COORD: c.url });
  c.close();
  assert.equal(code, 1);
  assert.match(JSON.parse(stdout).terms.error, /^terms:/);
});
