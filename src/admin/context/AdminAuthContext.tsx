import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AdminUser, AdminRole } from '../types/admin';
import { adminApi } from '../services/adminApiClient';

interface AdminAuthContextType {
  admin: AdminUser | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  hasRole: (roles: AdminRole[]) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const ADMIN_PROFILE_STORAGE_KEY = 'supertom_admin_profile';

function loadCachedAdminProfile(): AdminUser | null {
  try {
    if (!adminApi.isAuthenticated()) return null;
    const raw = sessionStorage.getItem(ADMIN_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminUser;
    return parsed?.id && parsed?.role ? parsed : null;
  } catch {
    return null;
  }
}

function saveCachedAdminProfile(profile: AdminUser | null): void {
  try {
    if (profile) {
      sessionStorage.setItem(ADMIN_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } else {
      sessionStorage.removeItem(ADMIN_PROFILE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialCachedAdmin = loadCachedAdminProfile();
  const [admin, setAdmin] = useState<AdminUser | null>(initialCachedAdmin);
  // Only block rendering on first boot when a token exists without a cached profile
  const [isLoading, setIsLoading] = useState<boolean>(
    adminApi.isAuthenticated() && !initialCachedAdmin
  );

  const fetchProfile = useCallback(async () => {
    if (!adminApi.isAuthenticated()) {
      saveCachedAdminProfile(null);
      setIsLoading(false);
      return;
    }

    const res = await adminApi.getProfile();
    if (res.success && res.data) {
      setAdmin(res.data);
      saveCachedAdminProfile(res.data);
    } else if (!res.transientError) {
      adminApi.logout();
      saveCachedAdminProfile(null);
      setAdmin(null);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchProfile();

    const handleExpired = () => {
      saveCachedAdminProfile(null);
      setAdmin(null);
    };

    window.addEventListener('admin_auth_expired', handleExpired);
    return () => window.removeEventListener('admin_auth_expired', handleExpired);
  }, [fetchProfile]);

  const login = async (email: string, pass: string) => {
    const res = await adminApi.login(email, pass);
    if (res.success && res.data?.admin) {
      saveCachedAdminProfile(res.data.admin);
      setAdmin(res.data.admin);
      return { success: true };
    }
    return { success: false, error: res.error || 'Login failed' };
  };

  const logout = () => {
    adminApi.logout();
    saveCachedAdminProfile(null);
    setAdmin(null);
  };

  const hasRole = (roles: AdminRole[]): boolean => {
    if (!admin) return false;
    return roles.includes(admin.role);
  };

  return (
    <AdminAuthContext.Provider value={{ admin, isLoading, login, logout, hasRole }}>
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
};

