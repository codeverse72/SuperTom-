import React, { useState, useEffect, useCallback } from 'react';
import { I18nProvider } from './context/I18nContext';
import { GameProvider } from './context/GameContext';
import { Header } from './components/Header';
import { BottomNavigation, NavTab } from './components/BottomNavigation';
import { Toast } from './components/Toast';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { CrateAutoPopup } from './components/CrateAutoPopup';
import { Home, HomeCrateQuickInfo } from './pages/Home';
import { Missions } from './pages/Missions';
import { Store, StoreSection } from './pages/Store';
import { Payout } from './pages/Payout';
import { Profile } from './pages/Profile';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTelegram } from './hooks/useTelegram';
import { useGame } from './context/GameContext';
import { crateService } from './services/crateService';
import { CrateOverviewDto } from './services/types';
import { adManager } from './services/adManager';
import { apiClient } from './services/apiClient';

// Lazy-load AdminApp, RoyalWorkshop & TrustCenter so initial Mini App boot stays lightweight
const AdminApp = React.lazy(() =>
  import('./admin/AdminApp').then((m) => ({ default: m.AdminApp }))
);
const RoyalWorkshop = React.lazy(() =>
  import('./pages/RoyalWorkshop').then((m) => ({ default: m.RoyalWorkshop }))
);
const TrustCenter = React.lazy(() =>
  import('./pages/TrustCenter').then((m) => ({ default: m.TrustCenter }))
);

