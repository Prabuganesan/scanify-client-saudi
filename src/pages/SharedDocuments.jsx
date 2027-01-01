import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Send, 
  Eye, X, ChevronDown, ChevronUp, Database, Users, CheckCircle2, FileText, Mail, Filter, RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  Legend, ResponsiveContainer, PieChart, Pie, Cell 
} from 'recharts';
import { formatDateTime } from '../utils/dateUtils';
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

export default function SharedDocuments() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); // 'Table' or 'Chart'

  // Data state
  const [logs, setLogs] = useState([]);

  // Detail Modal State
  const [selectedReport, setSelectedReport] = useState(null);

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  // Primary Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cabinetFilter, setCabinetFilter] = useState('all');

  const handleResetFilters = () => {
    setStatusFilter('All');
    setCabinetFilter('all');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      workspace: '',
      cabinet: '',
      document_name: '',
      shared_to: '',
      file_type: '',
      shared_by: '',
      status: '',
      date: ''
    });
    setCurrentPage(1);
    setCabPage(1);
    setTrendPage(1);
  };

  const hasActiveFilters = Boolean(
    statusFilter !== 'All' || 
    cabinetFilter !== 'all' || 
    fromDate || 
    toDate
  );

  // Column-Level Search Filters
  const [columnFilters, setColumnFilters] = useState({
    workspace: '',
    cabinet: '',
    document_name: '',
    shared_to: '',
    file_type: '',
    shared_by: '',
    status: '',
    date: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Chart Paginator States
  const [cabPage, setCabPage] = useState(1);
  const [trendPage, setTrendPage] = useState(1);

  useEffect(() => {
    fetchLogs();
  }, []);

  useEffect(() => {
    setCabPage(1);
    setTrendPage(1);
    setCurrentPage(1);
  }, [cabinetFilter, statusFilter, fromDate, toDate]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await APIbridge.getSharedDocumentsReport({
        page: 1,
        limit: 1000
      });
      setLogs(res.data || []);
    } catch (err) {
      console.error('Failed to fetch shared documents report:', err);
    } finally {
      setTimeout(() => setLoading(false), 200);
    }
  };

  const handleRefresh = () => {
    fetchLogs();
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  // Extract unique cabinets from logs
  const cabinetOptions = useMemo(() => {
    const set = new Set();
    logs.forEach(log => {
      const name = log.cabinet_name;
      if (name) set.add(name);
    });
    return [
      { value: 'all', label: 'All Cabinets' },
      ...Array.from(set).sort().map(c => ({ value: c, label: c }))
    ];
  }, [logs]);

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'SENT', label: 'Sent' },
    { value: 'DELIVERED', label: 'Delivered' },
    { value: 'PENDING', label: 'Pending' },
    { value: 'FAILED', label: 'Failed' }
  ];

  // Local filtering based on all criteria
  const filteredLogs = useMemo(() => {
    let data = logs;

    if (statusFilter !== 'All') {
      const sf = statusFilter.toLowerCase();
      data = data.filter(log => (log.status || '').toLowerCase().includes(sf));
    }

    if (cabinetFilter !== 'all') {
      data = data.filter(log => (log.cabinet_name || '').toLowerCase() === cabinetFilter.toLowerCase());
    }

    if (fromDate) {
      const from = new Date(fromDate).getTime();
      data = data.filter(log => new Date(log.created_at || log.shared_at).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      data = data.filter(log => new Date(log.created_at || log.shared_at).getTime() <= to.getTime());
    }

    return data.filter(log => {
      if (columnFilters.workspace && !(log.workspace_name || '').toLowerCase().includes(columnFilters.workspace.toLowerCase())) return false;
      if (columnFilters.cabinet && !(log.cabinet_name || '').toLowerCase().includes(columnFilters.cabinet.toLowerCase())) return false;
      if (columnFilters.document_name && !(log.document_name || '').toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.shared_to) {
        const recipientsStr = Array.isArray(log.shared_to) ? log.shared_to.join(', ').toLowerCase() : String(log.shared_to || '').toLowerCase();
        if (!recipientsStr.includes(columnFilters.shared_to.toLowerCase())) return false;
      }
      if (columnFilters.file_type && !(log.file_type || '').toLowerCase().includes(columnFilters.file_type.toLowerCase())) return false;
      if (columnFilters.shared_by && !(log.shared_by || '').toLowerCase().includes(columnFilters.shared_by.toLowerCase())) return false;
      if (columnFilters.status && !(log.status || '').toLowerCase().includes(columnFilters.status.toLowerCase())) return false;
      if (columnFilters.date) {
        const query = columnFilters.date.trim().toLowerCase();
        const rawDate = log.shared_at || log.created_at;
        const formatted = rawDate ? formatDateTime(rawDate).toLowerCase() : '';
        const iso = rawDate ? String(rawDate).toLowerCase() : '';
        const queryNorm = query.replace(/\//g, '-');
        const formattedNorm = formatted.replace(/\//g, '-');
        const isoNorm = iso.replace(/\//g, '-');
        if (!formatted.includes(query) && !iso.includes(query) && !formattedNorm.includes(queryNorm) && !isoNorm.includes(queryNorm)) return false;
      }
      return true;
    });
  }, [logs, statusFilter, cabinetFilter, fromDate, toDate, columnFilters]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const paginatedLogs = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredLogs.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredLogs, currentPage]);

  // KPI Calculations & Visual Chart Datasets
  const { kpis, chartData } = useMemo(() => {
    const cabinetCounts = {};
    const fileTypeCounts = {};
    const dailyCounts = {};
    const uniqueDocs = new Set();
    const uniqueRecipients = new Set();
    let totalRecipientsCount = 0;
    let deliveredCount = 0;

    filteredLogs.forEach(log => {
      const cab = log.cabinet_name || 'Unknown Cabinet';
      cabinetCounts[cab] = (cabinetCounts[cab] || 0) + 1;

      const ft = log.file_type || 'Standard File';
      fileTypeCounts[ft] = (fileTypeCounts[ft] || 0) + 1;

      if (log.document_id || log.document_name) {
        uniqueDocs.add(log.document_id || log.document_name);
      }

      if (Array.isArray(log.shared_to)) {
        log.shared_to.forEach(email => {
          if (email) {
            uniqueRecipients.add(email.trim());
            totalRecipientsCount++;
          }
        });
      } else if (log.shared_to) {
        const parts = String(log.shared_to).split(',').map(s => s.trim()).filter(Boolean);
        parts.forEach(email => {
          uniqueRecipients.add(email);
          totalRecipientsCount++;
        });
      }

      const st = (log.status || '').toUpperCase();
      if (st === 'DELIVERED' || st === 'SENT' || st === 'SUCCESS') {
        deliveredCount++;
      }

      if (log.shared_at || log.created_at) {
        const d = new Date(log.shared_at || log.created_at);
        if (!isNaN(d.getTime())) {
          const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          dailyCounts[dateKey] = (dailyCounts[dateKey] || 0) + 1;
        }
      }
    });

    const allCabinetStats = Object.entries(cabinetCounts)
      .map(([cabinet, count]) => ({ cabinet, count }))
      .sort((a, b) => b.count - a.count);

    const fileTypePieData = Object.entries(fileTypeCounts).map(([type, value]) => ({
      name: type,
      value
    }));

    const allTrendStats = Object.entries(dailyCounts)
      .sort((a, b) => new Date(a[0]) - new Date(b[0]))
      .map(([dateKey, shares]) => {
        const d = new Date(dateKey);
        return {
          dateKey,
          date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
          shares
        };
      });

    const deliveryRate = filteredLogs.length > 0 
      ? Math.round((deliveredCount / filteredLogs.length) * 100) 
      : 100;

    return {
      kpis: {
        totalShares: filteredLogs.length,
        uniqueDocuments: uniqueDocs.size,
        totalRecipients: totalRecipientsCount,
        uniqueRecipients: uniqueRecipients.size,
        deliveredCount,
        deliveryRate: `${deliveryRate}%`
      },
      chartData: {
        allCabinetStats,
        fileTypePieData,
        allTrendStats
      }
    };
  }, [filteredLogs]);

  // Chart Slices & Multiples of 3 Y-Axis Scales
  const cabsPerPage = 5;
  const paginatedCabinetStats = useMemo(() => {
    return (chartData.allCabinetStats || []).slice((cabPage - 1) * cabsPerPage, cabPage * cabsPerPage);
  }, [chartData.allCabinetStats, cabPage]);

  const { cabMaxVal, cabTicks } = useMemo(() => {
    let max = 0;
    paginatedCabinetStats.forEach(c => {
      if (c.count > max) max = c.count;
    });
    const ceiling = Math.max(6, Math.ceil(max / 3) * 3);
    const ticks = [];
    const step = ceiling <= 12 ? 3 : Math.ceil(ceiling / 4 / 3) * 3;
    for (let i = 0; i <= ceiling; i += step) {
      ticks.push(i);
    }
    return { cabMaxVal: ceiling, cabTicks: ticks };
  }, [paginatedCabinetStats]);

  const daysPerPage = 7;
  const paginatedTrendStats = useMemo(() => {
    return (chartData.allTrendStats || []).slice((trendPage - 1) * daysPerPage, trendPage * daysPerPage);
  }, [chartData.allTrendStats, trendPage]);

  const { trendMaxVal, trendTicks } = useMemo(() => {
    let max = 0;
    paginatedTrendStats.forEach(t => {
      if (t.shares > max) max = t.shares;
    });
    const ceiling = Math.max(6, Math.ceil(max / 3) * 3);
    const ticks = [];
    const step = ceiling <= 12 ? 3 : Math.ceil(ceiling / 4 / 3) * 3;
    for (let i = 0; i <= ceiling; i += step) {
      ticks.push(i);
    }
    return { trendMaxVal: ceiling, trendTicks: ticks };
  }, [paginatedTrendStats]);

  // Export to Excel handler
  const exportToExcel = () => {
    const exportRows = filteredLogs.map(log => ({
      'Workspace': log.workspace_name || '-',
      'Cabinet': log.cabinet_name || '-',
      'Document Name': log.document_name || '-',
      'Document ID': log.document_id || '-',
      'Shared To': Array.isArray(log.shared_to) ? log.shared_to.join(', ') : (log.shared_to || '-'),
      'File Type': log.file_type || 'Standard File',
      'Shared By': log.shared_by || '-',
      'Status': log.status || 'SENT',
      'Shared At': log.shared_at ? new Date(log.shared_at).toLocaleString() : '-'
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Shared_Documents');
    XLSX.writeFile(wb, `Shared_Documents_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const PIE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9'];

  const getStatusBadge = (status) => {
    const st = String(status || 'SENT').toUpperCase();
    switch (st) {
      case 'DELIVERED':
      case 'SUCCESS':
        return <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-semibold">Delivered</span>;
      case 'SENT':
        return <span className="bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 rounded text-[11px] font-semibold">Sent</span>;
      case 'PENDING':
        return <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded text-[11px] font-semibold">Pending</span>;
      case 'FAILED':
        return <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded text-[11px] font-semibold">Failed</span>;
      default:
        return <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold">{status}</span>;
    }
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Fixed Header matching WorkflowReport */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0 shadow-sm z-30">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')} 
              className="p-1.5 hover:bg-slate-100 rounded text-slate-500 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={18} strokeWidth={2} /> 
            </button>
          </Tooltip>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <h1 className="text-lg font-bold text-slate-800 tracking-tight flex items-center gap-2">
              <Send size={18} className="text-slate-700 shrink-0" />
              Shared Documents
            </h1>
          </div>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto pl-4">
          {/* Toggle View Mode (List vs Dash) */}
          <ReportViewModeToggle viewMode={viewMode} onChange={setViewMode} />
          
          <Tooltip content="Refresh Report Data">
            <button 
              onClick={handleRefresh} 
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-primary-600' : 'group-hover:text-primary-600'} />
            </button>
          </Tooltip>
          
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

            {/* 2. Share Status */}
            <TopFilterDropdown
              label="Share Status"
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
          
          {/* REPORT VIEW (CHARTS) */}
          {viewMode === 'Chart' ? (
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                      <Send size={14} className="text-indigo-500" /> Total Shares
                    </span>
                    <span className="text-2xl font-black text-slate-800">{kpis.totalShares}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 mt-2">Overall share events</span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                      <FileText size={14} className="text-emerald-500" /> Unique Documents
                    </span>
                    <span className="text-2xl font-black text-emerald-600">{kpis.uniqueDocuments}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 mt-2">Distinct documents shared</span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5">
                        <Mail size={14} className="text-amber-500" /> Total Recipients
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        {kpis.uniqueRecipients} Unique
                      </span>
                    </div>
                    <span className="text-2xl font-black text-amber-600">{kpis.totalRecipients}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 mt-2">Overall recipient deliveries</span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                      <CheckCircle2 size={14} className="text-sky-500" /> Delivery Rate
                    </span>
                    <span className="text-2xl font-black text-sky-600">{kpis.deliveryRate}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 mt-2">{kpis.deliveredCount || 0} successful deliveries</span>
                </div>
              </div>

              {/* Row 1: Shares by Cabinet + File Type Breakdown */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                {/* 1. Documents Shared by Cabinet (5 per page with dynamic Y-axis 3, 6, 9, 12...) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-800 font-bold mb-1">Documents Shared by Cabinet</h3>
                    <p className="text-xs text-slate-400 mb-4">Volume of documents shared across cabinets (5 per page)</p>
                    <div className="h-64">
                      {paginatedCabinetStats.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={paginatedCabinetStats}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="cabinet" tick={{ fontSize: 11 }} stroke="#64748b" interval={0} />
                            <YAxis 
                              allowDecimals={false} 
                              domain={[0, cabMaxVal]} 
                              ticks={cabTicks} 
                              stroke="#64748b" 
                              tick={{ fontSize: 11 }} 
                            />
                            <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                            <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} name="Shares" />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                          No cabinet share data available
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

                {/* 2. Shared File Formats (Formatted slice percentages + interactive count legend) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-800 font-bold mb-1">Shared File Formats</h3>
                    <p className="text-xs text-slate-400 mb-2">Distribution of shared file formats</p>
                    <div className="h-64 flex items-center justify-center">
                      {chartData.fileTypePieData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie 
                              data={chartData.fileTypePieData} 
                              cx="50%"
                              cy="45%"
                              innerRadius={50} 
                              outerRadius={75} 
                              paddingAngle={4} 
                              dataKey="value"
                              label={({ percent, value }) => {
                                if (!value || value === 0) return '';
                                const pct = (percent * 100);
                                return pct < 1 && pct > 0 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`;
                              }}
                              labelLine={true}
                            >
                              {chartData.fileTypePieData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <RechartsTooltip content={<CustomChartTooltip />} />
                            <Legend 
                              verticalAlign="bottom" 
                              height={36} 
                              iconType="circle" 
                              wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                              formatter={(value, entry) => {
                                  const list = chartData?.fileTypePieData || [];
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
                          No file format data available
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Document Sharing Frequency (7 days per page, clean non-decimal integer Y-axis 3, 6, 9...) */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="text-slate-800 font-bold mb-1">Document Sharing Frequency</h3>
                  <p className="text-xs text-slate-400 mb-4">Daily share events volume (7 days per page)</p>
                  <div className="h-64">
                    {paginatedTrendStats.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={paginatedTrendStats}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748b" interval={0} />
                          <YAxis 
                            allowDecimals={false} 
                            domain={[0, trendMaxVal]} 
                            ticks={trendTicks} 
                            stroke="#64748b" 
                            tick={{ fontSize: 11 }} 
                          />
                          <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                          <Bar dataKey="shares" fill="#10b981" radius={[4, 4, 0, 0]} name="Shared Documents" />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                        No sharing frequency data available for selected period
                      </div>
                    )}
                  </div>
                </div>
                <ChartPagination
                  currentPage={trendPage}
                  totalItems={chartData.allTrendStats.length}
                  itemsPerPage={daysPerPage}
                  onPageChange={setTrendPage}
                  itemLabel="days"
                />
              </div>

            </div>
          ) : (
            // DATA TABLE VIEW
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left border-collapse min-w-max">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-300">
                    <tr>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Workspace</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Cabinet</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Document</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Shared To</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">File Type</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Shared By</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100 text-center">Status</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Shared At</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200 bg-slate-100 text-center">Action</th>
                    </tr>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {/* Workspace Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.workspace} 
                          onChange={e => handleColumnFilterChange('workspace', e.target.value)} 
                          className={getFilterInputClass(columnFilters.workspace)}
                          placeholder="Filter workspace..." 
                        />
                      </td>

                      {/* Cabinet Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.cabinet} 
                          onChange={e => handleColumnFilterChange('cabinet', e.target.value)} 
                          className={getFilterInputClass(columnFilters.cabinet)}
                          placeholder="Filter cabinet..." 
                        />
                      </td>

                      {/* Document Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.document_name} 
                          onChange={e => handleColumnFilterChange('document_name', e.target.value)} 
                          className={getFilterInputClass(columnFilters.document_name)}
                          placeholder="Filter document..." 
                        />
                      </td>

                      {/* Shared To Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.shared_to} 
                          onChange={e => handleColumnFilterChange('shared_to', e.target.value)} 
                          className={getFilterInputClass(columnFilters.shared_to)}
                          placeholder="Filter recipient..." 
                        />
                      </td>

                      {/* File Type Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.file_type} 
                          onChange={e => handleColumnFilterChange('file_type', e.target.value)} 
                          className={getFilterInputClass(columnFilters.file_type)}
                          placeholder="Filter type..." 
                        />
                      </td>

                      {/* Shared By Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.shared_by} 
                          onChange={e => handleColumnFilterChange('shared_by', e.target.value)} 
                          className={getFilterInputClass(columnFilters.shared_by)}
                          placeholder="Filter sender..." 
                        />
                      </td>

                      {/* Status Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.status} 
                          onChange={e => handleColumnFilterChange('status', e.target.value)} 
                          className={getFilterInputClass(columnFilters.status, 'text-center')}
                          placeholder="Status..." 
                        />
                      </td>

                      {/* Date Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.date} 
                          onChange={e => handleColumnFilterChange('date', e.target.value)} 
                          className={getFilterInputClass(columnFilters.date)}
                          placeholder="Filter date..." 
                        />
                      </td>

                      {/* Action column spacer */}
                      <td className="p-1 bg-slate-100/50"></td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 text-xs">
                    {loading && paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="px-4 py-16 text-center text-slate-500">
                          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary-600" />
                          <p className="font-semibold">Loading shared documents report...</p>
                        </td>
                      </tr>
                    ) : paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="px-4 py-16 text-center text-slate-400">
                          <Send size={32} className="mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                          <p className="text-slate-600 font-medium">No shared documents match your filter criteria.</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-3 py-2 text-slate-700 font-medium border-r border-slate-200 max-w-[150px] truncate" title={log.workspace_name}>
                            {highlightMatch(log.workspace_name || '-', columnFilters.workspace)}
                          </td>
                          <td className="px-3 py-2 text-slate-700 font-medium border-r border-slate-200 max-w-[150px] truncate" title={log.cabinet_name}>
                            {highlightMatch(log.cabinet_name || '-', columnFilters.cabinet)}
                          </td>
                          <td className="px-3 py-2 text-slate-900 font-semibold border-r border-slate-200 max-w-[200px] truncate" title={log.document_name}>
                            {highlightMatch(log.document_name || 'Deleted Document', columnFilters.document_name)}
                          </td>
                          <td className="px-3 py-2 border-r border-slate-200 max-w-[200px] truncate" title={Array.isArray(log.shared_to) ? log.shared_to.join(', ') : log.shared_to}>
                            <span className="text-indigo-600 font-medium">
                              {highlightMatch(Array.isArray(log.shared_to) ? log.shared_to.join(', ') : (log.shared_to || '-'), columnFilters.shared_to)}
                            </span>
                          </td>
                          <td className="px-3 py-2 border-r border-slate-200">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                              {highlightMatch(log.file_type || 'Standard File', columnFilters.file_type)}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-700 border-r border-slate-200 max-w-[150px] truncate" title={log.shared_by}>
                            {highlightMatch(log.shared_by || '-', columnFilters.shared_by)}
                          </td>
                          <td className="px-3 py-2 text-center border-r border-slate-200">
                            {getStatusBadge(log.status)}
                          </td>
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200">
                            {highlightMatch(log.shared_at ? formatDateTime(log.shared_at) : '-', columnFilters.date)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <Tooltip content="View Details">
                              <button 
                                onClick={() => setSelectedReport(log)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors cursor-pointer"
                              >
                                <Eye size={12} />
                                Details
                              </button>
                            </Tooltip>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Pagination Bar matching WorkflowReport */}
              <div className="bg-white border-t border-x border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-inner z-20">
                <div className="text-xs text-slate-500 font-medium">
                  Showing {filteredLogs.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, filteredLogs.length)} of {filteredLogs.length} entries
                </div>

                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>

                  <span className="text-xs font-semibold text-slate-700 px-2">
                    Page {currentPage} of {totalPages}
                  </span>

                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronsRight size={16} />
                    </button>
                  </Tooltip>
                </div>
              </div>

            </div>
          )}

        </div>

      {/* Share Report Modal fully preserved */}
      <AnimatePresence>
        {selectedReport && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
                    <Send className="text-indigo-600" size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-800 leading-tight">Share Report Details</h2>
                    <p className="text-xs text-slate-500">Document share event audit breakdown</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedReport(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Document Share Details */}
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 border-b border-slate-100 pb-2">
                        Document Details
                      </h3>
                      <dl className="space-y-2 text-xs">
                        <div className="grid grid-cols-3 gap-2">
                          <dt className="text-slate-500 font-medium">Workspace</dt>
                          <dd className="text-slate-800 col-span-2 font-semibold">{selectedReport.workspace_name || '-'}</dd>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <dt className="text-slate-500 font-medium">Cabinet</dt>
                          <dd className="text-slate-800 col-span-2 font-semibold">{selectedReport.cabinet_name || '-'}</dd>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <dt className="text-slate-500 font-medium">Document</dt>
                          <dd className="text-slate-800 col-span-2 font-semibold">{selectedReport.document_name || 'Deleted Document'}</dd>
                        </div>
                      </dl>
                    </div>

                    <div>
                      <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 border-b border-slate-100 pb-2">
                        Action Details
                      </h3>
                      <dl className="space-y-2 text-xs">
                        <div className="grid grid-cols-3 gap-2">
                          <dt className="text-slate-500 font-medium">Shared By</dt>
                          <dd className="text-slate-800 col-span-2 font-semibold">{selectedReport.shared_by}</dd>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <dt className="text-slate-500 font-medium">Shared At</dt>
                          <dd className="text-slate-800 col-span-2">
                            {new Date(selectedReport.shared_at).toLocaleString('en-GB', {
                              day: '2-digit', month: 'short', year: 'numeric',
                              hour: '2-digit', minute: '2-digit', second: '2-digit'
                            })}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {/* Share Details */}
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 border-b border-slate-100 pb-2 flex items-center justify-between">
                        <span>Share Details</span>
                        {getStatusBadge(selectedReport.status)}
                      </h3>
                      <dl className="space-y-3 text-xs">
                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                          <dt className="text-[10px] text-slate-400 font-bold mb-1 uppercase tracking-wide">File Format</dt>
                          <dd className="text-slate-800 font-semibold">{selectedReport.file_type || 'Standard File'}</dd>
                        </div>
                        
                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                          <dt className="text-[10px] text-slate-400 font-bold mb-2 uppercase tracking-wide">Recipients</dt>
                          <dd className="space-y-1.5 max-h-40 overflow-y-auto">
                            {Array.isArray(selectedReport.shared_to) ? (
                              selectedReport.shared_to.map((email, idx) => (
                                <div key={idx} className="text-xs text-indigo-700 bg-white px-2.5 py-1 rounded border border-indigo-100 flex items-center gap-2">
                                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500"></div>
                                  {email}
                                </div>
                              ))
                            ) : (
                              <div className="text-xs text-indigo-700 bg-white px-2.5 py-1 rounded border border-indigo-100 flex items-center gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500"></div>
                                {selectedReport.shared_to || '-'}
                              </div>
                            )}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
                <button
                  onClick={() => setSelectedReport(null)}
                  className="px-4 py-1.5 bg-white border border-slate-200 text-slate-600 rounded text-xs font-semibold hover:bg-slate-100 hover:text-slate-800 transition-colors shadow-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
