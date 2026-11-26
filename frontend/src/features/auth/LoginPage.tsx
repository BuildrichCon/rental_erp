import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  ShieldCheck,
  UserCheck,
  Warehouse,
  Calculator,
  LogIn,
  AlertCircle,
  Eye,
  EyeOff,
  Building2,
  Lock,
  Mail,
  CheckCircle2,
} from 'lucide-react';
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
    {
      label: 'Admin',
      sub: 'Company master',
      email: 'admin@buildrich.in',
      role: 'ADMIN',
      icon: ShieldCheck,
    },
    {
      label: 'Rental Lead',
      sub: 'Sales & orders',
      email: 'lead@buildrich.in',
      role: 'RENTAL_LEAD',
      icon: UserCheck,
    },
    {
      label: 'Store Keeper',
      sub: 'Yard dispatches',
      email: 'store@buildrich.in',
      role: 'STORE',
      icon: Warehouse,
    },
    {
      label: 'Accounts',
      sub: 'Invoices & GST',
      email: 'accounts@buildrich.in',
      role: 'ACCOUNTS',
      icon: Calculator,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Architectural Accent */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[radial-gradient(#0f172a_1px,transparent_1px)] [background-size:16px_16px]"></div>

      <div className="w-full max-w-md relative z-10 space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-slate-900 text-white font-bold text-lg shadow-sm border border-slate-800">
            BS
          </div>
          <div className="flex items-center justify-center space-x-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Buildrich Scaffolding
            </h1>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
              ERP
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Enterprise rental management, yard stock & GST billing
          </p>
        </div>

        {/* Card Form */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 sm:p-7 space-y-5">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="crm-label">Work email address</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  required
                  style={{ paddingLeft: '2.5rem' }}
                  className="crm-control !pl-10 text-xs"
                  placeholder="name@buildrich.in"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="crm-label !mb-0">Password</label>
                <span className="text-[11px] text-slate-400 font-normal">Default: Buildrich@2026</span>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{ paddingLeft: '2.5rem' }}
                  className="crm-control !pl-10 text-xs pr-10 font-mono"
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
              className="w-full crm-btn-primary flex justify-center items-center space-x-2 py-2 text-xs"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{loading ? 'Authenticating...' : 'Sign in to workspace'}</span>
            </button>
          </form>

          {/* Quick Demo Switcher */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Quick role sign-in
              </span>
              <span className="text-[10px] text-slate-400">Click to autofill</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {quickRoles.map((qr) => {
                const Icon = qr.icon;
                const isSelected = email === qr.email;
                return (
                  <button
                    key={qr.role}
                    type="button"
                    onClick={() => {
                      setEmail(qr.email);
                      setPassword('Buildrich@2026');
                      setError('');
                    }}
                    className={`flex items-start space-x-2 p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-slate-900 bg-slate-50/80 shadow-2xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                      isSelected ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-100 text-slate-600 border-slate-200/60'
                    }`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-xs text-slate-900 truncate">
                        {qr.label}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {qr.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer info */}
        <div className="text-center text-[11px] text-slate-400 flex items-center justify-center space-x-2">
          <span>Enterprise Scaffolding ERP</span>
          <span>&bull;</span>
          <span>Role-based access security</span>
        </div>
      </div>
    </div>
  );
};
