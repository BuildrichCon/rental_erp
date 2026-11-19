import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldCheck, UserCheck, Warehouse, Calculator, LogIn, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { isValidEmail } from '../../lib/validators';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@buildrich.in');
  const [password, setPassword] = useState('Buildrich@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const quickRoles = [
    { label: 'Admin', email: 'admin@buildrich.in', role: 'ADMIN', icon: ShieldCheck, color: 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100' },
    { label: 'Rental Lead', email: 'lead@buildrich.in', role: 'RENTAL_LEAD', icon: UserCheck, color: 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100' },
    { label: 'Store Keeper', email: 'store@buildrich.in', role: 'STORE', icon: Warehouse, color: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' },
    { label: 'Accounts', email: 'accounts@buildrich.in', role: 'ACCOUNTS', icon: Calculator, color: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100' },
  ];

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600 text-white font-black text-2xl shadow-lg mb-3">
          BS
        </div>
        <div className="flex items-center justify-center space-x-2">
          <h2 className="text-2xl font-black tracking-tight text-white">BUILDRICH SCAFFOLDING</h2>
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
            ERP
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-400">Enterprise Rental CRM, Yard Ledger & GST Billing</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="crm-card py-8 px-6 sm:px-10 border border-slate-200 shadow-2xl">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="crm-label">Work Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                required
                className="crm-control text-sm"
                placeholder="name@buildrich.in"
              />
            </div>

            <div>
              <label className="crm-label">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="crm-control text-sm pr-10 font-mono"
                  placeholder="••••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer transition-colors"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full crm-btn-primary flex justify-center items-center space-x-2 py-2.5 text-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Authenticating...' : 'Sign In to Workspace'}</span>
            </button>
          </form>

          {/* Quick Demo Switcher */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center mb-3">
              One-Click Role Demo Sign-In
            </p>
            <div className="grid grid-cols-2 gap-2">
              {quickRoles.map((qr) => {
                const Icon = qr.icon;
                return (
                  <button
                    key={qr.role}
                    type="button"
                    onClick={() => {
                      setEmail(qr.email);
                      setPassword('Buildrich@2026');
                      setError('');
                    }}
                    className={`flex items-center space-x-2 p-2 rounded-xl border text-left text-xs font-medium transition-all ${qr.color}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="truncate">
                      <div className="font-bold">{qr.label}</div>
                      <div className="text-[10px] opacity-75 truncate">{qr.email}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
