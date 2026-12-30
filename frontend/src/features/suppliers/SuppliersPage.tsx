import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PaginationBar } from '../../components/PaginationBar';
import { ExportDataButton } from '../../components/ExportDataButton';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  Layers,
  Truck,
  Plus,
  Search,
  X,
  Phone,
  Mail,
  MapPin,
  Building,
  CheckCircle2,
  AlertTriangle,
  Package,
  Eye,
  Edit2,
  Trash2,
  ArrowDownLeft,
  FileText,
  Boxes,
  Calendar,
} from 'lucide-react';
import {
  isValidGstin,
  normalizeGstin,
  isValidMobile,
  isValidEmail,
  ERROR_MESSAGES,
  sanitizeMobileInput,
} from '../../lib/validators';

interface SupplierBalance {
  id: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  materialCategory: string;
  size?: string;
  specification?: string;
  uom: string;
  availableQty: number;
  reservedQty: number;
  rentedOutQty: number;
  stockAtYard: number;
  totalQty: number;
}

interface Supplier {
  id: string;
  code: string;
  name: string;
  gstin?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  paymentTerms?: string | null;
  totalStockAtYard: number;
  totalStockAtCustomerSites: number;
  totalOutstandingToSupplier: number;
  allocationsCount?: number;
  balances?: SupplierBalance[];
}

interface MaterialOption {
  id: string;
  code: string;
  name: string;
  category: string;
  uom: string;
}

interface StockItemInput {
  materialId: string;
  quantity: number | '';
}

