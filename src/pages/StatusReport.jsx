import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, LayoutList, Download, BarChart2, 
  Table as TableIcon, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  Clock, CheckCircle2, XCircle, AlertCircle, FileText, ChevronDown, ChevronUp, Trash2, Filter, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  Legend, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, ComposedChart 
} from 'recharts';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle 
} from '../components/common/ReportSidebarDateFilter';
import Tooltip from '../components/common/Tooltip';

/**
 * Mini Pagination Bar for Charts matching table design (single page button)
 */
function ChartPagination({ currentPage, totalItems, itemsPerPage, onPageChange, itemLabel = 'items' }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  if (totalItems <= itemsPerPage) return null;

  const startIdx = (currentPage - 1) * itemsPerPage + 1;
  const endIdx = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-xs">
      <div className="text-slate-500 font-medium">
        Showing <span className="font-bold text-slate-800">{startIdx}-{endIdx}</span> of <span className="font-bold text-slate-800">{totalItems}</span> {itemLabel}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="First Page"
        >
          <ChevronsLeft size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Previous Page"
        >
          <ChevronLeft size={13} />
        </button>

        <div className="min-w-[26px] h-[26px] px-2 flex items-center justify-center text-xs font-bold rounded-md bg-slate-800 text-white shadow-xs select-none">
          {currentPage}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Next Page"
        >
          <ChevronRight size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Last Page"
        >
          <ChevronsRight size={13} />
        </button>
      </div>
    </div>
  );
}

