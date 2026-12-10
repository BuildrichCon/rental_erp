import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, resolveFileUrl } from '../../lib/api';
import {
  CreditCard,
  Plus,
  ShieldCheck,
  Building2,
  Calendar,
  CheckCircle2,
  XCircle,
  X,
  Camera,
  UploadCloud,
  FileText,
  Eye,
  Trash2,
  Download,
  FileCheck,
  Check,
  Search,
  Paperclip,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface Cheque {
  id: string;
  chequeNumber: string;
  bankName: string;
  branchName?: string;
  chequeType: string;
  chequeDate?: string;
  amount?: number;
  receivedDate: string;
  accountHolderName?: string;
  isStampedAndSigned: boolean;
  status: string;
  notes?: string;
  fileKey?: string | null;
  customer: {
    id: string;
    customerCode: string;
    legalName: string;
  };
}

interface PhotoViewerState {
  url: string;
  chequeNumber: string;
  bankName: string;
  customerName: string;
  receivedDate: string;
  amount?: number;
  type: string;
  status: string;
}

// Client-side lightweight image optimizer: maintains high-resolution text clarity while compressing payload
const compressChequeImage = (file: File): Promise<string> => {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (readerEvent) => {
      const img = new Image();
      img.onload = () => {
        const MAX_WIDTH = 1920;
        const MAX_HEIGHT = 1920;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width = Math.round((width * MAX_HEIGHT) / height);
            height = MAX_HEIGHT;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        } else {
          resolve((readerEvent.target?.result as string) || '');
        }
      };
      img.onerror = () => resolve((readerEvent.target?.result as string) || '');
      img.src = (readerEvent.target?.result as string) || '';
    };
    reader.readAsDataURL(file);
  });
};

