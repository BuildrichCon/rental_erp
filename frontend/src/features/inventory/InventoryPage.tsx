import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/api';
import {
  Search,
  Scale,
  RefreshCw,
  Plus,
  Edit2,
  Package,
  Layers,
  X,
  Save,
  ArrowRight,
} from 'lucide-react';

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const isStoreOrAdmin = user?.role === 'STORE' || user?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState<'STOCK' | 'RECONCILIATION'>('STOCK');
  const [materials, setMaterials] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Reconciliation State
  const [reconcilData, setReconcilData] = useState<any | null>(null);
  const [reconcilLoading, setReconcilLoading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState('2026-10');
  const [reconcilRemarks, setReconcilRemarks] = useState('Verified stock report against challan book.');

  // Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [adjustStockMaterial, setAdjustStockMaterial] = useState<any | null>(null);
  const [supplierStockMaterial, setSupplierStockMaterial] = useState<any | null>(null);
  const [editMaterialItem, setEditMaterialItem] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form States
  const [newMaterialData, setNewMaterialData] = useState({
    code: '',
    name: '',
    category: 'FRAME',
    size: '',
    specification: '',
    uom: 'Nos',
    hsnCode: '995457',
    defaultMonthlyRate: 0,
    defaultDailyRate: 0,
    replacementCost: 0,
    initialAvailableQty: 0,
  });

  const [adjustStockData, setAdjustStockData] = useState({
    adjustmentType: 'SET_EXACT' as 'SET_EXACT' | 'ADD' | 'SUBTRACT',
    quantity: 0,
    reason: '',
  });

  const [supplierStockData, setSupplierStockData] = useState({
    supplierId: '',
    adjustmentType: 'SET_EXACT' as 'SET_EXACT' | 'ADD' | 'SUBTRACT',
    quantity: 0,
    reason: '',
  });

  const [editMaterialData, setEditMaterialData] = useState({
    name: '',
    category: '',
    size: '',
    specification: '',
    uom: '',
    hsnCode: '',
    defaultMonthlyRate: 0,
    defaultDailyRate: 0,
    replacementCost: 0,
  });

  useEffect(() => {
    fetchMaterials();
  }, [categoryFilter]);

  useEffect(() => {
    fetchSuppliers();
  }, []);

  useEffect(() => {
    if (activeTab === 'RECONCILIATION') {
      fetchReconciliation();
    }
  }, [activeTab]);

  const fetchMaterials = () => {
    const q = categoryFilter !== 'ALL' ? `?category=${categoryFilter}` : '';
    apiRequest(`/materials${q}`)
      .then((res) => setMaterials(res.materials || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load materials');
      })
      .finally(() => setLoading(false));
  };

  const fetchSuppliers = () => {
    apiRequest('/suppliers')
      .then((res) => setSuppliers(res.suppliers || []))
      .catch((err) => console.error(err));
  };

  const fetchReconciliation = () => {
    setReconcilLoading(true);
    apiRequest('/inventory/reconciliation')
      .then((res) => setReconcilData(res))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load stock reconciliation');
      })
      .finally(() => setReconcilLoading(false));
  };

  const handlePostReconciliation = async () => {
    try {
      await apiRequest('/inventory/reconciliation', {
        method: 'POST',
        body: JSON.stringify({
          reconciledMonth: selectedMonth,
          remarks: reconcilRemarks,
        }),
      });
      toast.success(`Month-End stock reconciliation for ${selectedMonth} recorded successfully!`);
      fetchReconciliation();
    } catch (err: any) {
      toast.error(err.message || 'Failed to post reconciliation.');
    }
  };

  const openAddModal = () => {
    const maxNum = materials.reduce((max, m) => {
      const match = m.code?.match(/MAT-(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        return num > max ? num : max;
      }
      return max;
    }, 0);
    const nextCode = `MAT-${String(maxNum + 1).padStart(3, '0')}`;

    setNewMaterialData({
      code: nextCode,
      name: '',
      category: 'FRAME',
      size: '',
      specification: '',
      uom: 'Nos',
      hsnCode: '995457',
      defaultMonthlyRate: 0,
      defaultDailyRate: 0,
      replacementCost: 0,
      initialAvailableQty: 0,
    });
    setShowAddModal(true);
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMaterialData.code.trim()) {
      toast.error('Material code is required');
      return;
    }
    if (!newMaterialData.name.trim()) {
      toast.error('Material name is required');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/materials', {
        method: 'POST',
        body: JSON.stringify({
          ...newMaterialData,
          defaultMonthlyRate: Number(newMaterialData.defaultMonthlyRate),
          defaultDailyRate: Number(newMaterialData.defaultDailyRate),
          replacementCost: Number(newMaterialData.replacementCost) || undefined,
          initialAvailableQty: Number(newMaterialData.initialAvailableQty) || 0,
        }),
      });
      toast.success(`Material ${newMaterialData.name} (${newMaterialData.code}) added successfully!`);
      setShowAddModal(false);
      fetchMaterials();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create material.');
    } finally {
      setSubmitting(false);
    }
  };

  const openAdjustStockModal = (m: any) => {
    setAdjustStockMaterial(m);
    setAdjustStockData({
      adjustmentType: 'SET_EXACT',
      quantity: m.ownedAvailable || 0,
      reason: 'Physical yard count verification',
    });
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustStockMaterial) return;
    setSubmitting(true);
    try {
      const res = await apiRequest('/inventory/adjust-stock', {
        method: 'POST',
        body: JSON.stringify({
          materialId: adjustStockMaterial.id,
          adjustmentType: adjustStockData.adjustmentType,
          quantity: Number(adjustStockData.quantity),
          reason: adjustStockData.reason,
        }),
      });
      toast.success(res.message || 'Company stock updated successfully!');
      setAdjustStockMaterial(null);
      fetchMaterials();
    } catch (err: any) {
      toast.error(err.message || 'Failed to adjust stock.');
    } finally {
      setSubmitting(false);
    }
  };

  const openSupplierStockModal = (m: any) => {
    setSupplierStockMaterial(m);
    setSupplierStockData({
      supplierId: suppliers.length > 0 ? suppliers[0].id : '',
      adjustmentType: 'SET_EXACT',
      quantity: 0,
      reason: 'Supplier stock allocation to yard',
    });
  };

  const handleAdjustSupplierStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierStockMaterial) return;
    if (!supplierStockData.supplierId) {
      toast.warning('Please select a supplier.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/inventory/supplier-stock', {
        method: 'POST',
        body: JSON.stringify({
          materialId: supplierStockMaterial.id,
          supplierId: supplierStockData.supplierId,
          adjustmentType: supplierStockData.adjustmentType,
          quantity: Number(supplierStockData.quantity),
          reason: supplierStockData.reason,
        }),
      });
      toast.success(res.message || 'Supplier stock updated successfully!');
      setSupplierStockMaterial(null);
      fetchMaterials();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update supplier stock.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditMaterialModal = (m: any) => {
    setEditMaterialItem(m);
    setEditMaterialData({
      name: m.name || '',
      category: m.category || '',
      size: m.size || '',
      specification: m.specification || '',
      uom: m.uom || 'Nos',
      hsnCode: m.hsnCode || '',
      defaultMonthlyRate: Number(m.defaultMonthlyRate) || 0,
      defaultDailyRate: Number(m.defaultDailyRate) || 0,
      replacementCost: Number(m.replacementCost) || 0,
    });
  };

  const handleUpdateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMaterialItem) return;
    setSubmitting(true);
    try {
      await apiRequest(`/materials/${editMaterialItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editMaterialData.name.trim(),
          category: editMaterialData.category,
          size: editMaterialData.size.trim() || undefined,
          specification: editMaterialData.specification.trim() || undefined,
          uom: editMaterialData.uom,
          hsnCode: editMaterialData.hsnCode.trim() || undefined,
          defaultMonthlyRate: Number(editMaterialData.defaultMonthlyRate),
          defaultDailyRate: Number(editMaterialData.defaultDailyRate),
          replacementCost: Number(editMaterialData.replacementCost) || undefined,
        }),
      });
      toast.success(`Material ${editMaterialItem.code} updated successfully!`);
      setEditMaterialItem(null);
      fetchMaterials();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update material.');
    } finally {
      setSubmitting(false);
    }
  };

  const categories = [
    'ALL',
    'FRAME',
    'BRACING',
    'PLATFORM',
    'COUPLER',
    'PIPE',
    'PIN',
    'CUPLOCK',
    'JACK',
    'PROP',
    'TROLLEY',
    'ACCESSORY',
  ];

  const materialCategories = [
    'FRAME',
    'BRACING',
    'PLATFORM',
    'COUPLER',
    'PIPE',
    'PIN',
    'CUPLOCK',
    'JACK',
    'PROP',
    'TROLLEY',
    'ACCESSORY',
  ];

  const filteredMaterials = materials.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.code.toLowerCase().includes(search.toLowerCase()) ||
      (m.size && m.size.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Inventory Ledger & Stock Reconciliation
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            SOP Step 3, 13 & 15 &bull; Real-time yard stock, company vs supplier materials, and auto-dispatch tracking.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          {isStoreOrAdmin && (
            <button
              onClick={openAddModal}
              className="crm-btn-primary"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add New Inventory</span>
            </button>
          )}

          <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold shadow-xs">
            <button
              onClick={() => setActiveTab('STOCK')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                activeTab === 'STOCK' ? 'bg-slate-900 text-white font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Physical Stock Master ({materials.length})
            </button>
            <button
              onClick={() => setActiveTab('RECONCILIATION')}
              className={`px-3 py-1.5 rounded-lg transition-colors flex items-center space-x-1 ${
                activeTab === 'RECONCILIATION'
                  ? 'bg-blue-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-3.5 h-3.5 mr-1" />
              <span>Challan Book Reconciliation (SOP 15)</span>
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'STOCK' && (
        <div className="space-y-4">
          {/* CRM Toolbar matching reference CRM */}
          <div className="crm-card p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search material by name, code, or size..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  ×
                </button>
              )}
            </div>

            <div className="flex items-center space-x-1.5 overflow-x-auto text-xs py-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                    categoryFilter === cat
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Materials Table */}
          <div className="crm-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[900px] border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4 w-16">Code</th>
                    <th className="py-3 px-4">Material & Specification</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-center bg-blue-50/40 text-blue-900 border-x border-blue-100">
                      Company Available
                    </th>
                    <th className="py-3 px-4 text-center">Reserved</th>
                    <th className="py-3 px-4 text-center">On Rent</th>
                    <th className="py-3 px-4 text-center bg-amber-50/40 text-amber-900 border-x border-amber-100">
                      Supplier Owned
                    </th>
                    <th className="py-3 px-4 text-right">Default Rate (Mo / Day)</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="text-center py-10 text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                        Loading materials catalog...
                      </td>
                    </tr>
                  ) : filteredMaterials.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-12 text-slate-400">
                        No materials found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredMaterials.map((m) => (
                      <tr key={m.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-700">{m.code}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{m.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {m.size || 'Standard'} &bull; UOM: {m.uom} &bull; HSN: {m.hsnCode}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="crm-tag crm-tag--muted">
                            {m.category}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-blue-800 bg-blue-50/20 border-x border-blue-100 font-mono text-sm">
                          {m.ownedAvailable}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-medium text-purple-700">
                          {m.ownedReserved}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono font-medium text-slate-700">
                          {m.ownedRented}
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-amber-800 bg-amber-50/20 border-x border-amber-100 font-mono text-sm">
                          {m.supplierTotal > 0 ? (
                            <span className="text-amber-800 font-bold">{m.supplierTotal}</span>
                          ) : (
                            <span className="text-slate-300 font-normal">0</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold">
                          <div>₹ {Number(m.defaultMonthlyRate).toFixed(2)} / mo</div>
                          <div className="text-[10px] text-slate-400">
                            ₹ {Number(m.defaultDailyRate).toFixed(2)} / day
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                          {isStoreOrAdmin ? (
                            <div className="inline-flex items-center space-x-1">
                              <button
                                onClick={() => openAdjustStockModal(m)}
                                className="inline-flex items-center px-2 py-1 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer"
                                title="Edit / Adjust Company Physical Stock"
                              >
                                <Package className="w-3.5 h-3.5 mr-1 text-blue-600" />
                                <span>Stock</span>
                              </button>
                              <button
                                onClick={() => openSupplierStockModal(m)}
                                className="inline-flex items-center px-2 py-1 text-xs font-semibold rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition-colors cursor-pointer"
                                title="Edit / Adjust Supplier-Owned Stock"
                              >
                                <Layers className="w-3.5 h-3.5 mr-1 text-amber-600" />
                                <span>Supplier</span>
                              </button>
                              <button
                                onClick={() => openEditMaterialModal(m)}
                                className="inline-flex items-center p-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300 transition-colors cursor-pointer"
                                title="Edit Material Specifications & Rates"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-slate-600" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Read-only</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'RECONCILIATION' && (
        <div className="space-y-6">
          {reconcilLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
              Calculating real-time Challan Book vs Yard Stock balances...
            </div>
          ) : reconcilData?.currentSummary ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="crm-card p-4">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Total Physical Yard Stock
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
                    {reconcilData.currentSummary.totalPhysicalQty.toLocaleString('en-IN')} Nos
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Available + In Yard</div>
                </div>

                <div className="crm-card p-4">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Outward Dispatched (DC Book)
                  </div>
                  <div className="text-2xl font-black text-blue-600 mt-1 font-mono">
                    {reconcilData.currentSummary.totalDcDispatchedQty.toLocaleString('en-IN')} Nos
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Total Returnable Challans</div>
                </div>

                <div className="crm-card p-4">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Inward Received (Return Book)
                  </div>
                  <div className="text-2xl font-black text-emerald-600 mt-1 font-mono">
                    {reconcilData.currentSummary.totalInwardReceivedQty.toLocaleString('en-IN')} Nos
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Verified Return Challans</div>
                </div>

                <div className="crm-card p-4">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Active On Rent Balance
                  </div>
                  <div className="text-2xl font-black text-indigo-600 mt-1 font-mono">
                    {reconcilData.currentSummary.activeOnRentQty.toLocaleString('en-IN')} Nos
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">At Client Sites</div>
                </div>
              </div>

              {/* Month-End Reconciliation Trigger Box (SOP Step 15) */}
              <div className="crm-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900">
                      SOP Step 15: Monthly Physical Count vs Challan Book Reconciliation
                    </h3>
                    <p className="text-xs text-slate-500">
                      Compare physical yard count with Delivery Challan & Inward books. Record variance to audit ledger.
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="crm-control w-auto font-bold bg-white"
                    />
                    <button
                      onClick={handlePostReconciliation}
                      className="crm-btn-primary"
                    >
                      Record Reconciliation
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 bg-slate-50 rounded-xl space-y-1">
                    <span className="font-bold text-slate-700">Reconciliation Status:</span>{' '}
                    <span
                      className={`crm-tag ${
                        reconcilData.currentSummary.reconciliationStatus === 'BALANCED'
                          ? 'crm-tag--ok'
                          : 'crm-tag--warn'
                      }`}
                    >
                      {reconcilData.currentSummary.reconciliationStatus}
                    </span>
                    <div className="text-slate-500 text-[11px]">
                      Formula: Outward Dispatched ({reconcilData.currentSummary.totalDcDispatchedQty}) - Inward Returns ({reconcilData.currentSummary.totalInwardReceivedQty}) = Active On Rent ({reconcilData.currentSummary.activeOnRentQty})
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 rounded-xl space-y-1">
                    <span className="font-bold text-slate-700">Damaged & Missing Scaffolding:</span>
                    <div className="text-slate-600">
                      Damaged/Bent in yard & returns:{' '}
                      <strong className="text-amber-700">{reconcilData.currentSummary.damagedBentQty} Nos</strong>
                    </div>
                  </div>
                </div>

                {/* History Table */}
                {reconcilData.history && reconcilData.history.length > 0 && (
                  <div className="pt-2">
                    <h4 className="text-xs font-bold text-slate-800 mb-2">Past Reconciliation Audit Logs</h4>
                    <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
                      <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-600 border-b">
                        <tr>
                          <th className="p-3">Month</th>
                          <th className="p-3">Yard Stock</th>
                          <th className="p-3">DC Dispatched</th>
                          <th className="p-3">Inward Returns</th>
                          <th className="p-3">Active On Rent</th>
                          <th className="p-3">Damaged</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reconcilData.history.map((h: any) => (
                          <tr key={h.id}>
                            <td className="p-3 font-mono font-bold text-slate-900">{h.reconciledMonth}</td>
                            <td className="p-3 font-mono">{h.totalPhysicalQty}</td>
                            <td className="p-3 font-mono text-blue-700">{h.totalDcDispatchedQty}</td>
                            <td className="p-3 font-mono text-emerald-700">{h.totalInwardReceivedQty}</td>
                            <td className="p-3 font-mono font-bold">{h.activeOnRentQty}</td>
                            <td className="p-3 font-mono text-rose-600">{h.damagedBentQty}</td>
                            <td className="p-3">
                              <span
                                className={`crm-tag ${
                                  h.reconciliationStatus === 'BALANCED'
                                    ? 'crm-tag--ok'
                                    : 'crm-tag--bad'
                                }`}
                              >
                                {h.reconciliationStatus}
                              </span>
                            </td>
                            <td className="p-3 text-slate-500 truncate max-w-xs">{h.remarks || 'N/A'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* 1. MODAL: Add New Inventory Material */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200 text-slate-800 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Add New Inventory Material</h3>
                  <p className="text-xs text-slate-500">Define catalog item, rates, specifications, and initial physical stock</p>
                </div>
              </div>
              <button onClick={() => setShowAddModal(false)} className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateMaterial} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="crm-label">Material Code *</label>
                  <input
                    type="text"
                    required
                    value={newMaterialData.code}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, code: e.target.value.toUpperCase() })}
                    className="crm-control font-mono font-bold text-blue-700 uppercase bg-white"
                    placeholder="e.g. MAT-058"
                  />
                </div>

                <div>
                  <label className="crm-label">Material Name *</label>
                  <input
                    type="text"
                    required
                    value={newMaterialData.name}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, name: e.target.value })}
                    className="crm-control font-semibold bg-white"
                    placeholder="e.g. Jack Base Plate (150 x 150mm)"
                  />
                </div>

                <div>
                  <label className="crm-label">Category *</label>
                  <select
                    value={newMaterialData.category}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, category: e.target.value })}
                    className="crm-control font-semibold bg-white"
                  >
                    {materialCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="crm-label">Size / Dimension</label>
                  <input
                    type="text"
                    value={newMaterialData.size}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, size: e.target.value })}
                    className="crm-control bg-white"
                    placeholder="e.g. 150mm x 150mm"
                  />
                </div>

                <div>
                  <label className="crm-label">Specification / Standard</label>
                  <input
                    type="text"
                    value={newMaterialData.specification}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, specification: e.target.value })}
                    className="crm-control bg-white"
                    placeholder="e.g. MS Solid Stem, 6mm Base Plate"
                  />
                </div>

                <div>
                  <label className="crm-label">Unit of Measure (UOM)</label>
                  <select
                    value={newMaterialData.uom}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, uom: e.target.value })}
                    className="crm-control font-semibold bg-white"
                  >
                    <option value="Nos">Nos</option>
                    <option value="Mtr">Mtr</option>
                    <option value="Kg">Kg</option>
                    <option value="Set">Set</option>
                  </select>
                </div>

                <div>
                  <label className="crm-label">HSN / SAC Code</label>
                  <input
                    type="text"
                    value={newMaterialData.hsnCode}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, hsnCode: e.target.value })}
                    className="crm-control font-mono bg-white"
                    placeholder="995457"
                  />
                </div>

                <div>
                  <label className="crm-label">Initial Physical Stock in Yard</label>
                  <input
                    type="number"
                    min="0"
                    value={newMaterialData.initialAvailableQty}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, initialAvailableQty: Number(e.target.value) })}
                    className="crm-control font-mono font-bold text-emerald-700 bg-white"
                    placeholder="0"
                  />
                </div>

                <div>
                  <label className="crm-label">Default Monthly Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={newMaterialData.defaultMonthlyRate}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, defaultMonthlyRate: Number(e.target.value) })}
                    className="crm-control font-mono font-bold bg-white"
                    placeholder="50.00"
                  />
                </div>

                <div>
                  <label className="crm-label">Default Daily Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={newMaterialData.defaultDailyRate}
                    onChange={(e) => setNewMaterialData({ ...newMaterialData, defaultDailyRate: Number(e.target.value) })}
                    className="crm-control font-mono font-bold bg-white"
                    placeholder="2.00"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="crm-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crm-btn-primary"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? 'Saving Material...' : 'Save Material & Stock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. MODAL: Adjust Company Physical Stock */}
      {adjustStockMaterial && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 text-slate-800 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Edit Company Physical Stock</h3>
                  <p className="text-xs text-slate-500 font-mono font-bold text-blue-700">
                    {adjustStockMaterial.code} &bull; {adjustStockMaterial.name}
                  </p>
                </div>
              </div>
              <button onClick={() => setAdjustStockMaterial(null)} className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
              <div>
                <span className="text-[10px] text-slate-400 font-semibold uppercase">In Yard Available</span>
                <p className="text-base font-black text-blue-800 font-mono">{adjustStockMaterial.ownedAvailable} Nos</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-semibold uppercase">Reserved</span>
                <p className="text-base font-black text-purple-700 font-mono">{adjustStockMaterial.ownedReserved} Nos</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-semibold uppercase">On Rent (Sites)</span>
                <p className="text-base font-black text-slate-700 font-mono">{adjustStockMaterial.ownedRented} Nos</p>
              </div>
            </div>

            <form onSubmit={handleAdjustStock} className="space-y-4 text-xs">
              <div>
                <label className="crm-label">Adjustment Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'SET_EXACT', label: 'Set Exact Count' },
                    { id: 'ADD', label: 'Add (+) to Yard' },
                    { id: 'SUBTRACT', label: 'Deduct (-) Scrapped' },
                  ].map((mode) => (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() => setAdjustStockData({ ...adjustStockData, adjustmentType: mode.id as any })}
                      className={`p-2 rounded-xl font-bold border transition-all text-center text-xs ${
                        adjustStockData.adjustmentType === mode.id
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="crm-label">
                  {adjustStockData.adjustmentType === 'SET_EXACT' ? 'New Total Available Quantity *' : 'Quantity to Adjust *'}
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={adjustStockData.quantity}
                  onChange={(e) => setAdjustStockData({ ...adjustStockData, quantity: Number(e.target.value) })}
                  className="crm-control font-mono font-bold text-lg text-slate-900 bg-white"
                />
              </div>

              {/* Dynamic Live Preview */}
              {(() => {
                const current = adjustStockMaterial.ownedAvailable || 0;
                let calculated = current;
                if (adjustStockData.adjustmentType === 'SET_EXACT') calculated = adjustStockData.quantity;
                else if (adjustStockData.adjustmentType === 'ADD') calculated = current + adjustStockData.quantity;
                else if (adjustStockData.adjustmentType === 'SUBTRACT') calculated = Math.max(0, current - adjustStockData.quantity);
                const diff = calculated - current;

                return (
                  <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Calculated Available:</span>
                    <div className="flex items-center space-x-2">
                      <span className="font-mono text-slate-500">{current} Nos</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono font-black text-blue-900 text-sm">{calculated} Nos</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${diff >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                        {diff >= 0 ? `+${diff}` : `${diff}`}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="crm-label">Reason / Note for Stock Ledger *</label>
                <input
                  type="text"
                  required
                  value={adjustStockData.reason}
                  onChange={(e) => setAdjustStockData({ ...adjustStockData, reason: e.target.value })}
                  placeholder="e.g. Physical yard recount, fabrication receipt, scrap write-off"
                  className="crm-control bg-white"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAdjustStockMaterial(null)}
                  className="crm-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crm-btn-primary"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? 'Updating Stock...' : 'Update Company Stock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. MODAL: Edit Supplier-Owned Stock */}
      {supplierStockMaterial && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 text-slate-800 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Edit / Allocate Supplier Stock</h3>
                  <p className="text-xs text-slate-500 font-mono font-bold text-amber-800">
                    {supplierStockMaterial.code} &bull; {supplierStockMaterial.name}
                  </p>
                </div>
              </div>
              <button onClick={() => setSupplierStockMaterial(null)} className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 text-xs space-y-1.5">
              <span className="font-bold text-amber-900 block">Existing Supplier Stock for this item:</span>
              {supplierStockMaterial.balances && supplierStockMaterial.balances.some((b: any) => b.ownership === 'SUPPLIER_OWNED') ? (
                <div className="space-y-1">
                  {supplierStockMaterial.balances
                    .filter((b: any) => b.ownership === 'SUPPLIER_OWNED')
                    .map((b: any) => (
                      <div key={b.id} className="flex justify-between items-center bg-white px-2.5 py-1.5 rounded-lg border border-amber-100 font-mono">
                        <span className="font-bold text-slate-800">{b.supplier?.name || b.supplier?.code || 'Supplier'}</span>
                        <span className="text-amber-800 font-bold">{b.availableQty} Nos in yard &bull; {b.rentedOutQty} at sites</span>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="text-slate-500 italic">No supplier-owned stock currently registered for this material.</p>
              )}
            </div>

            <form onSubmit={handleAdjustSupplierStock} className="space-y-4 text-xs">
              <div>
                <label className="crm-label">Select Supplier *</label>
                <select
                  required
                  value={supplierStockData.supplierId}
                  onChange={(e) => setSupplierStockData({ ...supplierStockData, supplierId: e.target.value })}
                  className="crm-control font-semibold bg-white"
                >
                  <option value="">-- Choose Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} - {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="crm-label">Adjustment Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'SET_EXACT', label: 'Set Exact Count' },
                    { id: 'ADD', label: 'Add (+) to Yard' },
                    { id: 'SUBTRACT', label: 'Return / Deduct (-)' },
                  ].map((mode) => (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() => setSupplierStockData({ ...supplierStockData, adjustmentType: mode.id as any })}
                      className={`p-2 rounded-xl font-bold border transition-all text-center text-xs ${
                        supplierStockData.adjustmentType === mode.id
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="crm-label">Quantity (Nos) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={supplierStockData.quantity}
                  onChange={(e) => setSupplierStockData({ ...supplierStockData, quantity: Number(e.target.value) })}
                  className="crm-control font-mono font-bold text-lg text-amber-900 bg-white"
                />
              </div>

              <div>
                <label className="crm-label">Remarks / Inward Ref</label>
                <input
                  type="text"
                  value={supplierStockData.reason}
                  onChange={(e) => setSupplierStockData({ ...supplierStockData, reason: e.target.value })}
                  placeholder="e.g. Received from supplier gate, DC ref"
                  className="crm-control bg-white"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSupplierStockMaterial(null)}
                  className="crm-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crm-btn-primary bg-amber-600 hover:bg-amber-700"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? 'Saving...' : 'Save Supplier Stock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. MODAL: Edit Material Specifications & Rates */}
      {editMaterialItem && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 text-slate-800 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-slate-100 text-slate-700 rounded-xl">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Edit Material Specifications & Rates</h3>
                  <p className="text-xs text-slate-500 font-mono font-bold text-blue-700">{editMaterialItem.code}</p>
                </div>
              </div>
              <button onClick={() => setEditMaterialItem(null)} className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateMaterial} className="space-y-4 text-xs">
              <div>
                <label className="crm-label">Material Name *</label>
                <input
                  type="text"
                  required
                  value={editMaterialData.name}
                  onChange={(e) => setEditMaterialData({ ...editMaterialData, name: e.target.value })}
                  className="crm-control font-semibold bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="crm-label">Category</label>
                  <select
                    value={editMaterialData.category}
                    onChange={(e) => setEditMaterialData({ ...editMaterialData, category: e.target.value })}
                    className="crm-control font-semibold bg-white"
                  >
                    {materialCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="crm-label">Size / Dimension</label>
                  <input
                    type="text"
                    value={editMaterialData.size}
                    onChange={(e) => setEditMaterialData({ ...editMaterialData, size: e.target.value })}
                    className="crm-control bg-white"
                  />
                </div>

                <div>
                  <label className="crm-label">Specification</label>
                  <input
                    type="text"
                    value={editMaterialData.specification}
                    onChange={(e) => setEditMaterialData({ ...editMaterialData, specification: e.target.value })}
                    className="crm-control bg-white"
                  />
                </div>

                <div>
                  <label className="crm-label">HSN / SAC Code</label>
                  <input
                    type="text"
                    value={editMaterialData.hsnCode}
                    onChange={(e) => setEditMaterialData({ ...editMaterialData, hsnCode: e.target.value })}
                    className="crm-control font-mono bg-white"
                  />
                </div>

                <div>
                  <label className="crm-label">Default Monthly Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editMaterialData.defaultMonthlyRate}
                    onChange={(e) => setEditMaterialData({ ...editMaterialData, defaultMonthlyRate: Number(e.target.value) })}
                    className="crm-control font-mono font-bold bg-white"
                  />
                </div>

                <div>
                  <label className="crm-label">Default Daily Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editMaterialData.defaultDailyRate}
                    onChange={(e) => setEditMaterialData({ ...editMaterialData, defaultDailyRate: Number(e.target.value) })}
                    className="crm-control font-mono font-bold bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="crm-label">Replacement Cost (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editMaterialData.replacementCost}
                  onChange={(e) => setEditMaterialData({ ...editMaterialData, replacementCost: Number(e.target.value) })}
                  className="crm-control font-mono bg-white"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditMaterialItem(null)}
                  className="crm-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crm-btn-primary"
                >
                  <Save className="w-4 h-4" />
                  <span>{submitting ? 'Updating...' : 'Update Material'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
