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
  MessageCircle,
} from 'lucide-react';

interface ShareInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: any;
  onPrint?: () => void;
}

export const ShareInvoiceModal: React.FC<ShareInvoiceModalProps> = ({
  isOpen,
  onClose,
  invoice,
  onPrint,
}) => {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Prefill phone from customer or deal
  const [targetPhone, setTargetPhone] = useState(
    (
      invoice?.customer?.contactPhone ||
      invoice?.deal?.customer?.contactPhone ||
      ''
    ).replace(/\D/g, '')
  );

  const [targetEmail, setTargetEmail] = useState(
    invoice?.customer?.contactEmail ||
      invoice?.deal?.customer?.contactEmail ||
      ''
  );

  if (!isOpen || !invoice) return null;

  const clientName = invoice.customer?.legalName || invoice.deal?.customer?.legalName || 'Valued Client';
  const invoiceNo = invoice.invoiceNumber || '';
  const invoiceDateFormatted = new Date(invoice.invoiceDate || Date.now()).toLocaleDateString('en-IN');
  const totalAmount = Number(invoice.totalAmount || 0);
  const outstandingAmount = Number(
    invoice.outstandingAmount !== undefined ? invoice.outstandingAmount : totalAmount
  );
  const invoiceUrl = `${window.location.origin}/invoice-view/${invoice.id}`;

  const bankName = invoice.company?.bankName || 'HDFC Bank Ltd';
  const bankAccount = invoice.company?.bankAccountNumber || '50200084920194';
  const bankIfsc = invoice.company?.bankIfscCode || 'HDFC0001802';
  const bankUpi = invoice.company?.bankUpiId || 'buildrich@hdfcbank';

  // Professional WhatsApp message with link and payment instructions
  const whatsappMessage = `*BUILDRICH SCAFFOLDING - TAX INVOICE*
---------------------------------------
*Invoice No:* ${invoiceNo}
*Date:* ${invoiceDateFormatted}
*Billed To:* ${clientName}
*Invoice Amount:* ₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
*Amount Outstanding:* ₹${outstandingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
*Status:* ${invoice.status || 'ISSUED'}

📄 *VIEW / DOWNLOAD OFFICIAL TAX INVOICE PDF:*
${invoiceUrl}

---------------------------------------
🏦 *BANK PAYMENT ADVICE (FOR RTGS/NEFT/UPI):*
• *Bank:* ${bankName}
• *Account No:* ${bankAccount}
• *IFSC Code:* ${bankIfsc}
• *UPI ID:* ${bankUpi}

*PAYMENT NOTE:*
Please quote Invoice No: *${invoiceNo}* in payment advice / UTR remarks and share payment confirmation slip on this number.
---------------------------------------
*Buildrich Accounts Desk:* +91 9284 924 724 / 8788 188 985
*Email:* accounts@buildrich.in • *Web:* www.buildrich.in`;

  const handleCopyText = () => {
    navigator.clipboard.writeText(whatsappMessage);
    setCopied(true);
    toast.success('Invoice details copied to clipboard!');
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
      `Tax Invoice ${invoiceNo} - Buildrich Scaffolding - ${clientName}`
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
              <h3 className="font-bold text-base tracking-tight">Share Tax Invoice via WhatsApp & Email</h3>
              <p className="text-xs text-blue-100 font-mono">
                {invoiceNo} &bull; {clientName}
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
              <span className="font-semibold">Client / Party:</span>
              <span className="font-bold text-slate-900 text-right truncate max-w-[240px]">
                {clientName}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-semibold">Invoice Status:</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                {invoice.status || 'ISSUED'}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-semibold">Total Invoice Amount:</span>
              <span className="font-bold font-mono text-slate-900 text-sm">
                ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            {outstandingAmount > 0 && (
              <div className="flex justify-between items-center text-rose-700 bg-rose-50 p-2 rounded-lg border border-rose-200 font-bold">
                <span>Outstanding Balance Due:</span>
                <span className="font-mono text-sm">
                  ₹ {outstandingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}
          </div>

          {/* Share Channels */}
          <div className="space-y-3">
            {/* Direct Link Card */}
            <div className="border border-indigo-200 bg-indigo-50/50 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-indigo-900 font-bold">
                <span className="flex items-center space-x-1.5">
                  <ExternalLink className="w-4 h-4 text-indigo-600" />
                  <span>Public View & PDF Download Link</span>
                </span>
                <span className="text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full font-semibold">
                  Customer Portal
                </span>
              </div>
              <div className="flex items-center space-x-1.5 bg-white border border-indigo-200 rounded-lg p-2 font-mono text-[11px] text-slate-600 break-all">
                <span className="truncate flex-1">{invoiceUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(invoiceUrl);
                    setCopiedLink(true);
                    toast.success('Public invoice link copied!');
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
                  <MessageCircle className="w-4 h-4 text-emerald-600" />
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
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer"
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
                  className="px-4 py-1.5 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded-lg flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer"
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
              className="inline-flex items-center space-x-1.5 text-slate-700 hover:text-slate-900 font-semibold px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-500" />}
              <span>{copied ? 'Copied Full Details!' : 'Copy WhatsApp Message'}</span>
            </button>

            <div className="flex items-center space-x-2">
              {onPrint && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPrint();
                  }}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Print PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg transition-colors cursor-pointer"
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
