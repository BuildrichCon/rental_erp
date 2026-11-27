import React from 'react';
import { UniversalShareDocumentModal } from '../../components/UniversalShareDocumentModal';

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

  return (
    <UniversalShareDocumentModal
      isOpen={isOpen}
      onClose={onClose}
      documentTitle="Delivery challan"
      documentNumber={challanNo}
      clientName={customerName}
      publicUrl={challanUrl}
      whatsappMessage={whatsappMessage}
      defaultPhone={challan?.deal?.customer?.contactPhone || ''}
      defaultEmail={challan?.deal?.customer?.contactEmail || ''}
      onPrint={onPrint}
      summaryRows={[
        { label: 'Customer', value: customerName },
        { label: 'Site address', value: siteAddress },
        {
          label: 'Vehicle & driver',
          value: `${vehicleNo} • ${driverName}`,
        },
        {
          label: 'Total material dispatched',
          value: (
            <span className="font-bold font-mono text-slate-900 tabular-nums">
              {totalQty} Nos
            </span>
          ),
        },
      ]}
    />
  );
};
