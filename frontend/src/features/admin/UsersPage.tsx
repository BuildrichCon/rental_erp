import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  Users,
  UserPlus,
  Shield,
  Briefcase,
  Package,
  CreditCard,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  KeyRound,
  Mail,
  Phone,
  Calendar,
  Lock,
  Eye,
  EyeOff,
  UserCheck,
  Building,
  UserX,
} from 'lucide-react';

interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS';
  isActive: boolean;
  memberSince?: string;
  createdAt: string;
}

const DEPARTMENTS = [
  {
    role: 'RENTAL_LEAD',
    title: 'Rental Department',
    roleLabel: 'Rental Lead',
    icon: Briefcase,
    color: 'blue',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Manages Leads, Rental Deals, Quotations, Customer KYC & Cheques',
  },
  {
    role: 'STORE',
    title: 'Store & Yard Department',
    roleLabel: 'Store Keeper',
    icon: Package,
    color: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'Manages Inventory, Yard Stock, Outward Challans & Return Gate-Ins',
  },
  {
    role: 'ACCOUNTS',
    title: 'Accounts & Billing Department',
    roleLabel: 'Accounts Officer',
    icon: CreditCard,
    color: 'amber',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    description: 'Manages GST Invoicing, Monthly Billing, Payments & Settlements',
  },
  {
    role: 'ADMIN',
    title: 'Administration',
    roleLabel: 'System Admin',
    icon: Shield,
    color: 'rose',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    description: 'Superuser access: User management, Company policies & Audit trail',
  },
];

