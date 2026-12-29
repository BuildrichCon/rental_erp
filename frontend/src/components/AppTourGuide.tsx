import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X, Compass, ArrowUpRight } from 'lucide-react';

export interface TourStep {
  id: string;
  title: string;
  description: string;
  tip: string;
  route?: string;
  selector?: string;
  roles: string[];
}

const ALL_TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Buildrich ERP',
    description:
      'This quick tour walks you through every section available for your role — from capturing leads to dispatches, returns, shortfall billing, and accounts.',
    tip: 'Use arrow keys to move between steps, or press Escape / Skip tour anytime.',
    route: '/dashboard',
    selector: 'a[href="/dashboard"]',
    roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'],
  },
  {
    id: 'quick-create',
    title: 'Create new records fast',
    description:
      'Use Create new from any screen to jump straight into a new lead, quotation, delivery challan, inward return, or payment receipt.',
    tip: 'You can also switch active company workspaces right below this button.',
    selector: 'button[aria-label="Create new record"]',
    roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'],
  },
  {
    id: 'leads',
    title: 'Leads & Inquiries',
    description:
      'Capture customer inquiries with site vs. billing addresses, GSTIN or compulsory PAN for unregistered clients, and requested scaffolding materials.',
    tip: 'Material edits on a lead sync to its linked deal until the deal is dispatched or invoiced.',
    route: '/leads',
    selector: 'a[href="/leads"]',
    roles: ['ADMIN', 'RENTAL_LEAD'],
  },
  {
    id: 'quotations',
    title: 'Rate Quotations',
    description:
      'Build commercial proposals with itemized monthly/daily rates, share public links over WhatsApp or email, and convert accepted quotes into rental deals.',
    tip: 'Accepted quotations preserve all agreed rates automatically inside the new deal.',
    route: '/quotations',
    selector: 'a[href="/quotations"]',
    roles: ['ADMIN', 'RENTAL_LEAD'],
  },
  {
    id: 'company-accounts',
    title: 'Company Accounts',
    description:
      'Central ledger for each client showing active rentals, delivery challans, inward returns, documents, shortfall bills, and payment balances.',
    tip: 'Supports CSV/Excel legacy bulk imports and cascading DC edits across deals and invoices.',
    route: '/company-accounts',
    selector: 'a[href="/company-accounts"]',
    roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'],
  },
  {
    id: 'customers',
    title: 'Customers & KYC',
    description:
      'Upload, verify, or re-upload mandatory KYC documents (GST, PAN, Aadhaar, signatory ID) and schedule follow-up reminders for pending items.',
    tip: 'Deals stay blocked from approval until mandatory KYC documents are verified.',
    route: '/customers',
    selector: 'a[href="/customers"]',
    roles: ['ADMIN', 'RENTAL_LEAD'],
  },
  {
    id: 'deals',
    title: 'Rental Deals',
    description:
      'Manage the full deal lifecycle: confirm deals, attach Work Orders, set an optional third-party Consignee (Ship to), and hand over to Store and Accounts.',
    tip: 'Leaving Ship to blank automatically falls back to the lead / client details on DCs and invoices.',
    route: '/deals',
    selector: 'a[href="/deals"]',
    roles: ['ADMIN', 'RENTAL_LEAD', 'STORE', 'ACCOUNTS'],
  },
  {
    id: 'inventory',
    title: 'Stock & Inventory',
    description:
      'Track company-owned vs. supplier stock in real time, create Composite items (scaffolding sets/kits), and audit stock movement reconciliation.',
    tip: 'Composite sets calculate max buildable quantity and summed rates from live yard stock.',
    route: '/inventory',
    selector: 'a[href="/inventory"]',
    roles: ['ADMIN', 'STORE', 'RENTAL_LEAD'],
  },
  {
    id: 'suppliers',
    title: 'Suppliers (Rule B)',
    description:
      'Track sub-rented supplier material separately from company-owned yard stock, including allocations at yard and customer sites.',
    tip: 'Rule B keeps supplier-owned balances strictly isolated in stock counts and ledgers.',
    route: '/suppliers',
    selector: 'a[href="/suppliers"]',
    roles: ['ADMIN', 'STORE'],
  },
  {
    id: 'delivery-challans',
    title: 'Delivery Challans',
    description:
      'Dispatch scaffolding with vehicle/driver details, print full-page A4 returnable challans, upload signed & stamped copies, and bulk import legacy DCs.',
    tip: 'Duplicate DC numbers are blocked automatically and stamped copies unlock Accounts handover.',
    route: '/delivery-challans',
    selector: 'a[href="/delivery-challans"]',
    roles: ['ADMIN', 'STORE'],
  },
  {
    id: 'inward-challans',
    title: 'Inward Challans & Balance Stock',
    description:
      'Record material returns, inspect bent/damaged/balance quantities, and manage yard recovery (Restore to stock, Move to repair, or Scrap write-off).',
    tip: 'The Centralized balance stock tab links every damaged or missing item back to its client and deal.',
    route: '/inward-challans',
    selector: 'a[href="/inward-challans"]',
    roles: ['ADMIN', 'STORE'],
  },
  {
    id: 'shortfall',
    title: 'Shortfall',
    description:
      'View balance/shortfall stock strictly after an inward challan records missingQty > 0, bulk import shortfall sheets, and bill via Proforma or Final Tax Invoice.',
    tip: 'Active rentals with no inward challan balance never appear in Shortfall.',
    route: '/shortfall',
    selector: 'a[href="/shortfall"]',
    roles: ['ADMIN', 'ACCOUNTS', 'STORE', 'RENTAL_LEAD'],
  },
  {
    id: 'invoices',
    title: 'Billing & Invoices',
    description:
      'Generate monthly draft bills or Combined Site Invoices, review DC Challan No., UTC Period dates, and Days, then approve, print A4, or share.',
    tip: 'Multi-DC deals group cleanly by site so each site receives one combined invoice.',
    route: '/invoices',
    selector: 'a[href="/invoices"]',
    roles: ['ADMIN', 'ACCOUNTS'],
  },
  {
    id: 'payments',
    title: 'Payment Receipts',
    description:
      'Record NEFT, RTGS, IMPS, UPI, Cheque, and Cash receipts, allocate them against invoices, and track overdue recovery follow-ups.',
    tip: 'Allocated payments immediately update invoice outstanding amounts and shortfall paid status.',
    route: '/payments',
    selector: 'a[href="/payments"]',
    roles: ['ADMIN', 'ACCOUNTS'],
  },
  {
    id: 'ca-ledger',
    title: 'CA Ledger Book',
    description:
      'View audit-ready debit/credit statements with running balances, GST liability summaries, CSV/Excel exports, and full-page print statements.',
    tip: 'Printed statements always include all filtered rows, even when screen view is paginated.',
    route: '/ca-ledger',
    selector: 'a[href="/ca-ledger"]',
    roles: ['ADMIN', 'ACCOUNTS'],
  },
  {
    id: 'admin-settings',
    title: 'Admin Settings & Audit Trail',
    description:
      'Configure user roles, Terms & Conditions, document Template Designer, automatic Document Serial Numbers, and review the immutable System Audit Trail.',
    tip: 'You can replay this tour anytime using the Tour button in the top bar.',
    route: '/template-settings',
    selector: 'a[href="/template-settings"]',
    roles: ['ADMIN'],
  },
];

