import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiRequest, clearApiCache } from '../lib/api';

export interface Company {
  id: string;
  code: string;
  legalName: string;
  gstin?: string;
  role?: string;
  isDefault?: boolean;
  logoUrl?: string | null;
  iconUrl?: string | null;
  themeColor?: string;
  phone?: string;
  email?: string;
  addressLine1?: string;
  city?: string;
  stateCode?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  bankUpiId?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  avatarUrl?: string | null;
  role: 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS';
  currentCompany: Company;
  companies: Company[];
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => void;
  switchCompany: (companyId: string) => void;
  refreshUser: () => Promise<void>;
  updateUser: (updatedUser: User) => void;
  updateCompanyTheme: (themeColor: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const res = await apiRequest('/auth/me');
      setUser(res.user);
      if (res.user?.currentCompany?.id) {
        localStorage.setItem('buildrich_company_id', res.user.currentCompany.id);
      }
    } catch (err) {
      setUser(null);
      localStorage.removeItem('buildrich_token');
      localStorage.removeItem('buildrich_company_id');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('buildrich_token');
    if (token) {
      refreshUser();
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string = 'Buildrich@2026') => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    localStorage.setItem('buildrich_token', res.token);
    if (res.user?.currentCompany?.id) {
      localStorage.setItem('buildrich_company_id', res.user.currentCompany.id);
    }
    setUser(res.user);
  };

  const logout = () => {
    localStorage.removeItem('buildrich_token');
    localStorage.removeItem('buildrich_company_id');
    clearApiCache();
    setUser(null);
  };

  const switchCompany = (companyId: string) => {
    localStorage.setItem('buildrich_company_id', companyId);
    clearApiCache();
    refreshUser();
  };

  // Dynamically synchronize the centralized company theme across the entire DOM
  useEffect(() => {
    const theme = user?.currentCompany?.themeColor || 'slate';
    if (theme.startsWith('#')) {
      document.documentElement.setAttribute('data-theme', 'custom');
      document.documentElement.style.setProperty('--theme-accent', theme);
      document.documentElement.style.setProperty('--tertiary-color', theme);
      document.documentElement.style.setProperty('--theme-accent-hover', `color-mix(in srgb, ${theme} 85%, black)`);
      document.documentElement.style.setProperty('--theme-accent-light', `color-mix(in srgb, ${theme} 10%, #ffffff)`);
      document.documentElement.style.setProperty('--theme-accent-border', `color-mix(in srgb, ${theme} 30%, #cbd5e1)`);
    } else {
      document.documentElement.setAttribute('data-theme', theme);
      document.documentElement.style.removeProperty('--theme-accent');
      document.documentElement.style.removeProperty('--tertiary-color');
      document.documentElement.style.removeProperty('--theme-accent-hover');
      document.documentElement.style.removeProperty('--theme-accent-light');
      document.documentElement.style.removeProperty('--theme-accent-border');
    }
  }, [user?.currentCompany?.themeColor]);

  const updateCompanyTheme = async (themeColor: string) => {
    await apiRequest('/companies/current', {
      method: 'PUT',
      body: JSON.stringify({ themeColor }),
    });
    if (user && user.currentCompany) {
      const updatedUser: User = {
        ...user,
        currentCompany: {
          ...user.currentCompany,
          themeColor,
        },
      };
      setUser(updatedUser);
      if (themeColor.startsWith('#')) {
        document.documentElement.setAttribute('data-theme', 'custom');
        document.documentElement.style.setProperty('--theme-accent', themeColor);
        document.documentElement.style.setProperty('--tertiary-color', themeColor);
        document.documentElement.style.setProperty('--theme-accent-hover', `color-mix(in srgb, ${themeColor} 85%, black)`);
        document.documentElement.style.setProperty('--theme-accent-light', `color-mix(in srgb, ${themeColor} 10%, #ffffff)`);
        document.documentElement.style.setProperty('--theme-accent-border', `color-mix(in srgb, ${themeColor} 30%, #cbd5e1)`);
      } else {
        document.documentElement.setAttribute('data-theme', themeColor);
        document.documentElement.style.removeProperty('--theme-accent');
        document.documentElement.style.removeProperty('--tertiary-color');
        document.documentElement.style.removeProperty('--theme-accent-hover');
        document.documentElement.style.removeProperty('--theme-accent-light');
        document.documentElement.style.removeProperty('--theme-accent-border');
      }
    }
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, switchCompany, refreshUser, updateUser, updateCompanyTheme }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

