import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Building2,
  ShieldCheck,
  Truck,
  FileText,
  CreditCard,
  Layers,
  ArrowRight,
  CheckCircle2,
  TrendingUp,
  Warehouse,
  Phone,
  Mail,
  MapPin,
  Clock,
  Sparkles,
  Smartphone,
  Check,
  ChevronRight,
  ExternalLink,
  Shield,
  FileCheck2,
} from 'lucide-react';

export const HomePage: React.FC = () => {
  const { user } = useAuth();

  const workflowSteps = [
    {
      num: '01',
      title: 'Inquiry & Leads',
      dept: 'Sales & Rental Lead',
      desc: 'Capture contractor site inquiries, required scaffolding items, and expected rental tenure.',
      badge: 'Step 1: Initiation',
    },
    {
      num: '02',
      title: 'Commercial Quotation',
      dept: 'Sales & Rental Lead',
      desc: 'Generate formal proposals with month/day rates, GST breakdowns, and one-click WhatsApp sharing.',
      badge: 'Step 2: Pricing',
    },
    {
      num: '03',
      title: 'KYC & Deal Approval',
      dept: 'Commercial & Legal',
      desc: 'Statutory verification (Rule D: GST, PAN, Shop Act, Deed) + conditional rent agreements and security deposits.',
      badge: 'Step 3: Verification',
    },
    {
      num: '04',
      title: 'Dispatch & Delivery Challan',
      dept: 'Store & Yard Operations',
      desc: 'Verify physical stock availability, auto-balance Rule B suppliers, and issue official gate delivery challans.',
      badge: 'Step 4: Dispatch',
    },
    {
      num: '05',
      title: 'Progressive Billing & Returns',
      dept: 'Finance & Accounts',
      desc: 'Advance 1-month invoice, month-end pro-rata stubs, followed by regular calendar month invoicing + gate inward receipts.',
      badge: 'Step 5: Settlement',
    },
  ];

  const coreModules = [
    {
      icon: Layers,
      title: 'Scaffolding Inventory & Rule B',
      desc: 'Unified yard management with live status breakdown: In Yard, Rented on Site, Transit, and Quarantine (bent/damaged) stock.',
      highlights: ['Serial tracking & H-Frame items', 'Third-party Rule B supplier pooling', 'Quarantine repair logs'],
    },
    {
      icon: ShieldCheck,
      title: 'Customer KYC & Rule D Compliance',
      desc: 'Constitution-aware statutory document verification for Proprietorships, Partnerships, and Private Limited construction firms.',
      highlights: ['Automated GST & PAN validation', 'Commercial agreement repo', 'Downloadable audit dossiers'],
    },
    {
      icon: Truck,
      title: 'Delivery & Inward Return Challans',
      desc: 'Digital gate passes with driver signatures, vehicle numbers, returnable stamps, and public WhatsApp verification links.',
      highlights: ['Auto yard deduction on dispatch', 'Return discrepancy & damage claims', 'Signatory acknowledgment modal'],
    },
    {
      icon: FileText,
      title: 'Progressive GST Tax Invoicing',
      desc: 'Built specifically for scaffolding hire: 1st cycle advance month, 2nd cycle month-end stub, and monthly recurring billing.',
      highlights: ['Automated 18% GST (CGST/SGST/IGST)', 'Printable A4 tax invoices', 'Distribution status tracking'],
    },
    {
      icon: CreditCard,
      title: 'Payments & Live Bank Ledger',
      desc: 'Real-time reconciliation of client bank transfers (NEFT/RTGS/IMPS/UPI) allocated directly to open tax invoices.',
      highlights: ['Security deposit UTR matching', 'Security Cheque & PDC tracker', 'Overdue recovery call logs'],
    },
    {
      icon: Smartphone,
      title: 'Mobile-Optimized ERP',
      desc: 'Clean, touch-friendly UI for site supervisors, truck drivers, storekeepers, and executives on any phone or tablet.',
      highlights: ['Touch-scrollable A4 sheets', 'Slide-out mobile navigation', 'Fast responsive load times'],
    },
  ];

  const standardEquipments = [
    { name: 'Cuplock Standard (Vertical)', sizes: '3.0m, 2.5m, 2.0m, 1.5m, 1.0m', hsn: '73084000' },
    { name: 'Cuplock Ledger (Horizontal)', sizes: '2.5m, 2.0m, 1.5m, 1.2m, 1.0m', hsn: '73084000' },
    { name: 'H-Frame Scaffolding', sizes: '2.0m x 1.2m, 1.5m x 1.2m', hsn: '73084000' },
    { name: 'Base Jack / U-Head Jack', sizes: '350mm, 450mm, 600mm Solid/Hollow', hsn: '73084000' },
    { name: 'Scaffolding Steel Walkway Planks', sizes: '2.5m x 300mm (Anti-skid perforated)', hsn: '73084000' },
    { name: 'Swivel & Fixed Couplers / Clamps', sizes: 'Drop Forged & Pressed Steel (40/50mm)', hsn: '73084000' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-slate-900 selection:text-white">
      {/* 1. TOP NAVBAR */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black text-lg tracking-wider shadow-sm">
              BS
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-slate-900 text-base tracking-tight">
                  BUILDRICH SCAFFOLDING
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  ERP 2.0
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Rental ERP, Commercial Contracts & Yard Operations
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <Link
              to="/projects"
              className="text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Projects
            </Link>

            <a
              href="tel:+919284924724"
              className="hidden md:inline-flex items-center space-x-1.5 text-xs text-slate-600 hover:text-slate-900 font-medium px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-slate-500" />
              <span>+91 92849 24724</span>
            </a>

            {user ? (
              <Link
                to="/dashboard"
                className="crm-btn-primary bg-slate-900 text-white hover:bg-slate-800 text-xs flex items-center space-x-1.5"
              >
                <span>Go to Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <Link
                to="/login"
                className="crm-btn-primary bg-slate-900 text-white hover:bg-slate-800 text-xs flex items-center space-x-1.5"
              >
                <span>Sign in to ERP</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* 2. HERO SECTION */}
      <section className="relative overflow-hidden pt-12 pb-16 lg:pt-20 lg:pb-24 border-b border-slate-200 bg-gradient-to-b from-white via-slate-50/50 to-slate-100/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold mb-6">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Full-Lifecycle Scaffolding Rental ERP Platform</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-slate-900 tracking-tight leading-[1.15]">
              Intelligent Scaffolding Rental & Yard Operations
            </h1>

            <p className="mt-5 text-sm sm:text-base lg:text-lg text-slate-600 leading-relaxed">
              Engineered specifically for heavy staging, cuplock staging, and shuttering rental businesses. 
              Manage client inquiries, rate quotations, Rule D compliance KYC, gate delivery challans, and progressive cycle GST tax invoicing with zero reconciliation errors.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              {user ? (
                <Link
                  to="/dashboard"
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 text-white font-bold text-sm shadow-md hover:bg-slate-800 transition-all flex items-center justify-center space-x-2"
                >
                  <span>Open Executive Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 text-white font-bold text-sm shadow-md hover:bg-slate-800 transition-all flex items-center justify-center space-x-2"
                >
                  <span>Access Staff Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}

              <a
                href="#workflow"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white text-slate-700 font-semibold text-sm border border-slate-300 hover:bg-slate-50 transition-all flex items-center justify-center space-x-2 shadow-xs"
              >
                <span>Explore End-to-End Workflow</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </a>
            </div>

            {/* Quick Metrics */}
            <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto pt-8 border-t border-slate-200">
              <div className="text-left bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                <div className="text-2xl font-black font-mono text-slate-900">100%</div>
                <div className="text-xs text-slate-500 font-medium mt-0.5">GST & Rule D Compliance</div>
              </div>
              <div className="text-left bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                <div className="text-2xl font-black font-mono text-slate-900">3-Stage</div>
                <div className="text-xs text-slate-500 font-medium mt-0.5">Progressive Billing Cycle</div>
              </div>
              <div className="text-left bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                <div className="text-2xl font-black font-mono text-slate-900">Rule B</div>
                <div className="text-xs text-slate-500 font-medium mt-0.5">Supplier Stock Pooling</div>
              </div>
              <div className="text-left bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                <div className="text-2xl font-black font-mono text-slate-900">Live</div>
                <div className="text-xs text-slate-500 font-medium mt-0.5">Bank Ledger & UTR Matching</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. WORKFLOW PROCESS PIPELINE */}
      <section id="workflow" className="py-16 lg:py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center mb-12">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              Standard Operating Procedure
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mt-2">
              From Inquiry to Settlement in 5 Steps
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-2">
              Every rental deal follows a strict multi-department operational chain to prevent unrecorded material dispatch or billing gaps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {workflowSteps.map((step) => (
              <div
                key={step.num}
                className="relative bg-slate-50/80 rounded-2xl p-5 border border-slate-200 flex flex-col justify-between hover:border-slate-300 transition-all hover:shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-2xl font-black font-mono text-slate-900">
                      {step.num}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200">
                      {step.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                    {step.title}
                  </h3>
                  <div className="text-[10px] font-bold text-slate-500 mt-0.5">
                    {step.dept}
                  </div>
                  <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. CORE MODULES & FEATURES */}
      <section className="py-16 lg:py-20 bg-slate-50/70 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center mb-12">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              ERP Capabilities
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mt-2">
              Built for Ground-Reality Scaffolding Logistics
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-2">
              Eliminate loose paperwork, missing ledger entries, and confusion between site and accounts.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {coreModules.map((mod, idx) => {
              const Icon = mod.icon;
              return (
                <div
                  key={idx}
                  className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center mb-4">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 tracking-tight mb-2">
                      {mod.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      {mod.desc}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-slate-100 space-y-1.5">
                    {mod.highlights.map((h, hIdx) => (
                      <div key={hIdx} className="flex items-center space-x-2 text-xs text-slate-700">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. STANDARD INVENTORY / MATERIALS CATALOG */}
      <section className="py-16 lg:py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center mb-12">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              Master Stock
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mt-2">
              Supported Scaffolding Materials & HSN Classifications
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-2">
              Standardized scaffolding components calibrated for monthly rate quotations and weight metrics.
            </p>
          </div>

          <div className="crm-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="p-3.5">Material Description</th>
                  <th className="p-3.5">Common Standard Sizes</th>
                  <th className="p-3.5">HSN Code</th>
                  <th className="p-3.5 text-right">Applicable GST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {standardEquipments.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-bold text-slate-900 flex items-center space-x-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-900"></span>
                      <span>{item.name}</span>
                    </td>
                    <td className="p-3.5 font-mono text-slate-600">{item.sizes}</td>
                    <td className="p-3.5 font-mono font-semibold text-slate-800">{item.hsn}</td>
                    <td className="p-3.5 text-right font-bold text-emerald-700">18.0% (Rental Hire)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 6. COMPANY CONTACT & LOCATION BANNER */}
      <section className="py-12 bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center space-x-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-white text-slate-900 flex items-center justify-center font-black text-sm">
                  BS
                </div>
                <span className="font-extrabold text-base tracking-tight">
                  BUILDRICH SCAFFOLDING
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Specialized in rental scaffolding, heavy duty shuttering, cuplock staging, and industrial access systems across Maharashtra and Pan-India.
              </p>
              <div className="mt-3 text-[11px] text-slate-400 font-mono">
                GSTIN: 27BXXPS0749B1Z0 • State: 27 (MH)
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="font-bold uppercase tracking-wider text-white text-[11px] mb-1">
                Office & Yard Address
              </div>
              <div className="flex items-start space-x-2">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  Sr No. 31/5/1, Besides Akemi Business School, Marunji Road, Marunji (Wakad), Tal. Mulshi, Pune - 411057
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Yard Timings: Monday – Saturday (8:00 AM – 7:30 PM)</span>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="font-bold uppercase tracking-wider text-white text-[11px] mb-1">
                Direct Inquiries & Bookings
              </div>
              <div className="flex items-center space-x-2">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                <span>+91 92849 24724 / +91 87881 88985</span>
              </div>
              <div className="flex items-center space-x-2">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span>rental@buildrich.in / admin@buildrich.in</span>
              </div>
              <div className="pt-2">
                <Link
                  to="/login"
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium text-xs transition-colors"
                >
                  <span>Staff Sign In</span>
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FOOTER */}
      <footer className="bg-slate-950 py-6 text-center text-xs text-slate-500 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4">
          <p>© {new Date().getFullYear()} Buildrich Scaffolding. All rights reserved. Enterprise Rental Management System.</p>
        </div>
      </footer>
    </div>
  );
};
