import React from 'react';
import { UniversalShareDocumentModal } from '../../components/UniversalShareDocumentModal';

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

  return (
    <UniversalShareDocumentModal
      isOpen={isOpen}
      onClose={onClose}
      documentTitle="Rental quotation"
      documentNumber={quoteNo}
      clientName={clientName}
      publicUrl={quoteUrl}
      whatsappMessage={whatsappMessage}
      defaultPhone={quotation?.customer?.contactPhone || quotation?.lead?.contactPhone || ''}
      defaultEmail={quotation?.customer?.contactEmail || quotation?.lead?.email || ''}
      onPrint={onPrint}
      summaryRows={[
        { label: 'Client / proponent', value: clientName },
        { label: 'Site address', value: siteAddress },
        {
          label: 'Estimated monthly total',
          value: (
            <span className="font-bold font-mono text-slate-900 tabular-nums">
              ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          ),
        },
      ]}
    />
  );
};
