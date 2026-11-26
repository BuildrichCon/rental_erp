import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import {
  X,
  User as UserIcon,
  Mail,
  Phone,
  Lock,
  Camera,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Building,
  ShieldCheck,
  Upload,
  Palette,
  Check,
} from 'lucide-react';

export interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const THEME_OPTIONS = [
  { id: 'slate', name: 'Industrial Slate', colorHex: '#0f172a', bgHex: '#f1f5f9', desc: 'Graphite & carbon neutral' },
  { id: 'blue', name: 'Cobalt Blue', colorHex: '#1d4ed8', bgHex: '#eff6ff', desc: 'Classic corporate blue' },
  { id: 'indigo', name: 'Deep Indigo', colorHex: '#4338ca', bgHex: '#eef2ff', desc: 'Modern engineering indigo' },
  { id: 'emerald', name: 'Forest Emerald', colorHex: '#047857', bgHex: '#ecfdf5', desc: 'Safety & industrial green' },
  { id: 'teal', name: 'Steel Teal', colorHex: '#0f766e', bgHex: '#f0fdfa', desc: 'High-contrast steel teal' },
  { id: 'amber', name: 'Construction Amber', colorHex: '#b45309', bgHex: '#fffbeb', desc: 'Heavy equipment warm amber' },
  { id: 'rose', name: 'Safety Crimson', colorHex: '#be123c', bgHex: '#fff1f2', desc: 'Vibrant crimson accent' },
];

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, updateUser, updateCompanyTheme } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl || null);
  const [selectedTheme, setSelectedTheme] = useState<string>(user?.currentCompany?.themeColor || 'slate');
  const [customHex, setCustomHex] = useState<string>(
    user?.currentCompany?.themeColor?.startsWith('#') ? user.currentCompany.themeColor : '#2563eb'
  );
  const [updatingTheme, setUpdatingTheme] = useState(false);

  useEffect(() => {
    if (user?.currentCompany?.themeColor) {
      setSelectedTheme(user.currentCompany.themeColor);
      if (user.currentCompany.themeColor.startsWith('#')) {
        setCustomHex(user.currentCompany.themeColor);
      }
    }
  }, [user?.currentCompany?.themeColor]);

  // Password fields
  const [changePassword, setChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen || !user) return null;

  // Initials for avatar fallback
  const initials = (name || user.name || 'User')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, JPEG, WEBP)');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg('Image size should be less than 3 MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setAvatarUrl(result);
      setErrorMsg('');
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setAvatarUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!name.trim()) {
      setErrorMsg('Name cannot be empty.');
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (changePassword) {
      if (!currentPassword) {
        setErrorMsg('Please enter your current password to set a new password.');
        return;
      }
      if (newPassword.length < 6) {
        setErrorMsg('New password must be at least 6 characters long.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg('New password and confirm password do not match.');
        return;
      }
    }

    setSaving(true);
    try {
      const payload: any = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
        avatarUrl: avatarUrl || null,
      };

      if (changePassword && newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const res = await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      if (res.token) {
        localStorage.setItem('buildrich_token', res.token);
      }

      if (res.user) {
        updateUser(res.user);
      }

      toast.success('Profile and account details updated successfully!');
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update profile');
      toast.error(err.message || 'Profile update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-lg w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="py-3.5 px-5 border-b border-slate-200/80 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
              <UserIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">User profile settings</h3>
              <p className="text-xs text-slate-500">Edit your name, contact details, and account credentials</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Profile Photo / Avatar Section */}
          <div className="flex items-center space-x-4 p-3 bg-slate-50/80 rounded-lg border border-slate-200/80">
            <div className="relative group shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name || 'User'}
                  className="w-14 h-14 rounded-full object-cover border border-slate-300"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-slate-800 text-white font-semibold text-base flex items-center justify-center border border-slate-700">
                  {initials}
                </div>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 bg-slate-900/60 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                title="Change photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1 flex-1 min-w-0">
              <div className="text-xs font-semibold text-slate-800">Profile photo</div>
              <p className="text-[11px] text-slate-500">
                PNG, JPG, or WEBP up to 3 MB
              </p>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handlePhotoUpload}
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="crm-btn-ghost text-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload photo</span>
                </button>

                {avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="crm-btn-ghost text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Name & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="crm-label">
                Full name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rajesh Sharma"
                  required
                  style={{ paddingLeft: '2.5rem' }}
                  className="crm-control !pl-10 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="crm-label">System role (assigned)</label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={user.role ? user.role.replace(/_/g, ' ') : 'USER'}
                  disabled
                  style={{ paddingLeft: '2.5rem' }}
                  className="crm-control !pl-10 text-xs bg-slate-100 text-slate-500 cursor-not-allowed font-medium"
                />
              </div>
            </div>
          </div>

          {/* Email & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="crm-label">
                Email address <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@buildrich.in"
                  required
                  style={{ paddingLeft: '2.5rem' }}
                  className="crm-control !pl-10 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="crm-label">Phone number</label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210"
                  style={{ paddingLeft: '2.5rem' }}
                  className="crm-control !pl-10 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Active Company info */}
          <div className="bg-slate-50/80 rounded-lg p-2.5 border border-slate-200/80 flex items-center justify-between text-xs">
            <div className="flex items-center space-x-2">
              <Building className="w-4 h-4 text-slate-500" />
              <div>
                <span className="font-medium text-slate-800">
                  {user.currentCompany?.legalName || 'Buildrich Scaffolding'}
                </span>
                <span className="text-[11px] text-slate-500 ml-1 font-mono">
                  ({user.currentCompany?.code || 'BS'})
                </span>
              </div>
            </div>
            <span className="crm-tag crm-tag--ok text-[10px]">Active company</span>
          </div>

          {/* Centralized Company Theme (Admin Only) */}
          {user.role === 'ADMIN' && (
            <div className="p-3.5 bg-slate-50/90 rounded-lg border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Palette className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-semibold text-slate-900">
                    Centralized Company Theme
                  </span>
                </div>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                  Admin Master Control
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Choose the brand accent color for <strong className="text-slate-700">{user.currentCompany?.legalName}</strong>. This color theme applies centrally across all employees and staff accounts.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {THEME_OPTIONS.map((theme) => {
                  const isSelected = selectedTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={updatingTheme}
                      onClick={async () => {
                        setSelectedTheme(theme.id);
                        setUpdatingTheme(true);
                        try {
                          await updateCompanyTheme(theme.id);
                          toast.success(`Theme updated to ${theme.name}. Applied to all staff!`);
                        } catch (err: any) {
                          toast.error(err.message || 'Failed to update company theme');
                        } finally {
                          setUpdatingTheme(false);
                        }
                      }}
                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex items-center space-x-2.5 ${
                        isSelected
                          ? 'border-slate-900 ring-2 ring-slate-900/10 bg-white shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white/70'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center shadow-xs"
                        style={{ backgroundColor: theme.colorHex }}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-slate-900 truncate">
                          {theme.name}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom Color Palette Picker */}
              <div className="pt-2 border-t border-slate-200/60 mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center space-x-2">
                  <div className="relative">
                    <input
                      type="color"
                      value={customHex}
                      onChange={(e) => setCustomHex(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white shadow-2xs"
                      title="Select custom color from palette"
                    />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-800">
                      Pick custom color from palette
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      HEX: {customHex.toUpperCase()}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={updatingTheme}
                  onClick={async () => {
                    setSelectedTheme(customHex);
                    setUpdatingTheme(true);
                    try {
                      await updateCompanyTheme(customHex);
                      toast.success(`Custom brand color (${customHex.toUpperCase()}) applied to all employees!`);
                    } catch (err: any) {
                      toast.error(err.message || 'Failed to apply custom color');
                    } finally {
                      setUpdatingTheme(false);
                    }
                  }}
                  className="crm-btn-ghost text-xs self-start sm:self-auto flex items-center space-x-1.5 border border-slate-200 bg-white"
                >
                  <Palette className="w-3.5 h-3.5" style={{ color: customHex }} />
                  <span>Apply custom color</span>
                </button>
              </div>
            </div>
          )}

          {/* Change Password Toggle */}
          <div className="pt-2 border-t border-slate-200/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Lock className="w-4 h-4 text-slate-500" />
                <span className="text-xs font-semibold text-slate-800">Change password</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChangePassword(!changePassword);
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                className="text-xs text-slate-600 hover:text-slate-900 font-medium underline cursor-pointer"
              >
                {changePassword ? 'Cancel password change' : 'Update password'}
              </button>
            </div>

            {changePassword && (
              <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-3 animate-in fade-in duration-150">
                <div>
                  <label className="crm-label">
                    Current password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPassword ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      required={changePassword}
                      className="crm-control pr-9 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="crm-label">
                      New password (min 6 chars) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password"
                        required={changePassword}
                        className="crm-control pr-9 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="crm-label">
                      Confirm new password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm password"
                        required={changePassword}
                        className="crm-control pr-9 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        title={showConfirmPassword ? 'Hide password' : 'Show password'}
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Submit Buttons */}
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-200/60">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="crm-btn-ghost text-xs"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="crm-btn-primary text-xs flex items-center space-x-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving profile...' : 'Save changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
