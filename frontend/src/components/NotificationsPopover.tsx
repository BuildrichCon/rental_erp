import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Bell,
  AlertTriangle,
  Clock,
  Calendar,
  CheckCircle2,
  X,
  RefreshCw,
  FileText,
  Truck,
  ArrowRight,
  ShieldAlert,
  CreditCard,
  UserCheck,
  CheckCheck,
} from 'lucide-react';

export interface NotificationItem {
  id: string;
  type:
    | 'MISSED_DEADLINE'
    | 'OVERDUE_PAYMENT'
    | 'MISSED_FOLLOWUP'
    | 'PENDING_DISPATCH'
    | 'MISSING_STAMP'
    | 'KYC_PENDING'
    | 'PENDING_ACTION';
  category: 'PAYMENT' | 'RECOVERY' | 'LEAD' | 'DISPATCH' | 'CHALLAN' | 'ACCOUNTS' | 'DOCUMENTS';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  overdueText: string;
  deadline?: string | null;
  link: string;
  actionLabel: string;
  createdAt: string;
}

export const NotificationsPopover: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'ALL' | 'CRITICAL' | 'PENDING'>('ALL');
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('erp_read_notifications');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const popoverRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await apiRequest('/dashboard/notifications');
      if (res.success && res.notifications) {
        setNotifications(res.notifications);
      }
    } catch (err) {
      console.error('Failed to fetch real-time notifications', err);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    // Receive live updates directly from FollowUpAlertManager's single poller (no duplicate setInterval!)
    const onData = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (Array.isArray(detail)) {
        setNotifications(detail);
      }
    };
    const onRefresh = () => fetchNotifications();
    window.addEventListener('buildrich_notifications_data', onData);
    window.addEventListener('buildrich_refresh_alerts', onRefresh);
    return () => {
      window.removeEventListener('buildrich_notifications_data', onData);
      window.removeEventListener('buildrich_refresh_alerts', onRefresh);
    };
  }, [user?.currentCompany?.id, user?.role]);

  // Click outside to close popover
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const toggleOpen = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState) {
      fetchNotifications(true);
    }
  };

  const markAllAsRead = () => {
    const allIds = new Set(notifications.map((n) => n.id));
    setReadIds(allIds);
    try {
      localStorage.setItem('erp_read_notifications', JSON.stringify(Array.from(allIds)));
    } catch (e) {
      console.error(e);
    }
  };

  const markOneAsRead = (id: string) => {
    setReadIds((prev) => {
      const updated = new Set(prev).add(id);
      try {
        localStorage.setItem('erp_read_notifications', JSON.stringify(Array.from(updated)));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  const handleActionClick = (item: NotificationItem) => {
    markOneAsRead(item.id);
    setIsOpen(false);
    navigate(item.link);
  };

  // Filter based on active tab
  const unreadNotifications = notifications.filter((n) => !readIds.has(n.id));
  const criticalCount = unreadNotifications.filter((n) => n.severity === 'critical').length;
  const unreadCount = unreadNotifications.length;

  const filteredNotifications = notifications.filter((n) => {
    if (activeTab === 'CRITICAL') return n.severity === 'critical';
    if (activeTab === 'PENDING') return n.severity === 'warning' || n.severity === 'info';
    return true;
  });

  const getNotificationIcon = (item: NotificationItem) => {
    switch (item.category) {
      case 'RECOVERY':
      case 'PAYMENT':
        return <AlertTriangle className="w-4 h-4 text-rose-600" />;
      case 'DISPATCH':
      case 'CHALLAN':
        return <Truck className="w-4 h-4 text-blue-600" />;
      case 'LEAD':
        return <Clock className="w-4 h-4 text-amber-600" />;
      case 'ACCOUNTS':
        return <CreditCard className="w-4 h-4 text-indigo-600" />;
      case 'DOCUMENTS':
        return <ShieldAlert className="w-4 h-4 text-purple-600" />;
      default:
        return <FileText className="w-4 h-4 text-slate-600" />;
    }
  };

  const getSeverityBadgeClass = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-rose-100 text-rose-800 border-rose-300 font-bold';
      case 'warning':
        return 'bg-amber-100 text-amber-800 border-amber-300 font-semibold';
      default:
        return 'bg-blue-50 text-blue-700 border-blue-200';
    }
  };

  return (
    <div className="relative" ref={popoverRef}>
      {/* Navbar Notification Bell Trigger */}
      <button
        type="button"
        onClick={toggleOpen}
        className={`relative p-2 rounded-xl border transition-all cursor-pointer ${
          isOpen
            ? 'bg-blue-50 border-blue-300 text-blue-700 shadow-xs'
            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
        }`}
        aria-label="System Notifications & Missed Deadlines"
        title={
          unreadCount > 0
            ? `${unreadCount} alerts (${criticalCount} missed deadlines)`
            : 'No pending alerts'
        }
      >
        <Bell className={`w-4 h-4 ${criticalCount > 0 ? 'animate-bounce text-rose-600' : ''}`} />

        {/* Dynamic Badge */}
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 flex items-center justify-center text-[10px] font-black rounded-full text-white shadow-sm border-2 border-white ${
              criticalCount > 0 ? 'bg-rose-600 animate-pulse' : 'bg-blue-600'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Card */}
      {isOpen && (
        <div className="absolute right-0 mt-2.5 w-[380px] sm:w-[440px] max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 flex flex-col overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Header */}
          <div className="p-4 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div
                className={`p-2 rounded-xl ${
                  criticalCount > 0
                    ? 'bg-rose-100 text-rose-700 border border-rose-200'
                    : 'bg-blue-100 text-blue-700 border border-blue-200'
                }`}
              >
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="font-extrabold text-sm text-slate-900 tracking-tight">
                    Notifications & Deadlines
                  </h3>
                  {criticalCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white shadow-2xs">
                      {criticalCount} Critical
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Real-time operational alerts & missed work tracking
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={() => fetchNotifications(true)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                title="Refresh alerts"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Tabs & Quick Actions Bar */}
          <div className="px-4 py-2 border-b border-slate-100 bg-white flex items-center justify-between text-xs">
            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={() => setActiveTab('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  activeTab === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('CRITICAL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center space-x-1 ${
                  activeTab === 'CRITICAL'
                    ? 'bg-rose-600 text-white'
                    : 'text-rose-700 hover:bg-rose-50'
                }`}
              >
                <span>Missed Deadlines</span>
                {criticalCount > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping ml-0.5"></span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('PENDING')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  activeTab === 'PENDING'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Pending
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center space-x-1 transition-colors"
                title="Mark all notifications as read"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark Read</span>
              </button>
            )}
          </div>

          {/* Notification List Scroll Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2 space-y-1">
            {loading ? (
              <div className="py-12 text-center text-slate-400 space-y-2">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto text-blue-600" />
                <p className="text-xs">Checking operational tasks & missed deadlines...</p>
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-200 shadow-2xs">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="font-bold text-xs text-slate-800">All Tasks Up to Date!</div>
                <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                  No missed deadlines or pending action items in this category. System workflow is running smoothly.
                </p>
              </div>
            ) : (
              filteredNotifications.map((item) => {
                const isRead = readIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl transition-all border ${
                      isRead
                        ? 'bg-white/60 border-transparent hover:bg-slate-50'
                        : item.severity === 'critical'
                        ? 'bg-rose-50/40 border-rose-200/80 hover:bg-rose-50/70 shadow-2xs'
                        : 'bg-amber-50/30 border-amber-200/70 hover:bg-amber-50/60 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-start space-x-2.5">
                      {/* Icon */}
                      <div
                        className={`p-2 rounded-xl shrink-0 mt-0.5 border ${
                          item.severity === 'critical'
                            ? 'bg-rose-100/80 border-rose-200'
                            : item.severity === 'warning'
                            ? 'bg-amber-100/80 border-amber-200'
                            : 'bg-blue-100/80 border-blue-200'
                        }`}
                      >
                        {getNotificationIcon(item)}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="font-bold text-xs text-slate-900 truncate">
                            {item.title}
                          </h4>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] border whitespace-nowrap ${getSeverityBadgeClass(
                              item.severity
                            )}`}
                          >
                            {item.overdueText}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {item.message}
                        </p>

                        <div className="flex items-center justify-between pt-1 text-[10px]">
                          <span className="text-slate-400 font-medium">
                            {new Date(item.createdAt).toLocaleDateString('en-GB', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleActionClick(item)}
                            className="inline-flex items-center space-x-1 font-bold text-blue-700 hover:text-blue-900 transition-colors"
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 px-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>SOP Workflow Monitoring &bull; Live</span>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/invoices');
              }}
              className="text-blue-600 hover:text-blue-800 font-bold"
            >
              Open Daily Invoices Queue &rarr;
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
