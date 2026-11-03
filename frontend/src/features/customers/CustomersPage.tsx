import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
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
} from 'lucide-react';
import { ChequesPdcTrackerModal } from '../cheques/ChequesPdcTrackerModal';
import { ConfirmModal } from '../../components/ConfirmModal';

export const CustomersPage: React.FC = () => {
  const { toast } = useToast();
  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [customerDetail, setCustomerDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showChequesModal, setShowChequesModal] = useState(false);
  const [chequeCustomerId, setChequeCustomerId] = useState<string | undefined>(undefined);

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
                filteredCustomers.map((c) => (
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
      </div>

      {/* Compliance & Document Verification Modal */}
      {selectedCustomer && customerDetail && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">{selectedCustomer.legalName}</h3>
                <p className="text-xs text-slate-500">
                  Type: {selectedCustomer.customerType} • GSTIN: {selectedCustomer.gstin || 'N/A'}
                </p>
              </div>
              <button
                onClick={() => setSelectedCustomer(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-5 space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50/80">
                <span className="text-xs font-bold text-slate-700">Rule D Compliance Status:</span>
                {customerDetail.isComplianceComplete ? (
                  <span className="text-xs font-bold text-emerald-700 flex items-center space-x-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>All Mandatory Documents Verified (Deal Approval Permitted)</span>
                  </span>
                ) : (
                  <span className="text-xs font-bold text-rose-600 flex items-center space-x-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Deals Blocked (Missing / Unverified Mandatory Documents)</span>
                  </span>
                )}
              </div>

              <div className="space-y-3">
                <h4 className="crm-section-title">Required Documents Checklist</h4>
                <div className="space-y-2.5">
                  {customerDetail.policyRequirements?.map((req: any) => {
                    const doc = customerDetail.documents?.find((d: any) => d.documentType === req.type);

                    return (
                      <div
                        key={req.type}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between shadow-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-xs text-slate-900">{req.name}</span>
                            {req.isMandatory && (
                              <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                Mandatory
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {doc ? (
                              <span className="flex items-center space-x-1.5 mt-0.5">
                                <span>File: {doc.originalName}</span>
                                <span className="text-slate-300">•</span>
                                <span
                                  className={`crm-tag ${
                                    doc.status === 'VERIFIED'
                                      ? 'crm-tag--ok'
                                      : doc.status === 'REJECTED'
                                      ? 'crm-tag--bad'
                                      : 'crm-tag--warn'
                                  }`}
                                >
                                  {doc.status}
                                </span>
                              </span>
                            ) : (
                              <span className="text-rose-500 font-semibold italic">Not Uploaded</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          {doc ? (
                            <>
                              {doc.status !== 'VERIFIED' && (
                                <button
                                  onClick={() => handleVerifyDoc(doc.id)}
                                  className="px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-colors"
                                >
                                  Verify
                                </button>
                              )}
                              {doc.status !== 'REJECTED' && (
                                <button
                                  onClick={() => handleRejectDoc(doc.id)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors"
                                >
                                  Reject
                                </button>
                              )}
                            </>
                          ) : (
                            <label className="crm-btn-ghost cursor-pointer text-xs">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload</span>
                              <input
                                type="file"
                                className="hidden"
                                accept=".pdf,.png,.jpg,.jpeg"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleFileUpload(req.type, file);
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="crm-btn-ghost"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Security Cheques Modal */}
      {showChequesModal && (
        <ChequesPdcTrackerModal
          isOpen={showChequesModal}
          onClose={() => setShowChequesModal(false)}
          defaultCustomerId={chequeCustomerId}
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