export default function StatusReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Chart'
  
  // Data states
  const [cabinets, setCabinets] = useState([]);
  const [reportData, setReportData] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    completed: 0,
    processing: 0,
    pending: 0,
    failed: 0,
    deleted: 0
  });

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  // Applied Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [skipDeleted, setSkipDeleted] = useState(false);

  const handleResetFilters = () => {
    setStatusFilter('All');
    setCabinetFilter('all');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      cabinet_name: '',
      document_name: '',
      document_type: '',
      source_type: '',
      status: '',
      workflow_status: '',
      file_size_mb: '',
      created_at: ''
    });
    setCurrentPage(1);
    setCabPage(1);
  };

  const hasActiveFilters = Boolean(
    statusFilter !== 'All' || 
    cabinetFilter !== 'all' || 
    fromDate || 
    toDate
  );

  // Per-column inline search filters
  const [columnFilters, setColumnFilters] = useState({
    cabinet_name: '',
    document_name: '',
    document_type: '',
    source_type: '',
    status: '',
    workflow_status: '',
    file_size_mb: '',
    created_at: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [cabPage, setCabPage] = useState(1);
  const itemsPerPage = 15;

  useEffect(() => {
    fetchCabinets();
  }, []);

  useEffect(() => {
    fetchData();
    setCurrentPage(1);
    setCabPage(1);
  }, [cabinetFilter, statusFilter, fromDate, toDate, skipDeleted]);

  const fetchCabinets = async () => {
    try {
      const res = await APIbridge.getStatusReportCabinets();
      setCabinets(res?.data || []);
    } catch (err) {
      console.error('Failed to fetch status report cabinets:', err);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = {};
      if (cabinetFilter !== 'all' && cabinetFilter !== 'All') params.cabinetId = cabinetFilter;
      if (statusFilter !== 'All' && statusFilter !== 'all') params.status = statusFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      if (skipDeleted) params.skipDeleted = 'true';

      const res = await APIbridge.getStatusReport(params);
      setReportData(res?.data || []);
      if (res?.summary) {
        setSummary(res.summary);
      }
    } catch (err) {
      console.error('Failed to fetch status report data:', err);
    } finally {
      setTimeout(() => setLoading(false), 150);
    }
  };

  // Dropdown options
  const statusOptions = [
    { label: 'All Statuses', value: 'All' },
    { label: 'Completed', value: 'Completed' },
    { label: 'Processing', value: 'Processing' },
    { label: 'Pending', value: 'Pending' },
    { label: 'Failed', value: 'Failed' },
    { label: 'Deleted / Trashed', value: 'Deleted' },
  ];

  const cabinetOptions = useMemo(() => {
    const list = [{ label: 'All Cabinets', value: 'all' }];
    cabinets.forEach(c => {
      list.push({ label: c.name, value: String(c.id) });
    });
    return list;
  }, [cabinets]);

  // Helper to extract or fallback document type (Excel, Word, PDF, etc.)
  const getDocumentType = (item) => {
    if (item.document_type) return item.document_type;
    const docName = (item.document_name || '').trim();
    const extMatch = docName.match(/\.([0-9a-z]+)(?:[\?#]|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : '';
    if (['xlsx', 'xls', 'xlsm', 'xlsb', 'csv'].includes(ext)) return 'Excel';
    if (['docx', 'doc', 'dotx', 'docm'].includes(ext)) return 'Word';
    if (ext === 'pdf') return 'PDF';
    if (['pptx', 'ppt', 'ppsx', 'potx'].includes(ext)) return 'PowerPoint';
    if (['jpg', 'jpeg', 'png', 'webp', 'bmp', 'tiff', 'gif', 'svg'].includes(ext)) return 'Image';
    if (['txt', 'text', 'rtf', 'log'].includes(ext)) return 'Text';
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'Archive';
    if (ext) return ext.toUpperCase();
    return 'Document';
  };

  // Client-side filtering for inline column search
  const filteredData = useMemo(() => {
    return reportData.filter(item => {
      const docType = getDocumentType(item);
      if (skipDeleted && (item.status === 'Deleted' || item.is_trashed)) return false;
      if (columnFilters.cabinet_name && !String(item.cabinet_name || '').toLowerCase().includes(columnFilters.cabinet_name.toLowerCase())) return false;
      if (columnFilters.document_name && !String(item.document_name || '').toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.document_type && !String(docType || '').toLowerCase().includes(columnFilters.document_type.toLowerCase())) return false;
      if (columnFilters.source_type && !String(item.source_type || 'Manual').toLowerCase().includes(columnFilters.source_type.toLowerCase())) return false;
      if (columnFilters.status && !String(item.status || '').toLowerCase().includes(columnFilters.status.toLowerCase())) return false;
      if (columnFilters.workflow_status && !String(item.workflow_status || '').toLowerCase().includes(columnFilters.workflow_status.toLowerCase())) return false;
      if (columnFilters.file_size_mb && !String(item.file_size_mb || '').includes(columnFilters.file_size_mb)) return false;
      const dateVal = item.uploaded_at || item.created_at;
      if (columnFilters.created_at) {
        const query = columnFilters.created_at.trim().toLowerCase();
        const rawDate = dateVal;
        const formatted = rawDate ? new Date(rawDate).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }).toLowerCase() : '';
        const iso = rawDate ? String(rawDate).toLowerCase() : '';
        const queryNorm = query.replace(/\//g, '-');
        const formattedNorm = formatted.replace(/\//g, '-');
        const isoNorm = iso.replace(/\//g, '-');
        if (!formatted.includes(query) && !iso.includes(query) && !formattedNorm.includes(queryNorm) && !isoNorm.includes(queryNorm)) return false;
      }
      return true;
    });
  }, [reportData, columnFilters, skipDeleted]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(start, start + itemsPerPage);
  }, [filteredData, currentPage, itemsPerPage]);

  // Analytics Chart Data
  const chartData = useMemo(() => {
    const dataPool = skipDeleted ? reportData.filter(r => r.status !== 'Deleted' && !r.is_trashed) : reportData;

    // Cabinet distribution
    const cabMap = new Map();
    dataPool.forEach(r => {
      const cab = r.cabinet_name || 'Unassigned';
      if (!cabMap.has(cab)) {
        cabMap.set(cab, { cabinet: cab, Completed: 0, Processing: 0, Pending: 0, Failed: 0, Deleted: 0, Total: 0 });
      }
      const item = cabMap.get(cab);
      item.Total++;
      if (r.status === 'Completed') item.Completed++;
      else if (r.status === 'Processing') item.Processing++;
      else if (r.status === 'Pending') item.Pending++;
      else if (r.status === 'Failed') item.Failed++;
      else if (r.status === 'Deleted') item.Deleted++;
    });
    const allCabinetStats = Array.from(cabMap.values()).sort((a, b) => b.Total - a.Total);

    // Pie distribution
    const pieData = [
      { name: 'Completed', value: summary.completed, color: '#10b981' },
      { name: 'Processing', value: summary.processing, color: '#3b82f6' },
      { name: 'Pending', value: summary.pending, color: '#f59e0b' },
      { name: 'Failed', value: summary.failed, color: '#f43f5e' },
      ...(!skipDeleted ? [{ name: 'Deleted', value: summary.deleted, color: '#64748b' }] : [])
    ].filter(d => d.value > 0);

    return { allCabinetStats, pieData };
  }, [reportData, summary, skipDeleted]);

  // Cabinet Chart Pagination (5 cabinets per page) & dynamic Y-Axis scale
  const cabsPerPage = 5;
  const paginatedCabinetStats = useMemo(() => {
    return (chartData.allCabinetStats || []).slice((cabPage - 1) * cabsPerPage, cabPage * cabsPerPage);
  }, [chartData.allCabinetStats, cabPage]);

  const { cabMaxVal, cabTicks } = useMemo(() => {
    let max = 0;
    paginatedCabinetStats.forEach(c => {
      const tot = (c.Completed || 0) + (c.Processing || 0) + (c.Pending || 0) + (c.Failed || 0) + (c.Deleted || 0);
      if (tot > max) max = tot;
    });
    const ceiling = Math.max(6, Math.ceil(max / 3) * 3);
    const ticks = [];
    const step = ceiling <= 12 ? 3 : Math.ceil(ceiling / 4 / 3) * 3;
    for (let i = 0; i <= ceiling; i += step) {
      ticks.push(i);
    }
    return { cabMaxVal: ceiling, cabTicks: ticks };
  }, [paginatedCabinetStats]);

  // Export to Excel
  const exportToExcel = () => {
    if (filteredData.length === 0) return;
    const rows = filteredData.map(r => ({
      'Cabinet Name': r.cabinet_name || '—',
      'Document Name': r.document_name || '—',
      'Document Type': getDocumentType(r),
      'Document Source': r.source_type || 'Manual',
      'Status': r.status || '—',
      'File Size (MB)': r.file_size_mb || 0,
      'Uploaded At': (r.uploaded_at || r.created_at) ? new Date(r.uploaded_at || r.created_at).toLocaleString('en-IN') : '—'
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Status Report');
    XLSX.writeFile(wb, `Document_Status_Report_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  // Helper for Document Source text (Manual, Zoho, Google, Outlook)
  const getDocumentSource = (source) => {
    const s = String(source || 'Manual').toLowerCase();
    if (s.includes('zoho')) return 'Zoho';
    if (s.includes('google') || s.includes('gmail')) return 'Google';
    if (s.includes('outlook') || s.includes('microsoft') || s.includes('office')) return 'Outlook';
    return source || 'Manual';
  };

  // Helper for Status Badge
  const renderStatusBadge = (status) => {
    const s = String(status || '').toUpperCase();
    if (s === 'COMPLETED' || s === 'EXTRACTED' || s === 'PROCESSED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          COMPLETED
        </span>
      );
    }
    if (s === 'PROCESSING' || s === 'IN_PROGRESS') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
          PROCESSING
        </span>
      );
    }
    if (s === 'PENDING' || s === 'NEW' || s === 'QC PENDING') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          PENDING
        </span>
      );
    }
    if (s === 'FAILED' || s.includes('ERROR')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          FAILED
        </span>
      );
    }
    if (s === 'DELETED' || s === 'TRASHED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
          DELETED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-slate-50 text-slate-700 border border-slate-200">
        {status}
      </span>
    );
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Top Header Bar */}
      <div className="h-14 border-b border-slate-200 bg-white flex items-center justify-between px-6 shrink-0 z-30 shadow-xs">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
            </button>
          </Tooltip>
          <div className="flex items-center gap-2">
            <LayoutList size={18} className="text-slate-700" />
            <h1 className="text-base font-bold text-slate-800">Document Status Report</h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Skip Deleted Toggle Button */}
          <Tooltip content={skipDeleted ? "Currently skipping deleted documents (click to show all)" : "Click to skip deleted documents"}>
            <button
              onClick={() => setSkipDeleted(!skipDeleted)}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                skipDeleted 
                  ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-xs' 
                  : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Trash2 size={13} className={skipDeleted ? 'text-rose-600' : 'text-slate-400'} />
              <span>{skipDeleted ? 'Skipping Deleted' : 'Skip Deleted'}</span>
              <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px] font-bold ${skipDeleted ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-500'}`}>
                {skipDeleted ? '✓' : ''}
              </div>
            </button>
          </Tooltip>

          {/* Toggle View Mode (List vs Dash) */}
          <ReportViewModeToggle viewMode={viewMode} onChange={setViewMode} />

          {/* Refresh Button */}
          <Tooltip content="Refresh Report Data">
            <button
              onClick={fetchData}
              disabled={loading}
              className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </Tooltip>

          {/* Export Report Button */}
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

            {/* 2. Document Status */}
            <TopFilterDropdown
              label="Document Status"
              value={statusFilter}
              options={statusOptions}
              onChange={(val) => {
                setStatusFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[160px]"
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

      {/* Main Content Area (Full width) */}
      <div className="flex-1 flex flex-col relative overflow-hidden bg-white min-h-0">
          
          {viewMode === 'Chart' ? (
            /* ── ANALYSIS & KPI VIEW (When toggled to Charts) ── */
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              
              {/* Top Row: 6 KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <FileText size={14}/> Total Docs
                  </span>
                  <span className="text-2xl font-black text-slate-800">{summary.total}</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <CheckCircle2 size={14} className="text-emerald-500"/> Completed
                  </span>
                  <span className="text-2xl font-black text-emerald-600">{summary.completed}</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <RefreshCw size={14} className="text-blue-500"/> Processing
                  </span>
                  <span className="text-2xl font-black text-blue-600">{summary.processing}</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Clock size={14} className="text-amber-500"/> Pending
                  </span>
                  <span className="text-2xl font-black text-amber-600">{summary.pending}</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <XCircle size={14} className="text-rose-500"/> Failed
                  </span>
                  <span className="text-2xl font-black text-rose-600">{summary.failed}</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Trash2 size={14} className="text-slate-400"/> Deleted
                  </span>
                  <span className="text-2xl font-black text-slate-600">{summary.deleted}</span>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                {/* 1. Status Volume by Cabinet (5 per page with dynamic Y-axis 3, 6, 9...) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-800 font-bold mb-1">Status Volume by Cabinet</h3>
                    <p className="text-xs text-slate-400 mb-4">Breakdown of processing stages across cabinets (5 per page)</p>
                    <div className="h-64">
                      {paginatedCabinetStats.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={paginatedCabinetStats}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="cabinet" tick={{fontSize: 11}} stroke="#64748b" interval={0} />
                            <YAxis 
                              allowDecimals={false} 
                              domain={[0, cabMaxVal]} 
                              ticks={cabTicks} 
                              tick={{fontSize: 11}} 
                              stroke="#64748b" 
                            />
                            <RechartsTooltip content={<CustomChartTooltip />} cursor={{fill: '#f8fafc'}} />
                            <Legend wrapperStyle={{ fontSize: '11px' }}/>
                            <Bar dataKey="Completed" stackId="a" fill="#10b981" />
                            <Bar dataKey="Processing" stackId="a" fill="#3b82f6" />
                            <Bar dataKey="Pending" stackId="a" fill="#f59e0b" />
                            <Bar dataKey="Failed" stackId="a" fill="#f43f5e" />
                            <Bar dataKey="Deleted" stackId="a" fill="#94a3b8" />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                          No cabinet data available for selected filter
                        </div>
                      )}
                    </div>
                  </div>
                  <ChartPagination
                    currentPage={cabPage}
                    totalItems={chartData.allCabinetStats.length}
                    itemsPerPage={cabsPerPage}
                    onPageChange={setCabPage}
                    itemLabel="cabinets"
                  />
                </div>

                {/* 2. Status Distribution Pie (No congested text, legible percentages & rich legend) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-800 font-bold mb-1">Status Distribution</h3>
                    <p className="text-xs text-slate-400 mb-2">Percentage and volume breakdown of total documents</p>
                    <div className="h-64 flex items-center justify-center">
                      {chartData.pieData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie 
                              data={chartData.pieData} 
                              cx="50%"
                              cy="45%"
                              innerRadius={45} 
                              outerRadius={75} 
                              paddingAngle={3} 
                              dataKey="value"
                              label={({ percent, value }) => {
                                if (!value || value === 0) return '';
                                const pct = (percent * 100);
                                return pct >= 5 ? `${Math.round(pct)}%` : '';
                              }}
                              labelLine={false}
                            >
                              {chartData.pieData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <RechartsTooltip content={<CustomChartTooltip />} />
                            <Legend 
                              verticalAlign="bottom" 
                              height={38} 
                              iconType="circle" 
                              wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                              formatter={(value, entry) => {
                                  const list = chartData?.pieData || [];
                                  const item = (entry && entry.payload) || list.find(d => d.name === value) || {};
                                  const total = list.reduce((acc, curr) => acc + (curr.value || 0), 0);
                                  const val = item.value || 0;
                                  const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0';
                                  return (
                                    <span className="text-slate-700 font-medium">
                                      {value}: <span className="font-bold text-slate-900">{pct}%</span> ({val})
                                    </span>
                                  );
                                }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                          No document status data available
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

            </div>
          ) : (
            /* ── DEFAULT FRONTPAGE: TABLE VIEW (Clean direct table with inline filters) ── */
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              
              {/* Scrollable Table Container */}
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 shadow-3xs">
                    {/* Header Row 1: Column Names */}
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="py-3.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">CABINET NAME</th>
                      <th className="py-3.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">DOCUMENT NAME</th>
                      <th className="py-3.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">DOCUMENT TYPE</th>
                      <th className="py-3.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">DOCUMENT SOURCE</th>
                      <th className="py-3.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">STATUS</th>
                      <th className="py-3.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-700 border-r border-slate-200">FILE SIZE</th>
                      <th className="py-3.5 px-3 text-xs font-bold uppercase tracking-wider text-slate-700">UPLOADED AT</th>
                    </tr>
                    {/* Header Row 2: Per-column Search Inputs */}
                    <tr className="bg-slate-50/70 border-b border-slate-200">
                      <th className="p-1.5 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter cabinet..."
                          value={columnFilters.cabinet_name}
                          onChange={(e) => { setColumnFilters(prev => ({ ...prev, cabinet_name: e.target.value })); setCurrentPage(1); }}
                          className={getFilterInputClass(columnFilters.cabinet_name)}
                        />
                      </th>
                      <th className="p-1.5 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter doc..."
                          value={columnFilters.document_name}
                          onChange={(e) => { setColumnFilters(prev => ({ ...prev, document_name: e.target.value })); setCurrentPage(1); }}
                          className={getFilterInputClass(columnFilters.document_name)}
                        />
                      </th>
                      <th className="p-1.5 border-r border-slate-200">
                        <select
                          value={columnFilters.document_type}
                          onChange={(e) => { setColumnFilters(prev => ({ ...prev, document_type: e.target.value })); setCurrentPage(1); }}
                          className={getFilterInputClass(columnFilters.document_type)}
                        >
                          <option value="">All Types</option>
                          <option value="Excel">Excel</option>
                          <option value="Word">Word</option>
                          <option value="PDF">PDF</option>
                          <option value="PowerPoint">PowerPoint</option>
                          <option value="Image">Image</option>
                          <option value="Text">Text</option>
                          <option value="Other">Other</option>
                        </select>
                      </th>
                      <th className="p-1.5 border-r border-slate-200">
                        <select
                          value={columnFilters.source_type}
                          onChange={(e) => { setColumnFilters(prev => ({ ...prev, source_type: e.target.value })); setCurrentPage(1); }}
                          className={getFilterInputClass(columnFilters.source_type)}
                        >
                          <option value="">All Sources</option>
                          <option value="Manual">Manual</option>
                          <option value="Zoho">Zoho</option>
                          <option value="Google">Google</option>
                          <option value="Outlook">Outlook</option>
                        </select>
                      </th>
                      <th className="p-1.5 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter status..."
                          value={columnFilters.status}
                          onChange={(e) => { setColumnFilters(prev => ({ ...prev, status: e.target.value })); setCurrentPage(1); }}
                          className={getFilterInputClass(columnFilters.status)}
                        />
                      </th>
                      <th className="p-1.5 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter size..."
                          value={columnFilters.file_size_mb}
                          onChange={(e) => { setColumnFilters(prev => ({ ...prev, file_size_mb: e.target.value })); setCurrentPage(1); }}
                          className={getFilterInputClass(columnFilters.file_size_mb)}
                        />
                      </th>
                      <th className="p-1.5">
                        <input
                          type="text"
                          placeholder="Filter uploaded date..."
                          value={columnFilters.created_at}
                          onChange={(e) => { setColumnFilters(prev => ({ ...prev, created_at: e.target.value })); setCurrentPage(1); }}
                          className={getFilterInputClass(columnFilters.created_at)}
                        />
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400">
                          <div className="flex items-center justify-center gap-2">
                            <RefreshCw size={16} className="animate-spin text-blue-500" />
                            <span>Loading report data...</span>
                          </div>
                        </td>
                      </tr>
                    ) : paginatedData.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                          No documents found matching the selected criteria.
                        </td>
                      </tr>
                    ) : (
                      paginatedData.map((row) => (
                        <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-3 px-4 font-medium text-slate-600">
                            {highlightMatch(row.cabinet_name || 'General', columnFilters.cabinet_name)}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800 max-w-xs truncate" title={row.document_name}>
                            {highlightMatch(row.document_name || '—', columnFilters.document_name)}
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium">
                            {highlightMatch(getDocumentType(row), columnFilters.document_type)}
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium">
                            {highlightMatch(getDocumentSource(row.source_type || row.document_source), columnFilters.source_type)}
                          </td>
                          <td className="py-3 px-4">
                            {renderStatusBadge(row.status)}
                          </td>
                          <td className="py-3 px-4 text-slate-500">
                            {highlightMatch(row.file_size_mb ? `${row.file_size_mb} MB` : '—', columnFilters.file_size_mb)}
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap text-xs">
                            {(row.uploaded_at || row.created_at) 
                              ? highlightMatch(new Date(row.uploaded_at || row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }), columnFilters.created_at) 
                              : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Pagination Bar */}
              <div className="h-12 border-t border-x border-slate-200 bg-white px-4 flex items-center justify-between text-xs text-slate-500 shrink-0">
                <div>
                  Showing {filteredData.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-
                  {Math.min(currentPage * itemsPerPage, filteredData.length)} of {filteredData.length} Results
                </div>

                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronsLeft size={15} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft size={15} />
                    </button>
                  </Tooltip>

                  <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-bold border border-slate-200">
                    {currentPage} / {totalPages}
                  </span>

                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronsRight size={15} />
                    </button>
                  </Tooltip>
                </div>
              </div>

            </div>
          )}

        </div>

    </div>
  );
}
