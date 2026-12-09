import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Server, Key, Check, AlertCircle, Wrench, Power } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { Badge } from './Badge';
import { Modal } from './Modal';
import { adminApi } from '../services/adminApiClient';
import { MaintenanceConfig } from '../types/admin';

interface HeaderProps {
  title: string;
  subtitle?: string;
  actionButton?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({ title, subtitle, actionButton }) => {
  const { admin, hasRole } = useAdminAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Maintenance Break state
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig | null>(null);
  const [isMaintModalOpen, setIsMaintModalOpen] = useState(false);
  const [maintMessage, setMaintMessage] = useState(
    'SuperTom is currently undergoing a major update to bring you new features and improvements. Please check back shortly!'
  );
  const [maintDurationMins, setMaintDurationMins] = useState<string>('30');
  const [maintAllowedUsers, setMaintAllowedUsers] = useState<string>('@durov19382, @dablu12345');
  const [maintError, setMaintError] = useState<string | null>(null);
  const [maintSuccess, setMaintSuccess] = useState<string | null>(null);
  const [isSavingMaint, setIsSavingMaint] = useState(false);

  const loadMaintenanceStatus = useCallback(async () => {
    const res = await adminApi.getMaintenanceStatus();
    if (res.success && res.data) {
      setMaintenanceConfig(res.data);
      if (res.data.message) setMaintMessage(res.data.message);
      if (Array.isArray(res.data.allowedUsernames)) {
        setMaintAllowedUsers(
          res.data.allowedUsernames.map((u) => `@${u.replace(/^@+/, '')}`).join(', ')
        );
      }
    }
  }, []);

  useEffect(() => {
    void loadMaintenanceStatus();
  }, [loadMaintenanceStatus]);

  const handleToggleMaintenance = async (targetEnabled: boolean) => {
    setMaintError(null);
    setMaintSuccess(null);
    setIsSavingMaint(true);

    const mins = parseInt(maintDurationMins, 10);
    const estimatedResumeAt =
      targetEnabled && !isNaN(mins) && mins > 0
        ? new Date(Date.now() + mins * 60_000).toISOString()
        : null;

    const res = await adminApi.updateMaintenanceStatus({
      enabled: targetEnabled,
      message: maintMessage.trim() || undefined,
      estimatedResumeAt,
      allowedUsernames: maintAllowedUsers,
    });
    setIsSavingMaint(false);

    if (res.success && res.data) {
      setMaintenanceConfig(res.data);
      setMaintSuccess(
        res.data.enabled
          ? 'Maintenance Break ENABLED! Players now see the Maintenance screen.'
          : 'Maintenance Break ENDED! SuperTom Mini App is live for all players.'
      );
    } else {
      setMaintError(res.error || 'Failed to update maintenance mode.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long');
      return;
    }

    setIsLoading(true);
    const res = await adminApi.changePassword(currentPassword, newPassword);
    setIsLoading(false);

    if (res.success) {
      setSuccess('Password updated successfully! Please use it on your next login.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setIsModalOpen(false);
        setSuccess(null);
      }, 2500);
    } else {
      setError(res.error || 'Failed to update password. Verify your current password.');
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#0B0717]/80 backdrop-blur-md border-b border-purple-900/30 px-8 py-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl lg:text-2xl font-black text-white font-display tracking-tight flex items-center gap-3">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-3">
          {actionButton}

          {/* Maintenance Break Toggle Button */}
          {hasRole(['SUPER_ADMIN', 'ADMIN']) && (
            <button
              type="button"
              onClick={() => {
                setMaintError(null);
                setMaintSuccess(null);
                void loadMaintenanceStatus();
                setIsMaintModalOpen(true);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-sm ${
                maintenanceConfig?.enabled
                  ? 'bg-rose-950/80 hover:bg-rose-900 border-rose-500/70 text-rose-200 animate-pulse shadow-rose-500/20'
                  : 'bg-amber-950/40 hover:bg-amber-900/50 border-amber-500/40 text-amber-200'
              }`}
              title="Enable or disable global Maintenance Break for major updates"
            >
              <Wrench className={`w-3.5 h-3.5 ${maintenanceConfig?.enabled ? 'text-rose-400' : 'text-amber-400'}`} />
              <span>{maintenanceConfig?.enabled ? 'Maintenance: ON' : 'Maintenance Break'}</span>
            </button>
          )}

          {/* Change Password Button */}
          <button
            onClick={() => {
              setIsModalOpen(true);
              setError(null);
              setSuccess(null);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-950/50 hover:bg-purple-900/60 border border-purple-700/40 text-purple-200 text-xs font-bold transition-all hover:scale-105 cursor-pointer shadow-sm"
            title="Change Admin Password"
          >
            <Key className="w-3.5 h-3.5 text-amber-400" />
            <span>Change Password</span>
          </button>

          {/* Live Backend Connection Indicator */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
            <Server className="w-3.5 h-3.5" />
            <span>Render Live</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          </div>

          {/* Admin Role Status */}
          {admin?.role && (
            <div className="flex items-center gap-2 pl-2 border-l border-purple-900/40">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <Badge status={admin.role} />
            </div>
          )}
        </div>
      </header>

      {/* Active Maintenance Warning Strip */}
      {maintenanceConfig?.enabled && (
        <div className="bg-gradient-to-r from-rose-950/90 via-amber-950/80 to-rose-950/90 border-b border-rose-500/40 px-8 py-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-rose-200 font-semibold">
            <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              <strong>MAINTENANCE BREAK ACTIVE:</strong> Public players are paused on the Maintenance screen.
              {maintenanceConfig.allowedUsernames && maintenanceConfig.allowedUsernames.length > 0 && (
                <span className="ml-2 text-amber-300 font-mono">
                  (Testers allowed: {maintenanceConfig.allowedUsernames.map((u) => `@${u}`).join(', ')})
                </span>
              )}
            </span>
          </div>
          {hasRole(['SUPER_ADMIN', 'ADMIN']) && (
            <button
              type="button"
              disabled={isSavingMaint}
              onClick={() => handleToggleMaintenance(false)}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSavingMaint ? 'Resuming...' : 'End Break & Go Live'}
            </button>
          )}
        </div>
      )}

      {/* Maintenance Break Control Modal */}
      <Modal
        isOpen={isMaintModalOpen}
        onClose={() => setIsMaintModalOpen(false)}
        title="Maintenance Break Control"
        subtitle="Pause player access safely during major updates while keeping the Admin Panel online."
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <div
            className={`p-3 rounded-xl border flex items-center justify-between ${
              maintenanceConfig?.enabled
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
            }`}
          >
            <div>
              <p className="font-black uppercase tracking-wider text-[11px]">
                Current Status: {maintenanceConfig?.enabled ? 'MAINTENANCE ACTIVE' : 'LIVE (PUBLIC)'}
              </p>
              {maintenanceConfig?.updatedBy && (
                <p className="text-[10px] opacity-80 mt-0.5">
                  Last updated by {maintenanceConfig.updatedBy}
                </p>
              )}
            </div>
            <Power className={`w-5 h-5 ${maintenanceConfig?.enabled ? 'text-rose-400' : 'text-emerald-400'}`} />
          </div>

          {maintError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{maintError}</span>
            </div>
          )}

          {maintSuccess && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{maintSuccess}</span>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-300 uppercase mb-1">
              Message Shown To Players
            </label>
            <textarea
              rows={3}
              value={maintMessage}
              onChange={(e) => setMaintMessage(e.target.value)}
              placeholder="SuperTom is currently undergoing a major update..."
              className="w-full px-3 py-2 rounded-xl bg-[#090415] border border-purple-900/60 text-white focus:outline-hidden focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 uppercase mb-1">
              Estimated Duration (Optional ETA)
            </label>
            <select
              value={maintDurationMins}
              onChange={(e) => setMaintDurationMins(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#090415] border border-purple-900/60 text-white focus:outline-hidden focus:border-purple-500"
            >
              <option value="0">No ETA displayed</option>
              <option value="15">~15 Minutes</option>
              <option value="30">~30 Minutes</option>
              <option value="60">~1 Hour</option>
              <option value="120">~2 Hours</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-300 uppercase mb-1">
              Allowed Tester @Usernames (Bypass Maintenance)
            </label>
            <input
              type="text"
              value={maintAllowedUsers}
              onChange={(e) => setMaintAllowedUsers(e.target.value)}
              placeholder="@durov19382, @dablu12345"
              className="w-full px-3 py-2 rounded-xl bg-[#090415] border border-purple-900/60 text-amber-200 font-mono focus:outline-hidden focus:border-purple-500"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              Comma-separated Telegram @usernames allowed to open the bot &amp; Mini App during maintenance.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-purple-900/30">
            <button
              type="button"
              onClick={() => setIsMaintModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-400 font-semibold hover:text-white cursor-pointer"
            >
              Close
            </button>
            {maintenanceConfig?.enabled ? (
              <>
                <button
                  type="button"
                  disabled={isSavingMaint || maintMessage.trim().length < 5}
                  onClick={() => handleToggleMaintenance(true)}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSavingMaint ? 'Saving...' : 'Update Message'}
                </button>
                <button
                  type="button"
                  disabled={isSavingMaint}
                  onClick={() => handleToggleMaintenance(false)}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-emerald-900/40"
                >
                  {isSavingMaint ? 'Resuming...' : 'End Maintenance Break'}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isSavingMaint || maintMessage.trim().length < 5}
                onClick={() => handleToggleMaintenance(true)}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white font-bold transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-rose-900/40 flex items-center gap-1.5"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>{isSavingMaint ? 'Enabling...' : 'Start Maintenance Break'}</span>
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Change Admin Password"
        subtitle={`Logged in as: ${admin?.email}`}
        maxWidth="md"
      >
        <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-300 uppercase mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full px-3 py-2 rounded-xl bg-[#090415] border border-purple-900/60 text-white focus:outline-hidden focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 uppercase mb-1">
              New Password (Min. 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full px-3 py-2 rounded-xl bg-[#090415] border border-purple-900/60 text-white focus:outline-hidden focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 uppercase mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full px-3 py-2 rounded-xl bg-[#090415] border border-purple-900/60 text-white focus:outline-hidden focus:border-purple-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-purple-900/30">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-400 font-semibold hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || !currentPassword || !newPassword || !confirmPassword}
              className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-purple-900/40"
            >
              {isLoading ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};
