import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultMaintenanceConfig,
  parseMaintenanceConfig,
  DEFAULT_MAINTENANCE_MESSAGE,
} from '../dist/modules/system/maintenanceService.js';
import { createMaintenanceGuard } from '../dist/modules/system/maintenanceController.js';

describe('System Maintenance Mode Suite', () => {
  test('parseMaintenanceConfig returns disabled defaults for missing or corrupt JSON', () => {
    const empty = parseMaintenanceConfig(null);
    assert.equal(empty.enabled, false);
    assert.equal(empty.message, DEFAULT_MAINTENANCE_MESSAGE);
    assert.equal(empty.estimatedResumeAt, null);

    const corrupt = parseMaintenanceConfig('{not-valid-json');
    assert.equal(corrupt.enabled, false);

    const active = parseMaintenanceConfig(
      JSON.stringify({
        enabled: true,
        message: 'Upgrading database!',
        estimatedResumeAt: '2026-12-06T18:00:00.000Z',
        updatedBy: 'admin@supertom.io',
      })
    );
    assert.equal(active.enabled, true);
    assert.equal(active.message, 'Upgrading database!');
    assert.equal(active.estimatedResumeAt, '2026-12-06T18:00:00.000Z');
    assert.equal(active.updatedBy, 'admin@supertom.io');
  });

  test('maintenanceGuardMiddleware allows normal traffic when disabled', async () => {
    const guard = createMaintenanceGuard(async () => buildDefaultMaintenanceConfig());
    let nextCalled = false;

    const req = { path: '/mining/status' };
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };

    await guard(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
  });

  test('maintenanceGuardMiddleware blocks player endpoints with 503 while exempting admin, health, system, and bot routes', async () => {
    const enabledConfig = {
      enabled: true,
      message: 'Major update in progress!',
      estimatedResumeAt: '2026-12-06T18:30:00.000Z',
      updatedAt: new Date().toISOString(),
      updatedBy: 'admin@supertom.io',
    };
    const guard = createMaintenanceGuard(async () => enabledConfig);

    // 1. Exempt routes must pass through even while maintenance is enabled
    for (const exemptPath of ['/admin/maintenance', '/admin/dashboard/stats', '/health', '/system/maintenance', '/bot/webhook']) {
      let nextCalled = false;
      const res = { setHeader() {}, status() { return this; }, json() { return this; } };
      await guard({ path: exemptPath }, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true, `${exemptPath} must remain accessible during maintenance`);
    }

    // 2. Player API routes must receive 503 MAINTENANCE_MODE
    for (const playerPath of ['/auth/telegram', '/mining/status', '/payouts/withdraw', '/spin/claim']) {
      let nextCalled = false;
      let jsonBody = null;
      const res = {
        statusCode: 200,
        headers: {},
        setHeader(k, v) {
          this.headers[k] = v;
        },
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(body) {
          jsonBody = body;
          return this;
        },
      };

      await guard({ path: playerPath }, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false, `${playerPath} must be blocked during maintenance`);
      assert.equal(res.statusCode, 503);
      assert.equal(res.headers['X-Maintenance-Mode'], '1');
      assert.equal(jsonBody?.error?.code, 'MAINTENANCE_MODE');
      assert.equal(jsonBody?.error?.message, 'Major update in progress!');
      assert.equal(jsonBody?.error?.details?.estimatedResumeAt, '2026-12-06T18:30:00.000Z');
    }
  });
});
