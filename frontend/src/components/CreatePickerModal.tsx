import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Users,
  Building2,
  Truck,
  ArrowDownLeft,
  CreditCard,
  Layers,
  FileText,
  UserCog,
  ChevronRight,
  X,
  PlusCircle,
} from 'lucide-react';

interface CreatePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CreateOption {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  iconBg: string;
  route: string;
  roles: Array<'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS'>;
}

export const CreatePickerModal: React.FC<CreatePickerModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const allOptions: CreateOption[] = [
    {
      id: 'lead',
      label: 'New Customer Lead',
      description: 'Capture client enquiry & check live yard stock',
      icon: Users,
      iconColor: 'text-blue-600',
      iconBg: 'bg-blue-50 border-blue-200',
      route: '/leads?create=1',
      roles: ['ADMIN', 'RENTAL_LEAD'],
    },
    {
      id: 'quotation',
      label: 'Quotations & Rates',
      description: 'Prepare monthly/daily rental proposal with transport',
      icon: FileText,
      iconColor: 'text-indigo-600',
      iconBg: 'bg-indigo-50 border-indigo-200',
      route: '/leads?quotation=1',
      roles: ['ADMIN', 'RENTAL_LEAD'],
    },
    {
      id: 'delivery-challan',
      label: 'Outward Delivery Challan (DC)',
      description: 'Dispatch scaffolding materials from yard to project site',
      icon: Truck,
      iconColor: 'text-emerald-600',
      iconBg: 'bg-emerald-50 border-emerald-200',
      route: '/delivery-challans?create=1',
      roles: ['ADMIN', 'STORE'],
    },
    {
      id: 'inward-challan',
      label: 'Inward Return Gate-In (IN)',
      description: 'Gate-in returned materials & conduct damage inspection',
      icon: ArrowDownLeft,
      iconColor: 'text-purple-600',
      iconBg: 'bg-purple-50 border-purple-200',
      route: '/inward-challans?create=1',
      roles: ['ADMIN', 'STORE'],
    },
    {
      id: 'payment',
      label: 'Record Payment Receipt',
      description: 'Log advance deposit, rental payment or bank transfer',
      icon: CreditCard,
      iconColor: 'text-amber-600',
      iconBg: 'bg-amber-50 border-amber-200',
      route: '/payments?create=1',
      roles: ['ADMIN', 'ACCOUNTS'],
    },
    {
      id: 'supplier',
      label: 'Register Sourcing Vendor',
      description: 'Onboard vendor & inward supplier scaffolding (Rule B)',
      icon: Layers,
      iconColor: 'text-orange-600',
      iconBg: 'bg-orange-50 border-orange-200',
      route: '/suppliers?create=1',
      roles: ['ADMIN', 'STORE'],
    },
    {
      id: 'user',
      label: 'Onboard Team Member',
      description: 'Add user to department (Rental Lead, Store, Accounts)',
      icon: UserCog,
      iconColor: 'text-rose-600',
      iconBg: 'bg-rose-50 border-rose-200',
      route: '/users?create=1',
      roles: ['ADMIN'],
    },
  ];

  const userRole = user?.role || 'ADMIN';
  const availableOptions = allOptions.filter((opt) => opt.roles.includes(userRole as any));

  const handleSelect = (route: string) => {
    onClose();
    navigate(route);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-picker-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between py-3.5 px-5 border-b border-slate-200/80 bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
              <PlusCircle className="w-4 h-4" />
            </div>
            <div>
              <h2 id="create-picker-title" className="text-sm font-semibold text-slate-900">
                Create new record
              </h2>
              <p className="text-xs text-slate-500">Choose a record type to get started</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Options List */}
        <div className="p-3.5 space-y-1.5 max-h-[65vh] overflow-y-auto">
          {availableOptions.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelect(opt.route)}
                className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50/80 transition-all flex items-center justify-between group cursor-pointer bg-white"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg border border-slate-200/60 bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 group-hover:text-slate-950 transition-colors">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{opt.description}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="py-2.5 px-5 border-t border-slate-200/70 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500">
          <span>Role permissions applied</span>
          <span className="font-mono text-[11px]">
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 shadow-2xs">Esc</kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
};

