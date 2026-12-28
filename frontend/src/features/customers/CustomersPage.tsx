import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { PaginationBar } from '../../components/PaginationBar';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  FileCheck,
  ShieldAlert,
  CheckCircle2,
  Clock,
  CreditCard,
  Search,
  RefreshCw,
  X,
  Upload,
  ExternalLink,
  FileText,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { ChequesPdcTrackerModal } from '../cheques/ChequesPdcTrackerModal';
import { CustomerAccountModal } from './CustomerAccountModal';
import { ConfirmModal } from '../../components/ConfirmModal';

export const CustomersPage: React.FC = () => {
  const { toast } = useToast();
  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [customerDetail, setCustomerDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showChequesModal, setShowChequesModal] = useState(false);
  const [chequeCustomerId, setChequeCustomerId] = useState<string | undefined>(undefined);
  const [accountCustomerId, setAccountCustomerId] = useState<string | null>(null);

  // Document Rejection Modal state
  const [rejectDocId, setRejectDocId] = useState<string | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');
  const [complianceFilter, setComplianceFilter] = useState('ALL');

  useEffect(() => {
    fetchCustomers();
  }, []);

  const fetchCustomers = () => {
    setLoading(true);
    apiRequest('/customers')
      .then((res) => setCustomers(res.customers || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load customers');
      })
      .finally(() => setLoading(false));
  };

  const openCustomerCompliance = (cId: string) => {
    apiRequest(`/customers/${cId}`)
      .then((res) => {
        setCustomerDetail(res);
        setSelectedCustomer(res.customer);
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load customer compliance');
      });
  };

  const handleVerifyDoc = async (docId: string) => {
    try {
      await apiRequest(`/documents/${docId}/verify`, { method: 'POST' });
      toast.success('Document marked as verified and cleared!');
      openCustomerCompliance(selectedCustomer.id);
      fetchCustomers();
    } catch (err: any) {
      toast.error(err.message || 'Verification failed');
    }
  };

  const handleRejectDoc = (docId: string) => {
    setRejectDocId(docId);
    setShowRejectModal(true);
  };

  const confirmRejectDoc = async (reason?: string) => {
    if (!rejectDocId || !reason?.trim()) return;
    try {
      await apiRequest(`/documents/${rejectDocId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      toast.warning('Document marked as rejected');
      setShowRejectModal(false);
      setRejectDocId(null);
      openCustomerCompliance(selectedCustomer.id);
      fetchCustomers();
    } catch (err: any) {
      toast.error(err.message || 'Rejection failed');
    }
  };

  const handleFileUpload = async (documentType: string, file: File) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
    const fileExt = '.' + file.name.split('.').pop()?.toLowerCase();

    if (!allowedTypes.includes(file.type) && !allowedExtensions.includes(fileExt)) {
      toast.error('Invalid file format! Only PDF and Image files (.pdf, .jpg, .jpeg, .png, .webp) are allowed.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size exceeds the 10 MB limit!');
      return;
    }

    try {
      const fileKey = `docs/${selectedCustomer.id}/${documentType}_${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
      await apiRequest('/documents/upload', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          documentType,
          originalName: file.name,
          mimeType: file.type || (fileExt === '.pdf' ? 'application/pdf' : 'image/jpeg'),
          fileSize: file.size || 1024,
          fileKey,
        }),
      });
      toast.success(`${documentType.replace(/_/g, ' ')} uploaded successfully!`);
      openCustomerCompliance(selectedCustomer.id);
      fetchCustomers();
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload document');
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      (c.customerCode && c.customerCode.toLowerCase().includes(q)) ||
      (c.legalName && c.legalName.toLowerCase().includes(q)) ||
      (c.contactPerson && c.contactPerson.toLowerCase().includes(q)) ||
      (c.gstin && c.gstin.toLowerCase().includes(q)) ||
      (c.billingAddress && c.billingAddress.toLowerCase().includes(q));

    const matchCompliance =
      complianceFilter === 'ALL' ||
      (complianceFilter === 'VERIFIED' && c.isVerified) ||
      (complianceFilter === 'PENDING' && !c.isVerified);

    return matchQuery && matchCompliance;
  });

  const customersPagination = useClientPagination(filteredCustomers, 10);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Customer Onboarding & Mandatory Documents</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Rule D Policy: Enforce mandatory KYC documents (Aadhaar, PAN, GST, Cheque) based on business constitution.
          </p>
        </div>
        <div className="flex items-center space-x-2.5">
          <button
            onClick={fetchCustomers}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center justify-center transition-all shadow-sm"
            title="Refresh Customers"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
          <button
            onClick={() => {
              setChequeCustomerId(undefined);
              setShowChequesModal(true);
            }}
            className="crm-btn-dark"
          >
            <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
            <span>Security Cheques & PDCs Register</span>
          </button>
        </div>
      </div>

      {/* CRM Toolbar matching reference CRM */}
      <div className="crm-card p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer code, legal name, GSTIN, contact..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={complianceFilter}
            onChange={(e) => setComplianceFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer focus:bg-white focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">All Compliance Statuses</option>
            <option value="VERIFIED">Verified & Cleared</option>
            <option value="PENDING">Documents Pending</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-slate-500 pl-1">
          Showing <strong>{filteredCustomers.length}</strong> {filteredCustomers.length === 1 ? 'customer' : 'customers'}
        </div>
      </div>

      {/* Customer List Table */}
      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[850px] border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Customer Legal Name</th>
                <th className="py-3 px-4">Constitution</th>
                <th className="py-3 px-4">GSTIN / State</th>
                <th className="py-3 px-4">Contact Person</th>
                <th className="py-3 px-4">Document Compliance</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                    Loading customer accounts...
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    No customers found matching filters.
                  </td>
                </tr>
              ) : (
                customersPagination.paginatedItems.map((c) => (
                  <tr key={c.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-blue-700">{c.customerCode}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{c.legalName}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">{c.billingAddress}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="crm-tag crm-tag--muted">
                        {c.customerType}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono text-slate-900 font-bold">{c.gstin || 'Unregistered'}</div>
                      <div className="text-[11px] text-slate-500">{c.billingState} (Code {c.billingStateCode})</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{c.contactPerson}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{c.contactPhone}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {c.isVerified ? (
                        <span className="crm-tag crm-tag--ok">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Verified & Cleared</span>
                        </span>
                      ) : (
                        <span className="crm-tag crm-tag--warn">
                          <Clock className="w-3 h-3" />
                          <span>Pending ({c.verifiedDocs}/{c.totalDocs})</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setAccountCustomerId(c.id)}
                        className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 transition-colors cursor-pointer"
                        title="Open Centralized Customer Account (Company details, rented items, documents, invoices)"
                      >
                        Company Account
                      </button>
                      <button
                        onClick={() => {
                          setChequeCustomerId(c.id);
                          setShowChequesModal(true);
                        }}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                        title="View and record security cheques & PDCs for this client"
                      >
                        Cheques & PDCs
                      </button>
                      <button
                        onClick={() => openCustomerCompliance(c.id)}
                        className="crm-btn-primary py-1 px-2.5 text-xs"
                      >
                        Checklist & Verify
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={customersPagination.page}
          limit={customersPagination.limit}
          total={customersPagination.total}
          totalPages={customersPagination.totalPages}
          onPageChange={customersPagination.setPage}
          onLimitChange={customersPagination.setLimit}
        />
      </div>

      {/* Compliance & Document Verification Modal */}
      {selectedCustomer && customerDetail && (() => {
        const rawChecklist = customerDetail.checklist || customerDetail.policyRequirements || [];
        const checklist = rawChecklist.map((item: any) => {
          const type = item.documentType || item.type;
          const name = item.name || type.replace(/_/g, ' ');
          const description = item.description || '';
          const isMandatory = item.isMandatory !== false;

          const doc =
            item.uploadedDoc ||
            customerDetail.documents?.find((d: any) => d.documentType === type) ||
            customerDetail.customer?.documents?.find((d: any) => d.documentType === type) ||
            (item.docId ? { id: item.docId, verificationStatus: item.status } : null);

          const status = doc?.verificationStatus || (doc ? 'PENDING' : (item.status || 'MISSING'));
          const isUploaded = !!doc;
          const docId = doc?.id || item.docId;

          return {
            ...item,
            type,
            name,
            description,
            isMandatory,
            doc,
            status,
            isUploaded,
            docId,
          };
        });

        const totalRequired = checklist.length;
        const verifiedCount = checklist.filter((i: any) => i.status === 'VERIFIED').length;
        const progressPercent = totalRequired > 0 ? Math.round((verifiedCount / totalRequired) * 100) : 0;
        const isComplete = totalRequired > 0 && verifiedCount === totalRequired;

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
              {/* Header */}
              <div className="flex justify-between items-start p-5 border-b border-slate-100 bg-slate-50/60">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                      {selectedCustomer.customerCode}
                    </span>
                    <h3 className="font-extrabold text-base text-slate-900">{selectedCustomer.legalName}</h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    Constitution: <strong className="text-slate-700">{selectedCustomer.customerType}</strong>
                    {selectedCustomer.gstin && (
                      <> • GSTIN: <strong className="text-slate-700 font-mono">{selectedCustomer.gstin}</strong></>
                    )}
                    {selectedCustomer.contactPerson && (
                      <> • Contact: <span className="text-slate-700">{selectedCustomer.contactPerson} ({selectedCustomer.contactPhone})</span></>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setSelectedCustomer(null);
                    setCustomerDetail(null);
                  }}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 overflow-y-auto space-y-5">
                {/* Rule D Compliance Summary Banner */}
                <div
                  className={`p-4 rounded-xl border flex items-start space-x-3 ${
                    isComplete
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50/80 border-rose-200 text-rose-900'
                  }`}
                >
                  {isComplete ? (
                    <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider">
                        {isComplete ? 'Rule D Compliance: Fully Verified & Cleared' : 'Rule D Compliance: Deals Blocked'}
                      </span>
                      <span className="text-xs font-mono font-bold">
                        {verifiedCount}/{totalRequired} Verified ({progressPercent}%)
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed opacity-90">
                      {isComplete
                        ? 'All mandatory statutory documents have been uploaded and verified. Rental quotations and delivery challans can be issued without restriction.'
                        : 'Rule D mandatory policy mandates verification of all statutory KYC documents before rental fulfillment or delivery challans can be created.'}
                    </p>
                    {/* Progress Bar */}
                    <div className="w-full bg-black/10 rounded-full h-1.5 mt-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isComplete ? 'bg-emerald-600' : 'bg-rose-600'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Required Documents Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Required Documents Checklist ({checklist.length})
                    </h4>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Formats: PDF, JPG, PNG (Max 10MB)
                    </span>
                  </div>

                  <div className="space-y-3">
                    {checklist.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400 border border-dashed rounded-xl">
                        No statutory document requirements defined for this constitution.
                      </div>
                    ) : (
                      checklist.map((item: any) => {
                        const doc = item.doc;
                        const status = item.status;
                        const isVerified = status === 'VERIFIED';
                        const isRejected = status === 'REJECTED';
                        const isPending = status === 'PENDING';

                        return (
                          <div
                            key={item.type}
                            className={`p-4 rounded-xl border transition-all ${
                              isVerified
                                ? 'bg-emerald-50/30 border-emerald-200'
                                : isRejected
                                ? 'bg-rose-50/20 border-rose-200'
                                : isPending
                                ? 'bg-amber-50/20 border-amber-200'
                                : 'bg-white border-slate-200 hover:border-blue-300'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              {/* Left Info */}
                              <div className="space-y-1.5 flex-1 min-w-0">
                                <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                  <span className="font-bold text-xs text-slate-900">{item.name}</span>
                                  {item.isMandatory && (
                                    <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 uppercase tracking-wider">
                                      Rule D Mandatory
                                    </span>
                                  )}
                                  <span
                                    className={`inline-flex items-center space-x-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                                      isVerified
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : isRejected
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : isPending
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {isVerified && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                                    {isPending && <Clock className="w-3 h-3 text-amber-600" />}
                                    {isRejected && <AlertCircle className="w-3 h-3 text-rose-600" />}
                                    <span>
                                      {isVerified
                                        ? 'Verified & Cleared'
                                        : isPending
                                        ? 'Pending Verification'
                                        : isRejected
                                        ? 'Rejected'
                                        : 'Not Uploaded'}
                                    </span>
                                  </span>
                                </div>

                                {item.description && (
                                  <p className="text-[11px] text-slate-500 leading-relaxed">{item.description}</p>
                                )}

                                {/* Uploaded File Details */}
                                {doc && (
                                  <div className="flex items-center space-x-2 text-[11px] text-slate-600 bg-white/80 border border-slate-200/80 px-2.5 py-1.5 rounded-lg w-fit mt-1">
                                    <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                    <span className="font-medium text-slate-800 truncate max-w-xs" title={doc.originalName}>
                                      {doc.originalName}
                                    </span>
                                    {doc.fileSize && (
                                      <span className="text-slate-400">
                                        ({(doc.fileSize / (1024 * 1024)).toFixed(2)} MB)
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* Rejection alert */}
                                {isRejected && doc?.rejectionReason && (
                                  <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 mt-1">
                                    <strong>Rejection Reason:</strong> {doc.rejectionReason}
                                  </div>
                                )}
                              </div>

                              {/* Right Actions */}
                              <div className="flex items-center space-x-2 shrink-0 self-start sm:self-center">
                                {/* If already uploaded and pending: show Verify & Reject buttons */}
                                {doc && isPending && (
                                  <>
                                    <button
                                      onClick={() => handleVerifyDoc(doc.id)}
                                      className="px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                                      title="Mark document as verified and cleared"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Verify</span>
                                    </button>
                                    <button
                                      onClick={() => handleRejectDoc(doc.id)}
                                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                                      title="Reject with feedback"
                                    >
                                      <span>Reject</span>
                                    </button>
                                  </>
                                )}

                                {/* If rejected: can Re-verify or Re-upload */}
                                {doc && isRejected && (
                                  <button
                                    onClick={() => handleVerifyDoc(doc.id)}
                                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                                    title="Override and mark verified"
                                  >
                                    Re-verify
                                  </button>
                                )}

                                {/* Upload button (for missing, rejected, or re-upload) */}
                                <label
                                  style={!doc ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center space-x-1.5 cursor-pointer transition-opacity shadow-xs ${
                                    !doc
                                      ? 'text-white hover:opacity-90'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                                  }`}
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{doc ? 'Re-upload' : 'Upload'}</span>
                                  <input
                                    type="file"
                                    className="hidden"
                                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleFileUpload(item.type, file);
                                    }}
                                  />
                                </label>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex justify-between items-center p-4 border-t border-slate-100 bg-slate-50/50">
                <span className="text-[11px] text-slate-500 font-medium">
                  Rule D: Mandatory KYC Compliance Isolation
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomer(null);
                    setCustomerDetail(null);
                  }}
                  className="crm-btn-ghost px-4 py-1.5 text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Security Cheques Modal */}
      {showChequesModal && (
        <ChequesPdcTrackerModal
          isOpen={showChequesModal}
          onClose={() => setShowChequesModal(false)}
          defaultCustomerId={chequeCustomerId}
        />
      )}

      {/* Centralized Customer Company Account Modal */}
      {accountCustomerId && (
        <CustomerAccountModal
          isOpen={Boolean(accountCustomerId)}
          onClose={() => setAccountCustomerId(null)}
          customerId={accountCustomerId}
        />
      )}

      {/* Document Rejection Confirmation Modal */}
      {showRejectModal && (
        <ConfirmModal
          isOpen={showRejectModal}
          title="Reject Compliance Document"
          message="Please specify the reason for document rejection. The customer will be requested to provide a corrected copy."
          confirmLabel="Reject Document"
          variant="danger"
          showInput={true}
          inputPlaceholder="e.g. Unclear signature / Blur image / Expired document"
          inputRequired={true}
          onConfirm={confirmRejectDoc}
          onCancel={() => {
            setShowRejectModal(false);
            setRejectDocId(null);
          }}
        />
      )}
    </div>
  );
};
