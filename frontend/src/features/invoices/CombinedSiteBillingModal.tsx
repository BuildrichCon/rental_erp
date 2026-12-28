import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { X, Layers, MapPin, Truck, FileText, RefreshCw, CheckCircle2 } from 'lucide-react';

interface CombinedSiteBillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const CombinedSiteBillingModal: React.FC<CombinedSiteBillingModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { toast } = useToast();
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [generatingKey, setGeneratingKey] = useState<string | null>(null);
  const [generatingAll, setGeneratingAll] = useState(false);
  const [search, setSearch] = useState('');

  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];

  const [billingPeriodStart, setBillingPeriodStart] = useState(firstDay);
  const [billingPeriodEnd, setBillingPeriodEnd] = useState(lastDay);

  const fetchSites = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/billing/site-summary');
      setSites(res.sites || []);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load site-wise delivery challan summary');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchSites();
    }
  }, [isOpen]);

  const handleGenerateSiteInvoice = async (site: any) => {
    if (!billingPeriodStart || !billingPeriodEnd) {
      toast.warning('Please select billing period start and end dates.');
      return;
    }
    setGeneratingKey(site.key);
    try {
      const res = await apiRequest('/billing/generate-site-invoice', {
        method: 'POST',
        body: JSON.stringify({
          customerId: site.customerId,
          siteAddress: site.siteAddress,
          billingPeriodStart,
          billingPeriodEnd,
        }),
      });
      toast.success(res.message || `Combined invoice created for ${site.siteAddress}`);
      fetchSites();
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate combined site invoice');
    } finally {
      setGeneratingKey(null);
    }
  };

  const handleGenerateAll = async (sitesToBill: any[]) => {
    if (!billingPeriodStart || !billingPeriodEnd) {
      toast.warning('Please select billing period start and end dates.');
      return;
    }
    if (sitesToBill.length === 0) return;
    setGeneratingAll(true);
    let created = 0;
    let skipped = 0;
    for (const site of sitesToBill) {
      try {
        await apiRequest('/billing/generate-site-invoice', {
          method: 'POST',
          body: JSON.stringify({
            customerId: site.customerId,
            siteAddress: site.siteAddress,
            billingPeriodStart,
            billingPeriodEnd,
          }),
        });
        created++;
      } catch (err: any) {
        skipped++;
        toast.warning(`${site.siteAddress}: ${err.message || 'Skipped'}`);
      }
    }
    setGeneratingAll(false);
    if (created > 0) {
      toast.success(`Created ${created} combined site invoice${created > 1 ? 's' : ''}${skipped ? ` (${skipped} skipped)` : ''}.`);
      fetchSites();
      onSuccess();
    }
  };

  if (!isOpen) return null;

  const filtered = sites.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.customerName?.toLowerCase().includes(q) ||
      s.siteAddress?.toLowerCase().includes(q) ||
      s.challans?.some((c: any) => c.challanNumber?.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full border border-slate-200 my-6 max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 bg-white">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">Site-Wise Combined Billing</h3>
              <p className="text-xs text-slate-500">
                Automatically groups multiple Delivery Challans per Company &amp; Site into one combined invoice
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-end gap-3 text-xs">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Search Company / Site / DC</label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. Suresh, Balewadi, DC/30..."
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Billing Period Start</label>
            <input
              type="date"
              value={billingPeriodStart}
              onChange={(e) => setBillingPeriodStart(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Billing Period End</label>
            <input
              type="date"
              value={billingPeriodEnd}
              onChange={(e) => setBillingPeriodEnd(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={fetchSites}
            className="p-2 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
            title="Refresh sites"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {filtered.length > 0 && (
            <button
              type="button"
              disabled={generatingAll || Boolean(generatingKey)}
              onClick={() => handleGenerateAll(filtered)}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {generatingAll
                  ? 'Generating...'
                  : `Generate All (${filtered.length} Invoice${filtered.length > 1 ? 's' : ''})`}
              </span>
            </button>
          )}
        </div>

        {/* Sites List */}
        <div className="p-6 overflow-y-auto flex-1 space-y-3 text-xs">
          {loading ? (
            <div className="text-center py-10 text-slate-500">Loading site-wise challans...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
              No sites with dispatched Delivery Challans found.
            </div>
          ) : (
            filtered.map((site) => (
              <div
                key={site.key}
                className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-slate-900 text-sm">{site.customerName}</span>
                      {site.customerCode && (
                        <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                          {site.customerCode}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-1.5 text-slate-600 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-medium">{site.siteAddress}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={generatingAll || generatingKey === site.key}
                    onClick={() => handleGenerateSiteInvoice(site)}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>
                      {generatingKey === site.key
                        ? 'Generating...'
                        : `Generate Combined Invoice (${site.challans.length} DC${site.challans.length > 1 ? 's' : ''})`}
                    </span>
                  </button>
                </div>

                {/* Combined DCs Badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center space-x-1 text-[11px] font-semibold text-slate-600 mr-1">
                    <Truck className="w-3 h-3" />
                    <span>DCs:</span>
                  </span>
                  {site.challans.map((dc: any) => (
                    <span
                      key={dc.id}
                      className="text-[11px] font-mono bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded"
                    >
                      {dc.challanNumber} ({dc.itemCount} Nos)
                    </span>
                  ))}
                </div>

                {/* Materials Summary */}
                <div className="bg-slate-50 rounded-md border border-slate-200/80 p-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700">
                  {site.materials.map((m: any) => (
                    <span key={m.materialId}>
                      <strong className="text-slate-900">{m.materialName}:</strong> {m.dispatchedQty} {m.uom}
                      {m.monthlyRate > 0 ? ` @ ₹${m.monthlyRate}/mo` : ''}
                    </span>
                  ))}
                </div>

                {/* Existing Invoices */}
                {site.invoices?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Existing invoices:</span>
                    {site.invoices.map((inv: any) => (
                      <span
                        key={inv.id}
                        className="font-mono bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded text-[10px]"
                      >
                        {inv.invoiceNumber} ({inv.status})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
