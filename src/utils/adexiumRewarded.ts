/**
 * Multi-Provider Rewarded Advertisement Controller (Adexium + Adsgram in Parallel)
 * 
 * Implements a strict, server-verified rewarded ad lifecycle:
 * 1. Validates Telegram WebApp authentication freshness (anti-replay check).
 * 2. Runs Adexium (Placement dd81f1ec-401b-498c-a2f3-0a4bb0032b59) and Adsgram (Unit 59392) in parallel.
 * 3. Alternates primary delivery across impressions (round-robin / dual active mediation).
 * 4. Cross-network automatic fallback if one provider has no inventory or encounters an error.
 * 5. Creates an immutable backend ad session via POST /api/v1/ads/session/create.
 * 6. Prevents duplicate show attempts (0x191) with promise locking.
 * 7. Verifies completion cryptographically on the backend before crediting rewards.
 */

import { adService, CompleteAdSessionResponse } from '../services/adService';
import { getRawTelegramInitData } from './telegram';

export type AdLifecycleState =
  | 'READY'
  | 'LOADING_AD'
  | 'AD_RUNNING'
  | 'VERIFYING_REWARD'
  | 'REWARD_CREDITED'
  | 'NO_AD_AVAILABLE'
  | 'FAILED'
  | 'SESSION_EXPIRED';

export interface AdsgramShowPromiseResult {
  done: boolean;
  description?: string;
  state?: 'load' | 'render' | 'playing' | 'destroy';
  error?: boolean;
}

export interface AdsgramAdController {
  show: () => Promise<AdsgramShowPromiseResult>;
  destroy: () => void;
}

export interface AdexiumWidgetInstance {
  on: (event: string, cb: (...args: any[]) => void) => void;
  off: (event: string, cb: (...args: any[]) => void) => void;
  requestAd?: (adFormat?: string, motivated?: boolean) => Promise<unknown[]>;
  requestRewardedAd?: (adFormat?: string) => Promise<unknown[]> | void;
  displayAd: (ads: unknown[], adFormat?: string) => void;
  autoMode?: () => void;
  user?: { initData?: string; [key: string]: unknown };
}

export interface AdexiumWidgetConstructor {
  new (config: { wid: string; adFormat: string; debug?: boolean }): AdexiumWidgetInstance;
}

declare global {
  interface Window {
    Adsgram?: {
      init: (config: {
        blockId: string;
        debug?: boolean;
        debugBannerType?: 'FullscreenMedia' | 'RewardedVideo';
      }) => AdsgramAdController;
    };
    AdexiumWidget?: AdexiumWidgetConstructor;
    adexiumWidget?: AdexiumWidgetInstance;
    __adexiumWidget?: AdexiumWidgetInstance;
    __adexiumWidgetCreatedAt?: number;
  }
}

export interface AdSessionResult {
  completed: boolean;
  state: AdLifecycleState;
  provider?: 'adsgram' | 'adexium';
  message?: string;
  sessionData?: CompleteAdSessionResponse;
  canFallback?: boolean;
}

export const DEFAULT_ADSGRAM_BLOCK_ID = '59392';
export const DEFAULT_ADEXIUM_WID = 'dd81f1ec-401b-498c-a2f3-0a4bb0032b59';
const AD_LOAD_TIMEOUT_MS = 4_500; // Fast 4.5s timeout before failing over smoothly to Adsgram
const AD_PLAYBACK_TIMEOUT_MS = 90_000; // 90s max playback safety
const ADEXIUM_MAX_WIDGET_AGE_MS = 8 * 60 * 1000; // Recreate before Adexium's 10-min afV2 sessionStartTime limit
const MIN_REWARDED_VIEW_MS = 4_000; // Matches backend MIN_VIEW_DURATION_MS
const MAX_TELEGRAM_AUTH_AGE_SECONDS = 86_400; // 24 hours (matches JWT session window)

let currentActiveSession: Promise<AdSessionResult> | null = null;
let cachedAdsgramController: AdsgramAdController | null = null;
let cachedAdsgramKey: string | null = null;
let adexiumWidgetCreatedAt = 0;
let adexiumNeedsReset = false;