type OverlayScreen = 'workshop' | 'trust' | null;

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

  const [initialStoreSection] = useState<StoreSection>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        const startParam = params.get('tgWebAppStartParam') || params.get('startapp');
        if (tabParam === 'crates' || startParam === 'crates') {
          return 'crates';
        }
      } catch {}
    }
    return 'plans';
  });

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        if (tabParam === 'crates' || tabParam === 'store') {
          return 'store';
        }
        if (tabParam === 'missions' || tabParam === 'payout' || tabParam === 'profile') {
          return tabParam as NavTab;
        }
        const startParam = params.get('tgWebAppStartParam') || params.get('startapp');
        if (startParam === 'ads' || startParam === 'watch_ad' || startParam === 'missions') {
          return 'missions';
        }
        if (startParam === 'crates') {
          return 'store';
        }
      } catch {
        // Fallback to home
      }
    }
    return 'home';
  });
  const [overlayScreen, setOverlayScreen] = useState<OverlayScreen>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        const startParam = params.get('tgWebAppStartParam') || params.get('startapp');
        if (tabParam === 'workshop' || startParam === 'workshop') return 'workshop';
        if (tabParam === 'trust' || startParam === 'trust') return 'trust';
      } catch {}
    }
    return null;
  });
  const { showBack, hideBack, hapticSelection } = useTelegram();

  // Maintenance mode check + live listener for Mini App players (never blocks /admin)
  const [maintenance, setMaintenance] = useState<{
    enabled: boolean;
    message: string;
    estimatedResumeAt?: string | null;
  }>({ enabled: false, message: '', estimatedResumeAt: null });
  const [isCheckingMaint, setIsCheckingMaint] = useState(false);

  const checkMaintenanceStatus = useCallback(async (reloadIfResolved: boolean = false) => {
    setIsCheckingMaint(true);
    try {
      const res = await apiClient.get<{
        enabled: boolean;
        message: string;
        estimatedResumeAt?: string | null;
      }>('/system/maintenance');
      if (res.success && res.data) {
        if (res.data.enabled) {
          setMaintenance({
            enabled: true,
            message: res.data.message,
            estimatedResumeAt: res.data.estimatedResumeAt || null,
          });
        } else {
          setMaintenance({ enabled: false, message: '', estimatedResumeAt: null });
          if (reloadIfResolved) {
            window.location.reload();
          }
        }
      }
    } finally {
      setIsCheckingMaint(false);
    }
  }, []);

  // Pre-warm Render backend & check maintenance status immediately on app open
  useEffect(() => {
    if (isAdminRoute) return;
    void apiClient.get('/health');
    void checkMaintenanceStatus(false);

    const handleMaintenanceEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ enabled?: boolean; message?: string; estimatedResumeAt?: string | null }>).detail;
      if (detail?.enabled) {
        setMaintenance({
          enabled: true,
          message: detail.message || '',
          estimatedResumeAt: detail.estimatedResumeAt || null,
        });
      }
    };

    window.addEventListener('supertom_maintenance_mode', handleMaintenanceEvent);
    return () => window.removeEventListener('supertom_maintenance_mode', handleMaintenanceEvent);
  }, [isAdminRoute, checkMaintenanceStatus]);

  // Trigger polite auto-ad on app startup / opening with a short delay so King Tom renders first,
  // respecting the 1-minute minimum cooldown. Also run periodic interval every 1 minute while playing.
  useEffect(() => {
    if (isAdminRoute) return;
    adManager.triggerAppOpenAd(2000);
    const cleanupPeriodic = adManager.startPeriodicTimer(60_000);
    return () => cleanupPeriodic();
  }, [isAdminRoute]);

  // Telegram native BackButton integration:
  // Shows native BackButton on secondary tabs, returns to Home dashboard on click.
  // Hides BackButton when user is on the main Home screen.
  useEffect(() => {
    if (isAdminRoute) return;
    if (overlayScreen !== null || activeTab !== 'home') {
      showBack(() => {
        hapticSelection();
        if (overlayScreen !== null) {
          setOverlayScreen(null);
        } else {
          setActiveTab('home');
        }
      });
    } else {
      hideBack();
    }
  }, [isAdminRoute, overlayScreen, activeTab, showBack, hideBack, hapticSelection]);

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

  if (maintenance.enabled) {
    return (
      <MaintenanceScreen
        message={maintenance.message}
        estimatedResumeAt={maintenance.estimatedResumeAt}
        isChecking={isCheckingMaint}
        onRetry={() => void checkMaintenanceStatus(true)}
      />
    );
  }

  const handleTabChange = (tab: NavTab) => {
    setOverlayScreen(null);
    if (tab !== activeTab) {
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
        <MiniAppShell
          activeTab={activeTab}
          overlayScreen={overlayScreen}
          onOverlayChange={(scr) => {
            hapticSelection();
            setOverlayScreen(scr);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          initialStoreSection={initialStoreSection}
          onTabChange={handleTabChange}
        />
      </GameProvider>
    </I18nProvider>
  );
}

interface MiniAppShellProps {
  activeTab: NavTab;
  overlayScreen: OverlayScreen;
  onOverlayChange: (screen: OverlayScreen) => void;
  initialStoreSection: StoreSection;
  onTabChange: (tab: NavTab) => void;
}

const CRATE_POPUP_DISMISSED_KEY = 'supertom_crate_popup_dismissed';

const MiniAppShell: React.FC<MiniAppShellProps> = ({
  activeTab,
  overlayScreen,
  onOverlayChange,
  initialStoreSection,
  onTabChange,
}) => {
  const { isAuthenticated, isWheelOpen } = useGame();
  const [crateOverview, setCrateOverview] = useState<CrateOverviewDto | null>(null);
  const [showCratePopup, setShowCratePopup] = useState(false);
  const [autoOpenCrateId, setAutoOpenCrateId] = useState<string | null>(null);
  const [storeSection, setStoreSection] = useState<StoreSection>(initialStoreSection);

  const activeTabRef = React.useRef(activeTab);
  const wheelOpenRef = React.useRef(isWheelOpen);
  activeTabRef.current = activeTab;
  wheelOpenRef.current = isWheelOpen;

  const refreshCrateSummary = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await crateService.getOverview();
      if (res.success && res.data) {
        setCrateOverview(res.data);
      }
    } catch {
      // Non-blocking overview fetch
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshCrateSummary();
  }, [isAuthenticated, refreshCrateSummary, activeTab]);

  // Automatic Crate Popup (~3.5s after Mini App finishes initializing, non-intrusive)
  useEffect(() => {
    if (!isAuthenticated || !crateOverview?.popupEligible) return;
    try {
      if (sessionStorage.getItem(CRATE_POPUP_DISMISSED_KEY) === '1') return;
    } catch {}

    const timer = window.setTimeout(() => {
      try {
        if (sessionStorage.getItem(CRATE_POPUP_DISMISSED_KEY) === '1') return;
      } catch {}

      const currentTab = activeTabRef.current;
      // Do not interrupt payment or market/crates/workshop/trust screens or open modals
      if (currentTab === 'payout' || currentTab === 'store' || overlayScreen !== null) return;
      if (wheelOpenRef.current) return;
      if (document.querySelector('[data-blocking-modal="true"]') || document.querySelector('.fixed.inset-0.z-50')) {
        return;
      }

      setShowCratePopup(true);
    }, 3500);

    return () => window.clearTimeout(timer);
  }, [isAuthenticated, crateOverview?.popupEligible]);

  const dismissPopup = () => {
    setShowCratePopup(false);
    try {
      sessionStorage.setItem(CRATE_POPUP_DISMISSED_KEY, '1');
    } catch {}
  };

  const navigateToCrates = (targetCrateId?: string) => {
    if (targetCrateId) {
      setAutoOpenCrateId(targetCrateId);
    }
    setStoreSection('crates');
    dismissPopup();
    onTabChange('store');
  };

  const crateQuickInfo: HomeCrateQuickInfo | null = React.useMemo(() => {
    if (!crateOverview) return null;
    const daily = crateOverview.crates.find((c) => c.id === 'daily_starter');
    return {
      dailyAvailable: daily?.status === 'AVAILABLE',
      readyCount: crateOverview.stats.readyToOpenCount,
      muskProbPct: daily?.muskCoinProbabilityPct ?? 2,
      muskAvailable: crateOverview.muskBalance.available,
    };
  }, [crateOverview]);

  return (
    <div className="min-h-screen bg-[#0B0E17] text-[#F9FAFB] flex justify-center items-center sm:py-4 selection:bg-[#10B981] selection:text-[#F9FAFB]">
      {/* Mobile-first Telegram Mini App container */}
      <div
        className="w-full max-w-[440px] min-h-screen sm:min-h-[920px] flex flex-col relative bg-[#0B0E17] shadow-[0_0_50px_rgba(0,0,0,0.65)] sm:rounded-[36px] border border-[#1F2937] overflow-hidden"
        style={{ minHeight: 'var(--tg-viewport-height, 100vh)' }}
      >
        {/* Subtle Emerald & Gold ambient glow */}
        <div className="absolute top-0 left-0 right-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(245,176,20,0.06),transparent_70%)] pointer-events-none" />
        <div className="absolute bottom-20 left-0 right-0 h-56 bg-[radial-gradient(ellipse_at_bottom,rgba(16,185,129,0.05),transparent_70%)] pointer-events-none" />

        {/* Notification Toast */}
        <Toast />

        {/* Sticky Top Header */}
        <Header activeTab={activeTab} />

        {/* Active Tab Screen Content */}
        <main className="flex-1 px-3 pt-2 pb-28 overflow-y-auto">
          <ErrorBoundary>
            {overlayScreen === 'workshop' ? (
              <React.Suspense
                fallback={
                  <div className="py-12 text-center text-xs font-bold text-[#F5B014] animate-pulse">
                    Loading Tom’s Royal Workshop...
                  </div>
                }
              >
                <RoyalWorkshop
                  onBack={() => onOverlayChange(null)}
                  onOpenTrustCenter={() => onOverlayChange('trust')}
                />
              </React.Suspense>
            ) : overlayScreen === 'trust' ? (
              <React.Suspense
                fallback={
                  <div className="py-12 text-center text-xs font-bold text-emerald-300 animate-pulse">
                    Loading Trust &amp; Transparency Center...
                  </div>
                }
              >
                <TrustCenter onBack={() => onOverlayChange(null)} />
              </React.Suspense>
            ) : (
              <>
                {activeTab === 'home' && (
                  <Home
                    onNavigateToStore={() => {
                      setStoreSection('plans');
                      onTabChange('store');
                    }}
                    onNavigateToDeposit={() => onTabChange('payout')}
                    onNavigateToCrates={navigateToCrates}
                    onNavigateToWorkshop={() => onOverlayChange('workshop')}
                    onNavigateToTrustCenter={() => onOverlayChange('trust')}
                    crateQuickInfo={crateQuickInfo}
                  />
                )}
                {activeTab === 'missions' && (
                  <Missions onNavigateToDeposit={() => onTabChange('payout')} />
                )}
                {activeTab === 'store' && (
                  <Store
                    onNavigateToDeposit={() => onTabChange('payout')}
                    onNavigateToMissions={() => onTabChange('missions')}
                    onNavigateToWorkshop={() => onOverlayChange('workshop')}
                    activeSection={storeSection}
                    onSectionChange={setStoreSection}
                    crateReadyCount={crateOverview?.stats.readyToOpenCount ?? 0}
                    autoOpenCrateId={autoOpenCrateId}
                    onClearAutoOpen={() => setAutoOpenCrateId(null)}
                  />
                )}
                {activeTab === 'payout' && (
                  <Payout
                    onNavigateToMissions={() => onTabChange('missions')}
                    onNavigateToCrates={() => navigateToCrates()}
                    onNavigateToTrustCenter={() => onOverlayChange('trust')}
                  />
                )}
                {activeTab === 'profile' && (
                  <Profile onNavigateToTrustCenter={() => onOverlayChange('trust')} />
                )}
              </>
            )}
          </ErrorBoundary>
        </main>

        {/* Intelligent 3.5s Non-Intrusive Crate Popup */}
        <CrateAutoPopup
          isOpen={showCratePopup}
          overview={crateOverview}
          onDismiss={dismissPopup}
          onOpenFreeCrate={() => {
            const daily = crateOverview?.crates.find((c) => c.id === 'daily_starter');
            const firstReady = crateOverview?.crates.find(
              (c) => c.status === 'AVAILABLE' || c.status === 'READY_TO_OPEN'
            );
            navigateToCrates(
              daily?.status === 'AVAILABLE' ? 'daily_starter' : firstReady?.id
            );
          }}
          onExploreCrates={() => navigateToCrates()}
        />

        {/* Fixed Bottom Navigation Bar (5-item responsive navigation) */}
        <BottomNavigation
          activeTab={activeTab}
          onTabChange={onTabChange}
          crateReadyCount={crateOverview?.stats.readyToOpenCount ?? 0}
        />
      </div>
    </div>
  );
};
