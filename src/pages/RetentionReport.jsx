import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Clock, 
  CheckCircle2, XCircle, AlertCircle, FileText, ChevronDown, Eye, 
  Calendar, Bell, Shield, Trash2, Database, HardDrive, LayoutList
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  Legend, ResponsiveContainer, PieChart, Pie, Cell, ComposedChart, Line
} from 'recharts';
import { SidebarDateRangeFilter, CustomChartTooltip, ChartPagination } from '../components/common/ReportSidebarDateFilter';

// Custom Dropdown Component

// Custom Dropdown Component exactly matching WorkflowReport (in-flow expansion pushes content down)
const CustomDropdown = ({ label, value, options, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find(o => o.value === value) || options[0];

  return (
    <div className="mb-6" ref={dropdownRef}>
      <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">{label}</label>
      <div className="relative">
        <div 
          className="w-full bg-white border border-slate-300 rounded-md p-2 text-slate-700 text-sm shadow-sm cursor-pointer flex justify-between items-center hover:border-primary-400 transition-colors"
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className="truncate pr-2">{selectedOption?.label}</span>
          <ChevronDown size={14} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
        {isOpen && (
          <div className="mt-1 bg-white border border-slate-200 rounded-md shadow-inner max-h-60 overflow-y-auto py-1">
            {options.map((opt, i) => (
              <div 
                key={i} 
                className={`px-3 py-2 text-sm cursor-pointer transition-colors ${value === opt.value ? 'bg-primary-50 text-primary-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'}`}
                onClick={() => { onChange(opt.value); setIsOpen(false); }}
              >
                {opt.label}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Helper to highlight matching letters entered in search filters
const highlightMatch = (text, query) => {
  if (!query || text === undefined || text === null) return text || '-';
  const str = String(text);
  const q = String(query).trim();
  if (!q) return str;

  try {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = str.split(regex);
    if (parts.length === 1) return str;

    return parts.map((part, idx) => 
      regex.test(part) ? (
        <span key={idx} className="bg-amber-200 text-amber-950 font-bold px-0.5 rounded-xs">
          {part}
        </span>
      ) : (
        part
      )
    );
  } catch (e) {
    return str;
  }
};

export default function RetentionReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); // 'Table' or 'Chart'
  
  // Data states
  const [cabinets, setCabinets] = useState([]);
  const [detailedData, setDetailedData] = useState([]);
  
  // Primary Filters (ordered as requested)
  const [statusFilter, setStatusFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cabinetFilter, setCabinetFilter] = useState('all');
  
  // Column-Level Search Filters
  const [columnFilters, setColumnFilters] = useState({
    document_name: '',
    cabinet_name: '',
    policy_creator: '',
    status: '',
    expiry_date: '',
    days_remaining: '',
    action_taken: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  useEffect(() => {
    fetchCabinets();
    fetchData();
  }, []);

  useEffect(() => {
    fetchData();
    setCurrentPage(1); 
  }, [cabinetFilter]);

  const fetchCabinets = async () => {
    try {
      const res = await APIbridge.getRetentionCabinets();
      setCabinets(res.data || []);
    } catch (error) {
      console.error('Failed to fetch retention cabinets:', error);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = {};
      if (cabinetFilter !== 'all') params.cabinetId = cabinetFilter;
      const res = await APIbridge.getAllRetentionDetails(params);
      setDetailedData(res.data || []);
    } catch (error) {
      console.error('Failed to fetch retention details:', error);
    } finally {
      setTimeout(() => setLoading(false), 200);
    }
  };

  const handleRefresh = () => {
    fetchData();
    fetchCabinets();
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  // Filter Dropdown Options (Policy Disabled removed per user instruction)
  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Active Retained', label: 'Active Retained' },
    { value: 'Expiring Soon', label: 'Expiring Soon (Notice)' },
    { value: 'Pending Auto-Trash', label: 'Pending Auto-Trash' },
    { value: 'Auto-Trashed', label: 'Auto-Trashed' },
    { value: 'Audit History', label: 'Retention Config (Audit)' }
  ];

  const cabinetOptions = useMemo(() => [
    { value: 'all', label: 'All Cabinets' },
    ...cabinets.filter(c => c.retention_policy_enabled).map(c => ({ value: c.cabinet_id.toString(), label: c.cabinet_name }))
  ], [cabinets]);

  // Local filtering based on all criteria
  const isAuditView = statusFilter === 'Audit History';

  const filteredData = useMemo(() => {
    let data = detailedData;
    
    if (statusFilter !== 'All' && statusFilter !== 'Audit History') {
      data = data.filter(row => row.status === statusFilter);
    }

    if (fromDate) {
      const from = new Date(fromDate).getTime();
      data = data.filter(row => new Date(row.document_created_at).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      data = data.filter(row => new Date(row.document_created_at).getTime() <= to.getTime());
    }

    return data.filter(row => {
      if (columnFilters.document_name && !row.document_name?.toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.cabinet_name && !row.cabinet_name?.toLowerCase().includes(columnFilters.cabinet_name.toLowerCase())) return false;
      if (columnFilters.policy_creator && !row.policy_creator?.toLowerCase().includes(columnFilters.policy_creator.toLowerCase())) return false;
      if (columnFilters.status && !row.status?.toLowerCase().includes(columnFilters.status.toLowerCase())) return false;
      if (columnFilters.expiry_date) {
        const expStr = row.expiry_date ? new Date(row.expiry_date).toLocaleDateString().toLowerCase() : 'n/a';
        if (!expStr.includes(columnFilters.expiry_date.toLowerCase())) return false;
      }
      if (columnFilters.days_remaining) {
        const daysStr = row.days_remaining !== null ? String(row.days_remaining) : '';
        if (!daysStr.includes(columnFilters.days_remaining)) return false;
      }
      return true;
    });
  }, [detailedData, statusFilter, fromDate, toDate, columnFilters]);

  // Cabinet Retention Audit Trail History
  const auditTrailData = useMemo(() => {
    let history = [];
    let list = cabinets;
    if (cabinetFilter !== 'all') {
      list = list.filter(c => c.cabinet_id.toString() === cabinetFilter.toString());
    }

    list.forEach(c => {
      const ruleDesc = c.retention_policy_enabled 
        ? `${c.retention_time_period} ${c.retention_time_unit} (${c.expiry_based_on || 'Upload Date'})`
        : 'N/A';

      if (c.audit_history && Array.isArray(c.audit_history) && c.audit_history.length > 0) {
        c.audit_history.forEach((log, idx) => {
          history.push({
            id: `${c.cabinet_id}_${idx}_${log.action_date}`,
            cabinet_id: c.cabinet_id,
            cabinet_name: c.cabinet_name,
            retention_rule: ruleDesc,
            action_taken: log.action_taken || 'Retention Updated',
            description: log.description || '',
            status: log.status || (c.retention_policy_enabled ? 'Enabled' : 'Disabled'),
            performed_by: log.performed_by || c.created_by || 'System',
            action_date: log.action_date || c.created_at || new Date().toISOString()
          });
        });
      } else {
        history.push({
          id: `${c.cabinet_id}_init`,
          cabinet_id: c.cabinet_id,
          cabinet_name: c.cabinet_name,
          retention_rule: ruleDesc,
          action_taken: c.retention_policy_enabled ? 'Retention Configuration Initialized' : 'Cabinet Created without Retention',
          description: c.retention_policy_enabled ? 'Retention policy active' : 'No retention policy',
          status: c.retention_policy_enabled ? 'Enabled' : 'Disabled',
          performed_by: c.created_by || 'System',
          action_date: c.retention_on_date || c.created_at || new Date().toISOString()
        });
      }
    });

    if (columnFilters.cabinet_name) {
      const q = columnFilters.cabinet_name.toLowerCase();
      history = history.filter(h => h.cabinet_name?.toLowerCase().includes(q));
    }
    if (columnFilters.action_taken) {
      const q = columnFilters.action_taken.toLowerCase();
      history = history.filter(h => h.action_taken?.toLowerCase().includes(q));
    }
    if (columnFilters.policy_creator) {
      const q = columnFilters.policy_creator.toLowerCase();
      history = history.filter(h => h.performed_by?.toLowerCase().includes(q));
    }
    if (columnFilters.status) {
      const q = columnFilters.status.toLowerCase();
      if (q === 'enabled') {
        history = history.filter(h => h.status?.toLowerCase() === 'enabled' || h.action_taken?.includes('ON'));
      } else if (q === 'disabled') {
        history = history.filter(h => h.status?.toLowerCase() === 'disabled' || h.action_taken?.includes('OFF'));
      } else {
        history = history.filter(h => h.status?.toLowerCase().includes(q) || h.action_taken?.toLowerCase().includes(q));
      }
    }

    if (fromDate) {
      const from = new Date(fromDate).getTime();
      history = history.filter(h => new Date(h.action_date).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      history = history.filter(h => new Date(h.action_date).getTime() <= to.getTime());
    }

    return history.sort((a, b) => new Date(b.action_date).getTime() - new Date(a.action_date).getTime());
  }, [cabinets, cabinetFilter, fromDate, toDate, columnFilters]);

  // Pagination calculations
  const totalPages = Math.ceil((isAuditView ? auditTrailData.length : filteredData.length) / itemsPerPage) || 1;
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const dataToPaginate = isAuditView ? auditTrailData : filteredData;
    return dataToPaginate.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, auditTrailData, currentPage, isAuditView]);

  // KPI Calculations & Visual Chart Datasets
  const { kpis, chartData } = useMemo(() => {
    let totalMonitored = 0;
    let activeSafe = 0;
    let expiringSoon = 0;
    let pendingTrash = 0;
    let autoTrashed = 0;
    let storageCleanedBytes = 0;

    const cabinetStats = {};
    const expiryBuckets = {
      '0-7 Days': 0,
      '8-15 Days': 0,
      '16-30 Days': 0,
      '31-60 Days': 0,
      '61-90 Days': 0,
      '90+ Days': 0
    };

    filteredData.forEach(row => {
      const cab = row.cabinet_name || 'Other';
      if (!cabinetStats[cab]) {
        cabinetStats[cab] = { cabinet: cab, Safe: 0, Expiring: 0, Trashed: 0 };
      }

      if (row.retention_policy_enabled) {
        totalMonitored++;
        if (row.status === 'Active Retained') {
          activeSafe++;
          cabinetStats[cab].Safe++;
          
          if (row.days_remaining !== null) {
            if (row.days_remaining <= 7) expiryBuckets['0-7 Days']++;
            else if (row.days_remaining <= 15) expiryBuckets['8-15 Days']++;
            else if (row.days_remaining <= 30) expiryBuckets['16-30 Days']++;
            else if (row.days_remaining <= 60) expiryBuckets['31-60 Days']++;
            else if (row.days_remaining <= 90) expiryBuckets['61-90 Days']++;
            else expiryBuckets['90+ Days']++;
          }
        } else if (row.status === 'Expiring Soon') {
          expiringSoon++;
          cabinetStats[cab].Expiring++;
          expiryBuckets['0-7 Days']++;
        } else if (row.status === 'Pending Auto-Trash') {
          pendingTrash++;
          expiryBuckets['0-7 Days']++;
        } else if (row.status === 'Auto-Trashed') {
          autoTrashed++;
          cabinetStats[cab].Trashed++;
          storageCleanedBytes += Number(row.file_size || 0);
        }
      }
    });

    const mbCleaned = (storageCleanedBytes / (1024 * 1024)).toFixed(2);

    return {
      kpis: {
        totalMonitored,
        activeSafe,
        expiringSoon,
        pendingTrash,
        autoTrashed,
        storageCleanedFormatted: `${mbCleaned} MB`
      },
      chartData: {
        cabinetStats: Object.values(cabinetStats),
        expiryForecast: Object.entries(expiryBuckets).map(([bucket, count]) => ({
          range: bucket,
          documents: count
        })),
        pieData: [
          { name: 'Active Safe', value: activeSafe, color: '#10b981' },
          { name: 'Expiring Soon', value: expiringSoon, color: '#f59e0b' },
          { name: 'Pending Trash', value: pendingTrash, color: '#f97316' },
          { name: 'Auto-Trashed', value: autoTrashed, color: '#f43f5e' }
        ].filter(p => p.value > 0)
      }
    };
  }, [filteredData]);

  const [cabinetPage, setCabinetPage] = useState(1);
  const paginatedCabinetStats = useMemo(() => {
    const list = chartData.cabinetStats || [];
    const start = (cabinetPage - 1) * 5;
    return list.slice(start, start + 5);
  }, [chartData.cabinetStats, cabinetPage]);

  // Reset cabinet page on filter changes
  useEffect(() => {
    setCabinetPage(1);
  }, [cabinetFilter, statusFilter, fromDate, toDate]);

  // Excel Export Handler matching WorkflowReport style
  const exportToExcel = () => {
    let exportRows = [];

    if (isAuditView) {
      exportRows = auditTrailData.map(log => ({
        'Cabinet Name': log.cabinet_name,
        'Retention Rule': log.retention_rule,
        'Audit Action Taken': log.action_taken,
        'Audit Status': log.status,
        'Performed By': log.performed_by,
        'Action Date & Time': log.action_date ? new Date(log.action_date).toLocaleString() : 'N/A'
      }));
    } else {
      exportRows = filteredData.map(d => ({
        'Document ID': d.document_id,
        'Document Name': d.document_name,
        'Cabinet Name': d.cabinet_name,
        'Policy Initiator': d.policy_creator,
        'Policy Rule': d.retention_policy_enabled ? `${d.retention_time_period} ${d.retention_time_unit} after ${d.expiry_based_on}` : 'No Retention',
        'Notice Alert Due Date': d.scheduled_notice_date ? new Date(d.scheduled_notice_date).toLocaleDateString() : 'N/A',
        'Notice Alert Sent Date': d.notice_sent_at ? new Date(d.notice_sent_at).toLocaleString() : 'Pending',
        'Deletion Due Date': d.expiry_date ? new Date(d.expiry_date).toLocaleDateString() : 'N/A',
        'Days Remaining': d.days_remaining !== null ? d.days_remaining : (d.days_since_trashed !== null ? `Trashed ${d.days_since_trashed}d ago` : 'N/A'),
        'Lifecycle Status': d.status,
        'Owner': d.document_owner,
        'Document Upload Date': d.document_created_at ? new Date(d.document_created_at).toLocaleString() : 'N/A'
      }));
    }

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, isAuditView ? 'Retention_Audit_History' : 'Retention_Policy_Report');
    XLSX.writeFile(wb, `Retention_Policy_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    // Hard-fixed wrapper to absolutely prevent outer scrolling and fill 100% of workspace
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Fixed Header matching WorkflowReport */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0 shadow-sm z-30">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate('/reports')} 
            className="p-1.5 hover:bg-slate-100 rounded text-slate-500 transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Back to Reports"
          >
            <ArrowLeft size={18} strokeWidth={2} /> 
          </button>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <h1 className="text-lg font-bold text-slate-800 tracking-tight flex items-center gap-2">
              <Clock size={18} className="text-slate-700 shrink-0" />
              Retention Policy Report
            </h1>
          </div>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto pl-4">
          {/* Toggle View Mode (List vs Dash) */}
          <ReportViewModeToggle viewMode={viewMode} onChange={setViewMode} />
          
          <button 
            onClick={handleRefresh} 
            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0 cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-primary-600' : 'group-hover:text-primary-600'} />
          </button>
          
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

      {/* Main Body: Fixed Left Sidebar + Scrollable Table/Content */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        
        {/* Fixed Left Sidebar */}
        <div className="w-64 bg-slate-50 border-r border-slate-200 flex flex-col overflow-y-auto shrink-0 z-20">
          <div className="p-5 pb-20">
            
            {/* 1. Retention Status */}
            <CustomDropdown 
              label="Retention Status"
              value={statusFilter}
              options={statusOptions}
              onChange={(val) => { setStatusFilter(val); setCurrentPage(1); }}
            />

            {/* 2. Date Range */}
            <SidebarDateRangeFilter
              label="Date Range"
              fromDate={fromDate}
              toDate={toDate}
              setFromDate={setFromDate}
              setToDate={setToDate}
              onDateChange={() => setCurrentPage(1)}
            />

            {/* 3. Cabinet */}
            <CustomDropdown 
              label="Cabinet"
              value={cabinetFilter}
              options={cabinetOptions}
              onChange={(val) => { setCabinetFilter(val); setCurrentPage(1); }}
            />

            {/* 4. Reset All Filters at Bottom */}
            {(statusFilter !== 'All' || cabinetFilter !== 'all' || fromDate || toDate || Object.values(columnFilters).some(v => v !== '')) && (
              <button
                onClick={() => {
                  setStatusFilter('All');
                  setCabinetFilter('all');
                  setFromDate('');
                  setToDate('');
                  setColumnFilters({ document_name: '', cabinet_name: '', policy_creator: '', status: '', expiry_date: '', days_remaining: '', action_taken: '' });
                  setCurrentPage(1);
                }}
                className="w-full py-2 px-3 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors shadow-3xs cursor-pointer"
              >
                Reset All Filters
              </button>
            )}

          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col relative overflow-hidden bg-white min-h-0">
          
          {/* REPORT VIEW (CHARTS) */}
          {viewMode === 'Chart' && statusFilter !== 'Audit History' ? (
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              
              {/* KPI Cards Row (inside report view as requested) */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Database size={14}/> Monitored Docs
                  </span>
                  <span className="text-2xl font-bold text-slate-800">{kpis.totalMonitored}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <CheckCircle2 size={14} className="text-emerald-500"/> Active Retained
                  </span>
                  <span className="text-2xl font-bold text-emerald-600">{kpis.activeSafe}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Bell size={14} className="text-amber-500"/> Expiring Soon
                  </span>
                  <span className="text-2xl font-bold text-amber-600">{kpis.expiringSoon}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Trash2 size={14} className="text-rose-500"/> Auto-Trashed
                  </span>
                  <span className="text-2xl font-bold text-rose-600">{kpis.autoTrashed}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <HardDrive size={14} className="text-sky-500"/> Storage Cleaned
                  </span>
                  <span className="text-2xl font-bold text-sky-700">{kpis.storageCleanedFormatted}</span>
                </div>
              </div>

              {/* Row 1: Expiration Forecast + Status Pie */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-700 font-bold mb-1">Upcoming Expiration Forecast</h3>
                    <p className="text-xs text-slate-400 mb-4">Projected document auto-trash count across upcoming days</p>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData.expiryForecast}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                          <XAxis dataKey="range" tick={{ fontSize: 11 }} stroke="#64748b" />
                          <YAxis tick={{ fontSize: 11 }} stroke="#64748b" allowDecimals={false} />
                          <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                          <Bar dataKey="documents" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Documents" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-700 font-bold">Retention Status Breakdown</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {chartData.pieData.reduce((acc, c) => acc + (c.value || 0), 0)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-4">Percentage of documents by current lifecycle status</p>
                  </div>
                  <div className="h-64 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie 
                          data={chartData.pieData.filter(d => d.value > 0)} 
                          cx="50%"
                          cy="50%"
                          innerRadius={45} 
                          outerRadius={70} 
                          paddingAngle={3} 
                          dataKey="value"
                          label={({ percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                          labelLine={false}
                        >
                          {chartData.pieData.filter(d => d.value > 0).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Legend 
                          verticalAlign="bottom" 
                          height={32} 
                          iconType="circle" 
                          wrapperStyle={{ fontSize: '11px' }}
                          formatter={(value) => {
                            const total = chartData.pieData.reduce((acc, c) => acc + (c.value || 0), 0);
                            const item = chartData.pieData.find(d => d.name === value);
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
              </div>

              {/* Row 2: Cabinet Retention Distribution */}
              <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-slate-700 font-bold">Retention by Cabinet</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {chartData.cabinetStats.length} Cabinets
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mb-4">Comparative distribution of active, expiring, and auto-trashed files per cabinet</p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={paginatedCabinetStats} margin={{ top: 15, right: 20, left: 0, bottom: 45 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                        <XAxis dataKey="cabinet" tick={{ fontSize: 11 }} stroke="#64748b" />
                        <YAxis tick={{ fontSize: 11 }} stroke="#64748b" allowDecimals={false} />
                        <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                        <Legend verticalAlign="top" align="center" wrapperStyle={{ fontSize: '11px', paddingBottom: '12px' }}/>
                        <Bar dataKey="Safe" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} name="Active Safe" />
                        <Bar dataKey="Expiring" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} name="Expiring Soon" />
                        <Bar dataKey="Trashed" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} name="Auto-Trashed" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <ChartPagination
                  currentPage={cabinetPage}
                  totalItems={chartData.cabinetStats.length}
                  itemsPerPage={5}
                  onPageChange={setCabinetPage}
                  itemLabel="cabinets"
                />
              </div>

            </div>
          ) : (
            // DATA TABLE VIEW (Filled, only rows scrollable)
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left border-collapse min-w-max">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-300">
                    {isAuditView ? (
                      /* Cabinet Audit Trail Headers with Top Filter Row */
                      <>
                        <tr>
                          <th className="px-3 py-2 text-[11px] uppercase tracking-wider font-bold text-slate-700 border-r border-slate-300">Cabinet Name</th>
                          <th className="px-3 py-2 text-[11px] uppercase tracking-wider font-bold text-slate-700 border-r border-slate-300">Retention Rule</th>
                          <th className="px-3 py-2 text-[11px] uppercase tracking-wider font-bold text-slate-700 border-r border-slate-300">Audit Action Taken</th>
                          <th className="px-3 py-2 text-[11px] uppercase tracking-wider font-bold text-slate-700 border-r border-slate-300 text-center">Audit Status</th>
                          <th className="px-3 py-2 text-[11px] uppercase tracking-wider font-bold text-slate-700 border-r border-slate-300">Performed By</th>
                          <th className="px-3 py-2 text-[11px] uppercase tracking-wider font-bold text-slate-700">Action Date & Time</th>
                        </tr>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          {/* Cabinet Name Filter */}
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.cabinet_name} 
                              onChange={e => handleColumnFilterChange('cabinet_name', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.cabinet_name 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter cabinet..." 
                            />
                          </td>

                          {/* Retention Rule */}
                          <td className="p-1 border-r border-slate-200 bg-slate-100/50"></td>

                          {/* Action Taken Filter */}
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.action_taken || ''} 
                              onChange={e => handleColumnFilterChange('action_taken', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.action_taken 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter action..." 
                            />
                          </td>

                          {/* Audit Status Dropdown Selector (Enabled / Disabled / All) */}
                          <td className="p-1 border-r border-slate-200">
                            <select
                              value={columnFilters.status}
                              onChange={e => handleColumnFilterChange('status', e.target.value)}
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors cursor-pointer ${
                                columnFilters.status 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white text-slate-700 font-medium'
                              }`}
                            >
                              <option value="">All Status</option>
                              <option value="Enabled">Enabled</option>
                              <option value="Disabled">Disabled</option>
                            </select>
                          </td>

                          {/* Performed By Filter */}
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.policy_creator} 
                              onChange={e => handleColumnFilterChange('policy_creator', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.policy_creator 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter user..." 
                            />
                          </td>

                          {/* Action Date */}
                          <td className="p-1 border-slate-200 bg-slate-100/50"></td>
                        </tr>
                      </>
                    ) : (
                      /* Document Table Headers matching WorkflowReport */
                      <>
                        <tr className="bg-slate-100">
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200">Document Name</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200">Cabinet Name</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200">Policy Initiator</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200">Retention Rule</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200">Notice Alert Date</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200">Deletion Due Date</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200 text-center">Days Remaining</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-slate-200 text-center">Status</th>
                          <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 text-center">Action</th>
                        </tr>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.document_name} 
                              onChange={e => handleColumnFilterChange('document_name', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.document_name 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter doc..." 
                            />
                          </td>
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.cabinet_name} 
                              onChange={e => handleColumnFilterChange('cabinet_name', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.cabinet_name 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter cabinet..." 
                            />
                          </td>
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.policy_creator} 
                              onChange={e => handleColumnFilterChange('policy_creator', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.policy_creator 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter initiator..." 
                            />
                          </td>
                          <td className="p-1 border-r border-slate-200 bg-slate-100/50"></td>
                          <td className="p-1 border-r border-slate-200 bg-slate-100/50"></td>
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.expiry_date} 
                              onChange={e => handleColumnFilterChange('expiry_date', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.expiry_date 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter expiry..." 
                            />
                          </td>
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.days_remaining} 
                              onChange={e => handleColumnFilterChange('days_remaining', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.days_remaining 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Days..." 
                            />
                          </td>
                          <td className="p-1 border-r border-slate-200">
                            <input 
                              type="text" 
                              value={columnFilters.status} 
                              onChange={e => handleColumnFilterChange('status', e.target.value)} 
                              className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                                columnFilters.status 
                                  ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                                  : 'border-slate-300 focus:border-primary-500 bg-white'
                              }`}
                              placeholder="Filter status..." 
                            />
                          </td>
                          <td className="p-1 border-slate-200 bg-slate-100/50"></td>
                        </tr>
                      </>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {loading ? (
                      <tr>
                        <td colSpan="9" className="p-16 text-center text-slate-400">
                          <RefreshCw size={32} className="animate-spin mx-auto text-primary-500 mb-3" />
                          <span className="font-medium">Loading retention records...</span>
                        </td>
                      </tr>
                    ) : isAuditView ? (
                      paginatedData.length === 0 ? (
                        <tr><td colSpan="6" className="p-12 text-center text-slate-400">No retention audit records found.</td></tr>
                      ) : (
                        paginatedData.map((log, idx) => (
                          <tr key={log.id || `${log.cabinet_id}_${idx}`} className="hover:bg-slate-50 transition-colors border-b border-slate-200">
                            {/* Cabinet Name */}
                            <td className="px-3 py-2 text-slate-800 font-medium whitespace-nowrap border-r border-slate-200 flex items-center gap-1.5">
                              <Shield size={14} className={log.status === 'Enabled' || log.action_taken?.includes('ON') ? "text-emerald-600" : "text-slate-400"} />
                              {highlightMatch(log.cabinet_name, columnFilters.cabinet_name)}
                            </td>

                            {/* Retention Rule */}
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200">
                              {log.retention_rule}
                            </td>

                            {/* Audit Action Taken */}
                            <td className="px-3 py-2 whitespace-nowrap border-r border-slate-200 font-medium">
                              <span className={
                                log.action_taken?.includes('ON') 
                                  ? 'text-emerald-700 font-semibold' 
                                  : log.action_taken?.includes('OFF') 
                                  ? 'text-rose-700 font-semibold' 
                                  : 'text-slate-700 font-medium'
                              }>
                                {highlightMatch(log.action_taken, columnFilters.action_taken)}
                              </span>
                            </td>

                            {/* Audit Status */}
                            <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                              <span className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] ${
                                log.status === 'Enabled' || log.action_taken?.includes('ON')
                                  ? 'bg-emerald-100 text-emerald-700' 
                                  : log.status === 'Disabled' || log.action_taken?.includes('OFF')
                                  ? 'bg-rose-100 text-rose-700' 
                                  : 'bg-slate-100 text-slate-700'
                              }`}>
                                {log.status}
                              </span>
                            </td>

                            {/* Performed By */}
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap border-r border-slate-200">
                              {highlightMatch(log.performed_by, columnFilters.policy_creator)}
                            </td>

                            {/* Action Date & Time */}
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap text-[11px] font-medium">
                              {log.action_date ? new Date(log.action_date).toLocaleString() : '-'}
                            </td>
                          </tr>
                        ))
                      )
                    ) : paginatedData.length === 0 ? (
                      <tr><td colSpan="9" className="p-12 text-center text-slate-400">No matching retention records found.</td></tr>
                    ) : (
                      paginatedData.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 transition-colors">
                          {/* Document Name */}
                          <td className="px-3 py-2 text-primary-700 font-medium whitespace-nowrap border-r border-slate-100 max-w-[220px] truncate" title={row.document_name}>
                            {highlightMatch(row.document_name, columnFilters.document_name)}
                          </td>

                          {/* Cabinet Name */}
                          <td className="px-3 py-2 text-slate-700 font-semibold whitespace-nowrap border-r border-slate-100">
                            {highlightMatch(row.cabinet_name, columnFilters.cabinet_name)}
                          </td>

                          {/* Policy Initiator */}
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-100">
                            {highlightMatch(row.policy_creator, columnFilters.policy_creator)}
                          </td>

                          {/* Retention Rule */}
                          <td className="px-3 py-2 text-slate-700 whitespace-nowrap border-r border-slate-100 font-medium">
                            {row.retention_policy_enabled ? `${row.retention_time_period} ${row.retention_time_unit} (${row.expiry_based_on})` : 'Disabled'}
                          </td>

                          {/* Notice Alert Date */}
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap text-[11px] border-r border-slate-100">
                            {row.retention_policy_enabled ? (
                              row.notice_sent_at ? (
                                <div className="flex flex-col">
                                  <span className="flex items-center gap-1 font-bold text-amber-700">
                                    <Bell size={12} className="text-amber-500 fill-amber-500 shrink-0" />
                                    Alert Sent: {new Date(row.notice_sent_at).toLocaleDateString()}
                                  </span>
                                  {row.scheduled_notice_date && (
                                    <span className="text-[10px] text-slate-400">Due: {new Date(row.scheduled_notice_date).toLocaleDateString()}</span>
                                  )}
                                </div>
                              ) : row.scheduled_notice_date ? (
                                <div className="flex items-center gap-1 text-slate-600">
                                  <Clock size={12} className="text-slate-400 shrink-0" />
                                  <span>Due: {new Date(row.scheduled_notice_date).toLocaleDateString()}</span>
                                </div>
                              ) : '-'
                            ) : '-'}
                          </td>

                          {/* Deletion Due Date */}
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap text-[11px] border-r border-slate-100">
                            {row.expiry_date ? highlightMatch(new Date(row.expiry_date).toLocaleDateString(), columnFilters.expiry_date) : '-'}
                          </td>

                          {/* Days Remaining / Aging */}
                          <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-100">
                            {row.is_trashed ? (
                              <span className="px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] bg-rose-100 text-rose-700">
                                Trashed {row.days_since_trashed !== null ? `${row.days_since_trashed}d ago` : ''}
                              </span>
                            ) : row.days_remaining !== null ? (
                              <span className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] ${
                                row.days_remaining <= 7 ? 'bg-rose-100 text-rose-700' :
                                row.days_remaining <= 30 ? 'bg-amber-100 text-amber-700' :
                                'bg-emerald-100 text-emerald-700'
                              }`}>
                                {highlightMatch(`${row.days_remaining} Days Left`, columnFilters.days_remaining)}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          {/* Status Badge */}
                          <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-100">
                            <span className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] ${
                              row.status === 'Active Retained' ? 'bg-emerald-100 text-emerald-700' :
                              row.status === 'Expiring Soon' ? 'bg-amber-100 text-amber-700' :
                              row.status === 'Pending Auto-Trash' ? 'bg-orange-100 text-orange-700' :
                              row.status === 'Auto-Trashed' ? 'bg-rose-100 text-rose-700' :
                              'bg-slate-100 text-slate-700'
                            }`}>
                              {highlightMatch(row.status, columnFilters.status)}
                            </span>
                          </td>

                          {/* Eye Action */}
                          <td className="px-3 py-2 text-center whitespace-nowrap">
                            <button
                              onClick={() => navigate(`/documents/${row.document_id || row.document_name}`)}
                              className="p-1.5 text-slate-600 hover:text-slate-950 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors inline-flex items-center justify-center cursor-pointer shadow-3xs"
                              title="Open Document"
                            >
                              <Eye size={15} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              
              {/* Pagination Controls - ERP Style Flush matching WorkflowReport */}
              {!loading && totalPages > 0 && (
                <div className="bg-slate-50 border-t border-x border-slate-200 px-3 py-1 flex items-center justify-between shrink-0 text-xs">
                  <div className="text-slate-600 font-medium ml-2">
                    Showing {(isAuditView ? auditTrailData.length : filteredData.length) === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, isAuditView ? auditTrailData.length : filteredData.length)} of {isAuditView ? auditTrailData.length : filteredData.length} Results
                  </div>
                  <div className="flex items-center gap-0">
                    <button 
                      onClick={() => setCurrentPage(1)} 
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 cursor-pointer"
                    >
                      <ChevronsLeft size={14} />
                    </button>
                    <button 
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} 
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 cursor-pointer"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    
                    <div className="px-2 py-0.5 bg-white border border-slate-300 text-slate-800 rounded font-bold mx-1">
                      {currentPage}
                    </div>
                    
                    <button 
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} 
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 cursor-pointer"
                    >
                      <ChevronRight size={14} />
                    </button>
                    <button 
                      onClick={() => setCurrentPage(totalPages)} 
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 cursor-pointer"
                    >
                      <ChevronsRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