interface AppTourGuideProps {
  isOpen: boolean;
  role?: string;
  onComplete: () => void;
  onSkip: () => void;
}

export const AppTourGuide: React.FC<AppTourGuideProps> = ({
  isOpen,
  role,
  onComplete,
  onSkip,
}) => {
  const navigate = useNavigate();
  const steps = useMemo(
    () =>
      ALL_TOUR_STEPS.filter((step) =>
        role ? step.roles.includes(role) : true
      ),
    [role]
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const currentStep = steps[stepIndex];

  useEffect(() => {
    if (!isOpen || !currentStep) {
      setTargetRect(null);
      return;
    }

    const updateHighlight = () => {
      if (!currentStep.selector) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(currentStep.selector) as HTMLElement | null;
      if (!el) {
        setTargetRect(null);
        return;
      }
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        setTargetRect(null);
        return;
      }
      setTargetRect(rect);
    };

    updateHighlight();
    const timer = window.setTimeout(updateHighlight, 180);
    window.addEventListener('resize', updateHighlight);
    window.addEventListener('scroll', updateHighlight, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', updateHighlight);
      window.removeEventListener('scroll', updateHighlight, true);
    };
  }, [isOpen, currentStep]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIndex < steps.length - 1) {
          const nextStep = steps[stepIndex + 1];
          setStepIndex(stepIndex + 1);
          if (nextStep?.route) navigate(nextStep.route);
        } else {
          onComplete();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIndex > 0) {
          const prevStep = steps[stepIndex - 1];
          setStepIndex(stepIndex - 1);
          if (prevStep?.route) navigate(prevStep.route);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stepIndex, steps, navigate, onComplete, onSkip]);

  if (!isOpen || !currentStep) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const progressPct = ((stepIndex + 1) / steps.length) * 100;

  const handleNext = () => {
    if (isLast) {
      onComplete();
      return;
    }
    const nextStep = steps[stepIndex + 1];
    setStepIndex(stepIndex + 1);
    if (nextStep?.route) {
      navigate(nextStep.route);
    }
  };

  const handleBack = () => {
    if (isFirst) return;
    const prevStep = steps[stepIndex - 1];
    setStepIndex(stepIndex - 1);
    if (prevStep?.route) {
      navigate(prevStep.route);
    }
  };

  // Place card beside the sidebar highlight on desktop, or cleanly anchored bottom-right
  const cardStyle: React.CSSProperties =
    targetRect && window.innerWidth >= 1024
      ? {
          top: Math.min(Math.max(16, targetRect.top - 12), window.innerHeight - 290),
          left: Math.min(targetRect.right + 16, window.innerWidth - 400),
        }
      : {
          bottom: 20,
          right: 20,
        };

  return (
    <div className="fixed inset-0 z-[90] pointer-events-none no-print" role="dialog" aria-modal="false" aria-label="App tour guide">
      {/* Highlight cutout ring around active sidebar item */}
      {targetRect && (
        <div
          className="fixed rounded-lg border-2 border-slate-900 bg-slate-900/5 shadow-[0_0_0_9999px_rgba(15,23,42,0.28)] transition-[top,left,width,height] duration-200 pointer-events-none"
          style={{
            top: targetRect.top - 3,
            left: targetRect.left - 3,
            width: targetRect.width + 6,
            height: targetRect.height + 6,
          }}
        />
      )}

      {/* Subtle backdrop when no sidebar element is highlighted (e.g. mobile or first view) */}
      {!targetRect && (
        <div className="fixed inset-0 bg-slate-900/25 pointer-events-auto" onClick={onSkip} />
      )}

      {/* Tour Card */}
      <div
        className="fixed w-[calc(100vw-32px)] max-w-[380px] rounded-xl border border-slate-200 bg-white shadow-2xl pointer-events-auto overflow-hidden transition-[top,left] duration-200"
        style={cardStyle}
      >
        {/* Top progress bar */}
        <div className="h-1 w-full bg-slate-100">
          <div
            className="h-full bg-slate-900 transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4 space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                  Step {stepIndex + 1} of {steps.length}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {currentStep.title}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Skip tour"
              title="Skip tour (Esc)"
              className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <p className="text-xs leading-relaxed text-slate-600">
            {currentStep.description}
          </p>

          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] leading-snug text-slate-600">
            {currentStep.tip}
          </div>

          {/* Footer controls */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onSkip}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 px-2 py-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Skip tour
            </button>

            <div className="flex items-center gap-1.5">
              {currentStep.route && (
                <button
                  type="button"
                  onClick={() => navigate(currentStep.route!)}
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                  title="Open this page"
                >
                  <span>Open</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                disabled={isFirst}
                onClick={handleBack}
                className="inline-flex items-center gap-0.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-0.5 h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>{isLast ? 'Finish tour' : 'Next'}</span>
                {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
