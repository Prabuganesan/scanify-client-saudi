import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GitBranch, FileSearch, Send, FileText,
  CalendarDays, Search, ArrowRight, Lock,
  Package, GitCompare, Terminal, Scale, Truck, Award, ShieldAlert,
  LayoutGrid, List,
  FileCheck2, ClipboardList, PackageCheck, PackageSearch,
  Layers, Radio, Upload, Download, Star, Clock, CalendarRange
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import AuditLogsModal from '../components/documents/AuditLogsModal';
import ProFeatureModal from '../components/common/ProFeatureModal';

export default function Reports() {
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [proFeatureName, setProFeatureName] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [sapStatus, setSapStatus] = useState({ isActive: true, label: 'SAP Report' });
  const isSapActive = sapStatus.isActive;
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    const checkSapStatus = async () => {
      try {
        const res = await APIbridge.client.get('/org/integrations');
        const list = Array.isArray(res.data) ? res.data : [];
        const sapInt = list.find(i => i.integration_key === 'sap' || i.integration_key === 'sap_b1');
        if (isMounted) {
          const isEnabled = sapInt ? Boolean(sapInt.is_enabled) : false;
          setSapStatus({ isActive: isEnabled, label: isEnabled ? 'SAP Report' : 'SAP Inactive' });
        }
      } catch (err) {
        console.error('Failed to load integration status in Reports:', err);
      }
    };
    checkSapStatus();
    return () => { isMounted = false; };
  }, []);

  // Remove padding from main.scanify-content on this page
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      const originalPadding = main.style.padding;
      main.style.padding = '0';
      return () => {
        main.style.padding = originalPadding;
      };
    }
  }, []);

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ System Reports (removed Governance & Compliance + Security & Auth) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  const systemReports = [
    {
      id: 'workflow-report',
      title: 'Workflow Execution Report',
      category: 'System Reports',
      tag: 'Analytics & SLA',
      tagClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      description: 'Track approval workflows and execution SLAs.',
      icon: GitBranch,
      iconColor: 'text-indigo-600',
      iconBg: 'bg-indigo-50 border-indigo-100',
      onClick: () => navigate('/workflow-report'),
      isPro: false
    },
    {
      id: 'shared-documents',
      title: 'Shared Documents',
      category: 'System Reports',
      tag: 'Sharing Log',
      tagClass: 'bg-sky-50 text-sky-700 border-sky-200',
      description: 'Inspect outbound document sharing logs.',
      icon: Send,
      iconColor: 'text-sky-600',
      iconBg: 'bg-sky-50 border-sky-100',
      onClick: () => navigate('/shared-documents'),
      isPro: false
    },
    {
      id: 'status-report',
      title: 'Document Status Report',
      category: 'System Reports',
      tag: 'Processing Health',
      tagClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      description: 'Track document processing stages, completion rates, and failure logs per cabinet.',
      icon: FileCheck2,
      iconColor: 'text-emerald-600',
      iconBg: 'bg-emerald-50 border-emerald-100',
      onClick: () => navigate('/status-report'),
      isPro: false
    },
    {
      id: 'email-cabinet-tracking',
      title: 'Email Cabinet Configurer',
      category: 'System Reports',
      tag: 'Email Mappings',
      tagClass: 'bg-violet-50 text-violet-700 border-violet-200',
      description: 'View connected email accounts, mapped cabinets, and who configured each cabinet mapping.',
      icon: FileSearch,
      iconColor: 'text-violet-600',
      iconBg: 'bg-violet-50 border-violet-100',
      onClick: () => navigate('/email-cabinet-tracking'),
      isPro: false
    }
  ];

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Audit Logs (removed Login Activity + OneDrive/Cloud Integration) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  const auditLogs = [
    {
      id: 'invoice-logs',
      title: 'Invoice Logs',
      category: 'Audit Logs',
      tag: 'Financial Audit',
      tagClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      description: 'Transaction logs, OCR confidence, and field edits.',
      icon: FileText,
      iconColor: 'text-emerald-600',
      iconBg: 'bg-emerald-50 border-emerald-100',
      onClick: () => navigate('/invoice-logs'),
      isPro: false
    },
    {
      id: 'access-logs',
      title: 'Access Logs',
      category: 'Audit Logs',
      tag: 'Access Telemetry',
      tagClass: 'bg-blue-50 text-blue-700 border-blue-200',
      description: 'Real-time view, download, and preview activity.',
      icon: FileSearch,
      iconColor: 'text-blue-600',
      iconBg: 'bg-blue-50 border-blue-100',
      onClick: () => navigate('/access-logs'),
      isPro: false
    }
  ];

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ SAP Reports ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  const sapReports = [
    {
      id: 'po-availability-report',
      title: 'PO Availability Report',
      category: 'SAP Reports',
      tag: 'Procurement',
      tagClass: 'bg-blue-50 text-blue-700 border-blue-200',
      description: 'PO availability verification and vendor mapping.',
      icon: FileCheck2,
      iconColor: 'text-blue-600',
      iconBg: 'bg-blue-50 border-blue-100',
      onClick: () => navigate('/sap-reports/po-availability'),
      isPro: false
    },
    {
      id: 'po-difference-report',
      title: 'PO Difference Report',
      category: 'SAP Reports',
      tag: 'Contract Variance',
      tagClass: 'bg-teal-50 text-teal-700 border-teal-200',
      description: 'Line-item unit price & quantity differences against SAP POs.',
      icon: Scale,
      iconColor: 'text-teal-600',
      iconBg: 'bg-teal-50 border-teal-100',
      onClick: () => navigate('/sap-reports/po-difference'),
      isPro: false
    },
    {
      id: 'grn-availability-report',
      title: 'GRN Availability Report',
      category: 'SAP Reports',
      tag: 'Warehouse',
      tagClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      description: 'GRN verification, received quantities, warehouse status.',
      icon: PackageCheck,
      iconColor: 'text-indigo-600',
      iconBg: 'bg-indigo-50 border-indigo-100',
      onClick: () => navigate('/sap-reports/grn-availability'),
      isPro: false
    },
    {
      id: 'grn-difference-report',
      title: 'GRN Difference Report',
      category: 'SAP Reports',
      tag: 'Delivery Variance',
      tagClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      description: 'Line-item delivery qty & rate differences against SAP GRN.',
      icon: PackageSearch,
      iconColor: 'text-emerald-600',
      iconBg: 'bg-emerald-50 border-emerald-100',
      onClick: () => navigate('/sap-reports/grn-difference'),
      isPro: false
    },
    {
      id: 'three-way-matching-report',
      title: 'Three-Way Matching Report',
      category: 'SAP Reports',
      tag: 'Discrepancy',
      tagClass: 'bg-purple-50 text-purple-700 border-purple-200',
      description: 'Audit 3-way reconciliation: Invoice vs PO vs GRN.',
      icon: Layers,
      iconColor: 'text-purple-600',
      iconBg: 'bg-purple-50 border-purple-100',
      onClick: () => navigate('/sap-reports/three-way-matching'),
      isPro: false
    },
    {
      id: 'erp-api-logs-report',
      title: 'ERP API Logs Report',
      category: 'SAP Reports',
      tag: 'Integration Audit',
      tagClass: 'bg-amber-50 text-amber-700 border-amber-200',
      description: 'SAP Service Layer transaction audit logs and telemetry.',
      icon: Radio,
      iconColor: 'text-amber-600',
      iconBg: 'bg-amber-50 border-amber-100',
      onClick: () => navigate('/sap-reports/erp-api-logs'),
      isPro: false
    },
    {
      id: 'outgoing-push-report',
      title: 'Outgoing Push Report',
      category: 'SAP Reports',
      tag: 'Service Layer',
      tagClass: 'bg-teal-50 text-teal-700 border-teal-200',
      description: 'Audit outbound A/P invoice posting to SAP B1 Service Layer.',
      icon: Upload,
      iconColor: 'text-teal-600',
      iconBg: 'bg-teal-50 border-teal-100',
      onClick: () => navigate('/sap-reports/outgoing-push'),
      isPro: false
    },
    {
      id: 'incoming-pull-report',
      title: 'Incoming Pull Report',
      category: 'SAP Reports',
      tag: 'Master Data Sync',
      tagClass: 'bg-blue-50 text-blue-700 border-blue-200',
      description: 'Real-time telemetry on PO, GRN, and BP pulls from SAP B1.',
      icon: Download,
      iconColor: 'text-blue-600',
      iconBg: 'bg-blue-50 border-blue-100',
      onClick: () => navigate('/sap-reports/incoming-pull'),
      isPro: false
    },
    {
      id: 'vendor-scorecard-report',
      title: 'Vendor Matching Scorecard',
      category: 'SAP Reports',
      tag: 'Accuracy Benchmark',
      tagClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      description: 'Vendor billing accuracy benchmark & auto-match scorecard.',
      icon: Star,
      iconColor: 'text-emerald-600',
      iconBg: 'bg-emerald-50 border-emerald-100',
      onClick: () => navigate('/sap-reports/vendor-scorecard'),
      isPro: false
    },
    {
      id: 'blocked-aging-report',
      title: 'Blocked Invoices & AP Aging',
      category: 'SAP Reports',
      tag: 'Bottleneck Audit',
      tagClass: 'bg-rose-50 text-rose-700 border-rose-200',
      description: 'Audit unposted invoices, pipeline latency, and blocking reasons.',
      icon: Clock,
      iconColor: 'text-rose-600',
      iconBg: 'bg-rose-50 border-rose-100',
      onClick: () => navigate('/sap-reports/blocked-aging'),
      isPro: false
    },
    {
      id: 'tolerance-variance-report',
      title: 'SAP Tolerance Variance & Compliance',
      category: 'SAP Reports',
      tag: 'Tolerance Audit',
      tagClass: 'bg-violet-50 text-violet-700 border-violet-200',
      description: 'Audit line-item unit price & quantity differences against SAP tolerance thresholds.',
      icon: ShieldAlert,
      iconColor: 'text-violet-600',
      iconBg: 'bg-violet-50 border-violet-100',
      onClick: () => navigate('/sap-reports/tolerance-variance'),
      isPro: false
    }
  ];

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Daily Reports ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  const scheduledReports = [
    {
      id: 'daily-report',
      title: 'Daily Report',
      category: 'Scheduled Reports',
      tag: 'Daily Digest',
      tagClass: 'bg-rose-50 text-rose-700 border-rose-200',
      description: 'Daily operational executive summary.',
      icon: CalendarDays,
      iconColor: 'text-rose-600',
      iconBg: 'bg-rose-50 border-rose-100',
      onClick: () => navigate('/daily-reports'),
      isPro: false
    },
    {
      id: 'weekly-report',
      title: 'Weekly Report',
      category: 'Scheduled Reports',
      tag: 'Weekly Digest',
      tagClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      description: 'Multi-report weekly audit digest with custom SMTP, column filtering, and Excel export.',
      icon: CalendarRange,
      iconColor: 'text-indigo-600',
      iconBg: 'bg-indigo-50 border-indigo-100',
      onClick: () => navigate('/weekly-reports'),
      isPro: false
    }
  ];

  const query = searchQuery.trim().toLowerCase();

  const handleCategoryChange = (catId) => {
    setSelectedCategory(catId);
    setSearchQuery('');
  };

  const filterFn = (r, cats) => {
    const matchesSearch = query === '' ||
      r.title.toLowerCase().includes(query) ||
      r.tag.toLowerCase().includes(query) ||
      r.description.toLowerCase().includes(query);
    const matchesCat = selectedCategory === 'ALL' || cats.includes(selectedCategory);
    return matchesSearch && matchesCat;
  };

  const filteredSystem    = useMemo(() => systemReports.filter(r => filterFn(r, ['APPLICATION'])), [query, selectedCategory]);
  const filteredAudit     = useMemo(() => auditLogs.filter(r => filterFn(r, ['APPLICATION'])),    [query, selectedCategory]);
  const filteredSap       = useMemo(() => sapReports.filter(r => filterFn(r, ['ERP'])),            [query, selectedCategory, sapStatus]);
  const filteredScheduled = useMemo(() => scheduledReports.filter(r => filterFn(r, ['SCHEDULED'])),  [query, selectedCategory]);

  const totalCount     = systemReports.length + auditLogs.length + sapReports.length + scheduledReports.length;
  const appCount       = systemReports.length + auditLogs.length;
  const erpCount       = sapReports.length;
  const scheduledCount = scheduledReports.length;
  const totalVisible   = filteredSystem.length + filteredAudit.length + filteredSap.length + filteredScheduled.length;

  const tabs = [
    { id: 'ALL',         label: 'All reports',       count: totalCount },
    { id: 'APPLICATION', label: 'Application',       count: appCount },
    { id: 'ERP',         label: 'ERP',               count: erpCount },
    { id: 'SCHEDULED',   label: 'Scheduled Reports', count: scheduledCount }
  ];

  // -- Search highlight helper --
  const highlight = (text, q) => {
    if (!q || !q.trim()) return text;
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = String(text).split(new RegExp(`(${escaped})`, 'gi'));
    if (parts.length === 1) return text;
    return parts.map((part, i) =>
      part.toLowerCase() === q.trim().toLowerCase()
        ? React.createElement('mark', { key: i, className: 'bg-amber-200 text-amber-900 rounded px-0.5 font-black' }, part)
        : part
    );
  };

  // ── Grid Card ─────────────────────────────────────────────────────────────
  const ReportCard = ({ report, cta = 'Open Report' }) => (
    <div
      onClick={report.onClick}
      className="group bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col justify-between cursor-pointer transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md hover:border-blue-300"
    >
      {/* Top section */}
      <div className="flex-1">
        {/* Icon + Title on same row - transparent icon without background color */}
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-7 h-7 flex items-center justify-center shrink-0">
            <report.icon size={18} className={report.iconColor} strokeWidth={2} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-bold text-slate-800 text-[13px] leading-snug group-hover:text-blue-600 transition-colors duration-150 truncate">
                {highlight(report.title, searchQuery)}
              </h3>
              {report.isPro && (
                <span className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                  <Lock size={8} /> PRO
                </span>
              )}
            </div>
          </div>
        </div>

        <p className="text-[11.5px] text-slate-500 leading-relaxed line-clamp-2">
          {highlight(report.description, searchQuery)}
        </p>
      </div>

      {/* Bottom: tag + CTA */}
      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-md border ${report.tagClass}`}>
          {report.tag}
        </span>
        <span className="flex items-center gap-1 text-[11px] font-bold text-slate-500 group-hover:text-blue-600 transition-colors duration-150 shrink-0">
          {report.isPro ? 'Upgrade' : cta}
          <ArrowRight size={12} className="transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
      </div>
    </div>
  );

  // ── List Row ──────────────────────────────────────────────────────────────
  const ReportRow = ({ report, cta = 'Open Report' }) => (
    <div
      onClick={report.onClick}
      className="group bg-white rounded-xl border border-slate-200 shadow-xs px-4 py-3 flex items-center gap-3 cursor-pointer transition-all duration-150 ease-out hover:shadow-md hover:border-blue-300 hover:-translate-y-px"
    >
      {/* Icon - without background color */}
      <div className="w-7 h-7 flex items-center justify-center shrink-0">
        <report.icon size={18} className={report.iconColor} strokeWidth={2} />
      </div>
      {/* Title + Description */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="font-bold text-slate-800 text-[13px] group-hover:text-blue-600 transition-colors duration-150 truncate">
            {highlight(report.title, searchQuery)}
          </span>
          {report.isPro && (
            <span className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
              <Lock size={8} /> PRO
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500 truncate">{highlight(report.description, searchQuery)}</p>
      </div>
      {/* Tag badge — fixed min-width so all rows align */}
      <span className={`hidden sm:inline-flex items-center justify-center text-[10px] font-semibold px-2.5 py-1 rounded-md border shrink-0 min-w-[90px] text-center ${report.tagClass}`}>
        {report.tag}
      </span>
      {/* CTA */}
      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500 group-hover:text-blue-600 transition-colors duration-150 shrink-0 min-w-[90px] justify-end">
        <span>{report.isPro ? 'Upgrade' : cta}</span>
        <ArrowRight size={12} className="transition-transform duration-150 group-hover:translate-x-0.5" />
      </div>
    </div>
  );

  // ── Section Header ────────────────────────────────────────────────────────
  const SectionHeader = ({ label, count }) => (
    <div className="flex items-center gap-2.5 mb-3">
      <span className="text-[11px] font-black text-slate-700 uppercase tracking-[0.1em]">{label}</span>
      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-slate-700 text-white text-[10px] font-black">{count}</span>
      <div className="flex-1 h-px bg-slate-300" />
    </div>
  );

  const gridCls = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3';
  const listCls = 'flex flex-col gap-2';

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-y-auto">

      {/* ── Sticky Header ─────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-30 bg-slate-50 px-6 pt-3 pb-2">

        {/* Title row */}
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h1 className="text-[22px] font-black text-slate-900 tracking-tight leading-none">Reports</h1>
            <p className="text-[11.5px] text-slate-400 font-medium mt-1">
              Operational reports, audit logs and compliance analytics.
            </p>
          </div>
        </div>

        {/* Controls bar — white pill */}
        <div className="bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3 shadow-sm p-1">

          {/* Left: toggle + tabs — pill hugs content, no stretch */}
          <div className="flex items-center bg-slate-100 rounded-lg p-1 gap-1 overflow-x-auto shrink-0">

            {/* View toggle */}
            <button
              onClick={() => setViewMode('list')}
              title="List view"
              className={`p-2 rounded-md transition-all duration-150 cursor-pointer shrink-0 ${viewMode === 'list' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-200'}`}
            >
              <List size={14} />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={`p-2 rounded-md transition-all duration-150 cursor-pointer shrink-0 ${viewMode === 'grid' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-200'}`}
            >
              <LayoutGrid size={14} />
            </button>

            {/* Divider */}
            <div className="w-px h-5 bg-slate-300 mx-1 shrink-0" />

            {/* Category tabs */}
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => handleCategoryChange(tab.id)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-[12.5px] font-bold transition-all duration-150 whitespace-nowrap cursor-pointer shrink-0 ${
                  selectedCategory === tab.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/60'
                }`}
              >
                {tab.label}
                <span className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black ${
                  selectedCategory === tab.id
                    ? 'bg-white/30 text-white'
                    : 'bg-slate-200 text-slate-600'
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Right: search */}
          <div className="relative shrink-0 w-80 pr-1">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Search reports..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[12.5px] font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-[11px] font-bold transition-colors"
              >âœ•</button>
            )}
          </div>
        </div>
      </div>

      {/* â”€â”€ Main Content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="flex-1 w-full px-6 py-3 space-y-5">

        {/* Empty state */}
        {totalVisible === 0 && (
          <div className="py-20 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-200 flex items-center justify-center mx-auto mb-3">
              <Search size={20} className="text-slate-400" />
            </div>
            <p className="text-[13px] font-bold text-slate-400">No matching reports found.</p>
            <p className="text-[11px] text-slate-400 mt-1">Try a different search term or category.</p>
          </div>
        )}

        {/* 1. System Reports */}
        {filteredSystem.length > 0 && (
          <section>
            <SectionHeader label="System Reports" count={filteredSystem.length} />
            <div className={viewMode === 'grid' ? gridCls : listCls}>
              {filteredSystem.map(r => viewMode === 'grid'
                ? <ReportCard key={r.id} report={r} cta="Open Report" />
                : <ReportRow  key={r.id} report={r} cta="Open Report" />
              )}
            </div>
          </section>
        )}

        {/* 2. Audit Logs */}
        {filteredAudit.length > 0 && (
          <section>
            <SectionHeader label="Audit Logs" count={filteredAudit.length} />
            <div className={viewMode === 'grid' ? gridCls : listCls}>
              {filteredAudit.map(r => viewMode === 'grid'
                ? <ReportCard key={r.id} report={r} cta="View Audit Trail" />
                : <ReportRow  key={r.id} report={r} cta="View Audit Trail" />
              )}
            </div>
          </section>
        )}

        {/* 3. SAP / ERP Reports */}
        {filteredSap.length > 0 && (
          <section>
            <SectionHeader label="SAP Reports" count={filteredSap.length} />
            <div className={viewMode === 'grid' ? gridCls : listCls}>
              {filteredSap.map(r => viewMode === 'grid'
                ? <ReportCard key={r.id} report={r} cta="Open Report" />
                : <ReportRow  key={r.id} report={r} cta="Open Report" />
              )}
            </div>
          </section>
        )}

        {/* 4. Scheduled Reports */}
        {filteredScheduled.length > 0 && (
          <section>
            <SectionHeader label="Scheduled Reports" count={filteredScheduled.length} />
            <div className={viewMode === 'grid' ? gridCls : listCls}>
              {filteredScheduled.map(r => viewMode === 'grid'
                ? <ReportCard key={r.id} report={r} cta="Open Digest" />
                : <ReportRow  key={r.id} report={r} cta="Open Digest" />
              )}
            </div>
          </section>
        )}

      </div>

      {/* Global Modals */}
      <AuditLogsModal isOpen={showAuditModal} onClose={() => setShowAuditModal(false)} />
      <ProFeatureModal isOpen={!!proFeatureName} onClose={() => setProFeatureName(null)} featureName={proFeatureName} />
    </div>
  );
}

