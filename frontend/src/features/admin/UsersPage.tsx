import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { PaginationBar } from '../../components/PaginationBar';
import { useClientPagination } from '../../hooks/useClientPagination';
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
  RefreshCw,
  Copy,
  Check,
  FolderPlus,
  TrendingUp,
  Wrench,
  Headphones,
  CheckSquare,
  Target,
  Trophy,
} from 'lucide-react';

interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS';
  isActive: boolean;
  monthlyTarget?: number;
  targetDeals?: number;
  memberSince?: string;
  createdAt: string;
}

export interface DepartmentConfig {
  id: string;
  role: 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS';
  title: string;
  roleLabel: string;
  iconName: 'Briefcase' | 'Package' | 'CreditCard' | 'Shield' | 'TrendingUp' | 'Wrench' | 'Headphones' | 'Building';
  color: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'indigo' | 'cyan';
  badgeClass: string;
  description: string;
  isCustom?: boolean;
}

const DEFAULT_DEPARTMENTS: DepartmentConfig[] = [
  {
    id: 'dept-rental',
    role: 'RENTAL_LEAD',
    title: 'Rental & Sales Department',
    roleLabel: 'Rental / Sales Lead',
    iconName: 'Briefcase',
    color: 'blue',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Manages Leads, Rental Deals, Quotations, Customer KYC & Commercial agreements',
  },
  {
    id: 'dept-store',
    role: 'STORE',
    title: 'Store & Yard Department',
    roleLabel: 'Store Keeper',
    iconName: 'Package',
    color: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'Manages Inventory, Yard Stock, Outward Challans & Return Gate-Ins',
  },
  {
    id: 'dept-accounts',
    role: 'ACCOUNTS',
    title: 'Accounts & Billing Department',
    roleLabel: 'Accounts Officer',
    iconName: 'CreditCard',
    color: 'amber',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    description: 'Manages GST Invoicing, Monthly Billing, Payments & Settlements',
  },
  {
    id: 'dept-admin',
    role: 'ADMIN',
    title: 'Administration',
    roleLabel: 'System Admin',
    iconName: 'Shield',
    color: 'rose',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    description: 'Superuser access: User management, Company policies & Audit trail',
  },
];

const ICON_MAP = {
  Briefcase,
  Package,
  CreditCard,
  Shield,
  TrendingUp,
  Wrench,
  Headphones,
  Building,
};