export const UsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setShowAddModal(true);
      searchParams.delete('create');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<StaffUser | null>(null);

  // Add Form state
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'RENTAL_LEAD' as 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS',
    password: 'Buildrich@2026',
  });

  // Edit Form state
  const [editFormData, setEditFormData] = useState({
    name: '',
    phone: '',
    role: 'RENTAL_LEAD' as 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS',
    isActive: true,
    newPassword: '',
  });

  // Fetch Users
  const { data: usersData, isLoading } = useQuery({
    queryKey: ['users', roleFilter, statusFilter, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (roleFilter !== 'ALL') params.append('role', roleFilter);
      if (statusFilter !== 'ALL') params.append('status', statusFilter.toLowerCase());
      if (search.trim()) params.append('search', search.trim());
      return api.get(`/users?${params.toString()}`);
    },
  });

  // Fetch Stats
  const { data: statsData } = useQuery({
    queryKey: ['users-stats'],
    queryFn: () => api.get('/users/stats'),
  });

  const users: StaffUser[] = usersData?.users || [];
  const stats = statsData?.stats;

  // Add User Mutation
  const addUserMutation = useMutation({
    mutationFn: (payload: any) => api.post('/users', payload),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['users-stats'] });
      setShowAddModal(false);
      setFormData({
        name: '',
        email: '',
        phone: '',
        role: 'RENTAL_LEAD',
        password: 'Buildrich@2026',
      });
      toast.success(res?.message || 'New user onboarded successfully!');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to create user.'),
  });

  // Edit User Mutation
  const editUserMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) =>
      api.patch(`/users/${id}`, payload),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['users-stats'] });
      setShowEditModal(false);
      setEditingUser(null);
      toast.success(res?.message || 'User updated successfully.');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update user.'),
  });

  // Delete User Mutation
  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/users/${id}`),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['users-stats'] });
      setDeleteConfirmUser(null);
      toast.info(res?.message || 'User removed from company.');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to remove user.'),
  });

  const handleOpenEdit = (user: StaffUser) => {
    setEditingUser(user);
    setEditFormData({
      name: user.name,
      phone: user.phone || '',
      role: user.role,
      isActive: user.isActive,
      newPassword: '',
    });
    setShowEditModal(true);
  };

  const handleToggleActive = (user: StaffUser) => {
    if (user.id === currentUser?.id) {
      toast.warning('You cannot deactivate your own admin account.');
      return;
    }
    editUserMutation.mutate({
      id: user.id,
      payload: { isActive: !user.isActive },
    });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Team & Department User Management
              </h1>
              <p className="text-xs text-slate-500">
                Admin Control: Create department accounts (Rental Lead, Store Keeper, Accounts), assign roles & control access
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="crm-btn-primary inline-flex items-center space-x-2 py-2 px-4 shadow-sm"
        >
          <UserPlus className="w-4 h-4" />
          <span>+ Add User / Staff</span>
        </button>
      </div>

      {/* Department Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {DEPARTMENTS.map((dept) => {
          const Icon = dept.icon;
          const count = stats?.byRole?.[dept.role] || 0;
          return (
            <div
              key={dept.role}
              onClick={() => setRoleFilter(roleFilter === dept.role ? 'ALL' : dept.role)}
              className={`crm-card p-4 cursor-pointer transition-all border ${
                roleFilter === dept.role
                  ? 'border-blue-600 ring-2 ring-blue-100 shadow-md'
                  : 'hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{dept.title}</span>
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    dept.color === 'blue'
                      ? 'bg-blue-50 text-blue-600'
                      : dept.color === 'emerald'
                      ? 'bg-emerald-50 text-emerald-600'
                      : dept.color === 'amber'
                      ? 'bg-amber-50 text-amber-600'
                      : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline space-x-2">
                <span className="text-2xl font-extrabold text-slate-900">{count}</span>
                <span className="text-xs text-slate-400">staff active</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500 truncate">{dept.roleLabel}</div>
            </div>
          );
        })}
      </div>

      {/* Filter and Search Bar */}
      <div className="crm-card p-3.5 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff by name, email, phone..."
            className="crm-control pl-9 text-xs"
          />
        </div>

        {/* Filter dropdowns */}
        <div className="flex items-center space-x-2.5 w-full md:w-auto">
          <div className="flex items-center space-x-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>Department:</span>
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="crm-control text-xs w-44"
          >
            <option value="ALL">All Departments</option>
            <option value="RENTAL_LEAD">Rental Lead</option>
            <option value="STORE">Store Keeper</option>
            <option value="ACCOUNTS">Accounts</option>
            <option value="ADMIN">System Admin</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="crm-control text-xs w-32"
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {/* Users Directory Table */}
      <div className="crm-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                <th className="p-3.5">Staff Member</th>
                <th className="p-3.5">Department / Role</th>
                <th className="p-3.5">Contact Details</th>
                <th className="p-3.5">Access Status</th>
                <th className="p-3.5">Member Since</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    Loading team directory...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-slate-500">
                    <UserX className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <div className="text-sm font-semibold text-slate-700">No staff users found</div>
                    <p className="text-xs text-slate-400 mt-1">
                      {search || roleFilter !== 'ALL'
                        ? 'Try clearing the search or department filter.'
                        : 'Click "+ Add User / Staff" above to onboard your first team member.'}
                    </p>
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const dept = DEPARTMENTS.find((d) => d.role === u.role) || DEPARTMENTS[0];
                  const DeptIcon = dept.icon;
                  const initials = u.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase();

                  const isCurrentAuthUser = u.id === currentUser?.id;

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Name & Avatar */}
                      <td className="p-3.5">
                        <div className="flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-bold flex items-center justify-center shrink-0 text-xs">
                            {initials}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 flex items-center space-x-1.5">
                              <span>{u.name}</span>
                              {isCurrentAuthUser && (
                                <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-1.5 py-0.2 rounded">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center space-x-1">
                              <Mail className="w-3 h-3 text-slate-400" />
                              <span>{u.email}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Department / Role */}
                      <td className="p-3.5">
                        <span
                          className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${dept.badgeClass}`}
                        >
                          <DeptIcon className="w-3.5 h-3.5" />
                          <span>{dept.roleLabel}</span>
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">{dept.title}</div>
                      </td>

                      {/* Contact Phone */}
                      <td className="p-3.5 text-slate-600">
                        {u.phone ? (
                          <div className="flex items-center space-x-1">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span className="font-mono">{u.phone}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">No phone</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          disabled={isCurrentAuthUser}
                          title={isCurrentAuthUser ? 'Cannot deactivate self' : 'Click to toggle status'}
                          className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          } ${isCurrentAuthUser ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          {u.isActive ? (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                              <span>Inactive</span>
                            </>
                          )}
                        </button>
                      </td>

                      {/* Member Since */}
                      <td className="p-3.5 text-slate-500 text-[11px]">
                        <div className="flex items-center space-x-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{new Date(u.createdAt).toLocaleDateString('en-IN')}</span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center space-x-1 justify-end">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(u)}
                            className="crm-btn-ghost py-1 px-2 text-[11px] text-blue-700 hover:bg-blue-50"
                            title="Edit user details or reset password"
                          >
                            <Edit2 className="w-3.5 h-3.5 mr-1 inline" />
                            <span>Edit</span>
                          </button>

                          {!isCurrentAuthUser && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmUser(u)}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50 transition-colors"
                              title="Remove user from company"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <div>
            Showing <span className="font-semibold text-slate-800">{users.length}</span> staff member(s)
          </div>
          <div className="text-[11px] text-slate-400">
            Role changes apply immediately upon the user's next action or login.
          </div>
        </div>
      </div>

      {/* ADD NEW USER MODAL */}
      {showAddModal && (
        <div className="crm-modal__root">
          <div className="crm-modal__backdrop" onClick={() => setShowAddModal(false)} />
          <div className="crm-modal__panel max-w-xl">
            <div className="crm-modal__head">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="crm-modal__title">Onboard New Staff / User</h3>
                  <p className="text-xs text-slate-500">
                    Assign role & credentials to create a department login account
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addUserMutation.mutate(formData);
              }}
              className="crm-modal__body space-y-4"
            >
              {/* Full Name */}
              <div className="space-y-1">
                <label className="crm-label">Staff Full Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Ramesh Patil"
                  className="crm-control text-xs"
                />
              </div>

              {/* Email & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="crm-label">Work Email Address *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="e.g. store@buildrich.in"
                    className="crm-control text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="crm-label">Mobile Number (Optional)</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="e.g. 9876543210"
                    className="crm-control text-xs font-mono"
                  />
                </div>
              </div>

              {/* Department Role Selector */}
              <div className="space-y-1.5">
                <label className="crm-label">Department & System Role *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DEPARTMENTS.map((dept) => {
                    const Icon = dept.icon;
                    const isSelected = formData.role === dept.role;
                    return (
                      <div
                        key={dept.role}
                        onClick={() =>
                          setFormData({
                            ...formData,
                            role: dept.role as any,
                          })
                        }
                        className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-start space-x-2.5 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/50 shadow-xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs text-slate-900">{dept.roleLabel}</span>
                            {isSelected && (
                              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                            {dept.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Initial Password */}
              <div className="space-y-1">
                <label className="crm-label">Initial Password *</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="crm-control pr-10 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400">
                  Default: Buildrich@2026. Staff member can change password later.
                </p>
              </div>

              {/* Footer */}
              <div className="crm-modal__foot pt-4 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addUserMutation.isPending}
                  className="crm-btn-primary text-xs"
                >
                  {addUserMutation.isPending ? 'Creating Staff Account...' : 'Create & Onboard Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {showEditModal && editingUser && (
        <div className="crm-modal__root">
          <div className="crm-modal__backdrop" onClick={() => setShowEditModal(false)} />
          <div className="crm-modal__panel max-w-xl">
            <div className="crm-modal__head">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="crm-modal__title">Edit Staff Details: {editingUser.name}</h3>
                  <p className="text-xs text-slate-500">{editingUser.email}</p>
                </div>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const payload: any = {
                  name: editFormData.name,
                  phone: editFormData.phone || null,
                  role: editFormData.role,
                  isActive: editFormData.isActive,
                };
                if (editFormData.newPassword.trim()) {
                  payload.password = editFormData.newPassword.trim();
                }
                editUserMutation.mutate({ id: editingUser.id, payload });
              }}
              className="crm-modal__body space-y-4"
            >
              {/* Full Name */}
              <div className="space-y-1">
                <label className="crm-label">Staff Full Name *</label>
                <input
                  type="text"
                  required
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="crm-control text-xs"
                />
              </div>

              {/* Phone */}
              <div className="space-y-1">
                <label className="crm-label">Mobile Number</label>
                <input
                  type="tel"
                  value={editFormData.phone}
                  onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                  className="crm-control text-xs font-mono"
                />
              </div>

              {/* Department Role */}
              <div className="space-y-1.5">
                <label className="crm-label">Department & System Role *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEPARTMENTS.map((dept) => {
                    const Icon = dept.icon;
                    const isSelected = editFormData.role === dept.role;
                    return (
                      <div
                        key={dept.role}
                        onClick={() =>
                          setEditFormData({
                            ...editFormData,
                            role: dept.role as any,
                          })
                        }
                        className={`p-2.5 rounded-xl border-2 cursor-pointer transition-all flex items-center space-x-2.5 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/50'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="font-bold text-xs text-slate-900 block truncate">
                            {dept.roleLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Account Status Toggle */}
              <div className="pt-1">
                <label className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editFormData.isActive}
                    disabled={editingUser.id === currentUser?.id}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, isActive: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-semibold">Account Active & Allowed to Sign In</span>
                </label>
                {editingUser.id === currentUser?.id && (
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    You cannot deactivate your own current login session.
                  </p>
                )}
              </div>

              {/* Reset Password (Optional) */}
              <div className="space-y-1 pt-2 border-t border-slate-100">
                <label className="crm-label flex items-center space-x-1">
                  <KeyRound className="w-3 h-3 text-slate-400" />
                  <span>Reset Password (Leave blank to keep current)</span>
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editFormData.newPassword}
                  onChange={(e) => setEditFormData({ ...editFormData, newPassword: e.target.value })}
                  placeholder="Enter new password if resetting..."
                  className="crm-control text-xs font-mono"
                />
              </div>

              {/* Modal Footer */}
              <div className="crm-modal__foot pt-4 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editUserMutation.isPending}
                  className="crm-btn-primary text-xs"
                >
                  {editUserMutation.isPending ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmUser && (
        <ConfirmModal
          isOpen={!!deleteConfirmUser}
          title="Remove User from Company"
          message={`Are you sure you want to remove ${deleteConfirmUser.name} (${deleteConfirmUser.email}) from ${currentUser?.currentCompany?.legalName || 'the company'}? Their access to all rental and dispatch records under this company will be revoked.`}
          confirmLabel="Remove Access"
          variant="danger"
          onConfirm={() => deleteUserMutation.mutate(deleteConfirmUser.id)}
          onCancel={() => setDeleteConfirmUser(null)}
        />
      )}
    </div>
  );
};

