import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

function escapeHtml(input) {
  if (!input) return '';
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderBroadcastMessage(template, user) {
  const safeName = escapeHtml(user.firstName?.trim() || (user.username ? `@${user.username}` : 'Miner'));
  const safeUsername = escapeHtml(user.username ? `@${user.username.replace(/^@/, '')}` : 'SuperTomPlayer');
  const safeBalance = escapeHtml(Number(user.poopsBalance ?? 0).toLocaleString('en-US'));
  const safeRefCode = escapeHtml(user.referralCode || 'TOMVIP');

  return template
    .replace(/\{firstName\}/g, safeName)
    .replace(/\{username\}/g, safeUsername)
    .replace(/\{balance\}/g, safeBalance)
    .replace(/\{referralCode\}/g, safeRefCode);
}

function stripTelegramHtml(html) {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function buildAudienceWhereClause(segment, now) {
  const baseWhere = { accountStatus: 'ACTIVE' };
  switch (segment) {
    case 'inactive_8h':
      return {
        ...baseWhere,
        sessions: {
          none: {
            createdAt: { gte: new Date(now.getTime() - 8 * 3600 * 1000) },
          },
        },
      };
    case 'inactive_24h':
      return { ...baseWhere, updatedAt: { lt: new Date(now.getTime() - 24 * 3600 * 1000) } };
    case 'inactive_72h':
      return { ...baseWhere, updatedAt: { lt: new Date(now.getTime() - 72 * 3600 * 1000) } };
    case 'inactive_7d':
      return { ...baseWhere, updatedAt: { lt: new Date(now.getTime() - 7 * 24 * 3600 * 1000) } };
    case 'low_balance':
      return { ...baseWhere, poopsBalance: { lt: 1000n } };
    case 'all_active':
    default:
      return baseWhere;
  }
}

function evaluateAutoWakeupDue(config, now = new Date()) {
  if (!config.enabled) {
    return { due: false, reason: 'DISABLED' };
  }

  const intervalMs = Math.max(1, config.intervalHours) * 3600 * 1000;
  if (config.nextRunAt) {
    const nextMs = new Date(config.nextRunAt).getTime();
    if (!Number.isNaN(nextMs)) {
      return now.getTime() >= nextMs ? { due: true, reason: 'DUE' } : { due: false, reason: 'NOT_YET_DUE' };
    }
  }

  if (config.lastRunAt) {
    const lastMs = new Date(config.lastRunAt).getTime();
    if (!Number.isNaN(lastMs)) {
      return now.getTime() - lastMs >= intervalMs ? { due: true, reason: 'DUE' } : { due: false, reason: 'NOT_YET_DUE' };
    }
  }

  return { due: false, reason: 'NOT_YET_DUE' };
}

describe('Admin Broadcast & Wake-Up Templates Suite', () => {
  test('Renders placeholders cleanly and escapes user HTML characters', () => {
    const rendered = renderBroadcastMessage(
      'Hey <b>{firstName}</b> ({username}), balance: {balance}, code: <code>{referralCode}</code>',
      {
        firstName: 'Tom <King> & Co',
        username: 'tom_miner',
        poopsBalance: 12500n,
        referralCode: 'TOM99',
      }
    );

    assert.equal(
      rendered,
      'Hey <b>Tom &lt;King&gt; &amp; Co</b> (@tom_miner), balance: 12,500, code: <code>TOM99</code>'
    );
  });

  test('Strips HTML cleanly for fallback plain-text Telegram delivery', () => {
    const plain = stripTelegramHtml('<b>Wake Up</b> &amp; Mine <code>TOM1</code>!');
    assert.equal(plain, 'Wake Up & Mine TOM1!');
  });

  test('Builds accurate Prisma filters for wake-up audience segments', () => {
    const now = new Date('2026-11-12T12:00:00Z');

    const w8h = buildAudienceWhereClause('inactive_8h', now);
    assert.equal(w8h.sessions.none.createdAt.gte.toISOString(), '2026-11-12T04:00:00.000Z');

    const w24 = buildAudienceWhereClause('inactive_24h', now);
    assert.equal(w24.accountStatus, 'ACTIVE');
    assert.equal(w24.updatedAt.lt.toISOString(), '2026-11-11T12:00:00.000Z');

    const w7d = buildAudienceWhereClause('inactive_7d', now);
    assert.equal(w7d.updatedAt.lt.toISOString(), '2026-11-05T12:00:00.000Z');

    const low = buildAudienceWhereClause('low_balance', now);
    assert.equal(low.poopsBalance.lt, 1000n);
  });

  test('Evaluates automatic 8-hour wake-up broadcast schedule accurately', () => {
    const t0 = new Date('2026-12-01T10:00:00.000Z');
    const config = {
      enabled: true,
      intervalHours: 8,
      lastRunAt: null,
      nextRunAt: '2026-12-01T18:00:00.000Z',
    };

    // Before 8 hours pass -> NOT_YET_DUE
    assert.deepEqual(evaluateAutoWakeupDue(config, new Date('2026-12-01T17:59:59.000Z')), {
      due: false,
      reason: 'NOT_YET_DUE',
    });

    // At exactly 8 hours -> DUE
    assert.deepEqual(evaluateAutoWakeupDue(config, new Date('2026-12-01T18:00:00.000Z')), {
      due: true,
      reason: 'DUE',
    });

    // Paused -> DISABLED even if past nextRunAt
    assert.deepEqual(
      evaluateAutoWakeupDue({ ...config, enabled: false }, new Date('2026-12-01T19:00:00.000Z')),
      {
        due: false,
        reason: 'DISABLED',
      }
    );

    // Fallback check via lastRunAt when nextRunAt is missing
    assert.deepEqual(
      evaluateAutoWakeupDue(
        { enabled: true, intervalHours: 8, lastRunAt: t0.toISOString(), nextRunAt: null },
        new Date(t0.getTime() + 8 * 3600 * 1000)
      ),
      {
        due: true,
        reason: 'DUE',
      }
    );
  });
});

