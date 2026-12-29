import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { PaginationBar } from '../../components/PaginationBar';
import { useClientPagination } from '../../hooks/useClientPagination';
import {
  isValidMobile,
  sanitizeMobileInput,
  isValidEmail,
  isValidGstin,
  isValidPan,
  MOBILE_ERROR_MESSAGE,
  EMAIL_ERROR_MESSAGE,
  GSTIN_ERROR_MESSAGE,
  PAN_ERROR_MESSAGE,
} from '../../lib/validators';
import {
  Users,
  UserPlus,
  Plus,
  CheckCircle,
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  Trash2,
  X,
  Search,
  RefreshCw,
  ArrowRight,
  FileText,
  Lock,
  Building2,
  Phone,
  Mail,
  MapPin,
  Eye,
} from 'lucide-react';
import { QuotationsTrackerModal } from '../quotations/QuotationsTrackerModal';
import { ConfirmModal } from '../../components/ConfirmModal';
import { CustomerComplianceModal } from '../customers/CustomerComplianceModal';
import { CustomerAccountModal } from '../customers/CustomerAccountModal';

interface MaterialReq {
  materialId: string;
  materialCode: string;
  materialName: string;
  uom: string;
  requestedQty: number;
  availableQty: number;
  isAvailable: boolean;
  monthlyRate: number;
  dailyRate: number;
}

