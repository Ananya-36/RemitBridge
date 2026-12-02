import { IncomingMessage, ServerResponse } from 'node:http';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { DrunixGatewayLedger } from '../src/adapters/ledgerAdapter.js';
import { createRemitBridgeApp } from '../src/app.js';

async function dispatch(
  app: ReturnType<typeof createRemitBridgeApp>['app'],
  path: string,
  method = 'GET',
  body?: unknown,
  org?: string,
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const stream = new PassThrough();
    const req = new IncomingMessage(stream as any);
    req.method = method;
    req.url = path;
    req.headers = {
      host: 'localhost',
      ...(payload
        ? {
            'content-type': 'application/json',
            'content-length': String(payload.length),
          }
        : {}),
      ...(org ? { 'x-org-msp': org } : {}),
    };

    const res = new ServerResponse(req);
    const chunks: Buffer[] = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: any, encoding?: any, cb?: any) => {
      if (chunk) {
        chunks.push(
          Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8'),
        );
      }
      return origWrite(chunk, encoding, cb);
    }) as typeof res.write;

    res.end = ((chunk?: any, encoding?: any, cb?: any) => {
      if (chunk) {
        chunks.push(
          Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8'),
        );
      }
      const result = origEnd(chunk, encoding, cb);
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve({
          status: res.statusCode,
          json: raw ? JSON.parse(raw) : null,
        });
      } catch {
        reject(new Error(`Failed to parse JSON response (${res.statusCode}): ${raw}`));
      }
      return result;
    }) as typeof res.end;

    (app as unknown as (req: IncomingMessage, res: ServerResponse) => void)(req, res);

    setImmediate(() => {
      if (payload) {
        req.push(payload);
      }
      req.push(null);
    });
  });
}

describe('RemitBridge Backend API', () => {
  it('exposes simulation health status and seeded remittances', async () => {
    const ctx = createRemitBridgeApp();
    await ctx.ready;

    const health = await dispatch(ctx.app, '/api/health');
    expect(health.status).toBe(200);
    expect(health.json.ledgerMode).toBe('simulated');
    expect(health.json.drunixConnected).toBe(false);
    expect(health.json.integrity.valid).toBe(true);

    const list = await dispatch(ctx.app, '/api/remittances');
    expect(list.status).toBe(200);
    expect(list.json.remittances.length).toBeGreaterThanOrEqual(2);
  });

  it('computes simulated FX quote with integer minor units', async () => {
    const ctx = createRemitBridgeApp();
    await ctx.ready;

    const q = await dispatch(ctx.app, '/api/quote', 'POST', { amountAed: 1000 });
    expect(q.status).toBe(200);
    expect(q.json.simulated).toBe(true);
    expect(q.json.adapter).toBe('FxAdapter');
    expect(q.json.amountFils).toBe(100000);
    expect(Number.isInteger(q.json.payoutPaise)).toBe(true);
  });

  it('rejects illegal settlement and allows full happy path + passport reuse', async () => {
    const ctx = createRemitBridgeApp();
    await ctx.ready;

    const illegal = await dispatch(ctx.app, '/api/demo/illegal-settlement', 'POST', {
      remittanceId: 'REM-SEED-1002',
    });
    expect(illegal.status).toBe(400);
    expect(illegal.json.rejected).toBe(true);
    expect(illegal.json.code).toBe('ERR_COMPLIANCE_MISSING');

    const reuse = await dispatch(ctx.app, '/api/demo/reuse-passport', 'POST');
    expect(reuse.status).toBe(201);
    expect(reuse.json.remittance.state).toBe('CREDITED');
    expect(reuse.json.remittance.complianceMode).toBe('PASSPORT_REUSED');
    expect(reuse.json.remittance.checksSaved).toBe(4);
  });

  it('enforces org-scoped private data and proves zero PII on public ledger', async () => {
    const ctx = createRemitBridgeApp();
    await ctx.ready;

    const senderView = await dispatch(
      ctx.app,
      '/api/remittances/REM-SEED-1001/inspector?org=SenderBankMSP',
    );
    expect(senderView.json.privateView.visibleCollections).toHaveLength(2);

    const regView = await dispatch(
      ctx.app,
      '/api/remittances/REM-SEED-1001/inspector?org=RegulatorObserverMSP',
    );
    expect(regView.json.privateView.visibleCollections).toHaveLength(0);
    expect(regView.json.privateView.redactedCollections).toHaveLength(3);

    const audit = await dispatch(ctx.app, '/api/audit');
    expect(audit.json.piiScan.clean).toBe(true);
    expect(audit.json.integrity.valid).toBe(true);
  });

  it('executes fail-and-refund, tamper test, and clean reset', async () => {
    const ctx = createRemitBridgeApp();
    await ctx.ready;

    const failRefund = await dispatch(ctx.app, '/api/demo/fail-and-refund', 'POST');
    expect(failRefund.status).toBe(201);
    expect(failRefund.json.remittance.state).toBe('REFUNDED');

    const tamper = await dispatch(ctx.app, '/api/demo/tamper', 'POST', { blockNumber: 2 });
    expect(tamper.status).toBe(200);
    expect(tamper.json.integrity.valid).toBe(false);
    expect(tamper.json.integrity.brokenAtBlock).toBe(2);

    const restore = await dispatch(ctx.app, '/api/demo/restore-integrity', 'POST');
    expect(restore.status).toBe(200);
    expect(restore.json.restoredBlocks).toBe(1);
    expect(restore.json.integrity.valid).toBe(true);

    await dispatch(ctx.app, '/api/demo/tamper', 'POST', { blockNumber: 2 });
    const reset = await dispatch(ctx.app, '/api/demo/reset', 'POST');
    expect(reset.status).toBe(200);

    const auditAfterReset = await dispatch(ctx.app, '/api/audit');
    expect(auditAfterReset.json.integrity.valid).toBe(true);
  });

  it('reports DrunixGatewayLedger as honestly unconnected when LEDGER_MODE=drunix', async () => {
    const gw = new DrunixGatewayLedger();
    const status = await gw.getStatus();
    expect(status.ledgerMode).toBe('drunix');
    expect(status.drunixConnected).toBe(false);
    await expect(gw.listRemittances()).rejects.toThrow(/ERR_DRUNIX_NOT_CONNECTED/);
  });
});
