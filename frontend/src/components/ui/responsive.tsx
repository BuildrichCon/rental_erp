import React from 'react';
import { ArrowLeft, Search, Filter, Plus } from 'lucide-react';

/**
 * Mobile-First Responsive Page Header
 * Automatically stacks on mobile, expands on tablet/desktop.
 */
export interface PageHeaderProps {
  title: string;
  badge?: React.ReactNode;
  subtitle?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  badge,
  subtitle,
  onBack,
  actions,
  className = '',
}) => {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print ${className}`}>
      <div className="flex items-start space-x-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 -ml-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0">
          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
              {title}
            </h1>
            {badge && <div>{badge}</div>}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 sm:line-clamp-1">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex items-center space-x-2 shrink-0 self-stretch sm:self-auto overflow-x-auto pb-1 sm:pb-0">
          {actions}
        </div>
      )}
    </div>
  );
};

/**
 * Mobile Metric Card Container
 * Handles 1-col on mobile, 2-col on small tablets, 4-col on desktop.
 */
export const MetricGrid: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => {
  return (
    <div className={`grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 ${className}`}>
      {children}
    </div>
  );
};

export interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'ok' | 'warn' | 'bad' | 'accent';
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'default',
  onClick,
}) => {
  const toneClasses = {
    default: 'bg-white border-slate-200 text-slate-900',
    ok: 'bg-white border-emerald-200/80 text-emerald-950',
    warn: 'bg-white border-amber-200/80 text-amber-950',
    bad: 'bg-white border-rose-200/80 text-rose-950',
    accent: 'bg-white border-blue-200/80 text-blue-950',
  }[tone];

  return (
    <div
      onClick={onClick}
      className={`p-3 sm:p-4 rounded-xl border shadow-xs transition-all ${toneClasses} ${
        onClick ? 'cursor-pointer hover:shadow-md hover:border-slate-300' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-1 mb-1">
        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
          {label}
        </span>
        {Icon && (
          <div className="p-1 rounded-md bg-slate-50 text-slate-600 shrink-0">
            <Icon className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
      <div className="text-base sm:text-xl font-bold font-mono tracking-tight tabular-nums truncate">
        {value}
      </div>
      {subtext && (
        <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 truncate">
          {subtext}
        </div>
      )}
    </div>
  );
};

/**
 * Mobile-First Responsive Search & Filter Bar
 */
export interface SearchFilterBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  filters,
  actions,
  className = '',
}) => {
  return (
    <div className={`crm-card p-2.5 sm:p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 no-print ${className}`}>
      {/* Search Input */}
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          style={{ paddingLeft: '2.25rem' }}
          className="crm-control !pl-9 text-xs w-full bg-white"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold p-1"
          >
            ×
          </button>
        )}
      </div>

      {/* Filter Tabs or Badges */}
      {filters && (
        <div className="flex items-center space-x-1 overflow-x-auto py-0.5 max-w-full no-scrollbar">
          {filters}
        </div>
      )}

      {/* Secondary Actions */}
      {actions && (
        <div className="flex items-center space-x-1.5 shrink-0 self-end sm:self-auto">
          {actions}
        </div>
      )}
    </div>
  );
};

/**
 * Responsive Table Wrapper
 * Adds horizontal scroll with indicator shadow, card view option, and mobile spacing.
 */
export const ResponsiveTableContainer: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  return (
    <div className={`crm-card overflow-hidden ${className}`}>
      <div className="overflow-x-auto scrollbar-thin">
        {children}
      </div>
    </div>
  );
};

/**
 * Responsive Modal Wrapper
 * Full-screen bottom sheet on mobile, centered modal on desktop.
 */
export interface ResponsiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
  actions?: React.ReactNode;
}

export const ResponsiveModal: React.FC<ResponsiveModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = '2xl',
  actions,
}) => {
  if (!isOpen) return null;

  const maxWidthClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
  }[maxWidth];

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex flex-col justify-end sm:justify-center items-center p-0 sm:p-4 overflow-y-auto">
      <div
        className={`bg-white w-full ${maxWidthClass} rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] sm:max-h-[88vh] animate-in fade-in slide-in-from-bottom-6 sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 overflow-hidden`}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden w-12 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 mb-1" />

        {/* Modal Header */}
        <div className="flex items-start justify-between px-4 sm:px-6 py-3.5 border-b border-slate-100 bg-white shrink-0">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-slate-900">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {children}
        </div>

        {/* Modal Footer */}
        {actions && (
          <div className="p-3 sm:p-4 px-4 sm:px-6 bg-slate-50 border-t border-slate-100 flex items-center justify-end space-x-2 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
};
