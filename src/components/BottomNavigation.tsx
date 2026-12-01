import React from 'react';
import { Home, Trophy, ShoppingBag, Wallet, User } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { useI18n } from '../context/I18nContext';

export type NavTab = 'home' | 'missions' | 'store' | 'payout' | 'profile';

interface BottomNavigationProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({ activeTab, onTabChange }) => {
  const { isSpinReady, missions } = useGame();
  const { t } = useI18n();

  const claimableMissionsCount = missions.filter(m => m.status === 'completed').length;

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number | boolean }[] = [
    { id: 'home', label: t('nav.home'), icon: Home, badge: isSpinReady },
    { id: 'missions', label: t('nav.quests'), icon: Trophy, badge: claimableMissionsCount > 0 ? claimableMissionsCount : false },
    { id: 'store', label: t('nav.store'), icon: ShoppingBag },
    { id: 'payout', label: t('nav.payout'), icon: Wallet },
    { id: 'profile', label: t('nav.profile'), icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-1 pointer-events-none">
      <div className="max-w-[440px] mx-auto pointer-events-auto">
        <div className="relative rounded-[26px] border border-[#2A2442] bg-[#171426]/95 shadow-[0_-8px_30px_rgba(7,5,14,0.85)] backdrop-blur-xl">
          <div className="flex items-center justify-between p-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`relative flex-1 flex flex-col items-center justify-center py-2 px-1 transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'rounded-[20px] p-[1.5px] bg-gradient-to-r from-[#FFB800] to-[#FF8A00] shadow-[0_0_18px_rgba(255,184,0,0.45)]'
                      : 'text-[#9E98B3] hover:text-white'
                  }`}
                >
                  {isActive ? (
                    <div className="w-full h-full rounded-[18px] bg-[#171426] py-1.5 flex flex-col items-center justify-center">
                      <Icon className="w-5 h-5 text-[#FFB800] fill-[#FFB800]/25 stroke-[#FFB800] drop-shadow-[0_0_8px_rgba(255,184,0,0.65)]" />
                      <span className="text-[11px] font-black text-[#FFB800] mt-0.5 tracking-tight">
                        {item.label}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-1.5">
                      <div className="relative">
                        <Icon className="w-5 h-5 stroke-[1.8] text-[#9E98B3]" />
                        {item.badge && (
                          <span className="absolute -top-1 -right-2 flex items-center justify-center min-w-[14px] h-3.5 px-0.5 rounded-full bg-[#FF8A00] text-[9px] font-black text-[#0D0B14]">
                            {typeof item.badge === 'number' ? item.badge : '•'}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-[#9E98B3] mt-0.5 tracking-tight">
                        {item.label}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
};

