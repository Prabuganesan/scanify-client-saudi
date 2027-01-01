import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FileSearch, 
  ExternalLink, ChevronDown, ChevronUp, Database, Users, Shield, Clock, FileText, Calendar,
  Filter, RotateCcw
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  Legend, ResponsiveContainer, PieChart, Pie, Cell 
} from 'recharts';
import { formatDateTime, formatDate, formatTimeWithSeconds } from '../utils/dateUtils';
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

export default function AccessLogs() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); // 'Table' or 'Chart'

  // Data state
  const [logs, setLogs] = useState([]);

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  // Primary Applied Filters
  const [actionFilter, setActionFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cabinetFilter, setCabinetFilter] = useState('all');

  const handleResetFilters = () => {
    setActionFilter('All');
    setCabinetFilter('all');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      workspace: '',
      cabinet: '',
      document_name: '',
      version: '',
      user: '',
      role: '',
      ip_address: '',
      date: ''
    });
    setCurrentPage(1);
    setCabPage(1);
    setTrendPage(1);
  };

  const hasActiveFilters = Boolean(
    actionFilter !== 'All' || 
    cabinetFilter !== 'all' || 
    fromDate || 
    toDate
  );

  // Column-Level Search Filters
  const [columnFilters, setColumnFilters] = useState({
    workspace: '',
    cabinet: '',
    document_name: '',
    version: '',
    user: '',
    role: '',
    ip_address: '',
    date: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [cabPage, setCabPage] = useState(1);
  const [trendPage, setTrendPage] = useState(1);
  const itemsPerPage = 15;

  useEffect(() => {
    fetchLogs();
  }, []);

  useEffect(() => {
    setCabPage(1);
    setTrendPage(1);
    setCurrentPage(1);
  }, [cabinetFilter, actionFilter, fromDate, toDate]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await APIbridge.getLogs({
        page: 1,
        limit: 1000,
        type: 'access'
      });
      setLogs(res.data || []);
    } catch (err) {
      console.error('Failed to fetch access logs:', err);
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

  // Helper to extract log properties with snake_case and camelCase fallbacks
  const getLogMeta = (log) => {
    const m = log?.metadata || {};
    return {
      workspaceName: m.workspaceName || m.workspace_name || m.workspace || '',
      cabinetName: m.cabinetName || m.cabinet_name || m.cabinet || '',
      documentName: m.documentName || m.document_name || m.fileName || m.name || '',
      documentId: m.documentId || m.document_id || m.id || null,
      version: m.version !== undefined && m.version !== null ? m.version : null
    };
  };

  // Extract unique cabinets from logs
  const cabinetOptions = useMemo(() => {
    const set = new Set();
    logs.forEach(log => {
      const name = getLogMeta(log).cabinetName;
      if (name) set.add(name);
    });
    return [
      { value: 'all', label: 'All Cabinets' },
      ...Array.from(set).sort().map(c => ({ value: c, label: c }))
    ];
  }, [logs]);

  const actionOptions = [
    { value: 'All', label: 'All Actions' },
    { value: 'VIEW', label: 'View / Preview' },
    { value: 'DOWNLOAD', label: 'Download' },
    { value: 'OPEN', label: 'Open Document' }
  ];

  // Local filtering based on all criteria
  const filteredLogs = useMemo(() => {
    // Only include logs that have document or cabinet information (exclude system workflow API calls without document context)
    let data = logs.filter(log => {
      const meta = getLogMeta(log);
      return Boolean(meta.documentName || meta.documentId || meta.cabinetName);
    });

    if (actionFilter !== 'All') {
      const af = actionFilter.toLowerCase();
      data = data.filter(log => (log.action || '').toLowerCase().includes(af));
    }

    if (cabinetFilter !== 'all') {
      const cf = cabinetFilter.toLowerCase();
      data = data.filter(log => getLogMeta(log).cabinetName.toLowerCase() === cf);
    }

    if (fromDate) {
      const from = new Date(fromDate).getTime();
      data = data.filter(log => new Date(log.created_at).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      data = data.filter(log => new Date(log.created_at).getTime() <= to.getTime());
    }

    return data.filter(log => {
      const meta = getLogMeta(log);
      if (columnFilters.workspace && !meta.workspaceName.toLowerCase().includes(columnFilters.workspace.toLowerCase())) return false;
      if (columnFilters.cabinet && !meta.cabinetName.toLowerCase().includes(columnFilters.cabinet.toLowerCase())) return false;
      if (columnFilters.document_name && !meta.documentName.toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.version) {
        const verStr = meta.version !== null ? String(Number(meta.version).toFixed(1)) : '1.0';
        if (!verStr.includes(columnFilters.version)) return false;
      }
      if (columnFilters.user) {
        const u = ((log.username || '') + ' ' + (log.user_email || '')).toLowerCase();
        if (!u.includes(columnFilters.user.toLowerCase())) return false;
      }
      if (columnFilters.role && !(log.role || '').toLowerCase().includes(columnFilters.role.toLowerCase())) return false;
      if (columnFilters.ip_address && !(log.ip_address || '').toLowerCase().includes(columnFilters.ip_address.toLowerCase())) return false;
      if (columnFilters.date) {
        const dateStr = log.created_at ? formatDateTime(log.created_at).toLowerCase() : '';
        if (!dateStr.includes(columnFilters.date.toLowerCase())) return false;
      }
      return true;
    });
  }, [logs, actionFilter, cabinetFilter, fromDate, toDate, columnFilters]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const paginatedLogs = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredLogs.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredLogs, currentPage]);

  // KPI Calculations & Visual Chart Datasets
  const { kpis, chartData } = useMemo(() => {
    const cabinetCounts = {};
    const roleCounts = {};
    const dailyCounts = {};
    const uniqueDocs = new Set();
    const uniqueUsers = new Set();

    filteredLogs.forEach(log => {
      const cab = log.metadata?.cabinetName || 'Unknown Cabinet';
      cabinetCounts[cab] = (cabinetCounts[cab] || 0) + 1;

      const role = log.role || 'user';
      roleCounts[role] = (roleCounts[role] || 0) + 1;

      if (log.metadata?.documentId || log.metadata?.documentName) {
        uniqueDocs.add(log.metadata?.documentId || log.metadata?.documentName);
      }
      if (log.user_email) {
        uniqueUsers.add(log.user_email);
      }

      if (log.created_at) {
        const d = new Date(log.created_at);
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dailyCounts[dateKey] = (dailyCounts[dateKey] || 0) + 1;
      }
    });

    const cabinetStats = Object.entries(cabinetCounts)
      .map(([cabinet, count]) => ({ cabinet, count }))
      .sort((a, b) => b.count - a.count)
      ;

    const rolePieData = Object.entries(roleCounts).map(([role, value]) => ({
      name: role.replace('_', ' ').toUpperCase(),
      value
    }));

    const trendData = Object.entries(dailyCounts)
      .sort((a, b) => new Date(a[0]) - new Date(b[0]))
      
      .map(([dateKey, accesses]) => {
        const d = new Date(dateKey);
        return {
          date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
          accesses
        };
      });

    return {
      kpis: {
        totalAccesses: filteredLogs.length,
        uniqueDocuments: uniqueDocs.size,
        uniqueUsers: uniqueUsers.size,
        topCabinet: cabinetStats[0]?.cabinet || '-'
      },
      chartData: {
        cabinetStats,
        rolePieData,
        trendData
      }
    };
  }, [filteredLogs]);

  // Slices for Access Logs Charts (5 cabinets per page, 7 days per page)
  const cabsPerPage = 5;
  const paginatedCabinetStats = useMemo(() => {
    return (chartData.cabinetStats || []).slice((cabPage - 1) * cabsPerPage, cabPage * cabsPerPage);
  }, [chartData.cabinetStats, cabPage]);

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
  const paginatedTrend = useMemo(() => {
    return (chartData.trendData || []).slice((trendPage - 1) * daysPerPage, trendPage * daysPerPage);
  }, [chartData.trendData, trendPage]);

  const { trendMaxVal, trendTicks } = useMemo(() => {
    let max = 0;
    paginatedTrend.forEach(t => {
      if (t.accesses > max) max = t.accesses;
    });
    const ceiling = Math.max(6, Math.ceil(max / 3) * 3);
    const ticks = [];
    const step = ceiling <= 12 ? 3 : Math.ceil(ceiling / 4 / 3) * 3;
    for (let i = 0; i <= ceiling; i += step) {
      ticks.push(i);
    }
    return { trendMaxVal: ceiling, trendTicks: ticks };
  }, [paginatedTrend]);

  // Export to Excel handler
  const exportToExcel = () => {
    const exportRows = filteredLogs.map(log => {
      const meta = getLogMeta(log);
      return {
        'Workspace': meta.workspaceName || '-',
        'Cabinet': meta.cabinetName || '-',
        'Document Name': meta.documentName || '-',
        'Document ID': meta.documentId || '-',
        'Version': meta.version !== null ? Number(meta.version).toFixed(1) : '1.0',
        'Action': log.action || 'VIEW_DOCUMENT',
        'Accessed By (Name)': log.username || '-',
        'Accessed By (Email)': log.user_email || '-',
        'Role': log.role || 'user',
        'IP Address': log.ip_address || 'localhost',
        'Accessed At': log.created_at ? formatDateTime(log.created_at) : '-'
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Access_Logs');
    XLSX.writeFile(wb, `Access_Logs_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

  const getRoleBadge = (role) => {
    const cleanRole = String(role || 'user').toLowerCase();
    switch (cleanRole) {
      case 'super_admin': return <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded text-[11px] font-semibold">Super Admin</span>;
      case 'org_admin':   return <span className="bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold">Admin</span>;
      case 'user':        return <span className="bg-slate-50 text-slate-700 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold">User</span>;
      case 'system':      return <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded text-[11px] font-semibold">System</span>;
      default:            return <span className="bg-slate-50 text-slate-600 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold">{role}</span>;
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
              <FileSearch size={18} className="text-slate-700 shrink-0" />
              Access Logs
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

            {/* 2. Action Type */}
            <TopFilterDropdown
              label="Action Type"
              value={actionFilter}
              options={actionOptions}
              onChange={(val) => {
                setActionFilter(val);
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
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Database size={14} className="text-indigo-500" /> Total Accesses
                  </span>
                  <span className="text-2xl font-bold text-slate-800">{kpis.totalAccesses}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <FileText size={14} className="text-emerald-500" /> Unique Documents
                  </span>
                  <span className="text-2xl font-bold text-emerald-600">{kpis.uniqueDocuments}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Users size={14} className="text-amber-500" /> Active Users
                  </span>
                  <span className="text-2xl font-bold text-amber-600">{kpis.uniqueUsers}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Shield size={14} className="text-sky-500" /> Top Cabinet
                  </span>
                  <span className="text-lg font-bold text-slate-800 truncate" title={kpis.topCabinet}>{kpis.topCabinet}</span>
                </div>
              </div>

              {/* Row 1: Accesses by Cabinet + Role Breakdown */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                {/* 1. Document Accesses by Cabinet (5 per page with pagination) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-800 font-bold mb-1">Document Accesses by Cabinet</h3>
                    <p className="text-xs text-slate-400 mb-4">Volume of access requests per cabinet (5 per page)</p>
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
                              tick={{ fontSize: 11 }} 
                              stroke="#64748b" 
                            />
                            <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                            <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} name="Accesses" />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                          No cabinet access data available
                        </div>
                      )}
                    </div>
                  </div>
                  <ChartPagination
                    currentPage={cabPage}
                    totalItems={chartData.cabinetStats.length}
                    itemsPerPage={cabsPerPage}
                    onPageChange={setCabPage}
                    itemLabel="cabinets"
                  />
                </div>

                {/* 2. Access by User Role (Total count badge + formatted percentage slices and legend) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-800 font-bold">Access by User Role</h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {kpis.totalAccesses} Total Accesses
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-2">Distribution of events based on accessor role</p>
                    <div className="h-64 flex items-center justify-center">
                      {chartData.rolePieData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie 
                              data={chartData.rolePieData} 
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
                              {chartData.rolePieData.map((entry, index) => (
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
                                  const list = chartData?.rolePieData || [];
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
                          No role access data available
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Recent Access Activity Trend (7 days per page with pagination, non-decimal Y-axis) */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="text-slate-800 font-bold mb-1">Recent Access Activity Trend</h3>
                  <p className="text-xs text-slate-400 mb-4">Daily access events volume (7 days per page)</p>
                  <div className="h-64">
                    {paginatedTrend.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={paginatedTrend}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748b" interval={0} />
                          <YAxis 
                            allowDecimals={false} 
                            domain={[0, trendMaxVal]} 
                            ticks={trendTicks} 
                            stroke="#64748b" 
                            tick={{ fontSize: 11 }} 
                          />
                          <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                          <Bar dataKey="accesses" fill="#0ea5e9" radius={[4, 4, 0, 0]} name="Access Events" />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                        No access trend data available for selected period
                      </div>
                    )}
                  </div>
                </div>
                <ChartPagination
                  currentPage={trendPage}
                  totalItems={chartData.trendData.length}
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
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Document Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100 text-center">Version</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Accessed By</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Role</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">IP Address</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Accessed At</th>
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

                      {/* Document Name Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.document_name} 
                          onChange={e => handleColumnFilterChange('document_name', e.target.value)} 
                          className={getFilterInputClass(columnFilters.document_name)}
                          placeholder="Filter document..." 
                        />
                      </td>

                      {/* Version Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.version} 
                          onChange={e => handleColumnFilterChange('version', e.target.value)} 
                          className={getFilterInputClass(columnFilters.version, 'text-center')}
                          placeholder="Ver..." 
                        />
                      </td>

                      {/* Accessed By Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.user} 
                          onChange={e => handleColumnFilterChange('user', e.target.value)} 
                          className={getFilterInputClass(columnFilters.user)}
                          placeholder="Filter user / email..." 
                        />
                      </td>

                      {/* Role Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.role} 
                          onChange={e => handleColumnFilterChange('role', e.target.value)} 
                          className={getFilterInputClass(columnFilters.role)}
                          placeholder="Filter role..." 
                        />
                      </td>

                      {/* IP Address Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.ip_address} 
                          onChange={e => handleColumnFilterChange('ip_address', e.target.value)} 
                          className={getFilterInputClass(columnFilters.ip_address)}
                          placeholder="Filter IP..." 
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
                          <p className="font-semibold">Loading access logs...</p>
                        </td>
                      </tr>
                    ) : paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="px-4 py-16 text-center text-slate-400">
                          <FileSearch size={32} className="mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                          <p className="text-slate-600 font-medium">No access logs match your filter criteria.</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedLogs.map((log, idx) => {
                        const meta = getLogMeta(log);
                        return (
                          <tr key={log.id || idx} className="hover:bg-slate-50 transition-colors">
                            <td className="px-3 py-2 text-slate-700 font-medium border-r border-slate-200 max-w-[150px] truncate" title={meta.workspaceName}>
                              {highlightMatch(meta.workspaceName || '-', columnFilters.workspace)}
                            </td>
                            <td className="px-3 py-2 text-slate-700 font-medium border-r border-slate-200 max-w-[150px] truncate" title={meta.cabinetName}>
                              {highlightMatch(meta.cabinetName || '-', columnFilters.cabinet)}
                            </td>
                            <td className="px-3 py-2 text-slate-900 font-semibold border-r border-slate-200 max-w-[220px] truncate" title={meta.documentName}>
                              {highlightMatch(meta.documentName || '-', columnFilters.document_name)}
                            </td>
                            <td className="px-3 py-2 text-center text-slate-600 font-mono border-r border-slate-200">
                              Version {highlightMatch(meta.version !== null ? Number(meta.version).toFixed(1) : '1.0', columnFilters.version)}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-200">
                              <div className="font-semibold text-slate-800 leading-tight">
                                {highlightMatch(log.username || log.user_email?.split('@')[0] || '-', columnFilters.user)}
                              </div>
                              <div className="text-[11px] text-slate-400 leading-tight">
                                {highlightMatch(log.user_email || '', columnFilters.user)}
                              </div>
                            </td>
                            <td className="px-3 py-2 border-r border-slate-200">
                              {getRoleBadge(log.role)}
                            </td>
                            <td className="px-3 py-2 text-slate-600 font-mono text-[11px] border-r border-slate-200">
                              {highlightMatch(log.ip_address || 'localhost', columnFilters.ip_address)}
                            </td>
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200">
                              {highlightMatch(log.created_at ? formatDateTime(log.created_at) : '-', columnFilters.date)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              {meta.documentId ? (
                                <Tooltip content="Open Document">
                                  <button 
                                    onClick={() => navigate(`/documents/${meta.documentId}`)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded border border-primary-200 transition-colors cursor-pointer"
                                  >
                                    <ExternalLink size={12} />
                                    View
                                  </button>
                                </Tooltip>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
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
    </div>
  );
}
