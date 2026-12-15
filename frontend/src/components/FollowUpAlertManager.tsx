import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BellRing, X, Phone, Calendar, ArrowRight, Volume2, Upload, Check } from 'lucide-react';

interface DueAlert {
  id: string;
  type: 'LEAD' | 'BILLING' | 'DOCUMENT';
  title: string;
  subtitle: string;
  note: string;
  dueDate: string;
  phone?: string;
  route: string;
  followUpId?: string;
  customerId?: string;
  documentType?: string;
}

/** Play a clean two-tone notification chime using Web Audio API */
function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    };

    playTone(587.33, 0, 0.18); // D5
    playTone(880.0, 0.16, 0.28); // A5
  } catch {
    // Ignore autoplay restrictions if user hasn't interacted yet
  }
}

export const FollowUpAlertManager: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [alerts, setAlerts] = useState<DueAlert[]>([]);
  const playedIdsRef = useRef<Set<string>>(new Set());

  const getDismissedIds = (): Set<string> => {
    try {
      const raw = sessionStorage.getItem('buildrich_dismissed_followup_alerts');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  };

  const dismissAlert = (id: string) => {
    const dismissed = getDismissedIds();
    dismissed.add(id);
    sessionStorage.setItem('buildrich_dismissed_followup_alerts', JSON.stringify([...dismissed]));
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const checkDueFollowUps = async () => {
    if (!user || document.visibilityState === 'hidden') return;
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const dismissed = getDismissedIds();
    const found: DueAlert[] = [];

    // 1. Check Lead Follow-ups (for ADMIN & RENTAL_LEAD)
    if (user.role === 'ADMIN' || user.role === 'RENTAL_LEAD') {
      try {
        const res = await apiRequest('/leads');
        const leads = res.leads || [];
        for (const l of leads) {
          if (l.status === 'WON' || l.status === 'LOST') continue;
          const fDateStr = l.nextFollowUpDate || l.followUpDate;
          if (!fDateStr) continue;
          const fDate = new Date(fDateStr);
          if (fDate <= endOfToday) {
            const id = `lead-${l.id}-${fDateStr}`;
            if (!dismissed.has(id)) {
              found.push({
                id,
                type: 'LEAD',
                title: `Lead Follow-up: ${l.customerName}`,
                subtitle: `${l.leadNumber} • ${l.contactPerson || ''}`,
                note: l.notes || 'Scheduled lead follow-up is due.',
                dueDate: fDate.toLocaleDateString('en-GB'),
                phone: l.contactPhone,
                route: '/leads',
              });
            }
          }
        }
      } catch {
        // Ignore silent polling errors
      }
    }

    // 2. Check Billing / Recovery Follow-ups (for ADMIN & ACCOUNTS)
    if (user.role === 'ADMIN' || user.role === 'ACCOUNTS') {
      try {
        const res = await apiRequest('/recovery');
        const activities = res.activities || res.recoveries || [];
        for (const act of activities) {
          if (act.isCommitmentMet) continue;
          const fDateStr = act.nextFollowUpDate || act.commitmentDate;
          if (!fDateStr) continue;
          const fDate = new Date(fDateStr);
          if (fDate <= endOfToday) {
            const id = `billing-${act.id}-${fDateStr}`;
            if (!dismissed.has(id)) {
              found.push({
                id,
                type: 'BILLING',
                title: `Billing Follow-up: ${act.customer?.legalName || 'Client'}`,
                subtitle: act.invoice?.invoiceNumber ? `Invoice ${act.invoice.invoiceNumber}` : 'Payment Recovery',
                note: act.notes || act.remarks || 'Scheduled payment follow-up is due.',
                dueDate: fDate.toLocaleDateString('en-GB'),
                phone: act.customer?.contactPhone,
                route: '/payments',
              });
            }
          }
        }
      } catch {
        // Ignore silent polling errors
      }
    }

    // 3. Check Pending / Optional Document Follow-ups (for ADMIN, RENTAL_LEAD, ACCOUNTS, STORE)
    try {
      const res = await apiRequest('/documents/follow-ups?due=1');
      const docFollowUps = res.followUps || [];
      for (const df of docFollowUps) {
        const fDate = new Date(df.followUpDate);
        const id = `doc-${df.id}`;
        if (!dismissed.has(id)) {
          found.push({
            id,
            type: 'DOCUMENT',
            title: `Document Pending: ${df.documentLabel}`,
            subtitle: `${df.customerName || 'Client'} ${df.customerCode ? `(${df.customerCode})` : ''}`,
            note: df.notes || `Scheduled follow-up for pending optional/statutory document (${df.documentLabel}).`,
            dueDate: fDate.toLocaleDateString('en-GB'),
            phone: df.customerPhone,
            route: '/customers',
            followUpId: df.id,
            customerId: df.customerId,
            documentType: df.documentType,
          });
        }
      }
    } catch {
      // Ignore silent polling errors
    }

    // Play chime if any brand-new due alert appeared
    const hasNew = found.some((a) => !playedIdsRef.current.has(a.id));
    if (hasNew && found.length > 0) {
      playAlertChime();
      found.forEach((a) => playedIdsRef.current.add(a.id));
    }

    setAlerts(found.slice(0, 4)); // Show up to 4 stacked bottom-right alerts
  };

  useEffect(() => {
    checkDueFollowUps();
    const timer = setInterval(checkDueFollowUps, 60000);
    const onRefresh = () => checkDueFollowUps();
    window.addEventListener('buildrich_refresh_alerts', onRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('buildrich_refresh_alerts', onRefresh);
    };
  }, [user?.id, user?.role]);

  if (alerts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[9998] flex flex-col space-y-2.5 max-w-sm w-full px-3 pointer-events-none no-print">
      {alerts.map((alert) => (
        <div
          key={alert.id}
          className="pointer-events-auto bg-white rounded-xl border border-slate-200 border-l-4 border-l-amber-500 shadow-xl p-3.5 text-xs animate-in slide-in-from-right duration-200"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center space-x-1.5">
              <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                  alert.type === 'LEAD'
                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                    : alert.type === 'DOCUMENT'
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {alert.type === 'LEAD'
                  ? 'Lead Follow-up'
                  : alert.type === 'DOCUMENT'
                  ? 'Document Follow-up'
                  : 'Billing Follow-up'}
              </span>
              <button
                type="button"
                onClick={playAlertChime}
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                title="Replay alert sound"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => dismissAlert(alert.id)}
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-1.5 font-bold text-slate-900">{alert.title}</div>
          <div className="text-[11px] text-slate-500">{alert.subtitle}</div>

          <div className="mt-2 p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 text-[11px] leading-snug">
            {alert.note}
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px]">
            <div className="flex items-center space-x-3 text-slate-500">
              <span className="inline-flex items-center space-x-1">
                <Calendar className="w-3 h-3" />
                <span>Due: {alert.dueDate}</span>
              </span>
              {alert.phone && (
                <a
                  href={`tel:${alert.phone}`}
                  className="inline-flex items-center space-x-1 text-slate-700 hover:text-slate-900 font-medium"
                >
                  <Phone className="w-3 h-3" />
                  <span>{alert.phone}</span>
                </a>
              )}
            </div>

            <div className="flex items-center space-x-2">
              {alert.type === 'DOCUMENT' && alert.customerId && alert.documentType && (
                <label className="inline-flex items-center space-x-1 font-semibold text-indigo-700 hover:underline cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>Upload</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = async () => {
                        try {
                          await apiRequest('/documents/upload', {
                            method: 'POST',
                            body: JSON.stringify({
                              customerId: alert.customerId,
                              documentType: alert.documentType,
                              originalName: file.name,
                              mimeType: file.type || 'application/pdf',
                              fileSize: file.size,
                              fileKey: reader.result as string,
                            }),
                          });
                          dismissAlert(alert.id);
                          checkDueFollowUps();
                        } catch {
                          // fallback: user can open page
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              )}
              {alert.type === 'DOCUMENT' && alert.followUpId && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiRequest(`/documents/follow-ups/${alert.followUpId}/resolve`, { method: 'PATCH' });
                    } catch {
                      // ignore
                    }
                    dismissAlert(alert.id);
                  }}
                  className="inline-flex items-center space-x-0.5 font-semibold text-emerald-700 hover:underline cursor-pointer"
                  title="Mark follow-up as done"
                >
                  <Check className="w-3 h-3" />
                  <span>Done</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  dismissAlert(alert.id);
                  navigate(alert.route);
                }}
                className="inline-flex items-center space-x-1 font-semibold text-slate-900 hover:underline cursor-pointer"
              >
                <span>Open</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
