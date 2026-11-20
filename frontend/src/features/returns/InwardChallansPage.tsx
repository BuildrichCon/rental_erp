import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import {
  ArrowDownLeft,
  Printer,
  Eye,
  AlertOctagon,
  CheckCircle2,
  Search,
  X,
  Truck,
  RotateCcw,
  Plus,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { CreateInwardChallanModal } from './CreateInwardChallanModal';

export const InwardChallansPage: React.FC = () => {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [inwardChallans, setInwardChallans] = useState<any[]>([]);
  const [selectedInward, setSelectedInward] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setShowCreateModal(true);
      searchParams.delete('create');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACCEPTED' | 'ISSUES'>('ALL');

  useEffect(() => {
    fetchInward();
  }, []);

  const fetchInward = () => {
    setLoading(true);
    apiRequest('/returns')
      .then((res) => setInwardChallans(res.inwardChallans || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load inward challans');
      })
      .finally(() => setLoading(false));
  };

  const openPreview = (inwardId: string) => {
    apiRequest(`/returns/${inwardId}`)
      .then((res) => setSelectedInward(res.inwardChallan))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load inward challan preview');
      });
  };

  const filteredInwards = useMemo(() => {
    return inwardChallans.filter((ic) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        ic.challanNumber?.toLowerCase().includes(q) ||
        ic.deal?.customer?.legalName?.toLowerCase().includes(q) ||
        ic.vehicleNumber?.toLowerCase().includes(q) ||
        ic.driverName?.toLowerCase().includes(q);

      const totalDamaged = ic.items?.reduce((s: number, i: any) => s + (i.damagedQty || 0), 0) || 0;
      const totalMissing = ic.items?.reduce((s: number, i: any) => s + (i.missingQty || 0), 0) || 0;
      const hasIssues = totalDamaged > 0 || totalMissing > 0;

      const matchStatus =
        filterStatus === 'ALL' ||
        (filterStatus === 'ACCEPTED' && !hasIssues) ||
        (filterStatus === 'ISSUES' && hasIssues);

      return matchQuery && matchStatus;
    });
  }, [inwardChallans, searchQuery, filterStatus]);

  const stats = useMemo(() => {
    let totalItems = 0;
    let totalDamages = 0;
    let totalMissing = 0;
    for (const ic of inwardChallans) {
      for (const item of ic.items || []) {
        totalItems += item.receivedQty || 0;
        totalDamages += item.damagedQty || 0;
        totalMissing += item.missingQty || 0;
      }
    }
    return { totalItems, totalDamages, totalMissing };
  }, [inwardChallans]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Inward Challans & Material Returns</h2>
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              Yard Return Master
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Record physical material returns, quality inspection, and damage assessments
          </p>
        </div>
        <div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="crm-btn-primary flex items-center space-x-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>+ Record Inward Return</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
        <div className="crm-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-500 tracking-wider">
              Total Inward Returns
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1">
              {inwardChallans.length}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Completed gate-in inspections
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>

        <div className="crm-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-500 tracking-wider">
              Total Items Received
            </div>
            <div className="text-2xl font-black text-emerald-700 font-mono mt-1">
              {stats.totalItems.toLocaleString()} Nos
            </div>
            <div className="text-[11px] text-emerald-600 mt-0.5 font-medium">
              Restored to yard stock
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="crm-card p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-500 tracking-wider">
              Damaged / Missing Alerts
            </div>
            <div className="text-2xl font-black text-amber-700 font-mono mt-1">
              {stats.totalDamages + stats.totalMissing} Nos
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {stats.totalDamages} damaged, {stats.totalMissing} missing
            </div>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertOctagon className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="crm-card p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 no-print">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by challan no, customer, vehicle, or driver..."
            className="crm-control pl-9 text-xs"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center space-x-1 text-xs">
          <button
            onClick={() => setFilterStatus('ALL')}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
              filterStatus === 'ALL'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Returns ({inwardChallans.length})
          </button>
          <button
            onClick={() => setFilterStatus('ACCEPTED')}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
              filterStatus === 'ACCEPTED'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Accepted
          </button>
          <button
            onClick={() => setFilterStatus('ISSUES')}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
              filterStatus === 'ISSUES'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Damaged / Missing
          </button>
        </div>
      </div>

      {/* Inward Table */}
      <div className="crm-card overflow-hidden no-print">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
            <tr>
              <th className="p-3">Inward No</th>
              <th className="p-3">Return Date</th>
              <th className="p-3">Customer & Site</th>
              <th className="p-3">Vehicle / Driver</th>
              <th className="p-3">Returned Qty</th>
              <th className="p-3">Inspection Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filteredInwards.map((ic) => {
              const totalReceived = ic.items?.reduce((s: number, i: any) => s + (i.receivedQty || 0), 0) || 0;
              const totalDamaged = ic.items?.reduce((s: number, i: any) => s + (i.damagedQty || 0), 0) || 0;
              const totalMissing = ic.items?.reduce((s: number, i: any) => s + (i.missingQty || 0), 0) || 0;

              return (
                <tr key={ic.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3 font-mono font-bold text-blue-600">{ic.challanNumber}</td>
                  <td className="p-3 text-slate-500">{new Date(ic.returnDate).toLocaleDateString('en-GB')}</td>
                  <td className="p-3">
                    <div className="font-semibold text-slate-900">{ic.deal?.customer?.legalName}</div>
                    <div className="text-[11px] text-slate-500 truncate max-w-xs">{ic.deal?.siteAddress}</div>
                  </td>
                  <td className="p-3 font-mono">
                    <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-bold border border-slate-200">
                      {ic.vehicleNumber}
                    </span>
                    <div className="text-[11px] text-slate-500 font-sans mt-0.5">{ic.driverName}</div>
                  </td>
                  <td className="p-3 font-bold text-slate-900 font-mono">{totalReceived} Nos</td>
                  <td className="p-3">
                    {totalDamaged > 0 || totalMissing > 0 ? (
                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        <AlertOctagon className="w-3 h-3 text-amber-600" />
                        <span>{totalDamaged} Damaged / {totalMissing} Missing</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>All Accepted</span>
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => openPreview(ic.id)}
                      className="crm-btn-ghost inline-flex items-center space-x-1 py-1 px-2.5 text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View / Print</span>
                    </button>
                  </td>
                </tr>
              );
            })}
            {filteredInwards.length === 0 && !loading && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-400">
                  No inward return challans found matching your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Inward Challan Modal (Replicating Image 3 IN/219/2026-27 Layout) */}
      {selectedInward && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[95vh] overflow-y-auto p-6 border border-slate-300">
            {/* Modal Controls */}
            <div className="flex justify-between items-center pb-4 mb-4 border-b border-slate-200 no-print">
              <span className="text-sm font-bold text-slate-800">Print Preview: {selectedInward.challanNumber}</span>
              <div className="flex space-x-2">
                <button
                  onClick={() => window.print()}
                  className="crm-btn-primary inline-flex items-center space-x-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Inward Challan</span>
                </button>
                <button
                  onClick={() => setSelectedInward(null)}
                  className="crm-btn-ghost"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Document Sheet (Replicating Image 3 IN/219/2026-27 Layout) */}
            <div className="border-2 border-slate-900 p-6 text-slate-900 bg-white font-sans text-xs relative">
              {/* Header */}
              <div className="flex justify-between border-b-2 border-slate-900 pb-3">
                <div className="flex items-center space-x-3">
                  {selectedInward.company?.logoUrl || selectedInward.company?.iconUrl ? (
                    <img
                      src={selectedInward.company.logoUrl || selectedInward.company.iconUrl}
                      alt="Company Logo"
                      className="h-14 max-w-[150px] object-contain rounded border border-slate-300 p-1 bg-white"
                    />
                  ) : (
                    <div className="w-12 h-12 bg-slate-900 text-white flex items-center justify-center font-black text-xl rounded">
                      {selectedInward.company?.code?.substring(0, 2).toUpperCase() || 'BS'}
                    </div>
                  )}
                  <div>
                    <h1 className="text-xl font-black tracking-wider uppercase">
                      {selectedInward.company?.legalName || 'BUILDRICH SCAFFOLDING'}
                    </h1>
                    <p className="text-[10px] text-slate-600 font-medium">
                      {selectedInward.company?.addressLine1 || 'Sr. No. 31/5/1, Besides Akemi Business School, Marunji Road'}
                    </p>
                    <p className="text-[10px] text-slate-600 font-medium">
                      {selectedInward.company?.addressLine2 || 'Marunji (Wakad), Tal - Mulshi, Dist- Pune - 411057'}
                    </p>
                    <p className="text-[10px] text-slate-600">
                      Contact: 9284 924 724, 8788 188 985 | Email: rental@buildrich.in | Web: www.buildrich.in
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="inline-block bg-slate-900 text-white font-black text-sm px-4 py-1 uppercase rounded-sm tracking-widest">
                    Inward Challan
                  </div>
                </div>
              </div>

              {/* Customer & Vehicle Metadata Box (2-column layout from Image 3) */}
              <div className="grid grid-cols-2 border-b-2 border-slate-900 text-[11px]">
                {/* Left Column: Customer Details */}
                <div className="p-2 border-r-2 border-slate-900 space-y-1">
                  <div>
                    <span className="font-bold">M/S.: </span>
                    <strong className="text-xs uppercase">{selectedInward.deal?.customer?.legalName}</strong>
                  </div>
                  <div className="text-slate-600">{selectedInward.deal?.customer?.billingAddress}</div>
                  <div>
                    <span className="font-bold">GSTIN: </span>
                    <span>{selectedInward.deal?.customer?.gstin || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="font-bold">Site Add: </span>
                    <span>{selectedInward.deal?.siteAddress}</span>
                  </div>
                  <div className="pt-1">
                    <span className="font-bold">Contact Detail: </span>
                    <span>{selectedInward.deal?.customer?.contactPerson} : {selectedInward.deal?.customer?.contactPhone}</span>
                  </div>
                  <div>
                    <span className="font-bold">Email :- </span>
                    <span>{selectedInward.deal?.customer?.contactEmail || 'N/A'}</span>
                  </div>
                </div>

                {/* Right Column: Challan & Transport Details */}
                <div className="p-2 space-y-1">
                  <div className="grid grid-cols-2">
                    <span className="font-bold">Challan No.: </span>
                    <strong className="font-mono text-xs">{selectedInward.challanNumber}</strong>
                  </div>
                  <div className="grid grid-cols-2">
                    <span className="font-bold">Challan Date: </span>
                    <span>{new Date(selectedInward.returnDate).toLocaleDateString('en-GB')}</span>
                  </div>
                  <div className="grid grid-cols-2">
                    <span className="font-bold">W.O. No.: </span>
                    <span>{selectedInward.woNumber || 'N/A'}</span>
                  </div>
                  <div className="grid grid-cols-2">
                    <span className="font-bold">Vehicle No.: </span>
                    <strong className="font-mono">{selectedInward.vehicleNumber}</strong>
                  </div>
                  <div className="grid grid-cols-2">
                    <span className="font-bold">Driver Name: </span>
                    <span>{selectedInward.driverName}</span>
                  </div>
                  <div className="grid grid-cols-2">
                    <span className="font-bold">Mob No.: </span>
                    <span>{selectedInward.driverPhone}</span>
                  </div>
                  <div className="grid grid-cols-2">
                    <span className="font-bold">Transporter: </span>
                    <strong className="uppercase">{selectedInward.transporter}</strong>
                  </div>
                </div>
              </div>

              {/* Items Table (Image 3 layout: Qty as DC | Received) */}
              <div className="min-h-[220px]">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-900 bg-slate-50 font-bold">
                      <th className="p-2 border-r-2 border-slate-900 w-12 text-center">Sr.No.</th>
                      <th className="p-2 border-r-2 border-slate-900">Description of Goods</th>
                      <th className="p-2 border-r-2 border-slate-900 w-24 text-center">Qty as DC</th>
                      <th className="p-2 border-r-2 border-slate-900 w-24 text-center">Received</th>
                      <th className="p-2">Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInward.items?.map((item: any, idx: number) => (
                      <tr key={item.id} className="border-b border-slate-200">
                        <td className="p-2 border-r-2 border-slate-900 text-center">{idx + 1}</td>
                        <td className="p-2 border-r-2 border-slate-900 font-medium">
                          {item.material?.name} {item.material?.size ? `(${item.material?.size})` : ''}
                        </td>
                        <td className="p-2 border-r-2 border-slate-900 text-center font-bold">{item.qtyAsPerDc || item.receivedQty}</td>
                        <td className="p-2 border-r-2 border-slate-900 text-center font-bold text-emerald-800">{item.receivedQty}</td>
                        <td className="p-2">{item.inspectionRemarks || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-b-2 border-slate-900 font-bold bg-slate-50">
                      <td colSpan={2} className="p-2 border-r-2 border-slate-900 text-right">Total Qty</td>
                      <td className="p-2 border-r-2 border-slate-900 text-center text-sm">
                        {selectedInward.items?.reduce((s: number, i: any) => s + (i.qtyAsPerDc || i.receivedQty), 0)}
                      </td>
                      <td className="p-2 border-r-2 border-slate-900 text-center text-sm text-emerald-800">
                        {selectedInward.items?.reduce((s: number, i: any) => s + i.receivedQty, 0)}
                      </td>
                      <td className="p-2"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Terms & Declarations */}
              <div className="grid grid-cols-2 border-t-2 border-b-2 border-slate-900 mt-4 text-[10px]">
                <div className="p-2 border-r-2 border-slate-900 space-y-1">
                  <div className="font-bold underline uppercase">Terms & Conditions:</div>
                  <ol className="list-decimal list-inside space-y-0.5 text-slate-700">
                    <li>If any scaffolding material found damaged/scrap/lost then you have to pay charges of new material.</li>
                    <li>Material Should not be shifted from one site to another site without our permission.</li>
                    <li>Transportation (Both side), Loading, Unloading, Installation, Removing in Client scope.</li>
                  </ol>
                </div>
                <div className="p-3 text-center flex flex-col justify-center items-center bg-slate-50/60 font-black tracking-widest text-slate-800 space-y-1">
                  <div className="text-sm border-b border-slate-300 pb-0.5 w-full">RETURNABLE MATERIAL</div>
                  <div className="text-xs">NOT FOR SALES</div>
                  <div className="text-xs">DO NOT MODIFY OUR MATERIAL</div>
                </div>
              </div>

              {/* Signatures Area */}
              <div className="grid grid-cols-3 border-b-2 border-slate-900 text-[10px] min-h-[80px]">
                <div className="p-2 border-r-2 border-slate-900 flex flex-col justify-between">
                  <div>
                    <div>Name of Receiver: ________________________</div>
                    <div className="mt-1">Contact No: ____________________________</div>
                  </div>
                  <div className="font-bold">Receiver Sign. : ______________________</div>
                </div>

                <div className="p-2 border-r-2 border-slate-900 flex flex-col justify-end text-center">
                  <span className="font-bold text-slate-400">Customer Seal</span>
                </div>

                <div className="p-2 flex flex-col justify-between text-right">
                  <div className="text-[10px] font-bold uppercase">
                    For {selectedInward.company?.legalName || 'BUILDRICH SCAFFOLDING'}
                  </div>
                  <div className="font-bold mt-8">Authorised Signatory</div>
                </div>
              </div>

              <div className="text-center text-[9px] text-slate-400 mt-2">
                This is a computer generated document issued by Buildrich Scaffolding Rental ERP.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Inward Challan Modal */}
      {showCreateModal && (
        <CreateInwardChallanModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSuccess={(newInward) => {
            fetchInward();
            if (newInward?.id) {
              openPreview(newInward.id);
            }
          }}
        />
      )}
    </div>
  );
};