const COLOR_MAP: Record<string, { badge: string; bg: string; text: string }> = {
  blue: { badge: 'bg-blue-50 text-blue-700 border-blue-200', bg: 'bg-blue-50', text: 'text-blue-600' },
  emerald: { badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', bg: 'bg-emerald-50', text: 'text-emerald-600' },
  amber: { badge: 'bg-amber-50 text-amber-700 border-amber-200', bg: 'bg-amber-50', text: 'text-amber-600' },
  rose: { badge: 'bg-rose-50 text-rose-700 border-rose-200', bg: 'bg-rose-50', text: 'text-rose-600' },
  purple: { badge: 'bg-purple-50 text-purple-700 border-purple-200', bg: 'bg-purple-50', text: 'text-purple-600' },
  indigo: { badge: 'bg-indigo-50 text-indigo-700 border-indigo-200', bg: 'bg-indigo-50', text: 'text-indigo-600' },
  cyan: { badge: 'bg-cyan-50 text-cyan-700 border-cyan-200', bg: 'bg-cyan-50', text: 'text-cyan-600' },
};

export const UsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);

  // Dynamic Departments State (persisted per company in localStorage)
  const storageKey = useMemo(() => {
    return `custom_departments_${currentUser?.currentCompany?.id || 'default'}`;
  }, [currentUser?.currentCompany?.id]);

  const [departments, setDepartments] = useState<DepartmentConfig[]>(() => {
    try {
      const saved = localStorage.getItem(`custom_departments_${currentUser?.currentCompany?.id || 'default'}`);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Failed to load saved departments', e);
    }
    return DEFAULT_DEPARTMENTS;
  });

  // Sync when company changes
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setDepartments(JSON.parse(saved));
      } else {
        setDepartments(DEFAULT_DEPARTMENTS);
      }
    } catch (e) {
      console.error('Failed to load departments', e);
    }
  }, [storageKey]);

  const saveDepartments = (newDepts: DepartmentConfig[]) => {
    setDepartments(newDepts);
    try {
      localStorage.setItem(storageKey, JSON.stringify(newDepts));
    } catch (e) {
      console.error('Failed to save departments', e);
    }
  };

  // Add Department Form State
  const [deptForm, setDeptForm] = useState({
    title: '',
    roleLabel: '',
    role: 'RENTAL_LEAD' as 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS',
    iconName: 'TrendingUp' as DepartmentConfig['iconName'],
    color: 'indigo' as DepartmentConfig['color'],
    description: '',
  });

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

  // Admin Reset Password Modal state
  const [resetPasswordUser, setResetPasswordUser] = useState<StaffUser | null>(null);
  const [adminNewPassword, setAdminNewPassword] = useState('Buildrich@2026');
  const [showResetPasswordEye, setShowResetPasswordEye] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);

  // Performance Target Modal state
  const [targetModalUser, setTargetModalUser] = useState<StaffUser | null>(null);
  const [targetRevenue, setTargetRevenue] = useState<number | string>(0);
  const [targetDealsCount, setTargetDealsCount] = useState<number | string>(0);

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
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editFormData, setEditFormData] = useState({
    name: '',
    phone: '',
    role: 'RENTAL_LEAD' as 'ADMIN' | 'RENTAL_LEAD' | 'STORE' | 'ACCOUNTS',
    isActive: true,
    newPassword: '',
    monthlyTarget: 0,
    targetDeals: 0,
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
  const usersPagination = useClientPagination(users, 10);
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

  // Admin Reset User Password Mutation
  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, newPassword }: { id: string; newPassword: string }) =>
      api.post(`/users/${id}/reset-password`, { newPassword }),
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Password reset successfully!');
      setResetPasswordUser(null);
    },
    onError: (err: any) => toast.error(err.message || 'Failed to reset password.'),
  });

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    let res = '';
    for (let i = 0; i < 10; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setAdminNewPassword(res);
  };

  const handleCopyPassword = () => {
    navigator.clipboard.writeText(adminNewPassword);
    setCopiedPassword(true);
    setTimeout(() => setCopiedPassword(false), 2000);
    toast.info('Password copied to clipboard');
  };

  const handleOpenEdit = (user: StaffUser) => {
    setEditingUser(user);
    setShowEditPassword(false);
    setEditFormData({
      name: user.name,
      phone: user.phone || '',
      role: user.role,
      isActive: user.isActive,
      newPassword: '',
      monthlyTarget: user.monthlyTarget || 0,
      targetDeals: user.targetDeals || 0,
    });
    setShowEditModal(true);
  };

  const handleOpenTargetModal = (user: StaffUser) => {
    setTargetModalUser(user);
    setTargetRevenue(user.monthlyTarget || 0);
    setTargetDealsCount(user.targetDeals || 0);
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
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Team & Department User Management
            </h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Admin control
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Department accounts, custom organizational units, and role-based permissions
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => {
              setDeptForm({
                title: '',
                roleLabel: '',
                role: 'RENTAL_LEAD',
                iconName: 'TrendingUp',
                color: 'indigo',
                description: '',
              });
              setShowAddDeptModal(true);
            }}
            className="crm-btn-ghost text-xs"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Add department</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="crm-btn-primary text-xs flex items-center space-x-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add user / staff</span>
          </button>
        </div>
      </div>

      {/* Department Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {departments.map((dept) => {
          const Icon = ICON_MAP[dept.iconName] || Briefcase;
          const count = stats?.byRole?.[dept.role] || 0;
          const isSelected = roleFilter === dept.role;
          return (
            <div
              key={dept.id || dept.role}
              onClick={() => setRoleFilter(roleFilter === dept.role ? 'ALL' : dept.role)}
              className={`crm-card p-4 cursor-pointer transition-all border relative group ${
                isSelected
                  ? 'border-slate-900 ring-1 ring-slate-900 shadow-xs'
                  : 'hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 truncate">{dept.title}</span>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-slate-100 text-slate-600 border border-slate-200/60">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline space-x-2">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">{count}</span>
                <span className="text-xs text-slate-500">staff active</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[11px] text-slate-500 truncate">{dept.roleLabel}</span>
                {dept.isCustom && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Delete custom department "${dept.title}"?`)) {
                        saveDepartments(departments.filter((d) => d.id !== dept.id));
                        toast.info(`Department "${dept.title}" removed.`);
                      }
                    }}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 p-0.5 transition-colors"
                    title="Remove custom department"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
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
            {departments.map((d) => (
              <option key={d.id || d.role} value={d.role}>
                {d.title}
              </option>
            ))}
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
                <th className="p-3.5">Performance Target</th>
                <th className="p-3.5">Contact Details</th>
                <th className="p-3.5">Access Status</th>
                <th className="p-3.5">Member Since</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Loading team directory...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-500">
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
                usersPagination.paginatedItems.map((u) => {
                  const dept = departments.find((d) => d.role === u.role) || DEFAULT_DEPARTMENTS[0];
                  const DeptIcon = ICON_MAP[dept.iconName] || Briefcase;
                  const colorStyles = COLOR_MAP[dept.color] || COLOR_MAP.blue;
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
                          className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${colorStyles.badge}`}
                        >
                          <DeptIcon className="w-3.5 h-3.5" />
                          <span>{dept.roleLabel}</span>
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">{dept.title}</div>
                      </td>

                      {/* Performance Target */}
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() => handleOpenTargetModal(u)}
                          className="group text-left block hover:bg-blue-50/60 p-1.5 -m-1.5 rounded-lg border border-transparent hover:border-blue-200 transition-all"
                          title="Click to set or adjust individual targets"
                        >
                          {Number(u.monthlyTarget || 0) > 0 || Number(u.targetDeals || 0) > 0 ? (
                            <div>
                              <div className="flex items-center space-x-1 font-bold text-slate-800 text-xs font-mono">
                                <Target className="w-3.5 h-3.5 text-blue-600" />
                                <span>₹ {Number(u.monthlyTarget || 0).toLocaleString('en-IN')}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center space-x-1 mt-0.5">
                                <Trophy className="w-3 h-3 text-amber-500" />
                                <span>{u.targetDeals || 0} deals / month</span>
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center space-x-1 text-[11px] font-medium text-slate-400 group-hover:text-blue-600">
                              <Target className="w-3 h-3 text-slate-300 group-hover:text-blue-500" />
                              <span>Set target</span>
                            </span>
                          )}
                        </button>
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
                        <div className="inline-flex items-center space-x-1.5 justify-end">
                          <button
                            type="button"
                            onClick={() => handleOpenTargetModal(u)}
                            className="inline-flex items-center space-x-1 py-1 px-2 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                            title="Set Monthly Target & Deals for this user"
                          >
                            <Target className="w-3.5 h-3.5" />
                            <span>Target</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setResetPasswordUser(u);
                              setAdminNewPassword('Buildrich@2026');
                              setShowResetPasswordEye(false);
                              setCopiedPassword(false);
                            }}
                            className="inline-flex items-center space-x-1 py-1 px-2 text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors"
                            title="Reset forgotten password for this user"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Reset Pwd</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(u)}
                            className="crm-btn-ghost py-1 px-2 text-[11px] text-blue-700 hover:bg-blue-50"
                            title="Edit user details or change role"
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

        {/* Pagination */}
        <PaginationBar
          page={usersPagination.page}
          limit={usersPagination.limit}
          total={usersPagination.total}
          totalPages={usersPagination.totalPages}
          onPageChange={usersPagination.setPage}
          onLimitChange={usersPagination.setLimit}
        />
        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/40 flex items-center justify-end text-[11px] text-slate-400">
          Role changes apply immediately upon the user's next action or login.
        </div>
      </div>

      {/* ADD NEW USER MODAL */}
      {showAddModal && (
        <div className="crm-modal__root">
          <div className="crm-modal__backdrop" onClick={() => setShowAddModal(false)} />
          <div className="crm-modal__panel max-w-xl">
            <div className="crm-modal__head">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-semibold">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="crm-modal__title">Onboard new staff member</h3>
                  <p className="text-xs text-slate-500">
                    Assign role and credentials to create a department login account
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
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
                <label className="crm-label">Staff full name *</label>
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
                  <label className="crm-label">Work email address *</label>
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
                  <label className="crm-label">Mobile number (optional)</label>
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
                <label className="crm-label">Department & system role *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {departments.map((dept) => {
                    const Icon = ICON_MAP[dept.iconName] || Briefcase;
                    const isSelected = formData.role === dept.role;
                    return (
                      <div
                        key={dept.id || dept.role}
                        onClick={() =>
                          setFormData({
                            ...formData,
                            role: dept.role as any,
                          })
                        }
                        className={`p-3 rounded-lg border cursor-pointer transition-all flex items-start space-x-2.5 ${
                          isSelected
                            ? 'border-slate-900 bg-slate-50 shadow-xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                            isSelected ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-100 text-slate-600 border-slate-200/60'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-xs text-slate-900">{dept.roleLabel}</span>
                            {isSelected && (
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-900"></span>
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
                <label className="crm-label">Initial password *</label>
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
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400">
                  Default: Buildrich@2026. Staff member can change password later.
                </p>
              </div>

              {/* Footer */}
              <div className="crm-modal__foot pt-4 border-t border-slate-200/70 flex items-center justify-end space-x-2">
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
                  {addUserMutation.isPending ? 'Creating...' : 'Create & onboard staff'}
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
                  monthlyTarget: Number(editFormData.monthlyTarget || 0),
                  targetDeals: Number(editFormData.targetDeals || 0),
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
                  {departments.map((dept) => {
                    const Icon = ICON_MAP[dept.iconName] || Briefcase;
                    const isSelected = editFormData.role === dept.role;
                    return (
                      <div
                        key={dept.id || dept.role}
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

              {/* Performance Targets */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-800">
                  <Target className="w-4 h-4 text-blue-600" />
                  <span>Monthly Performance Target</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">Rental Target (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={editFormData.monthlyTarget}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, monthlyTarget: Number(e.target.value) })
                      }
                      placeholder="e.g. 500000"
                      className="crm-control text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600">Target Deals (Count)</label>
                    <input
                      type="number"
                      min={0}
                      value={editFormData.targetDeals}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, targetDeals: Number(e.target.value) })
                      }
                      placeholder="e.g. 10"
                      className="crm-control text-xs font-mono"
                    />
                  </div>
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
                <div className="relative">
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    minLength={6}
                    value={editFormData.newPassword}
                    onChange={(e) => setEditFormData({ ...editFormData, newPassword: e.target.value })}
                    placeholder="Enter new password if resetting..."
                    className="crm-control text-xs font-mono pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword(!showEditPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title={showEditPassword ? 'Hide password' : 'Show password'}
                    aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                  >
                    {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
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

      {/* ADMIN RESET PASSWORD MODAL */}
      {resetPasswordUser && (
        <div className="crm-modal__root">
          <div className="crm-modal__backdrop" onClick={() => setResetPasswordUser(null)} />
          <div className="crm-modal__panel max-w-md">
            <div className="crm-modal__head bg-amber-50/60 border-b border-amber-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-xs">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="crm-modal__title text-slate-900 font-bold">Admin Reset User Password</h3>
                  <p className="text-xs text-slate-500">
                    Reset forgotten password for team member account
                  </p>
                </div>
              </div>
              <button
                onClick={() => setResetPasswordUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (adminNewPassword.length < 6) {
                  toast.error('Password must be at least 6 characters.');
                  return;
                }
                resetPasswordMutation.mutate({
                  id: resetPasswordUser.id,
                  newPassword: adminNewPassword,
                });
              }}
              className="crm-modal__body space-y-4"
            >
              {/* User Summary Card */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 text-sm">
                  {resetPasswordUser.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 text-sm truncate">
                    {resetPasswordUser.name}
                  </div>
                  <div className="text-xs text-slate-500 flex items-center space-x-1 truncate">
                    <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{resetPasswordUser.email}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Role: <span className="font-semibold text-slate-600">{resetPasswordUser.role}</span>
                  </div>
                </div>
              </div>

              {/* Password Input & Generator */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="crm-label text-slate-700 font-semibold">New Password *</label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="text-[11px] text-blue-600 hover:text-blue-700 font-medium inline-flex items-center space-x-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Strong</span>
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showResetPasswordEye ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={adminNewPassword}
                    onChange={(e) => setAdminNewPassword(e.target.value)}
                    className="crm-control text-sm font-mono pr-20"
                    placeholder="Enter new password (min 6 characters)"
                  />
                  <div className="absolute inset-y-0 right-0 flex items-center pr-2 space-x-1">
                    <button
                      type="button"
                      onClick={handleCopyPassword}
                      className="p-1 text-slate-400 hover:text-slate-600"
                      title="Copy to clipboard"
                    >
                      {copiedPassword ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowResetPasswordEye(!showResetPasswordEye)}
                      className="p-1 text-slate-400 hover:text-slate-600"
                      title={showResetPasswordEye ? 'Hide password' : 'Show password'}
                    >
                      {showResetPasswordEye ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Minimum 6 characters. You can copy and share this password with the user.
                </p>
              </div>

              {/* Informational Warning */}
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 leading-relaxed flex items-start space-x-2">
                <Shield className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  As an Administrator, resetting this password will immediately update their login credentials. The user will be able to sign in with this new password right away.
                </span>
              </div>

              {/* Modal Footer */}
              <div className="crm-modal__foot pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setResetPasswordUser(null)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetPasswordMutation.isPending}
                  className="crm-btn-primary bg-amber-600 hover:bg-amber-700 text-xs inline-flex items-center space-x-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {resetPasswordMutation.isPending ? 'Resetting Password...' : 'Confirm Reset Password'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PERFORMANCE TARGET MODAL */}
      {targetModalUser && (
        <div className="crm-modal__root">
          <div className="crm-modal__backdrop" onClick={() => setTargetModalUser(null)} />
          <div className="crm-modal__panel max-w-lg">
            <div className="crm-modal__head">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-semibold">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="crm-modal__title">Set monthly performance target</h3>
                  <p className="text-xs text-slate-500">
                    Assign monthly rental revenue & closed deals quotas for individual staff
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTargetModalUser(null)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                editUserMutation.mutate({
                  id: targetModalUser.id,
                  payload: {
                    monthlyTarget: Number(targetRevenue || 0),
                    targetDeals: Number(targetDealsCount || 0),
                  },
                });
                setTargetModalUser(null);
              }}
              className="crm-modal__body space-y-4 pt-4"
            >
              {/* User badge */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-900">{targetModalUser.name}</div>
                  <div className="text-[11px] text-slate-500">{targetModalUser.email}</div>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700">
                  {targetModalUser.role}
                </span>
              </div>

              {/* Monthly Revenue Target */}
              <div className="space-y-1.5">
                <label className="crm-label flex items-center justify-between text-slate-700">
                  <span>Monthly rental revenue target (₹)</span>
                  <span className="text-[11px] text-slate-900 font-mono font-medium">
                    ₹ {Number(targetRevenue || 0).toLocaleString('en-IN')}
                  </span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-xs pointer-events-none">
                    ₹
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    required
                    value={targetRevenue}
                    onChange={(e) => setTargetRevenue(e.target.value)}
                    style={{ paddingLeft: '2rem' }}
                    className="crm-control !pl-8 text-xs font-mono font-medium"
                    placeholder="e.g. 500000"
                  />
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-400 font-medium">Quick presets:</span>
                  {[
                    { label: '₹ 1 Lakh', val: 100000 },
                    { label: '₹ 2.5 Lakh', val: 250000 },
                    { label: '₹ 5 Lakh', val: 500000 },
                    { label: '₹ 10 Lakh', val: 1000000 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setTargetRevenue(preset.val)}
                      className={`text-[10px] px-2 py-0.5 rounded border font-medium transition-colors cursor-pointer ${
                        Number(targetRevenue) === preset.val
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Deals count */}
              <div className="space-y-1.5">
                <label className="crm-label flex items-center justify-between text-slate-700">
                  <span>Target rental deals closed (Nos / month)</span>
                  <span className="text-[11px] text-slate-600 font-mono font-medium">
                    {targetDealsCount || 0} deals
                  </span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={500}
                    required
                    value={targetDealsCount}
                    onChange={(e) => setTargetDealsCount(e.target.value)}
                    className="crm-control text-xs font-mono font-medium"
                    placeholder="e.g. 8"
                  />
                </div>

                {/* Quick Deals Presets */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-400 font-medium">Deals presets:</span>
                  {[5, 10, 15, 20, 30].map((deals) => (
                    <button
                      key={deals}
                      type="button"
                      onClick={() => setTargetDealsCount(deals)}
                      className={`text-[10px] px-2 py-0.5 rounded border font-medium transition-colors cursor-pointer ${
                        Number(targetDealsCount) === deals
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {deals} deals
                    </button>
                  ))}
                </div>
              </div>

              {/* Notice */}
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed flex items-start space-x-2">
                <Target className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  This quota is company-specific and will be tracked against closed rental contracts and revenue attributed to this staff member in real time.
                </span>
              </div>

              {/* Modal Footer */}
              <div className="crm-modal__foot pt-3 border-t border-slate-200/70 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setTargetModalUser(null)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editUserMutation.isPending}
                  className="crm-btn-primary text-xs flex items-center space-x-1.5"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>{editUserMutation.isPending ? 'Saving targets...' : 'Save performance targets'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE NEW DEPARTMENT MODAL */}
      {showAddDeptModal && (
        <div className="crm-modal__root">
          <div className="crm-modal__backdrop" onClick={() => setShowAddDeptModal(false)} />
          <div className="crm-modal__panel max-w-lg">
            <div className="crm-modal__head">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-semibold">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="crm-modal__title">Add new department</h3>
                  <p className="text-xs text-slate-500">
                    Define custom business departments (e.g. Sales, Yard, Accounts, Quality)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDeptModal(false)}
                className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!deptForm.title.trim()) {
                  toast.error('Please enter department title.');
                  return;
                }
                const newDept: DepartmentConfig = {
                  id: `dept-${Date.now()}`,
                  title: deptForm.title.trim(),
                  roleLabel: deptForm.roleLabel.trim() || `${deptForm.title.trim()} Lead`,
                  role: deptForm.role,
                  iconName: deptForm.iconName,
                  color: deptForm.color,
                  badgeClass: COLOR_MAP[deptForm.color]?.badge || COLOR_MAP.indigo.badge,
                  description: deptForm.description.trim() || `Department for ${deptForm.title.trim()}`,
                  isCustom: true,
                };
                saveDepartments([...departments, newDept]);
                setShowAddDeptModal(false);
                toast.success(`Department "${newDept.title}" created successfully!`);
              }}
              className="crm-modal__body space-y-4"
            >
              {/* Department Name */}
              <div className="space-y-1">
                <label className="crm-label">Department title *</label>
                <input
                  type="text"
                  required
                  value={deptForm.title}
                  onChange={(e) => setDeptForm({ ...deptForm, title: e.target.value })}
                  placeholder="e.g. Sales Department, Maintenance, Yard Operations"
                  className="crm-control text-xs"
                />
              </div>

              {/* Role Title Label */}
              <div className="space-y-1">
                <label className="crm-label">Designation / role title label</label>
                <input
                  type="text"
                  value={deptForm.roleLabel}
                  onChange={(e) => setDeptForm({ ...deptForm, roleLabel: e.target.value })}
                  placeholder="e.g. Sales Executive, Field Engineer, Billing Officer"
                  className="crm-control text-xs"
                />
                <p className="text-[10px] text-slate-400">
                  Label displayed on badges for staff members in this department
                </p>
              </div>

              {/* System Permission Baseline */}
              <div className="space-y-1.5">
                <label className="crm-label">System access & permission mapping *</label>
                <select
                  value={deptForm.role}
                  onChange={(e) =>
                    setDeptForm({
                      ...deptForm,
                      role: e.target.value as any,
                    })
                  }
                  className="crm-control text-xs"
                >
                  <option value="RENTAL_LEAD">Rental & Sales Permissions (Leads, Deals, Quotes, KYC)</option>
                  <option value="STORE">Store & Yard Permissions (Inventory, Challans, Returns)</option>
                  <option value="ACCOUNTS">Accounts & Billing Permissions (Invoices, GST, Payments)</option>
                  <option value="ADMIN">Administration Permissions (Full Superuser Access)</option>
                </select>
                <p className="text-[10px] text-slate-400">
                  Determines what operational menus and actions users assigned to this department can access.
                </p>
              </div>

              {/* Department Icon and Color theme */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="crm-label">Icon</label>
                  <select
                    value={deptForm.iconName}
                    onChange={(e) =>
                      setDeptForm({
                        ...deptForm,
                        iconName: e.target.value as any,
                      })
                    }
                    className="crm-control text-xs"
                  >
                    <option value="TrendingUp">Trending Up (Sales)</option>
                    <option value="Briefcase">Briefcase (Business / Commercial)</option>
                    <option value="Package">Package (Warehouse / Inventory)</option>
                    <option value="CreditCard">Credit Card (Finance / Accounts)</option>
                    <option value="Wrench">Wrench (Operations / Maintenance)</option>
                    <option value="Headphones">Headphones (Support / Customer Care)</option>
                    <option value="Building">Building (Corporate / Facilities)</option>
                    <option value="Shield">Shield (Security / Admin)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="crm-label">Color theme</label>
                  <select
                    value={deptForm.color}
                    onChange={(e) =>
                      setDeptForm({
                        ...deptForm,
                        color: e.target.value as any,
                      })
                    }
                    className="crm-control text-xs"
                  >
                    <option value="indigo">Indigo</option>
                    <option value="blue">Blue</option>
                    <option value="emerald">Emerald Green</option>
                    <option value="amber">Amber / Orange</option>
                    <option value="rose">Rose Red</option>
                    <option value="purple">Purple</option>
                    <option value="cyan">Cyan</option>
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="crm-label">Department description / scope</label>
                <textarea
                  rows={2}
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                  placeholder="e.g. Responsible for commercial outreach, sales targets, and inquiry conversion..."
                  className="crm-control text-xs"
                />
              </div>

              {/* Modal Footer */}
              <div className="crm-modal__foot pt-3 border-t border-slate-200/70 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddDeptModal(false)}
                  className="crm-btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crm-btn-primary text-xs flex items-center space-x-1.5"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Create department</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

