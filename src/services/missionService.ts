/**
 * Mission System Service
 */

import { apiClient } from './apiClient';
import {
  ApiResponse,
  CreateDepositIntentResponseDto,
  MissionDto,
  PromotionEligibilityDto,
  PromotionTargetType,
} from './types';

export const missionService = {
  getMissions: async (): Promise<ApiResponse<MissionDto[]>> => {
    return apiClient.get<MissionDto[]>('/missions');
  },
  verifyMission: async (missionId: string): Promise<ApiResponse<{ verified: boolean; mission: MissionDto }>> => {
    return apiClient.post<{ verified: boolean; mission: MissionDto }>(`/missions/${missionId}/verify`);
  },
  claimMissionReward: async (missionId: string): Promise<ApiResponse<{ rewardPoops: number; newBalance: number }>> => {
    return apiClient.post<{ rewardPoops: number; newBalance: number }>(`/missions/${missionId}/claim`);
  },
  getPromotionStatus: async (): Promise<ApiResponse<PromotionEligibilityDto>> => {
    return apiClient.get<PromotionEligibilityDto>('/missions/promotions/status');
  },
  createPromotionPaymentIntent: async (data: {
    currency: string;
    network: string;
  }): Promise<ApiResponse<CreateDepositIntentResponseDto>> => {
    return apiClient.post<CreateDepositIntentResponseDto>('/missions/promotions/payment-intent', data);
  },
  publishPromotion: async (data: {
    title: string;
    description?: string;
    targetType: PromotionTargetType;
    url: string;
    depositId?: string;
  }): Promise<ApiResponse<{ mission: MissionDto }>> => {
    return apiClient.post<{ mission: MissionDto }>('/missions/promotions', data);
  },
};
