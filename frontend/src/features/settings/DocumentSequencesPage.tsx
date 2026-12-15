import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Hash, Save, RefreshCw, Truck, ArrowDownLeft, Receipt, FileText } from 'lucide-react';

interface SequenceState {
  DELIVERY_CHALLAN: string;
  INWARD_CHALLAN: string;
  INVOICE: string;
  QUOTATION: string;
}

const pad = (n: number, w: number) => String(Math.max(1, n)).padStart(w, '0');

export const DocumentSequencesPage: React.FC = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [prefixes, setPrefixes] = useState({
    dcPrefix: 'DC',
    inPrefix: 'IN',
    invoicePrefix: 'BS',
  });
  const [nextNumbers, setNextNumbers] = useState<SequenceState>({
    DELIVERY_CHALLAN: '1',
    INWARD_CHALLAN: '1',
    INVOICE: '1',
    QUOTATION: '1',
  });

  const fetchSequences = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/companies/sequences');
      if (res.prefixes) setPrefixes(res.prefixes);
      if (res.sequences) {
        setNextNumbers({
          DELIVERY_CHALLAN: String(res.sequences.DELIVERY_CHALLAN?.nextNumber || 1),
          INWARD_CHALLAN: String(res.sequences.INWARD_CHALLAN?.nextNumber || 1),
          INVOICE: String(res.sequences.INVOICE?.nextNumber || 1),
          QUOTATION: String(res.sequences.QUOTATION?.nextNumber || 1),
        });
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to load document serial numbers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSequences();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const dcVal = parseInt(nextNumbers.DELIVERY_CHALLAN, 10);
    const inVal = parseInt(nextNumbers.INWARD_CHALLAN, 10);
    const invVal = parseInt(nextNumbers.INVOICE, 10);
    const quoVal = parseInt(nextNumbers.QUOTATION, 10);

    if (
      !nextNumbers.DELIVERY_CHALLAN.trim() ||
      !nextNumbers.INWARD_CHALLAN.trim() ||
      !nextNumbers.INVOICE.trim() ||
      !nextNumbers.QUOTATION.trim() ||
      isNaN(dcVal) || dcVal < 1 ||
      isNaN(inVal) || inVal < 1 ||
      isNaN(invVal) || invVal < 1 ||
      isNaN(quoVal) || quoVal < 1
    ) {
      toast.warning('All serial numbers are required and must be at least 1. Empty values cannot be saved.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest('/companies/sequences', {
        method: 'PUT',
        body: JSON.stringify({
          DELIVERY_CHALLAN: dcVal,
          INWARD_CHALLAN: inVal,
          INVOICE: invVal,
          QUOTATION: quoVal,
        }),
      });
      toast.success(res.message || 'Serial numbers updated!');
      fetchSequences();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save serial numbers');
    } finally {
      setSaving(false);
    }
  };

  const numOrZero = (s: string) => {
    const parsed = parseInt(s, 10);
    return isNaN(parsed) || parsed < 1 ? 0 : parsed;
  };

  const cards = [
    {
      key: 'DELIVERY_CHALLAN' as const,
      title: 'Delivery Challan (Outward)',
      icon: Truck,
      preview: numOrZero(nextNumbers.DELIVERY_CHALLAN) ? `${prefixes.dcPrefix}/${pad(numOrZero(nextNumbers.DELIVERY_CHALLAN), 3)}/2026-27` : '—',
      hint: 'Set the exact next DC number (e.g. 343 starts at DC/343/2026-27, then 344, 345...)',
    },
    {
      key: 'INWARD_CHALLAN' as const,
      title: 'Inward Challan (Return)',
      icon: ArrowDownLeft,
      preview: numOrZero(nextNumbers.INWARD_CHALLAN) ? `${prefixes.inPrefix}/${pad(numOrZero(nextNumbers.INWARD_CHALLAN), 3)}/2026-27` : '—',
      hint: 'Set the exact next Inward number (e.g. 265 starts at IN/265/2026-27, then 266, 267...)',
    },
    {
      key: 'INVOICE' as const,
      title: 'Tax Invoice (Billing)',
      icon: Receipt,
      preview: numOrZero(nextNumbers.INVOICE) ? `${prefixes.invoicePrefix}/26-27/${pad(numOrZero(nextNumbers.INVOICE), 4)}` : '—',
      hint: 'Set the exact next Tax Invoice serial number (increments serially after this)',
    },
    {
      key: 'QUOTATION' as const,
      title: 'Rate Quotation',
      icon: FileText,
      preview: numOrZero(nextNumbers.QUOTATION) ? `QUO-26-27-${pad(numOrZero(nextNumbers.QUOTATION), 4)}` : '—',
      hint: 'Set the exact next Quotation serial number (increments serially after this)',
    },
  ];

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <Hash className="w-5 h-5 text-slate-800" />
            <h1 className="text-lg font-semibold text-slate-900 tracking-tight">Document Serial Numbers</h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
              Admin Only
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Set the starting serial number for Delivery Challans, Inward Challans, Invoices, and Quotations. Subsequent documents auto-increment serially.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchSequences}
          className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 self-start cursor-pointer"
          title="Refresh counters"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.key} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h2 className="font-semibold text-sm text-slate-900">{card.title}</h2>
                  </div>
                </div>

                <div>
                  <label className="crm-label">Next Starting Serial No.</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={nextNumbers[card.key]}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setNextNumbers((prev) => ({
                        ...prev,
                        [card.key]: raw === '' ? '' : raw.replace(/\D/g, ''),
                      }));
                    }}
                    placeholder="Enter starting number"
                    className={`crm-control font-mono font-bold text-sm bg-white ${
                      !nextNumbers[card.key] ? 'border-rose-400' : ''
                    }`}
                  />
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Next Generated Number:</span>
                  <span className="font-mono font-bold text-slate-900">{card.preview}</span>
                </div>

                <p className="text-[11px] text-slate-500">{card.hint}</p>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || loading}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Serial Numbers'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
