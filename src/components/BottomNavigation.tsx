import React from 'react';
import { Trophy, ShoppingBag, Wallet, User } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { useI18n } from '../context/I18nContext';

export type NavTab = 'home' | 'missions' | 'store' | 'payout' | 'profile' | 'crates';

const ChestSvgIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 10c0-3.2 2.5-5 8-5s8 1.8 8 5v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z" />
    <path d="M4 11h16" />
    <path d="M8 5.5V19.5" />
    <path d="M16 5.5V19.5" />
    <rect x="10.2" y="9.5" width="3.6" height="4" rx="0.8" fill="currentColor" />
  </svg>
);

const CatSvgIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Cat head with pointed ears */}
    <path d="M12 5c2.2 0 4.2.5 5.5 1.3L20 3.5V11c0 4.8-3.6 8.5-8 8.5S4 15.8 4 11V3.5l2.5 2.8C7.8 5.5 9.8 5 12 5Z" />
    {/* Eyes */}
    <path d="M9 11.5v.5" />
    <path d="M15 11.5v.5" />
    {/* Nose & mouth */}
    <path d="M11 14.5h2l-1 1.2-1-1.2Z" />
    {/* Whiskers */}
    <path d="M2.5 12.5h2.5" />
    <path d="M2.5 15h2.5" />
    <path d="M19 12.5h2.5" />
    <path d="M19 15h2.5" />
  </svg>
);

interface BottomNavigationProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  crateReadyCount?: number;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  activeTab,
  onTabChange,
  crateReadyCount = 0,
}) => {
  const { isSpinReady, missions } = useGame();
  const { t } = useI18n();

  const claimableMissionsCount = missions.filter(m => m.status === 'completed').length;

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number | boolean; isCenter?: boolean; isGold?: boolean }[] = [
    { id: 'missions', label: t('nav.quests'), icon: Trophy, badge: claimableMissionsCount > 0 ? claimableMissionsCount : false },
    { id: 'store', label: t('nav.store'), icon: ShoppingBag },
    { id: 'home', label: 'TOM', icon: CatSvgIcon, badge: isSpinReady, isCenter: true },
    { id: 'payout', label: t('nav.payout'), icon: Wallet },
    { id: 'profile', label: t('nav.profile'), icon: User },
    { id: 'crates', label: t('nav.crates'), icon: ChestSvgIcon, badge: crateReadyCount > 0 ? crateReadyCount : false, isGold: true },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="max-w-[440px] mx-auto pointer-events-auto">
        <div className="relative border-t border-[#1F2937] bg-[#141926]/90 shadow-[0_-8px_28px_rgba(4,7,13,0.8)] backdrop-blur-md px-1 pb-[env(safe-area-inset-bottom,0px)]">
          <div className="flex items-end justify-between h-14">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              if (item.isCenter) {
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={`relative flex-1 min-w-0 h-14 flex flex-col items-center justify-end pb-[6px] px-0.5 transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'text-[#F5B014]'
                        : 'text-[#9CA3AF] hover:text-[#F9FAFB]'
                    }`}
                  >
                    <div
                      className={`relative -mt-5 mb-1 w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border transition-all duration-200 shadow-[0_6px_18px_rgba(4,7,13,0.8)] shrink-0 ${
                        isActive
                          ? 'bg-[#141926] border-[#F5B014]/70 scale-105'
                          : 'bg-[#1E293B] border-[#334155] hover:border-[#475569]'
                      }`}
                    >
                      <Icon className={`w-6 h-6 sm:w-7 sm:h-7 ${isActive ? 'text-[#F5B014] stroke-[2.1]' : 'stroke-[1.9] text-[#F9FAFB]'}`} />
                      {item.badge && (
                        <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[14px] h-3.5 px-0.5 rounded-full bg-[#F5B014] text-[9px] font-black text-[#0B0E17]">
                          {typeof item.badge === 'number' ? item.badge : '•'}
                        </span>
                      )}
                    </div>
                    <span className={`text-[10px] sm:text-[11px] leading-none tracking-wide ${isActive ? 'font-extrabold text-[#F5B014]' : 'font-bold text-[#9CA3AF]'}`}>
                      {item.label}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`relative flex-1 min-w-0 h-14 flex flex-col items-center justify-end pb-[6px] px-0.5 transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'text-[#F5B014]'
                      : item.isGold
                      ? 'text-amber-300/90 hover:text-[#FDE047]'
                      : 'text-[#9CA3AF] hover:text-[#F9FAFB]'
                  }`}
                >
                  <div className="relative mb-1">
                    <Icon
                      className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${
                        isActive
                          ? 'text-[#F5B014] stroke-[2.2]'
                          : item.isGold
                          ? 'text-[#F5B014] stroke-[2]'
                          : 'stroke-[1.8] text-[#9CA3AF]'
                      }`}
                    />
                    {item.badge && (
                      <span className="absolute -top-1 -right-2 flex items-center justify-center min-w-[14px] h-3.5 px-0.5 rounded-full bg-[#F5B014] text-[9px] font-black text-[#0B0E17]">
                        {typeof item.badge === 'number' ? item.badge : '•'}
                      </span>
                    )}
                  </div>
                  <span className={`text-[10px] sm:text-[11px] leading-none tracking-tight truncate max-w-full ${isActive ? 'font-bold text-[#F5B014]' : item.isGold ? 'font-bold text-amber-200' : 'font-medium text-[#9CA3AF]'}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
};

