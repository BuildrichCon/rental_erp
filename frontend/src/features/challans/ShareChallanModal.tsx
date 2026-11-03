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
  Truck,
  FileText,
  ExternalLink,
} from 'lucide-react';

interface ShareChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  challan: any;
  onPrint?: () => void;
}

export const ShareChallanModal: React.FC<ShareChallanModalProps> = ({
  isOpen,
  onClose,
  challan,
  onPrint,
}) => {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [targetPhone, setTargetPhone] = useState(
    challan?.deal?.customer?.contactPhone?.replace(/\D/g, '') || ''
  );
  const [targetEmail, setTargetEmail] = useState(
    challan?.deal?.customer?.contactEmail || ''
  );

  if (!isOpen || !challan) return null;

  const customerName = challan.deal?.customer?.legalName || 'Valued Customer';
  const siteAddress = challan.siteAddress || 'Site';
  const challanNo = challan.challanNumber || '';
  const dateFormatted = new Date(challan.challanDate || Date.now()).toLocaleDateString('en-IN');
  const vehicleNo = challan.vehicleNumber || 'N/A';
  const driverName = challan.driverName || 'Driver';
  const driverPhone = challan.driverPhone || '';
  const transporter = challan.transporter || 'Self / Company Vehicle';
  const challanUrl = `${window.location.origin}/challan-view/${challan.id}`;

  const itemsList =
    challan.items?.map(
      (i: any, idx: number) =>
        `${idx + 1}. ${i.material?.name || 'Material'} ${i.material?.size ? `(${i.material.size})` : ''} - ${i.quantity} ${i.uom || 'Nos'}`
    ) || [];

  const totalQty = challan.items?.reduce((s: number, i: any) => s + i.quantity, 0) || 0;

  // Professional WhatsApp message format with PDF Download Link
  const whatsappMessage = `*BUILDRICH SCAFFOLDING - DELIVERY CHALLAN*
---------------------------------------
*Challan No:* ${challanNo}
*Date:* ${dateFormatted}
*Customer:* ${customerName}
*Site Address:* ${siteAddress}

*TRANSPORT DETAILS:*
• *Vehicle No:* ${vehicleNo}
• *Driver:* ${driverName} (${driverPhone})
• *Transporter:* ${transporter}

*DISPATCHED MATERIALS:*
${itemsList.join('\n')}
*Total Quantity:* ${totalQty} Nos

---------------------------------------
📥 *DOWNLOAD OFFICIAL CHALLAN PDF:*
${challanUrl}

*ACTION REQUIRED:*
1. Click the link above to view and download your Delivery Challan PDF.
2. Verify materials received at site, sign & stamp with your company seal.
3. Reply to this WhatsApp message with a photo or PDF of the stamped challan copy.
---------------------------------------
*Buildrich Store Yard:* +91 9284 924 724 / 8788 188 985
*Web:* www.buildrich.in`;

  const handleCopyText = () => {
    navigator.clipboard.writeText(whatsappMessage);
    setCopied(true);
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
      `Delivery Challan ${challanNo} - Scaffolding Dispatch - ${customerName}`
    );
    const body = encodeURIComponent(whatsappMessage);
    window.location.href = `mailto:${targetEmail}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-gradient-to-r from-sky-700 to-indigo-800 text-white p-5 flex justify-between items-start">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-sm flex items-center justify-center border border-white/20">
              <Share2 className="w-5 h-5 text-sky-200" />
            </div>
            <div>
              <h3 className="font-bold text-base tracking-tight">Share Delivery Challan</h3>
              <p className="text-xs text-sky-100 font-mono">
                {challanNo} &bull; {customerName}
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
              <span className="font-semibold">Site Delivery:</span>
              <span className="font-bold text-slate-800 text-right truncate max-w-[240px]">
                {siteAddress}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-semibold">Transport / Vehicle:</span>
              <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-800">
                {vehicleNo} ({driverName})
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-semibold">Materials Count:</span>
              <span className="font-bold text-sky-700">
                {challan.items?.length || 0} items &bull; {totalQty} Nos
              </span>
            </div>
          </div>

          {/* Share Action Channels */}
          <div className="space-y-3">
            {/* Direct PDF Link Card */}
            <div className="border border-indigo-200 bg-indigo-50/50 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-indigo-900 font-bold">
                <div className="flex items-center space-x-1.5">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Customer PDF Download Link</span>
                </div>
                <span className="text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded font-mono">
                  No Login Required
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  readOnly
                  value={challanUrl}
                  className="flex-1 px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-[11px] font-mono text-slate-700 select-all"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(challanUrl);
                    toast.success('PDF Download Link copied to clipboard!');
                  }}
                  className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs flex items-center space-x-1 shadow-sm"
                  title="Copy Link to Clipboard"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
                <a
                  href={challanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-indigo-700 border border-indigo-300 rounded-lg font-bold text-xs flex items-center space-x-1"
                  title="Open Preview in New Tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open</span>
                </a>
              </div>
            </div>

            {/* WhatsApp Option */}
            <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                  <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                    <Send className="w-3.5 h-3.5 -rotate-45" />
                  </div>
                  <span>WhatsApp Share</span>
                </div>
                <span className="text-[10px] text-emerald-700 font-semibold uppercase tracking-wider">
                  Direct to Client
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="relative flex-1">
                  <Phone className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={targetPhone}
                    onChange={(e) => setTargetPhone(e.target.value)}
                    placeholder="Recipient WhatsApp Mobile (10 digits)"
                    className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleOpenWhatsApp}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-sm flex items-center space-x-1.5 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send WhatsApp</span>
                </button>
              </div>
            </div>

            {/* Email Option */}
            <div className="border border-sky-200 bg-sky-50/50 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-sky-900 font-bold">
                  <div className="w-6 h-6 rounded-full bg-sky-600 text-white flex items-center justify-center">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <span>Email Challan Notice</span>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="email"
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  placeholder="Customer billing / site email"
                  className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleOpenEmail}
                  className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-lg shadow-sm flex items-center space-x-1.5 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send Email</span>
                </button>
              </div>
            </div>

            {/* Print / Save PDF & Copy Text Row */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onPrint) onPrint();
                }}
                className="flex items-center justify-center space-x-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow transition-colors"
              >
                <Printer className="w-4 h-4 text-sky-400" />
                <span>Print / Save PDF</span>
              </button>

              <button
                type="button"
                onClick={handleCopyText}
                className="flex items-center justify-center space-x-2 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl border border-slate-300 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-500" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Formatted Message Preview */}
          <div className="mt-2">
            <span className="text-[11px] font-semibold text-slate-500 block mb-1">
              Message Preview:
            </span>
            <div className="bg-slate-100 p-2.5 rounded-lg border border-slate-200 font-mono text-[10px] text-slate-700 whitespace-pre-wrap max-h-32 overflow-y-auto">
              {whatsappMessage}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

