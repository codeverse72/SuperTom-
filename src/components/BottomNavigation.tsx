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
    <nav className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
      <div className="max-w-[440px] mx-auto pointer-events-auto">
        <div className="relative border-t border-[#1F2937] bg-[#111827]/85 shadow-[0_-8px_28px_rgba(4,7,13,0.75)] backdrop-blur-md px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-1">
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

