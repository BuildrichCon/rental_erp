import { CustomerType, DocumentVerificationStatus } from '@prisma/client';

export interface DocumentRecord {
  id?: string;
  documentType: string;
  originalName?: string;
  verificationStatus: DocumentVerificationStatus | string;
  fileKey?: string | null;
  fileSize?: number;
  mimeType?: string;
}

export interface ComplianceEvaluation {
  isComplianceComplete: boolean;
  hasGstVerified: boolean;
  hasPanVerified: boolean;
  hasAadhaarVerified: boolean;
  missingDocs: string[];
  checklist: Array<{
    documentType: string;
    name: string;
    description: string;
    isMandatory: boolean;
    isOptionalDueToGst?: boolean;
    status: string;
    isUploaded: boolean;
    docId?: string | null;
    uploadedDoc?: any;
  }>;
}

export const STATUTORY_POLICIES: Record<string, Array<{ type: string; name: string; description: string }>> = {
  PROPRIETORSHIP: [
    { type: 'GST_CERTIFICATE', name: 'GST Registration Certificate', description: 'Form GST REG-06 with principal place of business (Uploading & verifying GST waives Aadhaar & PAN)' },
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the proprietor or business entity (Mandatory if GST is not provided)' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Aadhaar Card', description: 'UIDAI Aadhaar Card of proprietor (Mandatory if GST is not provided)' },
  ],
  REGISTERED: [
    { type: 'GST_CERTIFICATE', name: 'GST Registration Certificate', description: 'Form GST REG-06 with principal place of business (Compulsory for Registered entities)' },
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the business entity (Optional if GST is verified)' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Aadhaar Card', description: 'UIDAI Aadhaar Card of authorized person (Optional if GST is verified)' },
  ],
  UNREGISTERED: [
    { type: 'GST_CERTIFICATE', name: 'GST Certificate (Optional)', description: 'GST Registration Certificate (If available)' },
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the proprietor or business entity' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Aadhaar Card', description: 'UIDAI Aadhaar Card with permanent address proof' },
  ],
  INDIVIDUAL: [
    { type: 'GST_CERTIFICATE', name: 'GST Certificate (Optional)', description: 'GST Registration Certificate (If registered)' },
    { type: 'PAN', name: 'PAN Card', description: 'PAN card of the individual customer' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Aadhaar Card', description: 'UIDAI Aadhaar Card with permanent address proof' },
  ],
  PARTNERSHIP: [
    { type: 'GST_CERTIFICATE', name: 'GST Registration Certificate', description: 'GST Certificate (Uploading & verifying GST waives partner Aadhaar & PAN)' },
    { type: 'PAN', name: 'Firm PAN Card', description: 'PAN card of partnership firm (Mandatory if GST is not provided)' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Managing Partner Aadhaar', description: 'Aadhaar card of managing partner (Mandatory if GST is not provided)' },
    { type: 'PARTNERSHIP_DEED', name: 'Partnership Deed', description: 'Registered Partnership Deed' },
    { type: 'AUTHORIZED_SIGNATORY_LETTER', name: 'Authorized Signatory Letter', description: 'Letter of authorization on partnership letterhead' },
  ],
  PRIVATE_LIMITED: [
    { type: 'GST_CERTIFICATE', name: 'GST Registration Certificate', description: 'GST Certificate (Form GST REG-06)' },
    { type: 'INCORPORATION_CERTIFICATE', name: 'Certificate of Incorporation', description: 'MCA Certificate of Incorporation' },
    { type: 'PAN', name: 'Company PAN Card', description: 'Company PAN card' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Director Aadhaar Card', description: 'Aadhaar card of authorized director' },
    { type: 'BOARD_RESOLUTION', name: 'Board Resolution', description: 'Board resolution authorizing scaffolding rental agreement' },
  ],
  PUBLIC_LIMITED: [
    { type: 'GST_CERTIFICATE', name: 'GST Registration Certificate', description: 'GST Certificate (Form GST REG-06)' },
    { type: 'INCORPORATION_CERTIFICATE', name: 'Certificate of Incorporation', description: 'MCA Certificate of Incorporation' },
    { type: 'PAN', name: 'Company PAN Card', description: 'Company PAN card' },
    { type: 'AADHAAR_ADDRESS_PROOF', name: 'Director Aadhaar Card', description: 'Aadhaar card of authorized director' },
    { type: 'BOARD_RESOLUTION', name: 'Board Resolution', description: 'Board resolution authorizing scaffolding rental agreement' },
  ],
};

export const DOC_TITLES: Record<string, { name: string; desc: string }> = {
  GST_CERTIFICATE: {
    name: 'GST Registration Certificate',
    desc: 'Form GST REG-06 with principal place of business (Clears Rule D for PAN & Aadhaar)',
  },
  PAN: {
    name: 'PAN Card',
    desc: 'Permanent Account Number of proprietor, firm, or company',
  },
  AADHAAR_ADDRESS_PROOF: {
    name: 'Aadhaar Card',
    desc: 'UIDAI Aadhaar Card of proprietor/signatory with permanent address proof',
  },
  PARTNERSHIP_DEED: {
    name: 'Registered Partnership Deed',
    desc: 'Attested copy of deed defining profit sharing & business power',
  },
  AUTHORIZED_SIGNATORY_LETTER: {
    name: 'Authorized Signatory Authority Letter',
    desc: 'Partnership firm authorization letter on official letterhead',
  },
  INCORPORATION_CERTIFICATE: {
    name: 'Certificate of Incorporation (COI)',
    desc: 'MCA Ministry of Corporate Affairs incorporation certificate',
  },
  BOARD_RESOLUTION: {
    name: 'Board Resolution for Scaffolding Rental',
    desc: 'Signed board resolution approving rental credit and authorized officer',
  },
  AUTHORIZED_SIGNATORY_ID: {
    name: 'Authorized Signatory Photo ID & Signature',
    desc: 'Photo ID and signature proof of authorized director/signatory',
  },
};

/**
 * Evaluates Rule D statutory compliance based on the rule:
 * - If GST Registration Certificate is uploaded AND VERIFIED:
 *   Then Aadhaar and PAN are optional (Rule D is satisfied without them).
 * - If GST Registration Certificate is NOT uploaded or NOT verified:
 *   Then Aadhaar and PAN are COMPULSORY (both must be uploaded & verified).
 */
export function evaluateCustomerCompliance(
  customerType: CustomerType | string,
  documents: DocumentRecord[]
): ComplianceEvaluation {
  const gstDoc = documents.find((d) => d.documentType === 'GST_CERTIFICATE');
  const panDoc = documents.find((d) => d.documentType === 'PAN');
  const aadhaarDoc = documents.find(
    (d) => d.documentType === 'AADHAAR_ADDRESS_PROOF' || d.documentType === 'AADHAAR'
  );

  const hasGstVerified = gstDoc?.verificationStatus === DocumentVerificationStatus.VERIFIED;
  const hasPanVerified = panDoc?.verificationStatus === DocumentVerificationStatus.VERIFIED;
  const hasAadhaarVerified = aadhaarDoc?.verificationStatus === DocumentVerificationStatus.VERIFIED;

  // Rule:
  // If GST is verified: compliance complete (PAN & Aadhaar are optional).
  // If GST is not verified: both PAN and Aadhaar are compulsory.
  const isComplianceComplete = hasGstVerified || (hasPanVerified && hasAadhaarVerified);

  const missingDocs: string[] = [];
  if (!hasGstVerified) {
    if (!hasPanVerified) missingDocs.push('PAN');
    if (!hasAadhaarVerified) missingDocs.push('AADHAAR_ADDRESS_PROOF');
  }

  // Get policy list for this customer type (defaulting to PROPRIETORSHIP if not matched)
  const defaultList = STATUTORY_POLICIES[customerType] || STATUTORY_POLICIES.PROPRIETORSHIP;

  const checklist = defaultList.map((item) => {
    const uploadedDoc = documents.find(
      (d) => d.documentType === item.type || (item.type === 'AADHAAR_ADDRESS_PROOF' && d.documentType === 'AADHAAR')
    );

    const isGst = item.type === 'GST_CERTIFICATE';
    const isPanOrAadhaar = item.type === 'PAN' || item.type === 'AADHAAR_ADDRESS_PROOF';

    // If GST is verified, PAN & Aadhaar become optional
    const isOptionalDueToGst = hasGstVerified && isPanOrAadhaar;
    const isMandatory = isGst ? !isComplianceComplete : !hasGstVerified;

    const titleInfo = DOC_TITLES[item.type] || {
      name: item.name,
      desc: item.description,
    };

    return {
      documentType: item.type,
      name: titleInfo.name,
      description: isOptionalDueToGst
        ? `${titleInfo.desc} (Optional: GST Registration Certificate is verified)`
        : titleInfo.desc,
      isMandatory,
      isOptionalDueToGst,
      isUploaded: !!uploadedDoc,
      status: uploadedDoc ? String(uploadedDoc.verificationStatus) : 'MISSING',
      docId: uploadedDoc?.id || null,
      uploadedDoc: uploadedDoc || null,
    };
  });

  return {
    isComplianceComplete,
    hasGstVerified,
    hasPanVerified,
    hasAadhaarVerified,
    missingDocs,
    checklist,
  };
}
