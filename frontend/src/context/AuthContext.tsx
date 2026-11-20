import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiRequest } from '../lib/api';

export interface Company {
  id: string;
  code: string;
  legalName: string;
  gstin?: string;
  role?: string;
  isDefault?: boolean;
  logoUrl?: string | null;
  iconUrl?: string | null;
  phone?: string;
  email?: string;
  addressLine1?: string;
  city?: string;
  stateCode?: string;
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
    setUser(null);
  };

  const switchCompany = (companyId: string) => {
    localStorage.setItem('buildrich_company_id', companyId);
    refreshUser();
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, switchCompany, refreshUser, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

