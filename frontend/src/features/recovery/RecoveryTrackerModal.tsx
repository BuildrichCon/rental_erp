import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  PhoneCall,
  Plus,
  MapPin,
  Calendar,
  CheckCircle2,
  Clock,
  MessageSquare,
  AlertTriangle,
} from 'lucide-react';

interface RecoveryActivity {
  id: string;
  activityType: string;
  contactPerson?: string;
  phone?: string;
  activityDate: string;
  discussedSummary: string;
  commitmentDate?: string;
  commitmentAmount?: number;
  isCommitmentMet: boolean;
  nextFollowUpDate?: string;
  customer: {
    customerCode: string;
    legalName: string;
  };
  invoice?: {
    invoiceNumber: string;
    totalAmount: number;
    outstandingAmount: number;
  };
}

export const RecoveryTrackerModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [showAddForm, setShowAddForm] = useState(false);
  const [onlyPending, setOnlyPending] = useState(false);
  const [formData, setFormData] = useState({
    customerId: '',
    activityType: 'PHONE_CALL',
    contactPerson: '',
    phone: '',
    discussedSummary: '',
    commitmentDate: '',
    commitmentAmount: '',
    nextFollowUpDate: '',
  });

  const { data: recoveryData, isLoading } = useQuery({
    queryKey: ['recovery-activities', onlyPending],
    queryFn: () =>
      api.get(`/recovery${onlyPending ? '?onlyPendingCommitments=true' : ''}`),
    enabled: isOpen,
  });

  const { data: customersData } = useQuery({
    queryKey: ['customers-list'],
    queryFn: () => api.get('/customers'),
    enabled: isOpen,
  });

  const activities: RecoveryActivity[] = recoveryData?.data || [];
  const customers = customersData?.customers || [];

  const addActivityMutation = useMutation({
    mutationFn: (payload: any) => api.post('/recovery', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recovery-activities'] });
      setShowAddForm(false);
      setFormData({
        customerId: '',
        activityType: 'PHONE_CALL',
        contactPerson: '',
        phone: '',
        discussedSummary: '',
        commitmentDate: '',
        commitmentAmount: '',
        nextFollowUpDate: '',
      });
      toast.success('Recovery follow-up log saved successfully!');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to save log.'),
  });

  const markMetMutation = useMutation({
    mutationFn: ({ id, isCommitmentMet }: { id: string; isCommitmentMet: boolean }) =>
      api.patch(`/recovery/${id}/commitment`, { isCommitmentMet }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recovery-activities'] });
    },
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Payment Follow-Up & Recovery Activity Log
              </h3>
              <p className="text-xs text-slate-500">
                SOP Step 18–19 • Calls, Site Visits, and Client Payment Commitments Tracker
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {!showAddForm && (
              <button
                onClick={() => setShowAddForm(true)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg transition-colors flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Activity / Visit</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 text-xl font-bold p-1 leading-none ml-2"
            >
              &times;
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {showAddForm && (
            <div className="p-5 bg-amber-50/50 border border-amber-200 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-slate-900">Record Follow-up Call or Site Visit</h4>
                <button
                  onClick={() => setShowAddForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-700 font-semibold"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Customer *</label>
                  <select
                    value={formData.customerId}
                    onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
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

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Activity Type *</label>
                  <select
                    value={formData.activityType}
                    onChange={(e) => setFormData({ ...formData, activityType: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="PHONE_CALL">Phone Call</option>
                    <option value="SITE_VISIT">Physical Site Visit</option>
                    <option value="OFFICE_VISIT">Client Office Visit</option>
                    <option value="WHATSAPP">WhatsApp Reminder</option>
                    <option value="MAIL_SENT">Formal Email Notice</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Contact Person</label>
                  <input
                    type="text"
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    placeholder="e.g. Mr. Sharma (Project Head)"
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Discussion Summary *</label>
                  <textarea
                    rows={2}
                    value={formData.discussedSummary}
                    onChange={(e) => setFormData({ ...formData, discussedSummary: e.target.value })}
                    placeholder="Summary of call/visit discussion, reasons for delay, agreed terms..."
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Payment Commitment Date</label>
                  <input
                    type="date"
                    value={formData.commitmentDate}
                    onChange={(e) => setFormData({ ...formData, commitmentDate: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Committed Amount (₹)</label>
                  <input
                    type="number"
                    value={formData.commitmentAmount}
                    onChange={(e) => setFormData({ ...formData, commitmentAmount: e.target.value })}
                    placeholder="e.g. 50000"
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Next Follow-up Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={formData.nextFollowUpDate}
                    onChange={(e) => setFormData({ ...formData, nextFollowUpDate: e.target.value })}
                    className="w-full text-xs p-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() =>
                    addActivityMutation.mutate({
                      ...formData,
                      commitmentAmount: formData.commitmentAmount
                        ? Number(formData.commitmentAmount)
                        : undefined,
                      commitmentDate: formData.commitmentDate ? new Date(formData.commitmentDate).toISOString() : undefined,
                      nextFollowUpDate: formData.nextFollowUpDate ? new Date(formData.nextFollowUpDate).toISOString() : undefined,
                    })
                  }
                  disabled={
                    addActivityMutation.isPending || !formData.customerId || !formData.discussedSummary
                  }
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg transition-colors shadow-sm"
                >
                  Save Recovery Log
                </button>
              </div>
            </div>
          )}

          {/* Filter Bar */}
          <div className="flex items-center justify-between">
            <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyPending}
                onChange={(e) => setOnlyPending(e.target.checked)}
                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>Show Pending Payment Commitments Only</span>
            </label>
            <span className="text-xs text-slate-500 font-medium">{activities.length} activity logs</span>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading activity records...</div>
          ) : activities.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <PhoneCall className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <div className="text-sm font-semibold">No recovery activities logged yet</div>
              <p className="text-xs text-slate-400 mt-1">
                Log phone calls, client visits, and commitment dates using the button above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activities.map((a) => (
                <div
                  key={a.id}
                  className="p-4 border border-slate-200 rounded-xl bg-white hover:border-amber-300 transition-all shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-amber-100 text-amber-800">
                        {a.activityType.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(a.activityDate).toLocaleDateString('en-IN')}
                      </span>
                      {a.contactPerson && (
                        <span className="text-xs font-medium text-slate-600">
                          Spoke with: {a.contactPerson}
                        </span>
                      )}
                    </div>

                    <h4 className="font-bold text-sm text-slate-900">{a.customer.legalName}</h4>
                    <p className="text-xs text-slate-700">{a.discussedSummary}</p>

                    {a.commitmentDate && (
                      <div className="flex items-center space-x-2 pt-1">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded ${
                            a.isCommitmentMet
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          Commitment: ₹{Number(a.commitmentAmount || 0).toLocaleString('en-IN')} by{' '}
                          {new Date(a.commitmentDate).toLocaleDateString('en-IN')}
                        </span>
                        {a.isCommitmentMet && (
                          <span className="text-[10px] text-emerald-700 font-semibold flex items-center">
                            <CheckCircle2 className="w-3 h-3 mr-0.5" /> Met
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {a.commitmentDate && !a.isCommitmentMet && (
                    <button
                      onClick={() => markMetMutation.mutate({ id: a.id, isCommitmentMet: true })}
                      disabled={markMetMutation.isPending}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-colors flex items-center space-x-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Received</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

