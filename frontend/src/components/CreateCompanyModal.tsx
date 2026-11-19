import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import {
  Building2,
  Package,
  Layers,
  FileCheck,
  CheckCircle2,
  X,
  Sparkles,
  MapPin,
  Phone,
  Mail,
  Receipt,
  FileText,
} from 'lucide-react';

interface CreateCompanyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateCompanyModal: React.FC<CreateCompanyModalProps> = ({ isOpen, onClose }) => {
  const toast = useToast();
  const { switchCompany, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    legalName: '',
    tradeName: '',
    code: '',
    gstin: '',
    phone: '',
    email: '',
    website: '',
    addressLine1: '',
    addressLine2: '',
    city: 'Pune',
    state: 'Maharashtra',
    stateCode: '27',
    pincode: '411057',
    invoicePrefix: 'BS',
    dcPrefix: 'DC',
    copyCatalog: true,
  });

  const createCompanyMutation = useMutation({
    mutationFn: (payload: any) => api.post('/companies', payload),
    onSuccess: async (res: any) => {
      toast.success(res?.message || 'New company registered successfully!');
      await refreshUser();
      if (res?.company?.id) {
        switchCompany(res.company.id);
      }
      queryClient.invalidateQueries();
      onClose();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to create new company.');
    },
  });

  if (!isOpen) return null;

  const handleLegalNameChange = (val: string) => {
    // Automatically suggest code & invoice prefix from legal name initials
    const cleaned = val.trim();
    let suggestedCode = '';
    if (cleaned) {
      const words = cleaned.split(/\s+/);
      suggestedCode = words
        .map((w) => w[0]?.toUpperCase())
        .join('')
        .slice(0, 5);
    }
    setFormData((prev) => ({
      ...prev,
      legalName: val,
      tradeName: prev.tradeName || val,
      code: prev.code ? prev.code : suggestedCode,
      invoicePrefix: prev.invoicePrefix ? prev.invoicePrefix : (suggestedCode || 'BS'),
      dcPrefix: prev.dcPrefix ? prev.dcPrefix : 'DC',
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.legalName.trim() || !formData.code.trim()) {
      toast.error('Legal name and Company code are required.');
      return;
    }
    createCompanyMutation.mutate(formData);
  };

  return (
    <div className="crm-modal__root">
      <div className="crm-modal__backdrop" onClick={onClose} />
      <div className="crm-modal__panel max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="crm-modal__head bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-4 shrink-0 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 text-blue-300 flex items-center justify-center font-bold shadow-xs">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight flex items-center space-x-2">
                <span>Create New Company & Enterprise Workspace</span>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Multi-Company
                </span>
              </h3>
              <p className="text-xs text-blue-200/80">
                Instantly provisions clean scaffolding inventory ledger, yard, KYC policies & admin role
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="crm-modal__body space-y-4 p-5 overflow-y-auto flex-1">
          {/* Quick Notice Banner */}
          <div className="p-3 bg-blue-50/80 border border-blue-200/70 rounded-xl text-xs text-blue-900 flex items-start space-x-2.5">
            <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Ring-Fenced Enterprise Architecture:</strong> Creating a new company sets up an isolated ledger for deals, dispatches, challans, GST invoices, and stock inventory. You will be automatically switched to this company as Administrator upon creation.
            </div>
          </div>

          {/* Section 1: Company Profile & Identification */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5 border-b border-slate-100 pb-1.5">
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span>1. Corporate Identity & GST Profile</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="crm-label">Company Legal Name *</label>
                <input
                  type="text"
                  required
                  value={formData.legalName}
                  onChange={(e) => handleLegalNameChange(e.target.value)}
                  placeholder="e.g. Apex Scaffolding Solutions Pvt Ltd"
                  className="crm-control text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="crm-label">Company Code *</label>
                <input
                  type="text"
                  required
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. APEX"
                  className="crm-control text-xs font-mono uppercase font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="crm-label">Trade / Brand Name</label>
                <input
                  type="text"
                  value={formData.tradeName}
                  onChange={(e) => setFormData({ ...formData, tradeName: e.target.value })}
                  placeholder="e.g. Apex Scaffolding Rentals"
                  className="crm-control text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="crm-label">GSTIN (Optional)</label>
                <input
                  type="text"
                  value={formData.gstin}
                  onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                  placeholder="e.g. 27AABCB1234F1Z1"
                  className="crm-control text-xs font-mono uppercase"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Contact Details */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5 border-b border-slate-100 pb-1.5">
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              <span>2. Official Contact & Location</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="crm-label">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="e.g. +91 9822001122"
                  className="crm-control text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="crm-label">Email Address *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="e.g. contact@apexscaffolding.com"
                  className="crm-control text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="crm-label">Primary Yard / Office Address *</label>
              <input
                type="text"
                required
                value={formData.addressLine1}
                onChange={(e) => setFormData({ ...formData, addressLine1: e.target.value })}
                placeholder="e.g. Plot No. 42, Hinjewadi Industrial Zone, Phase 2"
                className="crm-control text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="crm-label">City *</label>
                <input
                  type="text"
                  required
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="crm-control text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="crm-label">State *</label>
                <input
                  type="text"
                  required
                  value={formData.state}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  className="crm-control text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="crm-label">Pincode *</label>
                <input
                  type="text"
                  required
                  value={formData.pincode}
                  onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  className="crm-control text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Document Prefixes & Starter Inventory */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5 border-b border-slate-100 pb-1.5">
              <Receipt className="w-3.5 h-3.5 text-amber-600" />
              <span>3. Document Prefixes & Stock Initialization</span>
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="crm-label">Tax Invoice Prefix</label>
                <input
                  type="text"
                  required
                  value={formData.invoicePrefix}
                  onChange={(e) => setFormData({ ...formData, invoicePrefix: e.target.value.toUpperCase() })}
                  placeholder="e.g. APEX or BS"
                  className="crm-control text-xs font-mono uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="crm-label">Delivery Challan Prefix</label>
                <input
                  type="text"
                  required
                  value={formData.dcPrefix}
                  onChange={(e) => setFormData({ ...formData, dcPrefix: e.target.value.toUpperCase() })}
                  placeholder="e.g. DC"
                  className="crm-control text-xs font-mono uppercase"
                />
              </div>
            </div>

            {/* Catalog Checkbox */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <label className="flex items-start space-x-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formData.copyCatalog}
                  onChange={(e) => setFormData({ ...formData, copyCatalog: e.target.checked })}
                  className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-900 block">
                    Pre-populate Standard 57 Scaffolding Materials Catalog
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Automatically loads H-Frames, Cuplock Verticals/Horizontals, Base Jacks, Bracings, and Couplers with zero opening stock ready for receiving yard inventory.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="crm-modal__foot pt-4 border-t border-slate-100 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="crm-btn-ghost text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createCompanyMutation.isPending}
              className="crm-btn-primary text-xs inline-flex items-center space-x-2 py-2 px-4 shadow-sm"
            >
              <Building2 className="w-4 h-4" />
              <span>
                {createCompanyMutation.isPending ? 'Provisioning Workspace...' : 'Create & Switch to Company'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
