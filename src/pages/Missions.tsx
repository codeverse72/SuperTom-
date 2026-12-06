import React, { useState, useEffect } from 'react';
import chestPurpleImg from '../assets/dashboard/chest_purple.png';
import { 
  Send, 
  MessageCircle, 
  Share2, 
  Users, 
  Crown, 
  CalendarCheck, 
  Cookie, 
  Clock, 
  Disc, 
  Sparkles, 
  Trophy, 
  Check, 
  ShieldCheck, 
  Gift,
  ArrowRight,
  RefreshCw,
  Copy,
  Tv,
  AlertCircle,
  Zap,
  Wallet,
  X,
  ChevronRight,
  Megaphone,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { Mission, MissionCategory } from '../config/gameConfig';
import { formatNumber } from '../utils/probability';
import { sound } from '../utils/sound';
import { shareViaTelegram, generateReferralLink } from '../utils/telegram';
import { runServerVerifiedAdSession, getAdsgramController, AdLifecycleState } from '../utils/adexiumRewarded';
import { useTonConnect } from '../hooks/useTonConnect';
import { paymentService } from '../services/paymentService';
import { missionService } from '../services/missionService';
import { CreateDepositIntentResponseDto, PromotionEligibilityDto, PromotionTargetType } from '../services/types';
import { QRCode } from '../components/QRCode';
import { validateNetworkAddress } from '../utils/validation';

const PROMOTION_NETWORK_OPTIONS = [
  { id: 'TON', label: 'TON', currency: 'TON', network: 'TON' },
  { id: 'USDT_TRC20', label: 'USDT TRC20', currency: 'USDT_TRC20', network: 'Tron' },
  { id: 'USDT_BEP20', label: 'USDT BEP20', currency: 'USDT_BEP20', network: 'BNB' },
  { id: 'SOL', label: 'Solana', currency: 'SOL', network: 'Solana' },
] as const;

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Send,
  MessageCircle,
  Share2,
  Users,
  Crown,
  CalendarCheck,
  Cookie,
  Clock,
  Disc,
  Sparkles,
  Trophy,
  Tv,
  Wallet
};

interface MissionsProps {
  onNavigateToDeposit?: () => void;
}

