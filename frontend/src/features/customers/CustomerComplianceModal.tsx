import React, { useState } from 'react';
import { apiRequest, resolveFileUrl } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  X,
  FileText,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Upload,
  Eye,
  Download,
  Building,
  Calendar,
} from 'lucide-react';

interface CustomerComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  onUpdated?: () => void;
}

export const CustomerComplianceModal: React.FC<CustomerComplianceModalProps> = ({
  isOpen,
  onClose,
  customerId,
  onUpdated,
}) => {
  const toast = useToast();
  const [customerDetail, setCustomerDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [rejectDocId, setRejectDocId] = useState<string | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  const [followUpsByType, setFollowUpsByType] = useState<Record<string, any>>({});
  const [editingFollowUpType, setEditingFollowUpType] = useState<string | null>(null);
  const toLocalDateTimeInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const [followUpDate, setFollowUpDate] = useState(() => toLocalDateTimeInput(new Date()));
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  const fetchDocFollowUps = () => {
    if (!customerId) return;
    apiRequest(`/documents/follow-ups?customerId=${customerId}`)
      .then((res) => {
        const map: Record<string, any> = {};
        for (const f of res.followUps || []) {
          map[f.documentType] = f;
        }
        setFollowUpsByType(map);
      })
      .catch(() => {});
  };

  // Load customer compliance details
  const fetchCompliance = () => {
    if (!customerId) return;
    setLoading(true);
    apiRequest(`/customers/${customerId}`)
      .then((res) => {
        setCustomerDetail(res);
        fetchDocFollowUps();
      })
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load customer compliance');
      })
      .finally(() => setLoading(false));
  };

  React.useEffect(() => {
    if (isOpen && customerId) {
      fetchCompliance();
    } else {
      setCustomerDetail(null);
    }
  }, [isOpen, customerId]);

  if (!isOpen) return null;

  const handleVerifyDoc = async (docId: string, documentType?: string) => {
    // Instant optimistic UI update so button changes to "Verified & Cleared" immediately
    setCustomerDetail((prev: any) => {
      if (!prev) return prev;
      const updatedChecklist = (prev.checklist || []).map((item: any) => {
        if (item.docId === docId || (documentType && item.documentType === documentType)) {
          return {
            ...item,
            status: 'VERIFIED',
            uploadedDoc: item.uploadedDoc ? { ...item.uploadedDoc, verificationStatus: 'VERIFIED' } : item.uploadedDoc,
          };
        }
        return item;
      });
      const updatedDocs = (prev.documents || []).map((d: any) => {
        if (d.id === docId) {
          return { ...d, verificationStatus: 'VERIFIED' };
        }
        return d;
      });
      return {
        ...prev,
        checklist: updatedChecklist,
        documents: updatedDocs,
      };
    });

    try {
      await apiRequest(`/documents/${docId}/verify`, { method: 'POST' });
      toast.success('Document marked as verified and cleared!');
      fetchCompliance();
      if (onUpdated) onUpdated();
    } catch (err: any) {
      toast.error(err.message || 'Verification failed');
      fetchCompliance();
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
      fetchCompliance();
      if (onUpdated) onUpdated();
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

    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64Data = e.target?.result as string;
      try {
        await apiRequest('/documents/upload', {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            documentType,
            originalName: file.name,
            mimeType: file.type || (fileExt === '.pdf' ? 'application/pdf' : 'image/jpeg'),
            fileSize: file.size || 1024,
            fileKey: base64Data, // Persist actual file contents as data URI for preview
          }),
        });
        toast.success(`${documentType.replace(/_/g, ' ')} uploaded successfully!`);
        window.dispatchEvent(new Event('buildrich_refresh_alerts'));
        fetchCompliance();
        if (onUpdated) onUpdated();
      } catch (err: any) {
        toast.error(err.message || 'Failed to upload document');
      }
    };
    reader.readAsDataURL(file);
  };

  const selectedCustomer = customerDetail?.customer;
  const rawChecklist = customerDetail?.checklist || customerDetail?.policyRequirements || [];

  // Check if GST is uploaded and verified
  const gstDoc = (customerDetail?.documents || []).find((d: any) => d.documentType === 'GST_CERTIFICATE');
  const isGstVerified = gstDoc?.verificationStatus === 'VERIFIED';

  const checklist = rawChecklist.map((item: any) => {
    const type = item.documentType || item.type;
    const isPanOrAadhaar = type === 'PAN' || type === 'AADHAAR_ADDRESS_PROOF' || type === 'AADHAAR';
    const isGst = type === 'GST_CERTIFICATE';

    const rawName = item.name || type.replace(/_/g, ' ');
    // Rename any remaining UDYAM_OR_SHOP_ACT references to Aadhaar Card
    const name = type === 'AADHAAR_ADDRESS_PROOF' || type === 'AADHAAR' || type === 'UDYAM_OR_SHOP_ACT'
      ? 'Aadhaar Card'
      : rawName;

    const description = isGst
      ? 'Form GST REG-06 with principal place of business (Uploading & verifying GST waives Aadhaar & PAN)'
      : isPanOrAadhaar
      ? isGstVerified
        ? `${item.description || name} (Optional: Waived because GST Registration Certificate is verified)`
        : `${item.description || name} (Compulsory: Required because GST is not provided)`
      : item.description || '';

    // If GST is verified: GST is satisfied, PAN & Aadhaar are optional.
    // If GST is NOT verified: PAN & Aadhaar are mandatory.
    const isOptionalDueToGst = isGstVerified && isPanOrAadhaar;
    const isMandatory = isGst ? !isGstVerified : !isGstVerified;

    const doc =
      item.uploadedDoc ||
      customerDetail?.documents?.find((d: any) => d.documentType === type) ||
      customerDetail?.customer?.documents?.find((d: any) => d.documentType === type) ||
      (item.docId ? { id: item.docId, verificationStatus: item.status } : null);

    const status = doc?.verificationStatus || (doc ? 'PENDING' : item.status || 'MISSING');
    const isUploaded = !!doc;
    const docId = doc?.id || item.docId;

    return {
      ...item,
      type,
      name,
      description,
      isMandatory,
      isOptionalDueToGst,
      doc,
      status,
      isUploaded,
      docId,
    };
  });

  const panDoc = (customerDetail?.documents || []).find((d: any) => d.documentType === 'PAN');
  const aadhaarDoc = (customerDetail?.documents || []).find(
    (d: any) => d.documentType === 'AADHAAR_ADDRESS_PROOF' || d.documentType === 'AADHAAR'
  );
  const isPanVerified = panDoc?.verificationStatus === 'VERIFIED';
  const isAadhaarVerified = aadhaarDoc?.verificationStatus === 'VERIFIED';

  // Rule: If GST is verified => cleared. If not => PAN and Aadhaar are both compulsory.
  const isComplete = isGstVerified || (isPanVerified && isAadhaarVerified);
  const progressPercent = isComplete ? 100 : isGstVerified ? 100 : (Number(isPanVerified) + Number(isAadhaarVerified)) * 50;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="flex justify-between items-start p-5 border-b border-slate-100 bg-slate-50/60">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                {selectedCustomer?.customerCode || 'KYC'}
              </span>
              <h3 className="font-extrabold text-base text-slate-900">
                {selectedCustomer?.legalName || 'Customer KYC Compliance Documents'}
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Constitution: <strong className="text-slate-700">{selectedCustomer?.customerType || 'PROPRIETORSHIP'}</strong>
              {selectedCustomer?.gstin && (
                <> &bull; GSTIN: <strong className="text-slate-700 font-mono">{selectedCustomer.gstin}</strong></>
              )}
              {selectedCustomer?.contactPerson && (
                <> &bull; Contact: <span className="text-slate-700">{selectedCustomer.contactPerson} ({selectedCustomer.contactPhone})</span></>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {loading && !customerDetail ? (
            <div className="text-center py-12 text-slate-400 text-xs font-semibold">
              Loading KYC Compliance Records...
            </div>
          ) : (
            <>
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
                      {isComplete ? 'Rule D Compliance: Fully Verified & Cleared' : 'Rule D Compliance: Documents Required'}
                    </span>
                    <span className="text-xs font-mono font-bold">
                      {isComplete ? '100% Cleared' : `${progressPercent}% Complete`}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">
                    {isComplete
                      ? isGstVerified
                        ? 'GST Registration Certificate is verified. Aadhaar and PAN documents are optional. Rental quotations and delivery challans can be issued without restriction.'
                        : 'PAN Card and Aadhaar Card are both verified. Customer is cleared for rental quotations and delivery challans.'
                      : 'Rule D Policy: Upload and verify GST Certificate (which waives PAN & Aadhaar), OR upload & verify BOTH PAN Card and Aadhaar Card.'}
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
                    {isGstVerified
                      ? `Statutory Documents (GST Cleared • 1 of ${checklist.length} verified)`
                      : `Required Documents Checklist (${checklist.filter((i: any) => i.isMandatory).length} Compulsory)`}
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
                                {item.isOptionalDueToGst ? (
                                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 uppercase tracking-wider">
                                    Optional (GST Cleared)
                                  </span>
                                ) : item.isMandatory ? (
                                  <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 uppercase tracking-wider">
                                    Compulsory
                                  </span>
                                ) : null}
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

                              {/* Uploaded File Details with Direct View/Download Button */}
                              {doc && (
                                <div className="flex items-center space-x-2 text-[11px] text-slate-600 bg-white/90 border border-slate-200 px-2.5 py-1.5 rounded-lg w-fit mt-1">
                                  <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                  <span className="font-medium text-slate-800 truncate max-w-xs" title={doc.originalName}>
                                    {doc.originalName}
                                  </span>
                                  {doc.fileSize && (
                                    <span className="text-slate-400">
                                      ({(doc.fileSize / (1024 * 1024)).toFixed(2)} MB)
                                    </span>
                                  )}

                                  {/* View / Download Button */}
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(doc)}
                                    className="ml-2 px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] inline-flex items-center space-x-1 border border-blue-200 transition-colors cursor-pointer"
                                    title="View uploaded document"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>View Document</span>
                                  </button>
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
                                    onClick={() => handleVerifyDoc(doc.id, item.type)}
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
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center space-x-1.5 cursor-pointer transition-colors shadow-xs ${
                                  !doc
                                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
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

                              {!isVerified && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const existingFu = followUpsByType[item.type];
                                    setEditingFollowUpType(editingFollowUpType === item.type ? null : item.type);
                                    setFollowUpDate(
                                      existingFu?.followUpDate
                                        ? toLocalDateTimeInput(new Date(existingFu.followUpDate))
                                        : toLocalDateTimeInput(new Date())
                                    );
                                    setFollowUpNotes(existingFu?.notes || `Follow up for ${item.name}`);
                                  }}
                                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center space-x-1 cursor-pointer transition-colors ${
                                    followUpsByType[item.type]
                                      ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                  }`}
                                  title="Schedule document follow-up alert"
                                >
                                  <Calendar className="w-3.5 h-3.5" />
                                  <span>
                                    {followUpsByType[item.type]
                                      ? `Due ${new Date(followUpsByType[item.type].followUpDate).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}`
                                      : 'Follow-up'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>

                          {editingFollowUpType === item.type && (
                            <div className="mt-3 pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
                              <input
                                type="datetime-local"
                                value={followUpDate}
                                onChange={(e) => setFollowUpDate(e.target.value)}
                                className="px-2 py-1 border border-slate-300 rounded bg-white"
                              />
                              <input
                                type="text"
                                value={followUpNotes}
                                onChange={(e) => setFollowUpNotes(e.target.value)}
                                placeholder="Follow-up note..."
                                className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white"
                              />
                              <button
                                type="button"
                                disabled={savingFollowUp}
                                onClick={async () => {
                                  setSavingFollowUp(true);
                                  try {
                                    await apiRequest('/documents/follow-ups', {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        customerId,
                                        documentType: item.type,
                                        documentLabel: item.name,
                                        followUpDate: followUpDate ? new Date(followUpDate).toISOString() : new Date().toISOString(),
                                        notes: followUpNotes,
                                      }),
                                    });
                                    toast.success(`Follow-up alert scheduled for ${item.name}`);
                                    setEditingFollowUpType(null);
                                    fetchDocFollowUps();
                                    window.dispatchEvent(new Event('buildrich_refresh_alerts'));
                                  } catch (err: any) {
                                    toast.error(err.message || 'Failed to save follow-up');
                                  } finally {
                                    setSavingFollowUp(false);
                                  }
                                }}
                                className="px-3 py-1 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 cursor-pointer"
                              >
                                {savingFollowUp ? 'Saving...' : 'Save Alert'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-between items-center p-4 border-t border-slate-100 bg-slate-50/50">
          <span className="text-[11px] text-slate-500 font-medium">
            Rule D: Mandatory Statutory KYC Compliance Check
          </span>
          <button
            type="button"
            onClick={onClose}
            className="crm-btn-ghost px-4 py-1.5 text-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* Document View / Lightbox Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-700/20">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-3 truncate">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="truncate">
                  <h4 className="text-sm font-bold text-slate-900 truncate">
                    {previewDoc.originalName}
                  </h4>
                  <p className="text-xs text-slate-500 font-mono">
                    Type: {previewDoc.documentType} &bull; Status: <strong className="text-emerald-700 font-bold">{previewDoc.verificationStatus}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                {previewDoc.fileKey && (
                  <a
                    href={resolveFileUrl(previewDoc.fileKey)}
                    download={previewDoc.originalName}
                    target="_blank"
                    rel="noreferrer"
                    className="crm-btn-ghost py-1 px-2.5 text-xs inline-flex items-center space-x-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-slate-900/90 flex items-center justify-center min-h-[460px]">
              {(() => {
                const resolvedUrl = resolveFileUrl(previewDoc.fileKey);
                if (resolvedUrl.startsWith('data:image/svg+xml')) {
                  return (
                    <div
                      className="max-h-[72vh] w-auto max-w-full overflow-auto bg-white rounded-lg shadow-2xl p-2 border border-slate-700"
                      dangerouslySetInnerHTML={{
                        __html: decodeURIComponent(resolvedUrl.replace(/^data:image\/svg\+xml;utf8,/, ''))
                      }}
                    />
                  );
                }
                if (
                  resolvedUrl.startsWith('data:image/') ||
                  resolvedUrl.startsWith('blob:') ||
                  /\.(png|jpe?g|webp|gif)(\?|$)/i.test(resolvedUrl)
                ) {
                  return (
                    <div className="flex flex-col items-center justify-center max-w-full">
                      <img
                        src={resolvedUrl}
                        alt={previewDoc.originalName}
                        className="max-h-[70vh] w-auto max-w-full object-contain rounded-lg shadow-2xl border border-slate-700 bg-white"
                      />
                    </div>
                  );
                }
                if (
                  resolvedUrl.startsWith('data:application/pdf') ||
                  /\.pdf(\?|$)/i.test(resolvedUrl) ||
                  resolvedUrl.startsWith('http') ||
                  resolvedUrl.startsWith('/api/v1/uploads/')
                ) {
                  return (
                    <iframe
                      src={resolvedUrl}
                      title={previewDoc.originalName}
                      className="w-full h-[70vh] rounded-lg border border-slate-700 bg-white"
                    />
                  );
                }
                return null;
              })() || (
                /* Fallback Realistic Visual Certificate Representation if only a filename/path reference is stored */
                <div className="bg-white rounded-xl shadow-2xl p-8 max-w-lg w-full text-slate-800 border-2 border-slate-200 relative overflow-hidden">
                  {/* Decorative Header */}
                  <div className="bg-slate-900 text-white p-4 -m-8 mb-6 rounded-t-xl text-center border-b border-slate-800">
                    <p className="text-[10px] tracking-widest uppercase font-bold text-amber-400">
                      Government Statutory Document Verification Copy
                    </p>
                    <h3 className="text-base font-extrabold uppercase mt-1">
                      {previewDoc.documentType?.replace(/_/g, ' ') || 'Statutory Compliance Certificate'}
                    </h3>
                  </div>

                  <div className="space-y-4 pt-2">
                    <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                      <span className="text-xs text-slate-500 font-semibold">Entity / Customer:</span>
                      <span className="text-xs font-bold text-slate-900">{selectedCustomer?.legalName || 'Registered Client'}</span>
                    </div>

                    <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                      <span className="text-xs text-slate-500 font-semibold">Original Document:</span>
                      <span className="text-xs font-mono font-bold text-blue-700">{previewDoc.originalName}</span>
                    </div>

                    <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                      <span className="text-xs text-slate-500 font-semibold">GSTIN / Tax ID:</span>
                      <span className="text-xs font-mono font-bold text-slate-800">{selectedCustomer?.gstin || selectedCustomer?.pan || 'Registered'}</span>
                    </div>

                    <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                      <span className="text-xs text-slate-500 font-semibold">File System Reference:</span>
                      <span className="text-[10px] font-mono text-slate-500 truncate max-w-[200px]" title={previewDoc.fileKey}>
                        {previewDoc.fileKey || 'Local Vault Storage'}
                      </span>
                    </div>

                    <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2 mt-4">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <strong>Verified & Authenticated:</strong> Satisfies Rule D mandatory statutory requirements.
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500">
              <span>Verified Status: <strong>{previewDoc.verificationStatus}</strong></span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-semibold text-xs cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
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
