import React, { useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  X,
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  Eye,
  Download,
  Building,
} from 'lucide-react';

interface ConfirmDealModalProps {
  isOpen: boolean;
  onClose: () => void;
  deal: any;
  onConfirmed: () => void;
}

export const ConfirmDealModal: React.FC<ConfirmDealModalProps> = ({
  isOpen,
  onClose,
  deal,
  onConfirmed,
}) => {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [rentAgreement, setRentAgreement] = useState<{ name: string; key: string } | null>(
    deal?.rentAgreementKey ? { name: 'Rent_Agreement.pdf', key: deal.rentAgreementKey } : null
  );
  const [workOrder, setWorkOrder] = useState<{ name: string; key: string } | null>(
    deal?.workOrderKey ? { name: 'Work_Order.pdf', key: deal.workOrderKey } : null
  );
  const [previewDoc, setPreviewDoc] = useState<{ title: string; key: string } | null>(null);

  if (!isOpen || !deal) return null;

  const securityDeposit = Number(deal.securityDeposit) || 0;
  const isZeroDeposit = securityDeposit === 0;

  const handleFileUpload = (type: 'RENT_AGREEMENT' | 'WORK_ORDER', file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size exceeds the 10 MB limit!');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUri = e.target?.result as string;
      if (type === 'RENT_AGREEMENT') {
        setRentAgreement({ name: file.name, key: dataUri });
        toast.success('Rent Agreement file attached.');
      } else {
        setWorkOrder({ name: file.name, key: dataUri });
        toast.success('Work Order file attached.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirm = async () => {
    if (!rentAgreement?.key || !workOrder?.key) {
      toast.error('Both Rent Agreement and Work Order are compulsory to confirm this deal!');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest(`/deals/${deal.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          rentAgreementKey: rentAgreement.key,
          workOrderKey: workOrder.key,
        }),
      });

      toast.success(res.message || 'Deal confirmed successfully!');
      onConfirmed();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm deal');
    } finally {
      setSubmitting(false);
    }
  };

  const canConfirm = Boolean(rentAgreement?.key && workOrder?.key);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex justify-between items-start p-5 border-b border-slate-100 bg-slate-50/70">
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                {deal.dealNumber}
              </span>
              <h3 className="font-extrabold text-base text-slate-900">Confirm Deal & Agreement</h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Client: <strong className="text-slate-800">{deal.customer?.legalName || deal.customerName}</strong> &bull; Site: {deal.siteAddress}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Workflow forward indicator banner */}
          <div
            className={`p-4 rounded-xl border flex items-start space-x-3 ${
              isZeroDeposit
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-white/80 border border-current/20 flex items-center justify-center shrink-0 mt-0.5">
              {isZeroDeposit ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-amber-600" />
              )}
            </div>
            <div className="flex-1 text-xs space-y-1">
              <div className="font-bold uppercase tracking-wider text-[11px]">
                {isZeroDeposit
                  ? 'Zero Security Deposit • Direct Forwarding to Store'
                  : `Security Deposit Required • ₹ ${securityDeposit.toLocaleString('en-IN')}`}
              </div>
              <p className="leading-relaxed opacity-90">
                {isZeroDeposit
                  ? 'Since no security deposit is required for this client, confirming this deal will forward it directly to the Store for material dispatch.'
                  : `This deal has a security deposit requirement of ₹ ${securityDeposit.toLocaleString('en-IN')}. Once confirmed, it will require Accounts verification of the advance deposit before material dispatch.`}
              </p>
            </div>
          </div>

          {/* Compulsory Documents Upload Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Compulsory Commercial Documents (2 Required)
              </h4>
              <span className="text-[11px] text-rose-600 font-bold uppercase tracking-wider">
                Mandatory
              </span>
            </div>

            {/* Document 1: Rent Agreement */}
            <div className={`p-4 rounded-xl border transition-all ${
              rentAgreement ? 'bg-emerald-50/40 border-emerald-300' : 'bg-slate-50/60 border-slate-200 hover:border-blue-300'
            }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-xs text-slate-900">1. Rent Agreement</span>
                    <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 uppercase tracking-wider">
                      Compulsory
                    </span>
                    {rentAgreement && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 inline-flex items-center">
                        <CheckCircle2 className="w-3 h-3 mr-0.5" /> Attached
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Legally executed rental contract defining scaffolding tenure, monthly billing, and terms.
                  </p>
                  {rentAgreement && (
                    <div className="flex items-center space-x-2 pt-1 text-xs">
                      <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="font-semibold text-slate-800 truncate max-w-xs">{rentAgreement.name}</span>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc({ title: 'Rent Agreement', key: rentAgreement.key })}
                        className="text-blue-600 hover:underline font-bold text-[11px] flex items-center ml-2 cursor-pointer"
                      >
                        <Eye className="w-3 h-3 mr-0.5" /> View
                      </button>
                    </div>
                  )}
                </div>

                <label className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs flex items-center space-x-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{rentAgreement ? 'Replace' : 'Upload Agreement'}</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload('RENT_AGREEMENT', file);
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Document 2: Work Order */}
            <div className={`p-4 rounded-xl border transition-all ${
              workOrder ? 'bg-emerald-50/40 border-emerald-300' : 'bg-slate-50/60 border-slate-200 hover:border-blue-300'
            }`}>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-xs text-slate-900">2. Work Order / PO</span>
                    <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 uppercase tracking-wider">
                      Compulsory
                    </span>
                    {workOrder && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 inline-flex items-center">
                        <CheckCircle2 className="w-3 h-3 mr-0.5" /> Attached
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Official Purchase Order (PO) or Work Order issued by the client for site requirements.
                  </p>
                  {workOrder && (
                    <div className="flex items-center space-x-2 pt-1 text-xs">
                      <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="font-semibold text-slate-800 truncate max-w-xs">{workOrder.name}</span>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc({ title: 'Work Order', key: workOrder.key })}
                        className="text-blue-600 hover:underline font-bold text-[11px] flex items-center ml-2 cursor-pointer"
                      >
                        <Eye className="w-3 h-3 mr-0.5" /> View
                      </button>
                    </div>
                  )}
                </div>

                <label className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs flex items-center space-x-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{workOrder ? 'Replace' : 'Upload Work Order'}</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload('WORK_ORDER', file);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="crm-btn-ghost px-4 py-1.5 text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm || submitting}
            className={`crm-btn-primary px-5 py-2 text-xs flex items-center space-x-2 ${
              canConfirm && !submitting
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Confirming Deal...' : isZeroDeposit ? 'Confirm & Forward to Store' : 'Confirm Deal'}</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </button>
        </div>
      </div>

      {/* Embedded Document Preview Lightbox */}
      {previewDoc && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-slate-700/20">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <h4 className="text-sm font-bold text-slate-900">{previewDoc.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-900/90 flex items-center justify-center min-h-[400px]">
              {previewDoc.key.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewDoc.key}
                  title={previewDoc.title}
                  className="w-full h-[65vh] rounded-lg border border-slate-700 bg-white"
                />
              ) : previewDoc.key.startsWith('data:image/') || previewDoc.key.startsWith('http') ? (
                <img
                  src={previewDoc.key}
                  alt={previewDoc.title}
                  className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg shadow-lg"
                />
              ) : (
                <div className="text-center p-8 text-white space-y-2">
                  <FileText className="w-12 h-12 text-blue-300 mx-auto" />
                  <div className="font-bold text-sm">{previewDoc.title}</div>
                  <div className="text-xs text-slate-400">Document ready on file storage.</div>
                </div>
              )}
            </div>
            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end">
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
    </div>
  );
};
