export interface ResolvedConsignee {
  name: string;
  address: string;
  city: string;
  gstin: string;
  state: string;
  stateCode: string;
  contactPerson: string;
  contactPhone: string;
  email: string;
  isThirdParty: boolean;
}

/**
 * Resolves the Consignee (Ship to) party for Delivery Challans and Invoices.
 * Priority: Deal's optional Consignee (client's client) → fallback to Lead / Customer.
 * When a third-party consignee company name is set, we do NOT leak the buyer's GSTIN/contact/email
 * onto the third party's block unless explicitly entered on the deal.
 */
export function resolveConsignee(
  deal: any,
  customer: any,
  overrideSiteAddress?: string | null
): ResolvedConsignee {
  const cName = String(deal?.consigneeName || '').trim();
  const cGstin = String(deal?.consigneeGstin || '').trim();
  const cAddress = String(deal?.consigneeAddress || '').trim();
  const cCity = String(deal?.consigneeCity || '').trim();
  const cState = String(deal?.consigneeState || '').trim();
  const cStateCode = String(deal?.consigneeStateCode || '').trim();
  const cContactPerson = String(deal?.consigneeContactPerson || '').trim();
  const cContactPhone = String(deal?.consigneeContactPhone || '').trim();
  const cEmail = String(deal?.consigneeEmail || '').trim();

  const isThirdParty = Boolean(cName);
  const derivedStateCode = cGstin.length >= 2 ? cGstin.slice(0, 2) : '';

  return {
    name: cName || customer?.legalName || '',
    address:
      cAddress ||
      (overrideSiteAddress && overrideSiteAddress.trim()) ||
      deal?.siteAddress ||
      customer?.shippingAddress ||
      customer?.billingAddress ||
      '',
    city: cCity || deal?.siteCity || customer?.shippingCity || customer?.billingCity || 'Pune',
    gstin: (isThirdParty ? cGstin : cGstin || customer?.gstin) || 'Unregistered / N/A',
    state:
      cState ||
      (isThirdParty ? '' : customer?.shippingState || customer?.billingState) ||
      deal?.siteState ||
      'Maharashtra',
    stateCode:
      cStateCode ||
      derivedStateCode ||
      (isThirdParty ? '' : customer?.shippingStateCode || customer?.billingStateCode) ||
      deal?.siteStateCode ||
      '27',
    contactPerson: isThirdParty ? cContactPerson : cContactPerson || customer?.contactPerson || '',
    contactPhone: isThirdParty ? cContactPhone : cContactPhone || customer?.contactPhone || '',
    email: isThirdParty ? cEmail : cEmail || customer?.contactEmail || '',
    isThirdParty,
  };
}
