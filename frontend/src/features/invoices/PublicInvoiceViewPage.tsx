import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import {
  formatInvoiceDateUtc,
  resolveInvoiceChallanNumbers,
  resolveInvoiceItemPeriod,
} from '../../lib/invoiceFormat';
import { resolveConsignee } from '../../lib/consignee';
import {
  Printer,
  Download,
  Building2,
  Phone,
  Mail,
  MapPin,
  Calendar,
  CreditCard,
  CheckCircle2,
  Clock,
  Landmark,
  ShieldCheck,
  FileText,
  AlertCircle,
} from 'lucide-react';

export const PublicInvoiceViewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [invoice, setInvoice] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest(`/invoices/public/${id}`)
      .then((res) => {
        if (res.success && res.invoice) {
          setInvoice(res.invoice);
        } else {
          setError('Tax Invoice record could not be loaded.');
        }
      })
      .catch((err) => {
        setError(err.message || 'Invoice record not found or inaccessible.');
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-sm font-semibold text-slate-700">Loading Official Tax Invoice...</p>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8 text-center border border-slate-200">
          <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4 font-bold">
            !
          </div>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Invoice Unavailable</h2>
          <p className="text-xs text-slate-500 mb-6">{error || 'Tax invoice details could not be found.'}</p>
        </div>
      </div>
    );
  }

  const company = invoice.company;
  const customer = invoice.customer || invoice.deal?.customer;
  const totalAmount = Number(invoice.totalAmount || 0);
  const subtotal = Number(invoice.subtotal || 0);
  const cgst = Number(invoice.cgst || 0);
  const sgst = Number(invoice.sgst || 0);
  const igst = Number(invoice.igst || 0);
  const outstandingAmount = Number(
    invoice.outstandingAmount !== undefined ? invoice.outstandingAmount : totalAmount
  );

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 print:p-0 print:bg-white text-slate-900">
      {/* Top Banner on Web View */}
      <div className="max-w-4xl mx-auto mb-4 no-print flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
            {company?.code?.substring(0, 2) || 'BS'}
          </div>
          <div>
            <div className="font-extrabold text-slate-900 text-sm">
              {company?.legalName || 'BUILDRICH SCAFFOLDING'} &bull; Official Tax Invoice
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Invoice #{invoice.invoiceNumber} &bull; Status: <strong className="text-blue-700">{invoice.status}</strong>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save as PDF</span>
          </button>
        </div>
      </div>

      {/* Official Tax Invoice Printable Sheet */}
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-xl p-8 border border-slate-200 printable-sheet font-sans text-xs relative">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
          <div className="flex items-center space-x-3 text-left">
            {company?.logoUrl || company?.iconUrl ? (
              <img
                src={company.logoUrl || company.iconUrl}
                alt="Company Logo"
                className="h-14 max-w-[150px] object-contain rounded border border-slate-300 p-1 bg-white"
              />
            ) : (
              <div className="w-12 h-12 bg-slate-900 text-white flex items-center justify-center font-black text-xl rounded">
                {company?.code?.substring(0, 2).toUpperCase() || 'BS'}
              </div>
            )}
            <div>
              <h1 className="text-xl font-black uppercase tracking-wider">
                {company?.legalName || 'BUILDRICH SCAFFOLDING'}
              </h1>
              <p className="text-[10px] text-slate-600">
                {[company?.addressLine1, company?.addressLine2, company?.city, company?.state, company?.pincode]
                  .filter(Boolean)
                  .join(', ') || 'Sr No. 31/5/1, Besides Akemi Business School, Marunji Road, Pune - 411057'}
              </p>
              <p className="text-[10px] text-slate-600">
                GSTIN: <strong>{company?.gstin || '27BXXPS0749B1Z0'}</strong> | State: Maharashtra (Code 27)
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="inline-block border-2 border-slate-900 bg-slate-900 text-white px-3 py-1 font-bold uppercase text-[11px] tracking-widest mb-1 rounded-xs">
              TAX INVOICE
            </div>
          </div>
        </div>

        {/* Invoice & Customer Info Grid */}
        <div className="grid grid-cols-2 border-b-2 border-slate-900 text-[11px]">
          {/* Left: Invoice Details */}
          <div className="p-2 border-r-2 border-slate-900 space-y-1">
            <div className="flex justify-between">
              <span className="font-bold">Invoice No:</span>
              <strong className="font-mono text-xs">{invoice.invoiceNumber}</strong>
            </div>
            <div className="flex justify-between">
              <span className="font-bold">Invoice Date:</span>
              <span>{new Date(invoice.invoiceDate).toLocaleDateString('en-GB')}</span>
            </div>
            {invoice.billingStartDate && invoice.billingEndDate && (
              <div className="flex justify-between">
                <span className="font-bold">Billing Period:</span>
                <span>
                  {formatInvoiceDateUtc(invoice.billingPeriodStart ?? invoice.billingStartDate)} to{' '}
                  {formatInvoiceDateUtc(invoice.billingPeriodEnd ?? invoice.billingEndDate)}
                </span>
              </div>
            )}
            {invoice.deal && (
              <div className="flex justify-between">
                <span className="font-bold">Deal Reference:</span>
                <span className="font-mono">{invoice.deal.dealNumber}</span>
              </div>
            )}
          </div>

          {/* Right: Consignee (Ship To) & Buyer (Bill To) */}
          <div className="p-2 space-y-2">
            {(() => {
              const consignee = resolveConsignee(invoice.deal, customer);
              return (
                <div className="space-y-0.5 pb-1.5 border-b border-dashed border-slate-300">
                  <span className="font-bold text-slate-500 uppercase text-[9px] block">Consignee (Ship To):</span>
                  <strong className="text-xs uppercase block text-slate-900">{consignee.name || 'N/A'}</strong>
                  <div className="text-slate-600">{[consignee.address, consignee.city].filter(Boolean).join(', ')}</div>
                  <div className="flex justify-between">
                    <span className="font-bold">GSTIN:</span>
                    <span className="font-mono">{consignee.gstin}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-bold">State / Code:</span>
                    <span>{consignee.state} ({consignee.stateCode})</span>
                  </div>
                  {(consignee.contactPerson || consignee.contactPhone) && (
                    <div className="flex justify-between">
                      <span className="font-bold">Contact:</span>
                      <span>{[consignee.contactPerson, consignee.contactPhone].filter(Boolean).join(' • ')}</span>
                    </div>
                  )}
                  {consignee.email && (
                    <div className="flex justify-between">
                      <span className="font-bold">Email ID:</span>
                      <span className="break-all">{consignee.email}</span>
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="space-y-0.5">
              <span className="font-bold text-slate-500 uppercase text-[9px] block">Billed To (Client):</span>
              <strong className="text-xs uppercase block text-slate-900">{customer?.legalName || 'N/A'}</strong>
              <div className="text-slate-600">{customer?.billingAddress || customer?.shippingAddress || 'Pune'}</div>
              <div className="flex justify-between">
                <span className="font-bold">GSTIN:</span>
                <span className="font-mono">{customer?.gstin || 'Unregistered'}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold">State / Code:</span>
                <span>{customer?.billingState || 'Maharashtra'} ({customer?.billingStateCode || '27'})</span>
              </div>
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="my-2 border-b-2 border-slate-900">
          <table className="w-full text-left text-[10px] border-collapse table-fixed">
            <thead>
              <tr className="border-b-2 border-slate-900 bg-slate-50 font-bold uppercase text-[9px]">
                <th className="p-1.5 border-r border-slate-300 w-7 text-center">Sr.</th>
                <th className="p-1.5 border-r border-slate-300">Description of Scaffolding Service</th>
                <th className="p-1.5 border-r border-slate-300 w-12 text-center">HSN</th>
                <th className="p-1.5 border-r border-slate-300 w-[132px] text-center">DC Challan No.</th>
                <th className="p-1.5 border-r border-slate-300 w-[72px] text-center">Period</th>
                <th className="p-1.5 border-r border-slate-300 w-9 text-center">Days</th>
                <th className="p-1.5 border-r border-slate-300 w-14 text-center">Qty</th>
                <th className="p-1.5 border-r border-slate-300 w-14 text-right">Rate</th>
                <th className="p-1.5 text-right w-[76px]">Taxable Amt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {invoice.items && invoice.items.length > 0 ? (
                invoice.items.map((item: any, idx: number) => {
                  const desc = item.description || item.materialName || item.material?.name || 'Scaffolding Service';
                  const challanNumbers = resolveInvoiceChallanNumbers(item, invoice);
                  const period = resolveInvoiceItemPeriod(item, invoice);
                  const rateVal = Number(item.rate || item.ratePerDay || 0);
                  const unitStr = item.perUnit === 'Day' ? '/d' : item.perUnit === 'Month' ? '/mo' : '';

                  return (
                    <tr key={item.id || idx} className="align-top">
                      <td className="p-1.5 border-r border-slate-300 text-center">{idx + 1}</td>
                      <td className="p-1.5 border-r border-slate-300 break-words">
                        <strong className="text-slate-900 block">{desc}</strong>
                      </td>
                      <td className="p-1.5 border-r border-slate-300 text-center font-mono text-[9.5px]">
                        {item.hsnCode || item.hsnSac || '995457'}
                      </td>
                      <td className="p-1.5 border-r border-slate-300 text-center font-medium leading-tight text-[9.5px]">
                        {challanNumbers.length > 0 ? (
                          challanNumbers.map((dcNo) => (
                            <div key={dcNo} className="whitespace-nowrap">{dcNo}</div>
                          ))
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="p-1.5 border-r border-slate-300 text-center font-mono text-[9.5px] leading-tight">
                        {period.fromDate && period.toDate ? (
                          <>
                            <div>{period.fromDate}</div>
                            <div className="text-[8.5px] text-slate-500">to</div>
                            <div>{period.toDate}</div>
                          </>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="p-1.5 border-r border-slate-300 text-center font-mono font-bold">
                        {period.days ?? '-'}
                      </td>
                      <td className="p-1.5 border-r border-slate-300 text-center font-mono">
                        {item.quantity} {item.uom || 'Nos'}
                      </td>
                      <td className="p-1.5 border-r border-slate-300 text-right font-mono">
                        ₹{rateVal.toFixed(2)}{unitStr}
                      </td>
                      <td className="p-1.5 text-right font-mono font-bold text-slate-900">
                        ₹{Number(item.taxableAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="p-3 text-center text-slate-400">
                    Standard Rental Charges
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Financial Summary & Banking Details */}
        <div className="grid grid-cols-2 border-b-2 border-slate-900 text-[11px] mb-2">
          {/* Left: Bank Advice */}
          <div className="p-2 border-r-2 border-slate-900 space-y-1.5">
            <div className="font-bold uppercase text-[10px] text-slate-900 flex justify-between items-center">
              <span>BANK PAYMENT DETAILS:</span>
              <span className="font-mono text-blue-700 text-[9px]">UPI: {company?.bankUpiId || 'buildrich@hdfcbank'}</span>
            </div>
            <div className="text-[10px] space-y-0.5 text-slate-700 leading-tight">
              <div>Bank: <strong>{company?.bankName || 'HDFC Bank Ltd'} | {company?.bankBranch || 'Wakad, Pune'}</strong></div>
              <div>A/C Name: <strong>{company?.bankAccountName || company?.legalName || 'Buildrich Scaffolding'}</strong></div>
              <div>
                A/C No: <strong className="font-mono">{company?.bankAccountNumber || '50200084920194'}</strong> | IFSC: <strong className="font-mono uppercase">{company?.bankIfscCode || 'HDFC0001802'}</strong>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-300 text-[9px] text-slate-600 leading-tight">
              <strong>TERMS OF PAYMENT:</strong>
              <ol className="list-decimal pl-3 space-y-0.5 mt-0.5 text-[8.5px]">
                <li>Payment must be cleared within 7 days of invoice issuance.</li>
                <li>Please quote Invoice Number and Deal Number in bank payment advice / UTR remarks.</li>
                <li>Material rental billing continues until physical inward gate-in verification is completed.</li>
              </ol>
            </div>
          </div>

          {/* Right: Calculations */}
          <div className="p-2 space-y-1 text-right">
            <div className="flex justify-between text-slate-700">
              <span>Total Taxable Value:</span>
              <span className="font-mono font-bold">₹ {subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>
            {cgst > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>CGST (9.0%):</span>
                <span className="font-mono">₹ {cgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
            {sgst > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>SGST (9.0%):</span>
                <span className="font-mono">₹ {sgst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
            {igst > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>IGST (18.0%):</span>
                <span className="font-mono">₹ {igst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
            <div className="flex justify-between border-t-2 border-slate-900 pt-1 text-sm font-black text-slate-900">
              <span className="uppercase">TOTAL INVOICE VALUE:</span>
              <span className="font-mono">₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>

            {outstandingAmount > 0 && (
              <div className="flex justify-between border-t border-slate-300 pt-1 text-xs font-bold text-rose-700">
                <span>OUTSTANDING BALANCE DUE:</span>
                <span className="font-mono">₹ {outstandingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer & Signature */}
        <div className="pt-4 flex justify-between text-[10px]">
          <div className="space-y-4">
            <div>Receiver Signatory: _________________________</div>
          </div>
          <div className="text-right space-y-4">
            <div className="font-bold uppercase">FOR {company?.legalName || 'BUILDRICH SCAFFOLDING'}</div>
            <div className="pt-6">Authorised Signatory</div>
          </div>
        </div>
      </div>
    </div>
  );
};
