import { apiClient } from './apiClient';
import {
  ApiResponse,
  CrateOpenResultDto,
  CrateOverviewDto,
  CratePurchaseIntentDto,
  CratePurchaseVerifyResultDto,
} from './types';

export const crateService = {
  async getOverview(): Promise<ApiResponse<CrateOverviewDto>> {
    return apiClient.get<CrateOverviewDto>('/crates/overview');
  },

  async openCrate(crateTypeId: string, idempotencyKey: string): Promise<ApiResponse<CrateOpenResultDto>> {
    return apiClient.post<CrateOpenResultDto>('/crates/open', {
      crateTypeId,
      idempotencyKey,
    });
  },

  async createPurchaseIntent(
    crateTypeId: string,
    currency: string,
    network: string
  ): Promise<ApiResponse<CratePurchaseIntentDto>> {
    return apiClient.post<CratePurchaseIntentDto>('/crates/purchase/intent', {
      crateTypeId,
      currency,
      network,
    });
  },

  async verifyPurchasePayment(
    purchaseId: string,
    txHash?: string
  ): Promise<ApiResponse<CratePurchaseVerifyResultDto>> {
    return apiClient.post<CratePurchaseVerifyResultDto>(
      `/crates/purchase/${encodeURIComponent(purchaseId)}/verify`,
      txHash ? { txHash } : {}
    );
  },

  async requestMuskWithdrawal(payload: {
    amountMusk: number;
    network: string;
    walletAddress: string;
    idempotencyKey: string;
  }): Promise<
    ApiResponse<{
      id: string;
      amountMusk: number;
      referenceUsd: number;
      feeUsdt: number;
      network: string;
      walletAddress: string;
      status: string;
      transactionRef: string;
      createdAt: string;
      message: string;
    }>
  > {
    return apiClient.post('/crates/musk/withdraw', payload);
  },
};
