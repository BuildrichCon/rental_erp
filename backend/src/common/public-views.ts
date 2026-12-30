/**
 * Field whitelists for the unauthenticated share-link endpoints
 * (/invoices/public/:id, /quotations/public/:id, /delivery-challans/public/:id).
 *
 * They contain exactly what the public pages print on the document, and nothing
 * internal (customer PAN, internal flags, user IDs, payment history, other challans).
 */

export const publicCompanySelect = {
  id: true,
  code: true,
  legalName: true,
  tradeName: true,
  gstin: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  stateCode: true,
  pincode: true,
  phone: true,
  email: true,
  website: true,
  logoUrl: true,
  iconUrl: true,
  themeColor: true,
  termsAndConditions: true,
  // Bank details are printed on invoices/quotations so the client can pay
  bankName: true,
  bankBranch: true,
  bankAccountName: true,
  bankAccountNumber: true,
  bankIfscCode: true,
  bankUpiId: true,
} as const;

export const publicCustomerSelect = {
  id: true,
  legalName: true,
  tradeName: true,
  gstin: true,
  billingAddress: true,
  billingCity: true,
  billingState: true,
  billingStateCode: true,
  billingPincode: true,
  shippingAddress: true,
  shippingCity: true,
  shippingState: true,
  shippingStateCode: true,
  shippingPincode: true,
  contactPerson: true,
  contactPhone: true,
  contactEmail: true,
} as const;

export const publicMaterialSelect = {
  id: true,
  code: true,
  name: true,
  category: true,
  size: true,
  specification: true,
  uom: true,
  hsnCode: true,
} as const;

export const publicDealSelect = {
  id: true,
  dealNumber: true,
  poNumber: true,
  siteAddress: true,
  siteCity: true,
  siteState: true,
  siteStateCode: true,
  consigneeName: true,
  consigneeGstin: true,
  consigneeAddress: true,
  consigneeCity: true,
  consigneeState: true,
  consigneeStateCode: true,
  consigneeContactPerson: true,
  consigneeContactPhone: true,
  consigneeEmail: true,
  customer: { select: publicCustomerSelect },
} as const;
