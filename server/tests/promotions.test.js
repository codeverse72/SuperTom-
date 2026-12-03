import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePromotionUrl,
  computeAvailablePromoCredits,
  getPromotionIconForType,
} from '../dist/modules/missions/promotionService.js';
import { mapMissionToDto } from '../dist/modules/missions/missionController.js';

describe('Paid Promotions ($1.00 Bot/Channel Listings) Suite', () => {
  test('Normalizes @username and t.me links and rejects unsafe URL schemes', () => {
    const botRes = normalizePromotionUrl('@MyCoolCryptoBot');
    assert.equal(botRes.valid, true);
    assert.equal(botRes.normalizedUrl, 'https://t.me/MyCoolCryptoBot');

    const channelRes = normalizePromotionUrl('t.me/SuperTomNews');
    assert.equal(channelRes.valid, true);
    assert.equal(channelRes.normalizedUrl, 'https://t.me/SuperTomNews');

    const httpsRes = normalizePromotionUrl('https://t.me/SuperTomBot?start=promo');
    assert.equal(httpsRes.valid, true);
    assert.equal(httpsRes.normalizedUrl, 'https://t.me/SuperTomBot?start=promo');

    const xssRes = normalizePromotionUrl('javascript:alert(1)');
    assert.equal(xssRes.valid, false);

    const httpRes = normalizePromotionUrl('http://insecure.example.com');
    assert.equal(httpRes.valid, false);
  });

  test('Enforces $1.00 verified deposit requirement and prevents double-using a deposit', () => {
    const verifiedDeposits = [
      { id: 'dep_underpaid', amountUsdt: 0.5 },
      { id: 'dep_used', amountUsdt: 1.0 },
      { id: 'dep_valid_1', amountUsdt: 1.0 },
      { id: 'dep_valid_2', amountUsdt: '0.99' },
    ];
    const consumed = new Set(['dep_used']);

    const available = computeAvailablePromoCredits(verifiedDeposits, consumed);
    assert.deepEqual(
      available.map((d) => d.id),
      ['dep_valid_1', 'dep_valid_2']
    );
  });

  test('Maps promo_* missions cleanly into the promotions quest category', () => {
    const dto = mapMissionToDto(
      {
        id: 'promo_1733219000000_ab12c',
        title: 'Alpha Signals Bot',
        description: 'Daily free signals on Telegram',
        rewardPoops: 250n,
        category: 'SOCIAL',
        icon: getPromotionIconForType('BOT'),
        badge: 'Promoted Bot',
        actionUrl: 'https://t.me/AlphaSignalsBot',
        userMissions: [],
      },
      {}
    );

    assert.equal(dto.category, 'promotions');
    assert.equal(dto.icon, 'Sparkles');
    assert.equal(dto.rewardPoops, 250);
    assert.equal(dto.actionUrl, 'https://t.me/AlphaSignalsBot');
  });
});
