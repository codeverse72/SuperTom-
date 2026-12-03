import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ServerOff, ShieldCheck, X, Sparkles, Clock } from 'lucide-react';

interface BackendNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  featureName?: string;
}

export const BackendNoticeModal: React.FC<BackendNoticeModalProps> = ({
  isOpen,
  onClose,
  title = 'Backend Service Required',
  message = 'This feature is safe and backend-ready. It will be enabled as soon as the SuperTom game server and database are connected.',
  featureName = 'Feature'
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md animate-in fade-in duration-200">
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="w-full max-w-sm rounded-3xl p-6 border border-[#1F2937] shadow-2xl bg-[#111827] relative text-center flex flex-col items-center"
          >
            {/* Close Icon */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#9CA3AF] hover:text-[#F9FAFB] bg-[#1E293B] border border-[#334155]"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Icon */}
            <div className="w-16 h-16 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B] mb-3 shadow-lg">
              <ServerOff className="w-8 h-8 text-[#F59E0B]" />
            </div>

            {/* Feature Tag */}
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 uppercase tracking-wider mb-1.5">
              {featureName} · Coming Soon
            </span>

            {/* Title */}
            <h3 className="text-lg font-black text-[#F9FAFB] font-display">
              {title}
            </h3>

            {/* Message */}
            <p className="text-xs text-[#9CA3AF] mt-2 leading-relaxed">
              {message}
            </p>

            {/* Architectural Trust Note */}
            <div className="w-full mt-4 p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] text-[11px] text-[#9CA3AF] flex items-center gap-2 text-left">
              <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
              <span>
                Zero mock balances or fake transactions are created. Clean backend-ready architecture.
              </span>
            </div>

            {/* Action Button */}
            <button
              onClick={onClose}
              className="w-full mt-5 py-3 rounded-2xl bg-[#1E293B] hover:bg-[#273549] border border-[#334155] text-[#F9FAFB] font-extrabold text-xs uppercase tracking-wider cursor-pointer"
            >
              Got It
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