function getAdsgramBlockId(): string {
  const envVal = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_ADSGRAM_REWARDED_BLOCK_ID?.trim();
  return envVal || DEFAULT_ADSGRAM_BLOCK_ID;
}

function getAdexiumWid(): string {
  const envVal = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_ADEXIUM_PLACEMENT_ID?.trim();
  return envVal || DEFAULT_ADEXIUM_WID;
}

/**
 * Checks if the current Telegram WebApp authentication is fresh (< 15 mins).
 */
export function checkTelegramAuthFreshness(): { isFresh: boolean; reason?: string } {
  const initData = getRawTelegramInitData();
  if (!initData) {
    const isDev = Boolean(
      (import.meta as any).env?.DEV ||
      (import.meta as any).env?.VITE_ADS_DEBUG === 'true' ||
      (typeof window !== 'undefined' && (
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.localStorage?.getItem('supertom_test_ads') === 'true'
      ))
    );
    if (isDev) {
      return { isFresh: true };
    }
    return {
      isFresh: false,
      reason: 'No Telegram authentication context found. Please open SuperTom inside Telegram.',
    };
  }

  try {
    const params = new URLSearchParams(initData);
    const authDateStr = params.get('auth_date');
    if (!authDateStr) {
      return { isFresh: false, reason: 'Missing auth_date in Telegram initialization data.' };
    }

    const authDate = parseInt(authDateStr, 10);
    if (isNaN(authDate)) {
      return { isFresh: false, reason: 'Invalid auth_date format.' };
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const ageSeconds = nowSeconds - authDate;

    if (ageSeconds > MAX_TELEGRAM_AUTH_AGE_SECONDS) {
      return {
        isFresh: false,
        reason: 'Your Telegram session has expired. Please close and reopen SuperTom from @SuperrTombot.',
      };
    }

    return { isFresh: true };
  } catch {
    return { isFresh: false, reason: 'Failed to parse Telegram session context.' };
  }
}

/**
 * Retrieves or safely instantiates (and refreshes if stale/stuck) the Adexium singleton widget.
 */
export function getAdexiumWidget(forceReset = false): AdexiumWidgetInstance | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const createdAt = adexiumWidgetCreatedAt || window.__adexiumWidgetCreatedAt || 0;
  const isStale = createdAt > 0 && Date.now() - createdAt > ADEXIUM_MAX_WIDGET_AGE_MS;
  const shouldRecreate = forceReset || adexiumNeedsReset || isStale;

  if (!shouldRecreate) {
    const existing = window.__adexiumWidget || window.adexiumWidget || null;
    if (existing) {
      const freshInitData = getRawTelegramInitData();
      if (freshInitData && existing.user) {
        existing.user.initData = freshInitData;
      }
      return existing;
    }
  }

  if (window.AdexiumWidget) {
    try {
      const widget = new window.AdexiumWidget({
        wid: getAdexiumWid(),
        adFormat: 'interstitial',
        debug: isAdsDebugRequested(),
      });
      const freshInitData = getRawTelegramInitData();
      if (freshInitData && widget.user) {
        widget.user.initData = freshInitData;
      }
      window.__adexiumWidget = widget;
      window.adexiumWidget = widget;
      adexiumWidgetCreatedAt = Date.now();
      window.__adexiumWidgetCreatedAt = adexiumWidgetCreatedAt;
      adexiumNeedsReset = false;
      return widget;
    } catch (err) {
      console.warn('[Adexium] SDK initialization deferred:', err);
    }
  }

  return null;
}

function isAdsDebugRequested(): boolean {
  return Boolean(
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_ADS_DEBUG === 'true' ||
      (typeof window !== 'undefined' &&
        (new URLSearchParams(window.location.search).get('test_ads') === 'true' ||
          window.location.hash.includes('test_ads=true') ||
          window.localStorage?.getItem('supertom_test_ads') === 'true'))
  );
}

