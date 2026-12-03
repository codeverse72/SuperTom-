import React, { useState } from 'react';
import { BalanceCard } from '../components/BalanceCard';
import { CatCharacter } from '../components/CatCharacter';
import { CampaignBanner } from '../components/CampaignBanner';
import { SpinTimer } from '../components/SpinTimer';
import { ProductionCard } from '../components/ProductionCard';
import { FeedingModal } from '../components/FeedingModal';
import { SpinWheelModal } from '../components/SpinWheelModal';
import feedTomButtonImg from '../assets/dashboard/feed_tom_button_3d.png';

interface HomeProps {
  onNavigateToStore: () => void;
  onNavigateToDeposit?: () => void;
}

export const Home: React.FC<HomeProps> = ({ onNavigateToStore, onNavigateToDeposit }) => {
  const [isFeedingModalOpen, setIsFeedingModalOpen] = useState(false);

  return (
    <div className="space-y-3 pb-28">
      {/* 1. TomCoins Balance Card with Treasure Chest, Dynamic USDT & Quick Deposit CTA */}
      <BalanceCard onNavigateToDeposit={onNavigateToDeposit} />

      {/* 2. Main 3D Royal Cat Character sitting on Throne with Interactive Speech Bubbles */}
      <CatCharacter onNavigateToDeposit={onNavigateToDeposit} />

      {/* 3. Primary 3D "Feed Tom" Action Button (Above/Near the Fold) */}
      <div className="pt-0.5 pb-0.5 flex justify-center">
        <button
          onClick={() => setIsFeedingModalOpen(true)}
          className="relative w-full max-w-[360px] cursor-pointer active:scale-[0.97] hover:scale-[1.01] transition-transform select-none group focus:outline-hidden"
          aria-label="Feed Tom biscuits to boost mining production"
        >
          {/* Ambient Subtle Gold Glow behind button */}
          <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-11 bg-radial from-[#F5B014]/25 via-[#10B981]/10 to-transparent blur-xl pointer-events-none group-hover:from-[#F5B014]/35 transition-all" />

          {/* High-Resolution 3D Rendered Feed Tom Pill Button */}
          <img
            src={feedTomButtonImg}
            alt="Feed Tom"
            className="w-full h-auto object-contain filter drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)] transition-all group-hover:brightness-105"
          />
        </button>
      </div>

      {/* 4. FREE SPIN WHEEL & MILESTONE TIMER SYSTEM (M1, M2, M3, Cycle 1) */}
      <SpinTimer />

      {/* 5. TomCoin Production Rate (+10/hr) & Next Level */}
      <ProductionCard onOpenFeeding={() => setIsFeedingModalOpen(true)} />

      {/* 6. Consolidated Unlock Withdrawals & Boost Card */}
      <CampaignBanner onApplyDeposit={() => onNavigateToDeposit?.()} />

      {/* Feeding Selection Modal */}
      <FeedingModal
        isOpen={isFeedingModalOpen}
        onClose={() => setIsFeedingModalOpen(false)}
        onNavigateToStore={onNavigateToStore}
      />

      {/* Free Spin Lucky Wheel Modal */}
      <SpinWheelModal />
    </div>
  );
};
