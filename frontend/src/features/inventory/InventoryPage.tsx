import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/api';
import { ExportDataButton } from '../../components/ExportDataButton';
import {
  Search,
  Scale,
  RefreshCw,
  Plus,
  Edit2,
  Trash2,
  Package,
  Layers,
  X,
  Save,
  ArrowRight,
  Info,
  ExternalLink,
} from 'lucide-react';
import { MaterialDetailsModal } from './MaterialDetailsModal';
import { CreateCompositeItemModal } from './CreateCompositeItemModal';
import { PaginationBar } from '../../components/PaginationBar';

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const isStoreOrAdmin = user?.role === 'STORE' || user?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState<'STOCK' | 'RECONCILIATION'>('STOCK');
  const [materials, setMaterials] = useState<any[]>([]);
  const [showCompositeModal, setShowCompositeModal] = useState(false);
  const [editingComposite, setEditingComposite] = useState<any | null>(null);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Parameterized Query & Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [paginationMeta, setPaginationMeta] = useState({
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 1,
    hasPrevPage: false,
    hasNextPage: false,
  });

  // Reconciliation State
  const [reconcilData, setReconcilData] = useState<any | null>(null);
  const [reconcilLoading, setReconcilLoading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState('2026-10');
  const [reconcilRemarks, setReconcilRemarks] = useState('Verified stock report against challan book.');

  // Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedMaterialForDetails, setSelectedMaterialForDetails] = useState<any | null>(null);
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
    adjustmentType: 'SET_EXACT' as 'SET_EXACT' | 'ADD' | 'SUBTRACT' | 'SET_TOTAL',
    quantity: 0,
    reason: '',
  });
  const [editingTotalId, setEditingTotalId] = useState<string | null>(null);
  const [editingTotalValue, setEditingTotalValue] = useState<string>('');
  const [savingTotalId, setSavingTotalId] = useState<string | null>(null);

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
  }, [categoryFilter, currentPage, pageSize, search]);

  useEffect(() => {
    fetchSuppliers();
  }, []);

  useEffect(() => {
    if (activeTab === 'RECONCILIATION') {
      fetchReconciliation();
    }
  }, [activeTab]);

  const fetchMaterials = () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(currentPage));
    params.set('limit', String(pageSize));
    if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
    if (search.trim()) params.set('search', search.trim());

    apiRequest(`/materials?${params.toString()}`)
      .then((res) => {
        setMaterials(res.materials || []);
        if (res.pagination) {
          setPaginationMeta(res.pagination);
        } else {
          setPaginationMeta({
            page: 1,
            limit: res.materials?.length || 10,
            totalItems: res.materials?.length || 0,
            totalPages: 1,
            hasPrevPage: false,
            hasNextPage: false,
          });
        }
      })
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

  const handleSaveInlineTotal = async (m: any) => {
    const newTotal = parseInt(editingTotalValue, 10);
    if (isNaN(newTotal) || newTotal < 0) {
      toast.warning('Please enter a valid non-negative Total Stock number.');
      return;
    }
    const committed = (m.ownedReserved || 0) + (m.ownedRented || 0);
    if (newTotal < committed) {
      toast.warning(
        `Total Stock (${newTotal}) cannot be less than Reserved (${m.ownedReserved || 0}) + On Site (${m.ownedRented || 0}) = ${committed} Nos.`
      );
      return;
    }
    setSavingTotalId(m.id);
    try {
      const res = await apiRequest('/inventory/adjust-stock', {
        method: 'POST',
        body: JSON.stringify({
          materialId: m.id,
          adjustmentType: 'SET_TOTAL',
          quantity: newTotal,
          reason: 'Total stock updated (Owned Available + Reserved + On Site)',
        }),
      });
      toast.success(res.message || `Total stock updated to ${newTotal} Nos`);
      setEditingTotalId(null);
      fetchMaterials();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update total stock.');
    } finally {
      setSavingTotalId(null);
    }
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

  // Server-side parameterized search & category filter feeds `materials` directly
  const filteredMaterials = materials;

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              Inventory & Yard Stock
            </h1>
            <span className="text-xs font-mono font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              {paginationMeta.totalItems} Items
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time physical yard stock, company owned vs. supplier material allocations, and dispatch tracking
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <ExportDataButton dataset="inventory" label="Export Stock" hideDateFilter />
          {isStoreOrAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingComposite(null);
                  setShowCompositeModal(true);
                }}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>Composite item</span>
              </button>
              <button
                onClick={openAddModal}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add material</span>
              </button>
            </>
          )}

          <div className="flex rounded-md border border-slate-200 bg-white p-0.5 text-xs font-medium">
            <button
              onClick={() => setActiveTab('STOCK')}
              className={`px-3 py-1 rounded transition-colors ${
                activeTab === 'STOCK' ? 'bg-slate-900 text-white font-medium' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stock ledger
            </button>
            <button
              onClick={() => setActiveTab('RECONCILIATION')}
              className={`px-3 py-1 rounded transition-colors flex items-center space-x-1 ${
                activeTab === 'RECONCILIATION'
                  ? 'bg-slate-900 text-white font-medium'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-3.5 h-3.5 mr-1" />
              <span>Reconciliation</span>
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'STOCK' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search material by name, code, or size..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-md pl-9 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
              />
              {search && (
                <button
                  onClick={() => {
                    setSearch('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs font-medium"
                >
                  ×
                </button>
              )}
            </div>

            <div className="flex items-center space-x-1 overflow-x-auto text-xs py-0.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setCategoryFilter(cat);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat === 'ALL' ? 'All' : cat}
                </button>
              ))}
            </div>
          </div>

          {/* Materials Table */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[900px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-4 w-16">Code</th>
                    <th className="py-2.5 px-4">Material & Specification</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4 text-center bg-slate-100/70 text-slate-800 border-x border-slate-200">
                      Owned Available
                    </th>
                    <th className="py-2.5 px-4 text-center">Reserved</th>
                    <th className="py-2.5 px-4 text-center">On Site</th>
                    <th
                      className="py-2.5 px-4 text-center bg-blue-50/70 text-blue-900 border-x border-blue-200/80"
                      title="Combined Owned Stock (Owned Available + Reserved + On Site) — Click to edit"
                    >
                      Total Stock
                    </th>
                    <th className="py-2.5 px-4 text-center bg-amber-50/70 text-amber-900 border-x border-amber-200/80">
                      Supplier Owned
                    </th>
                    <th className="py-2.5 px-4 text-right">Default Rate (Mo / Day)</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="text-center py-10 text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-900" />
                        Loading materials catalog...
                      </td>
                    </tr>
                  ) : filteredMaterials.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="text-center py-12 text-slate-400">
                        No materials found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredMaterials.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono font-medium text-slate-900">
                          <button
                            type="button"
                            onClick={() => setSelectedMaterialForDetails(m)}
                            className="hover:underline text-blue-600 hover:text-blue-800 font-bold cursor-pointer"
                            title="Click to view complete stock, renters, damage and profit analytics"
                          >
                            {m.code}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedMaterialForDetails(m)}
                            className="text-left group cursor-pointer block"
                            title="Click to view full material stock, renters, damage & revenue analytics"
                          >
                            <div className="font-semibold text-slate-900 group-hover:text-blue-600 group-hover:underline flex items-center space-x-1.5">
                              <span>{m.name}</span>
                              {m.isComposite && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                  Set
                                </span>
                              )}
                              <Info className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {m.size || 'Standard'} • UOM: {m.uom} • HSN: {m.hsnCode}
                            </div>
                            {m.isComposite && Array.isArray(m.components) && m.components.length > 0 && (
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                {m.components.map((c: any) => `${c.quantity}× ${c.name}`).join(' + ')}
                                {typeof m.buildableQty === 'number' && (
                                  <span className="ml-1.5 font-mono tabular-nums font-medium text-emerald-700">
                                    · Can build {m.buildableQty}
                                  </span>
                                )}
                              </div>
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            {m.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-medium text-slate-900 bg-slate-50/70 border-x border-slate-200 font-mono text-sm tabular-nums">
                          {m.ownedAvailable}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-medium text-slate-500 tabular-nums">
                          {m.ownedReserved}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-medium text-slate-700 tabular-nums">
                          {m.ownedRented}
                        </td>
                        <td className="py-3 px-4 text-center bg-blue-50/40 border-x border-blue-200/60 font-mono text-sm tabular-nums">
                          {(() => {
                            const totalOwned = (m.ownedAvailable || 0) + (m.ownedReserved || 0) + (m.ownedRented || 0);
                            if (editingTotalId === m.id) {
                              return (
                                <div className="inline-flex items-center space-x-1">
                                  <input
                                    type="number"
                                    min={(m.ownedReserved || 0) + (m.ownedRented || 0)}
                                    autoFocus
                                    value={editingTotalValue}
                                    onChange={(e) => setEditingTotalValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveInlineTotal(m);
                                      } else if (e.key === 'Escape') {
                                        setEditingTotalId(null);
                                      }
                                    }}
                                    className="w-20 px-1.5 py-0.5 text-center text-xs font-mono font-bold border border-blue-400 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingTotalId === m.id}
                                    onClick={() => handleSaveInlineTotal(m)}
                                    className="p-1 rounded bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                                    title="Save Total Stock"
                                  >
                                    <Save className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTotalId(null)}
                                    className="p-1 rounded border border-slate-200 bg-white text-slate-500 hover:text-slate-700 cursor-pointer"
                                    title="Cancel"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            }
                            return isStoreOrAdmin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTotalId(m.id);
                                  setEditingTotalValue(String(totalOwned));
                                }}
                                className="inline-flex items-center space-x-1.5 font-semibold text-blue-900 hover:text-blue-700 group cursor-pointer px-2 py-0.5 rounded hover:bg-blue-100/60 transition-colors"
                                title="Click to edit Total Stock (Owned Available + Reserved + On Site)"
                              >
                                <span>{totalOwned}</span>
                                <Edit2 className="w-3 h-3 text-blue-500 opacity-60 group-hover:opacity-100 transition-opacity" />
                              </button>
                            ) : (
                              <span className="font-semibold text-blue-900">{totalOwned}</span>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-center font-medium text-amber-900 bg-amber-50/50 border-x border-amber-200/60 font-mono text-sm tabular-nums">
                          {m.supplierTotal > 0 ? (
                            <span className="text-amber-800 font-medium">{m.supplierTotal}</span>
                          ) : (
                            <span className="text-slate-300 font-normal">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                          <div>₹{Number(m.defaultMonthlyRate).toFixed(2)} / mo</div>
                          <div className="text-[11px] text-slate-400">
                            ₹{Number(m.defaultDailyRate).toFixed(2)} / day
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {isStoreOrAdmin ? (
                            <div className="inline-flex items-center space-x-1">
                              <button
                                onClick={() => openAdjustStockModal(m)}
                                className="inline-flex items-center px-2 py-1 text-xs font-medium rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                                title="Adjust Company Yard Stock"
                              >
                                <Package className="w-3.5 h-3.5 mr-1 text-slate-500" />
                                <span>Stock</span>
                              </button>
                              <button
                                onClick={() => openSupplierStockModal(m)}
                                className="inline-flex items-center px-2 py-1 text-xs font-medium rounded border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer"
                                title="Adjust Supplier Stock"
                              >
                                <Layers className="w-3.5 h-3.5 mr-1 text-amber-700" />
                                <span>Supplier</span>
                              </button>
                              <button
                                onClick={() => {
                                  if (m.isComposite) {
                                    setEditingComposite(m);
                                    setShowCompositeModal(true);
                                  } else {
                                    openEditMaterialModal(m);
                                  }
                                }}
                                className="inline-flex items-center p-1.5 text-xs font-medium rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                                title={m.isComposite ? 'Edit Composite Item & Components' : 'Edit Material Specifications & Rates'}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              {user?.role === 'ADMIN' && (
                                <button
                                  onClick={async () => {
                                    if (!window.confirm(`Are you sure you want to delete "${m.name}" (${m.code})?`)) return;
                                    try {
                                      await apiRequest(`/materials/${m.id}`, { method: 'DELETE' });
                                      toast.success(`Material ${m.code} deleted.`);
                                      fetchMaterials();
                                    } catch (err: any) {
                                      toast.error(err.message || 'Failed to delete material');
                                    }
                                  }}
                                  className="inline-flex items-center p-1.5 text-xs font-medium rounded border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                                  title="Delete Material (Admin Only)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">Read-only</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={paginationMeta.page}
              limit={pageSize}
              total={paginationMeta.totalItems}
              totalPages={paginationMeta.totalPages || 1}
              onPageChange={(next) => setCurrentPage(next)}
              onLimitChange={(nextLimit) => {
                setPageSize(nextLimit);
                setCurrentPage(1);
              }}
            />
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
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-5 border border-slate-200 text-slate-800 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">Edit company physical stock</h3>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {adjustStockMaterial.code} • {adjustStockMaterial.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAdjustStockMaterial(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 text-center">
              <div>
                <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider block">In yard available</span>
                <p className="text-sm font-bold text-slate-900 font-mono mt-0.5 tabular-nums">{adjustStockMaterial.ownedAvailable} Nos</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider block">Reserved</span>
                <p className="text-sm font-bold text-slate-700 font-mono mt-0.5 tabular-nums">{adjustStockMaterial.ownedReserved} Nos</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider block">On rent (sites)</span>
                <p className="text-sm font-bold text-slate-700 font-mono mt-0.5 tabular-nums">{adjustStockMaterial.ownedRented} Nos</p>
              </div>
            </div>

            <form onSubmit={handleAdjustStock} className="space-y-3.5 text-xs">
              <div>
                <label className="crm-label font-medium text-slate-600 mb-1.5 block">Adjustment mode</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { id: 'SET_TOTAL', label: 'Set total stock' },
                    { id: 'SET_EXACT', label: 'Set available' },
                    { id: 'ADD', label: 'Add (+) to yard' },
                    { id: 'SUBTRACT', label: 'Deduct (-) scrapped' },
                  ].map((mode) => (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() => setAdjustStockData({ ...adjustStockData, adjustmentType: mode.id as any })}
                      style={adjustStockData.adjustmentType === mode.id ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                      className={`py-2 px-2 rounded-lg font-medium transition-colors text-center text-xs cursor-pointer ${
                        adjustStockData.adjustmentType === mode.id
                          ? 'text-white shadow-xs'
                          : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="crm-label font-medium text-slate-700 mb-1 block">
                  {adjustStockData.adjustmentType === 'SET_TOTAL'
                    ? 'New total combined stock (Available + Reserved + On Site) *'
                    : adjustStockData.adjustmentType === 'SET_EXACT'
                    ? 'New total available quantity *'
                    : 'Quantity to adjust *'}
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={adjustStockData.quantity}
                  onChange={(e) => setAdjustStockData({ ...adjustStockData, quantity: Number(e.target.value) })}
                  className="crm-control font-mono font-bold text-base text-slate-900 bg-white"
                />
              </div>

              {/* Dynamic Live Preview */}
              {(() => {
                const current = adjustStockMaterial.ownedAvailable || 0;
                const committed = (adjustStockMaterial.ownedReserved || 0) + (adjustStockMaterial.ownedRented || 0);
                let calculated = current;
                if (adjustStockData.adjustmentType === 'SET_TOTAL') calculated = Math.max(0, adjustStockData.quantity - committed);
                else if (adjustStockData.adjustmentType === 'SET_EXACT') calculated = adjustStockData.quantity;
                else if (adjustStockData.adjustmentType === 'ADD') calculated = current + adjustStockData.quantity;
                else if (adjustStockData.adjustmentType === 'SUBTRACT') calculated = Math.max(0, current - adjustStockData.quantity);
                const diff = calculated - current;

                return (
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">Calculated available:</span>
                    <div className="flex items-center space-x-2">
                      <span className="font-mono text-slate-500 tabular-nums">{current} Nos</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono font-bold text-slate-900 tabular-nums">{calculated} Nos</span>
                      <span className={`text-[10px] font-medium font-mono px-1.5 py-0.5 rounded border ${diff >= 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                        {diff >= 0 ? `+${diff}` : `${diff}`}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="crm-label font-medium text-slate-700 mb-1 block">Reason / note for stock ledger *</label>
                <input
                  type="text"
                  required
                  value={adjustStockData.reason}
                  onChange={(e) => setAdjustStockData({ ...adjustStockData, reason: e.target.value })}
                  placeholder="e.g. Physical yard recount, fabrication receipt, scrap write-off"
                  className="crm-control bg-white text-xs"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAdjustStockMaterial(null)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crm-btn-primary text-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Updating...' : 'Update company stock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. MODAL: Edit Supplier-Owned Stock */}
      {supplierStockMaterial && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-5 border border-slate-200 text-slate-800 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">Edit / allocate supplier stock</h3>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {supplierStockMaterial.code} • {supplierStockMaterial.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSupplierStockMaterial(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 text-xs space-y-1.5">
              <span className="font-medium text-slate-600 block">Existing supplier stock for this item:</span>
              {supplierStockMaterial.balances && supplierStockMaterial.balances.some((b: any) => b.ownership === 'SUPPLIER_OWNED') ? (
                <div className="space-y-1">
                  {supplierStockMaterial.balances
                    .filter((b: any) => b.ownership === 'SUPPLIER_OWNED')
                    .map((b: any) => (
                      <div key={b.id} className="flex justify-between items-center bg-white px-2.5 py-1.5 rounded-md border border-slate-200 font-mono text-xs">
                        <span className="font-medium text-slate-800">{b.supplier?.name || b.supplier?.code || 'Supplier'}</span>
                        <span className="text-slate-600 font-semibold tabular-nums">{b.availableQty} Nos in yard • {b.rentedOutQty} at sites</span>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="text-slate-400 italic">No supplier-owned stock currently registered for this material.</p>
              )}
            </div>

            <form onSubmit={handleAdjustSupplierStock} className="space-y-3.5 text-xs">
              <div>
                <label className="crm-label font-medium text-slate-700 mb-1 block">Select supplier *</label>
                <select
                  required
                  value={supplierStockData.supplierId}
                  onChange={(e) => setSupplierStockData({ ...supplierStockData, supplierId: e.target.value })}
                  className="crm-control bg-white text-xs"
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
                <label className="crm-label font-medium text-slate-600 mb-1.5 block">Adjustment mode</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'SET_EXACT', label: 'Set exact count' },
                    { id: 'ADD', label: 'Add (+) to yard' },
                    { id: 'SUBTRACT', label: 'Return / deduct (-)' },
                  ].map((mode) => (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() => setSupplierStockData({ ...supplierStockData, adjustmentType: mode.id as any })}
                      style={supplierStockData.adjustmentType === mode.id ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                      className={`py-2 px-2 rounded-lg font-medium transition-colors text-center text-xs cursor-pointer ${
                        supplierStockData.adjustmentType === mode.id
                          ? 'text-white shadow-xs'
                          : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="crm-label font-medium text-slate-700 mb-1 block">Quantity (Nos) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={supplierStockData.quantity}
                  onChange={(e) => setSupplierStockData({ ...supplierStockData, quantity: Number(e.target.value) })}
                  className="crm-control font-mono font-bold text-base text-slate-900 bg-white"
                />
              </div>

              <div>
                <label className="crm-label font-medium text-slate-700 mb-1 block">Remarks / inward reference</label>
                <input
                  type="text"
                  value={supplierStockData.reason}
                  onChange={(e) => setSupplierStockData({ ...supplierStockData, reason: e.target.value })}
                  placeholder="e.g. Received from supplier gate, DC ref"
                  className="crm-control bg-white text-xs"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSupplierStockMaterial(null)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crm-btn-primary text-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Saving...' : 'Save supplier stock'}</span>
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

      {/* Composite Item / Kit Create & Edit Modal */}
      {showCompositeModal && (
        <CreateCompositeItemModal
          isOpen={showCompositeModal}
          editingMaterial={editingComposite}
          onClose={() => {
            setShowCompositeModal(false);
            setEditingComposite(null);
          }}
          onSuccess={fetchMaterials}
        />
      )}

      {/* Material Specification, Live Renters, Damage & Profit Analytics Modal */}
      {selectedMaterialForDetails && (
        <MaterialDetailsModal
          materialId={selectedMaterialForDetails.id}
          onClose={() => setSelectedMaterialForDetails(null)}
          onEditRequested={(mat) => {
            openEditMaterialModal(mat);
          }}
          onStockAdjustmentRequested={(mat) => {
            openAdjustStockModal(mat);
          }}
        />
      )}
    </div>
  );
};
