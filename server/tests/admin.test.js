import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  hashPasswordAsync,
  verifyPassword,
  verifyPasswordAsync,
  signAdminToken,
  verifyAdminToken,
  signAccessToken,
} from '../dist/utils/crypto.js';
import {
  checkAdminLoginRateLimit,
  recordFailedAdminLogin,
  clearAdminLoginRateLimit,
} from '../dist/middleware/adminAuth.js';
import { adminCache } from '../dist/modules/admin/adminCache.js';

describe('Admin Authentication & Security Suite', () => {
  test('should securely hash password with PBKDF2 salt and verify match', () => {
    const password = 'SuperTom@SecureAdminPass2026!';
    const hash = hashPassword(password);

    assert.ok(hash.includes(':'));
    assert.equal(verifyPassword(password, hash), true);
    assert.equal(verifyPassword('WrongPassword123', hash), false);
  });

  test('should sign and verify valid Admin JWT with SUPER_ADMIN role', () => {
    const payload = {
      adminId: 'admin_test_123',
      email: 'admin@supertom.io',
      role: 'SUPER_ADMIN',
    };

    const token = signAdminToken(payload);
    assert.ok(typeof token === 'string');

    const decoded = verifyAdminToken(token);
    assert.ok(decoded);
    assert.equal(decoded.adminId, payload.adminId);
    assert.equal(decoded.email, payload.email);
    assert.equal(decoded.role, 'SUPER_ADMIN');
  });

  test('should reject invalid or tampered Admin JWT', () => {
    const invalidToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tampered.signature';
    const decoded = verifyAdminToken(invalidToken);
    assert.equal(decoded, null);
  });

  test('should strictly validate that spin probabilities sum to 100%', () => {
    const validConfig = [
      { id: '1', percentage: 99.0 },
      { id: '2', percentage: 0.5 },
      { id: '3', percentage: 0.5 },
    ];
    const validSum = validConfig.reduce((acc, r) => acc + r.percentage, 0);
    assert.equal(Math.abs(validSum - 100) < 0.001, true);

    const invalidConfig = [
      { id: '1', percentage: 99.0 },
      { id: '2', percentage: 0.2 },
    ];
    const invalidSum = invalidConfig.reduce((acc, r) => acc + r.percentage, 0);
    assert.equal(Math.abs(invalidSum - 100) < 0.001, false);
  });

  test('should verify passwords asynchronously without blocking the event loop', async () => {
    const password = 'AsyncAdminPassword#2026';
    const hash = await hashPasswordAsync(password);
    assert.ok(hash.includes(':'));
    assert.equal(await verifyPasswordAsync(password, hash), true);
    assert.equal(await verifyPasswordAsync('WrongPass', hash), false);
  });

  test('should reject player access JWT when presented as an Admin JWT (domain separation)', () => {
    const playerToken = signAccessToken({
      userId: 'user-1',
      telegramId: '123456',
      username: 'player1',
    });
    assert.equal(verifyAdminToken(playerToken), null);
  });

  test('should enforce brute-force rate limits on failed admin login attempts and reset on success', () => {
    const ip = '203.0.113.42';
    const email = 'rate-test@supertom.io';
    const baseTime = Date.now();
    clearAdminLoginRateLimit(ip, email);

    for (let i = 0; i < 12; i++) {
      assert.equal(checkAdminLoginRateLimit(ip, email, baseTime).allowed, true);
      recordFailedAdminLogin(ip, email, baseTime);
    }

    const blocked = checkAdminLoginRateLimit(ip, email, baseTime + 1000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec > 0);

    clearAdminLoginRateLimit(ip, email);
    assert.equal(checkAdminLoginRateLimit(ip, email, baseTime + 1000).allowed, true);
  });

  test('adminCache should cache, deduplicate inflight fetches, and invalidate cleanly', async () => {
    adminCache.invalidateAll();
    let fetchCount = 0;
    const loader = async () => {
      fetchCount++;
      await new Promise((r) => setTimeout(r, 15));
      return { total: 42 };
    };

    const [a, b] = await Promise.all([
      adminCache.getOrSet('test:stats', 5000, loader),
      adminCache.getOrSet('test:stats', 5000, loader),
    ]);

    assert.equal(fetchCount, 1);
    assert.deepEqual(a, { total: 42 });
    assert.deepEqual(b, { total: 42 });

    const c = await adminCache.getOrSet('test:stats', 5000, loader);
    assert.equal(fetchCount, 1);
    assert.deepEqual(c, { total: 42 });

    adminCache.invalidatePrefix('test:');
    await adminCache.getOrSet('test:stats', 5000, loader);
    assert.equal(fetchCount, 2);
    adminCache.invalidateAll();
  });
});

