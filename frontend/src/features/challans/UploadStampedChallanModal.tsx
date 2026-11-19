import React, { useState } from 'react';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/api';
import {
  X,
  FileCheck,
  Upload,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Send,
  AlertCircle,
} from 'lucide-react';

export interface UploadStampedChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  challan: {
    id: string;
    challanNumber: string;
    dealId?: string;
    siteAddress?: string;
    customerSignName?: string;
    stampedCopyUrl?: string;
    ackStatus?: string;
    deal?: {
      id?: string;
      dealNumber?: string;
      customer?: { legalName?: string };
    };
  } | null;
  onSuccess: () => void;
}

export const UploadStampedChallanModal: React.FC<UploadStampedChallanModalProps> = ({
  isOpen,
  onClose,
  challan,
  onSuccess,
}) => {
  const { toast } = useToast();

  const [customerSignName, setCustomerSignName] = useState(challan?.customerSignName || '');
  const [ackStatus, setAckStatus] = useState<'STAMPED_COPY_RECEIVED' | 'SIGNED_BY_DRIVER'>(
    'STAMPED_COPY_RECEIVED'
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [stampedCopyUrl, setStampedCopyUrl] = useState(challan?.stampedCopyUrl || '');
  const [sendToAccountsAfter, setSendToAccountsAfter] = useState(true);
  const [isConfirmed, setIsConfirmed] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !challan) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size exceeds the 10 MB limit!');
      return;
    }

    setSelectedFile(file);
    const mockFileKey = `docs/stamped_dc_${challan.id}_${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
    setStampedCopyUrl(mockFileKey);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!customerSignName.trim()) {
      setErrorMsg('Please specify the customer signatory or site representative name.');
      return;
    }

    if (ackStatus === 'STAMPED_COPY_RECEIVED' && !stampedCopyUrl && !selectedFile) {
      setErrorMsg('Please upload the customer signed & stamped Delivery Challan document.');
      return;
    }

    if (!isConfirmed) {
      setErrorMsg('Please confirm that the document bears customer signature and company stamp.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Update Acknowledgment Status
      await apiRequest(`/delivery-challans/${challan.id}/acknowledge`, {
        method: 'PATCH',
        body: JSON.stringify({
          ackStatus,
          customerSignName: customerSignName.trim(),
          stampedCopyUrl: stampedCopyUrl || `docs/stamped_dc_${challan.id}_signed.pdf`,
          dispatchEmailSent: true,
        }),
      });

      // 2. If user chose to send to Accounts immediately
      if (sendToAccountsAfter && ackStatus === 'STAMPED_COPY_RECEIVED') {
        try {
          await apiRequest(`/delivery-challans/${challan.id}/send-to-accounts`, {
            method: 'POST',
          });
          toast.success(
            `Challan ${challan.challanNumber} stamped & handed over to Accounts Department for billing!`
          );
        } catch (accErr: any) {
          toast.warning(`Stamped copy recorded! Handover notice: ${accErr.message}`);
        }
      } else {
        toast.success(
          `Customer signed & stamped Delivery Challan for ${challan.challanNumber} recorded successfully!`
        );
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save customer stamped DC acknowledgement.');
      toast.error(err.message || 'Failed to update delivery acknowledgment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="flex justify-between items-start p-5 border-b border-slate-100 bg-slate-50/70">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                {challan.challanNumber}
              </span>
              <h3 className="font-extrabold text-base text-slate-900">
                Customer Delivery Acknowledgement & E-Sign / Stamp
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Deal: <strong className="text-slate-700 font-mono">{challan.deal?.dealNumber || 'N/A'}</strong>
              {challan.deal?.customer?.legalName && (
                <> • Customer: <strong className="text-slate-700">{challan.deal.customer.legalName}</strong></>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs overflow-y-auto">
          {/* Compulsory notice */}
          <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start space-x-2.5">
            <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <strong className="block text-amber-950 font-bold">Compulsory Verification Step:</strong>
              <span>
                As per standard rental workflow, the customer&apos;s signed & stamped Delivery Challan copy
                must be recorded before the deal can proceed to the Accounts department for monthly billing.
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Acknowledgement Status */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 block">
              Acknowledgement Status <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start space-x-2.5 ${
                  ackStatus === 'STAMPED_COPY_RECEIVED'
                    ? 'border-emerald-500 bg-emerald-50/40 text-emerald-950 ring-1 ring-emerald-500'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="ackStatus"
                  value="STAMPED_COPY_RECEIVED"
                  checked={ackStatus === 'STAMPED_COPY_RECEIVED'}
                  onChange={() => setAckStatus('STAMPED_COPY_RECEIVED')}
                  className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <strong className="block font-bold text-xs">Customer Stamped & Signed</strong>
                  <span className="text-[11px] text-slate-500">
                    Received back with client stamp & signature (permits billing)
                  </span>
                </div>
              </label>

              <label
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start space-x-2.5 ${
                  ackStatus === 'SIGNED_BY_DRIVER'
                    ? 'border-blue-500 bg-blue-50/40 text-blue-950 ring-1 ring-blue-500'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="ackStatus"
                  value="SIGNED_BY_DRIVER"
                  checked={ackStatus === 'SIGNED_BY_DRIVER'}
                  onChange={() => setAckStatus('SIGNED_BY_DRIVER')}
                  className="mt-0.5 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <strong className="block font-bold text-xs">Driver Handover Only</strong>
                  <span className="text-[11px] text-slate-500">
                    Driver signed off at site, client stamp pending
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Customer Signatory Name */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 block">
              Customer Signatory / Site Representative Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={customerSignName}
              onChange={(e) => setCustomerSignName(e.target.value)}
              placeholder="e.g. Ramesh Patil (Site Engineer / Project Manager)"
              className="crm-control bg-white font-medium"
              required
            />
          </div>

          {/* Upload Stamped DC Document */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 block">
              Upload Signed & Stamped Delivery Challan Copy <span className="text-rose-500">*</span>
            </label>
            <div className="border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-4 text-center bg-slate-50/50 transition-colors">
              {selectedFile || stampedCopyUrl ? (
                <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg p-2.5 max-w-md mx-auto">
                  <div className="flex items-center space-x-2 truncate">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="font-medium text-slate-800 text-xs truncate">
                      {selectedFile ? selectedFile.name : stampedCopyUrl}
                    </span>
                    {selectedFile && (
                      <span className="text-slate-400 text-[10px]">
                        ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                      </span>
                    )}
                  </div>
                  <label
                    htmlFor="stamped-dc-upload"
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer px-2 py-0.5 rounded hover:bg-blue-50"
                  >
                    Change
                  </label>
                </div>
              ) : (
                <label htmlFor="stamped-dc-upload" className="cursor-pointer block space-y-1">
                  <Upload className="w-7 h-7 text-slate-400 mx-auto mb-1" />
                  <span className="text-xs font-bold text-blue-600 hover:underline block">
                    Click to select or drag & drop signed & stamped DC
                  </span>
                  <p className="text-[10px] text-slate-400">
                    PDF, JPG, PNG or WebP files accepted (Max 10 MB)
                  </p>
                </label>
              )}
              <input
                id="stamped-dc-upload"
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
              />
            </div>
          </div>

          {/* Checkboxes */}
          <div className="pt-2 space-y-2.5 border-t border-slate-100">
            <label className="flex items-start space-x-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isConfirmed}
                onChange={(e) => setIsConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="leading-tight text-[11px]">
                I confirm this document bears the authorized seal/stamp and signature of the customer or site representative.
              </span>
            </label>

            {ackStatus === 'STAMPED_COPY_RECEIVED' && (
              <label className="flex items-start space-x-2 text-indigo-900 font-semibold cursor-pointer bg-indigo-50/70 p-2.5 rounded-xl border border-indigo-200">
                <input
                  type="checkbox"
                  checked={sendToAccountsAfter}
                  onChange={(e) => setSendToAccountsAfter(e.target.checked)}
                  className="mt-0.5 rounded border-indigo-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="leading-tight text-xs flex items-center space-x-1">
                  <Send className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>
                    Forward Deal & Delivery Challan to Accounts Department immediately for monthly billing
                  </span>
                </span>
              </label>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="flex justify-end space-x-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="crm-btn-ghost px-4 py-1.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="crm-btn-primary bg-emerald-600 hover:bg-emerald-700 flex items-center space-x-1.5 px-4 py-1.5"
            >
              <FileCheck className="w-4 h-4" />
              <span>{isSubmitting ? 'Recording Stamped DC...' : 'Save & Confirm Stamped DC'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

