import React, { useState } from 'react';
import { useToast } from '../../context/ToastContext';
import {
  X,
  Share2,
  Printer,
  Copy,
  Check,
  Send,
  Mail,
  Phone,
  FileText,
  ExternalLink,
} from 'lucide-react';

interface ShareQuotationModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotation: any;
  onPrint?: () => void;
}

export const ShareQuotationModal: React.FC<ShareQuotationModalProps> = ({
  isOpen,
  onClose,
  quotation,
  onPrint,
}) => {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [targetPhone, setTargetPhone] = useState(
    (quotation?.customer?.contactPhone || quotation?.lead?.contactPhone || '').replace(/\D/g, '')
  );
  const [targetEmail, setTargetEmail] = useState(
    quotation?.customer?.contactEmail || quotation?.lead?.email || ''
  );

  if (!isOpen || !quotation) return null;

  const clientName = quotation.customer?.legalName || quotation.lead?.customerName || 'Valued Customer';
  const siteAddress = quotation.siteAddress || 'Site';
  const quoteNo = quotation.quotationNumber || '';
  const dateFormatted = new Date(quotation.quotationDate || Date.now()).toLocaleDateString('en-IN');
  const validUntilFormatted = new Date(quotation.validUntilDate || Date.now()).toLocaleDateString('en-IN');
  const tenureDays = quotation.tenureDurationDays || 30;
  const quoteUrl = `${window.location.origin}/quotation-view/${quotation.id}`;

  const itemsList =
    quotation.items?.map(
      (i: any, idx: number) =>
        `${idx + 1}. ${i.material?.name || 'Material'} ${i.material?.size ? `(${i.material.size})` : ''} - ${i.quantity} Nos @ ₹${Number(i.proposedMonthlyRate).toFixed(2)}/mo`
    ) || [];

  const subtotal = Number(quotation.subtotal || 0);
  const transport = Number(quotation.estimatedTransport || 0);
  const totalAmount = Number(quotation.totalEstimatedAmount || 0);
  const advanceDeposit = Number(quotation.advanceDepositRequired || subtotal);

  // Professional WhatsApp message format with PDF link prominently placed
  const whatsappMessage = `*BUILDRICH SCAFFOLDING - RENTAL QUOTATION*
---------------------------------------
*Quotation No:* ${quoteNo}
*Date:* ${dateFormatted}
*Valid Until:* ${validUntilFormatted}
*Client:* ${clientName}
*Site Address:* ${siteAddress}
*Rental Tenure:* ${tenureDays} Days

📄 *VIEW / DOWNLOAD QUOTATION PDF:*
${quoteUrl}

---------------------------------------
*ITEMIZED RENTAL RATES:*
${itemsList.join('\n')}

---------------------------------------
*COMMERCIAL SUMMARY:*
• *Rental Subtotal:* ₹${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
• *Est. Transport:* ₹${transport.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
• *GST (18%):* ₹${(((subtotal + transport) * 18) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
• *Total Est. Payable:* ₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
• *Advance Deposit Required:* ₹${advanceDeposit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}

---------------------------------------
🔗 *OFFICIAL QUOTATION LINK:*
${quoteUrl}

*NEXT STEPS:*
1. Click the quotation link to review or print official PDF.
2. Reply with your confirmation / Purchase Order (PO) to confirm material reservation.
3. Advance payment of ₹${advanceDeposit.toLocaleString('en-IN')} is required prior to site dispatch.
---------------------------------------
*Buildrich Rental Desk:* +91 9284 924 724 / 8788 188 985
*Email:* rental@buildrich.in • *Web:* www.buildrich.in`;

  const handleCopyText = () => {
    navigator.clipboard.writeText(whatsappMessage);
    setCopied(true);
    toast.success('Quotation message copied to clipboard!');
    setTimeout(() => setCopied(false), 2500);
  };

  const handleOpenWhatsApp = () => {
    const cleanPhone = targetPhone.replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const url = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(whatsappMessage)}`;
    window.open(url, '_blank');
  };

  const handleOpenEmail = () => {
    const subject = encodeURIComponent(
      `Commercial Rental Quotation ${quoteNo} - Buildrich Scaffolding - ${clientName}`
    );
    const body = encodeURIComponent(whatsappMessage);
    window.location.href = `mailto:${targetEmail}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white p-5 flex justify-between items-start">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-sm flex items-center justify-center border border-white/20">
              <Share2 className="w-5 h-5 text-blue-200" />
            </div>
            <div>
              <h3 className="font-bold text-base tracking-tight">Share Quotation via WhatsApp & Email</h3>
              <p className="text-xs text-blue-100 font-mono">
                {quoteNo} &bull; {clientName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Quick Summary Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-semibold">Client / Proponent:</span>
              <span className="font-bold text-slate-900 text-right truncate max-w-[240px]">
                {clientName}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-semibold">Site Address:</span>
              <span className="font-semibold text-slate-800 text-right truncate max-w-[240px]">
                {siteAddress}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-semibold">Estimated Monthly Total:</span>
              <span className="font-bold font-mono text-blue-700 text-sm">
                ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Share Channels */}
          <div className="space-y-3">
            {/* Direct Link Card */}
            <div className="border border-indigo-200 bg-indigo-50/50 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-indigo-900 font-bold">
                <span className="flex items-center space-x-1.5">
                  <ExternalLink className="w-4 h-4 text-indigo-600" />
                  <span>Public View / PDF Download Link</span>
                </span>
                <span className="text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full font-semibold">
                  Customer Portal
                </span>
              </div>
              <div className="flex items-center space-x-1.5 bg-white border border-indigo-200 rounded-lg p-2 font-mono text-[11px] text-slate-600 break-all">
                <span className="truncate flex-1">{quoteUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(quoteUrl);
                    setCopiedLink(true);
                    toast.success('Public quotation link copied!');
                    setTimeout(() => setCopiedLink(false), 2500);
                  }}
                  className={`inline-flex items-center space-x-1 font-bold text-xs shrink-0 px-2.5 py-1 rounded transition-colors ${
                    copiedLink
                      ? 'bg-emerald-600 text-white'
                      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-800'
                  }`}
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* WhatsApp Share Card */}
            <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                  <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-xs">
                    📱
                  </span>
                  <span>Share on WhatsApp</span>
                </div>
                <span className="text-[10px] text-emerald-700 font-semibold">One-Click Send</span>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Recipient WhatsApp Number:
                </label>
                <div className="flex space-x-2">
                  <div className="relative flex-1">
                    <span className="absolute left-2.5 top-2 text-slate-400 font-bold text-xs">+91</span>
                    <input
                      type="tel"
                      value={targetPhone}
                      onChange={(e) => setTargetPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-3 py-1.5 text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg flex items-center space-x-1.5 shadow-sm transition-all"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Email Share Card */}
            <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-slate-800 font-bold">
                  <Mail className="w-4 h-4 text-blue-600" />
                  <span>Send via Email</span>
                </div>
              </div>

              <div className="flex space-x-2">
                <input
                  type="email"
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  placeholder="client@company.com"
                  className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleOpenEmail}
                  className="px-4 py-1.5 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded-lg flex items-center space-x-1.5 shadow-sm transition-all"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send Email</span>
                </button>
              </div>
            </div>
          </div>

          {/* Copy Message Text & Actions */}
          <div className="pt-2 flex items-center justify-between border-t border-slate-200">
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center space-x-1.5 text-slate-700 hover:text-slate-900 font-semibold px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-500" />}
              <span>{copied ? 'Copied Full Proposal!' : 'Copy WhatsApp Message'}</span>
            </button>

            <div className="flex items-center space-x-2">
              {onPrint && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPrint();
                  }}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg transition-colors"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Print PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg transition-colors"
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
