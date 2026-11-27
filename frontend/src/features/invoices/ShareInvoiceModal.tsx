import React from 'react';
import { UniversalShareDocumentModal } from '../../components/UniversalShareDocumentModal';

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

  return (
    <UniversalShareDocumentModal
      isOpen={isOpen}
      onClose={onClose}
      documentTitle="Tax invoice"
      documentNumber={invoiceNo}
      clientName={clientName}
      publicUrl={invoiceUrl}
      whatsappMessage={whatsappMessage}
      defaultPhone={invoice?.customer?.contactPhone || invoice?.deal?.customer?.contactPhone || ''}
      defaultEmail={invoice?.customer?.contactEmail || invoice?.deal?.customer?.contactEmail || ''}
      onPrint={onPrint}
      summaryRows={[
        { label: 'Client / party', value: clientName },
        {
          label: 'Invoice status',
          value: (
            <span className="font-mono text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
              {invoice.status || 'ISSUED'}
            </span>
          ),
        },
        {
          label: 'Total invoice amount',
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