export const LeadsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const [leads, setLeads] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [existingCustomers, setExistingCustomers] = useState<any[]>([]);
  const [showCompanySuggestions, setShowCompanySuggestions] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<any | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showQuotationsModal, setShowQuotationsModal] = useState(false);
  const [convertLeadId, setConvertLeadId] = useState<string | null>(null);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [complianceCustomerId, setComplianceCustomerId] = useState<string | null>(null);
  const [accountCustomerId, setAccountCustomerId] = useState<string | null>(null);

  // Search and Filter toolbar state (matching CRM toolbar)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');

  // Search filter for materials in dropdowns
  const [matSearch, setMatSearch] = useState('');
  const [viewMatSearch, setViewMatSearch] = useState('');

  // Form State for New Lead
  const [formData, setFormData] = useState({
    customerName: '',
    customerType: 'PROPRIETORSHIP',
    gstin: '',
    pan: '',
    poNumber: '',
    poDate: '',
    contactPerson: '',
    contactPhone: '',
    contactEmail: '',
    siteAddress: '',
    siteCity: 'Pune',
    siteState: 'Maharashtra',
    siteStateCode: '27',
    source: 'DIRECT_VISIT',
    transportResponsibility: 'CUSTOMER_ARRANGED',
    transportMode: 'Customer Vehicle',
    notes: '',
  });

  // Validation errors state
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});

  // Material Requirements during Creation
  const [createReqItems, setCreateReqItems] = useState<MaterialReq[]>([]);
  const [selectedMatId, setSelectedMatId] = useState<string>('');
  const [inputQty, setInputQty] = useState<number | ''>('');

  // Material Requirements for Viewing / Updating an Existing Lead
  const [viewReqItems, setViewReqItems] = useState<MaterialReq[]>([]);
  const [viewMatId, setViewMatId] = useState<string>('');
  const [viewInputQty, setViewInputQty] = useState<number | ''>('');
  const [isUpdatingReqs, setIsUpdatingReqs] = useState(false);

  const handleOpenCreateModal = () => {
    setEditingLeadId(null);
    setFormData({
      customerName: '',
      customerType: 'PROPRIETORSHIP',
      gstin: '',
      pan: '',
      poNumber: '',
      poDate: '',
      contactPerson: '',
      contactPhone: '',
      contactEmail: '',
      siteAddress: '',
      siteCity: 'Pune',
      siteState: 'Maharashtra',
      siteStateCode: '27',
      source: 'DIRECT_VISIT',
      transportResponsibility: 'CUSTOMER_ARRANGED',
      transportMode: 'Customer Vehicle',
      notes: '',
    });
    setFormErrors({});
    setTouchedFields({});
    setCreateReqItems([]);
    setSelectedMatId('');
    setInputQty('');
    setMatSearch('');
    setShowCreateModal(true);
  };

  const handleOpenEditLead = (lead: any) => {
    const companyAddr = lead.customer?.billingAddress || lead.siteAddress || '';
    const siteDeliveryAddr = lead.siteAddress || '';
    const isSame = Boolean(companyAddr && siteDeliveryAddr && companyAddr === siteDeliveryAddr);

    setEditingLeadId(lead.id);
    setFormData({
      customerName: lead.customerName || '',
      customerType: lead.customerType || lead.customer?.customerType || 'PROPRIETORSHIP',
      gstin: lead.gstin || lead.customer?.gstin || '',
      pan: lead.pan || lead.customer?.pan || '',
      poNumber: lead.poNumber || '',
      poDate: lead.poDate ? new Date(lead.poDate).toISOString().split('T')[0] : '',
      contactPerson: lead.contactPerson || '',
      contactPhone: lead.contactPhone || '',
      contactEmail: lead.contactEmail || '',
      siteAddress: companyAddr,
      deliveryAddress: isSame ? companyAddr : siteDeliveryAddr,
      sameAsCompanyAddress: isSame,
      siteCity: lead.siteCity || 'Pune',
      siteState: lead.siteState || 'Maharashtra',
      siteStateCode: lead.siteStateCode || '27',
      source: lead.source || 'DIRECT_VISIT',
      transportResponsibility: lead.transportResponsibility || 'CUSTOMER_ARRANGED',
      transportMode: lead.transportMode || 'Customer Vehicle',
      notes: lead.notes || '',
    } as any);
    setFormErrors({});
    setTouchedFields({});
    setCreateReqItems(parseReqs(lead.requestedMaterialsJson));
    setSelectedMatId('');
    setInputQty('');
    setMatSearch('');
    setShowCompanySuggestions(false);
    setShowDetailModal(false);
    setShowCreateModal(true);
  };

  useEffect(() => {
    fetchLeads();
    fetchMaterials();
    fetchCustomers();
  }, []);

  const fetchCustomers = () => {
    apiRequest('/customers')
      .then((res) => setExistingCustomers(res.customers || []))
      .catch((err) => console.error('Failed to load existing customers for suggestions', err));
  };

  // Listen for ?create=1 or ?quotation=1 query parameters
  useEffect(() => {
    if (searchParams.get('create') === '1') {
      handleOpenCreateModal();
      searchParams.delete('create');
      setSearchParams(searchParams, { replace: true });
    } else if (searchParams.get('quotation') === '1') {
      setShowQuotationsModal(true);
      searchParams.delete('quotation');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const fetchLeads = () => {
    setLoading(true);
    apiRequest('/leads')
      .then((res) => setLeads(res.leads || []))
      .catch((err) => {
        console.error(err);
        toast.error('Failed to load leads pipeline');
      })
      .finally(() => setLoading(false));
  };

  const fetchMaterials = () => {
    return apiRequest('/materials?limit=100')
      .then((res) => {
        const list = res.materials || [];
        setMaterials(list);
        return list;
      })
      .catch((err) => {
        console.error(err);
        return [];
      });
  };

  const validateField = (field: string, value: any, customerTypeOverride?: string): string => {
    switch (field) {
      case 'customerName':
        if (!value || !value.trim()) return 'Organization / Customer Name is required.';
        if (value.trim().length < 2) return 'Customer Name must be at least 2 characters.';
        return '';
      case 'gstin': {
        const type = customerTypeOverride ?? formData.customerType;
        if (type === 'REGISTERED' && (!value || !String(value).trim())) {
          return 'GSTIN is compulsory when Constitution Type is Registered.';
        }
        if (value && String(value).trim() && !isValidGstin(value)) {
          return GSTIN_ERROR_MESSAGE;
        }
        return '';
      }
      case 'pan': {
        const type = customerTypeOverride ?? formData.customerType;
        if (type === 'UNREGISTERED' && (!value || !String(value).trim())) {
          return 'PAN Card No. is compulsory for Unregistered business.';
        }
        if (value && String(value).trim() && !isValidPan(value)) {
          return PAN_ERROR_MESSAGE;
        }
        return '';
      }
      case 'contactPerson':
        if (!value || !value.trim()) return 'Contact person name is required.';
        return '';
      case 'contactPhone':
        if (!value || !value.trim()) return 'Contact mobile number is required.';
        if (!isValidMobile(value)) return MOBILE_ERROR_MESSAGE;
        return '';
      case 'contactEmail':
        if (value && value.trim() && !isValidEmail(value)) return EMAIL_ERROR_MESSAGE;
        return '';
      case 'siteAddress':
        if (!value || !value.trim()) return 'Site delivery address is required.';
        return '';
      default:
        return '';
    }
  };

  const handleBlur = (field: string) => {
    setTouchedFields((prev) => ({ ...prev, [field]: true }));
    const error = validateField(field, (formData as any)[field]);
    setFormErrors((prev) => ({ ...prev, [field]: error }));
  };

  const handleFieldChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (touchedFields[field]) {
      const error = validateField(field, value);
      setFormErrors((prev) => ({ ...prev, [field]: error }));
    }
  };

  // Helper to safely parse requirements JSON
  const parseReqs = (jsonStr: any, liveMats?: any[]): MaterialReq[] => {
    if (!jsonStr) return [];
    try {
      const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
      if (!Array.isArray(parsed)) return [];
      const matList = liveMats || materials;
      return parsed.map((item) => {
        const mat = matList.find((m) => m.id === item.materialId);
        const liveAvail = mat ? (mat.ownedAvailable ?? 0) : (item.availableQty ?? 0);
        const reqQty = Number(item.requestedQty) || 0;
        const mRate =
          item.monthlyRate !== undefined && item.monthlyRate !== null && !isNaN(Number(item.monthlyRate))
            ? Number(item.monthlyRate)
            : Number(mat?.defaultMonthlyRate || 0);
        const dRate =
          item.dailyRate !== undefined && item.dailyRate !== null && !isNaN(Number(item.dailyRate))
            ? Number(item.dailyRate)
            : Number(mat?.defaultDailyRate ?? (mRate / 30).toFixed(2));
        return {
          materialId: item.materialId,
          materialCode: item.materialCode || mat?.code || 'MAT',
          materialName: item.materialName || mat?.name || 'Material',
          uom: item.uom || mat?.uom || 'Nos',
          requestedQty: reqQty,
          availableQty: liveAvail,
          isAvailable: liveAvail >= reqQty,
          monthlyRate: mRate,
          dailyRate: dRate,
        };
      });
    } catch {
      return [];
    }
  };

  // Add material to create list
  const handleAddMaterialToCreate = () => {
    if (!selectedMatId || !inputQty || Number(inputQty) <= 0) {
      toast.warning('Please select a material and enter a positive quantity');
      return;
    }
    const mat = materials.find((m) => m.id === selectedMatId);
    if (!mat) return;

    const available = mat.ownedAvailable || 0;
    const requested = Number(inputQty);
    const existingIndex = createReqItems.findIndex((x) => x.materialId === mat.id);

    const mRate = Number(mat.defaultMonthlyRate || 0);
    const dRate = Number(mat.defaultDailyRate ?? (mRate / 30).toFixed(2));
    const newItem: MaterialReq = {
      materialId: mat.id,
      materialCode: mat.code,
      materialName: mat.name,
      uom: mat.uom || 'Nos',
      requestedQty: requested,
      availableQty: available,
      isAvailable: available >= requested,
      monthlyRate: mRate,
      dailyRate: dRate,
    };

    if (existingIndex >= 0) {
      const updated = [...createReqItems];
      updated[existingIndex] = newItem;
      setCreateReqItems(updated);
    } else {
      setCreateReqItems([...createReqItems, newItem]);
    }

    setSelectedMatId('');
    setInputQty('');
    setMatSearch('');
  };

  const handleRemoveMaterialFromCreate = (matId: string) => {
    setCreateReqItems(createReqItems.filter((i) => i.materialId !== matId));
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();

    // Trigger full validation
    const fieldsToValidate = ['customerName', 'gstin', 'pan', 'contactPerson', 'contactPhone', 'contactEmail', 'siteAddress'];
    const newErrors: Record<string, string> = {};
    const newTouched: Record<string, boolean> = {};

    let hasError = false;
    fieldsToValidate.forEach((f) => {
      newTouched[f] = true;
      const err = validateField(f, (formData as any)[f]);
      if (err) {
        newErrors[f] = err;
        hasError = true;
      }
    });

    setTouchedFields(newTouched);
    setFormErrors(newErrors);

    if (hasError) {
      toast.error('Please fix the highlighted errors before submitting');
      return;
    }

    try {
      const companyAddr = formData.siteAddress?.trim() || '';
      const siteDeliveryAddr = (formData as any).sameAsCompanyAddress
        ? companyAddr
        : ((formData as any).deliveryAddress?.trim() || companyAddr);

      const payload = {
        ...formData,
        gstin: formData.gstin?.trim() || undefined,
        pan: formData.pan?.trim().toUpperCase() || undefined,
        poNumber: formData.poNumber?.trim() || undefined,
        poDate: formData.poDate || undefined,
        contactEmail: formData.contactEmail?.trim() || undefined,
        billingAddress: companyAddr,
        siteAddress: siteDeliveryAddr,
        requestedMaterialsJson: editingLeadId
          ? JSON.stringify(createReqItems)
          : createReqItems.length > 0
          ? JSON.stringify(createReqItems)
          : undefined,
      };

      const endpoint = editingLeadId ? `/leads/${editingLeadId}` : '/leads';
      const method = editingLeadId ? 'PUT' : 'POST';

      await apiRequest(endpoint, {
        method,
        body: JSON.stringify(payload),
      });

      toast.success(
        editingLeadId
          ? 'Lead & requirements updated successfully!'
          : 'Lead and scaffolding requirements captured successfully!'
      );
      setShowCreateModal(false);
      setEditingLeadId(null);
      setFormData({
        customerName: '',
        customerType: 'PROPRIETORSHIP',
        gstin: '',
        pan: '',
        poNumber: '',
        poDate: '',
        contactPerson: '',
        contactPhone: '',
        contactEmail: '',
        siteAddress: '',
        siteCity: 'Pune',
        siteState: 'Maharashtra',
        siteStateCode: '27',
        source: 'DIRECT_VISIT',
        transportResponsibility: 'CUSTOMER_ARRANGED',
        transportMode: 'Customer Vehicle',
        notes: '',
      });
      setFormErrors({});
      setTouchedFields({});
      setCreateReqItems([]);
      fetchLeads();
    } catch (err: any) {
      toast.error(err.message || 'Failed to capture lead');
    }
  };

  // Open Lead Detail & Stock Validation Popup
  const handleOpenLeadDetail = async (lead: any) => {
    setSelectedLead(lead);
    const liveMats = await fetchMaterials();
    const parsed = parseReqs(lead.requestedMaterialsJson, liveMats);
    setViewReqItems(parsed);
    setViewMatId('');
    setViewInputQty('');
    setViewMatSearch('');
    setShowDetailModal(true);
  };

  const handleAddMaterialToView = () => {
    if (!viewMatId || !viewInputQty || Number(viewInputQty) <= 0) {
      toast.warning('Please select a material and enter a positive quantity');
      return;
    }
    const mat = materials.find((m) => m.id === viewMatId);
    if (!mat) return;

    const available = mat.ownedAvailable || 0;
    const requested = Number(viewInputQty);
    const existingIndex = viewReqItems.findIndex((x) => x.materialId === mat.id);

    const mRate = Number(mat.defaultMonthlyRate || 0);
    const dRate = Number(mat.defaultDailyRate ?? (mRate / 30).toFixed(2));
    const newItem: MaterialReq = {
      materialId: mat.id,
      materialCode: mat.code,
      materialName: mat.name,
      uom: mat.uom || 'Nos',
      requestedQty: requested,
      availableQty: available,
      isAvailable: available >= requested,
      monthlyRate: mRate,
      dailyRate: dRate,
    };

    if (existingIndex >= 0) {
      const updated = [...viewReqItems];
      updated[existingIndex] = newItem;
      setViewReqItems(updated);
    } else {
      setViewReqItems([...viewReqItems, newItem]);
    }

    setViewMatId('');
    setViewInputQty('');
    setViewMatSearch('');
  };

  const handleRemoveMaterialFromView = (matId: string) => {
    setViewReqItems(viewReqItems.filter((i) => i.materialId !== matId));
  };

  const handleSaveUpdatedRequirements = async () => {
    if (!selectedLead) return;
    setIsUpdatingReqs(true);
    try {
      await apiRequest(`/leads/${selectedLead.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          requestedMaterialsJson: JSON.stringify(viewReqItems),
        }),
      });
      toast.success('Material requirements & stock verification saved successfully!');
      fetchLeads();
      setSelectedLead({
        ...selectedLead,
        requestedMaterialsJson: JSON.stringify(viewReqItems),
      });
    } catch (err: any) {
      toast.error(err.message || 'Failed to update requirements');
    } finally {
      setIsUpdatingReqs(false);
    }
  };

  const handleConvert = (leadId: string) => {
    setConvertLeadId(leadId);
    setShowConvertModal(true);
  };

  const confirmConvertLead = async () => {
    if (!convertLeadId) return;
    const leadObj = leads.find((l) => l.id === convertLeadId);
    try {
      const res = await apiRequest(`/leads/${convertLeadId}/convert`, {
        method: 'POST',
        body: JSON.stringify({
          customerType: leadObj?.customerType || 'PROPRIETORSHIP',
          gstin: leadObj?.gstin || undefined,
        }),
      });
      toast.success(`Lead converted successfully! Customer: ${res.customer.legalName} (${res.customer.customerCode})`);
      setShowConvertModal(false);
      setConvertLeadId(null);
      fetchLeads();
      setShowDetailModal(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to convert lead');
    }
  };

  // Filtered materials for create modal
  const filteredCreateMats = materials.filter(
    (m) =>
      m.name.toLowerCase().includes(matSearch.toLowerCase()) ||
      m.code.toLowerCase().includes(matSearch.toLowerCase()) ||
      (m.category && m.category.toLowerCase().includes(matSearch.toLowerCase()))
  );

  // Filtered existing companies for autocomplete suggestions during lead capture
  const matchedCompanySuggestions = useMemo(() => {
    const input = formData.customerName?.toLowerCase().trim();
    if (!input || input.length < 1) return [];
    return existingCustomers.filter(
      (c) =>
        c.legalName?.toLowerCase().includes(input) ||
        c.customerCode?.toLowerCase().includes(input) ||
        c.contactPhone?.includes(input)
    ).slice(0, 5);
  }, [formData.customerName, existingCustomers]);

  const handleSelectSuggestedCompany = (comp: any) => {
    setFormData((prev) => ({
      ...prev,
      customerName: comp.legalName,
      customerType: comp.customerType || prev.customerType || 'PROPRIETORSHIP',
      gstin: comp.gstin || '',
      pan: comp.pan || '',
      contactPerson: comp.contactPerson || prev.contactPerson,
      contactPhone: comp.contactPhone || prev.contactPhone,
      contactEmail: comp.contactEmail || prev.contactEmail,
      siteAddress: comp.billingAddress || prev.siteAddress,
      deliveryAddress:
        comp.shippingAddress && comp.shippingAddress !== comp.billingAddress
          ? comp.shippingAddress
          : (prev as any).deliveryAddress || '',
      siteCity: comp.billingCity || prev.siteCity || 'Pune',
      siteState: comp.billingState || prev.siteState || 'Maharashtra',
      siteStateCode: comp.billingStateCode || prev.siteStateCode || '27',
    }));
    setShowCompanySuggestions(false);
    // Clear validation errors for filled fields
    setFormErrors((prev) => {
      const updated = { ...prev };
      delete updated.customerName;
      if (comp.contactPerson) delete updated.contactPerson;
      if (comp.contactPhone) delete updated.contactPhone;
      if (comp.gstin) delete updated.gstin;
      if (comp.shippingAddress || comp.billingAddress) delete updated.siteAddress;
      return updated;
    });
    toast.info(`Filled existing profile for ${comp.legalName} (${comp.customerCode})`);
  };

  // Filtered materials for view modal
  const filteredViewMats = materials.filter(
    (m) =>
      m.name.toLowerCase().includes(viewMatSearch.toLowerCase()) ||
      m.code.toLowerCase().includes(viewMatSearch.toLowerCase()) ||
      (m.category && m.category.toLowerCase().includes(viewMatSearch.toLowerCase()))
  );

  // Filter leads based on search query and status filters
  const filteredLeads = leads.filter((l) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      (l.customerName && l.customerName.toLowerCase().includes(q)) ||
      (l.leadNumber && l.leadNumber.toLowerCase().includes(q)) ||
      (l.contactPerson && l.contactPerson.toLowerCase().includes(q)) ||
      (l.contactPhone && l.contactPhone.toLowerCase().includes(q)) ||
      (l.siteAddress && l.siteAddress.toLowerCase().includes(q));

    const matchStatus = statusFilter === 'ALL' || l.status === statusFilter;
    const matchSource = sourceFilter === 'ALL' || l.source === sourceFilter;

    return matchQuery && matchStatus && matchSource;
  });

  const leadsPagination = useClientPagination(filteredLeads, 10);

  // Preview selected material
  const currentCreateMat = materials.find((m) => m.id === selectedMatId);
  const currentViewMat = materials.find((m) => m.id === viewMatId);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Leads & Inquiries</h1>
            <span className="text-xs font-mono font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              Pipeline
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Capture scaffolding inquiries, inspect yard stock availability, and qualify prospects
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={fetchLeads}
            className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
            title="Refresh leads"
            aria-label="Refresh leads"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-slate-900' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowQuotationsModal(true)}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>Quotations</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            style={{ backgroundColor: 'var(--theme-accent, #0f172a)' }}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New lead</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-3">
        {/* Search input with icon and clear button */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search lead no, organization, contact, phone, location..."
            className="w-full bg-slate-50 border border-slate-200 rounded-md pl-9 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-slate-400 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs font-medium"
            >
              ×
            </button>
          )}
        </div>

        {/* Filter dropdowns */}
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer focus:outline-none focus:border-slate-400"
          >
            <option value="ALL">All statuses</option>
            <option value="NEW">New</option>
            <option value="CONTACTED">Contacted</option>
            <option value="QUALIFIED">Qualified</option>
            <option value="WON">Won (Converted)</option>
            <option value="LOST">Lost</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-md px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer focus:outline-none focus:border-slate-400"
          >
            <option value="ALL">All sources</option>
            <option value="DIRECT_VISIT">Direct visit</option>
            <option value="PHONE_CALL">Phone call</option>
            <option value="INDIAMART">IndiaMART</option>
            <option value="JUSTDIAL">JustDial</option>
            <option value="WEBSITE">Website</option>
            <option value="REFERRAL">Referral</option>
          </select>
        </div>

        <div className="text-xs text-slate-500 pl-1 font-mono">
          Showing <strong>{filteredLeads.length}</strong> {filteredLeads.length === 1 ? 'lead' : 'leads'}
        </div>
      </div>

      {/* Leads Table Container */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px] border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-4">Lead No</th>
                <th className="py-2.5 px-4">Organization / Prospect</th>
                <th className="py-2.5 px-4">Contact Person</th>
                <th className="py-2.5 px-4">Site Location</th>
                <th className="py-2.5 px-4">Material Requirements</th>
                <th className="py-2.5 px-4">KYC Documents</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-900" />
                    Loading leads pipeline...
                  </td>
                </tr>
              ) : filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-16 px-4">
                    <div className="max-w-sm mx-auto flex flex-col items-center">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center mb-3 text-slate-500">
                        <Users className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-semibold text-slate-900">No leads found</div>
                      <p className="text-xs text-slate-500 mt-1 mb-4 leading-relaxed">
                        {searchQuery || statusFilter !== 'ALL' || sourceFilter !== 'ALL'
                          ? 'No prospect leads match your current search query or status filters.'
                          : 'Capture your first customer lead to check stock availability and prepare quotations.'}
                      </p>
                      {searchQuery || statusFilter !== 'ALL' || sourceFilter !== 'ALL' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setStatusFilter('ALL');
                            setSourceFilter('ALL');
                          }}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          Clear filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleOpenCreateModal}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New lead</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                leadsPagination.paginatedItems.map((l) => {
                  const reqs = parseReqs(l.requestedMaterialsJson);
                  const hasItems = reqs.length > 0;
                  const allAvailable = hasItems && reqs.every((r) => r.isAvailable);

                  return (
                    <tr
                      key={l.id}
                      onClick={() => handleOpenLeadDetail(l)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-medium text-slate-900">{l.leadNumber}</td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-900">{l.customerName}</span>
                        <div className="text-[11px] text-slate-400 capitalize">{l.source?.toLowerCase()?.replace('_', ' ')}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{l.contactPerson}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{l.contactPhone}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-500 truncate max-w-xs">{l.siteAddress}</td>
                      <td className="py-3 px-4">
                        {hasItems ? (
                          <div className="flex items-center space-x-1.5">
                            <span className="font-mono font-medium text-slate-800">{reqs.length} items</span>
                            {allAvailable ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Ready
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                Shortage
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">No items specified</span>
                        )}
                      </td>
                      <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        {(l.customer?.id || l.convertedCustomerId || l.customerId) ? (
                          l.isDocsVerified ? (
                            <button
                              type="button"
                              onClick={() => setComplianceCustomerId(l.customer?.id || l.convertedCustomerId || l.customerId)}
                              className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                              title="Click to view verified KYC documents"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Verified</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setComplianceCustomerId(l.customer?.id || l.convertedCustomerId || l.customerId)}
                              className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
                              title="Click to view and upload missing KYC documents"
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>Pending ({l.missingDocs?.length || 0})</span>
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400">Post-conversion</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
                            l.status === 'WON'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : l.status === 'QUALIFIED'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : l.status === 'LOST'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {l.status === 'WON'
                            ? 'Won'
                            : l.status === 'QUALIFIED'
                            ? 'Qualified'
                            : l.status === 'LOST'
                            ? 'Lost'
                            : l.status === 'CONTACTED'
                            ? 'Contacted'
                            : 'New'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={Boolean(l.isDealLocked)}
                          onClick={() => !l.isDealLocked && handleOpenEditLead(l)}
                          title={
                            l.isDealLocked
                              ? 'Locked: Deal has been dispatched or forwarded to Accounts/Invoice'
                              : 'Edit lead details & rates'
                          }
                          className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                            l.isDealLocked
                              ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenLeadDetail(l)}
                          className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          Inspect
                        </button>

                        {l.status !== 'WON' ? (
                          <button
                            type="button"
                            onClick={() => handleConvert(l.id)}
                            className="px-2.5 py-1 text-xs font-medium rounded bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                          >
                            Convert
                          </button>
                        ) : (
                          (() => {
                            const isReadyForDeal = allAvailable && l.isDocsVerified;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isReadyForDeal) {
                                    navigate('/deals');
                                  } else if (!l.isDocsVerified) {
                                    toast.warning(
                                      `Documents Pending for ${l.customerName}!\nPlease verify in Customers & Docs.`
                                    );
                                    navigate('/customers');
                                  } else if (!allAvailable) {
                                    toast.warning(`Yard stock shortage for ${l.customerName}!`);
                                  }
                                }}
                                disabled={!isReadyForDeal}
                                className={`inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                                  isReadyForDeal
                                    ? 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                                    : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                                }`}
                              >
                                {!isReadyForDeal && <Lock className="w-3 h-3 text-slate-400 mr-0.5" />}
                                <span>Deal</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            );
                          })()
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={leadsPagination.page}
          limit={leadsPagination.limit}
          total={leadsPagination.total}
          totalPages={leadsPagination.totalPages}
          onPageChange={leadsPagination.setPage}
          onLimitChange={leadsPagination.setLimit}
        />
      </div>

      {/* ---------------- NEW LEAD MODAL WITH REAL-TIME STOCK CHECK ---------------- */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full border border-slate-200 my-8 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 shrink-0 bg-white">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900 tracking-tight">
                    {editingLeadId ? 'Edit scaffolding lead' : 'Capture scaffolding lead'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editingLeadId
                      ? 'Update company, GSTIN, address, PO & material requirements'
                      : 'Capture client requirements & perform instant yard stock check'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="p-6 space-y-5 text-xs overflow-y-auto flex-1">
              {/* Section 1: Customer Details */}
              <div>
                <h4 className="crm-section-title">Organization & Contact Info</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="relative">
                    <label className="crm-label">
                      Company / Organization <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.customerName}
                      onChange={(e) => {
                        handleFieldChange('customerName', e.target.value);
                        setShowCompanySuggestions(true);
                      }}
                      onFocus={() => setShowCompanySuggestions(true)}
                      onBlur={() => {
                        handleBlur('customerName');
                        // Small timeout so click on suggestion item registers
                        setTimeout(() => setShowCompanySuggestions(false), 200);
                      }}
                      placeholder="e.g. Apex Infratech Pvt Ltd"
                      className={`crm-control ${formErrors.customerName ? 'crm-control-error' : ''}`}
                    />
                    {formErrors.customerName && <p className="crm-err">{formErrors.customerName}</p>}

                    {/* Company Name Suggestions Dropdown */}
                    {showCompanySuggestions && matchedCompanySuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                        <div className="p-1.5 px-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-medium">
                          <span>Existing companies ({matchedCompanySuggestions.length})</span>
                          <span>Click to auto-fill</span>
                        </div>
                        <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                          {matchedCompanySuggestions.map((comp) => (
                            <div
                              key={comp.id}
                              onMouseDown={() => handleSelectSuggestedCompany(comp)}
                              className="p-2 px-3 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-slate-900 text-xs">{comp.legalName}</span>
                                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                  {comp.customerCode}
                                </span>
                              </div>
                              <div className="flex items-center space-x-2 text-[11px] text-slate-500 mt-0.5">
                                <span>{comp.contactPerson || 'Contact'}</span>
                                <span>&bull;</span>
                                <span className="font-mono">{comp.contactPhone}</span>
                                {comp.billingAddress && (
                                  <>
                                    <span>&bull;</span>
                                    <span className="truncate max-w-[140px]">{comp.billingAddress}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="crm-label">
                      Contact Person <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.contactPerson}
                      onChange={(e) => handleFieldChange('contactPerson', e.target.value)}
                      onBlur={() => handleBlur('contactPerson')}
                      placeholder="e.g. Ramesh Patil"
                      className={`crm-control ${formErrors.contactPerson ? 'crm-control-error' : ''}`}
                    />
                    {formErrors.contactPerson && <p className="crm-err">{formErrors.contactPerson}</p>}
                  </div>

                  <div>
                    <label className="crm-label">
                      Mobile Number (10 Digits) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={formData.contactPhone}
                      onChange={(e) => handleFieldChange('contactPhone', sanitizeMobileInput(e.target.value))}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData('text');
                        if (pasted) {
                          e.preventDefault();
                          handleFieldChange('contactPhone', sanitizeMobileInput(pasted));
                        }
                      }}
                      onBlur={() => handleBlur('contactPhone')}
                      placeholder="e.g. 9876543210"
                      className={`crm-control font-mono ${formErrors.contactPhone ? 'crm-control-error' : ''}`}
                    />
                    {formErrors.contactPhone && <p className="crm-err">{formErrors.contactPhone}</p>}
                  </div>

                  <div>
                    <label className="crm-label">Email Address (Optional)</label>
                    <input
                      type="email"
                      value={formData.contactEmail}
                      onChange={(e) => handleFieldChange('contactEmail', e.target.value)}
                      onBlur={() => handleBlur('contactEmail')}
                      placeholder="e.g. contact@apexinfratech.com"
                      className={`crm-control ${formErrors.contactEmail ? 'crm-control-error' : ''}`}
                    />
                    {formErrors.contactEmail && <p className="crm-err">{formErrors.contactEmail}</p>}
                  </div>

                  <div>
                    <label className="crm-label">Constitution Type</label>
                    <select
                      value={formData.customerType}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setFormData((prev) => ({ ...prev, customerType: nextType }));
                        const gstErr = validateField('gstin', formData.gstin, nextType);
                        const panErr = validateField('pan', formData.pan, nextType);
                        setFormErrors((prev) => ({
                          ...prev,
                          gstin: nextType === 'REGISTERED' ? (touchedFields.gstin ? gstErr : '') : '',
                          pan: nextType === 'UNREGISTERED' ? (touchedFields.pan ? panErr : '') : '',
                        }));
                      }}
                      className="crm-control bg-white"
                    >
                      <option value="REGISTERED">Registered</option>
                      <option value="UNREGISTERED">Unregistered</option>
                      <option value="PROPRIETORSHIP">Proprietorship</option>
                      <option value="PRIVATE_LIMITED">Private Limited</option>
                      <option value="PARTNERSHIP">Partnership</option>
                      <option value="INDIVIDUAL">Individual</option>
                    </select>
                  </div>

                  <div>
                    <label className="crm-label">
                      {formData.customerType === 'REGISTERED' ? (
                        <>
                          GSTIN <span className="text-rose-500">*</span>
                        </>
                      ) : (
                        'GSTIN (Optional)'
                      )}
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={formData.gstin}
                      onChange={(e) => handleFieldChange('gstin', e.target.value.toUpperCase())}
                      onBlur={() => handleBlur('gstin')}
                      placeholder="e.g. 27ABCDE1234F1Z5"
                      className={`crm-control font-mono ${formErrors.gstin ? 'crm-control-error' : ''}`}
                    />
                    {formErrors.gstin && <p className="crm-err">{formErrors.gstin}</p>}
                  </div>

                  {formData.customerType === 'UNREGISTERED' && (
                    <div>
                      <label className="crm-label">
                        PAN Card No. <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        value={formData.pan}
                        onChange={(e) => handleFieldChange('pan', e.target.value.toUpperCase())}
                        onBlur={() => handleBlur('pan')}
                        placeholder="e.g. ABCDE1234F"
                        className={`crm-control font-mono ${formErrors.pan ? 'crm-control-error' : ''}`}
                      />
                      {formErrors.pan && <p className="crm-err">{formErrors.pan}</p>}
                    </div>
                  )}

                  <div>
                    <label className="crm-label">Buyer&apos;s Order / PO No. (Optional)</label>
                    <input
                      type="text"
                      value={formData.poNumber}
                      onChange={(e) => handleFieldChange('poNumber', e.target.value)}
                      placeholder="e.g. PO-2026-105"
                      className="crm-control font-mono"
                    />
                  </div>

                  <div>
                    <label className="crm-label">PO Date (Optional)</label>
                    <input
                      type="date"
                      value={formData.poDate}
                      onChange={(e) => handleFieldChange('poDate', e.target.value)}
                      className="crm-control bg-white"
                    />
                  </div>

                  <div className="col-span-1 md:col-span-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="crm-label !mb-0">
                        Company Address <span className="text-rose-500">*</span>
                      </label>
                      <label className="inline-flex items-center space-x-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean((formData as any).sameAsCompanyAddress)}
                          onChange={(e) => {
                            const same = e.target.checked;
                            setFormData((prev: any) => ({
                              ...prev,
                              sameAsCompanyAddress: same,
                              deliveryAddress: same ? prev.siteAddress : '',
                            }));
                          }}
                          className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                        />
                        <span>Use Company Address as Delivery Address</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={formData.siteAddress}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleFieldChange('siteAddress', val);
                        if ((formData as any).sameAsCompanyAddress) {
                          setFormData((prev: any) => ({ ...prev, deliveryAddress: val }));
                        }
                      }}
                      onBlur={() => handleBlur('siteAddress')}
                      placeholder="e.g. Plot No 116, Talegaon Dabhade Road, Pune"
                      className={`crm-control ${formErrors.siteAddress ? 'crm-control-error' : ''}`}
                    />
                    {formErrors.siteAddress && <p className="crm-err">{formErrors.siteAddress}</p>}

                    <div className="pt-1">
                      <label className="crm-label">Site Delivery Address (Optional)</label>
                      <input
                        type="text"
                        value={(formData as any).sameAsCompanyAddress ? formData.siteAddress : ((formData as any).deliveryAddress || '')}
                        disabled={Boolean((formData as any).sameAsCompanyAddress)}
                        onChange={(e) =>
                          setFormData((prev: any) => ({ ...prev, deliveryAddress: e.target.value }))
                        }
                        placeholder="e.g. Survey No. 45, Phase 2, Hinjewadi, Pune"
                        className={`crm-control ${(formData as any).sameAsCompanyAddress ? 'bg-slate-100 text-slate-500' : ''}`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Material Requirements with Instant Stock Check */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-slate-800 flex items-center space-x-1.5">
                    <PackageCheck className="w-3.5 h-3.5 text-slate-500" />
                    <span>Scaffolding items & instant stock availability</span>
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">Yard live balance</span>
                </div>

                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Filter scaffolding materials (e.g. cuplock, prop, h-frame)..."
                      value={matSearch}
                      onChange={(e) => setMatSearch(e.target.value)}
                      style={{ paddingLeft: '2rem' }}
                      className="w-full !pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-7">
                      <select
                        value={selectedMatId}
                        onChange={(e) => setSelectedMatId(e.target.value)}
                        className="w-full py-1.5 px-2 bg-white border border-slate-200 rounded-md font-medium text-xs truncate focus:outline-none focus:border-slate-400 cursor-pointer"
                      >
                        <option value="">-- Select Material Item ({filteredCreateMats.length} available) --</option>
                        {filteredCreateMats.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} - {m.name} [Available: {m.ownedAvailable} {m.uom}]
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-3">
                      <input
                        type="number"
                        min="1"
                        value={inputQty}
                        onChange={(e) => setInputQty(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="Qty"
                        className="w-full py-1.5 px-2 bg-white border border-slate-200 rounded-md text-xs font-mono font-medium focus:outline-none focus:border-slate-400"
                      />
                    </div>

                    <div className="col-span-2">
                      <button
                        type="button"
                        onClick={handleAddMaterialToCreate}
                        disabled={!selectedMatId || !inputQty}
                        style={selectedMatId && inputQty ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                        className="w-full py-1.5 px-3 disabled:bg-slate-200 disabled:text-slate-400 text-white font-medium text-xs rounded-md transition-opacity hover:opacity-90 cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Instant Stock Indicator */}
                {currentCreateMat && inputQty && Number(inputQty) > 0 && (
                  <div
                    className={`p-2 rounded-md text-xs flex items-center justify-between ${
                      (currentCreateMat.ownedAvailable || 0) >= Number(inputQty)
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 font-medium">
                      {(currentCreateMat.ownedAvailable || 0) >= Number(inputQty) ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Stock available: Yard has {currentCreateMat.ownedAvailable} {currentCreateMat.uom}</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Shortage: Yard has {currentCreateMat.ownedAvailable} / Needed {inputQty}. Sourcing required!</span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Added items list */}
                {createReqItems.length > 0 && (
                  <div className="border border-slate-200 rounded-lg bg-white overflow-hidden mt-2">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="p-2 px-3">Material description</th>
                          <th className="p-2 text-right">Required</th>
                          <th className="p-2 text-right">Rate / Mo (₹)</th>
                          <th className="p-2 text-right">Yard stock</th>
                          <th className="p-2 text-center">Status</th>
                          <th className="p-2 text-right px-3">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {createReqItems.map((item) => (
                          <tr key={item.materialId} className="hover:bg-slate-50/70 transition-colors">
                            <td className="p-2 px-3 font-medium text-slate-800">
                              <span className="font-mono text-slate-700 font-bold mr-1.5">{item.materialCode}</span>
                              {item.materialName}
                            </td>
                            <td className="p-2 text-right font-bold text-slate-900 tabular-nums">
                              {item.requestedQty} {item.uom}
                            </td>
                            <td className="p-2 text-right">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={item.monthlyRate}
                                onChange={(e) => {
                                  const rate = Math.max(0, parseFloat(e.target.value) || 0);
                                  setCreateReqItems((prev) =>
                                    prev.map((x) =>
                                      x.materialId === item.materialId
                                        ? { ...x, monthlyRate: rate, dailyRate: Number((rate / 30).toFixed(2)) }
                                        : x
                                    )
                                  );
                                }}
                                className="w-20 px-1.5 py-0.5 text-right font-mono font-semibold border border-slate-200 rounded bg-white text-slate-900"
                              />
                              <div className="text-[10px] text-slate-400 font-mono">
                                ₹{item.dailyRate}/day
                              </div>
                            </td>
                            <td className="p-2 text-right font-mono text-slate-600 tabular-nums">
                              {item.availableQty} {item.uom}
                            </td>
                            <td className="p-2 text-center">
                              {item.isAvailable ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  In stock
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                                  Short ({item.requestedQty - item.availableQty})
                                </span>
                              )}
                            </td>
                            <td className="p-2 text-right px-3">
                              <button
                                type="button"
                                onClick={() => handleRemoveMaterialFromCreate(item.materialId)}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crm-btn-primary text-xs"
                >
                  {editingLeadId ? 'Update lead & requirements' : 'Save lead & requirements'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------- DETAIL & STOCK VALIDATION POPUP ---------------- */}
      {showDetailModal && selectedLead && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full border border-slate-200 my-8 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 shrink-0 bg-white">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="font-mono font-semibold text-slate-800 text-xs">{selectedLead.leadNumber}</span>
                  <h3 className="font-semibold text-sm text-slate-900 tracking-tight">{selectedLead.customerName}</h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Contact: {selectedLead.contactPerson} ({selectedLead.contactPhone}) • Location: {selectedLead.siteAddress}
                </p>
              </div>
              <button
                onClick={() => setShowDetailModal(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Requirements & Stock Check Section */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-slate-800 flex items-center space-x-1.5">
                    <PackageCheck className="w-3.5 h-3.5 text-slate-500" />
                    <span>Customer requirements & yard stock verification</span>
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">Yard live balance</span>
                </div>

                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Filter scaffolding materials (e.g. cuplock, prop, h-frame)..."
                      value={viewMatSearch}
                      onChange={(e) => setViewMatSearch(e.target.value)}
                      style={{ paddingLeft: '2rem' }}
                      className="w-full !pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-7">
                      <select
                        value={viewMatId}
                        onChange={(e) => setViewMatId(e.target.value)}
                        className="w-full py-1.5 px-2 bg-white border border-slate-200 rounded-md font-medium text-xs truncate focus:outline-none focus:border-slate-400 cursor-pointer"
                      >
                        <option value="">-- Choose Material Item ({filteredViewMats.length} available) --</option>
                        {filteredViewMats.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} - {m.name} [Available: {m.ownedAvailable} {m.uom}]
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-3">
                      <input
                        type="number"
                        min="1"
                        value={viewInputQty}
                        onChange={(e) => setViewInputQty(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="Qty"
                        className="w-full py-1.5 px-2 bg-white border border-slate-200 rounded-md text-xs font-mono font-medium focus:outline-none focus:border-slate-400"
                      />
                    </div>

                    <div className="col-span-2">
                      <button
                        type="button"
                        onClick={handleAddMaterialToView}
                        disabled={!viewMatId || !viewInputQty}
                        style={viewMatId && viewInputQty ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                        className="w-full py-1.5 px-3 disabled:bg-slate-200 disabled:text-slate-400 text-white font-medium text-xs rounded-md transition-opacity hover:opacity-90 cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Instant Stock Indicator */}
                {currentViewMat && viewInputQty && Number(viewInputQty) > 0 && (
                  <div
                    className={`p-2 rounded-md text-xs flex items-center justify-between ${
                      (currentViewMat.ownedAvailable || 0) >= Number(viewInputQty)
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 font-medium">
                      {(currentViewMat.ownedAvailable || 0) >= Number(viewInputQty) ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Stock ready: Yard has {currentViewMat.ownedAvailable} {currentViewMat.uom}</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Shortage: Yard has {currentViewMat.ownedAvailable} / Needed {viewInputQty}</span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Requirements Table */}
                {viewReqItems.length > 0 ? (
                  <div className="border border-slate-200 rounded-lg bg-white overflow-hidden mt-2">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="p-2 px-3">Material description</th>
                          <th className="p-2 text-right">Required</th>
                          <th className="p-2 text-right">Rate / Mo (₹)</th>
                          <th className="p-2 text-right">Yard balance</th>
                          <th className="p-2 text-center">Status</th>
                          <th className="p-2 text-right px-3">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewReqItems.map((item) => (
                          <tr key={item.materialId} className="hover:bg-slate-50/70 transition-colors">
                            <td className="p-2 px-3 font-medium text-slate-800">
                              <span className="font-mono text-slate-700 font-bold mr-1.5">{item.materialCode}</span>
                              {item.materialName}
                            </td>
                            <td className="p-2 text-right font-bold text-slate-900 tabular-nums">
                              {item.requestedQty} {item.uom}
                            </td>
                            <td className="p-2 text-right">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={item.monthlyRate}
                                onChange={(e) => {
                                  const rate = Math.max(0, parseFloat(e.target.value) || 0);
                                  setViewReqItems((prev) =>
                                    prev.map((x) =>
                                      x.materialId === item.materialId
                                        ? { ...x, monthlyRate: rate, dailyRate: Number((rate / 30).toFixed(2)) }
                                        : x
                                    )
                                  );
                                }}
                                className="w-20 px-1.5 py-0.5 text-right font-mono font-semibold border border-slate-200 rounded bg-white text-slate-900"
                              />
                              <div className="text-[10px] text-slate-400 font-mono">
                                ₹{item.dailyRate}/day
                              </div>
                            </td>
                            <td className="p-2 text-right font-mono text-slate-600 tabular-nums">
                              {item.availableQty} {item.uom}
                            </td>
                            <td className="p-2 text-center">
                              {item.isAvailable ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  In stock
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                                  Short ({item.requestedQty - item.availableQty})
                                </span>
                              )}
                            </td>
                            <td className="p-2 text-right px-3">
                              <button
                                type="button"
                                onClick={() => handleRemoveMaterialFromView(item.materialId)}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-5 text-slate-400 bg-white border border-dashed border-slate-200 rounded-lg">
                    No material requirements specified yet. Select items above to check stock.
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 px-6 border-t border-slate-200 bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={Boolean(selectedLead.isDealLocked)}
                  onClick={() => !selectedLead.isDealLocked && handleOpenEditLead(selectedLead)}
                  title={
                    selectedLead.isDealLocked
                      ? 'Locked: Deal has been dispatched or forwarded to Accounts/Invoice'
                      : 'Edit lead details & rates'
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors ${
                    selectedLead.isDealLocked
                      ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  {selectedLead.isDealLocked ? 'Locked (Dispatched / Invoiced)' : 'Edit Lead'}
                </button>
                {selectedLead.status !== 'WON' ? (
                  <button
                    type="button"
                    onClick={() => handleConvert(selectedLead.id)}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Convert to customer & deal</span>
                  </button>
                ) : (
                  (() => {
                    const isReady = selectedLead.isDocsVerified;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (isReady) {
                            setShowDetailModal(false);
                            navigate('/deals');
                          } else {
                            toast.warning(
                              `Documents pending for ${selectedLead.customerName}!\nPlease verify in Customers & Docs.`
                            );
                            setShowDetailModal(false);
                            navigate('/customers');
                          }
                        }}
                        disabled={!isReady}
                        className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          isReady
                            ? 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                            : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                        }`}
                      >
                        {!isReady && <Lock className="w-3.5 h-3.5 mr-0.5" />}
                        <FileText className="w-3.5 h-3.5" />
                        <span>Open in rental deals</span>
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </button>
                    );
                  })()
                )}
              </div>

              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  className="crm-btn-ghost text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleSaveUpdatedRequirements}
                  disabled={isUpdatingReqs || Boolean(selectedLead.isDealLocked)}
                  style={{ backgroundColor: 'var(--theme-accent, #0f172a)' }}
                  className="inline-flex items-center px-3 py-1.5 rounded-md text-xs font-medium text-white hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isUpdatingReqs ? 'Saving...' : selectedLead.isDealLocked ? 'Locked' : 'Save requirements'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quotations Modal */}
      {showQuotationsModal && (
        <QuotationsTrackerModal
          isOpen={showQuotationsModal}
          onClose={() => setShowQuotationsModal(false)}
        />
      )}

      {/* Convert Lead Confirmation Modal */}
      {showConvertModal && (
        <ConfirmModal
          isOpen={showConvertModal}
          title="Convert Lead to Customer & Deal"
          message="Are you sure you want to convert this lead into a registered customer record and initiate a Rental Deal for order processing?"
          confirmLabel="Convert Lead"
          variant="primary"
          onConfirm={confirmConvertLead}
          onCancel={() => {
            setShowConvertModal(false);
            setConvertLeadId(null);
          }}
        />
      )}

      {/* Customer KYC Documents Compliance Modal */}
      {complianceCustomerId && (
        <CustomerComplianceModal
          isOpen={Boolean(complianceCustomerId)}
          onClose={() => setComplianceCustomerId(null)}
          customerId={complianceCustomerId}
          onUpdated={fetchLeads}
        />
      )}

      {/* Centralized Customer Company Account Modal */}
      {accountCustomerId && (
        <CustomerAccountModal
          isOpen={Boolean(accountCustomerId)}
          onClose={() => setAccountCustomerId(null)}
          customerId={accountCustomerId}
        />
      )}
    </div>
  );
};
