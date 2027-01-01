import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertTriangle, FileText, ChevronDown, ChevronUp, Calendar, 
  Eye, Users, Search, Clock, ShieldAlert, GitCompare, Filter, Layers, Database, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from 'recharts';
import BlockedAgingDetailModal from '../components/documents/BlockedAgingDetailModal';
import Tooltip from '../components/common/Tooltip';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle, 
  AGING_VIEW_MODES,
  ChartPagination 
} from '../components/common/ReportSidebarDateFilter';

export default function BlockedAgingReport() {
  const navigate = useNavigate();

  // Full-bleed zero padding hook
  useEffect(() => {
    const parentContainer = document.querySelector('.scanify-content');
    if (parentContainer) {
      const origPadding = parentContainer.style.padding;
      parentContainer.style.padding = '0';
      return () => {
        parentContainer.style.padding = origPadding;
      };
    }
  }, []);

  const [invoices, setInvoices] = useState([]);
  const [buckets, setBuckets] = useState([]);
  const [bottlenecksByReason, setBottlenecksByReason] = useState([]);
  const [kpis, setKpis] = useState({
    total_blocked_invoices: 0,
    total_blocked_amount: 0,
    critical_aging_count: 0,
    avg_days_in_pipeline: 0,
    bottleneck_types_count: 0
  });
  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [reRunMessage, setReRunMessage] = useState('');

  // Applied Filters
  const [bucketFilter, setBucketFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [systemCabinets, setSystemCabinets] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  const handleResetFilters = () => {
    setBucketFilter('All');
    setSeverityFilter('All');
    setCabinetFilter('All');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      cabinet_name: '',
      document_name: '',
      invoice_number: '',
      invoice_date: '',
      vendor_name: '',
      invoice_amount: '',
      days_in_pipeline: '',
      aging_bucket: '',
      bottleneck_reason: ''
    });
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    bucketFilter !== 'All' || 
    severityFilter !== 'All' || 
    cabinetFilter !== 'All' || 
    fromDate || 
    toDate
  );

  // View mode switcher: Table | Buckets | Analytics
  const [viewMode, setViewMode] = useState('Table');

  // Column inline filters
  const [columnFilters, setColumnFilters] = useState({
    cabinet_name: '',
    document_name: '',
    invoice_number: '',
    invoice_date: '',
    vendor_name: '',
    invoice_amount: '',
    days_in_pipeline: '',
    aging_bucket: '',
    bottleneck_reason: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const [reasonPage, setReasonPage] = useState(1);
  const paginatedReasons = useMemo(() => {
    const start = (reasonPage - 1) * 5;
    return (bottlenecksByReason || []).slice(start, start + 5);
  }, [bottlenecksByReason, reasonPage]);

  // Reset chart page on filter changes
  useEffect(() => {
    setReasonPage(1);
  }, [cabinetFilter, bucketFilter, severityFilter, fromDate, toDate]);

  const fetchBlockedReport = async (isManual = false) => {
    setLoading(true);
    try {
      const params = { _t: Date.now() };
      if (cabinetFilter !== 'All') params.cabinet = cabinetFilter;
      if (bucketFilter !== 'All') params.bucket = bucketFilter;
      if (severityFilter !== 'All') params.severity = severityFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const response = await APIbridge.client.get('/reports/sap/blocked-aging', { params });
      const data = response?.data || {};
      setInvoices(data.invoices || []);
      setBuckets(data.buckets || []);
      setBottlenecksByReason(data.bottlenecks_by_reason || []);
      setKpis(data.kpis || {});
      if (isManual) {
        setReRunMessage('Blocked Invoices & AP Aging report refreshed with live SAP B1 telemetry.');
        setTimeout(() => setReRunMessage(''), 3500);
      }
    } catch (err) {
      console.error('Failed to load Blocked Invoices & Aging Report:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBlockedReport();
  }, [cabinetFilter, bucketFilter, severityFilter, fromDate, toDate]);

  useEffect(() => {
    APIbridge.getCabinets()
      .then(cabs => setSystemCabinets(Array.isArray(cabs) ? cabs : (cabs?.data || [])))
      .catch(err => console.warn('Failed to load system cabinets in BlockedAgingReport:', err));
  }, []);

  const handleColumnFilterChange = (col, val) => {
    setColumnFilters(prev => ({ ...prev, [col]: val }));
    setCurrentPage(1);
  };

  const normBucket = (str) => (str || '').replace(/–/g, '-').toLowerCase();

  // Dropdown options
  const bucketOptions = [
    { value: 'All', label: 'All Aging Buckets', count: invoices.length },
    { value: '0-15', label: '0-15 Days (Current)', count: invoices.filter(i => normBucket(i.aging_bucket).includes('0-15')).length },
    { value: '16-30', label: '16-30 Days (Aging)', count: invoices.filter(i => normBucket(i.aging_bucket).includes('16-30')).length },
    { value: '31-60', label: '31-60 Days (Critical)', count: invoices.filter(i => normBucket(i.aging_bucket).includes('31-60')).length },
    { value: '60+', label: '60+ Days (Severe Bottleneck)', count: invoices.filter(i => normBucket(i.aging_bucket).includes('60+')).length }
  ];

  const severityOptions = [
    { value: 'All', label: 'All Severities', count: invoices.length },
    { value: 'Critical', label: 'Critical Severity', count: invoices.filter(i => i.severity === 'Critical').length },
    { value: 'High', label: 'High Severity', count: invoices.filter(i => i.severity === 'High').length },
    { value: 'Medium', label: 'Medium Severity', count: invoices.filter(i => i.severity === 'Medium').length },
    { value: 'Low', label: 'Low Severity', count: invoices.filter(i => i.severity === 'Low').length }
  ];

  const cabinetOptions = useMemo(() => {
    const nameSet = new Set();
    (systemCabinets || []).forEach(c => {
      const n = c.name || c.cabinet_name;
      if (n) nameSet.add(n);
    });
    (invoices || []).forEach(i => {
      const n = i.cabinet_name;
      if (n) nameSet.add(n);
    });
    const list = Array.from(nameSet).sort((a, b) => a.localeCompare(b));
    return [
      { value: 'All', label: 'All Cabinets' },
      ...list.map(c => ({
        value: c,
        label: c
      }))
    ];
  }, [invoices, systemCabinets]);

  const selectedCabinetObj = useMemo(() => {
    if (cabinetFilter === 'All') return null;
    return (systemCabinets || []).find(c => (c.name || c.cabinet_name) === cabinetFilter);
  }, [cabinetFilter, systemCabinets]);

  // Filtered dataset
  const filteredInvoices = useMemo(() => {
    return invoices.filter(item => {
      if (bucketFilter !== 'All' && !normBucket(item.aging_bucket).includes(normBucket(bucketFilter))) return false;
      if (severityFilter !== 'All' && item.severity !== severityFilter) return false;
      if (cabinetFilter !== 'All' && (item.cabinet_name || 'General') !== cabinetFilter) return false;
      if (fromDate) {
        const from = new Date(fromDate).getTime();
        if (new Date(item.created_at || item.invoice_date).getTime() < from) return false;
      }
      if (toDate) {
        const to = new Date(toDate);
        to.setHours(23, 59, 59, 999);
        if (new Date(item.created_at || item.invoice_date).getTime() > to.getTime()) return false;
      }

      // Inline table column filters
      if (columnFilters.cabinet_name && !item.cabinet_name.toLowerCase().includes(columnFilters.cabinet_name.toLowerCase())) return false;
      if (columnFilters.document_name && !item.document_name.toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.invoice_number && !item.invoice_number.toLowerCase().includes(columnFilters.invoice_number.toLowerCase())) return false;
      if (columnFilters.invoice_date && !item.invoice_date.toLowerCase().includes(columnFilters.invoice_date.toLowerCase())) return false;
      if (columnFilters.vendor_name && !item.vendor_name.toLowerCase().includes(columnFilters.vendor_name.toLowerCase())) return false;
      if (columnFilters.invoice_amount && !String(item.invoice_amount).includes(columnFilters.invoice_amount)) return false;
      if (columnFilters.days_in_pipeline && !String(item.days_in_pipeline).includes(columnFilters.days_in_pipeline)) return false;
      if (columnFilters.aging_bucket && !normBucket(item.aging_bucket).includes(normBucket(columnFilters.aging_bucket))) return false;
      if (columnFilters.bottleneck_reason && !item.bottleneck_reason.toLowerCase().includes(columnFilters.bottleneck_reason.toLowerCase())) return false;

      return true;
    });
  }, [invoices, bucketFilter, severityFilter, cabinetFilter, fromDate, toDate, columnFilters]);

  // Paginated items
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredInvoices.slice(start, start + itemsPerPage);
  }, [filteredInvoices, currentPage]);

  const totalPages = Math.ceil(filteredInvoices.length / itemsPerPage) || 1;

  // Chart data
  const agingChartData = useMemo(() => {
    const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444'];
    return (buckets || []).map((b, idx) => ({
      name: b.name,
      value: b.count,
      amount: Math.round(b.total_amount / 1000),
      color: colors[idx % colors.length]
    }));
  }, [buckets]);

  // Export to Excel
  const exportToExcel = () => {
    const exportRows = filteredInvoices.map(i => ({
      'Cabinet': i.cabinet_name,
      'File Name': i.document_name,
      'Invoice Number': i.invoice_number,
      'Invoice Date': i.invoice_date,
      'Vendor Name': i.vendor_name,
      'Invoice Amount (₹)': i.invoice_amount,
      'Days in Pipeline': i.days_in_pipeline,
      'Aging Bucket': i.aging_bucket,
      'Blocking Bottleneck': i.bottleneck_reason,
      'Severity': i.severity,
      'Workflow Status': i.status
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Blocked Invoices');
    XLSX.writeFile(workbook, `Blocked_Invoices_Aging_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const getBucketBadge = (bucket) => {
    if (bucket.includes('0–15')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (bucket.includes('16–30')) return 'bg-blue-50 text-blue-700 border-blue-200';
    if (bucket.includes('31–60')) return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-rose-50 text-rose-700 border-rose-200';
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Header Bar matching PO Difference Report */}
      <div className="h-12 border-b border-slate-200 px-4 flex items-center justify-between shrink-0 bg-white">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')} 
              className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
            </button>
          </Tooltip>
          
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-black text-slate-900 tracking-tight">
              Blocked Invoices & AP Aging Bottleneck Report
            </h1>
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
              SAP
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* View Switcher Tabs */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => setViewMode('Table')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                viewMode === 'Table'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <TableIcon size={13} />
              <span>Data Table</span>
            </button>
            <button
              onClick={() => setViewMode('Buckets')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                viewMode === 'Buckets'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers size={13} />
              <span>Aging Buckets</span>
            </button>
            <button
              onClick={() => setViewMode('Analytics')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                viewMode === 'Analytics'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <BarChart2 size={13} />
              <span>Analytics</span>
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200 mx-1" />

          {/* Refresh */}
          <Tooltip content="Refresh">
            <button 
              onClick={() => fetchBlockedReport(true)} 
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-primary-600' : 'group-hover:text-primary-600'} />
            </button>
          </Tooltip>
          
          {/* Export to Excel */}
          <Tooltip content="Export Report to Excel">
            <button 
              onClick={exportToExcel} 
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded-lg text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Download size={14} strokeWidth={2} />
              <span>Export Report</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Progress / Status Notification Banner */}
      {reRunMessage && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs font-medium text-emerald-800 flex items-center justify-between z-30 shrink-0">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>{reRunMessage}</span>
          </div>
          <button onClick={() => setReRunMessage('')} className="text-emerald-600 hover:text-emerald-900 font-bold ml-4 cursor-pointer">✕</button>
        </div>
      )}

      {/* 2. Top Collapsible Filter Bar */}
      {isFilterOpen ? (
        <div className="bg-white border-b border-slate-200 px-6 py-3.5 shrink-0 z-20 shadow-2xs transition-all duration-200">
          <div className="flex flex-wrap items-end gap-3 w-full">
            {/* 1. Cabinet */}
            <TopFilterDropdown
              label="Cabinet"
              value={cabinetFilter}
              options={cabinetOptions}
              onChange={(val) => {
                setCabinetFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[180px]"
            />

            {/* 2. Aging Bucket */}
            <TopFilterDropdown
              label="Aging Bucket"
              value={bucketFilter}
              options={bucketOptions}
              onChange={(val) => {
                setBucketFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[170px]"
            />

            {/* 3. From Date */}
            <TopDatePicker
              label="From Date"
              value={fromDate}
              onChange={(val) => {
                setFromDate(val);
                setCurrentPage(1);
              }}
              placeholder="DD-MM-YYYY"
              maxDate={toDate || undefined}
            />

            {/* 4. To Date */}
            <TopDatePicker
              label="To Date"
              value={toDate}
              onChange={(val) => {
                setToDate(val);
                setCurrentPage(1);
              }}
              placeholder="DD-MM-YYYY"
              minDate={fromDate || undefined}
            />

            {/* 5. Bottleneck Severity */}
            <TopFilterDropdown
              label="Bottleneck Severity"
              value={severityFilter}
              options={severityOptions}
              onChange={(val) => {
                setSeverityFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[170px]"
            />

            {/* Collapse & Reset Buttons with chevron directly above Reset */}
            <div className="flex flex-col items-end shrink-0 self-end">
              <div className="h-[21px] flex items-center justify-end w-full mb-1.5">
                <Tooltip content="Close Filters">
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5 bg-transparent border-none"
                  >
                    <ChevronUp size={18} />
                  </button>
                </Tooltip>
              </div>
              <div className="h-[42px] flex items-center justify-end">
                {hasActiveFilters && (
                  <Tooltip content="Reset Filters">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="h-[42px] w-[42px] bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg shadow-2xs flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RotateCcw size={16} strokeWidth={2} className="text-slate-500 hover:text-slate-800" />
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Collapsed Bar: Slim strip with down chevron on the far right */
        <div className="bg-white border-b border-slate-200 px-6 py-1 flex justify-end items-center shrink-0 z-20">
          <Tooltip content="Open Filters">
            <button
              type="button"
              onClick={() => setIsFilterOpen(true)}
              className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5 bg-transparent border-none"
            >
              <ChevronDown size={18} />
            </button>
          </Tooltip>
        </div>
      )}

      {/* Main Workspace Layout (Full width) */}
      <div className="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
          
          {/* VIEW 1: DATA TABLE VIEW */}
          {viewMode === 'Table' && (
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left text-xs text-slate-700 border-collapse">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 select-none shadow-3xs">
                    <tr className="bg-slate-100">
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">CABINET</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">FILE NAME</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">INVOICE NUMBER</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">INVOICE DATE</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">VENDOR NAME</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">AMOUNT</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">PIPELINE DAYS</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">AGING BUCKET</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 min-w-[280px]">BLOCKING REASON</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200 text-center">ACTION</th>
                    </tr>

                    {/* Inline Column Filter Inputs */}
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.cabinet_name} 
                          onChange={e => handleColumnFilterChange('cabinet_name', e.target.value)} 
                          className={getFilterInputClass(columnFilters.cabinet_name)} 
                          placeholder="Filter cabinet..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.document_name} 
                          onChange={e => handleColumnFilterChange('document_name', e.target.value)} 
                          className={getFilterInputClass(columnFilters.document_name)} 
                          placeholder="Filter file..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.invoice_number} 
                          onChange={e => handleColumnFilterChange('invoice_number', e.target.value)} 
                          className={getFilterInputClass(columnFilters.invoice_number)} 
                          placeholder="Filter invoice..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.invoice_date} 
                          onChange={e => handleColumnFilterChange('invoice_date', e.target.value)} 
                          className={getFilterInputClass(columnFilters.invoice_date)} 
                          placeholder="Filter date..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.vendor_name} 
                          onChange={e => handleColumnFilterChange('vendor_name', e.target.value)} 
                          className={getFilterInputClass(columnFilters.vendor_name)} 
                          placeholder="Filter vendor..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.invoice_amount} 
                          onChange={e => handleColumnFilterChange('invoice_amount', e.target.value)} 
                          className={getFilterInputClass(columnFilters.invoice_amount, 'text-right')} 
                          placeholder="Amount..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.days_in_pipeline} 
                          onChange={e => handleColumnFilterChange('days_in_pipeline', e.target.value)} 
                          className={getFilterInputClass(columnFilters.days_in_pipeline, 'text-center')} 
                          placeholder="Days..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.aging_bucket} 
                          onChange={e => handleColumnFilterChange('aging_bucket', e.target.value)} 
                          className={getFilterInputClass(columnFilters.aging_bucket, 'text-center')} 
                          placeholder="Bucket..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.bottleneck_reason} 
                          onChange={e => handleColumnFilterChange('bottleneck_reason', e.target.value)} 
                          className={getFilterInputClass(columnFilters.bottleneck_reason)} 
                          placeholder="Filter reason..." 
                        />
                      </td>
                      <td className="p-1 bg-slate-100/50"></td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {loading ? (
                      <tr>
                        <td colSpan="10" className="text-center py-20 text-slate-400">
                          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary-600" />
                          <p className="text-xs font-semibold">Auditing AP Bottlenecks & Aging Queues...</p>
                        </td>
                      </tr>
                    ) : paginatedInvoices.length === 0 ? (
                      <tr>
                        <td colSpan="10" className="text-center py-20 text-slate-400">
                          {selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
                            <div className="py-6 space-y-2 max-w-md mx-auto">
                              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                                <Database size={24} />
                              </div>
                              <p className="text-sm font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                              <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                            </div>
                          ) : (
                            <>
                              <p className="text-sm font-bold text-slate-600">No blocked invoices found</p>
                              <p className="text-xs text-slate-400 mt-1">All invoices are either posted to SAP or cleared through 3-Way matching.</p>
                            </>
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedInvoices.map((row) => (
                        <tr key={row.document_id} className="hover:bg-slate-50 transition-colors">
                          
                          {/* 1. Cabinet */}
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs">
                            {highlightMatch(row.cabinet_name || 'General', columnFilters.cabinet_name)}
                          </td>

                          {/* 2. File Name */}
                          <td className="px-3 py-2 font-medium text-slate-900 border-r border-slate-200 max-w-[180px] truncate" title={row.document_name}>
                            <button
                              onClick={() => navigate(`/documents/${row.document_id}`)}
                              className="text-left hover:text-primary-600 hover:underline truncate block w-full cursor-pointer"
                            >
                              {highlightMatch(row.document_name, columnFilters.document_name)}
                            </button>
                          </td>

                          {/* 3. Invoice Number */}
                          <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                            {highlightMatch(row.invoice_number || '—', columnFilters.invoice_number)}
                          </td>

                          {/* 4. Invoice Date */}
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs">
                            {highlightMatch(row.invoice_date || '—', columnFilters.invoice_date)}
                          </td>

                          {/* 5. Vendor Name */}
                          <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap border-r border-slate-200 max-w-[150px] truncate">
                            {highlightMatch(row.vendor_name || '—', columnFilters.vendor_name)}
                          </td>

                          {/* 6. Invoice Amount */}
                          <td className="px-3 py-2 text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs text-right font-medium">
                            ₹{Number(row.invoice_amount || 0).toLocaleString()}
                          </td>

                          {/* 7. Days in Pipeline */}
                          <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200 font-mono text-xs">
                            <span className={row.days_in_pipeline > 30 ? 'text-rose-600 font-bold' : 'text-slate-700 font-semibold'}>
                              {row.days_in_pipeline}d
                            </span>
                          </td>

                          {/* 8. Aging Bucket */}
                          <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black border ${getBucketBadge(row.aging_bucket)}`}>
                              {row.aging_bucket}
                            </span>
                          </td>

                          {/* 9. Blocking Reason */}
                          <td className="px-3 py-2 text-slate-700 text-xs border-r border-slate-200 min-w-[280px] whitespace-normal">
                            <div className="flex items-center gap-2">
                              <Tooltip content="Inspect Bottleneck Diagnosis">
                                <button
                                  onClick={() => setSelectedRecord(row)}
                                  className="p-1 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded transition-colors inline-flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <Eye size={14} />
                                </button>
                              </Tooltip>
                              <span className="font-semibold text-slate-800">
                                {highlightMatch(row.bottleneck_reason, columnFilters.bottleneck_reason)}
                              </span>
                            </div>
                          </td>

                          {/* 10. Action — eye icon only */}
                          <td className="px-3 py-2 whitespace-nowrap text-center">
                            <Tooltip content="Inspect Bottleneck Diagnosis">
                              <button
                                onClick={() => setSelectedRecord(row)}
                                className="p-1.5 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                              >
                                <Eye size={16} />
                              </button>
                            </Tooltip>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Flush Pagination Bar */}
              <div className="h-11 border-t border-x border-slate-200 px-4 bg-slate-50 flex items-center justify-between text-xs text-slate-600 shrink-0 select-none">
                <div>
                  Showing {filteredInvoices.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredInvoices.length)} of {filteredInvoices.length} Results
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>
                  <span className="px-2 font-bold text-slate-700">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronsRight size={16} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: AGING BUCKETS VIEW */}
          {viewMode === 'Buckets' && (
            selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
              <div className="flex-1 flex items-center justify-center p-12 bg-slate-50">
                <div className="bg-white p-8 rounded-xl border border-slate-200 shadow-sm max-w-md w-full text-center space-y-2">
                  <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                    <Database size={24} />
                  </div>
                  <p className="text-base font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                  <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                </div>
              </div>
            ) : (
            <div className="flex-1 overflow-x-auto p-5 bg-slate-50 flex gap-4 min-w-0">
              {buckets.map((b) => (
                <div key={b.name} className="flex-1 min-w-[280px] bg-slate-100 border border-slate-200 rounded-xl flex flex-col overflow-hidden shadow-2xs">
                  <div className="p-3.5 bg-white border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">{b.name}</h4>
                      <span className="text-[11px] text-slate-500 font-medium">₹{Number(b.total_amount || 0).toLocaleString()} Total</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-black bg-slate-100 text-slate-700 border border-slate-200">
                      {b.count}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                    {b.items.length === 0 ? (
                      <div className="py-12 text-center text-slate-400 text-xs">
                        No invoices in this bucket
                      </div>
                    ) : (
                      b.items.map((item) => (
                        <div 
                          key={item.document_id}
                          className="bg-white border border-slate-200 rounded-lg p-3 shadow-3xs hover:border-primary-300 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-1 mb-1">
                            <span className="font-mono text-xs font-bold text-slate-900 truncate">
                              {item.invoice_number}
                            </span>
                            <span className="font-black text-xs text-slate-900 shrink-0">
                              ₹{Number(item.invoice_amount || 0).toLocaleString()}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-600 font-medium truncate mb-2">
                            {item.vendor_name}
                          </div>

                          <div className="p-1.5 bg-slate-50 rounded text-[10px] text-slate-600 font-semibold mb-2">
                            {item.bottleneck_reason}
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                            <span className="text-slate-400 font-medium">
                              {item.days_in_pipeline} Days Old
                            </span>
                            <button
                              onClick={() => setSelectedRecord(item)}
                              className="text-primary-600 font-bold hover:underline cursor-pointer"
                            >
                              Audit
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
            )
          )}

          {/* VIEW 3: ANALYTICS VIEW */}
          {viewMode === 'Analytics' && (
            selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
              <div className="flex-1 flex items-center justify-center p-12 bg-slate-50">
                <div className="bg-white p-8 rounded-xl border border-slate-200 shadow-sm max-w-md w-full text-center space-y-2">
                  <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                    <Database size={24} />
                  </div>
                  <p className="text-base font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                  <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                </div>
              </div>
            ) : (
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Total Blocked Invoices</span>
                  <div className="text-2xl font-black text-slate-900 mt-1">{filteredInvoices.length}</div>
                  <span className="text-xs text-slate-400 font-medium">Awaiting resolution or post</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Blocked Spend Exposure</span>
                  <div className="text-2xl font-black text-rose-600 mt-1">
                    ₹{Number(filteredInvoices.reduce((acc, i) => acc + Number(i.invoice_amount || 0), 0)).toLocaleString()}
                  </div>
                  <span className="text-xs text-rose-600 font-semibold">
                    {filteredInvoices.filter(i => (i.days_in_pipeline || 0) > 30).length} Overdue (&gt;30d)
                  </span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Average Latency</span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {filteredInvoices.length > 0 ? Math.round(filteredInvoices.reduce((acc, i) => acc + Number(i.days_in_pipeline || 0), 0) / filteredInvoices.length) : (kpis.avg_days_in_pipeline || 0)} Days
                  </div>
                  <span className="text-xs text-slate-400 font-medium">Since upload date</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Bottleneck Types</span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {new Set(filteredInvoices.map(i => i.bottleneck_reason)).size}
                  </div>
                  <span className="text-xs text-slate-400 font-medium">Distinct blockage categories</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Aging Distribution Chart */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                        <Clock size={15} className="text-primary-600" />
                        Aging Bucket Distribution
                      </h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {agingChartData.reduce((acc, c) => acc + (c.value || 0), 0)}
                      </span>
                    </div>
                  </div>
                  <div className="h-64 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={agingChartData.filter(d => d.value > 0)}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={75}
                          paddingAngle={3}
                          label={({ percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                          labelLine={false}
                        >
                          {agingChartData.filter(d => d.value > 0).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Legend 
                          verticalAlign="bottom" 
                          height={36} 
                          iconType="circle" 
                          wrapperStyle={{ fontSize: '11px' }}
                          formatter={(value) => {
                            const total = agingChartData.reduce((acc, c) => acc + (c.value || 0), 0);
                            const item = agingChartData.find(d => d.name === value);
                            const val = item ? item.value : 0;
                            const pct = total > 0 ? ((val / total) * 100).toFixed(0) : 0;
                            return (
                              <span className="text-xs text-slate-600 font-medium">
                                {value}: <span className="font-bold text-slate-800">{pct}%</span> <span className="text-slate-400">({val})</span>
                              </span>
                            );
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Top Bottleneck Reasons Chart */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                        <ShieldAlert size={15} className="text-primary-600" />
                        Bottlenecks by Blocking Reason
                      </h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {bottlenecksByReason.length} Reasons
                      </span>
                    </div>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart 
                          data={paginatedReasons.map(b => ({
                            name: b.reason,
                            count: b.count
                          }))}
                          layout="vertical"
                          margin={{ left: 10, right: 20, top: 5, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                          <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                          <YAxis 
                            dataKey="name" 
                            type="category" 
                            width={190}
                            tick={({ x, y, payload }) => {
                              const text = String(payload.value || '');
                              if (text.length > 20 && text.includes(' ')) {
                                const words = text.split(' ');
                                const mid = Math.ceil(words.length / 2);
                                const line1 = words.slice(0, mid).join(' ');
                                const line2 = words.slice(mid).join(' ');
                                return (
                                  <g transform={`translate(${x},${y})`}>
                                    <text x={-6} y={-4} textAnchor="end" fill="#64748b" fontSize={10} className="font-medium">
                                      <title>{text}</title>
                                      <tspan x={-6} dy="0">{line1}</tspan>
                                      <tspan x={-6} dy="12">{line2}</tspan>
                                    </text>
                                  </g>
                                );
                              }
                              return (
                                <g transform={`translate(${x},${y})`}>
                                  <text x={-6} y={3} textAnchor="end" fill="#64748b" fontSize={10} className="font-medium">
                                    <title>{text}</title>
                                    {text}
                                  </text>
                                </g>
                              );
                            }}
                          />
                          <RechartsTooltip content={<CustomChartTooltip />} />
                          <Bar dataKey="count" fill="#ef4444" radius={[0, 4, 4, 0]} name="Invoices Blocked" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <ChartPagination
                    currentPage={reasonPage}
                    totalItems={bottlenecksByReason.length}
                    itemsPerPage={5}
                    onPageChange={setReasonPage}
                    itemLabel="reasons"
                  />
                </div>
              </div>
            </div>
            )
          )}

        </div>

      {/* Detail Modal */}
      {selectedRecord && (
        <BlockedAgingDetailModal
          isOpen={!!selectedRecord}
          onClose={() => setSelectedRecord(null)}
          record={selectedRecord}
        />
      )}
    </div>
  );
}
