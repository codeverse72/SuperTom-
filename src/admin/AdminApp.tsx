import React, { Suspense, lazy, useState } from 'react';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext';
import { LoginPage } from './pages/LoginPage';
import { Sidebar, AdminTab } from './components/Sidebar';
import { Header } from './components/Header';
import { Crown } from 'lucide-react';

// Lazy-load all 14 admin views so opening /admin or logging in does not parse the entire suite upfront
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const MiningPage = lazy(() => import('./pages/MiningPage').then((m) => ({ default: m.MiningPage })));
const BiscuitsPage = lazy(() => import('./pages/BiscuitsPage').then((m) => ({ default: m.BiscuitsPage })));
const MissionsPage = lazy(() => import('./pages/MissionsPage').then((m) => ({ default: m.MissionsPage })));
const SpinPage = lazy(() => import('./pages/SpinPage').then((m) => ({ default: m.SpinPage })));
const PayoutsPage = lazy(() => import('./pages/PayoutsPage').then((m) => ({ default: m.PayoutsPage })));
const PayoutAutomationPage = lazy(() =>
  import('./pages/PayoutAutomationPage').then((m) => ({ default: m.PayoutAutomationPage }))
);
const TonConfigPage = lazy(() => import('./pages/TonConfigPage').then((m) => ({ default: m.TonConfigPage })));
const CampaignPage = lazy(() => import('./pages/CampaignPage').then((m) => ({ default: m.CampaignPage })));
const BroadcastPage = lazy(() => import('./pages/BroadcastPage').then((m) => ({ default: m.BroadcastPage })));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage })));
const ReferralsPage = lazy(() => import('./pages/ReferralsPage').then((m) => ({ default: m.ReferralsPage })));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })));

const AdminContent: React.FC = () => {
  const { admin, isLoading } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#07040D] text-white">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-300 flex items-center justify-center shadow-2xl shadow-amber-500/30 text-slate-950 mb-4 animate-bounce">
          <Crown className="w-8 h-8 stroke-[2.5]" />
        </div>
        <p className="font-display font-bold text-sm tracking-widest uppercase text-amber-400">
          Loading SuperTom Command Center...
        </p>
      </div>
    );
  }

  if (!admin) {
    return <LoginPage />;
  }

  const tabTitles: Record<AdminTab, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Command Center Overview',
      subtitle: 'Real-time production economics, player velocity, and withdrawal pipeline.',
    },
    users: {
      title: 'Player Directory & Accounts',
      subtitle: 'Inspect Telegram identities, level milestones, balances, and audit records.',
    },
    mining: {
      title: 'Mining Engine & Production Caps',
      subtitle: 'Configure global base rates, offline accumulation limits, and audit parameters.',
    },
    biscuits: {
      title: 'Biscuit Catalog & Store Pricing',
      subtitle: 'Manage production multiplier treats, pricing, and player inventory boost factors.',
    },
    missions: {
      title: 'Quest & Bounty Operations',
      subtitle: 'Publish, verify, and monitor Telegram community tasks and reward claims.',
    },
    spin: {
      title: 'Lucky Wheel CSPRNG Control',
      subtitle: 'Cryptographic milestone timers (2h/4h/8h) and 100% normalized reward odds.',
    },
    payouts: {
      title: 'Payouts & Player Deposits',
      subtitle: 'TRON TRC20 manual review pipeline, double-action approvals, and txHash auditing.',
    },
    payoutAutomation: {
      title: 'Payout Channel Automation',
      subtitle: 'Reference channel monitoring, adaptive format extraction, and Telegram payout broadcasting.',
    },
    tonConfig: {
      title: 'TON Wallet & Payment Settings',
      subtitle: 'Manage receiving address, TON Connect manifest, network thresholds, and live monitoring.',
    },
    campaign: {
      title: '20K Active Users Achievement Celebration',
      subtitle: 'Manage 30% instant cashback, tiered daily rewards, participant schedules, and batch disbursements.',
    },
    broadcast: {
      title: 'User Broadcast & Wake-Up Center',
      subtitle: 'Send targeted Telegram bot announcements and pre-built wake-up templates to re-engage players.',
    },
    transactions: {
      title: 'Double-Entry Audit Ledger',
      subtitle: 'Immutable record of every balance debit, credit, and administrative adjustment.',
    },
    referrals: {
      title: 'Referral Tree & Abuse Investigator',
      subtitle: 'Analyze multi-tier player attribution, commission outflows, and bot ring behavior.',
    },
    audit: {
      title: 'Administrator Audit Trail',
      subtitle: 'Trace every administrative change, previous state, new state, and operator IP.',
    },
  };

  return (
    <div className="min-h-screen flex bg-[#07040D] text-slate-100">
      {/* Fixed Left Sidebar */}
      <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} />

      {/* Main Dynamic View Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header
          title={tabTitles[activeTab].title}
          subtitle={tabTitles[activeTab].subtitle}
        />

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Suspense
            fallback={
              <div className="py-20 text-center text-xs font-mono text-amber-400 animate-pulse">
                Loading module...
              </div>
            }
          >
            {activeTab === 'dashboard' && <DashboardPage />}
            {activeTab === 'users' && <UsersPage />}
            {activeTab === 'mining' && <MiningPage />}
            {activeTab === 'biscuits' && <BiscuitsPage />}
            {activeTab === 'missions' && <MissionsPage />}
            {activeTab === 'spin' && <SpinPage />}
            {activeTab === 'payouts' && <PayoutsPage />}
            {activeTab === 'payoutAutomation' && <PayoutAutomationPage />}
            {activeTab === 'tonConfig' && <TonConfigPage />}
            {activeTab === 'campaign' && <CampaignPage />}
            {activeTab === 'broadcast' && <BroadcastPage />}
            {activeTab === 'transactions' && <TransactionsPage />}
            {activeTab === 'referrals' && <ReferralsPage />}
            {activeTab === 'audit' && <AuditLogsPage />}
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export const AdminApp: React.FC = () => {
  return (
    <AdminAuthProvider>
      <AdminContent />
    </AdminAuthProvider>
  );
};

