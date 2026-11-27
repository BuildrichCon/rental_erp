import React, { useState } from 'react';
import { useToast } from '../context/ToastContext';
import {
  X,
  Share2,
  Printer,
  Copy,
  Check,
  Send,
  Mail,
  Phone,
  ExternalLink,
} from 'lucide-react';

export interface ShareSummaryRow {
  label: string;
  value: React.ReactNode;
}

export interface UniversalShareDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentTitle: string; // e.g. "Tax invoice", "Delivery challan", "Rental quotation"
  documentNumber: string; // e.g. "BS/26-27/0003"
  clientName: string; // e.g. "Apex Con"
  publicUrl: string; // e.g. "http://localhost:3000/invoice-view/..."
  whatsappMessage: string;
  defaultPhone?: string;
  defaultEmail?: string;
  summaryRows: ShareSummaryRow[];
  onPrint?: () => void;
}

export const UniversalShareDocumentModal: React.FC<UniversalShareDocumentModalProps> = ({
  isOpen,
  onClose,
  documentTitle,
  documentNumber,
  clientName,
  publicUrl,
  whatsappMessage,
  defaultPhone = '',
  defaultEmail = '',
  summaryRows,
  onPrint,
}) => {
  const toast = useToast();
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [phone, setPhone] = useState(defaultPhone.replace(/\D/g, ''));
  const [email, setEmail] = useState(defaultEmail);

  if (!isOpen) return null;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(publicUrl);
    setCopiedLink(true);
    toast.success('Public document link copied to clipboard!');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(whatsappMessage);
    setCopiedText(true);
    toast.success('Full message text copied to clipboard!');
    setTimeout(() => setCopiedText(false), 2500);
  };

  const handleOpenWhatsApp = () => {
    const cleanPhone = phone.replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const url = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(whatsappMessage)}`;
    window.open(url, '_blank');
  };

  const handleOpenEmail = () => {
    const subject = encodeURIComponent(
      `${documentTitle} ${documentNumber} - Buildrich Scaffolding - ${clientName}`
    );
    const body = encodeURIComponent(whatsappMessage);
    window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-white">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">
                Share {documentTitle.toLowerCase()}
              </h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {documentNumber} • {clientName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-xs">
          {/* Summary Card */}
          {summaryRows.length > 0 && (
            <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 space-y-1.5">
              {summaryRows.map((row, idx) => (
                <div
                  key={idx}
                  className={`flex justify-between items-center text-slate-600 ${
                    idx === summaryRows.length - 1 && summaryRows.length > 2
                      ? 'pt-1.5 border-t border-slate-200/60 font-semibold'
                      : ''
                  }`}
                >
                  <span className="font-medium text-slate-500">{row.label}:</span>
                  <div className="text-slate-900 text-right truncate max-w-[260px]">
                    {row.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Share Channels */}
          <div className="space-y-3">
            {/* Direct Link Card */}
            <div className="border border-slate-200 bg-white rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-slate-700 font-medium">
                <span className="flex items-center space-x-1.5">
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  <span>Public view & PDF download link</span>
                </span>
                <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200 font-medium">
                  Client portal
                </span>
              </div>
              <div className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200 rounded-md p-1.5 font-mono text-[11px] text-slate-600">
                <span className="truncate flex-1 pl-1">{publicUrl}</span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`inline-flex items-center space-x-1 text-xs shrink-0 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    copiedLink
                      ? 'bg-emerald-600 text-white font-medium'
                      : 'crm-btn-ghost !py-1 text-xs'
                  }`}
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>Copy link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* WhatsApp Share Card */}
            <div className="border border-slate-200 bg-white rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5 text-slate-800 font-medium">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Share on WhatsApp</span>
                </div>
                <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-medium">
                  One-click send
                </span>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 block mb-1">
                  Recipient WhatsApp number
                </label>
                <div className="flex space-x-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs pointer-events-none">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      style={{ paddingLeft: '2.5rem' }}
                      className="crm-control !pl-10 text-xs font-mono font-medium text-slate-900 bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-md flex items-center space-x-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Email Share Card */}
            <div className="border border-slate-200 bg-white rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5 text-slate-800 font-medium">
                  <Mail className="w-3.5 h-3.5 text-slate-500" />
                  <span>Send via email</span>
                </div>
              </div>

              <div className="flex space-x-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="client@company.com"
                  className="crm-control text-xs flex-1 bg-white"
                />
                <button
                  type="button"
                  onClick={handleOpenEmail}
                  className="crm-btn-ghost text-xs shrink-0"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-500" />
                  <span>Send email</span>
                </button>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-2 flex items-center justify-between border-t border-slate-200">
            <button
              type="button"
              onClick={handleCopyText}
              className="crm-btn-ghost text-xs"
            >
              {copiedText ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{copiedText ? 'Copied message' : 'Copy message text'}</span>
            </button>

            <div className="flex items-center space-x-2">
              {onPrint && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPrint();
                  }}
                  className="crm-btn-ghost text-xs"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>Print PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="crm-btn-primary text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
