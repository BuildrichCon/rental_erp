import React from 'react';
import { Truck } from 'lucide-react';
import { sanitizeMobileInput } from '../../lib/validators';

export interface ConsigneeFormState {
  consigneeName: string;
  consigneeGstin: string;
  consigneeAddress: string;
  consigneeCity: string;
  consigneeState: string;
  consigneeStateCode: string;
  consigneeContactPerson: string;
  consigneeContactPhone: string;
  consigneeEmail: string;
}

export function createEmptyConsigneeForm(deal?: any): ConsigneeFormState {
  return {
    consigneeName: deal?.consigneeName || '',
    consigneeGstin: deal?.consigneeGstin || '',
    consigneeAddress: deal?.consigneeAddress || '',
    consigneeCity: deal?.consigneeCity || '',
    consigneeState: deal?.consigneeState || '',
    consigneeStateCode: deal?.consigneeStateCode || '',
    consigneeContactPerson: deal?.consigneeContactPerson || '',
    consigneeContactPhone: deal?.consigneeContactPhone || '',
    consigneeEmail: deal?.consigneeEmail || '',
  };
}

interface ConsigneeFieldsFormProps {
  value: ConsigneeFormState;
  onChange: (next: ConsigneeFormState) => void;
  customerName?: string;
}

export const ConsigneeFieldsForm: React.FC<ConsigneeFieldsFormProps> = ({
  value,
  onChange,
  customerName,
}) => {
  const update = (field: keyof ConsigneeFormState, val: string) => {
    const next: ConsigneeFormState = { ...value, [field]: val };
    if (field === 'consigneeGstin') {
      const upper = val.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
      next.consigneeGstin = upper;
      if (upper.length >= 2 && /^\d{2}$/.test(upper.slice(0, 2)) && !value.consigneeStateCode) {
        next.consigneeStateCode = upper.slice(0, 2);
      }
    }
    if (field === 'consigneeContactPhone') {
      next.consigneeContactPhone = sanitizeMobileInput(val);
    }
    onChange(next);
  };

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-start gap-2 rounded-md bg-blue-50/70 border border-blue-200 px-2.5 py-2 text-[11px] text-blue-900">
        <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
        <span>
          Enter your <strong>client&apos;s client</strong> details for <strong>Consignee (Ship to)</strong> on Delivery Challans &amp; Invoices.
          Leave blank to automatically use <strong>{customerName || 'the Lead / Client'}</strong>.
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Consignee Company / Party Name
          </label>
          <input
            type="text"
            value={value.consigneeName}
            onChange={(e) => update('consigneeName', e.target.value)}
            placeholder="e.g. ABC Constructions Pvt Ltd (optional)"
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Consignee GSTIN / UIN
          </label>
          <input
            type="text"
            value={value.consigneeGstin}
            onChange={(e) => update('consigneeGstin', e.target.value)}
            placeholder="27ABCDE1234F1Z5 (optional)"
            maxLength={15}
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono uppercase focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            City
          </label>
          <input
            type="text"
            value={value.consigneeCity}
            onChange={(e) => update('consigneeCity', e.target.value)}
            placeholder="e.g. Pune"
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Site / Delivery Address
          </label>
          <textarea
            rows={2}
            value={value.consigneeAddress}
            onChange={(e) => update('consigneeAddress', e.target.value)}
            placeholder="Full site delivery address for Consignee (Ship to)"
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 resize-none"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            State Name
          </label>
          <input
            type="text"
            value={value.consigneeState}
            onChange={(e) => update('consigneeState', e.target.value)}
            placeholder="e.g. Maharashtra"
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            State Code
          </label>
          <input
            type="text"
            value={value.consigneeStateCode}
            onChange={(e) => update('consigneeStateCode', e.target.value)}
            placeholder="e.g. 27"
            maxLength={4}
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Contact Person
          </label>
          <input
            type="text"
            value={value.consigneeContactPerson}
            onChange={(e) => update('consigneeContactPerson', e.target.value)}
            placeholder="Site Engineer / Receiver"
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Contact Phone
          </label>
          <input
            type="text"
            value={value.consigneeContactPhone}
            onChange={(e) => update('consigneeContactPhone', e.target.value)}
            placeholder="10-digit mobile"
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-700 mb-1">
            Email ID
          </label>
          <input
            type="email"
            value={value.consigneeEmail}
            onChange={(e) => update('consigneeEmail', e.target.value)}
            placeholder="consignee@company.com (optional)"
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>
      </div>
    </div>
  );
};
