import React, { useEffect, useState } from 'react';
import { 
  User, 
  Crown, 
  Copy, 
  Share2, 
  Check, 
  Volume2, 
  VolumeX, 
  HelpCircle, 
  Info, 
  ChevronRight, 
  Sparkles,
  Users,
  Trophy,
  Cookie,
  Headphones,
  ExternalLink,
  Globe,
  Tv,
  ShieldCheck,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { useI18n } from '../context/I18nContext';
import { useTelegram } from '../hooks/useTelegram';
import { generateReferralLink } from '../utils/telegram';
import { formatNumber, poopsToUsdt } from '../utils/probability';
import { sound } from '../utils/sound';
import { adManager } from '../services/adManager';
import { LanguageFlag } from '../components/LanguageFlag';

interface ProfileProps {
  onNavigateToTrustCenter?: () => void;
}

export const Profile: React.FC<ProfileProps> = ({ onNavigateToTrustCenter }) => {
  const { 
    balance, 
    user, 
    productionRate, 
    soundEnabled, 
    toggleSound, 
    showToast,
    refreshMissions,
    refreshReferralStats,
  } = useGame();

  useEffect(() => {
    void refreshReferralStats();
  }, [refreshReferralStats]);
  const { language, setLanguage, t, currentLanguageOption, supportedLanguages } = useI18n();

  const { shareLink, hapticSelection } = useTelegram();

  const [copiedLink, setCopiedLink] = useState(false);
  const [activeModal, setActiveModal] = useState<'stats' | 'referral' | 'faq' | 'about' | 'language' | null>(null);
  const [isWatchingAd, setIsWatchingAd] = useState(false);

  const handleWatchAd = async () => {
    if (isWatchingAd) return;
    setIsWatchingAd(true);
    sound.playTap();
    try {
      const res = await adManager.triggerAd('manual', { force: true });
      if (res.completed) {
        sound.playReward();
        showToast('Reward Credited!', res.message || 'Ad reward credited to your daily quest!', 'reward');
        if (refreshMissions) await refreshMissions();
      } else {
        showToast('Ad Notice', res.message || 'No ad available right now. Please try again shortly.', 'info');
      }
    } finally {
      setIsWatchingAd(false);
    }
  };

  const referralUrl = generateReferralLink(
    user?.referralCode || (user?.telegramId ? String(user.telegramId) : 'UNLINKED')
  );

  const handleCopyReferral = () => {
    hapticSelection();
    navigator.clipboard?.writeText(referralUrl);
    setCopiedLink(true);
    showToast('Copied!', 'Your SuperTom referral link was copied to clipboard.', 'success');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleShareReferral = () => {
    hapticSelection();
    shareLink(referralUrl, 'Join me on SuperTom and start mining with King Tom! 👑🐱');
  };

  const displayUsername = user?.username || t('profile.guest');
  const displayLevel = user ? `${t('header.level')} ${user.level}` : `${t('header.level')} --`;
  const displayPlayerId = user?.id || 'Unlinked';
  const displayRank = user?.levelTitle || 'Unauthenticated';

  return (
    <div className="space-y-4 pb-20">
      {/* Player Profile Card */}
      <div className="rounded-3xl bg-[#111827] p-5 border border-[#1F2937] shadow-2xl relative overflow-hidden">
        <div className="flex items-center gap-4">
          {/* Avatar with Refined Bullion Gold border */}
          <div className="relative shrink-0">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#F59E0B] p-0.5 bg-[#080C14] shadow-[0_0_16px_rgba(245,158,11,0.2)]">
              <img
                src="/assets/dashboard/avatar.png"
                alt="Profile Avatar"
                className="w-full h-full object-cover rounded-full"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#F59E0B] text-[#080C14] flex items-center justify-center text-xs font-black shadow-md">
              👑
            </div>
          </div>

          {/* User Details */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-[#F9FAFB] font-display truncate">
                {displayUsername}
              </h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F59E0B]/12 text-[#F59E0B] border border-[#F59E0B]/25 shrink-0">
                {displayLevel}
              </span>
            </div>

            <p className="text-xs text-[#9CA3AF] font-mono mt-0.5">
              Player ID: <span className="text-[#F9FAFB] font-bold">{displayPlayerId}</span>
            </p>

            <div className="flex items-center gap-1.5 mt-2 text-[11px] text-[#F59E0B] font-bold">
              <Crown className="w-3.5 h-3.5" />
              <span>{displayRank}</span>
            </div>
          </div>
        </div>

        {/* Highlight Stats Row */}
        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#1F2937] text-center">
          <div className="p-2 rounded-2xl bg-[#080C14] border border-[#1F2937]">
            <span className="text-[10px] uppercase font-bold text-[#9CA3AF] block">TomCoins</span>
            <span className="text-sm font-black text-[#F59E0B] font-mono tabular-nums">
              {formatNumber(balance)}
            </span>
          </div>

          <div className="p-2 rounded-2xl bg-[#10B981]/12 border border-[#10B981]/25">
            <span className="text-[10px] uppercase font-bold text-[#9CA3AF] block">USDT Value</span>
            <span className="text-sm font-black text-[#34D399] font-mono tabular-nums">
              {poopsToUsdt(balance) === '--' ? '--' : `$${poopsToUsdt(balance)}`}
            </span>
          </div>

          <div className="p-2 rounded-2xl bg-[#10B981]/12 border border-[#10B981]/25">
            <span className="text-[10px] uppercase font-bold text-[#9CA3AF] block">Mining Rate</span>
            <span className="text-sm font-black text-[#34D399] font-mono tabular-nums">
              {productionRate !== null ? `+${productionRate}/h` : '--/h'}
            </span>
          </div>
        </div>

        {/* Empty state disclaimer if unauthenticated */}
        {!user && (
          <div className="mt-3.5 p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937] text-[11px] text-[#9CA3AF] text-center">
            <span>No account data available. Connect your account to access this feature.</span>
          </div>
        )}
      </div>

      {/* Profile Menu Sections */}
      <div className="rounded-3xl bg-[#111827] p-2 border border-[#1F2937] shadow-2xl space-y-1">
        {/* 1. My Stats */}
        <button
          onClick={() => setActiveModal('stats')}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B]">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-[#F9FAFB] font-display">My Stats & Records</span>
              <p className="text-[11px] text-[#9CA3AF]">Feeding totals, missions & achievements</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
        </button>

        {/* 2. Referral Program */}
        <button
          onClick={() => {
            setActiveModal('referral');
            void refreshReferralStats();
          }}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#34D399]">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-[#F9FAFB] font-display">Referral Program</span>
              <p className="text-[11px] text-[#9CA3AF]">{user?.friendsInvited ?? 0} friends invited · +{user?.referralEarnings ?? 0} TomCoins earned</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
        </button>

        {/* 3. Audio & Haptics Toggle */}
        <div className="p-3.5 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B]">
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </div>
            <div>
              <span className="text-sm font-bold text-[#F9FAFB] font-display">Sound Effects</span>
              <p className="text-[11px] text-[#9CA3AF]">Premium gold coin drop & reward chimes</p>
            </div>
          </div>
          <button
            onClick={toggleSound}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              soundEnabled
                ? 'bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] shadow-[0_4px_16px_rgba(16,185,129,0.25)]'
                : 'bg-[#1E293B] text-[#9CA3AF] border border-[#334155]'
            }`}
          >
            {soundEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* 4. Language Selection Button */}
        <button
          onClick={() => setActiveModal('language')}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left cursor-pointer group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B] group-hover:scale-105 transition-transform">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-[#F9FAFB] font-display">
                  {t('profile.language')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1E293B] text-[#F9FAFB] border border-[#334155] shrink-0">
                  <LanguageFlag code={currentLanguageOption.code} className="w-3.5 h-2.5" />
                  <span>{currentLanguageOption.nativeName}</span>
                </span>
              </div>
              <p className="text-[11px] text-[#9CA3AF]">
                {t('profile.languageSub')}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
        </button>

        {/* 5. Watch Ad & Earn Progress */}
        <button
          onClick={handleWatchAd}
          disabled={isWatchingAd}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left cursor-pointer group disabled:opacity-60"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B] group-hover:scale-105 transition-transform">
              <Tv className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-[#F9FAFB] font-display">Watch Ad &amp; Earn</span>
              <p className="text-[11px] text-[#9CA3AF]">Watch sponsored video to earn TomCoins &amp; unlock withdrawals</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-[#10B981]/12 text-[#34D399] border border-[#10B981]/25 text-[10px] font-black uppercase tracking-wider">
            {isWatchingAd ? 'Loading...' : '+Progress'}
          </span>
        </button>

        {/* 6. 24/7 Live Customer Support */}
        <a
          href="https://t.me/SuperTomCare"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (window.Telegram?.WebApp?.openTelegramLink) {
              e.preventDefault();
              window.Telegram.WebApp.openTelegramLink('https://t.me/SuperTomCare');
            }
          }}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left cursor-pointer group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 flex items-center justify-center text-[#34D399] group-hover:scale-105 transition-transform">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-[#F9FAFB] font-display">Customer Support</span>
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-[#10B981]/12 text-[#34D399] border border-[#10B981]/25">
                  @SuperTomCare
                </span>
              </div>
              <p className="text-[11px] text-[#9CA3AF]">24/7 Live Agent & Payout Help</p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-[#34D399]" />
        </a>

        {/* 6.5. Official Payout Channel */}
        <a
          href="https://t.me/+W9ypwO2_Pm0xZTJl"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (window.Telegram?.WebApp?.openTelegramLink) {
              e.preventDefault();
              window.Telegram.WebApp.openTelegramLink('https://t.me/+W9ypwO2_Pm0xZTJl');
            }
          }}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left cursor-pointer group"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 group-hover:scale-105 transition-transform">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-[#F9FAFB] font-display">
                Payout Channel
              </span>
              <p className="text-[11px] text-[#9CA3AF]">
                Open official Telegram payout channel
              </p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-emerald-300" />
        </a>

        {/* 6. Help & Support */}
        <button
          onClick={() => setActiveModal('faq')}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F9FAFB]">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-[#F9FAFB] font-display">Help & Support</span>
              <p className="text-[11px] text-[#9CA3AF]">How to play, mining rules & conversions</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
        </button>

        {/* 6. About SuperTom */}
        <button
          onClick={() => setActiveModal('about')}
          className="w-full p-3.5 rounded-2xl flex items-center justify-between hover:bg-[#1E293B]/60 transition-all text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#9CA3AF]">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-[#F9FAFB] font-display">About SuperTom</span>
              <p className="text-[11px] text-[#9CA3AF]">Lore, tokenomics & roadmap</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
        </button>
      </div>

      {/* Modals for Profile Sections */}

      {/* Stats Modal */}
      {activeModal === 'stats' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl p-5 border border-[#1F2937] shadow-2xl bg-[#111827]">
            <div className="flex items-center justify-between pb-3 border-b border-[#1F2937]">
              <h3 className="text-base font-extrabold text-[#F9FAFB] font-display">
                Player Mining Stats
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#9CA3AF] hover:text-[#F9FAFB] p-1">✕</button>
            </div>
            <div className="py-4 space-y-2.5 text-xs">
              {!user && (
                <div className="p-2.5 rounded-xl bg-[#080C14] border border-[#1F2937] text-[#9CA3AF] text-center text-[11px] mb-2">
                  No player statistics available. Connect account to view history.
                </div>
              )}
              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] flex justify-between">
                <span className="text-[#9CA3AF]">Total Biscuits Fed:</span>
                <span className="font-bold text-[#F9FAFB]">{user ? `${user.totalBiscuitsFed} biscuits` : '--'}</span>
              </div>
              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] flex justify-between">
                <span className="text-[#9CA3AF]">Completed Missions:</span>
                <span className="font-bold text-[#F9FAFB]">{user ? `${user.totalMissionsDone} quests` : '--'}</span>
              </div>
              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] flex justify-between">
                <span className="text-[#9CA3AF]">Current Production:</span>
                <span className="font-bold text-[#34D399]">{productionRate !== null ? `+${productionRate} TomCoins / hr` : '0 TomCoins / hr'}</span>
              </div>
              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] flex justify-between">
                <span className="text-[#9CA3AF]">Account Rank:</span>
                <span className="font-bold text-[#F59E0B]">{user?.levelTitle || 'Unauthenticated'}</span>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#F9FAFB] font-bold text-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Referral Modal */}
      {activeModal === 'referral' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl p-5 border border-[#1F2937] shadow-2xl bg-[#111827]">
            <div className="flex items-center justify-between pb-3 border-b border-[#1F2937]">
              <h3 className="text-base font-extrabold text-[#F9FAFB] font-display">
                Invite & Earn
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#9CA3AF] hover:text-[#F9FAFB] p-1">✕</button>
            </div>
            <div className="py-4 space-y-3">
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Earn <strong className="text-[#F59E0B]">450 TomCoins</strong> for every friend who joins SuperTom via your referral link, plus 10% of their biscuit production!
              </p>

              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[#F9FAFB] truncate">
                  {referralUrl}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={handleCopyReferral}
                    className="px-2.5 py-1 rounded-lg bg-[#1E293B] border border-[#334155] text-[#F9FAFB] font-bold text-xs flex items-center gap-1 shadow-md cursor-pointer hover:bg-[#273549]"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 stroke-[3px] text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    onClick={handleShareReferral}
                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] font-bold text-xs flex items-center gap-1 shadow-md cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center text-xs">
                <div className="p-2.5 rounded-xl bg-[#080C14] border border-[#1F2937]">
                  <span className="text-[#9CA3AF] block text-[10px]">Friends Joined</span>
                  <span className="font-bold text-[#F9FAFB] text-sm">{user?.friendsInvited ?? 0}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#080C14] border border-[#1F2937]">
                  <span className="text-[#9CA3AF] block text-[10px]">Bonus Earned</span>
                  <span className="font-bold text-[#F59E0B] text-sm">+{user?.referralEarnings ?? 0} 💩</span>
                </div>
              </div>

              {!user && (
                <div className="p-2 rounded-xl bg-[#080C14] border border-[#1F2937] text-[10px] text-[#F59E0B]/90 text-center">
                  Referral tracking requires active backend connection.
                </div>
              )}
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] font-bold text-xs uppercase shadow-[0_4px_16px_rgba(16,185,129,0.25)] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* FAQ Modal */}
      {activeModal === 'faq' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl p-5 border border-[#1F2937] shadow-2xl bg-[#111827] max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#1F2937]">
              <h3 className="text-base font-extrabold text-[#F9FAFB] font-display">
                Help & FAQ
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#9CA3AF] hover:text-[#F9FAFB] p-1">✕</button>
            </div>
            <div className="py-4 space-y-3 text-xs leading-relaxed">
              <div className="p-3.5 rounded-2xl bg-[#10B981]/12 border border-[#10B981]/25 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[#34D399] font-bold">
                    <Headphones className="w-4 h-4" />
                    <span>Need Help? Contact Support</span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                    Live 24/7 assistance on Telegram at <span className="text-[#34D399] font-mono font-bold">@SuperTomCare</span>
                  </p>
                </div>
                <a
                  href="https://t.me/SuperTomCare"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (window.Telegram?.WebApp?.openTelegramLink) {
                      e.preventDefault();
                      window.Telegram.WebApp.openTelegramLink('https://t.me/SuperTomCare');
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] font-extrabold text-[11px] shrink-0 transition-transform active:scale-95 cursor-pointer shadow-md"
                >
                  Chat Now
                </a>
              </div>

              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937]">
                <h4 className="font-bold text-[#F59E0B]">How do I mine TomCoins?</h4>
                <p className="text-[#9CA3AF] mt-1">
                  King Tom automatically generates TomCoins every hour. Feed him biscuits in the Store to increase his production rate permanently!
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937]">
                <h4 className="font-bold text-[#F59E0B]">What is the USDT conversion?</h4>
                <p className="text-[#9CA3AF] mt-1">
                  2,000 TomCoins = 1 USDT. You can request withdrawals in the Withdraw tab starting from $1.00 USD (2,000 TomCoins).
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937]">
                <h4 className="font-bold text-[#F59E0B]">How does the Free Spin work?</h4>
                <p className="text-[#9CA3AF] mt-1">
                  Free spins unlock across 3 milestones: 2 hours, 4 hours, and 8 hours. Once claimed, the next timer starts automatically.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#F9FAFB] font-bold text-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* About Modal */}
      {activeModal === 'about' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl p-5 border border-[#1F2937] shadow-2xl bg-[#111827]">
            <div className="flex items-center justify-between pb-3 border-b border-[#1F2937]">
              <h3 className="text-base font-extrabold text-[#F9FAFB] font-display">
                About SuperTom 🐱
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#9CA3AF] hover:text-[#F9FAFB] p-1">✕</button>
            </div>
            <div className="py-4 space-y-2.5 text-xs text-[#9CA3AF] leading-relaxed">
              <p>
                <strong className="text-[#F9FAFB]">SuperTom</strong> is the royal feline sovereign of the blockchain bakery. Wearing cool sunglasses and a 24k crown, he turns delicious biscuits into valuable TomCoin ($TOM) currency.
              </p>
              <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] font-mono text-[10px]">
                <div>Version: 1.0.0 (Production Frontend)</div>
                <div>Network: Telegram Mini App / Web</div>
                <div>Status: Production Frontend (Telegram Mini App)</div>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] font-bold text-xs uppercase shadow-[0_4px_16px_rgba(16,185,129,0.25)] cursor-pointer"
            >
              Long Live The King
            </button>
          </div>
        </div>
      )}

      {/* 5. Language Selection Modal */}
      {activeModal === 'language' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl bg-[#111827] border border-[#1F2937] p-5 space-y-4 shadow-2xl relative">
            <button
              onClick={() => setActiveModal(null)}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-[#1E293B] border border-[#334155] text-[#9CA3AF] hover:text-[#F9FAFB] cursor-pointer"
            >
              <span className="text-xs font-bold">✕</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B] text-lg">
                🌐
              </div>
              <div>
                <h3 className="text-base font-black text-[#F9FAFB] font-display">
                  {t('profile.langModalTitle')}
                </h3>
                <p className="text-xs text-[#9CA3AF]">
                  {t('profile.langModalDesc')}
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {supportedLanguages.map((langOpt) => {
                const isSelected = language === langOpt.code;
                return (
                  <button
                    key={langOpt.code}
                    onClick={() => {
                      setLanguage(langOpt.code);
                      showToast(t('profile.langSaved'), langOpt.nativeName, 'success');
                      setActiveModal(null);
                    }}
                    className={`w-full p-3.5 rounded-2xl border flex items-center justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1E293B] border-[#F59E0B]/60 shadow-md'
                        : 'bg-[#080C14] border-[#1F2937] hover:bg-[#1E293B]/60 text-[#9CA3AF]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <LanguageFlag code={langOpt.code} className="w-8 h-5.5 rounded-md shadow-sm" />
                      <div className="text-left">
                        <span className="text-sm font-bold text-[#F9FAFB] block">
                          {langOpt.nativeName}
                        </span>
                        <span className="text-[11px] text-[#9CA3AF] font-mono">
                          {langOpt.name}
                        </span>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="w-6 h-6 rounded-full bg-[#F59E0B] text-[#080C14] flex items-center justify-center shrink-0 shadow-md">
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
