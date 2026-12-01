import React, { useState } from 'react';
import {
  X,
  Share2,
  Printer,
  Copy,
  Check,
  Send,
  Mail,
  FileText,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface ChallanPreviewAndShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  challan: any;
  initialTab?: 'preview' | 'share';
  onPrint?: () => void;
}

export const ChallanPreviewAndShareModal: React.FC<ChallanPreviewAndShareModalProps> = ({
  isOpen,
  onClose,
  challan,
  initialTab = 'preview',
  onPrint,
}) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'preview' | 'share'>(initialTab);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const defaultPhone = (challan?.deal?.customer?.contactPhone || challan?.driverPhone || '').replace(/\D/g, '');
  const [phone, setPhone] = useState(defaultPhone);
  const [email, setEmail] = useState(challan?.deal?.customer?.contactEmail || '');

  if (!isOpen || !challan) return null;

  const customerName = challan.deal?.customer?.legalName || challan.customerName || 'Valued Customer';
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
        `${idx + 1}. ${i.material?.name || 'Material'} ${i.material?.size ? `(${i.material.size})` : ''} - ${i.quantity} ${i.material?.uom || i.uom || 'Nos'}`
    ) || [];

  const totalQty = challan.items?.reduce((s: number, i: any) => s + i.quantity, 0) || 0;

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

  const handleCopyLink = () => {
    navigator.clipboard.writeText(challanUrl);
    setCopiedLink(true);
    toast.success('Public challan link copied to clipboard!');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(whatsappMessage);
    setCopiedText(true);
    toast.success('Full WhatsApp message copied to clipboard!');
    setTimeout(() => setCopiedText(false), 2500);
  };

  const handleOpenWhatsApp = () => {
    const cleanPhone = phone.replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const url = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(whatsappMessage)}`;
    window.open(url, '_blank');
  };

  const handleOpenEmail = () => {
    const subject = encodeURIComponent(`Delivery Challan ${challanNo} - Buildrich Scaffolding - ${customerName}`);
    const body = encodeURIComponent(whatsappMessage);
    window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
  };

  const handlePrintAction = () => {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden border border-slate-200 flex flex-col animate-in fade-in zoom-in-95 duration-150 print:shadow-none print:border-none print:max-w-none print:max-h-none print:rounded-none print:overflow-visible">
        {/* Modal Header with Tabs */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between shrink-0 no-print">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1.5">
              <span className="font-mono text-xs font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                {challanNo}
              </span>
              <span className="text-sm font-semibold text-slate-900">Delivery challan</span>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 ml-2">
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center space-x-1.5 cursor-pointer ${
                  activeTab === 'preview'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Challan preview</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('share')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center space-x-1.5 cursor-pointer ${
                  activeTab === 'share'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share & send</span>
              </button>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handlePrintAction}
              className="hidden sm:inline-flex items-center space-x-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md border border-slate-200 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50/60">
          {activeTab === 'preview' ? (
            /* PREVIEW TAB: Official Challan Sheet */
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="bg-white rounded-lg border border-slate-300 p-6 shadow-xs font-sans text-xs text-slate-900 space-y-4">
                {/* Header Section */}
                <div className="flex justify-between border-b-2 border-slate-900 pb-3">
                  <div className="flex items-start space-x-3">
                    <div className="w-11 h-11 bg-slate-900 text-white flex items-center justify-center font-black text-lg rounded shrink-0">
                      BS
                    </div>
                    <div>
                      <h2 className="text-base font-black tracking-wider uppercase text-slate-900">
                        {challan.company?.legalName || 'BUILDRICH SCAFFOLDING'}
                      </h2>
                      <p className="text-[11px] text-slate-600">
                        Sr. No. 31/5/1, Besides Akemi Business School, Marunji Road, Wakad, Pune - 411057
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Yard Desk: 9284 924 724 &bull; Email: rental@buildrich.in &bull; Web: www.buildrich.in
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="inline-block bg-slate-900 text-white font-bold text-xs px-3 py-1 uppercase rounded tracking-wider">
                      Delivery Challan
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 mt-1">Outward Dispatch</div>
                  </div>
                </div>

                {/* Meta details grid */}
                <div className="grid grid-cols-2 border border-slate-300 rounded overflow-hidden text-[11px]">
                  <div className="p-3 border-r border-slate-300 space-y-1 bg-white">
                    <div>
                      <span className="text-slate-500">Client / Consignee:</span>{' '}
                      <strong className="text-slate-900 uppercase font-semibold">{customerName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Site address:</span>{' '}
                      <span className="text-slate-800">{siteAddress}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Contact:</span>{' '}
                      <span className="text-slate-800 font-mono">
                        {challan.deal?.customer?.contactPerson || 'Site Incharge'} ({challan.deal?.customer?.contactPhone || 'N/A'})
                      </span>
                    </div>
                  </div>

                  <div className="p-3 space-y-1 bg-slate-50/50">
                    <div className="flex justify-between font-mono">
                      <span className="font-sans text-slate-500">Challan No:</span>
                      <strong className="text-slate-900">{challanNo}</strong>
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="font-sans text-slate-500">Date:</span>
                      <span>{dateFormatted}</span>
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="font-sans text-slate-500">Vehicle:</span>
                      <strong className="text-slate-900">{vehicleNo}</strong>
                    </div>
                    <div className="flex justify-between font-mono">
                      <span className="font-sans text-slate-500">Driver:</span>
                      <span>{driverName} {driverPhone ? `(${driverPhone})` : ''}</span>
                    </div>
                  </div>
                </div>

                {/* Materials List */}
                <div className="border border-slate-300 rounded overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 border-b border-slate-300 text-slate-700 font-semibold">
                      <tr>
                        <th className="py-2 px-3 w-12 text-center">#</th>
                        <th className="py-2 px-3">Description of materials</th>
                        <th className="py-2 px-3 w-24 text-center">Dispatch Qty</th>
                        <th className="py-2 px-3 w-20 text-center">UOM</th>
                        <th className="py-2 px-3 w-32 text-center">Condition</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {challan.items?.map((item: any, idx: number) => (
                        <tr key={item.id || idx}>
                          <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {item.material?.name || item.materialName || 'Material'}
                            {item.material?.size ? ` (${item.material.size})` : ''}
                          </td>
                          <td className="py-2 px-3 text-center font-bold font-mono text-slate-900">
                            {item.quantity}
                          </td>
                          <td className="py-2 px-3 text-center text-slate-600 text-[11px]">
                            {item.material?.uom || item.uom || 'Nos'}
                          </td>
                          <td className="py-2 px-3 text-center text-slate-500 text-[11px]">
                            {item.remarks || 'Sound Condition'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-300 font-semibold text-slate-900">
                      <tr>
                        <td colSpan={2} className="py-2 px-3 text-right">
                          Total items:
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold">
                          {totalQty} Nos
                        </td>
                        <td colSpan={2}></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Signatures footer */}
                <div className="pt-6 grid grid-cols-3 gap-4 text-center text-[11px] text-slate-500">
                  <div className="border-t border-slate-300 pt-1">
                    Store Yard Dispatcher
                  </div>
                  <div className="border-t border-slate-300 pt-1">
                    Driver / Transporter
                  </div>
                  <div className="border-t border-slate-300 pt-1 font-medium text-slate-700">
                    Receiver Stamp & Signature
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* SHARE TAB: WhatsApp / Email / Public Link */
            <div className="max-w-xl mx-auto space-y-4">
              {/* Summary Card */}
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <span className="text-slate-500">Recipient</span>
                  <span className="font-semibold text-slate-900">{customerName}</span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <span className="text-slate-500">Site location</span>
                  <span className="text-slate-700 truncate max-w-xs">{siteAddress}</span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <span className="text-slate-500">Vehicle & driver</span>
                  <span className="text-slate-700 font-mono">{vehicleNo} &bull; {driverName}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Total dispatched</span>
                  <span className="font-mono font-bold text-slate-900">{totalQty} Nos</span>
                </div>
              </div>

              {/* Public Link Card */}
              <div className="border border-slate-200 bg-white rounded-lg p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Public view & PDF download link
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                    Client portal
                  </span>
                </div>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    readOnly
                    value={challanUrl}
                    className="crm-control text-xs font-mono bg-slate-50 text-slate-700 flex-1 truncate"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center space-x-1 shrink-0"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                  </button>
                </div>
              </div>

              {/* WhatsApp Share Card */}
              <div className="border border-slate-200 bg-white rounded-lg p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Share on WhatsApp
                  </span>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-medium">
                    1-click send
                  </span>
                </div>
                <div className="flex space-x-2">
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="Recipient WhatsApp phone number"
                    className="crm-control text-xs font-mono bg-white flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-md flex items-center space-x-1.5 transition-colors cursor-pointer shrink-0 text-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send WhatsApp</span>
                  </button>
                </div>
              </div>

              {/* Email Share Card */}
              <div className="border border-slate-200 bg-white rounded-lg p-3.5 space-y-2">
                <span className="text-xs font-semibold text-slate-900">
                  Send via email
                </span>
                <div className="flex space-x-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="crm-control text-xs bg-white flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleOpenEmail}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center space-x-1.5 shrink-0"
                  >
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    <span>Send email</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 px-5 border-t border-slate-200 bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer flex items-center space-x-1"
            >
              {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
              <span>{copiedText ? 'Copied message' : 'Copy message text'}</span>
            </button>
            <a
              href={challanUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center space-x-1 text-xs text-slate-600 hover:text-slate-900 hover:underline"
            >
              <ExternalLink className="w-3 h-3 text-slate-400" />
              <span>Open client view</span>
            </a>
          </div>

          <div className="flex items-center space-x-2">
            {activeTab === 'preview' ? (
              <button
                type="button"
                onClick={() => setActiveTab('share')}
                className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer flex items-center space-x-1.5 shadow-2xs"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Continue to share</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer flex items-center space-x-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View preview</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium rounded-md bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
