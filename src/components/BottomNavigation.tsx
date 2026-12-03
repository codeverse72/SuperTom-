import React from 'react';
import { Trophy, ShoppingBag, Wallet, User } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { useI18n } from '../context/I18nContext';

export type NavTab = 'home' | 'missions' | 'store' | 'payout' | 'profile';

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
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({ activeTab, onTabChange }) => {
  const { isSpinReady, missions } = useGame();
  const { t } = useI18n();

  const claimableMissionsCount = missions.filter(m => m.status === 'completed').length;

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number | boolean; isCenter?: boolean }[] = [
    { id: 'missions', label: t('nav.quests'), icon: Trophy, badge: claimableMissionsCount > 0 ? claimableMissionsCount : false },
    { id: 'store', label: t('nav.store'), icon: ShoppingBag },
    { id: 'home', label: 'TOM', icon: CatSvgIcon, badge: isSpinReady, isCenter: true },
    { id: 'payout', label: t('nav.payout'), icon: Wallet },
    { id: 'profile', label: t('nav.profile'), icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="max-w-[440px] mx-auto pointer-events-auto">
        <div className="relative border-t border-[#1F2937] bg-[#111827]/85 shadow-[0_-8px_28px_rgba(4,7,13,0.75)] backdrop-blur-md px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-1">
          <div className="flex items-end justify-between p-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              if (item.isCenter) {
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={`relative flex-1 flex flex-col items-center justify-center pb-1.5 pt-0 px-1 -mt-4 transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'text-[#F59E0B]'
                        : 'text-[#9CA3AF] hover:text-[#F9FAFB]'
                    }`}
                  >
                    <div className="flex flex-col items-center justify-center">
                      <div
                        className={`relative w-12 h-12 rounded-full flex items-center justify-center border transition-all duration-200 shadow-[0_6px_18px_rgba(4,7,13,0.75)] ${
                          isActive
                            ? 'bg-[#111827] border-[#F59E0B]/60 scale-105'
                            : 'bg-[#1E293B] border-[#334155] hover:border-[#475569]'
                        }`}
                      >
                        <Icon className={`w-7 h-7 ${isActive ? 'text-[#F59E0B] stroke-[2.1]' : 'stroke-[1.9] text-[#F9FAFB]'}`} />
                        {item.badge && (
                          <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[14px] h-3.5 px-0.5 rounded-full bg-[#F59E0B] text-[9px] font-black text-[#080C14]">
                            {typeof item.badge === 'number' ? item.badge : '•'}
                          </span>
                        )}
                      </div>
                      <span className={`text-[11px] mt-1 tracking-wide ${isActive ? 'font-extrabold text-[#F59E0B]' : 'font-bold text-[#9CA3AF]'}`}>
                        {item.label}
                      </span>
                    </div>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`relative flex-1 flex flex-col items-center justify-center py-2 px-1 transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'text-[#F59E0B]'
                      : 'text-[#9CA3AF] hover:text-[#F9FAFB]'
                  }`}
                >
                  <div className="flex flex-col items-center justify-center py-1.5">
                    <div className="relative">
                      <Icon className={`w-5 h-5 ${isActive ? 'text-[#F59E0B] stroke-[2.2]' : 'stroke-[1.8] text-[#9CA3AF]'}`} />
                      {item.badge && (
                        <span className="absolute -top-1 -right-2 flex items-center justify-center min-w-[14px] h-3.5 px-0.5 rounded-full bg-[#F59E0B] text-[9px] font-black text-[#080C14]">
                          {typeof item.badge === 'number' ? item.badge : '•'}
                        </span>
                      )}
                    </div>
                    <span className={`text-[11px] mt-0.5 tracking-tight ${isActive ? 'font-bold text-[#F59E0B]' : 'font-medium text-[#9CA3AF]'}`}>
                      {item.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
};