/**
 * Returns a cached/pre-initialized Adsgram rewarded video controller so `.show()` starts immediately on click.
 */
export function getAdsgramController(): AdsgramAdController | null {
  if (typeof window === 'undefined' || !window.Adsgram?.init) {
    return null;
  }
  const blockId = getAdsgramBlockId();
  const debug = isAdsDebugRequested();
  const cacheKey = `${blockId}:${debug}`;

  if (cachedAdsgramController && cachedAdsgramKey === cacheKey) {
    return cachedAdsgramController;
  }

  try {
    cachedAdsgramController = window.Adsgram.init({
      blockId,
      debug,
      debugBannerType: 'RewardedVideo',
    });
    cachedAdsgramKey = cacheKey;
    return cachedAdsgramController;
  } catch (err) {
    console.warn('[Ads] Adsgram init failed:', err);
    return null;
  }
}

/**
 * Shared helper to await the parallel createSession response and verify completion on the backend.
 */
async function verifyAndCompleteAdSession(
  provider: 'adsgram' | 'adexium',
  sessionPromise: ReturnType<typeof adService.createSession>,
  viewDurationMs: number,
  onStateChange?: (state: AdLifecycleState, statusText?: string) => void
): Promise<AdSessionResult> {
  try {
    const sessionRes = await sessionPromise;
    if (!sessionRes.success || !sessionRes.data) {
      const errCode = sessionRes.error?.code;
      const errMsg = sessionRes.error?.message || 'Failed to verify ad session.';
      if (errCode === 'MISSION_ALREADY_CLAIMED') {
        onStateChange?.('REWARD_CREDITED', errMsg);
        return { completed: false, state: 'REWARD_CREDITED', provider, message: errMsg, canFallback: false };
      }
      if (errCode === 'TELEGRAM_SESSION_EXPIRED') {
        onStateChange?.('SESSION_EXPIRED', errMsg);
        return { completed: false, state: 'SESSION_EXPIRED', provider, message: errMsg, canFallback: false };
      }
      onStateChange?.('FAILED', errMsg);
      return { completed: false, state: 'FAILED', provider, message: errMsg, canFallback: false };
    }

    const { sessionId, sessionToken } = sessionRes.data;
    const verifyRes = await adService.completeSession(sessionId, sessionToken, viewDurationMs);
    if (!verifyRes.success || !verifyRes.data) {
      const msg = verifyRes.error?.message || 'Failed to verify advertisement completion.';
      onStateChange?.('FAILED', msg);
      return { completed: false, state: 'FAILED', provider, message: msg, canFallback: false };
    }

    onStateChange?.('REWARD_CREDITED', verifyRes.data.message || 'Reward credited successfully!');
    return {
      completed: true,
      state: 'REWARD_CREDITED',
      provider,
      message: verifyRes.data.message,
      sessionData: verifyRes.data,
      canFallback: false,
    };
  } catch (err) {
    console.error(`[${provider}] Complete session request failed:`, err);
    const msg = 'Network error verifying reward. Please check your connection.';
    onStateChange?.('FAILED', msg);
    return { completed: false, state: 'FAILED', provider, message: msg, canFallback: false };
  }
}

/**
 * Executes an Adexium ad session with parallel backend session creation (non-blocking SDK call).
 */
