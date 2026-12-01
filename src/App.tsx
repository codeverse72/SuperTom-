import React, { useState, useEffect } from 'react';
import { I18nProvider } from './context/I18nContext';
import { GameProvider } from './context/GameContext';
import { Header } from './components/Header';
import { BottomNavigation, NavTab } from './components/BottomNavigation';
import { Toast } from './components/Toast';
import { Home } from './pages/Home';
import { Missions } from './pages/Missions';
import { Store } from './pages/Store';
import { Payout } from './pages/Payout';
import { Profile } from './pages/Profile';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTelegram } from './hooks/useTelegram';
import { sound } from './utils/sound';
import { adManager } from './services/adManager';
import { apiClient } from './services/apiClient';

// Lazy-load AdminApp so Telegram Mini App users do not download any admin bundle assets
const AdminApp = React.lazy(() =>
  import('./admin/AdminApp').then((m) => ({ default: m.AdminApp }))
);

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(() => {
    return (
      window.location.pathname.startsWith('/admin') ||
      window.location.hash.startsWith('#/admin') ||
      window.location.search.includes('admin=true')
    );
  });

  useEffect(() => {
    const handlePopState = () => {
      setIsAdminRoute(
        window.location.pathname.startsWith('/admin') ||
        window.location.hash.startsWith('#/admin') ||
        window.location.search.includes('admin=true')
      );
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        if (tabParam === 'missions' || tabParam === 'store' || tabParam === 'payout' || tabParam === 'profile') {
          return tabParam as NavTab;
        }
        const startParam = params.get('tgWebAppStartParam') || params.get('startapp');
        if (startParam === 'ads' || startParam === 'watch_ad' || startParam === 'missions') {
          return 'missions';
        }
      } catch {
        // Fallback to home
      }
    }
    return 'home';
  });
  const { showBack, hideBack, hapticSelection } = useTelegram();

  // Pre-warm Render backend immediately on app open so cold starts finish before user taps Spin
  useEffect(() => {
    if (isAdminRoute) return;
    void apiClient.get('/health');
  }, [isAdminRoute]);

  // Trigger polite auto-ad on app startup / opening with a short delay so King Tom renders first,
  // respecting the 1-minute minimum cooldown. Also run periodic interval every 1 minute while playing.
  useEffect(() => {
    if (isAdminRoute) return;
    adManager.triggerAppOpenAd(2000);
    const cleanupPeriodic = adManager.startPeriodicTimer(60_000);
    return () => cleanupPeriodic();
  }, [isAdminRoute]);

  // Global Gold Coin & Chain Drop Sound on any click/tap across the mini app
  useEffect(() => {
    if (isAdminRoute) return;
    const handleGlobalClick = () => {
      sound.playGoldDrop();
    };
    window.addEventListener('pointerdown', handleGlobalClick, { passive: true });
    return () => window.removeEventListener('pointerdown', handleGlobalClick);
  }, [isAdminRoute]);

  // Telegram native BackButton integration:
  // Shows native BackButton on secondary tabs, returns to Home dashboard on click.
  // Hides BackButton when user is on the main Home screen.
  useEffect(() => {
    if (isAdminRoute) return;
    if (activeTab !== 'home') {
      showBack(() => {
        hapticSelection();
        setActiveTab('home');
      });
    } else {
      hideBack();
    }
  }, [isAdminRoute, activeTab, showBack, hideBack, hapticSelection]);

  // If user navigates to /admin, render the SuperTom Command Center
  if (isAdminRoute) {
    return (
      <React.Suspense
        fallback={
          <div className="min-h-screen w-full flex items-center justify-center bg-[#07040D] text-white">
            <span className="font-display font-bold text-amber-400 animate-pulse tracking-widest text-sm uppercase">
              Loading SuperTom Control Center...
            </span>
          </div>
        }
      >
        <AdminApp />
      </React.Suspense>
    );
  }

  const handleTabChange = (tab: NavTab) => {
    if (tab !== activeTab) {
      sound.playTabSwitch();
      hapticSelection();
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      // Smart frequency-capped interstitial check on tab transitions
      adManager.triggerTabSwitchAd(tab);
    }
  };

  return (
    <I18nProvider>
      <GameProvider>
        <div className="min-h-screen bg-[#0D0B14] text-white flex justify-center items-center sm:py-4 selection:bg-[#A855F7] selection:text-white">
        {/* Mobile-first Telegram Mini App container: Dopamine Gold & Deep Space */}
        <div
          className="w-full max-w-[440px] min-h-screen sm:min-h-[920px] flex flex-col relative bg-[#0D0B14] shadow-[0_0_50px_rgba(168,85,247,0.25)] sm:rounded-[36px] border sm:border-2 border-[#2A2442] overflow-hidden"
          style={{ minHeight: 'var(--tg-viewport-height, 100vh)' }}
        >
          {/* Subtle Electric Orchid & Solar Gold ambient glow */}
          <div className="absolute top-0 left-0 right-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(168,85,247,0.18),transparent_70%)] pointer-events-none" />
          <div className="absolute bottom-20 left-0 right-0 h-64 bg-[radial-gradient(ellipse_at_bottom,rgba(255,184,0,0.08),transparent_70%)] pointer-events-none" />

          {/* Notification Toast */}
          <Toast />

          {/* Sticky Top Header */}
          <Header activeTab={activeTab} />

          {/* Active Tab Screen Content */}
          <main className="flex-1 p-4 pb-24 overflow-y-auto">
            <ErrorBoundary>
              {activeTab === 'home' && (
                <Home 
                  onNavigateToStore={() => handleTabChange('store')} 
                  onNavigateToDeposit={() => handleTabChange('payout')}
                />
              )}
              {activeTab === 'missions' && (
                <Missions onNavigateToDeposit={() => handleTabChange('payout')} />
              )}
              {activeTab === 'store' && (
                <Store onNavigateToDeposit={() => handleTabChange('payout')} />
              )}
              {activeTab === 'payout' && (
                <Payout onNavigateToMissions={() => handleTabChange('missions')} />
              )}
              {activeTab === 'profile' && <Profile />}
            </ErrorBoundary>
          </main>

          {/* Fixed Bottom Navigation Bar (The ONLY primary navigation) */}
          <BottomNavigation
            activeTab={activeTab}
            onTabChange={handleTabChange}
          />
        </div>
      </div>
      </GameProvider>
    </I18nProvider>
  );
}