export const Missions: React.FC<MissionsProps> = ({ onNavigateToDeposit }) => {
  const { missions, verifyMission, claimMission, refreshMissions, refreshReferralStats, user, showToast } = useGame();
  const [activeCategory, setActiveCategory] = useState<MissionCategory | 'all'>('all');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [copiedMissionId, setCopiedMissionId] = useState<string | null>(null);
  const [adButtonState, setAdButtonState] = useState<AdLifecycleState>('READY');
  const [adStatusMessage, setAdStatusMessage] = useState<string | null>(null);

  // Paid $1.00 Promotions State
  const [promoEligibility, setPromoEligibility] = useState<PromotionEligibilityDto | null>(null);
  const [showPromotionModal, setShowPromotionModal] = useState(false);
  const [promoModalStep, setPromoModalStep] = useState<'pay' | 'publish'>('pay');
  const [selectedPromoNetworkId, setSelectedPromoNetworkId] = useState<string>('TON');
  const [promoPaymentIntent, setPromoPaymentIntent] = useState<CreateDepositIntentResponseDto | null>(null);
  const [isCreatingPromoIntent, setIsCreatingPromoIntent] = useState(false);
  const [promoTxHash, setPromoTxHash] = useState('');
  const [isVerifyingPromoPay, setIsVerifyingPromoPay] = useState(false);
  const [promoPayError, setPromoPayError] = useState<string | null>(null);
  const [copiedPromoField, setCopiedPromoField] = useState<string | null>(null);
  const [promoTargetType, setPromoTargetType] = useState<PromotionTargetType>('BOT');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoUrl, setPromoUrl] = useState('');
  const [promoDescription, setPromoDescription] = useState('');
  const [isPublishingPromo, setIsPublishingPromo] = useState(false);
  const [promoPublishError, setPromoPublishError] = useState<string | null>(null);

  const loadPromotionStatus = async (): Promise<PromotionEligibilityDto | null> => {
    try {
      const res = await missionService.getPromotionStatus();
      if (res.success && res.data) {
        setPromoEligibility(res.data);
        return res.data;
      }
    } catch {}
    return null;
  };

  useEffect(() => {
    getAdsgramController();
    void loadPromotionStatus();
    void refreshMissions();
    void refreshReferralStats();
  }, [refreshMissions, refreshReferralStats]);

  const loadPromoPaymentIntent = async (networkId: string) => {
    const netOpt = PROMOTION_NETWORK_OPTIONS.find((n) => n.id === networkId) || PROMOTION_NETWORK_OPTIONS[0];
    setIsCreatingPromoIntent(true);
    setPromoPayError(null);
    try {
      const res = await missionService.createPromotionPaymentIntent({
        currency: netOpt.currency,
        network: netOpt.network,
      });
      if (res.success && res.data) {
        setPromoPaymentIntent(res.data);
      } else {
        setPromoPayError(res.error?.message || 'Unable to generate $1.00 payment address.');
      }
    } catch {
      setPromoPayError('Network error while preparing $1.00 payment.');
    } finally {
      setIsCreatingPromoIntent(false);
    }
  };

  const handleOpenPromotionModal = async () => {
    sound.playTap();
    setPromoPayError(null);
    setPromoPublishError(null);
    setShowPromotionModal(true);

    const latest = await loadPromotionStatus();
    if (latest && latest.availableCredits > 0) {
      setPromoModalStep('publish');
    } else {
      setPromoModalStep('pay');
      void loadPromoPaymentIntent(selectedPromoNetworkId);
    }
  };

  const handleVerifyPromotionPayment = async (e?: React.FormEvent, checkOnChainOnly: boolean = false) => {
    if (e) e.preventDefault();
    if (!promoPaymentIntent?.id) {
      setPromoPayError('Please wait for the payment address to load first.');
      return;
    }

    setPromoPayError(null);
    setIsVerifyingPromoPay(true);

    try {
      const res = checkOnChainOnly
        ? await paymentService.checkOnChainDeposit(promoPaymentIntent.id)
        : await paymentService.verifyDeposit(promoPaymentIntent.id, promoTxHash.trim());

      if (res.success && res.data?.isCompleted) {
        sound.playReward();
        await loadPromotionStatus();
        setPromoTxHash('');
        setPromoModalStep('publish');
        showToast('Payment Verified!', '$1.00 confirmed on-chain. You can now add your bot or channel!', 'reward');
      } else if (res.success && res.data) {
        setPromoPayError(res.data.message || 'Transaction not confirmed yet. Wait a few seconds and re-check.');
      } else {
        setPromoPayError(res.error?.message || 'Could not verify transaction hash yet.');
      }
    } catch {
      setPromoPayError('Network error while verifying $1.00 payment.');
    } finally {
      setIsVerifyingPromoPay(false);
    }
  };

  const handlePublishPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoPublishError(null);

    if (!promoTitle.trim() || promoTitle.trim().length < 3) {
      setPromoPublishError('Please enter a name/title (at least 3 characters).');
      return;
    }
    if (!promoUrl.trim()) {
      setPromoPublishError('Please enter your Telegram bot @username or channel link.');
      return;
    }

    setIsPublishingPromo(true);
    try {
      const creditDepositId = promoEligibility?.verifiedUnusedDeposits?.[0]?.id;
      const res = await missionService.publishPromotion({
        title: promoTitle.trim(),
        description: promoDescription.trim() || undefined,
        targetType: promoTargetType,
        url: promoUrl.trim(),
        depositId: creditDepositId,
      });

      if (res.success) {
        sound.playCelebration();
        setPromoTitle('');
        setPromoUrl('');
        setPromoDescription('');
        setShowPromotionModal(false);
        setActiveCategory('promotions');
        await Promise.all([refreshMissions(), loadPromotionStatus()]);
        showToast('Promotion Published!', 'Your bot/channel is now live under Promotions!', 'reward');
      } else {
        setPromoPublishError(res.error?.message || 'Failed to publish promotion.');
      }
    } catch {
      setPromoPublishError('Network error while publishing promotion.');
    } finally {
      setIsPublishingPromo(false);
    }
  };

  // 8 seconds cooldown gap between quest ads
  const QUEST_AD_COOLDOWN_SECONDS = 8;
  const [adCooldownSeconds, setAdCooldownSeconds] = useState<number>(0);

  useEffect(() => {
    const checkCooldown = () => {
      try {
        const lastAdTimeStr = localStorage.getItem('supertom_last_quest_ad_time');
        if (lastAdTimeStr) {
          const lastTime = parseInt(lastAdTimeStr, 10);
          const elapsedSeconds = Math.floor((Date.now() - lastTime) / 1000);
          if (elapsedSeconds < QUEST_AD_COOLDOWN_SECONDS) {
            setAdCooldownSeconds(QUEST_AD_COOLDOWN_SECONDS - elapsedSeconds);
          } else {
            setAdCooldownSeconds(0);
          }
        }
      } catch {}
    };

    checkCooldown();
    const interval = setInterval(() => {
      setAdCooldownSeconds((prev) => {
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Wallet Quest State
  const [showWalletQuestModal, setShowWalletQuestModal] = useState(false);
  const [walletNetwork, setWalletNetwork] = useState<'TON' | 'USDT (TRC20)' | 'USDT (BEP20)'>('TON');
  const [walletAddressInput, setWalletAddressInput] = useState('');
  const [isSavingWallet, setIsSavingWallet] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const {
    isConnected: isTonConnected,
    walletAddress: tonWalletAddress,
    isLoading: isTonLoading,
    connectWallet: connectTonWallet,
  } = useTonConnect(showWalletQuestModal);

  const handleConnectTon = async () => {
    setWalletError(null);
    try {
      await connectTonWallet();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TON Connect failed';
      setWalletError(msg);
    }
  };

  const handleSaveManualWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalletError(null);
    const addr = walletAddressInput.trim();
    if (!addr) {
      setWalletError('Please enter your wallet address');
      return;
    }
    const val = validateNetworkAddress(walletNetwork, addr);
    if (!val.isValid) {
      setWalletError(val.error || 'Invalid wallet address format');
      return;
    }

    setIsSavingWallet(true);
    try {
      const res = await paymentService.saveWallet({ walletAddress: addr, network: walletNetwork });
      if (res.success) {
        sound.playReward();
        showToast('Wallet Connected!', '500 TomCoins quest ready to claim!', 'reward');
        setShowWalletQuestModal(false);
        setWalletAddressInput('');
        await verifyMission('m8_connect_wallet');
        await refreshMissions();
      } else {
        setWalletError(res.error?.message || 'Failed to save wallet address');
      }
    } catch {
      setWalletError('Network error while saving wallet');
    } finally {
      setIsSavingWallet(false);
    }
  };

  // If TON connected successfully, automatically save wallet and complete quest!
  useEffect(() => {
    if (showWalletQuestModal && isTonConnected && tonWalletAddress) {
      paymentService.saveWallet({ walletAddress: tonWalletAddress, network: 'TON' }).then(() => {
        sound.playReward();
        showToast('Wallet Connected!', '500 TomCoins quest ready to claim!', 'reward');
        setShowWalletQuestModal(false);
        verifyMission('m8_connect_wallet');
        refreshMissions();
      });
    }
  }, [showWalletQuestModal, isTonConnected, tonWalletAddress]);

  const isWalletMission = (m: Mission) =>
    m.id === 'm8_connect_wallet' ||
    m.id.includes('wallet') ||
    m.title.toLowerCase().includes('wallet');

  const isInviteMission = (m: Mission) =>
    m.id === 'm4_invite_3' || 
    m.id === 'm4' || 
    m.id === 'm5' ||
    m.id.includes('invite') || 
    m.title.toLowerCase().includes('invite') ||
    m.title.toLowerCase().includes('friend') ||
    m.title.toLowerCase().includes('share');

  const isWatchAdsMission = (m: Mission) => 
    m.id === 'm7_watch_30_ads' || 
    m.id.includes('watch_ads') || 
    m.id.includes('watch') || 
    m.title.toLowerCase().includes('watch') ||
    m.title.toLowerCase().includes('ad');

  const handleWatchAdQuest = async (mission: Mission) => {
    if (adCooldownSeconds > 0) {
      showToast('Cooldown Active', `Please wait ${adCooldownSeconds}s before watching the next ad.`, 'info');
      return;
    }

    if (
      adButtonState === 'LOADING_AD' ||
      adButtonState === 'AD_RUNNING' ||
      adButtonState === 'VERIFYING_REWARD'
    ) {
      return;
    }

    sound.playTap();

    const result = await runServerVerifiedAdSession((state, statusText) => {
      setAdButtonState(state);
      if (statusText) setAdStatusMessage(statusText);
    });

    if (result.completed) {
      sound.playReward();
      try {
        const nowStr = String(Date.now());
        localStorage.setItem('supertom_last_quest_ad_time', nowStr);
        localStorage.setItem('supertom_last_auto_ad_time', nowStr);
      } catch {}
      setAdCooldownSeconds(QUEST_AD_COOLDOWN_SECONDS);
      showToast(
        'Reward Credited!',
        result.message || 'Ad reward verified and credited to your quest!',
        'reward'
      );
      await refreshMissions();
      setTimeout(() => {
        setAdButtonState('READY');
        setAdStatusMessage(null);
      }, 1500);
    } else {
      if (result.state === 'NO_AD_AVAILABLE') {
        showToast(
          'No Ad Available',
          result.message || 'No sponsored ads are available right now. Please try again shortly.',
          'info'
        );
        setTimeout(() => {
          setAdButtonState('READY');
          setAdStatusMessage(null);
        }, 3500);
      } else if (result.state === 'SESSION_EXPIRED') {
        showToast(
          'Session Expired',
          result.message || 'Please close and reopen SuperTom from @SuperrTombot.',
          'error'
        );
        setTimeout(() => {
          setAdButtonState('READY');
          setAdStatusMessage(null);
        }, 5000);
      } else {
        showToast(
          'Ad Notice',
          result.message || 'Could not complete advertisement session.',
          'info'
        );
        setTimeout(() => {
          setAdButtonState('READY');
          setAdStatusMessage(null);
        }, 3500);
      }
    }
  };

  const getReferralUrl = () => {
    const refCode = user?.referralCode || (user?.telegramId ? String(user.telegramId) : '');
    return generateReferralLink(refCode);
  };

  const handleCopyReferralLink = (missionId: string) => {
    sound.playTap();
    const url = getReferralUrl();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    setCopiedMissionId(missionId);
    showToast('Copied!', 'Your SuperTom referral link was copied to clipboard.', 'success');
    setTimeout(() => setCopiedMissionId(null), 2500);
  };

  const handleShareReferralQuest = (mission: Mission) => {
    sound.playTap();
    const url = getReferralUrl();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    setCopiedMissionId(mission.id);
    shareViaTelegram(
      url,
      '🐱 Join me on SuperTom and start mining with King Tom! 👑 Boost your mining rate and claim free TomCoins!'
    );
    showToast('Telegram Share', 'Referral link copied & Telegram share opened!', 'success');
    setTimeout(() => setCopiedMissionId(null), 2500);

    if (mission.status === 'start') {
      verifyMission(mission.id);
    }
  };

  // 5 Filter categories: All, Daily, Social, Special, Promotions
  const categories: { id: 'all' | MissionCategory; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: missions.length },
    { id: 'daily', label: 'Daily', count: missions.filter(m => m.category === 'daily').length },
    { id: 'social', label: 'Social', count: missions.filter(m => m.category === 'social').length },
    { id: 'special', label: 'Special', count: missions.filter(m => m.category === 'special').length },
    { id: 'promotions', label: 'Promotions', count: missions.filter(m => m.category === 'promotions').length },
  ];

  const getMissionOrder = (m: Mission): number => {
    // 1. Top of every mission: Watch Ads
    if (isWatchAdsMission(m)) return 1;
    // 2. Share friends mission
    if (isInviteMission(m)) return 2;
    // 3. Connect Wallet Quest
    if (isWalletMission(m)) return 3;
    // 4. Social & In-Game quests in logical progression
    if (m.id === 'm1_join_channel' || m.id === 'm1' || m.title.toLowerCase().includes('channel')) return 4;
    if (m.id === 'm2_join_group' || m.id === 'm2' || m.title.toLowerCase().includes('group') || m.title.toLowerCase().includes('chat') || m.title.toLowerCase().includes('community')) return 5;
    if (m.id === 'm3_follow_x' || m.id === 'm3' || m.title.toLowerCase().includes('x') || m.title.toLowerCase().includes('twitter') || m.title.toLowerCase().includes('social')) return 6;
    if (m.id === 'm5_feed_5_biscuits' || m.id === 'm7' || m.title.toLowerCase().includes('feed') || m.title.toLowerCase().includes('biscuit')) return 7;
    if (m.id === 'm6_reach_level_5' || m.id === 'm6' || m.title.toLowerCase().includes('level') || m.title.toLowerCase().includes('check-in')) return 8;
    return 9;
  };

  const filteredMissions = missions
    .filter(m => activeCategory === 'all' ? true : m.category === activeCategory)
    .sort((a, b) => getMissionOrder(a) - getMissionOrder(b));

  const totalRewardsAvailable = missions.reduce((sum, m) => sum + m.reward, 0);

  // Fully connected mission interaction handler
  const handleMissionInteraction = async (mission: Mission) => {
    sound.playTap();

    if (mission.status === 'claimed') {
      showToast('Already Claimed', 'You have already claimed this mission bounty!', 'info');
      return;
    }

    if (mission.status === 'completed') {
      setClaimingId(mission.id);
      claimMission(mission.id);
      setTimeout(() => setClaimingId(null), 1000);
      return;
    }

    if (isWatchAdsMission(mission)) {
      await handleWatchAdQuest(mission);
      return;
    }

    // Connect Crypto Wallet Quest
    if (isWalletMission(mission)) {
      setShowWalletQuestModal(true);
      return;
    }

    // Special handling for Referral / Invite quests
    if (isInviteMission(mission)) {
      if (mission.status === 'start') {
        handleShareReferralQuest(mission);
        return;
      }
      if (mission.status === 'verify' || mission.status === 'in_progress') {
        setVerifyingId(mission.id);
        verifyMission(mission.id);
        setTimeout(() => setVerifyingId(null), 1500);
        return;
      }
    }

    if (mission.status === 'verify' || mission.status === 'in_progress') {
      setVerifyingId(mission.id);
      verifyMission(mission.id);
      setTimeout(() => setVerifyingId(null), 1500);
      return;
    }

    // Status: 'start'
    if (mission.actionUrl) {
      if (window.Telegram?.WebApp?.openTelegramLink && mission.actionUrl.includes('t.me/')) {
        window.Telegram.WebApp.openTelegramLink(mission.actionUrl);
      } else {
        window.open(mission.actionUrl, '_blank', 'noopener,noreferrer');
      }
      setVerifyingId(mission.id);
      setTimeout(() => {
        verifyMission(mission.id);
        setVerifyingId(null);
      }, 2500);
      return;
    }

    if (mission.id === 'm5_feed_5_biscuits') {
      showToast('Feed Tom', 'Feed King Tom biscuits on the home screen to progress on this quest!', 'info');
      verifyMission(mission.id);
      return;
    }

    setVerifyingId(mission.id);
    verifyMission(mission.id);
    setTimeout(() => setVerifyingId(null), 1200);
  };

  return (
    <div className="space-y-4 pb-20 select-none">
      {/* 3. REWARD BANNER featuring SuperTom cat mascot & 3D treasure chest */}
      <div className="rounded-3xl bg-[#111827] p-4.5 border border-[#1F2937] shadow-2xl relative overflow-hidden">
        {/* Ambient Emerald & Gold glow rings */}
        <div className="absolute -top-14 -right-14 w-40 h-40 bg-[#10B981]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-36 h-36 bg-[#F59E0B]/8 rounded-full blur-2xl pointer-events-none" />

        <div className="relative flex items-center justify-between gap-3">
          {/* Text & Headlines */}
          <div className="flex-1 min-w-0 pr-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F59E0B]/12 border border-[#F59E0B]/25 text-[#F59E0B] text-[10px] font-bold uppercase tracking-wider mb-1">
              <Gift className="w-3 h-3" />
              <span>Royal Bounty</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-[#F59E0B] font-display tracking-tight leading-tight">
              Complete Missions!
            </h2>
            <h3 className="text-base sm:text-lg font-black text-[#F9FAFB] font-display leading-tight">
              Earn Free TomCoins!
            </h3>

            <p className="text-xs text-[#9CA3AF] mt-1 leading-snug">
              Complete tasks to unlock instant TomCoin rewards and boost King Tom!
            </p>

            {/* Total Rewards Available in Catalogue */}
            <div className="flex items-center gap-3 mt-3 pt-2.5 border-t border-[#1F2937] text-xs">
              <div>
                <span className="text-[10px] text-[#9CA3AF] block uppercase font-bold">Total Rewards Pool</span>
                <span className="text-sm font-black text-[#F59E0B] font-mono">
                  +{totalRewardsAvailable.toLocaleString()} 👑
                </span>
              </div>
              <div className="w-[1px] h-6 bg-[#1F2937]" />
              <div>
                <span className="text-[10px] text-[#9CA3AF] block uppercase font-bold">Quests</span>
                <span className="text-sm font-black text-[#F9FAFB] font-mono">
                  {missions.length} Available
                </span>
              </div>
            </div>
          </div>

          {/* Dual 3D Graphic: Cat Mascot with Treasure Chest */}
          <div className="relative shrink-0 flex items-center">
            {/* Treasure Chest */}
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-[#1F2937] p-0.5 bg-[#080C14] shadow-lg -mr-4 z-10">
              <img
                src={chestPurpleImg}
                alt="Treasure Chest"
                className="w-full h-full object-contain p-1 rounded-xl"
              />
            </div>

            {/* Cat Mascot Avatar */}
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-[#F59E0B] p-0.5 bg-[#111827] shadow-lg z-20">
              <img
                src="/assets/dashboard/avatar.png"
                alt="SuperTom Cat Mascot"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
          </div>
        </div>

        {/* Live Quests Banner */}
        <div className="mt-3.5 p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937] text-[11px] text-[#9CA3AF] flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
          <p className="leading-snug">
            <strong className="text-[#34D399]">Live Quests:</strong> Complete quests and claim verified rewards directly to your balance. All progress is server-validated.
          </p>
        </div>
      </div>

      {/* 4. MISSION CATEGORIES (All, Daily, Social, Special, Promotions) */}
      <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#111827] border border-[#1F2937] overflow-x-auto">
        {categories.map((cat) => {
          const isActive = activeCategory === cat.id;

          return (
            <button
              key={cat.id}
              onClick={() => {
                if (activeCategory !== cat.id) {
                  sound.playTabSwitch();
                } else {
                  sound.playTap();
                }
                setActiveCategory(cat.id);
              }}
              className={`shrink-0 flex-1 py-2 px-2 rounded-xl text-[11px] font-extrabold tracking-wide transition-all duration-200 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#1E293B] border border-[#334155] text-[#F59E0B] shadow-sm'
                  : 'text-[#9CA3AF] hover:text-[#F9FAFB] hover:bg-[#080C14]/60'
              }`}
            >
              <span>{cat.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                isActive ? 'bg-[#080C14] text-[#F59E0B]' : 'bg-[#080C14] text-[#9CA3AF]'
              }`}>
                {cat.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4.5 PROMOTIONS SECTION CARD (Shown in Promotions tab) */}
      {activeCategory === 'promotions' && (
        <div className="rounded-3xl p-4 bg-[#111827] border border-[#1F2937] shadow-xl space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B] shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className="text-sm font-black text-[#F9FAFB] font-display">
                    Promote Your Bot or Channel
                  </h4>
                  <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/12 border border-[#F59E0B]/25 text-[#F59E0B] text-[10px] font-mono font-bold">
                    $1.00 USDT
                  </span>
                </div>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
                  Feature your Telegram bot, channel, or group to all SuperTom players. Pay <strong className="text-[#F59E0B]">$1.00</strong> first; once verified on-chain, you can publish immediately!
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937]">
            <span className="text-[#9CA3AF] font-medium">
              {promoEligibility && promoEligibility.availableCredits > 0
                ? '✓ Verified $1.00 payment ready — add your bot/channel below!'
                : 'Step 1: Pay & verify $1.00 → Step 2: Add Bot / Channel'}
            </span>
            {promoEligibility && promoEligibility.availableCredits > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#10B981]/12 border border-[#10B981]/25 text-[#34D399] font-bold shrink-0">
                {promoEligibility.availableCredits} Unlocked
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenPromotionModal}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-95 text-[#F9FAFB] font-black text-xs uppercase tracking-wider shadow-[0_4px_16px_rgba(16,185,129,0.25)] transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Megaphone className="w-4 h-4" />
            <span>
              {promoEligibility && promoEligibility.availableCredits > 0
                ? 'Add Your Bot / Channel (Payment Verified ✓)'
                : 'Pay $1.00 to Promote Your Bot / Channel'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Empty Promotions Notice when none published yet */}
      {activeCategory === 'promotions' && filteredMissions.length === 0 && (
        <div className="rounded-3xl p-6 bg-[#111827] border border-[#1F2937] text-center space-y-2">
          <p className="text-sm font-bold text-[#F9FAFB] font-display">No Active Promotions Yet</p>
          <p className="text-xs text-[#9CA3AF]">
            Be the first to promote your Telegram bot or channel to thousands of SuperTom miners for just $1.00!
          </p>
        </div>
      )}

      {/* 5. FEATURED VIP DEPOSIT QUEST */}
      <div
        style={{ background: 'linear-gradient(145deg, #111E26 0%, #0D1B1E 100%)' }}
        className="rounded-3xl p-4 border border-[#F59E0B]/40 shadow-xl relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 bg-[#F59E0B] text-[#080C14] font-black text-[9px] uppercase px-3 py-0.5 rounded-bl-xl tracking-wider shadow-md">
          VIP QUEST • +30% BONUS
        </div>

        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#1E293B] border border-[#F59E0B]/40 flex items-center justify-center text-[#F59E0B] shrink-0 mt-0.5">
            <Crown className="w-6 h-6 fill-[#F59E0B]/20" />
          </div>

          <div className="flex-1 min-w-0 pr-16">
            <h4 className="text-sm font-black text-[#F9FAFB] font-display flex items-center gap-1.5">
              <span>Make First Deposit</span>
              <span className="text-[10px] text-[#F59E0B] font-bold">($1.00+)</span>
            </h4>
            <p className="text-xs text-[#9CA3AF] mt-0.5 leading-snug">
              Deposit crypto to unlock cashouts, get 2,000+ TomCoins & +30% mining speed boost!
            </p>
            <div className="flex items-center gap-2 mt-2">
              <span className="px-2 py-0.5 rounded-md bg-[#F59E0B]/12 border border-[#F59E0B]/25 text-[#F59E0B] font-mono font-black text-xs">
                +2,000 TomCoins
              </span>
              <span className="text-[10px] text-[#34D399] font-bold px-2 py-0.5 rounded-md bg-[#10B981]/12 border border-[#10B981]/25">
                ✓ Unlocks Cashouts
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playGoldDrop();
            if (onNavigateToDeposit) {
              onNavigateToDeposit();
            } else {
              window.location.hash = '#payout';
            }
          }}
          className="mt-3 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-95 text-[#F9FAFB] font-black text-xs uppercase tracking-wider shadow-[0_4px_16px_rgba(16,185,129,0.25)] transition-all cursor-pointer flex items-center justify-center gap-1.5"
        >
          <Zap className="w-3.5 h-3.5 fill-[#F9FAFB] text-[#F9FAFB]" />
          <span>DEPOSIT & CLAIM VIP PASS (FROM $1.00)</span>
          <ArrowRight className="w-3.5 h-3.5 stroke-[3]" />
        </button>
      </div>

      {/* 6. MISSION CARDS LIST */}
      <div className="space-y-3">
        {filteredMissions.map((mission) => {
          const Icon = iconMap[mission.icon] || Sparkles;
          const isCompleted = mission.status === 'completed';
          const isClaimed = mission.status === 'claimed';
          const isInvite = isInviteMission(mission);

          return (
            <div
              key={mission.id}
              className="rounded-3xl p-4 bg-[#111827] border border-[#1F2937] hover:border-[#334155] transition-all duration-200 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3">
                {/* Sovereign Vault Icon Container */}
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border border-[#334155] bg-[#1E293B] text-[#F59E0B] shadow-md">
                  <Icon className="w-6 h-6" />
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-sm font-extrabold text-[#F9FAFB] font-display tracking-tight">
                      {mission.title}
                    </h4>
                    {mission.badge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-[#080C14] text-[#F59E0B] border border-[#1F2937]">
                        {mission.badge}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
                    {mission.description}
                  </p>

                  {/* Progress Indicator */}
                  {mission.total > 1 && (
                    <div className="mt-2.5">
                      <div className="flex justify-between items-center text-[10px] font-semibold text-[#9CA3AF] mb-1">
                        <span>Progress</span>
                        <span className="font-mono text-[#F59E0B] font-bold">
                          {Math.min(mission.progress || 0, mission.total)} / {mission.total}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#080C14] border border-[#1F2937] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#F59E0B] transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.round(((mission.progress || 0) / mission.total) * 100))}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Reward Amount */}
                <div className="shrink-0 text-right">
                  <div className="flex items-center gap-1 justify-end">
                    <span className="text-xs">👑</span>
                    <span className="text-sm font-black text-[#F59E0B] font-mono">
                      +{formatNumber(mission.reward)}
                    </span>
                  </div>
                  <span className="text-[9px] uppercase font-bold text-[#9CA3AF]">
                    TOM
                  </span>
                </div>
              </div>

              {/* Dedicated Referral Link Box for Invite Mission */}
              {isInvite && !isClaimed && (
                <div className="mt-3 p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937] flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden">
                    <Users className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                    <span className="text-[11px] font-mono text-[#9CA3AF] truncate select-all">
                      {getReferralUrl()}
                    </span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyReferralLink(mission.id);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-[#1E293B] hover:bg-[#273549] text-[#F9FAFB] border border-[#334155] text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer shadow-sm"
                  >
                    {copiedMissionId === mission.id ? (
                      <>
                        <Check className="w-3 h-3 text-[#34D399]" />
                        <span className="text-[#34D399]">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-[#F59E0B]" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Status and Action Button Bar */}
              <div className="mt-3.5 pt-3 border-t border-[#1F2937] flex items-center justify-between gap-2">
                {/* Status Indicator */}
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <span className="text-[#9CA3AF]">Status:</span>
                  {isClaimed ? (
                    <span className="text-[#34D399] font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Claimed
                    </span>
                  ) : isCompleted ? (
                    <span className="text-[#F59E0B] font-bold animate-pulse">
                      Ready to Claim!
                    </span>
                  ) : mission.status === 'verify' || mission.status === 'in_progress' ? (
                    <span className="text-[#34D399] font-bold">
                      In Progress
                    </span>
                  ) : (
                    <span className="text-[#9CA3AF] font-bold">
                      Available
                    </span>
                  )}
                </div>

                {/* Action Button: State-driven interactive UI */}
                <div>
                  {isClaimed ? (
                    <div className="px-3 py-1.5 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 text-[#34D399] text-xs font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 text-[#34D399]" />
                      <span>Claimed</span>
                    </div>
                  ) : isCompleted ? (
                    <button
                      onClick={() => handleMissionInteraction(mission)}
                      disabled={claimingId === mission.id}
                      className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] text-xs font-extrabold flex items-center gap-1.5 shadow-[0_4px_16px_rgba(16,185,129,0.25)] active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {claimingId === mission.id ? (
                        <>
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>Claiming...</span>
                        </>
                      ) : (
                        <>
                          <Gift className="w-3.5 h-3.5" />
                          <span>Claim Reward</span>
                        </>
                      )}
                    </button>
                  ) : isInvite ? (
                    <div className="flex items-center gap-1.5">
                      {mission.status === 'start' ? (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyReferralLink(mission.id);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-[#1E293B] hover:bg-[#273549] text-[#F9FAFB] border border-[#334155] text-xs font-bold flex items-center gap-1 active:scale-95 cursor-pointer"
                          >
                            {copiedMissionId === mission.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#34D399]" />
                                <span className="text-[#34D399]">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-[#F59E0B]" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => handleShareReferralQuest(mission)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] hover:bg-[#273549] text-[#F9FAFB] border border-[#334155] text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5 text-[#F59E0B]" />
                            <span>Start Quest</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => handleShareReferralQuest(mission)}
                            className="px-3 py-1.5 rounded-xl bg-[#1E293B] hover:bg-[#273549] text-[#F9FAFB] border border-[#334155] text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5 text-[#F59E0B]" />
                            <span>Invite</span>
                          </button>
                          <button
                            onClick={() => {
                              setVerifyingId(mission.id);
                              verifyMission(mission.id);
                              setTimeout(() => setVerifyingId(null), 1500);
                            }}
                            disabled={verifyingId === mission.id}
                            className="px-2.5 py-1.5 rounded-xl bg-[#10B981]/12 hover:bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/25 text-xs font-bold flex items-center gap-1 active:scale-95 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${verifyingId === mission.id ? 'animate-spin' : ''}`} />
                            <span>{verifyingId === mission.id ? 'Verifying...' : 'Verify'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  ) : isWatchAdsMission(mission) ? (
                    (() => {
                      switch (adButtonState) {
                        case 'LOADING_AD':
                          return (
                            <button
                              disabled
                              className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#9CA3AF] text-xs font-bold flex items-center gap-1.5 shadow-md cursor-wait opacity-80"
                              title={adStatusMessage || 'Connecting to secure ad server...'}
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-[#F59E0B] animate-spin" />
                              <span>Loading Ad...</span>
                            </button>
                          );
                        case 'AD_RUNNING':
                          return (
                            <button
                              disabled
                              className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] border border-[#10B981]/40 text-[#34D399] text-xs font-bold flex items-center gap-1.5 shadow-md cursor-wait animate-pulse"
                              title="Watching advertisement..."
                            >
                              <Tv className="w-3.5 h-3.5 text-[#34D399]" />
                              <span>Playing Ad...</span>
                            </button>
                          );
                        case 'VERIFYING_REWARD':
                          return (
                            <button
                              disabled
                              className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] border border-[#F59E0B]/40 text-[#F59E0B] text-xs font-bold flex items-center gap-1.5 shadow-md cursor-wait"
                              title="Cryptographically verifying completion..."
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-[#F59E0B] animate-spin" />
                              <span>Verifying Reward...</span>
                            </button>
                          );
                        case 'REWARD_CREDITED':
                          return (
                            <button
                              disabled
                              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] text-xs font-bold flex items-center gap-1.5 shadow-[0_4px_16px_rgba(16,185,129,0.25)]"
                            >
                              <Check className="w-3.5 h-3.5 text-[#F9FAFB]" />
                              <span>Reward Credited!</span>
                            </button>
                          );
                        case 'NO_AD_AVAILABLE':
                          return (
                            <button
                              disabled
                              className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#F59E0B] text-xs font-bold flex items-center gap-1.5 shadow-md"
                              title="No sponsored ads are available right now. Please try again shortly."
                            >
                              <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                              <span>No Ad Available</span>
                            </button>
                          );
                        case 'SESSION_EXPIRED':
                          return (
                            <button
                              onClick={() => handleWatchAdQuest(mission)}
                              className="px-3.5 py-1.5 rounded-xl bg-rose-950/80 hover:bg-rose-900/80 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer active:scale-95"
                              title="Telegram session expired. Tap to retry or reopen in Telegram."
                            >
                              <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                              <span>Session Expired</span>
                            </button>
                          );
                        case 'FAILED':
                          return (
                            <button
                              onClick={() => handleWatchAdQuest(mission)}
                              className="px-3.5 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer active:scale-95"
                              title="Ad failed to load. Click to retry."
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-rose-300" />
                              <span>Retry Ad</span>
                            </button>
                          );
                        case 'READY':
                        default:
                          if (adCooldownSeconds > 0) {
                            return (
                              <button
                                disabled
                                className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#9CA3AF] text-xs font-bold flex items-center gap-1.5 shadow-md cursor-not-allowed opacity-80"
                                title={`Please wait ${adCooldownSeconds}s before watching next ad`}
                              >
                                <Clock className="w-3.5 h-3.5 text-[#F59E0B] animate-pulse" />
                                <span>Next ad in {adCooldownSeconds}s</span>
                              </button>
                            );
                          }
                          return (
                            <button
                              onClick={() => handleWatchAdQuest(mission)}
                              className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] hover:bg-[#273549] text-[#F9FAFB] border border-[#334155] text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
                            >
                              <Tv className="w-3.5 h-3.5 text-[#F59E0B]" />
                              <span>
                                {mission.progress > 0 ? `Watch Ad (${mission.progress}/${mission.total})` : 'Watch Ad'}
                              </span>
                            </button>
                          );
                      }
                    })()
                  ) : mission.status === 'verify' || verifyingId === mission.id ? (
                    <button
                      onClick={() => handleMissionInteraction(mission)}
                      disabled={verifyingId === mission.id}
                      className="px-3 py-1.5 rounded-xl bg-[#10B981]/12 hover:bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/25 text-xs font-bold flex items-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${verifyingId === mission.id ? 'animate-spin' : ''}`} />
                      <span>{verifyingId === mission.id ? 'Verifying...' : 'Verify Quest'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleMissionInteraction(mission)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#1E293B] hover:bg-[#273549] border border-[#334155] text-[#F9FAFB] text-xs font-bold flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-md transition-all"
                    >
                      <span>
                        {isWalletMission(mission) ? 'Connect Wallet' : mission.actionUrl ? 'Open Link' : 'Start Quest'}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[#F59E0B]" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Wallet Connect Quest Modal */}
      {showWalletQuestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl bg-[#111827] border border-[#1F2937] p-5 space-y-4 shadow-2xl relative">
            <button
              onClick={() => {
                setShowWalletQuestModal(false);
                setWalletError(null);
              }}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#9CA3AF] hover:text-[#F9FAFB] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#34D399]">
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-[#F9FAFB] font-display">
                  Connect Crypto Wallet
                </h3>
                <p className="text-xs text-[#F59E0B] font-bold">
                  +500 TomCoins Royal Reward
                </p>
              </div>
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Connect your TON wallet or submit your payout address to complete the quest and earn 500 TomCoins!
            </p>

            {/* Quick 1-Click TON Connect */}
            <button
              type="button"
              disabled={isTonLoading}
              onClick={handleConnectTon}
              className="w-full p-3 rounded-2xl bg-[#1E293B] hover:bg-[#273549] border border-[#334155] active:scale-95 text-[#F9FAFB] font-black text-xs uppercase tracking-wider flex items-center justify-between shadow-lg transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <span className="text-base">💎</span>
                <div className="text-left">
                  <div>Connect TON Wallet</div>
                  <div className="text-[10px] font-normal text-[#9CA3AF]">Tonkeeper, Telegram @wallet, MyTonWallet</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-[#1F2937]"></div>
              <span className="flex-shrink mx-3 text-[10px] font-bold text-[#9CA3AF] uppercase">Or Paste Address</span>
              <div className="flex-grow border-t border-[#1F2937]"></div>
            </div>

            {/* Manual Form */}
            <form onSubmit={handleSaveManualWallet} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                  Select Blockchain Network
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['TON', 'USDT (TRC20)', 'USDT (BEP20)'] as const).map((net) => (
                    <button
                      key={net}
                      type="button"
                      onClick={() => setWalletNetwork(net)}
                      className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                        walletNetwork === net
                          ? 'bg-[#10B981]/12 border-[#10B981]/40 text-[#34D399] shadow-sm'
                          : 'bg-[#080C14] border-[#1F2937] text-[#9CA3AF]'
                      }`}
                    >
                      {net}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                  Your Receiving Wallet Address
                </label>
                <input
                  type="text"
                  required
                  value={walletAddressInput}
                  onChange={(e) => {
                    setWalletAddressInput(e.target.value);
                    setWalletError(null);
                  }}
                  placeholder={
                    walletNetwork === 'TON'
                      ? 'UQ... or EQ...'
                      : walletNetwork.includes('TRC20')
                      ? 'T...'
                      : '0x...'
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#080C14] border border-[#1F2937] text-[#F9FAFB] font-mono text-xs focus:outline-hidden focus:border-[#10B981]"
                />
              </div>

              {walletError && (
                <p className="text-[11px] font-bold text-rose-400">
                  {walletError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSavingWallet || !walletAddressInput.trim()}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-95 disabled:opacity-50 text-[#F9FAFB] font-black text-xs uppercase tracking-wider shadow-[0_4px_16px_rgba(16,185,129,0.25)] transition-all cursor-pointer"
              >
                {isSavingWallet ? 'Saving & Verifying...' : 'Save & Claim 500 TomCoins'}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Paid Promotion Payment & Publish Modal ($1.00 Fee -> Verify -> Add Bot/Channel) */}
      {showPromotionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/88 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl bg-[#111827] border border-[#1F2937] p-5 space-y-4 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setShowPromotionModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#9CA3AF] hover:text-[#F9FAFB] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3 pr-8">
              <div className="w-10 h-10 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B] shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-[#F9FAFB] font-display">
                  Promote Bot / Channel
                </h3>
                <p className="text-xs text-[#F59E0B] font-mono font-bold">
                  Promotion Listing Fee: $1.00 USDT
                </p>
              </div>
            </div>

            {/* 2-Step Indicator */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#080C14] border border-[#1F2937] text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPromoModalStep('pay')}
                className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
                  promoModalStep === 'pay'
                    ? 'bg-[#1E293B] text-[#F59E0B] border border-[#334155]'
                    : promoEligibility && promoEligibility.availableCredits > 0
                    ? 'text-[#34D399]'
                    : 'text-[#9CA3AF]'
                }`}
              >
                {promoEligibility && promoEligibility.availableCredits > 0 ? '✓ 1. $1.00 Paid' : '1. Pay $1.00'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (promoEligibility && promoEligibility.availableCredits > 0) {
                    setPromoModalStep('publish');
                  } else {
                    setPromoPayError('Please verify your $1.00 payment first to unlock Step 2.');
                  }
                }}
                className={`py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
                  promoModalStep === 'publish'
                    ? 'bg-[#1E293B] text-[#34D399] border border-[#10B981]/30'
                    : 'text-[#9CA3AF]'
                }`}
              >
                2. Add Bot / Channel
              </button>
            </div>

            {promoModalStep === 'pay' ? (
              <div className="space-y-3">
                {/* Network Switcher */}
                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1.5">
                    Select Payment Method ($1.00 USD)
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {PROMOTION_NETWORK_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedPromoNetworkId(opt.id);
                          void loadPromoPaymentIntent(opt.id);
                        }}
                        className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                          selectedPromoNetworkId === opt.id
                            ? 'bg-[#1E293B] border-[#F59E0B]/60 text-[#F59E0B]'
                            : 'bg-[#080C14] border-[#1F2937] text-[#9CA3AF] hover:text-[#F9FAFB]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {isCreatingPromoIntent ? (
                  <div className="p-6 rounded-2xl bg-[#080C14] border border-[#1F2937] text-center text-xs text-[#9CA3AF] flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#F59E0B]" />
                    <span>Preparing $1.00 payment details...</span>
                  </div>
                ) : promoPaymentIntent ? (
                  <>
                    {/* QR + Exact Amount */}
                    <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] flex items-center gap-3">
                      <div className="p-1 rounded-xl bg-[#1E293B] border border-[#334155] shrink-0">
                        <QRCode value={promoPaymentIntent.depositAddress} size={86} className="rounded-lg" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1 text-xs">
                        <div className="text-[#9CA3AF] text-[10px] uppercase font-bold">Send Exact Amount</div>
                        <div className="text-sm font-black text-[#F59E0B] font-mono">
                          {promoPaymentIntent.expectedCryptoAmount} {promoPaymentIntent.currency}
                        </div>
                        <div className="text-[10px] text-[#34D399] font-mono">
                          = $1.00 USD ({promoPaymentIntent.network})
                        </div>
                      </div>
                    </div>

                    {/* Treasury Address Copy */}
                    <div className="p-2.5 rounded-xl bg-[#080C14] border border-[#1F2937] space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-[#9CA3AF] font-bold uppercase">
                        <span>Deposit Address</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(promoPaymentIntent.depositAddress);
                            setCopiedPromoField('addr');
                            setTimeout(() => setCopiedPromoField(null), 2000);
                          }}
                          className="text-[#34D399] flex items-center gap-1 cursor-pointer"
                        >
                          {copiedPromoField === 'addr' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedPromoField === 'addr' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] font-mono text-[#F9FAFB] break-all select-all">
                        {promoPaymentIntent.depositAddress}
                      </p>
                    </div>

                    {/* Memo for TON */}
                    {promoPaymentIntent.currency === 'TON' && promoPaymentIntent.paymentReference && (
                      <div className="p-2.5 rounded-xl bg-[#080C14] border border-[#1F2937] flex items-center justify-between text-xs">
                        <div>
                          <span className="text-[10px] text-[#9CA3AF] block uppercase font-bold">Required TON Memo</span>
                          <span className="font-mono font-bold text-[#F59E0B]">{promoPaymentIntent.paymentReference}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(promoPaymentIntent.paymentReference);
                            setCopiedPromoField('memo');
                            setTimeout(() => setCopiedPromoField(null), 2000);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#1E293B] border border-[#334155] text-[#F9FAFB] text-[10px] font-bold cursor-pointer"
                        >
                          {copiedPromoField === 'memo' ? 'Copied!' : 'Copy Memo'}
                        </button>
                      </div>
                    )}

                    {/* Open Wallet + Check On-Chain */}
                    <div className="grid grid-cols-2 gap-2">
                      {(promoPaymentIntent.keeperUniversalUrl || promoPaymentIntent.trustWalletUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = promoPaymentIntent.keeperUniversalUrl || promoPaymentIntent.trustWalletUrl || '';
                            if (window.Telegram?.WebApp?.openLink) {
                              window.Telegram.WebApp.openLink(target, { try_instant_view: false });
                            } else {
                              window.open(target, '_blank', 'noopener,noreferrer');
                            }
                          }}
                          className="py-2 px-2.5 rounded-xl bg-[#1E293B] hover:bg-[#273549] border border-[#334155] text-[#F9FAFB] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#F59E0B]" />
                          <span>Open Wallet</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isVerifyingPromoPay}
                        onClick={() => handleVerifyPromotionPayment(undefined, true)}
                        className="py-2 px-2.5 rounded-xl bg-[#10B981]/12 hover:bg-[#10B981]/20 border border-[#10B981]/25 text-[#34D399] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 col-span-1"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isVerifyingPromoPay ? 'animate-spin' : ''}`} />
                        <span>Check Payment</span>
                      </button>
                    </div>

                    {/* Verify by Transaction Hash */}
                    <form onSubmit={(e) => handleVerifyPromotionPayment(e, false)} className="space-y-2 pt-1 border-t border-[#1F2937]">
                      <label className="block text-[11px] font-bold text-[#9CA3AF]">
                        Paste Transaction Hash (TXID) to Verify $1.00
                      </label>
                      <input
                        type="text"
                        required
                        value={promoTxHash}
                        onChange={(e) => {
                          setPromoTxHash(e.target.value);
                          setPromoPayError(null);
                        }}
                        placeholder="Paste blockchain transaction hash..."
                        className="w-full px-3 py-2 rounded-xl bg-[#080C14] border border-[#1F2937] text-[#F9FAFB] font-mono text-xs focus:outline-hidden focus:border-[#10B981]"
                      />
                      <button
                        type="submit"
                        disabled={isVerifyingPromoPay || !promoTxHash.trim()}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-95 disabled:opacity-50 text-[#F9FAFB] font-black text-xs uppercase tracking-wider shadow-[0_4px_16px_rgba(16,185,129,0.25)] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>{isVerifyingPromoPay ? 'Verifying On-Chain...' : 'Verify $1.00 Payment'}</span>
                      </button>
                    </form>
                  </>
                ) : null}

                {promoPayError && (
                  <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-[11px] text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{promoPayError}</span>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handlePublishPromotion} className="space-y-3">
                <div className="p-2.5 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 text-[11px] text-[#34D399] font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>$1.00 payment verified! Add your bot or channel details below.</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                    Promotion Type
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { id: 'BOT', label: 'Bot' },
                      { id: 'CHANNEL', label: 'Channel' },
                      { id: 'GROUP', label: 'Group' },
                      { id: 'LINK', label: 'Link' },
                    ] as const).map((tp) => (
                      <button
                        key={tp.id}
                        type="button"
                        onClick={() => setPromoTargetType(tp.id)}
                        className={`py-1.5 px-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                          promoTargetType === tp.id
                            ? 'bg-[#1E293B] border-[#F59E0B]/60 text-[#F59E0B]'
                            : 'bg-[#080C14] border-[#1F2937] text-[#9CA3AF]'
                        }`}
                      >
                        {tp.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                    Bot / Channel Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={50}
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    placeholder="e.g. Alpha Signals Bot"
                    className="w-full px-3 py-2 rounded-xl bg-[#080C14] border border-[#1F2937] text-[#F9FAFB] text-xs focus:outline-hidden focus:border-[#10B981]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                    Telegram @username or Link
                  </label>
                  <input
                    type="text"
                    required
                    value={promoUrl}
                    onChange={(e) => setPromoUrl(e.target.value)}
                    placeholder="@my_bot or https://t.me/my_channel"
                    className="w-full px-3 py-2 rounded-xl bg-[#080C14] border border-[#1F2937] text-[#F9FAFB] font-mono text-xs focus:outline-hidden focus:border-[#10B981]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                    Short Description (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={promoDescription}
                    onChange={(e) => setPromoDescription(e.target.value)}
                    placeholder="What will users get from joining?"
                    className="w-full px-3 py-2 rounded-xl bg-[#080C14] border border-[#1F2937] text-[#F9FAFB] text-xs focus:outline-hidden focus:border-[#10B981]"
                  />
                </div>

                {promoPublishError && (
                  <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-[11px] text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{promoPublishError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isPublishingPromo || !promoTitle.trim() || !promoUrl.trim()}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-95 disabled:opacity-50 text-[#F9FAFB] font-black text-xs uppercase tracking-wider shadow-[0_4px_16px_rgba(16,185,129,0.25)] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Megaphone className="w-4 h-4" />
                  <span>{isPublishingPromo ? 'Publishing...' : 'Publish Promotion to Quests'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