export const SuppliersPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Register Supplier Modal
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setRegisterErrors({});
      setInitialStockItems([]);
      setShowRegisterModal(true);
      searchParams.delete('create');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [registerSubmitting, setRegisterSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    gstin: '',
    phone: '',
    email: '',
    address: '',
    paymentTerms: '30 Days Net',
  });
  const [registerErrors, setRegisterErrors] = useState<Record<string, string>>({});
  const [initialStockItems, setInitialStockItems] = useState<StockItemInput[]>([]);

  // Inward Stock Modal (for adding stock to existing supplier)
  const [showInwardModal, setShowInwardModal] = useState(false);
  const [inwardSubmitting, setInwardSubmitting] = useState(false);
  const [inwardSupplierId, setInwardSupplierId] = useState<string>('');
  const [inwardChallanRef, setInwardChallanRef] = useState('');
  const [inwardDate, setInwardDate] = useState(new Date().toISOString().split('T')[0]);
  const [inwardNotes, setInwardNotes] = useState('');
  const [inwardItems, setInwardItems] = useState<StockItemInput[]>([
    { materialId: '', quantity: '' },
  ]);

  // View Stock Details Modal
  const [viewingSupplierId, setViewingSupplierId] = useState<string | null>(null);

  const viewingSupplier = useMemo(() => {
    if (!viewingSupplierId) return null;
    return suppliers.find((s) => s.id === viewingSupplierId) || null;
  }, [suppliers, viewingSupplierId]);

  // Adjust Stock Modal
  const [adjustingMaterial, setAdjustingMaterial] = useState<{
    supplierId: string;
    supplierName: string;
    materialId: string;
    materialName: string;
    currentQty: number;
  } | null>(null);
  const [adjustType, setAdjustType] = useState<'SET_EXACT' | 'ADD' | 'SUBTRACT'>('SET_EXACT');
  const [adjustQty, setAdjustQty] = useState<number | ''>('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  // Live available quantity for the material being adjusted
  const currentMaterialAvailable = useMemo(() => {
    if (!adjustingMaterial) return 0;
    if (viewingSupplier) {
      const bal = viewingSupplier.balances?.find((b) => b.materialId === adjustingMaterial.materialId);
      if (bal) return bal.availableQty;
    }
    return adjustingMaterial.currentQty;
  }, [adjustingMaterial, viewingSupplier]);

  // Real-time calculation preview
  const calculatedNewQty = useMemo(() => {
    if (!adjustingMaterial) return 0;
    const curr = currentMaterialAvailable;
    if (adjustQty === '' || isNaN(Number(adjustQty))) return curr;
    const val = Number(adjustQty);
    if (adjustType === 'SET_EXACT') return val;
    if (adjustType === 'ADD') return curr + val;
    if (adjustType === 'SUBTRACT') return Math.max(0, curr - val);
    return curr;
  }, [adjustingMaterial, currentMaterialAvailable, adjustType, adjustQty]);

  const canManageSuppliers = user?.role === 'ADMIN' || user?.role === 'STORE';

  useEffect(() => {
    fetchSuppliers();
    fetchMaterials();
  }, []);

  const fetchSuppliers = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/suppliers');
      setSuppliers(res.suppliers || []);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load supplier directory');
    } finally {
      setLoading(false);
    }
  };

  const fetchMaterials = () => {
    apiRequest('/materials')
      .then((res) => {
        setMaterials(res.materials || []);
      })
      .catch((err) => console.error('Failed to load materials', err));
  };

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.code?.toLowerCase().includes(q) ||
        s.name?.toLowerCase().includes(q) ||
        s.phone?.includes(q) ||
        s.gstin?.toLowerCase().includes(q)
    );
  }, [suppliers, searchQuery]);

  const suppliersPagination = useClientPagination(filteredSuppliers, 10);

  const summary = useMemo(() => {
    let yard = 0;
    let sites = 0;
    let total = 0;
    for (const s of suppliers) {
      yard += s.totalStockAtYard || 0;
      sites += s.totalStockAtCustomerSites || 0;
      total += s.totalOutstandingToSupplier || 0;
    }
    return { yard, sites, total };
  }, [suppliers]);

  // Validation for Register Supplier
  const validateSupplier = () => {
    const errs: Record<string, string> = {};
    if (!formData.code.trim() || formData.code.trim().length < 2) {
      errs.code = 'Supplier code must be at least 2 characters';
    }
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      errs.name = 'Supplier name is required';
    }
    if (!formData.phone.trim() || !isValidMobile(formData.phone)) {
      errs.phone = ERROR_MESSAGES.INVALID_MOBILE;
    }
    if (formData.gstin.trim() && !isValidGstin(formData.gstin)) {
      errs.gstin = ERROR_MESSAGES.INVALID_GSTIN;
    }
    if (formData.email.trim() && !isValidEmail(formData.email)) {
      errs.email = ERROR_MESSAGES.INVALID_EMAIL;
    }
    setRegisterErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Submit Register Supplier + Initial Stock
  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateSupplier()) {
      toast.warning('Please fix the validation errors before submitting.');
      return;
    }

    // Filter valid initial stock items
    const validStock = initialStockItems
      .filter((item) => item.materialId && typeof item.quantity === 'number' && item.quantity > 0)
      .map((item) => ({
        materialId: item.materialId,
        quantity: Number(item.quantity),
      }));

    setRegisterSubmitting(true);
    try {
      await apiRequest('/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          gstin: formData.gstin.trim() ? normalizeGstin(formData.gstin) : undefined,
          phone: formData.phone.trim(),
          email: formData.email.trim() || null,
          address: formData.address.trim() || undefined,
          paymentTerms: formData.paymentTerms.trim() || undefined,
          initialStock: validStock.length > 0 ? validStock : undefined,
        }),
      });

      toast.success(
        `Supplier ${formData.name} registered${
          validStock.length > 0 ? ` with ${validStock.length} opening stock item(s)` : ''
        }!`
      );
      setShowRegisterModal(false);
      setFormData({
        code: '',
        name: '',
        gstin: '',
        phone: '',
        email: '',
        address: '',
        paymentTerms: '30 Days Net',
      });
      setInitialStockItems([]);
      setRegisterErrors({});
      fetchSuppliers();
    } catch (err: any) {
      toast.error(err.message || 'Failed to register supplier');
    } finally {
      setRegisterSubmitting(false);
    }
  };

  // Open Inward Stock Modal for a specific or any supplier
  const handleOpenInward = (supplierId?: string) => {
    setInwardSupplierId(supplierId || (suppliers[0]?.id || ''));
    setInwardChallanRef('');
    setInwardNotes('');
    setInwardItems([{ materialId: '', quantity: '' }]);
    setShowInwardModal(true);
  };

  // Submit Inward Stock to Supplier
  const handleInwardStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inwardSupplierId) {
      toast.warning('Please select a supplier.');
      return;
    }

    const validItems = inwardItems.filter(
      (item) => item.materialId && typeof item.quantity === 'number' && item.quantity > 0
    );

    if (validItems.length === 0) {
      toast.warning('Please add at least one material with quantity greater than 0.');
      return;
    }

    setInwardSubmitting(true);
    try {
      const res = await apiRequest(`/suppliers/${inwardSupplierId}/inward-stock`, {
        method: 'POST',
        body: JSON.stringify({
          challanReference: inwardChallanRef.trim() || undefined,
          deliveryDate: inwardDate || undefined,
          notes: inwardNotes.trim() || undefined,
          items: validItems.map((item) => ({
            materialId: item.materialId,
            quantity: Number(item.quantity),
          })),
        }),
      });

      toast.success(res?.message || 'Stock successfully inwarded from supplier!');
      setShowInwardModal(false);
      fetchSuppliers();
    } catch (err: any) {
      toast.error(err.message || 'Failed to inward supplier stock');
    } finally {
      setInwardSubmitting(false);
    }
  };

  // Submit Stock Adjustment
  const handleAdjustStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingMaterial) return;
    if (adjustQty === '' || Number(adjustQty) < 0) {
      toast.warning('Please specify a valid quantity.');
      return;
    }

    setAdjustSubmitting(true);
    try {
      const res = await apiRequest(`/suppliers/${adjustingMaterial.supplierId}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({
          materialId: adjustingMaterial.materialId,
          adjustmentType: adjustType,
          quantity: Number(adjustQty),
          reason: adjustReason.trim() || undefined,
        }),
      });

      toast.success(res?.message || 'Supplier stock adjusted successfully!');
      setAdjustingMaterial(null);
      setAdjustQty('');
      setAdjustReason('');
      await fetchSuppliers();
    } catch (err: any) {
      toast.error(err.message || 'Failed to adjust stock');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-10">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              Suppliers & Third-Party Stock
            </h1>
            <span className="text-xs font-mono font-medium text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200">
              Rule B Isolation
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Supplier-owned scaffolding material tracked independently and isolated from company-owned assets
          </p>
        </div>

        {canManageSuppliers && (
          <div className="flex items-center space-x-2 self-start md:self-auto">
            <ExportDataButton dataset="suppliers" label="Export" />
            {/* Inward Stock Button */}
            <button
              onClick={() => handleOpenInward()}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors"
            >
              <Package className="w-3.5 h-3.5 text-amber-700" />
              <span>Inward stock</span>
            </button>

            {/* Register Supplier Button */}
            <button
              onClick={() => {
                setRegisterErrors({});
                setInitialStockItems([]);
                setShowRegisterModal(true);
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register supplier</span>
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Active suppliers
          </div>
          <div className="text-2xl font-semibold text-slate-900 font-mono mt-1 tabular-nums">
            {suppliers.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Approved sourcing vendors</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Supplier stock in yard
          </div>
          <div className="text-2xl font-semibold text-amber-900 font-mono mt-1 tabular-nums">
            {summary.yard.toLocaleString()}{' '}
            <span className="text-xs font-normal text-slate-500">units</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Available for dispatch allocation</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            At customer sites
          </div>
          <div className="text-2xl font-semibold text-slate-900 font-mono mt-1 tabular-nums">
            {summary.sites.toLocaleString()}{' '}
            <span className="text-xs font-normal text-slate-500">units</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Rented out on client sites</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Total return obligation
          </div>
          <div className="text-2xl font-semibold text-slate-900 font-mono mt-1 tabular-nums">
            {summary.total.toLocaleString()}{' '}
            <span className="text-xs font-normal text-slate-500">units</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Due to suppliers upon return</div>
        </div>
      </div>

      {/* Search Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 flex items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by code (RNP, JK, SH), name, phone, or GSTIN..."
            className="w-full bg-slate-50 border border-slate-200 rounded-md pl-9 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-medium"
            >
              ×
            </button>
          )}
        </div>
        <div className="text-xs text-slate-500 font-mono ml-4">
          Showing <strong>{filteredSuppliers.length}</strong> of {suppliers.length} suppliers
        </div>
      </div>

      {/* Supplier Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {suppliersPagination.paginatedItems.map((s) => {
          const balances = s.balances || [];
          return (
            <div
              key={s.id}
              className="crm-card p-4 flex flex-col justify-between hover:border-blue-300 transition-all shadow-xs"
            >
              <div>
                <div className="flex justify-between items-start">
                  <span className="font-mono text-xs font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded border border-amber-200">
                    {s.code}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    GST: {s.gstin || 'Unregistered'}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900 mt-2">{s.name}</h3>

                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  {s.phone && (
                    <div className="flex items-center space-x-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{s.phone}</span>
                    </div>
                  )}
                  {s.email && (
                    <div className="flex items-center space-x-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{s.email}</span>
                    </div>
                  )}
                </div>

                {/* Material Preview Badges */}
                {balances.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100">
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                      Stock Catalog ({balances.length} materials)
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {balances.slice(0, 3).map((b) => (
                        <span
                          key={b.materialId}
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-medium"
                        >
                          {b.materialName.split(' ')[0]}:{' '}
                          <strong className="ml-1 text-slate-900">{b.stockAtYard}</strong>
                        </span>
                      ))}
                      {balances.length > 3 && (
                        <span className="text-[10px] text-blue-600 font-semibold self-center ml-0.5">
                          +{balances.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Stock Numbers & Card Footer Actions */}
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Stock at Yard:</span>
                  <strong className="font-mono text-slate-900">
                    {s.totalStockAtYard?.toLocaleString() || 0} Nos
                  </strong>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>At Client Sites:</span>
                  <strong className="font-mono text-blue-700">
                    {s.totalStockAtCustomerSites?.toLocaleString() || 0} Nos
                  </strong>
                </div>
                <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-dashed border-slate-200">
                  <span>Total Return Obligation:</span>
                  <span className="font-mono text-amber-900">
                    {s.totalOutstandingToSupplier?.toLocaleString() || 0} Nos
                  </span>
                </div>

                {/* Card Action Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setViewingSupplierId(s.id)}
                    className="crm-btn-ghost py-1.5 px-2 text-[11px] flex items-center justify-center space-x-1 border border-slate-200 hover:border-slate-300"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-600" />
                    <span>View Stock</span>
                  </button>

                  {canManageSuppliers && (
                    <button
                      type="button"
                      onClick={() => handleOpenInward(s.id)}
                      className="crm-btn-ghost py-1.5 px-2 text-[11px] flex items-center justify-center space-x-1 bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-700" />
                      <span>+ Inward Stock</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredSuppliers.length === 0 && !loading && (
          <div className="col-span-full crm-card p-12 text-center text-slate-400 text-xs">
            <Package className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <div className="text-sm font-semibold text-slate-700">No suppliers found</div>
            <p className="text-xs text-slate-400 mt-1">
              Register a new supplier or inward stock using the buttons above.
            </p>
          </div>
        )}
      </div>

      {filteredSuppliers.length > 0 && (
        <div className="crm-card overflow-hidden">
          <PaginationBar
            page={suppliersPagination.page}
            limit={suppliersPagination.limit}
            total={suppliersPagination.total}
            totalPages={suppliersPagination.totalPages}
            onPageChange={suppliersPagination.setPage}
            onLimitChange={suppliersPagination.setLimit}
          />
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* 1. REGISTER SUPPLIER MODAL (With Option to Add Their Initial Stock)    */}
      {/* ---------------------------------------------------------------------- */}
      {showRegisterModal && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          style={{ zIndex: 50 }}
        >
          <div className="crm-card max-w-2xl w-full p-6 shadow-2xl border border-slate-300 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Register New Scaffolding Supplier</h3>
                  <p className="text-xs text-slate-500">
                    Vendor onboarding & optional initial stock allocation (Rule B)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowRegisterModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleCreateSupplier}
              className="space-y-4 text-xs overflow-y-auto pr-1 flex-1"
            >
              {/* Basic Vendor Fields */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">Supplier Code *</label>
                  <input
                    type="text"
                    value={formData.code}
                    onChange={(e) => {
                      setFormData({ ...formData, code: e.target.value.toUpperCase() });
                      if (registerErrors.code) setRegisterErrors({ ...registerErrors, code: '' });
                    }}
                    className={`crm-control font-mono uppercase ${
                      registerErrors.code ? 'crm-control-error' : ''
                    }`}
                    placeholder="e.g. RNP, JK, SOL"
                    maxLength={10}
                  />
                  {registerErrors.code && <div className="crm-err">{registerErrors.code}</div>}
                </div>

                <div>
                  <label className="crm-label">Supplier Name *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => {
                      setFormData({ ...formData, name: e.target.value });
                      if (registerErrors.name) setRegisterErrors({ ...registerErrors, name: '' });
                    }}
                    className={`crm-control ${registerErrors.name ? 'crm-control-error' : ''}`}
                    placeholder="e.g. R.N. Patel Scaffolding"
                  />
                  {registerErrors.name && <div className="crm-err">{registerErrors.name}</div>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">Mobile Number *</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => {
                      const val = sanitizeMobileInput(e.target.value);
                      setFormData({ ...formData, phone: val });
                      if (registerErrors.phone) setRegisterErrors({ ...registerErrors, phone: '' });
                    }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData('text');
                      if (pasted) {
                        e.preventDefault();
                        setFormData({ ...formData, phone: sanitizeMobileInput(pasted) });
                        if (registerErrors.phone) setRegisterErrors({ ...registerErrors, phone: '' });
                      }
                    }}
                    className={`crm-control font-mono ${
                      registerErrors.phone ? 'crm-control-error' : ''
                    }`}
                    placeholder="10-digit mobile"
                  />
                  {registerErrors.phone && <div className="crm-err">{registerErrors.phone}</div>}
                </div>

                <div>
                  <label className="crm-label">GSTIN (Optional)</label>
                  <input
                    type="text"
                    value={formData.gstin}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase().slice(0, 15);
                      setFormData({ ...formData, gstin: val });
                      if (registerErrors.gstin) setRegisterErrors({ ...registerErrors, gstin: '' });
                    }}
                    className={`crm-control font-mono ${
                      registerErrors.gstin ? 'crm-control-error' : ''
                    }`}
                    placeholder="27AAAAA0000A1Z5"
                    maxLength={15}
                  />
                  {registerErrors.gstin && <div className="crm-err">{registerErrors.gstin}</div>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="crm-label">Email Address (Optional)</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => {
                      setFormData({ ...formData, email: e.target.value });
                      if (registerErrors.email) setRegisterErrors({ ...registerErrors, email: '' });
                    }}
                    className={`crm-control ${registerErrors.email ? 'crm-control-error' : ''}`}
                    placeholder="vendor@example.com"
                  />
                  {registerErrors.email && <div className="crm-err">{registerErrors.email}</div>}
                </div>

                <div>
                  <label className="crm-label">Payment Terms</label>
                  <input
                    type="text"
                    value={formData.paymentTerms}
                    onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value })}
                    className="crm-control"
                    placeholder="e.g. 30 Days Net / Advance"
                  />
                </div>
              </div>

              <div>
                <label className="crm-label">Yard / Office Address</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="crm-control"
                  placeholder="e.g. Bhosari MIDC, Pune"
                />
              </div>

              {/* ----------------------------------------------------------- */}
              {/* OPTION TO ADD INITIAL SUPPLIER STOCK                        */}
              {/* ----------------------------------------------------------- */}
              <div className="pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="font-bold text-xs text-slate-900 flex items-center space-x-1">
                      <Boxes className="w-3.5 h-3.5 text-amber-700" />
                      <span>Initial Scaffolding Stock (Optional)</span>
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Record materials and quantities deposited by this vendor in our yard
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setInitialStockItems([...initialStockItems, { materialId: '', quantity: '' }])
                    }
                    className="crm-btn-ghost py-1 px-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 flex items-center space-x-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>+ Add Material</span>
                  </button>
                </div>

                {initialStockItems.length === 0 ? (
                  <div className="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-center text-[11px] text-slate-400">
                    No initial stock added yet. You can add stock now or inward it later.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {initialStockItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center space-x-2 bg-slate-50 p-2 rounded-lg border border-slate-200"
                      >
                        <div className="flex-1">
                          <select
                            required
                            value={item.materialId}
                            onChange={(e) => {
                              const updated = [...initialStockItems];
                              updated[idx].materialId = e.target.value;
                              setInitialStockItems(updated);
                            }}
                            className="crm-control text-xs"
                          >
                            <option value="">Select Material / Scaffolding Item</option>
                            {materials.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.code}) [{m.category}]
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="w-28">
                          <input
                            type="number"
                            required
                            min={1}
                            placeholder="Qty (Nos)"
                            value={item.quantity}
                            onChange={(e) => {
                              const updated = [...initialStockItems];
                              updated[idx].quantity =
                                e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10));
                              setInitialStockItems(updated);
                            }}
                            className="crm-control text-xs font-mono"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setInitialStockItems(initialStockItems.filter((_, i) => i !== idx));
                          }}
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="text-[11px] text-slate-500 font-semibold text-right pr-2">
                      Total Opening Items:{' '}
                      {initialStockItems.reduce(
                        (sum, it) => sum + (typeof it.quantity === 'number' ? it.quantity : 0),
                        0
                      )}{' '}
                      Nos
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={registerSubmitting}
                  className="crm-btn-primary text-xs"
                >
                  {registerSubmitting ? 'Registering...' : 'Save & Register Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* 2. SUPPLIER STOCK DETAILS MODAL / DRAWER                               */}
      {/* ---------------------------------------------------------------------- */}
      {viewingSupplier && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          style={{ zIndex: 50 }}
        >
          <div className="crm-card max-w-4xl w-full p-6 shadow-2xl border border-slate-300 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-150">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-900 font-bold flex items-center justify-center font-mono">
                  {viewingSupplier.code}
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">{viewingSupplier.name}</h3>
                  <div className="text-xs text-slate-500 flex items-center space-x-3 mt-0.5">
                    <span>GSTIN: {viewingSupplier.gstin || 'Unregistered'}</span>
                    <span>•</span>
                    <span>Phone: {viewingSupplier.phone}</span>
                    {viewingSupplier.address && (
                      <>
                        <span>•</span>
                        <span>{viewingSupplier.address}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {canManageSuppliers && (
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenInward(viewingSupplier.id);
                    }}
                    className="crm-btn-ghost bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 py-1.5 px-3 text-xs inline-flex items-center space-x-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Inward Stock</span>
                  </button>
                )}
                <button
                  onClick={() => setViewingSupplierId(null)}
                  className="text-slate-400 hover:text-slate-600 font-bold p-1 ml-2"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Quick KPI Strip */}
            <div className="grid grid-cols-3 gap-3 mb-4 shrink-0">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <span className="text-[10px] text-slate-500 font-semibold uppercase">
                  Available in Yard
                </span>
                <div className="text-lg font-bold text-slate-900 font-mono">
                  {viewingSupplier.totalStockAtYard?.toLocaleString() || 0} Nos
                </div>
              </div>
              <div className="bg-blue-50/60 border border-blue-200 rounded-lg p-2.5">
                <span className="text-[10px] text-blue-700 font-semibold uppercase">
                  Rented at Client Sites
                </span>
                <div className="text-lg font-bold text-blue-800 font-mono">
                  {viewingSupplier.totalStockAtCustomerSites?.toLocaleString() || 0} Nos
                </div>
              </div>
              <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-2.5">
                <span className="text-[10px] text-amber-800 font-semibold uppercase">
                  Total Return Obligation
                </span>
                <div className="text-lg font-bold text-amber-900 font-mono">
                  {viewingSupplier.totalOutstandingToSupplier?.toLocaleString() || 0} Nos
                </div>
              </div>
            </div>

            {/* Stock Items Table */}
            <div className="overflow-y-auto flex-1 border border-slate-200 rounded-lg shadow-2xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider sticky top-0 bg-slate-50">
                    <th className="p-3">Material & Specification</th>
                    <th className="p-3">Category</th>
                    <th className="p-3 text-right">In Yard (Available)</th>
                    <th className="p-3 text-right">At Client Sites</th>
                    <th className="p-3 text-right">Total Obligation</th>
                    {canManageSuppliers && <th className="p-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {(viewingSupplier.balances || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        No material stock currently registered for this supplier.
                      </td>
                    </tr>
                  ) : (
                    (viewingSupplier.balances || []).map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-3 font-semibold text-slate-900">
                          <div>{b.materialName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {b.materialCode} {b.size ? `• ${b.size}` : ''}
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                            {b.materialCategory}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-800">
                          {b.availableQty} {b.uom}
                        </td>
                        <td className="p-3 text-right font-mono text-blue-700">
                          {b.rentedOutQty} {b.uom}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-amber-900">
                          {b.totalQty} {b.uom}
                        </td>
                        {canManageSuppliers && (
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setAdjustingMaterial({
                                  supplierId: viewingSupplier.id,
                                  supplierName: viewingSupplier.name,
                                  materialId: b.materialId,
                                  materialName: b.materialName,
                                  currentQty: b.availableQty,
                                })
                              }
                              className="crm-btn-ghost py-1 px-2 text-[10px] text-blue-700 hover:bg-blue-50"
                              title="Adjust yard available count"
                            >
                              <Edit2 className="w-3 h-3 mr-1 inline" />
                              <span>Adjust</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-between items-center pt-3 mt-3 border-t border-slate-100 shrink-0 text-xs">
              <span className="text-slate-500">
                Rule B Protection: Supplier stock is strictly ring-fenced from company-owned assets.
              </span>
              <button
                type="button"
                onClick={() => setViewingSupplierId(null)}
                className="crm-btn-ghost"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* 3. DEDICATED INWARD SUPPLIER STOCK MODAL (Higher z-index layer)         */}
      {/* ---------------------------------------------------------------------- */}
      {showInwardModal && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          style={{ zIndex: 60 }}
        >
          <div className="crm-card max-w-2xl w-full p-6 shadow-2xl border border-slate-300 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Inward Stock from Supplier</h3>
                  <p className="text-xs text-slate-500">
                    Receive supplier-owned scaffolding into yard inventory (Rule B isolated)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowInwardModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleInwardStockSubmit}
              className="space-y-4 text-xs overflow-y-auto pr-1 flex-1"
            >
              {/* Select Supplier */}
              <div className="space-y-1">
                <label className="crm-label">Select Sourcing Supplier *</label>
                <select
                  required
                  value={inwardSupplierId}
                  onChange={(e) => setInwardSupplierId(e.target.value)}
                  className="crm-control text-xs"
                >
                  <option value="">Select Supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code}) - Stock at Yard: {s.totalStockAtYard} Nos
                    </option>
                  ))}
                </select>
              </div>

              {/* Delivery Reference & Date */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="crm-label">Supplier DC / Challan Reference</label>
                  <input
                    type="text"
                    value={inwardChallanRef}
                    onChange={(e) => setInwardChallanRef(e.target.value)}
                    placeholder="e.g. SUP-DC-2026/0491"
                    className="crm-control text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="crm-label">Inward Date</label>
                  <input
                    type="date"
                    value={inwardDate}
                    onChange={(e) => setInwardDate(e.target.value)}
                    className="crm-control text-xs"
                  />
                </div>
              </div>

              {/* Scaffolding Material Line Items */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="crm-label font-bold text-slate-900">
                    Scaffolding Materials Received *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setInwardItems([...inwardItems, { materialId: '', quantity: '' }])
                    }
                    className="crm-btn-ghost py-1 px-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 flex items-center space-x-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>+ Add Material Line</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {inwardItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center space-x-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200"
                    >
                      <div className="flex-1">
                        <select
                          required
                          value={item.materialId}
                          onChange={(e) => {
                            const updated = [...inwardItems];
                            updated[idx].materialId = e.target.value;
                            setInwardItems(updated);
                          }}
                          className="crm-control text-xs"
                        >
                          <option value="">Select Material / Scaffolding Item</option>
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.code}) [{m.category}]
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="w-32">
                        <input
                          type="number"
                          required
                          min={1}
                          placeholder="Quantity (Nos)"
                          value={item.quantity}
                          onChange={(e) => {
                            const updated = [...inwardItems];
                            updated[idx].quantity =
                              e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10));
                            setInwardItems(updated);
                          }}
                          className="crm-control text-xs font-mono"
                        />
                      </div>
                      {inwardItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setInwardItems(inwardItems.filter((_, i) => i !== idx));
                          }}
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="text-[11px] text-slate-500 font-semibold text-right pr-2">
                  Total Items to Inward:{' '}
                  {inwardItems.reduce(
                    (sum, it) => sum + (typeof it.quantity === 'number' ? it.quantity : 0),
                    0
                  )}{' '}
                  Nos
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="crm-label">Yard Inspection Notes / Gate Entry</label>
                <input
                  type="text"
                  value={inwardNotes}
                  onChange={(e) => setInwardNotes(e.target.value)}
                  placeholder="e.g. Received in good condition, unloaded at Yard Bay 2"
                  className="crm-control text-xs"
                />
              </div>

              {/* Modal Footer */}
              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowInwardModal(false)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inwardSubmitting}
                  className="crm-btn-primary text-xs bg-amber-600 hover:bg-amber-700 border-transparent text-white"
                >
                  {inwardSubmitting ? 'Inwarding Stock...' : 'Confirm Stock Inward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* 4. ADJUST / EDIT SUPPLIER STOCK MODAL (Top layer)                      */}
      {/* ---------------------------------------------------------------------- */}
      {adjustingMaterial && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          style={{ zIndex: 70 }}
        >
          <div className="crm-card max-w-md w-full p-5 shadow-2xl border border-slate-300 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100">
              <div>
                <h4 className="font-bold text-sm text-slate-900">
                  Adjust Stock: {adjustingMaterial.materialName}
                </h4>
                <p className="text-xs text-slate-500">
                  Supplier: {adjustingMaterial.supplierName} • Current Yard: <span className="font-mono font-bold text-slate-800">{currentMaterialAvailable} Nos</span>
                </p>
              </div>
              <button
                onClick={() => setAdjustingMaterial(null)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdjustStockSubmit} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="crm-label">Adjustment Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustType('SET_EXACT')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold border ${
                      adjustType === 'SET_EXACT'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Set Exact Count
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustType('ADD')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold border ${
                      adjustType === 'ADD'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    + Add Qty
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustType('SUBTRACT')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold border ${
                      adjustType === 'SUBTRACT'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    - Deduct Qty
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="crm-label">
                  {adjustType === 'SET_EXACT'
                    ? 'New Exact Available Quantity *'
                    : adjustType === 'ADD'
                    ? 'Quantity to Add *'
                    : 'Quantity to Deduct *'}
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={adjustQty}
                  onChange={(e) =>
                    setAdjustQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10)))
                  }
                  className="crm-control text-xs font-mono"
                  placeholder="e.g. 50"
                  autoFocus
                />
              </div>

              {/* Dynamic Calculation Preview */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">
                    Calculation Preview
                  </span>
                  <div className="text-xs font-medium text-slate-700 mt-0.5">
                    {adjustType === 'SUBTRACT' && (
                      <span>
                        Current ({currentMaterialAvailable}) - Deduct ({adjustQty || 0}) ={' '}
                        <strong className="text-rose-600 font-bold font-mono">{calculatedNewQty} Nos</strong>
                      </span>
                    )}
                    {adjustType === 'ADD' && (
                      <span>
                        Current ({currentMaterialAvailable}) + Add ({adjustQty || 0}) ={' '}
                        <strong className="text-emerald-700 font-bold font-mono">{calculatedNewQty} Nos</strong>
                      </span>
                    )}
                    {adjustType === 'SET_EXACT' && (
                      <span>
                        Current ({currentMaterialAvailable}) ➔ Set Exact to{' '}
                        <strong className="text-blue-700 font-bold font-mono">{calculatedNewQty} Nos</strong>
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block uppercase font-semibold">Resulting Yard Stock</span>
                  <span className="text-base font-extrabold font-mono text-slate-900">{calculatedNewQty} Nos</span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="crm-label">Reason for Stock Adjustment</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Physical stock audit, supplier discrepancy"
                  className="crm-control text-xs"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAdjustingMaterial(null)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustSubmitting}
                  className={`crm-btn-primary text-xs ${
                    adjustType === 'SUBTRACT'
                      ? 'bg-rose-600 hover:bg-rose-700 border-rose-700'
                      : adjustType === 'ADD'
                      ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700'
                      : 'bg-blue-600 hover:bg-blue-700 border-blue-700'
                  }`}
                >
                  {adjustSubmitting
                    ? 'Saving...'
                    : adjustType === 'SUBTRACT'
                    ? `Deduct ${adjustQty || 0} Nos`
                    : adjustType === 'ADD'
                    ? `Add ${adjustQty || 0} Nos`
                    : `Set Exact (${adjustQty || 0} Nos)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
