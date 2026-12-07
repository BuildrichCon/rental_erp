import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  ArrowRight,
  Building2,
  MapPin,
  Layers,
  CheckCircle2,
  Phone,
  Mail,
  Clock,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';

interface ProjectItem {
  id: string;
  title: string;
  category: 'Commercial' | 'Infrastructure' | 'Industrial' | 'Residential';
  location: string;
  clientType: string;
  duration: string;
  heightSpec: string;
  systemsUsed: string[];
  summary: string;
  status: 'Active Site' | 'Completed';
}

const PROJECTS: ProjectItem[] = [
  {
    id: 'PRJ-01',
    title: 'IT Park Tower B — Slab & Facade Staging',
    category: 'Commercial',
    location: 'Hinjewadi Phase 2, Pune',
    clientType: 'Grade-A Commercial Developer',
    duration: '14 Months',
    heightSpec: '48m Working Height',
    systemsUsed: ['Cuplock Verticals (3.0m)', 'Cuplock Ledgers (1.2m / 1.5m)', 'Adj. U-Head Jacks', 'Walkway Planks'],
    summary: 'Full-perimeter cuplock staging and high-load slab shoring across 12 floors with zero site downtime.',
    status: 'Active Site',
  },
  {
    id: 'PRJ-02',
    title: 'Elevated Metro Viaduct Pier Caps',
    category: 'Infrastructure',
    location: 'Wakad – Balewadi Corridor, Pune',
    clientType: 'EPC Infrastructure Contractor',
    duration: '18 Months',
    heightSpec: '22m Heavy Shoring',
    systemsUsed: ['Heavy Duty Cuplock', 'I-Beams (1.5m)', 'Base Jacks (600mm)', 'Swivel Couplers'],
    summary: 'High-capacity load-bearing staging for concrete pier cap casting and girder alignment.',
    status: 'Active Site',
  },
  {
    id: 'PRJ-03',
    title: 'Automotive Assembly Plant Roof Truss',
    category: 'Industrial',
    location: 'Chakan MIDC Phase II, Pune',
    clientType: 'Tier-1 Manufacturing Facility',
    duration: '6 Months',
    heightSpec: '16m Mobile & Fixed Access',
    systemsUsed: ['Aluminum Trolley (12m WH)', 'H-Frame (2m x 2m)', 'Cross Bracing', 'Castor Wheels'],
    summary: 'Rapid-assembly mobile towers and H-frame bays for MEP ducting, fire-line installation, and roof painting.',
    status: 'Completed',
  },
  {
    id: 'PRJ-04',
    title: 'Twin Residential High-Rise Towers',
    category: 'Residential',
    location: 'Baner – Pashan Link Road, Pune',
    clientType: 'Turnkey Civil Contractor',
    duration: '22 Months',
    heightSpec: '65m Exterior Plastering',
    systemsUsed: ['H-Frame (2m x 1m)', 'MS Staircase', 'Steel Walkway Planks', 'Right Angle Couplers'],
    summary: 'Safe exterior plastering, waterproofing, and facade painting access with integrated staircase towers.',
    status: 'Active Site',
  },
  {
    id: 'PRJ-05',
    title: 'Multi-Specialty Hospital Expansion Wing',
    category: 'Commercial',
    location: 'Kharadi, Pune',
    clientType: 'Healthcare Infrastructure',
    duration: '10 Months',
    heightSpec: '32m Structural Shoring',
    systemsUsed: ['Props (2m x 3m)', 'Centring Plates', 'Span (2.3m)', 'C-Channel (100x50)'],
    summary: 'Precision slab centring and propping for heavy medical-imaging floor slabs and atrium roofs.',
    status: 'Completed',
  },
  {
    id: 'PRJ-06',
    title: 'Logistics & Cold-Storage Warehouse',
    category: 'Industrial',
    location: 'Ranjangaon MIDC, Pune',
    clientType: 'Warehousing & Logistics',
    duration: '5 Months',
    heightSpec: '14m Interior Access',
    systemsUsed: ['Aluminum Trolley (8m WH)', 'H-Frame With Ladder', 'MS Pipes (3m / 6m)'],
    summary: 'Lightweight mobile scaffolding towers for high-bay racking, lighting, and sprinkler commissioning.',
    status: 'Completed',
  },
];

export const ProjectsPage: React.FC = () => {
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = ['All', 'Commercial', 'Infrastructure', 'Industrial', 'Residential'];
  const filteredProjects =
    selectedCategory === 'All'
      ? PROJECTS
      : PROJECTS.filter((p) => p.category === selectedCategory);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-slate-900 selection:text-white">
      {/* Top Navbar (matching HomePage) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center space-x-3">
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
          </Link>

          <div className="flex items-center space-x-3">
            <Link
              to="/"
              className="text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Home
            </Link>
            <Link
              to="/projects"
              className="text-xs font-semibold text-slate-900 bg-slate-100 px-3 py-1.5 rounded-lg"
            >
              Projects
            </Link>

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

      {/* Hero Header */}
      <section className="pt-12 pb-10 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold mb-4">
              <Building2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Executed & Active Site Deployments</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
              Scaffolding & Shoring Project Showcase
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Explore active and completed commercial, infrastructure, industrial, and high-rise residential deployments powered by Buildrich Scaffolding's yard and logistics network.
            </p>
          </div>

          {/* Category Filter Pills */}
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Projects Grid */}
      <section className="py-12 flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProjects.map((project) => (
              <div
                key={project.id}
                className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      {project.category}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        project.status === 'Active Site'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {project.status}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 tracking-tight">
                    {project.title}
                  </h3>

                  <div className="mt-2 flex items-center space-x-1.5 text-xs text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{project.location}</span>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                    {project.summary}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]">
                    <div>
                      <div className="text-slate-400 font-medium">Duration</div>
                      <div className="font-bold text-slate-900 font-mono">{project.duration}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Specification</div>
                      <div className="font-bold text-slate-900">{project.heightSpec}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center space-x-1">
                    <Layers className="w-3 h-3" />
                    <span>Systems Deployed</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {project.systemsUsed.map((sys, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center space-x-1 text-[11px] bg-slate-50 text-slate-700 border border-slate-200 px-2 py-0.5 rounded"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>{sys}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact & Footer (matching HomePage) */}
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

      <footer className="bg-slate-950 py-6 text-center text-xs text-slate-500 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4">
          <p>© {new Date().getFullYear()} Buildrich Scaffolding. All rights reserved. Enterprise Rental Management System.</p>
        </div>
      </footer>
    </div>
  );
};
