import React from 'react';
import { Wrench, RefreshCw, Headphones, Clock } from 'lucide-react';
import { getTelegramWebApp } from '../utils/telegram';

interface MaintenanceScreenProps {
  message: string;
  estimatedResumeAt?: string | null;
  isChecking: boolean;
  onRetry: () => void;
}

export const MaintenanceScreen: React.FC<MaintenanceScreenProps> = ({
  message,
  estimatedResumeAt,
  isChecking,
  onRetry,
}) => {
  const openSupport = (e: React.MouseEvent) => {
    const webApp = getTelegramWebApp();
    if (webApp?.openTelegramLink) {
      e.preventDefault();
      webApp.openTelegramLink('https://t.me/SuperTomCare');
    }
  };

  let resumeLabel: string | null = null;
  if (estimatedResumeAt) {
    const ts = new Date(estimatedResumeAt);
    if (!isNaN(ts.getTime())) {
      resumeLabel = ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0E17] text-[#F9FAFB] flex items-center justify-center p-4">
      <div className="w-full max-w-[400px] rounded-3xl bg-[#141926] border border-[#1F2937] p-6 text-center shadow-2xl space-y-5">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#F5B014]/15 border border-[#F5B014]/40 flex items-center justify-center shadow-[0_0_24px_rgba(245,176,20,0.2)]">
          <Wrench className="w-8 h-8 text-[#F5B014]" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-[#F5B014]/15 border border-[#F5B014]/30 text-[#F5B014] text-[10px] font-black uppercase tracking-widest">
            Maintenance Break
          </span>
          <h1 className="text-xl font-extrabold font-display text-[#F9FAFB]">
            King Tom Is Upgrading!
          </h1>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            {message ||
              'SuperTom is currently undergoing a major update to bring you new features and improvements. Please check back shortly!'}
          </p>
        </div>

        {resumeLabel && (
          <div className="p-3 rounded-2xl bg-[#0B0E17] border border-[#1F2937] flex items-center justify-center gap-2 text-xs">
            <Clock className="w-4 h-4 text-[#34D399]" />
            <span className="text-[#9CA3AF]">Estimated back around</span>
            <span className="font-mono font-bold text-[#F9FAFB]">{resumeLabel}</span>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onRetry}
            disabled={isChecking}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-95 text-[#F9FAFB] font-bold text-xs uppercase tracking-wider shadow-[0_4px_16px_rgba(16,185,129,0.25)] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Checking Status...' : 'Check Again'}</span>
          </button>

          <a
            href="https://t.me/SuperTomCare"
            target="_blank"
            rel="noopener noreferrer"
            onClick={openSupport}
            className="w-full py-2.5 rounded-2xl bg-[#1E293B] hover:bg-[#273549] border border-[#334155] text-[#F9FAFB] font-semibold text-xs flex items-center justify-center gap-1.5 transition-all"
          >
            <Headphones className="w-3.5 h-3.5 text-[#F5B014]" />
            <span>Updates &amp; Support (@SuperTomCare)</span>
          </a>
        </div>
      </div>
    </div>
  );
};
