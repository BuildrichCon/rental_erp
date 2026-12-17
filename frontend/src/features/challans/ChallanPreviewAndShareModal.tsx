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
import { resolveTemplateSettings } from '../../lib/templateSettings';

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
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50/60 print:bg-white print:p-0 print:overflow-visible">
          {activeTab === 'preview' ? (() => {
              const tpl = resolveTemplateSettings(challan.company?.templateSettings, 'DC');
              const leftPartyCol = (
                <div className={`${tpl.headerPlacement === 'company-left' ? 'border-r' : ''} border-slate-800 divide-y divide-slate-800`}>
                  <div
                    className={`p-2 leading-snug flex ${
                      tpl.logoPlacement === 'top'
                        ? 'flex-col items-start space-y-1.5'
                        : tpl.logoPlacement === 'right'
                        ? 'flex-row-reverse items-start justify-between gap-2.5'
                        : 'items-start space-x-2.5'
                    }`}
                  >
                    {tpl.logoPlacement !== 'hidden' && (
                      challan.company?.logoUrl || challan.company?.iconUrl ? (
                        <img
                          src={challan.company.logoUrl || challan.company.iconUrl}
                          alt="Company Logo"
                          style={{ height: `${tpl.logoSizePx}px`, maxWidth: `${Math.round(tpl.logoSizePx * 2.2)}px` }}
                          className="object-contain border border-slate-300 p-0.5 bg-white shrink-0"
                        />
                      ) : (
                        <div
                          style={{ width: `${tpl.logoSizePx}px`, height: `${tpl.logoSizePx}px` }}
                          className="border border-slate-800 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0"
                        >
                          {challan.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
                        </div>
                      )
                    )}
                    <div>
                      <div className="font-bold" style={{ fontSize: `${tpl.baseFontSizePx + 1}px` }}>{challan.company?.legalName || 'Buildrich Scaffolding'}</div>
                      <div>{challan.company?.addressLine1 || 'Sr No. 31/5/1, Besides Akemi Business School,'}</div>
                      <div>{challan.company?.addressLine2 || 'Marunji Road, Marunji (Wakad),'}</div>
                      <div>{challan.company?.city ? `${challan.company.city} - ${challan.company.pincode || '411057'}` : 'Tal. Mulshi, Dist. Pune - 411057'}</div>
                      <div>GSTIN/UIN: <span className="font-semibold">{challan.company?.gstin || '27BXXPS0749B1Z0'}</span></div>
                      <div>State Name : {challan.company?.state || 'Maharashtra'}, Code : {challan.company?.stateCode || '27'}</div>
                    </div>
                  </div>

                  <div className="p-2 leading-snug text-black">
                    <div className="text-[10px] font-bold text-black">Consignee (Ship to)</div>
                    <div className="font-bold">{challan.deal?.customer?.legalName}</div>
                    <div>{challan.siteAddress || challan.deal?.siteAddress || challan.deal?.customer?.shippingAddress || challan.deal?.customer?.billingAddress}</div>
                    <div>{challan.deal?.siteCity || challan.deal?.customer?.shippingCity || challan.deal?.customer?.billingCity || 'Pune'}</div>
                    <div className="grid grid-cols-[90px_1fr]">
                      <span>GSTIN/UIN</span>
                      <span>: {challan.deal?.customer?.gstin || 'Unregistered / N/A'}</span>
                    </div>
                    <div className="grid grid-cols-[90px_1fr]">
                      <span>State Name</span>
                      <span>: {challan.deal?.customer?.shippingState || challan.deal?.customer?.billingState || 'Maharashtra'}, Code : {challan.deal?.customer?.shippingStateCode || challan.deal?.customer?.billingStateCode || '27'}</span>
                    </div>
                    {(challan.deal?.customer?.contactPerson || challan.deal?.customer?.contactPhone) && (
                      <div className="grid grid-cols-[90px_1fr]">
                        <span>Contact</span>
                        <span>: {[challan.deal?.customer?.contactPerson, challan.deal?.customer?.contactPhone].filter(Boolean).join(' • ')}</span>
                      </div>
                    )}
                    {challan.deal?.customer?.contactEmail && (
                      <div className="grid grid-cols-[90px_1fr]">
                        <span>Email ID</span>
                        <span className="break-all">: {challan.deal?.customer?.contactEmail}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-2 leading-snug text-black">
                    <div className="text-[10px] font-bold text-black">Buyer (Bill to)</div>
                    <div className="font-bold">{challan.deal?.customer?.legalName}</div>
                    <div>{challan.deal?.customer?.billingAddress || challan.deal?.siteAddress}</div>
                    <div>{challan.deal?.customer?.billingCity || challan.deal?.siteCity || 'Pune'}</div>
                    <div className="grid grid-cols-[90px_1fr]">
                      <span>GSTIN/UIN</span>
                      <span>: {challan.deal?.customer?.gstin || 'Unregistered / N/A'}</span>
                    </div>
                    <div className="grid grid-cols-[90px_1fr]">
                      <span>State Name</span>
                      <span>: {challan.deal?.customer?.billingState || 'Maharashtra'}, Code : {challan.deal?.customer?.billingStateCode || '27'}</span>
                    </div>
                  </div>
                </div>
              );

              const rightMetaCol = (
                <div className={`${tpl.headerPlacement === 'company-right' ? 'border-r border-black' : ''} flex flex-col text-black`}>
                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Delivery Challan No.</div>
                      <div className="font-normal text-black">{challan.challanNumber}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Dated</div>
                      <div className="font-normal text-black">{new Date(challan.challanDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-')}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Buyer&apos;s Order / Deal No.</div>
                      <div className="font-normal text-black">{challan.poNumber || challan.deal?.poNumber || challan.deal?.dealNumber || ''}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Dated</div>
                      <div className="font-normal text-black">
                        {(challan.poDate || challan.deal?.poDate || challan.deal?.createdAt)
                          ? new Date(challan.poDate || challan.deal?.poDate || challan.deal?.createdAt)
                              .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })
                              .replace(/ /g, '-')
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Vehicle No.</div>
                      <div className="font-normal text-black">{challan.vehicleNumber || '-'}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Driver Name &amp; Phone</div>
                      <div className="font-normal text-black">{challan.driverName || '-'} {challan.driverPhone ? `(${challan.driverPhone})` : ''}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 border-b border-black">
                    <div className="p-1.5 border-r border-black">
                      <div className="text-[10px] font-bold text-black">Dispatched through</div>
                      <div className="font-normal text-black">{challan.transporterName || 'Road Transport'}</div>
                    </div>
                    <div className="p-1.5">
                      <div className="text-[10px] font-bold text-black">Destination</div>
                      <div className="font-normal text-black">{challan.siteAddress || challan.deal?.siteAddress || challan.deal?.siteCity || ''}</div>
                    </div>
                  </div>

                  <div className="p-1.5 flex-1 flex flex-col">
                    <div className="text-[10px] font-bold text-black">Terms of Delivery</div>
                    <div className="text-[10px] text-black mt-0.5">Returnable Scaffolding Material - Not For Sale</div>
                    <div className="flex-1 flex items-center justify-center py-2">
                      <span
                        className="inline-block border-2 border-red-600 text-red-600 font-black uppercase tracking-widest text-[11px] px-3 py-1 rounded-xs -rotate-2 select-none"
                        style={{ color: '#dc2626', borderColor: '#dc2626' }}
                      >
                        RETURNABLE MATERIAL
                      </span>
                    </div>
                  </div>
                </div>
              );

              return (
                <div className="printable-sheet-container max-w-3xl mx-auto print:max-w-none">
                  <div
                    className="printable-sheet bg-white text-black font-sans border border-slate-300 shadow-xs min-h-[274mm] flex flex-col print:border-none print:shadow-none print:p-0"
                    style={{
                      fontFamily: 'Arial, Helvetica, sans-serif',
                      fontSize: `${tpl.baseFontSizePx}px`,
                      padding: `${tpl.sheetPaddingPx}px`,
                      color: '#000000',
                    }}
                  >
                    <div
                      className="font-bold mb-1.5 tracking-wide shrink-0"
                      style={{ fontSize: `${tpl.titleFontSizePx}px`, textAlign: tpl.titleAlignment }}
                    >
                      Delivery Challan
                    </div>
                    <div className="border border-black flex-1 flex flex-col">
                      <div className="grid grid-cols-2 border-b border-black shrink-0">
                        {tpl.headerPlacement === 'company-left' ? (
                          <>
                            {leftPartyCol}
                            {rightMetaCol}
                          </>
                        ) : (
                          <>
                            {rightMetaCol}
                            {leftPartyCol}
                          </>
                        )}
                      </div>

                      {/* Items Table */}
                      <table
                        className="border-collapse mx-auto shrink-0"
                        style={{ fontSize: `${tpl.baseFontSizePx}px`, width: `${tpl.tableWidthPct}%` }}
                      >
                        <thead>
                          <tr className="border-b border-black text-center font-normal">
                            <th className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.slColWidthPx}px` }}>Sl<br />No.</th>
                            <th className="border-r border-black text-left" style={{ padding: `${tpl.tablePaddingPx}px` }}>Description of<br />Goods / Materials</th>
                            <th className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} text-right`} style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.qtyColWidthPx}px` }}>Quantity</th>
                            {tpl.showRemarkColumn && (
                              <th className="text-left" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.remarkColWidthPx}px` }}>Remark</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {challan.items?.map((item: any, idx: number) => (
                            <tr key={item.id || idx} className="align-top">
                              <td className="border-r border-black text-center" style={{ padding: `${tpl.tablePaddingPx}px` }}>{idx + 1}</td>
                              <td className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                                <div className="font-bold">{item.material?.name}</div>
                                {item.material?.size && <div className="italic text-[10px]">{item.material.size}</div>}
                              </td>
                              <td className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} text-right font-bold`} style={{ padding: `${tpl.tablePaddingPx}px` }}>
                                {Number(item.quantity ?? item.dispatchedQty ?? 0)} {item.material?.uom || item.uom || 'Nos'}
                              </td>
                              {tpl.showRemarkColumn && (
                                <td className="text-left text-[10px] text-black" style={{ padding: `${tpl.tablePaddingPx}px` }}>
                                  {item.remarks && !/^good condition$/i.test(item.remarks.trim()) ? item.remarks : ''}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {/* Empty table space expanding to push Total & Terms to bottom of A4 page */}
                      <div
                        className="flex-1 flex mx-auto"
                        style={{ width: `${tpl.tableWidthPct}%`, minHeight: `${tpl.tableSpacerPx}px` }}
                      >
                        <div className="border-r border-black shrink-0" style={{ width: `${tpl.slColWidthPx}px` }} />
                        <div className="border-r border-black flex-1" />
                        <div
                          className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} shrink-0`}
                          style={{ width: `${tpl.qtyColWidthPx}px` }}
                        />
                        {tpl.showRemarkColumn && (
                          <div className="shrink-0" style={{ width: `${tpl.remarkColWidthPx}px` }} />
                        )}
                      </div>

                      {/* Total Row */}
                      <table
                        className="border-collapse mx-auto shrink-0"
                        style={{ fontSize: `${tpl.baseFontSizePx}px`, width: `${tpl.tableWidthPct}%` }}
                      >
                        <tbody>
                          <tr className="border-t border-b border-black font-bold">
                            <td className="border-r border-black" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.slColWidthPx}px` }}></td>
                            <td className="border-r border-black text-right font-normal" style={{ padding: `${tpl.tablePaddingPx}px` }}>Total</td>
                            <td className={`${tpl.showRemarkColumn ? 'border-r border-black' : ''} text-right`} style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.qtyColWidthPx}px` }}>
                              {challan.items?.reduce((sum: number, it: any) => sum + Number(it.quantity ?? it.dispatchedQty ?? 0), 0)} Nos
                            </td>
                            {tpl.showRemarkColumn && (
                              <td className="text-center text-[10px] font-bold" style={{ padding: `${tpl.tablePaddingPx}px`, width: `${tpl.remarkColWidthPx}px` }}>RETURNABLE MATERIAL</td>
                            )}
                          </tr>
                        </tbody>
                      </table>

                      {/* Terms & Declaration */}
                      {tpl.showTerms && (
                        <div className="p-2 border-b border-black text-[10px] shrink-0">
                          <div className="underline mb-0.5 font-semibold">Terms &amp; Conditions</div>
                          <ol className="list-decimal pl-4 space-y-0.5">
                            <li>If any scaffolding material is found damaged/scrap/lost, client has to pay replacement value.</li>
                            <li>Material should not be shifted from one site to another without permission.</li>
                            <li>Transportation (both side), loading, unloading, and installation in client scope.</li>
                          </ol>
                        </div>
                      )}

                      {/* Signatures Footer */}
                      <div className="grid grid-cols-2 shrink-0">
                        <div className="p-2 border-r border-black text-[10px] space-y-3">
                          <div>Name of Receiver: __________________________</div>
                          <div>Contact No: _______________________________</div>
                          <div>Receiver Sign &amp; Seal: _______________________</div>
                        </div>
                        <div className="p-2 flex flex-col justify-between min-h-[75px]">
                          <div className="font-bold text-[10px] text-right">for {challan.company?.legalName || 'Buildrich Scaffolding'}</div>
                          <div className="flex items-end justify-between text-[10px] mt-8 gap-2">
                            <div className="text-left">
                              <span className="font-semibold">Prepared By:</span> {challan.createdByName || 'Store Dept'}
                            </div>
                            <div className="text-right">Authorised Signatory</div>
                          </div>
                        </div>
                      </div>
                    </div>
                    {tpl.showFooterNote && (
                      <div className="text-center text-[10px] text-slate-700 mt-1.5">
                        This is a Computer Generated Delivery Challan
                      </div>
                    )}
                  </div>
                </div>
              );
              })() : (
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