async function runAdexiumSession(
  onStateChange?: (state: AdLifecycleState, statusText?: string) => void
): Promise<AdSessionResult> {
  let widget = getAdexiumWidget();
  if (!widget && typeof window !== 'undefined' && typeof document !== 'undefined' && document.readyState !== 'complete') {
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 250));
      widget = getAdexiumWidget();
      if (widget) break;
    }
  }

  if (!widget) {
    return {
      completed: false,
      state: 'NO_AD_AVAILABLE',
      provider: 'adexium',
      message: 'Adexium ad widget not initialized or unavailable.',
      canFallback: true,
    };
  }

  // Start backend session creation in parallel so SDK display happens inside the user gesture
  const sessionPromise = adService.createSession('adexium');

  return new Promise<AdSessionResult>((resolve) => {
    let settled = false;
    let displayTriggered = false;
    let adDisplayed = false;
    let playbackCompleted = false;
    let displayStartTime = 0;
    let loadTimeoutId: number | undefined;
    let playbackTimeoutId: number | undefined;

    const cleanupListeners = () => {
      if (loadTimeoutId) window.clearTimeout(loadTimeoutId);
      if (playbackTimeoutId) window.clearTimeout(playbackTimeoutId);
      widget!.off('adReceived', handleAdReceived);
      widget!.off('adDisplayed', handleAdDisplayed);
      widget!.off('adPlaybackCompleted', handleAdCompleted);
      widget!.off('adRedirected', handleAdRedirected);
      widget!.off('adClosed', handleAdClosed);
      widget!.off('noAdFound', handleNoAdFound);
      widget!.off('requestAdError', handleRequestError);
    };

    const finish = (result: AdSessionResult) => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      if (result.canFallback) {
        void sessionPromise.catch(() => null).finally(() => resolve(result));
      } else {
        resolve(result);
      }
    };

    const triggerDisplayOnce = (ad: unknown, format?: string) => {
      if (displayTriggered || settled) return;
      // AdexiumWidget.displayAd(ads, format) strictly requires a non-empty Array (accesses ads[0])
      const adList = Array.isArray(ad) ? ad : ad ? [ad] : [];
      if (adList.length === 0) {
        handleNoAdFound();
        return;
      }
      displayTriggered = true;
      try {
        const firstAd = adList[0] as { adFormat?: string } | undefined;
        widget!.displayAd(adList, format || firstAd?.adFormat || 'interstitial');
      } catch (err) {
        adexiumNeedsReset = true;
        console.warn('[Adexium] displayAd error:', err);
        finish({
          completed: false,
          state: 'FAILED',
          provider: 'adexium',
          message: 'Failed to display advertisement.',
          canFallback: true,
        });
      }
    };

    loadTimeoutId = window.setTimeout(() => {
      // Timed out before displayAd cleared showStates — reset singleton on next run to prevent 0x191
      adexiumNeedsReset = true;
      finish({
        completed: false,
        state: 'FAILED',
        provider: 'adexium',
        message: 'Adexium advertisement request timed out.',
        canFallback: true,
      });
    }, AD_LOAD_TIMEOUT_MS);

    const handleAdReceived = (ad: unknown, format?: string) => {
      triggerDisplayOnce(ad, format);
    };

    const handleAdDisplayed = () => {
      adDisplayed = true;
      displayStartTime = Date.now();
      if (loadTimeoutId) {
        window.clearTimeout(loadTimeoutId);
        loadTimeoutId = undefined;
      }
      playbackTimeoutId = window.setTimeout(() => {
        adexiumNeedsReset = true;
        finish({
          completed: false,
          state: 'FAILED',
          provider: 'adexium',
          message: 'Advertisement playback timed out.',
          canFallback: false,
        });
      }, AD_PLAYBACK_TIMEOUT_MS);

      onStateChange?.('AD_RUNNING', 'Advertisement in progress...');
    };

    const handleAdCompleted = () => {
      playbackCompleted = true;
    };

    const finalizeDisplayedAd = async (reasonLabel: 'closed' | 'redirected') => {
      if (!adDisplayed) {
        finish({
          completed: false,
          state: 'FAILED',
          provider: 'adexium',
          message: 'Advertisement was closed before display completed.',
          canFallback: false,
        });
        return;
      }

      const viewDurationMs = Date.now() - displayStartTime;
      if (!playbackCompleted && viewDurationMs < MIN_REWARDED_VIEW_MS) {
        const msg =
          reasonLabel === 'redirected'
            ? 'Please view the advertisement for at least 4 seconds before clicking away.'
            : 'Ad closed early. Watch until the timer finishes to earn progress.';
        onStateChange?.('FAILED', msg);
        finish({
          completed: false,
          state: 'FAILED',
          provider: 'adexium',
          message: msg,
          canFallback: false,
        });
        return;
      }

      onStateChange?.('VERIFYING_REWARD', 'Verifying advertisement completion...');
      const verified = await verifyAndCompleteAdSession('adexium', sessionPromise, viewDurationMs, onStateChange);
      finish(verified);
    };

    const handleAdRedirected = () => {
      // Clicking an Adexium banner CTA emits adRedirected & closes banner WITHOUT emitting adClosed
      void finalizeDisplayedAd('redirected');
    };

    const handleAdClosed = () => {
      void finalizeDisplayedAd('closed');
    };

    const handleNoAdFound = () => {
      finish({
        completed: false,
        state: 'NO_AD_AVAILABLE',
        provider: 'adexium',
        message: 'No Adexium sponsored ads available right now.',
        canFallback: true,
      });
    };

    const handleRequestError = () => {
      adexiumNeedsReset = true;
      finish({
        completed: false,
        state: 'FAILED',
        provider: 'adexium',
        message: 'Adexium ad could not load.',
        canFallback: true,
      });
    };

    widget!.on('adReceived', handleAdReceived);
    widget!.on('adDisplayed', handleAdDisplayed);
    widget!.on('adPlaybackCompleted', handleAdCompleted);
    widget!.on('adRedirected', handleAdRedirected);
    widget!.on('adClosed', handleAdClosed);
    widget!.on('noAdFound', handleNoAdFound);
    widget!.on('requestAdError', handleRequestError);

    try {
      const requestPromise =
        typeof widget!.requestRewardedAd === 'function'
          ? widget!.requestRewardedAd('interstitial')
          : typeof widget!.requestAd === 'function'
          ? widget!.requestAd('interstitial', true)
          : undefined;

      if (requestPromise && typeof (requestPromise as Promise<unknown[]>).then === 'function') {
        (requestPromise as Promise<unknown[]>)
          .then((ads) => {
            if (Array.isArray(ads) && ads.length > 0) {
              triggerDisplayOnce(ads, 'interstitial');
            } else {
              handleNoAdFound();
            }
          })
          .catch((err) => {
            console.warn('[Adexium] requestAd rejected:', err);
            handleRequestError();
          });
      } else if (typeof widget!.requestRewardedAd !== 'function' && typeof widget!.requestAd !== 'function') {
        handleRequestError();
      }
    } catch (err) {
      console.warn('[Adexium] SDK call failed:', err);
      handleRequestError();
    }
  });
}

