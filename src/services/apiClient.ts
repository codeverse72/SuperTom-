/**
 * Centralized API Client for SuperTom Backend Services
 * 
 * Supports JWT/Telegram InitData authentication, configurable base URL,
 * request timeouts, network failure handling, and structured error responses.
 * Ready to connect to the future Render backend.
 */

import { ApiResponse } from './types';

// Sanitize base URL by stripping trailing slashes, default to live Render backend
const RAW_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const PRODUCTION_BACKEND_URL = 'https://supertom-backend.onrender.com/api/v1';
const API_BASE_URL = (RAW_BASE_URL && RAW_BASE_URL.trim().length > 0)
  ? RAW_BASE_URL.replace(/\/+$/, '') 
  : PRODUCTION_BACKEND_URL;

class ApiClient {
  private authToken: string | null = (() => {
    try {
      return localStorage.getItem('supertom_auth_token');
    } catch {
      return null;
    }
  })();
  private rawInitData: string | null = null;
  private activeBaseUrl: string | null = null;

  private isHostedHttpsProxyEligible(): boolean {
    if (typeof window === 'undefined') return false;
    const { protocol, hostname } = window.location;
    return (
      protocol === 'https:' &&
      hostname !== 'localhost' &&
      !hostname.startsWith('127.') &&
      !hostname.includes('onrender.com') &&
      API_BASE_URL.startsWith('http')
    );
  }

  /**
   * Sets the bearer session token returned from backend auth verification and persists to storage.
   */
  public setAuthToken(token: string | null) {
    this.authToken = token;
    try {
      if (token) {
        localStorage.setItem('supertom_auth_token', token);
      } else {
        localStorage.removeItem('supertom_auth_token');
      }
    } catch {}
  }

  public getAuthToken(): string | null {
    return this.authToken;
  }

  /**
   * Sets the raw Telegram initData string for initial auth requests.
   */
  public setRawInitData(initData: string | null) {
    this.rawInitData = initData;
  }

  public getRawInitData(): string | null {
    return this.rawInitData;
  }

  /**
   * Checks whether the backend is configured (production default is active).
   */
  public isBackendConfigured(): boolean {
    return import.meta.env.VITE_BACKEND_DISABLED !== 'true';
  }

  /**
   * Central request pipeline with authentication headers, timeouts, and error handling.
   */
  private async request<T>(
    endpoint: string,
    options: RequestInit & { timeoutMs?: number } = {}
  ): Promise<ApiResponse<T>> {
    const formattedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const { timeoutMs = 30000, ...fetchOptions } = options;
    const method = (fetchOptions.method || 'GET').toUpperCase();
    const startPerf = Date.now();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(fetchOptions.headers as Record<string, string> || {}),
    };

    // Attach JWT session token if authenticated
    if (this.authToken) {
      headers['Authorization'] = `Bearer ${this.authToken}`;
    }

    // Attach raw Telegram InitData header if available
    if (this.rawInitData) {
      headers['X-Telegram-Init-Data'] = this.rawInitData;
    }

