import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  FileText,
  Truck,
  Receipt,
  Save,
  RotateCcw,
  CheckCircle2,
  Shield,
  Building,
  Info,
  Landmark,
  CreditCard,
  QrCode,
  MapPin,
  Check,
} from 'lucide-react';

const DEFAULT_DC_TERMS = `1. If any scaffolding material is found damaged/scrap/lost, client has to pay replacement value.
2. Material should not be shifted from one site to another without permission.
3. Transportation (both side), loading, unloading, and installation in client scope.`;

const DEFAULT_INVOICE_TERMS = `1. Payment must be cleared within 7 days of invoice issuance.
2. Please quote Invoice Number and Deal Number in bank payment advice / UTR remarks.
3. Overdue payments beyond credit period attract interest @ 18% per annum.
4. Material rental billing continues until physical inward gate-in verification is completed.`;

export const TermsAndConditionsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'CHALLAN' | 'INVOICE' | 'BANK'>('CHALLAN');

  // Load current company data
  const { data: companyData, isLoading } = useQuery({
    queryKey: ['company-terms', user?.currentCompany?.id],
    queryFn: () => api.get('/companies/current'),
  });

  const [dcTerms, setDcTerms] = useState(DEFAULT_DC_TERMS);
  const [invoiceTerms, setInvoiceTerms] = useState(DEFAULT_INVOICE_TERMS);

  // Bank Details State
  const [bankDetails, setBankDetails] = useState({
    bankName: 'HDFC Bank Ltd',
    bankBranch: 'Wakad, Pune',
    bankAccountName: 'Buildrich Scaffolding Pvt Ltd',
    bankAccountNumber: '50200084920194',
    bankIfscCode: 'HDFC0001802',
    bankUpiId: 'buildrich@hdfcbank',
  });

  // Sync state when data is loaded
  useEffect(() => {
    if (companyData?.company) {
      const c = companyData.company;
      if (c.termsAndConditions) {
        setDcTerms(c.termsAndConditions);
      }
      const storedInvTerms = localStorage.getItem(`invoice_terms_${c.id}`);
      if (storedInvTerms) {
        setInvoiceTerms(storedInvTerms);
      }

      setBankDetails({
        bankName: c.bankName || 'HDFC Bank Ltd',
        bankBranch: c.bankBranch || 'Wakad, Pune',
        bankAccountName: c.bankAccountName || c.legalName || 'Buildrich Scaffolding Pvt Ltd',
        bankAccountNumber: c.bankAccountNumber || '50200084920194',
        bankIfscCode: c.bankIfscCode || 'HDFC0001802',
        bankUpiId: c.bankUpiId || 'buildrich@hdfcbank',
      });
    }
  }, [companyData]);

  // Save Mutation
  const updateSettingsMutation = useMutation({
    mutationFn: (payload: any) => api.put('/companies/current', payload),
    onSuccess: async () => {
      if (user?.currentCompany?.id) {
        localStorage.setItem(`invoice_terms_${user.currentCompany.id}`, invoiceTerms);
      }
      queryClient.invalidateQueries({ queryKey: ['company-terms'] });
      queryClient.invalidateQueries({ queryKey: ['delivery-challans'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      await refreshUser();
      toast.success('Settings saved successfully! Updated in Delivery Challans, Invoices & Bank details.');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save settings.');
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettingsMutation.mutate({
      termsAndConditions: dcTerms,
      bankName: bankDetails.bankName,
      bankBranch: bankDetails.bankBranch,
      bankAccountName: bankDetails.bankAccountName,
      bankAccountNumber: bankDetails.bankAccountNumber,
      bankIfscCode: bankDetails.bankIfscCode,
      bankUpiId: bankDetails.bankUpiId,
    });
  };

  const handleResetDefaults = () => {
    if (activeTab === 'CHALLAN') {
      setDcTerms(DEFAULT_DC_TERMS);
      toast.info('Delivery Challan terms reset to standard format.');
    } else if (activeTab === 'INVOICE') {
      setInvoiceTerms(DEFAULT_INVOICE_TERMS);
      toast.info('Invoice terms reset to standard format.');
    } else {
      setBankDetails({
        bankName: 'HDFC Bank Ltd',
        bankBranch: 'Wakad, Pune',
        bankAccountName: user?.currentCompany?.legalName || 'Buildrich Scaffolding Pvt Ltd',
        bankAccountNumber: '50200084920194',
        bankIfscCode: 'HDFC0001802',
        bankUpiId: 'buildrich@hdfcbank',
      });
      toast.info('Bank details reset to default template.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Terms, Conditions & Bank Details
              </h1>
              <p className="text-xs text-slate-500">
                Admin Control: Customize legal terms, return conditions, and official company bank account details for Challans & Invoices
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="crm-btn-ghost text-xs text-slate-600 border border-slate-200 hover:bg-slate-50 inline-flex items-center space-x-1.5 py-2 px-3"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Default</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={updateSettingsMutation.isPending}
            className="crm-btn-primary text-xs inline-flex items-center space-x-1.5 py-2 px-4 shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{updateSettingsMutation.isPending ? 'Saving...' : 'Save All Changes'}</span>
          </button>
        </div>
      </div>

      {/* Active Company Banner */}
      <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-xs">
            <Building className="w-4 h-4" />
          </div>
          <div className="text-xs">
            <span className="font-semibold text-slate-800">Active Company Workspace: </span>
            <strong className="text-blue-700">{user?.currentCompany?.legalName}</strong> ({user?.currentCompany?.code})
          </div>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
          Admin Config
        </span>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center space-x-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('CHALLAN')}
          className={`pb-2.5 px-4 text-xs font-bold inline-flex items-center space-x-2 border-b-2 transition-all ${
            activeTab === 'CHALLAN'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Delivery Challan Terms</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('INVOICE')}
          className={`pb-2.5 px-4 text-xs font-bold inline-flex items-center space-x-2 border-b-2 transition-all ${
            activeTab === 'INVOICE'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Invoice Payment Terms</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('BANK')}
          className={`pb-2.5 px-4 text-xs font-bold inline-flex items-center space-x-2 border-b-2 transition-all ${
            activeTab === 'BANK'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Landmark className="w-4 h-4" />
          <span>Company Bank Account Details</span>
        </button>
      </div>

      {/* Editor & Live Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Form / Editor */}
        <div className="crm-card p-5 space-y-4">
          {activeTab === 'BANK' ? (
            /* Bank Account Details Form */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Bank Account & UPI Details</h3>
                  <p className="text-[11px] text-slate-500">
                    Printed on GST tax invoices and WhatsApp payment reminders sent to clients
                  </p>
                </div>
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="crm-label">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={bankDetails.bankName}
                    onChange={(e) => setBankDetails({ ...bankDetails, bankName: e.target.value })}
                    placeholder="e.g. HDFC Bank Ltd, ICICI Bank, State Bank of India"
                    className="crm-control text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="crm-label">Branch & City *</label>
                  <input
                    type="text"
                    required
                    value={bankDetails.bankBranch}
                    onChange={(e) => setBankDetails({ ...bankDetails, bankBranch: e.target.value })}
                    placeholder="e.g. Wakad Branch, Pune"
                    className="crm-control text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="crm-label">Beneficiary Account Name *</label>
                  <input
                    type="text"
                    required
                    value={bankDetails.bankAccountName}
                    onChange={(e) => setBankDetails({ ...bankDetails, bankAccountName: e.target.value })}
                    placeholder="e.g. BUILDRICH SCAFFOLDING PVT LTD"
                    className="crm-control text-xs font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="crm-label">Account Number *</label>
                    <input
                      type="text"
                      required
                      value={bankDetails.bankAccountNumber}
                      onChange={(e) =>
                        setBankDetails({ ...bankDetails, bankAccountNumber: e.target.value.trim() })
                      }
                      placeholder="e.g. 50200084920194"
                      className="crm-control text-xs font-mono font-bold tracking-wider"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="crm-label">IFSC Code (RTGS / NEFT) *</label>
                    <input
                      type="text"
                      required
                      value={bankDetails.bankIfscCode}
                      onChange={(e) =>
                        setBankDetails({ ...bankDetails, bankIfscCode: e.target.value.toUpperCase().trim() })
                      }
                      placeholder="e.g. HDFC0001802"
                      className="crm-control text-xs font-mono uppercase font-bold"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="crm-label">Company UPI VPA / QR ID</label>
                  <input
                    type="text"
                    value={bankDetails.bankUpiId}
                    onChange={(e) => setBankDetails({ ...bankDetails, bankUpiId: e.target.value.trim() })}
                    placeholder="e.g. buildrich@hdfcbank"
                    className="crm-control text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Terms Textarea */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    {activeTab === 'CHALLAN' ? 'Delivery Challan Terms Editor' : 'Invoice Payment Terms Editor'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {activeTab === 'CHALLAN'
                      ? 'Printed at the bottom-left of every Outward Delivery Challan slip'
                      : 'Printed on all monthly draft and final GST tax invoices'}
                  </p>
                </div>
                <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-1 rounded">
                  Line-by-line format
                </span>
              </div>

              <div className="space-y-1.5">
                <textarea
                  rows={9}
                  value={activeTab === 'CHALLAN' ? dcTerms : invoiceTerms}
                  onChange={(e) =>
                    activeTab === 'CHALLAN' ? setDcTerms(e.target.value) : setInvoiceTerms(e.target.value)
                  }
                  placeholder="Enter numbered terms and conditions (one per line)..."
                  className="crm-control font-mono text-xs leading-relaxed p-3"
                />
                <p className="text-[11px] text-slate-400">
                  Tip: You can use numbered lines (e.g. 1., 2., 3.) or bullet points. Each line formats clearly on print sheets.
                </p>
              </div>
            </div>
          )}

          <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl flex items-start space-x-2 text-xs text-blue-800">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed text-[11px]">
              {activeTab === 'BANK' ? (
                <>
                  <strong>Clear Payment Routing:</strong> Clients require accurate IFSC, Beneficiary name, and account numbers for RTGS/NEFT clearance. This information updates on all printed invoices and WhatsApp reminders instantly.
                </>
              ) : activeTab === 'CHALLAN' ? (
                <>
                  <strong>Legal protection:</strong> These terms govern client liability for damaged, missing, or unreturned scaffolding pipes, frames, and couplers during outward transit and on-site custody.
                </>
              ) : (
                <>
                  <strong>Commercial compliance:</strong> Stated payment terms protect recovery timelines, banking details clarification, and monthly billing interest clauses.
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live Document Preview */}
        <div className="crm-card p-5 space-y-4 bg-slate-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              <h3 className="font-bold text-sm text-slate-900">Live Document Preview</h3>
            </div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Exact Print Representation</span>
          </div>

          {activeTab === 'CHALLAN' ? (
            /* Delivery Challan Preview */
            <div className="bg-white border-2 border-slate-900 p-4 rounded text-xs space-y-3 shadow-xs">
              <div className="border-b border-slate-200 pb-2 flex justify-between items-center text-[10px] text-slate-400">
                <span>[Delivery Challan Slip - Footer Section]</span>
                <span className="font-mono">DC/001/2026-27</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-[9px] leading-tight pt-1">
                <div>
                  <h4 className="font-bold underline mb-1">TERMS & CONDITIONS:</h4>
                  <div className="text-slate-700 whitespace-pre-line font-sans space-y-0.5">
                    {dcTerms || 'No terms specified.'}
                  </div>
                </div>
                <div className="text-center flex flex-col justify-center items-center p-2 border border-dashed border-red-300 bg-red-50/50 rounded">
                  <span className="font-black text-xs text-red-700 tracking-wider">RETURNABLE MATERIAL</span>
                  <span className="font-bold text-[10px] text-red-600">NOT FOR SALES</span>
                  <span className="text-[8px] text-slate-600">DO NOT MODIFY OUR MATERIAL</span>
                </div>
              </div>

              <div className="border-t-2 border-slate-900 pt-2 grid grid-cols-2 text-[9px]">
                <div className="space-y-2">
                  <div>Name of Receiver: ____________________</div>
                  <div>Receiver Sign: ________ Customer Seal: ______</div>
                </div>
                <div className="text-right">
                  <div className="font-bold uppercase">
                    FOR {user?.currentCompany?.legalName?.toUpperCase() || 'BUILDRICH SCAFFOLDING'}
                  </div>
                  <div className="mt-4">Authorised Signatory</div>
                </div>
              </div>
            </div>
          ) : (
            /* Invoice & Bank Preview */
            <div className="bg-white border-2 border-slate-900 p-4 rounded text-xs space-y-3 shadow-xs">
              <div className="border-b border-slate-200 pb-2 flex justify-between items-center text-[10px] text-slate-400">
                <span>[GST Tax Invoice - Bank Details & Terms Section]</span>
                <span className="font-mono">BS/26-27/0001</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-[9px] leading-tight pt-1">
                <div className="space-y-1">
                  <h4 className="font-bold underline mb-0.5">TERMS OF PAYMENT:</h4>
                  <div className="text-slate-700 whitespace-pre-line font-sans space-y-0.5">
                    {invoiceTerms || 'No invoice terms specified.'}
                  </div>
                </div>
                <div className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1 text-[8.5px]">
                  <div className="font-bold text-slate-800 uppercase flex items-center space-x-1">
                    <Landmark className="w-3 h-3 text-blue-600" />
                    <span>Bank Payment Advice:</span>
                  </div>
                  <div>
                    <strong>Bank:</strong> {bankDetails.bankName} | {bankDetails.bankBranch}
                  </div>
                  <div>
                    <strong>A/C Name:</strong> {bankDetails.bankAccountName}
                  </div>
                  <div>
                    <strong>A/C No:</strong> <span className="font-mono font-bold">{bankDetails.bankAccountNumber}</span>
                  </div>
                  <div>
                    <strong>IFSC Code:</strong> <span className="font-mono font-bold uppercase">{bankDetails.bankIfscCode}</span>
                  </div>
                  {bankDetails.bankUpiId && (
                    <div>
                      <strong>UPI ID:</strong> <span className="font-mono text-blue-600">{bankDetails.bankUpiId}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t-2 border-slate-900 pt-2 flex justify-between text-[9px]">
                <div>Receiver Signatory: ___________________</div>
                <div className="text-right">
                  <div className="font-bold uppercase">
                    FOR {user?.currentCompany?.legalName?.toUpperCase() || 'BUILDRICH SCAFFOLDING'}
                  </div>
                  <div className="mt-4">Authorised Signatory</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