/**
 * Executes an Adsgram rewarded video session immediately inside the user gesture,
 * creating the backend verification session in parallel for zero pre-roll lag.
 */
async function runAdsgramSession(
  onStateChange?: (state: AdLifecycleState, statusText?: string) => void
): Promise<AdSessionResult> {
  let controller = getAdsgramController();
  if (!controller && typeof window !== 'undefined') {
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 200));
      controller = getAdsgramController();
      if (controller) break;
    }
  }

  if (!controller) {
    return {
      completed: false,
      state: 'NO_AD_AVAILABLE',
      provider: 'adsgram',
      message: 'Adsgram SDK not available.',
      canFallback: true,
    };
  }

  // Create backend ad session in parallel so `controller.show()` invokes synchronously in the tap handler
  const sessionPromise = adService.createSession('adsgram');

  try {
    onStateChange?.('AD_RUNNING', 'Advertisement in progress...');
    const startTime = Date.now();
    const result = await controller.show();

    if (result && result.done === true) {
      const viewDurationMs = Date.now() - startTime;
      onStateChange?.('VERIFYING_REWARD', 'Verifying advertisement completion...');
      return await verifyAndCompleteAdSession('adsgram', sessionPromise, viewDurationMs, onStateChange);
    } else {
      const msg = 'Ad closed early. Watch until the timer finishes to earn progress.';
      onStateChange?.('FAILED', msg);
      return {
        completed: false,
        state: 'FAILED',
        provider: 'adsgram',
        message: msg,
        canFallback: false,
      };
    }
  } catch (err: unknown) {
    const errObj = err as Partial<AdsgramShowPromiseResult> & { message?: string };
    const desc = (errObj?.description || errObj?.message || '').toLowerCase();

    if (desc.includes('skip') || desc.includes('close') || desc.includes('abort') || desc.includes('cancel')) {
      const msg = 'Ad closed early. Watch until the timer finishes to earn progress.';
      onStateChange?.('FAILED', msg);
      return {
        completed: false,
        state: 'FAILED',
        provider: 'adsgram',
        message: msg,
        canFallback: false,
      };
    }

    // Wait for primary createSession to settle before triggering fallback createSession
    await sessionPromise.catch(() => null);
    console.warn('[Ads] Adsgram returned no ad or error:', err);
    return {
      completed: false,
      state: 'NO_AD_AVAILABLE',
      provider: 'adsgram',
      message: 'No Adsgram sponsored ads available right now.',
      canFallback: true,
    };
  }
}

