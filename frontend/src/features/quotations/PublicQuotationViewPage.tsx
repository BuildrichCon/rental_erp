import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiRequest, resolveFileUrl } from '../../lib/api';
import {
  Printer,
  Building2,
  FileText,
  Phone,
  Mail,
  MapPin,
  Calendar,
  CheckCircle2,
  ShieldCheck,
  Download,
} from 'lucide-react';

export const PublicQuotationViewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [quotation, setQuotation] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest(`/quotations/public/${id}`)
      .then((res) => {
        if (res.quotation) {
          setQuotation(res.quotation);
        } else {
          setError('Quotation document not found');
        }
      })
      .catch((err) => {
        console.error(err);
        setError(err.message || 'Failed to load quotation');
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 text-white">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-3"></div>
        <div className="font-bold text-sm">Loading Commercial Quotation...</div>
      </div>
    );
  }

  if (error || !quotation) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 text-white text-center">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold text-xl mb-3">
          ✕
        </div>
        <h2 className="text-xl font-bold">Quotation Not Found</h2>
        <p className="text-xs text-slate-400 mt-1 max-w-sm">
          {error || 'The requested quotation link may be invalid or expired. Please contact Buildrich Scaffolding.'}
        </p>
        <Link
          to="/login"
          className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all"
        >
          Go to Portal
        </Link>
      </div>
    );
  }

  const clientName = quotation.customer?.legalName || quotation.lead?.customerName || 'Valued Client';
  const siteAddress = quotation.siteAddress || quotation.customer?.shippingAddress || 'Site Delivery Scope';
  const company = quotation.company;

  return (
    <div className="min-h-screen bg-slate-900 py-8 px-4 sm:px-6 lg:px-8">
      {/* Top Floating Action Bar */}
      <div className="max-w-4xl mx-auto mb-4 flex items-center justify-between no-print">
        <div className="flex items-center space-x-2 text-white">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-xs">
            BS
          </div>
          <div>
            <span className="font-bold text-xs block">BUILDRICH SCAFFOLDING</span>
            <span className="text-[10px] text-slate-400">Commercial Rental Proposal</span>
          </div>
        </div>

        <button
          onClick={() => window.print()}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md transition-all cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      {/* Official Printable Sheet */}
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-2xl p-8 border border-slate-200 text-slate-800 printable-sheet min-h-[268mm] print:min-h-[268mm] flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
          <div className="flex items-center space-x-3">
            {company?.logoUrl || company?.iconUrl ? (
              <img
                src={resolveFileUrl(company.logoUrl || company.iconUrl)}
                alt="Company Logo"
                className="h-14 max-w-[150px] object-contain rounded border border-slate-300 p-1 bg-white"
              />
            ) : (
              <div className="w-12 h-12 bg-slate-900 text-white flex items-center justify-center font-black text-xl rounded">
                {company?.code?.substring(0, 2).toUpperCase() || 'BS'}
              </div>
            )}
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-2xl font-black uppercase tracking-tight text-slate-900">
                  {company?.legalName || 'BUILDRICH SCAFFOLDING'}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 border border-slate-900 rounded">
                  ENTERPRISE ERP
                </span>
              </div>
              <p className="text-xs text-slate-600 max-w-md mt-1">
                {[company?.addressLine1, company?.addressLine2, company?.city, company?.state, company?.pincode]
                  .filter(Boolean)
                  .join(', ') || 'Marunji Road, Marunji (Wakad), Mulshi, Pune - 411057'}
              </p>
              <div className="text-xs font-mono font-bold mt-1 text-slate-700 space-x-3">
                <span>GSTIN: {company?.gstin || '27BXXPS0749R1Z0'}</span>
                <span>Mob: {company?.phone || '9284924724'}</span>
                <span>Email: {company?.email || 'rental@buildrich.in'}</span>
              </div>
            </div>
          </div>

          <div className="text-right border border-slate-300 rounded p-2.5 bg-slate-50 text-xs">
            <div className="font-black text-sm text-blue-900 font-mono">{quotation.quotationNumber}</div>
            <div className="text-slate-500 text-[11px] mt-0.5">
              Date: {new Date(quotation.quotationDate).toLocaleDateString('en-GB')}
            </div>
            <div className="text-rose-600 font-semibold text-[10px]">
              Valid Until: {new Date(quotation.validUntilDate).toLocaleDateString('en-GB')}
            </div>
          </div>
        </div>

        {/* Title */}
        <div className="text-center py-2.5 my-3 bg-slate-100 border border-slate-300 font-black tracking-widest text-sm uppercase">
          COMMERCIAL RENTAL RATE QUOTATION
        </div>

        {/* Party Details */}
        <div className="grid grid-cols-2 gap-6 text-xs mb-6">
          <div className="border border-slate-300 rounded-lg p-3 space-y-1">
            <span className="font-bold text-slate-500 uppercase text-[10px] block">M/S. CLIENT / PROPONENT</span>
            <div className="font-black text-slate-900 text-sm">{clientName}</div>
            {quotation.customer?.billingAddress && (
              <div className="text-slate-600 text-[11px]">{quotation.customer.billingAddress}</div>
            )}
            {quotation.customer?.contactPhone && (
              <div className="text-slate-600 text-[11px]">Phone: {quotation.customer.contactPhone}</div>
            )}
            {quotation.customer?.gstin && (
              <div className="text-slate-700 font-mono text-[11px]">GSTIN: {quotation.customer.gstin}</div>
            )}
          </div>

          <div className="border border-slate-300 rounded-lg p-3 space-y-1">
            <span className="font-bold text-slate-500 uppercase text-[10px] block">PROJECT SITE & LOGISTICS</span>
            <div className="font-bold text-slate-800">{siteAddress}</div>
            <div className="text-slate-600 text-[11px]">Proposed Rental Duration: {quotation.tenureDurationDays || 30} Days</div>
            <div className="text-slate-600 text-[11px]">Advance Deposit: ₹ {Number(quotation.advanceDepositRequired).toLocaleString('en-IN')}</div>
          </div>
        </div>

        {/* Rate Sheet */}
        <div className="mb-4 flex-1 flex flex-col">
          <table className="w-full text-left text-xs border-collapse border border-slate-300 flex-1 h-full">
            <thead>
              <tr className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                <th className="p-2 border-r border-slate-300 w-12 text-center">Sr</th>
                <th className="p-2 border-r border-slate-300">Material Description</th>
                <th className="p-2 border-r border-slate-300 text-center w-20">HSN</th>
                <th className="p-2 border-r border-slate-300 text-center w-24">Qty</th>
                <th className="p-2 border-r border-slate-300 text-right w-28">Rate / Mo (₹)</th>
                <th className="p-2 border-r border-slate-300 text-right w-28">Rate / Day (₹)</th>
                <th className="p-2 text-right w-32">Total (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {quotation.items.map((it: any, idx: number) => (
                <tr key={idx}>
                  <td className="p-2 border-r border-slate-300 text-center text-slate-500">{idx + 1}</td>
                  <td className="p-2 border-r border-slate-300 font-bold text-slate-900">
                    {it.material?.name} {it.material?.size ? `(${it.material?.size})` : ''}
                  </td>
                  <td className="p-2 border-r border-slate-300 text-center font-mono text-slate-600">
                    {it.material?.hsnCode || '995457'}
                  </td>
                  <td className="p-2 border-r border-slate-300 text-center font-bold font-mono">
                    {it.quantity} Nos
                  </td>
                  <td className="p-2 border-r border-slate-300 text-right font-mono font-semibold">
                    ₹ {Number(it.proposedMonthlyRate).toFixed(2)}
                  </td>
                  <td className="p-2 border-r border-slate-300 text-right font-mono text-slate-600">
                    ₹ {Number(it.proposedDailyRate).toFixed(2)}
                  </td>
                  <td className="p-2 text-right font-mono font-bold text-slate-900">
                    ₹ {(it.quantity * it.proposedMonthlyRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
              {/* Expanding spacer row so the table fills the full A4 page height */}
              <tr style={{ height: '100%' }}>
                <td className="border-r border-slate-300" style={{ height: `${Math.max(100, 290 - quotation.items.length * 36)}px` }} />
                <td className="border-r border-slate-300" />
                <td className="border-r border-slate-300" />
                <td className="border-r border-slate-300" />
                <td className="border-r border-slate-300" />
                <td className="border-r border-slate-300" />
                <td />
              </tr>
            </tbody>
            <tfoot className="border-t-2 border-slate-900 font-bold bg-slate-50">
              <tr
                style={{
                  backgroundColor: '#ffff00',
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
                className="border-b border-slate-900 text-[11px] font-bold text-black italic"
              >
                <td colSpan={6} className="p-2 text-left leading-snug border-r border-slate-900">
                  <span>Total Security Amount </span>
                  <span className="text-[13px] font-black not-italic">
                    Rs.{Number(quotation.advanceDepositRequired || quotation.subtotal).toLocaleString('en-IN')}/-
                  </span>
                  <span> Rent Type - Monthly (An updated Security Cheque ( </span>
                  <span className="font-bold italic" style={{ color: '#dc2626' }}>Without Date</span>
                  <span> ) required as a Security deposit against material safety. Security cheque will be returned after clearing of all dues and return of complete material in good condition.)</span>
                </td>
                <td className="p-2 text-right font-mono align-middle not-italic bg-white">
                  ₹ {Number(quotation.subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td colSpan={6} className="p-2 text-right border-r border-slate-300">Rental Subtotal:</td>
                <td className="p-2 text-right font-mono">
                  ₹ {Number(quotation.subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td colSpan={6} className="p-2 text-right border-r border-slate-300">Estimated Transport Charges:</td>
                <td className="p-2 text-right font-mono">
                  ₹ {Number(quotation.estimatedTransport).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr>
                <td colSpan={6} className="p-2 text-right border-r border-slate-300">GST (18%):</td>
                <td className="p-2 text-right font-mono">
                  ₹ {(((Number(quotation.subtotal) + Number(quotation.estimatedTransport)) * 18) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
              <tr className="bg-slate-100 text-sm border-t border-slate-900">
                <td colSpan={6} className="p-2 text-right font-black uppercase">Estimated Total Payable:</td>
                <td className="p-2 text-right font-mono font-black text-blue-900">
                  ₹ {Number(quotation.totalEstimatedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Bank Account for Advance */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs mb-4">
          <div className="font-bold text-slate-800 uppercase mb-1 text-[11px]">Bank Account for Advance Deposit:</div>
          <div className="text-slate-700 font-mono text-[11px]">
            {company?.bankName ? `${company.bankName} | ` : ''}
            {company?.bankAccountNumber ? `A/C: ${company.bankAccountNumber} | ` : ''}
            {company?.bankIfscCode ? `IFSC: ${company.bankIfscCode} | ` : ''}
            {company?.bankBranch ? `Branch: ${company.bankBranch}` : ''}
          </div>
        </div>

        {/* Terms & Dual Signature Block */}
        <div className="border-t border-slate-300 pt-3 text-[11px] text-slate-600 space-y-2 shrink-0 mt-auto">
          <div className="font-bold text-slate-900">Terms & Conditions:</div>
          <ol className="list-decimal pl-4 space-y-0.5 text-[10px]">
            <li>Material will be dispatched solely upon receipt of 1-Month advance payment and verified KYC documents.</li>
            <li>Loading, unloading, and site-to-site transportation is under the client scope unless arranged separately.</li>
            <li>Scaffolding materials remain the exclusive property of Buildrich Scaffolding Pvt Ltd and are NOT for sale.</li>
            <li>Damaged, scrap, or missing items will be assessed upon return at standard replacement valuation.</li>
          </ol>

          <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
            <div className="pt-6 border-t border-dashed border-slate-400">
              <span className="font-bold text-slate-900 block">FOR BUILDRICH SCAFFOLDING</span>
              <span className="text-[10px] text-slate-500">Authorized Rental Officer</span>
            </div>
            <div className="pt-6 border-t border-dashed border-slate-400">
              <span className="font-bold text-slate-900 block">CLIENT ACCEPTANCE & STAMP</span>
              <span className="text-[10px] text-slate-500">Authorized Signatory</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
