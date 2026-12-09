import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildDefaultMaintenanceConfig,
  parseMaintenanceConfig,
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_MAINTENANCE_ALLOWED_USERNAMES,
  normalizeAllowedUsernames,
  isUsernameWhitelisted,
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

  test('whitelisted testers (@durov19382 and @dablu12345) bypass maintenance while non-whitelisted users remain blocked', async () => {
    assert.deepEqual(DEFAULT_MAINTENANCE_ALLOWED_USERNAMES, ['durov19382', 'dablu12345']);
    assert.deepEqual(
      normalizeAllowedUsernames('@durov19382, @DABLU12345 durov19382'),
      ['durov19382', 'dablu12345']
    );

    // Legacy JSON without allowedUsernames falls back to default tester whitelist
    const legacyParsed = parseMaintenanceConfig(JSON.stringify({ enabled: true, message: 'Maint active' }));
    assert.equal(isUsernameWhitelisted('@durov19382', legacyParsed.allowedUsernames), true);
    assert.equal(isUsernameWhitelisted('DABLU12345', legacyParsed.allowedUsernames), true);
    assert.equal(isUsernameWhitelisted('random_player', legacyParsed.allowedUsernames), false);

    // Whitelisted tester passes through middleware cleanly
    for (const tester of ['durov19382', 'dablu12345']) {
      let nextCalled = false;
      const headers = {};
      const guard = createMaintenanceGuard(
        async () => legacyParsed,
        async () => tester
      );
      await guard(
        { path: '/crates/overview' },
        { setHeader(k, v) { headers[k] = v; }, status() { return this; }, json() { return this; } },
        () => { nextCalled = true; }
      );
      assert.equal(nextCalled, true, `${tester} must bypass maintenance guard`);
      assert.equal(headers['X-Maintenance-Bypass'], '1');
    }

    // Non-whitelisted user gets 503 MAINTENANCE_MODE
    let blockedNext = false;
    const blockedRes = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json() { return this; },
    };
    const blockedGuard = createMaintenanceGuard(
      async () => legacyParsed,
      async () => 'regular_player'
    );
    await blockedGuard({ path: '/crates/overview' }, blockedRes, () => { blockedNext = true; });
    assert.equal(blockedNext, false);
    assert.equal(blockedRes.statusCode, 503);

    // Verify Telegram bot controller enforces whitelist on user webhook commands & callbacks
    const botSrc = fs.readFileSync(
      new URL('../src/modules/telegramBot/telegramBotController.ts', import.meta.url),
      'utf8'
    );
    assert.ok(botSrc.includes('isUsernameWhitelisted(callbackQuery.from?.username'));
    assert.ok(botSrc.includes('isUsernameWhitelisted(message.from?.username'));
  });
});