export const ChequesPdcTrackerModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  customerId?: string;
  defaultCustomerId?: string;
}> = ({ isOpen, onClose, customerId, defaultCustomerId }) => {
  const toast = useToast();
  const queryClient = useQueryClient();
  const newFileInputRef = useRef<HTMLInputElement>(null);
  const attachExistingFileInputRef = useRef<HTMLInputElement>(null);

  const initialCustomerId = customerId || defaultCustomerId || '';
  const [activeCustomerIdFilter, setActiveCustomerIdFilter] = useState<string>(initialCustomerId);

  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [entryMode, setEntryMode] = useState<'PHOTO' | 'MANUAL'>('PHOTO');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [uploadedFileMeta, setUploadedFileMeta] = useState<{ name: string; size: number } | null>(null);

  const [viewingPhoto, setViewingPhoto] = useState<PhotoViewerState | null>(null);
  const [attachingPhotoToChequeId, setAttachingPhotoToChequeId] = useState<string | null>(null);
  const [chequeToDelete, setChequeToDelete] = useState<Cheque | null>(null);

  const [formData, setFormData] = useState({
    customerId: initialCustomerId,
    chequeNumber: '',
    bankName: '',
    branchName: '',
    chequeType: 'SECURITY_BLANK',
    chequeDate: '',
    amount: '',
    accountHolderName: '',
    isStampedAndSigned: true,
    notes: '',
    fileKey: '',
  });

  useEffect(() => {
    const cid = customerId || defaultCustomerId || '';
    setActiveCustomerIdFilter(cid);
    if (cid) {
      setFormData((prev) => ({ ...prev, customerId: cid }));
    }
  }, [customerId, defaultCustomerId, isOpen]);

  // Query Cheques list
  const { data: chequesData, isLoading } = useQuery({
    queryKey: ['cheques', activeCustomerIdFilter],
    queryFn: () =>
      api.get(`/cheques${activeCustomerIdFilter ? `?customerId=${activeCustomerIdFilter}` : ''}`),
    enabled: isOpen,
  });

  // Query Customers list for dropdown selection
  const { data: customersData } = useQuery({
    queryKey: ['customers-list'],
    queryFn: () => api.get('/customers'),
    enabled: isOpen,
  });

  const rawCheques: Cheque[] = chequesData?.data || [];
  const customers = useMemo(() => {
    if (Array.isArray(customersData)) return customersData;
    return customersData?.customers || customersData?.data || [];
  }, [customersData]);

  // Client-side search filtering
  const filteredCheques = useMemo(() => {
    if (!searchQuery.trim()) return rawCheques;
    const q = searchQuery.toLowerCase().trim();
    return rawCheques.filter(
      (c) =>
        c.chequeNumber.toLowerCase().includes(q) ||
        c.bankName.toLowerCase().includes(q) ||
        c.customer?.legalName.toLowerCase().includes(q) ||
        c.chequeType.toLowerCase().includes(q)
    );
  }, [rawCheques, searchQuery]);

  // Active customer label
  const activeCustomerObj = useMemo(() => {
    if (!activeCustomerIdFilter) return null;
    return customers.find((c: any) => c.id === activeCustomerIdFilter) || null;
  }, [customers, activeCustomerIdFilter]);

  // File upload handler for new cheque creation
  const handleNewFileUpload = async (file: File) => {
    if (!file) return;
    setIsProcessingFile(true);
    try {
      setUploadedFileMeta({ name: file.name, size: file.size });
      const dataUrl = await compressChequeImage(file);
      setFormData((prev) => ({
        ...prev,
        fileKey: dataUrl,
      }));
      toast.success('Cheque photo attached! Details can be saved immediately.');
    } catch (err) {
      toast.error('Failed to process image file.');
    } finally {
      setIsProcessingFile(false);
    }
  };

  const removeUploadedFile = () => {
    setUploadedFileMeta(null);
    setFormData((prev) => ({ ...prev, fileKey: '' }));
    if (newFileInputRef.current) {
      newFileInputRef.current.value = '';
    }
  };

  // Add Cheque Mutation
  const addChequeMutation = useMutation({
    mutationFn: (payload: any) => api.post('/cheques', payload),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['cheques'] });
      setShowAddForm(false);
      removeUploadedFile();
      setFormData({
        customerId: activeCustomerIdFilter,
        chequeNumber: '',
        bankName: '',
        branchName: '',
        chequeType: 'SECURITY_BLANK',
        chequeDate: '',
        amount: '',
        accountHolderName: '',
        isStampedAndSigned: true,
        notes: '',
        fileKey: '',
      });
      toast.success(res?.message || 'Cheque safely recorded into Safe Custody register!');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to record cheque.'),
  });

  // Update Status / Attach Photo Mutation
  const updateChequeMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.patch(`/cheques/${id}`, data),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['cheques'] });
      toast.success(res?.message || 'Cheque record updated successfully.');
      setAttachingPhotoToChequeId(null);
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update cheque record.'),
  });

  // Delete Cheque Mutation
  const deleteChequeMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/cheques/${id}`),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['cheques'] });
      toast.info(res?.message || 'Cheque removed from register.');
      setChequeToDelete(null);
    },
    onError: (err: any) => toast.error(err.message || 'Failed to remove cheque record.'),
  });

  // Handle attaching photo to an existing cheque
  const handleAttachPhotoToExisting = async (file: File) => {
    if (!file || !attachingPhotoToChequeId) return;
    try {
      const dataUrl = await compressChequeImage(file);
      updateChequeMutation.mutate({
        id: attachingPhotoToChequeId,
        data: { fileKey: dataUrl },
      });
    } catch {
      toast.error('Failed to attach photo.');
    } finally {
      if (attachExistingFileInputRef.current) {
        attachExistingFileInputRef.current.value = '';
      }
    }
  };

  const isSubmitDisabled = () => {
    if (addChequeMutation.isPending || isProcessingFile) return true;
    if (!formData.customerId && !activeCustomerIdFilter) return true;

    if (entryMode === 'PHOTO') {
      return !formData.fileKey;
    } else {
      return !formData.chequeNumber.trim() || !formData.bankName.trim();
    }
  };

  const handleSubmit = () => {
    const payload: any = {
      customerId: formData.customerId || activeCustomerIdFilter,
      chequeType: formData.chequeType,
      isStampedAndSigned: formData.isStampedAndSigned,
      notes: formData.notes || undefined,
      fileKey: formData.fileKey || undefined,
      chequeDate: formData.chequeDate || undefined,
      amount: formData.amount ? Number(formData.amount) : undefined,
      branchName: formData.branchName || undefined,
      accountHolderName: formData.accountHolderName || undefined,
    };

    if (entryMode === 'PHOTO') {
      if (formData.chequeNumber.trim()) payload.chequeNumber = formData.chequeNumber.trim();
      if (formData.bankName.trim()) payload.bankName = formData.bankName.trim();
    } else {
      payload.chequeNumber = formData.chequeNumber.trim();
      payload.bankName = formData.bankName.trim();
    }

    addChequeMutation.mutate(payload);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="crm-card border border-slate-300 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Security cheques & PDC custody register
                </h3>
                {activeCustomerObj && (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                    <span>{activeCustomerObj.legalName}</span>
                    <button
                      onClick={() => setActiveCustomerIdFilter('')}
                      className="hover:text-slate-900 font-bold ml-1 cursor-pointer"
                      title="Clear customer filter and show all"
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Security cheques, PDCs, bank clearance, and return records
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Quick Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search cheques..."
                style={{ paddingLeft: '2rem' }}
                className="crm-control !pl-8 py-1.5 text-xs w-48"
              />
            </div>

            {!showAddForm && (
              <button
                onClick={() => setShowAddForm(true)}
                className="crm-btn-primary inline-flex items-center space-x-1.5 py-1.5 px-3 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record cheque</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/60">
          {/* New Cheque Entry Form */}
          {showAddForm && (
            <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2.5">
                  <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center text-xs">
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-xs text-slate-900">Record new cheque into safe</h4>
                    <p className="text-[11px] text-slate-500">
                      Upload photo or enter cheque information manually
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowAddForm(false);
                    removeUploadedFile();
                  }}
                  className="crm-btn-ghost text-xs !py-1 !px-2"
                >
                  Cancel
                </button>
              </div>

              {/* DUAL OPTION SELECTOR CARDS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* OPTION 1 CARD */}
                <div
                  onClick={() => setEntryMode('PHOTO')}
                  className={`p-3 rounded-lg border cursor-pointer transition-all flex items-start space-x-3 ${
                    entryMode === 'PHOTO'
                      ? 'border-slate-800 bg-slate-50/70 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                      entryMode === 'PHOTO'
                        ? 'text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                    style={entryMode === 'PHOTO' ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                  >
                    <Camera className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        Option 1: Upload cheque photo
                      </span>
                      {entryMode === 'PHOTO' && (
                        <span
                          style={{ backgroundColor: 'var(--theme-accent, #0f172a)' }}
                          className="text-[10px] text-white px-2 py-0.2 rounded-full font-medium"
                        >
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Upload scanned cheque photo • No manual typing required
                    </p>
                  </div>
                </div>

                {/* OPTION 2 CARD */}
                <div
                  onClick={() => setEntryMode('MANUAL')}
                  className={`p-3 rounded-lg border cursor-pointer transition-all flex items-start space-x-3 ${
                    entryMode === 'MANUAL'
                      ? 'border-slate-800 bg-slate-50/70 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                      entryMode === 'MANUAL'
                        ? 'text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                    style={entryMode === 'MANUAL' ? { backgroundColor: 'var(--theme-accent, #0f172a)' } : {}}
                  >
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        Option 2: Fill details manually
                      </span>
                      {entryMode === 'MANUAL' && (
                        <span
                          style={{ backgroundColor: 'var(--theme-accent, #0f172a)' }}
                          className="text-[10px] text-white px-2 py-0.2 rounded-full font-medium"
                        >
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Enter cheque number, bank, amount, and date
                    </p>
                  </div>
                </div>
              </div>

              {/* Hidden file input for new cheque */}
              <input
                ref={newFileInputRef}
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleNewFileUpload(file);
                }}
              />

              {/* OPTION 1 CONTENT: PHOTO UPLOAD */}
              {entryMode === 'PHOTO' && (
                <div className="space-y-4 pt-1">
                  {!formData.fileKey ? (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleNewFileUpload(file);
                      }}
                      onClick={() => newFileInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-all ${
                        isDragging
                          ? 'border-slate-400 bg-slate-100'
                          : 'border-slate-300 hover:border-slate-400 bg-slate-50/50 hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center mx-auto mb-2">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-medium text-slate-800">
                        {isProcessingFile
                          ? 'Optimizing and attaching cheque photo...'
                          : 'Click or drag & drop cheque photo / image'}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        JPG, PNG, WebP or PDF • Cheque photo will be stored in secure custody
                      </p>
                      <button
                        type="button"
                        className="mt-2.5 crm-btn-ghost text-xs inline-flex items-center space-x-1.5"
                      >
                        <Camera className="w-3.5 h-3.5 text-slate-500" />
                        <span>Take photo / browse file</span>
                      </button>
                    </div>
                  ) : (
                    <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-3 flex items-center justify-between">
                      <div className="flex items-center space-x-3 truncate">
                        <div className="w-10 h-10 rounded-md bg-white border border-emerald-200 overflow-hidden flex items-center justify-center shrink-0">
                          {formData.fileKey.startsWith('data:image/') ? (
                            <img
                              src={formData.fileKey}
                              alt="Cheque Preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileCheck className="w-5 h-5 text-emerald-600" />
                          )}
                        </div>
                        <div className="truncate">
                          <div className="flex items-center space-x-1.5">
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              {uploadedFileMeta?.name || 'Cheque_Photo.jpg'}
                            </span>
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-medium">
                              Photo attached
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {uploadedFileMeta?.size
                              ? `${Math.round(uploadedFileMeta.size / 1024)} KB`
                              : 'Ready for Safe Custody'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setViewingPhoto({
                              url: formData.fileKey,
                              chequeNumber: formData.chequeNumber || 'Attached Photo',
                              bankName: formData.bankName || 'Bank (From Cheque Photo)',
                              customerName: 'Customer Cheque',
                              receivedDate: new Date().toISOString(),
                              amount: formData.amount ? Number(formData.amount) : undefined,
                              type: formData.chequeType,
                              status: 'IN_SAFE',
                            })
                          }
                          className="crm-btn-ghost !py-1 text-xs"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1 text-slate-500" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => newFileInputRef.current?.click()}
                          className="crm-btn-ghost !py-1 text-xs"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={removeUploadedFile}
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Optional helper fields for photo mode */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {!activeCustomerIdFilter && (
                      <div className="space-y-1">
                        <label className="crm-label font-medium text-slate-700">Customer *</label>
                        <select
                          value={formData.customerId}
                          onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                          className="crm-control text-xs bg-white"
                          required
                        >
                          <option value="">Select Customer</option>
                          {customers.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.legalName} ({c.customerCode})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="crm-label font-medium text-slate-700">Cheque type</label>
                      <select
                        value={formData.chequeType}
                        onChange={(e) => setFormData({ ...formData, chequeType: e.target.value })}
                        className="crm-control text-xs bg-white"
                      >
                        <option value="SECURITY_BLANK">Security Blank Cheque (Signed)</option>
                        <option value="PDC">Post-Dated Cheque (PDC)</option>
                        <option value="ADVANCE">Advance Rental Cheque</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label font-medium text-slate-700">
                        Cheque number <span className="text-slate-400 font-normal">(optional)</span>
                      </label>
                      <input
                        type="text"
                        value={formData.chequeNumber}
                        onChange={(e) => setFormData({ ...formData, chequeNumber: e.target.value })}
                        placeholder="Auto-generated if left blank"
                        className="crm-control font-mono text-xs bg-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label font-medium text-slate-700">
                        Bank name <span className="text-slate-400 font-normal">(optional)</span>
                      </label>
                      <input
                        type="text"
                        value={formData.bankName}
                        onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                        placeholder="e.g. HDFC Bank, Kothrud"
                        className="crm-control text-xs bg-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label font-medium text-slate-700">
                        Amount (₹) <span className="text-slate-400 font-normal">(optional)</span>
                      </label>
                      <input
                        type="number"
                        value={formData.amount}
                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                        placeholder="Leave blank for Security Cheque"
                        className="crm-control font-mono text-xs bg-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label font-medium text-slate-700">Cheque date</label>
                      <input
                        type="date"
                        value={formData.chequeDate}
                        onChange={(e) => setFormData({ ...formData, chequeDate: e.target.value })}
                        className="crm-control text-xs bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* OPTION 2 CONTENT: MANUAL ENTRY */}
              {entryMode === 'MANUAL' && (
                <div className="space-y-4 pt-1">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {!activeCustomerIdFilter && (
                      <div className="space-y-1">
                        <label className="crm-label">Customer *</label>
                        <select
                          value={formData.customerId}
                          onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                          className="crm-control text-xs"
                          required
                        >
                          <option value="">Select Customer</option>
                          {customers.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.legalName} ({c.customerCode})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="crm-label">Cheque Number *</label>
                      <input
                        type="text"
                        value={formData.chequeNumber}
                        onChange={(e) => setFormData({ ...formData, chequeNumber: e.target.value })}
                        placeholder="e.g. 004581"
                        className="crm-control font-mono text-xs"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label">Bank Name *</label>
                      <input
                        type="text"
                        value={formData.bankName}
                        onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                        placeholder="e.g. HDFC Bank, Kothrud"
                        className="crm-control text-xs"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label">Branch Name</label>
                      <input
                        type="text"
                        value={formData.branchName}
                        onChange={(e) => setFormData({ ...formData, branchName: e.target.value })}
                        placeholder="e.g. Pune Camp Branch"
                        className="crm-control text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label">Cheque Type</label>
                      <select
                        value={formData.chequeType}
                        onChange={(e) => setFormData({ ...formData, chequeType: e.target.value })}
                        className="crm-control text-xs"
                      >
                        <option value="SECURITY_BLANK">Security Blank Cheque (Signed)</option>
                        <option value="PDC">Post-Dated Cheque (PDC)</option>
                        <option value="ADVANCE">Advance Rental Cheque</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label">Amount (₹)</label>
                      <input
                        type="number"
                        value={formData.amount}
                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                        placeholder="Leave blank for Security Cheque"
                        className="crm-control font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label">Cheque Date</label>
                      <input
                        type="date"
                        value={formData.chequeDate}
                        onChange={(e) => setFormData({ ...formData, chequeDate: e.target.value })}
                        className="crm-control text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label">Account Holder Name</label>
                      <input
                        type="text"
                        value={formData.accountHolderName}
                        onChange={(e) => setFormData({ ...formData, accountHolderName: e.target.value })}
                        placeholder="Name on cheque"
                        className="crm-control text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="crm-label">Attach Cheque Photo (Optional)</label>
                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => newFileInputRef.current?.click()}
                          className="crm-btn-ghost py-1.5 px-3 text-xs w-full flex items-center justify-center space-x-1.5 border border-slate-300"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-slate-600" />
                          <span>{formData.fileKey ? 'Photo Attached' : 'Attach Cheque Photo'}</span>
                        </button>
                        {formData.fileKey && (
                          <button
                            type="button"
                            onClick={removeUploadedFile}
                            className="text-rose-500 hover:text-rose-700 p-1.5"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Bottom Bar */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <label className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formData.isStampedAndSigned}
                    onChange={(e) =>
                      setFormData({ ...formData, isStampedAndSigned: e.target.checked })
                    }
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Compulsory: Stamped & signed with company seal</span>
                </label>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddForm(false);
                      removeUploadedFile();
                    }}
                    className="crm-btn-ghost text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isSubmitDisabled()}
                    className="crm-btn-primary text-xs"
                  >
                    {addChequeMutation.isPending
                      ? 'Saving to safe...'
                      : entryMode === 'PHOTO'
                      ? 'Save cheque photo to safe'
                      : 'Save cheque details to safe'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Hidden input for attaching photo to an EXISTING cheque */}
          <input
            ref={attachExistingFileInputRef}
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleAttachPhotoToExisting(file);
            }}
          />

          {/* Cheques Register Table */}
          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading cheques register...</div>
          ) : filteredCheques.length === 0 ? (
            <div className="py-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
              <CreditCard className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <div className="text-sm font-semibold">
                {searchQuery ? 'No matching cheques found' : 'No Security Cheques or PDCs on record'}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {searchQuery
                  ? 'Try a different search query.'
                  : 'Record signed blank security cheques or rental advance PDCs using the button above.'}
              </p>
            </div>
          ) : (
            <div className="crm-card overflow-hidden shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="p-3">Customer</th>
                    <th className="p-3">Cheque No.</th>
                    <th className="p-3">Bank Details</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Cheque Photo</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredCheques.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{c.customer.legalName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {c.customer.customerCode}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-mono font-bold text-slate-800">{c.chequeNumber}</div>
                        {c.accountHolderName && (
                          <div className="text-[10px] text-slate-500 truncate max-w-[130px]">
                            {c.accountHolderName}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="text-slate-800 font-medium">{c.bankName}</div>
                        {c.branchName && (
                          <div className="text-[10px] text-slate-500">{c.branchName}</div>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="font-semibold text-slate-700">
                          {c.chequeType.replace(/_/g, ' ')}
                        </span>
                        {c.isStampedAndSigned && (
                          <div className="flex items-center space-x-1 text-[10px] text-emerald-600 mt-0.5">
                            <Check className="w-3 h-3" />
                            <span>Signed & Stamped</span>
                          </div>
                        )}
                      </td>
                      <td className="p-3 font-semibold font-mono text-slate-900">
                        {c.amount ? `₹${Number(c.amount).toLocaleString('en-IN')}` : 'Blank Security'}
                      </td>
                      <td className="p-3">
                        {c.fileKey ? (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingPhoto({
                                url: resolveFileUrl(c.fileKey),
                                chequeNumber: c.chequeNumber,
                                bankName: c.bankName,
                                customerName: c.customer.legalName,
                                receivedDate: c.receivedDate,
                                amount: c.amount,
                                type: c.chequeType,
                                status: c.status,
                              })
                            }
                            className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5 text-blue-600" />
                            <span>View Photo</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setAttachingPhotoToChequeId(c.id);
                              attachExistingFileInputRef.current?.click();
                            }}
                            className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-medium text-slate-500 hover:text-blue-700 hover:bg-blue-50 border border-dashed border-slate-300 hover:border-blue-400 transition-all"
                            title="Attach cheque photo or scanned copy"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span>+ Attach Photo</span>
                          </button>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`crm-tag ${
                            c.status === 'IN_SAFE'
                              ? 'crm-tag--accent'
                              : c.status === 'CLEARED'
                              ? 'crm-tag--ok'
                              : c.status === 'BOUNCED'
                              ? 'crm-tag--bad'
                              : c.status === 'DEPOSITED'
                              ? 'bg-purple-100 text-purple-800'
                              : 'crm-tag--muted'
                          }`}
                        >
                          {c.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center space-x-1 justify-end">
                          {c.status === 'IN_SAFE' && (
                            <>
                              <button
                                onClick={() =>
                                  updateChequeMutation.mutate({
                                    id: c.id,
                                    data: { status: 'DEPOSITED' },
                                  })
                                }
                                className="crm-btn-ghost py-1 px-2 text-[10px]"
                                title="Mark as deposited into bank"
                              >
                                Deposit
                              </button>
                              <button
                                onClick={() =>
                                  updateChequeMutation.mutate({
                                    id: c.id,
                                    data: { status: 'CLEARED' },
                                  })
                                }
                                className="crm-btn-ghost py-1 px-2 text-[10px] text-emerald-700 hover:bg-emerald-50"
                                title="Mark as cleared"
                              >
                                Clear
                              </button>
                              <button
                                onClick={() =>
                                  updateChequeMutation.mutate({
                                    id: c.id,
                                    data: { status: 'BOUNCED' },
                                  })
                                }
                                className="crm-btn-ghost py-1 px-2 text-[10px] text-rose-700 hover:bg-rose-50"
                                title="Mark as bounced"
                              >
                                Bounced
                              </button>
                            </>
                          )}

                          {c.status === 'DEPOSITED' && (
                            <>
                              <button
                                onClick={() =>
                                  updateChequeMutation.mutate({
                                    id: c.id,
                                    data: { status: 'CLEARED' },
                                  })
                                }
                                className="crm-btn-ghost py-1 px-2 text-[10px] text-emerald-700 hover:bg-emerald-50"
                              >
                                Clear
                              </button>
                              <button
                                onClick={() =>
                                  updateChequeMutation.mutate({
                                    id: c.id,
                                    data: { status: 'BOUNCED' },
                                  })
                                }
                                className="crm-btn-ghost py-1 px-2 text-[10px] text-rose-700 hover:bg-rose-50"
                              >
                                Bounced
                              </button>
                            </>
                          )}

                          {c.status === 'CLEARED' && (
                            <button
                              onClick={() =>
                                updateChequeMutation.mutate({
                                  id: c.id,
                                  data: { status: 'RETURNED_TO_CLIENT' },
                                })
                              }
                              className="crm-btn-ghost py-1 px-2 text-[10px] text-slate-600 hover:bg-slate-100"
                              title="Return cheque to client upon deal settlement"
                            >
                              Return
                            </button>
                          )}

                          {/* Delete Action */}
                          <button
                            type="button"
                            onClick={() => setChequeToDelete(c)}
                            className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-rose-50 transition-colors"
                            title="Delete cheque entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 flex items-center justify-between bg-white">
          <div className="text-xs text-slate-500">
            Showing <span className="font-semibold text-slate-800">{filteredCheques.length}</span>{' '}
            cheque record(s) in safe custody
          </div>
          <button onClick={onClose} className="crm-btn-ghost">
            Close
          </button>
        </div>
      </div>

      {/* Cheque Photo Lightbox / Preview Modal */}
      {viewingPhoto && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-700/20">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Cheque Photo • {viewingPhoto.chequeNumber}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {viewingPhoto.customerName} • {viewingPhoto.bankName}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <a
                  href={viewingPhoto.url}
                  download={`Cheque_${viewingPhoto.chequeNumber}.jpg`}
                  target="_blank"
                  rel="noreferrer"
                  className="crm-btn-ghost py-1 px-2.5 text-xs inline-flex items-center space-x-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setViewingPhoto(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 bg-slate-900/90 flex items-center justify-center min-h-[300px]">
              {viewingPhoto.url.startsWith('data:image/') || viewingPhoto.url.startsWith('http') ? (
                <img
                  src={viewingPhoto.url}
                  alt="Cheque Preview"
                  className="max-h-[65vh] w-auto max-w-full object-contain rounded-lg shadow-lg border border-slate-700"
                />
              ) : (
                <iframe
                  src={viewingPhoto.url}
                  title="Cheque PDF Preview"
                  className="w-full h-[65vh] rounded-lg border-none"
                />
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-800">Cheque Type:</span>{' '}
                {viewingPhoto.type.replace(/_/g, ' ')}
                {viewingPhoto.amount && (
                  <span className="ml-3 font-semibold text-slate-800 font-mono">
                    Amount: ₹{Number(viewingPhoto.amount).toLocaleString('en-IN')}
                  </span>
                )}
                <span className="ml-3 font-semibold text-slate-800">Status:</span>{' '}
                <span className="font-semibold text-blue-700">
                  {viewingPhoto.status.replace(/_/g, ' ')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingPhoto(null)}
                className="crm-btn-primary py-1 px-4 text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Cheque Confirmation Modal */}
      {chequeToDelete && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center space-x-3 text-rose-600">
              <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900">Remove Cheque from Safe Register?</h4>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>
            <div className="bg-slate-50 p-3 rounded-lg text-xs space-y-1">
              <div>
                <span className="font-semibold text-slate-700">Cheque No:</span>{' '}
                <span className="font-mono font-bold text-slate-900">
                  {chequeToDelete.chequeNumber}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-700">Bank:</span> {chequeToDelete.bankName}
              </div>
              <div>
                <span className="font-semibold text-slate-700">Customer:</span>{' '}
                {chequeToDelete.customer.legalName}
              </div>
            </div>
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setChequeToDelete(null)}
                className="crm-btn-ghost text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteChequeMutation.mutate(chequeToDelete.id)}
                disabled={deleteChequeMutation.isPending}
                className="crm-btn-primary bg-rose-600 hover:bg-rose-700 text-white text-xs border-transparent"
              >
                {deleteChequeMutation.isPending ? 'Removing...' : 'Yes, Remove Cheque'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