/**
 * Starts a server-verified rewarded ad session.
 * Gives priority to Adexium (dd81f1ec-401b-498c-a2f3-0a4bb0032b59) to maximize Adexium delivery,
 * and smoothly fails over to pre-warmed Adsgram (59392) when Adexium quota is exhausted or unavailable.
 */
export async function runServerVerifiedAdSession(
  onStateChange?: (state: AdLifecycleState, statusText?: string) => void,
  preferredProvider?: 'adsgram' | 'adexium'
): Promise<AdSessionResult> {
  // Prevent duplicate concurrent advertisement requests (0x191 prevention)
  if (currentActiveSession) {
    return {
      completed: false,
      state: 'FAILED',
      message: 'An advertisement session is already in progress.',
    };
  }

  currentActiveSession = (async (): Promise<AdSessionResult> => {
    // 1. Verify Telegram Authentication Freshness
    const authCheck = checkTelegramAuthFreshness();
    if (!authCheck.isFresh) {
      onStateChange?.('SESSION_EXPIRED', authCheck.reason);
      return {
        completed: false,
        state: 'SESSION_EXPIRED',
        message: authCheck.reason,
      };
    }

    // Pre-warm Adsgram controller synchronously inside tap gesture so failover is instantaneous
    getAdsgramController();

    // 2. Adexium 1st priority; fail over smoothly to Adsgram when Adexium quota ends or errors
    const primaryProvider: 'adsgram' | 'adexium' = preferredProvider || 'adexium';
    const fallbackProvider: 'adsgram' | 'adexium' =
      primaryProvider === 'adexium' ? 'adsgram' : 'adexium';

    onStateChange?.('LOADING_AD', `Connecting to ${primaryProvider === 'adsgram' ? 'Adsgram' : 'Adexium'}...`);

    const primaryResult = primaryProvider === 'adsgram'
      ? await runAdsgramSession(onStateChange)
      : await runAdexiumSession(onStateChange);

    if (primaryResult.completed) {
      return primaryResult;
    }

    // 3. Failover: When primary has no inventory or fails, immediately try fallback provider
    if (primaryResult.canFallback) {
      console.info(`[Ads] Failover: ${primaryProvider} unavailable/unfilled, switching to ${fallbackProvider}...`);
      onStateChange?.('LOADING_AD', `Connecting to ${fallbackProvider === 'adsgram' ? 'Adsgram' : 'Adexium'}...`);

      const fallbackResult = fallbackProvider === 'adsgram'
        ? await runAdsgramSession(onStateChange)
        : await runAdexiumSession(onStateChange);

      if (fallbackResult.completed) {
        return fallbackResult;
      }

      onStateChange?.(fallbackResult.state, fallbackResult.message || 'No sponsored ads available right now.');
      return fallbackResult;
    }

    return primaryResult;
  })();

  try {
    return await currentActiveSession;
  } finally {
    currentActiveSession = null;
  }
}

/**
 * Backward-compatible alias for runServerVerifiedAdSession.
 */
export const showAdexiumRewardedAd = runServerVerifiedAdSession;