    const executeFetch = async (targetUrl: string, hopTimeoutMs: number): Promise<Response> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), Math.max(1500, hopTimeoutMs));
      try {
        return await fetch(targetUrl, {
          ...fetchOptions,
          headers,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
    };

    const proxyEligible = this.isHostedHttpsProxyEligible();
    const proxyUrl = `/api/v1${formattedEndpoint}`;
    const directUrl = `${API_BASE_URL}${formattedEndpoint}`;
    const preferProxy = proxyEligible && this.activeBaseUrl !== API_BASE_URL;
    const primaryUrl = preferProxy ? proxyUrl : directUrl;
    const fallbackUrl = preferProxy ? directUrl : (proxyEligible ? proxyUrl : null);

    const isJsonResponse = (res: Response): boolean =>
      (res.headers.get('content-type') || '').toLowerCase().includes('application/json');

    try {
      let response: Response;
      try {
        const primaryTimeout = fallbackUrl ? Math.min(timeoutMs, 14000) : timeoutMs;
        response = await executeFetch(primaryUrl, primaryTimeout);

        // If same-origin proxy isn't configured on this host (returns HTML SPA fallback) or gateway failed, fall back cleanly
        const needsFallback =
          fallbackUrl !== null &&
          ((preferProxy && !isJsonResponse(response)) || [502, 503, 504].includes(response.status));

        if (needsFallback && fallbackUrl) {
          if (preferProxy && !isJsonResponse(response)) {
            this.activeBaseUrl = API_BASE_URL;
          }
          const remaining = timeoutMs - (Date.now() - startPerf);
          if (remaining > 2500) {
            response = await executeFetch(fallbackUrl, remaining);
          }
        }
      } catch (primaryErr: unknown) {
        const isAbort = primaryErr instanceof Error && primaryErr.name === 'AbortError';
        const remaining = timeoutMs - (Date.now() - startPerf);
        // Allow fallback on abort for idempotent GET/health probes or if primary stalled before reaching backend
        const allowAbortFallback = method === 'GET' || preferProxy;
        if (!fallbackUrl || remaining <= 2500 || (isAbort && !allowAbortFallback)) {
          throw primaryErr;
        }
        response = await executeFetch(fallbackUrl, remaining);
      }

      // Brief single retry on transient 502/503/504 ONLY if not maintenance mode and sufficient timeout budget remains
      const isMaintenanceHeader = response.headers.get('X-Maintenance-Mode') === '1';
      const remainingBeforeRetry = timeoutMs - (Date.now() - startPerf);
      if (!isMaintenanceHeader && [502, 503, 504].includes(response.status) && remainingBeforeRetry > 4000) {
        await new Promise((r) => setTimeout(r, 1000));
        const budgetAfterWait = timeoutMs - (Date.now() - startPerf);
        if (budgetAfterWait > 2000) {
          response = await executeFetch(response.url || directUrl, budgetAfterWait);
        }
      }

      if (response.ok && isJsonResponse(response) && preferProxy && response.url.includes('/api/v1/')) {
        this.activeBaseUrl = '/api/v1';
      }

      if (!response.ok) {
        let errorMsg = `Server error: ${response.status} ${response.statusText}`;
        let errorCode = `HTTP_${response.status}`;
        try {
          const errorJson = await response.json();
          if (errorJson.error?.message) {
            errorMsg = errorJson.error.message;
          } else if (errorJson.message) {
            errorMsg = errorJson.message;
          }
          if (errorJson.error?.code) {
            errorCode = errorJson.error.code;
          }
          if (errorCode === 'MAINTENANCE_MODE' && typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('supertom_maintenance_mode', {
                detail: {
                  enabled: true,
                  message: errorMsg,
                  estimatedResumeAt: errorJson.error?.details?.estimatedResumeAt || null,
                },
              })
            );
          }
        } catch {
          // Response body was not JSON
        }

        return {
          success: false,
          error: {
            code: errorCode,
            message: errorMsg,
          },
        };
      }

      const json = await response.json();

      // If backend returns enveloped ApiResponse: { success: true, data: T }
      if (json && typeof json === 'object' && ('success' in json || 'data' in json)) {
        return {
          success: json.success !== undefined ? Boolean(json.success) : true,
          data: json.data !== undefined ? (json.data as T) : (json as T),
          error: json.error,
        };
      }

      return {
        success: true,
        data: json as T,
      };
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        success: false,
        error: {
          code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isAbort
            ? 'Request timed out. Please check your network connection.'
            : 'Server temporarily unreachable or waking up. Please try again in a few seconds.',
          details: err instanceof Error ? err.message : String(err),
        },
      };
    }
  }

  public async get<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'GET' });
  }

  public async post<T, B = unknown>(
    endpoint: string,
    body?: B,
    options?: { timeoutMs?: number }
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
      timeoutMs: options?.timeoutMs,
    });
  }

  public async put<T, B = unknown>(endpoint: string, body?: B): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();
