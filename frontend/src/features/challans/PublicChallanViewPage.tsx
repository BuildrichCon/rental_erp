import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { resolveConsignee } from '../../lib/consignee';
import {
  Printer,
  Download,
  Send,
  Building2,
  CheckCircle2,
  AlertCircle,
  Phone,
  FileCheck,
} from 'lucide-react';

export const PublicChallanViewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [challan, setChallan] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      fetchChallan(id);
    }
  }, [id]);

  const fetchChallan = async (challanId: string) => {
    try {
      setLoading(true);
      const apiBase = import.meta.env.VITE_API_URL || '/api/v1';
      const res = await fetch(`${apiBase}/delivery-challans/public/${challanId}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Challan not found');
      }
      setChallan(data.challan);
    } catch (err: any) {
      setError(err.message || 'Failed to load delivery challan.');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSendBackWhatsApp = () => {
    const challanNo = challan?.challanNumber || '';
    const customer = challan?.deal?.customer?.legalName || '';
    const msg = encodeURIComponent(
      `Hello Buildrich Scaffolding, here is the stamped and signed copy of Delivery Challan ${challanNo} for ${customer}. Please find the attached document.`
    );
    window.open(`https://wa.me/919284924724?text=${msg}`, '_blank');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-2xl shadow-xl flex items-center space-x-3 text-slate-600">
          <div className="w-5 h-5 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
          <span className="font-semibold text-sm">Loading official Delivery Challan...</span>
        </div>
      </div>
    );
  }

  if (error || !challan) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-800">Delivery Challan Not Found</h2>
          <p className="text-xs text-slate-500">
            The link you followed may be invalid or expired. Please contact Buildrich Scaffolding support.
          </p>
        </div>
      </div>
    );
  }

  const totalQty = challan.items?.reduce((s: number, i: any) => s + i.quantity, 0) || 0;

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 font-sans">
      {/* Top Action Bar (hidden on print) */}
      <div className="max-w-4xl mx-auto mb-6 bg-white rounded-2xl shadow-lg border border-slate-200 p-4 no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-slate-900 text-white rounded-xl flex items-center justify-center font-black text-lg">
              BS
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900">
                BUILDRICH SCAFFOLDING &bull; Delivery Challan
              </h2>
              <p className="text-xs text-slate-500 font-mono">
                {challan.challanNumber} &bull; Date: {new Date(challan.challanDate).toLocaleDateString('en-GB')}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download / Save PDF</span>
            </button>

            <button
              onClick={handleSendBackWhatsApp}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer"
              title="Send stamped copy back via WhatsApp"
            >
              <Send className="w-4 h-4" />
              <span>Send Stamped Copy on WhatsApp</span>
            </button>
          </div>
        </div>

        {/* Customer Instruction Alert */}
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex items-start space-x-2.5 text-xs text-sky-900">
          <FileCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <p>
            <strong>Customer Instructions:</strong> Please click <strong>"Download / Save PDF"</strong> above to save or print this Delivery Challan. Verify all materials received at site, sign & stamp with your company seal, and reply on WhatsApp with a clear photo or scanned PDF of the stamped copy.
          </p>
        </div>
      </div>

      {/* Official Printable Delivery Challan Document */}
      <div className="max-w-4xl mx-auto bg-white shadow-xl rounded-none p-6 border-2 border-slate-900 text-slate-900 text-xs relative printable-sheet">
        {/* Header */}
        <div className="flex justify-between border-b-2 border-slate-900 pb-3">
          <div className="flex items-center space-x-3">
            {challan.company?.logoUrl || challan.company?.iconUrl ? (
              <img
                src={challan.company.logoUrl || challan.company.iconUrl}
                alt="Company Logo"
                className="h-14 max-w-[150px] object-contain rounded border border-slate-300 p-1 bg-white"
              />
            ) : (
              <div className="w-12 h-12 bg-slate-900 text-white flex items-center justify-center font-black text-xl rounded">
                {challan.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
              </div>
            )}
            <div>
              <h1 className="text-xl font-black tracking-wider uppercase">
                {challan.company?.legalName || 'BUILDRICH SCAFFOLDING'}
              </h1>
              <p className="text-[10px] text-slate-600 font-medium">
                {challan.company?.addressLine1 || 'Sr. No. 31/5/1, Besides Akemi Business School, Marunji Road'}
              </p>
              <p className="text-[10px] text-slate-600 font-medium">
                {challan.company?.addressLine2 || 'Marunji (Wakad), Tal - Mulshi, Dist- Pune - 411057'}
              </p>
              <p className="text-[10px] text-slate-600">
                Contact: 9284 924 724, 8788 188 985 | Email: rental@buildrich.in | Web: www.buildrich.in
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="inline-block bg-slate-900 text-white font-black text-sm px-4 py-1 uppercase rounded-sm tracking-widest">
              Delivery Challan
            </div>
          </div>
        </div>

        {/* Customer & Vehicle Metadata Box (2-column layout) */}
        <div className="grid grid-cols-2 border-b-2 border-slate-900 text-[11px]">
          {/* Left Column: Customer (Bill to) & Consignee (Ship to) */}
          <div className="p-2 border-r-2 border-slate-900 space-y-1.5">
            {(() => {
              const consignee = resolveConsignee(
                challan.deal,
                challan.deal?.customer,
                challan.siteAddress
              );
              return (
                <>
                  <div className="space-y-0.5 pb-1.5 border-b border-dashed border-slate-300">
                    <span className="text-[9px] uppercase font-bold text-slate-500 block">Consignee (Ship to):</span>
                    <div>
                      <strong className="text-xs uppercase">{consignee.name}</strong>
                    </div>
                    <div className="text-slate-600">{[consignee.address, consignee.city].filter(Boolean).join(', ')}</div>
                    <div>
                      <span className="font-bold">GSTIN: </span>
                      <span>{consignee.gstin}</span>
                    </div>
                    <div>
                      <span className="font-bold">State: </span>
                      <span>{consignee.state} ({consignee.stateCode})</span>
                    </div>
                    {(consignee.contactPerson || consignee.contactPhone || consignee.email) && (
                      <div>
                        <span className="font-bold">Contact Detail: </span>
                        <span>{[consignee.contactPerson, consignee.contactPhone, consignee.email].filter(Boolean).join(' • ')}</span>
                      </div>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[9px] uppercase font-bold text-slate-500 block">Buyer (Bill to):</span>
                    <div>
                      <strong className="text-xs uppercase">{challan.deal?.customer?.legalName}</strong>
                    </div>
                    <div className="text-slate-600">{challan.deal?.customer?.billingAddress}</div>
                    <div>
                      <span className="font-bold">GSTIN: </span>
                      <span>{challan.deal?.customer?.gstin || 'N/A'}</span>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Right Column: Challan & Transport Details */}
          <div className="p-2 space-y-1">
            <div className="grid grid-cols-2">
              <span className="font-bold">Challan No.: </span>
              <strong className="font-mono text-xs">{challan.challanNumber}</strong>
            </div>
            <div className="grid grid-cols-2">
              <span className="font-bold">Challan Date: </span>
              <span>{new Date(challan.challanDate).toLocaleDateString('en-GB')}</span>
            </div>
            <div className="grid grid-cols-2">
              <span className="font-bold">Vehicle No.: </span>
              <strong className="font-mono">{challan.vehicleNumber}</strong>
            </div>
            <div className="grid grid-cols-2">
              <span className="font-bold">Driver Name: </span>
              <span>{challan.driverName}</span>
            </div>
            <div className="grid grid-cols-2">
              <span className="font-bold">Mob No.: </span>
              <span>{challan.driverPhone}</span>
            </div>
            <div className="grid grid-cols-2">
              <span className="font-bold">Transporter: </span>
              <strong className="uppercase">{challan.transporter}</strong>
            </div>
          </div>
        </div>

        {/* Items Table */}
        <div className="relative min-h-[220px]">
          {/* Watermark */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-10">
            <span className="text-5xl font-black text-red-600 tracking-widest border-4 border-red-600 p-4 rotate-[-15deg]">
              RETURNABLE MATERIAL
            </span>
          </div>

          <table className="w-full text-left text-[11px] border-collapse relative z-10">
            <thead>
              <tr className="border-b-2 border-slate-900 bg-slate-50 font-bold">
                <th className="p-2 border-r-2 border-slate-900 w-12 text-center">Sr.No.</th>
                <th className="p-2 border-r-2 border-slate-900">Description of Goods</th>
                <th className="p-2 border-r-2 border-slate-900 w-20 text-center">Qty</th>
                <th className="p-2 border-r-2 border-slate-900 w-20 text-center">Unit</th>
                <th className="p-2">Remark</th>
              </tr>
            </thead>
            <tbody>
              {challan.items?.map((item: any, idx: number) => (
                <tr key={item.id} className="border-b border-slate-200">
                  <td className="p-2 border-r-2 border-slate-900 text-center">{idx + 1}</td>
                  <td className="p-2 border-r-2 border-slate-900 font-medium">
                    {item.material?.name} {item.material?.size ? `(${item.material.size})` : ''}
                  </td>
                  <td className="p-2 border-r-2 border-slate-900 text-center font-bold">
                    {item.quantity}
                  </td>
                  <td className="p-2 border-r-2 border-slate-900 text-center">{item.uom || 'Nos'}</td>
                  <td className="p-2">{item.remarks || ''}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-b-2 border-slate-900 font-bold bg-slate-50">
                <td colSpan={2} className="p-2 border-r-2 border-slate-900 text-right">
                  Total Qty
                </td>
                <td className="p-2 border-r-2 border-slate-900 text-center text-sm font-bold">
                  {totalQty}
                </td>
                <td className="p-2 border-r-2 border-slate-900 text-center">Nos</td>
                <td className="p-2"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Terms and Warning Declaration */}
        <div className="grid grid-cols-2 border-t-2 border-b-2 border-slate-900 mt-4 text-[10px]">
          <div className="p-2 border-r-2 border-slate-900 space-y-1">
            <div className="font-bold underline uppercase">Terms & Conditions:</div>
            {challan.company?.termsAndConditions ? (
              <div className="text-slate-700 whitespace-pre-line leading-relaxed font-sans text-[9px]">
                {challan.company.termsAndConditions}
              </div>
            ) : (
              <ol className="list-decimal list-inside space-y-0.5 text-slate-700">
                <li>If any scaffolding material found damaged/scrap/lost then you have to pay charges of new material.</li>
                <li>Material Should not be shifted from one site to another site without our permission.</li>
                <li>Transportation (Both side), Loading, Unloading, Installation, Removing in Client scope.</li>
              </ol>
            )}
          </div>
          <div className="p-3 text-center flex flex-col justify-center items-center bg-slate-50/60 font-black tracking-widest text-red-700 space-y-1">
            <div className="text-sm border-b border-red-300 pb-0.5 w-full">RETURNABLE MATERIAL</div>
            <div className="text-xs">NOT FOR SALES</div>
            <div className="text-xs">DO NOT MODIFY OUR MATERIAL</div>
          </div>
        </div>

        {/* Signatures Area */}
        <div className="grid grid-cols-3 border-b-2 border-slate-900 text-[10px] min-h-[85px]">
          <div className="p-2 border-r-2 border-slate-900 flex flex-col justify-between">
            <div>
              <div>Name of Receiver: ________________________</div>
              <div className="mt-1">Contact No: ____________________________</div>
            </div>
            <div className="font-bold">Receiver Sign. : ______________________</div>
          </div>

          <div className="p-2 border-r-2 border-slate-900 flex flex-col justify-end text-center">
            <span className="font-bold text-slate-400">Customer Seal / Stamp</span>
          </div>

          <div className="p-2 flex flex-col justify-between text-right">
            <div className="text-[10px] font-bold uppercase">
              For {challan.company?.legalName || 'BUILDRICH SCAFFOLDING'}
            </div>
            <div className="font-bold mt-8">Authorised Signatory</div>
          </div>
        </div>

        <div className="text-center text-[9px] text-slate-400 mt-2">
          This is a computer generated document issued by Buildrich Scaffolding Rental ERP.
        </div>
      </div>
    </div>
  );
};

