import { apiClient } from './apiClient';
import {
  ApiResponse,
  TrustOverviewDto,
  WorkshopOrderDto,
  WorkshopOverviewDto,
} from './types';

export type WorkshopTelemetryEventName =
  | 'WORKSHOP_OPENED'
  | 'PRODUCT_VIEWED'
  | 'PRODUCT_DETAILS_OPENED'
  | 'CHECKOUT_INITIATED'
  | 'PAYMENT_COMPLETED'
  | 'PAYMENT_FAILED'
  | 'MEMBERSHIP_PURCHASED'
  | 'MEMBERSHIP_RENEWED'
  | 'REFUND_REQUESTED'
  | 'DEPOSIT_PAGE_VISITED'
  | 'WALLET_OPENED'
  | 'DEPOSIT_VERIFIED'
  | 'TRUST_CENTER_VIEWED';

export const workshopService = {
  async getOverview(): Promise<ApiResponse<WorkshopOverviewDto>> {
    return apiClient.get<WorkshopOverviewDto>('/workshop/overview');
  },

  async createOrder(payload: {
    productId: string;
    idempotencyKey: string;
    abExperimentId?: string;
    abVariantKey?: string;
  }): Promise<ApiResponse<WorkshopOrderDto>> {
    return apiClient.post<WorkshopOrderDto>('/workshop/orders', payload);
  },

  async getOrderStatus(orderId: string): Promise<
    ApiResponse<{
      id: string;
      status: WorkshopOrderDto['status'];
      priceStars: number;
      paymentCurrency: string;
      telegramPaymentChargeId: string | null;
      failureReason: string | null;
      refundReason: string | null;
      fulfilledAt: string | null;
      refundedAt: string | null;
    }>
  > {
    return apiClient.get(`/workshop/orders/${encodeURIComponent(orderId)}`);
  },

  async recordClientStatus(
    orderId: string,
    status: 'paid' | 'cancelled' | 'failed' | 'pending'
  ): Promise<ApiResponse<{ id: string; status: WorkshopOrderDto['status']; telegramConfirmed: boolean }>> {
    return apiClient.post(`/workshop/orders/${encodeURIComponent(orderId)}/client-status`, { status });
  },

  async cancelMembership(): Promise<ApiResponse<{ status: string; expiresAt: string; message: string }>> {
    return apiClient.post('/workshop/membership/cancel', {});
  },

  async claimMemberDailyPerk(): Promise<ApiResponse<{ newBalance: number; bonusPoops: number; message: string }>> {
    return apiClient.post('/workshop/membership/claim-perk', {});
  },

  async equipCosmetic(
    productId: string,
    equipped: boolean
  ): Promise<ApiResponse<{ productId: string; isEquipped: boolean; message: string }>> {
    return apiClient.post(`/workshop/cosmetics/${encodeURIComponent(productId)}/equip`, { equipped });
  },

  async trackEvent(payload: {
    eventName: WorkshopTelemetryEventName;
    sessionId?: string;
    productId?: string;
    experimentId?: string;
    variantKey?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    try {
      await apiClient.post('/workshop/analytics/event', payload);
    } catch {
      // Telemetry failures must never block gameplay
    }
  },

  async getTrustOverview(): Promise<ApiResponse<TrustOverviewDto>> {
    return apiClient.get<TrustOverviewDto>('/trust/overview');
  },

  async verifyPublicPayout(query: string): Promise<
    ApiResponse<{
      found: boolean;
      recordType?: 'USDT_WITHDRAWAL' | 'MUSK_WITHDRAWAL';
      id?: string;
      player?: string;
      status?: string;
      amountDisplay?: string;
      network?: string;
      txHash?: string | null;
      explorerUrl?: string | null;
      rejectionReason?: string | null;
      createdAt?: string;
      reviewedAt?: string | null;
      query?: string;
    }>
  > {
    return apiClient.get(`/trust/verify?q=${encodeURIComponent(query.trim())}`);
  },

  async submitSupportTicket(payload: {
    category: 'DEPOSIT' | 'STARS_PAYMENT' | 'MEMBERSHIP' | 'WITHDRAWAL' | 'GENERAL';
    orderId?: string;
    depositId?: string;
    subject: string;
    message: string;
  }): Promise<ApiResponse<{ ticket: { id: string; status: string; createdAt: string }; message: string }>> {
    return apiClient.post('/trust/support', payload);
  },
};
