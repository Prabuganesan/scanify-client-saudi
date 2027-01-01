import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  ChevronDown, ChevronUp, Eye, Terminal, Clock, ShieldCheck, Folder, Users, Calendar, Database, Filter, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import ErpLogDetailModal from '../components/documents/ErpLogDetailModal';
import Tooltip from '../components/common/Tooltip';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell, ComposedChart, Line
} from 'recharts';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle,
  ChartPagination 
} from '../components/common/ReportSidebarDateFilter';

export default function ErpApiLogsReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Chart'
  const [logs, setLogs] = useState([]);
  const [envUsers, setEnvUsers] = useState([]);
  const [selectedLog, setSelectedLog] = useState(null);
  const [sapStatus, setSapStatus] = useState({
    isActive: true,
    label: 'SAP Active'
  });

  // Left Sidebar Filters: Status, Date Range, Cabinet, Environment User/Role
  const [statusFilter, setStatusFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [systemCabinets, setSystemCabinets] = useState([]);
  const [userRoleFilter, setUserRoleFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  const handleResetFilters = () => {
    setStatusFilter('All');
    setCabinetFilter('All');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      status_code: '',
      invoice_number: '',
      document_name: '',
      type: '',
      cabinet_name: '',
      user_role: '',
      requested_at: '',
      request_status: '',
      execution_time: ''
    });
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    statusFilter !== 'All' || 
    cabinetFilter !== 'All' || 
    fromDate || 
    toDate
  );

  // Column Filters for Table View (Requested By removed, user_role added)
  const [columnFilters, setColumnFilters] = useState({
    status_code: '',
    invoice_number: '',
    document_name: '',
    type: '',
    cabinet_name: '',
    user_role: '',
    requested_at: '',
    request_status: '',
    execution_time: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const [res, intgRes, sysCabinets] = await Promise.all([
        APIbridge.getErpApiLogsReport(),
        APIbridge.client.get('/org/integrations').catch(() => null),
        APIbridge.getCabinets().catch(() => [])
      ]);
      const rawLogs = res?.logs || [];
      setLogs(rawLogs);
      setEnvUsers(res?.environment_users || []);
      setSystemCabinets(Array.isArray(sysCabinets) ? sysCabinets : (sysCabinets?.data || []));
      if (intgRes?.data && Array.isArray(intgRes.data)) {
        const sap = intgRes.data.find(i => i.integration_key === 'sap' || i.integration_key === 'sap_b1');
        if (sap) {
          const isEnabled = Boolean(sap.is_enabled);
          setSapStatus({
            isActive: isEnabled,
            label: isEnabled ? 'SAP' : 'SAP Inactive'
          });
        }
      }
    } catch (err) {
      console.error('Failed to load ERP API Logs:', err);
    } finally {
      setTimeout(() => setLoading(false), 150);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  // Unique Options for Cabinets
  const uniqueCabinets = useMemo(() => {
    const cabs = new Set();
    logs.forEach(l => { if (l.cabinet_name) cabs.add(l.cabinet_name); });
    return Array.from(cabs).sort();
  }, [logs]);

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: '201', label: '201 Created (Success)' },
    { value: '200', label: '200 OK (Success)' },
    { value: 'Error', label: 'Failed (Errors)' }
  ];

  const cabinetOptions = useMemo(() => {
    const nameSet = new Set();
    (systemCabinets || []).forEach(c => {
      const n = c.name || c.cabinet_name;
      if (n) nameSet.add(n);
    });
    (uniqueCabinets || []).forEach(n => {
      if (n) nameSet.add(n);
    });
    const list = Array.from(nameSet).sort((a, b) => a.localeCompare(b));
    return [
      { value: 'All', label: 'All Cabinets' },
      ...list.map(c => ({ value: c, label: c }))
    ];
  }, [uniqueCabinets, systemCabinets]);

  const selectedCabinetObj = useMemo(() => {
    if (cabinetFilter === 'All') return null;
    return (systemCabinets || []).find(c => (c.name || c.cabinet_name) === cabinetFilter);
  }, [cabinetFilter, systemCabinets]);

  // Environment Users (Admin / Subuser)
  const userRoleOptions = useMemo(() => {
    const list = [
      { value: 'All', label: 'All Environment Roles' },
      { value: 'Admin', label: 'Admin Users' },
      { value: 'Subuser', label: 'Subusers' }
    ];
    (envUsers || []).forEach(u => {
      list.push({
        value: u.email,
        label: `${u.email} (${u.role})`
      });
    });
    return list;
  }, [envUsers]);

  // Filtering Logic
  const filteredLogs = useMemo(() => {
    let data = logs;

    // Sidebar: Status
    if (statusFilter !== 'All') {
      if (statusFilter === '201') data = data.filter(l => l.status_code === 201);
      else if (statusFilter === '200') data = data.filter(l => l.status_code === 200);
      else if (statusFilter === 'Error') data = data.filter(l => l.status_code >= 400 || l.request_status === 'Failed');
    }

    // Sidebar: Cabinet Filter
    if (cabinetFilter !== 'All') {
      data = data.filter(l => l.cabinet_name === cabinetFilter);
    }

    // Sidebar: User Role / Environment User
    if (userRoleFilter !== 'All') {
      if (userRoleFilter === 'Admin' || userRoleFilter === 'Subuser') {
        data = data.filter(l => l.user_role === userRoleFilter);
      } else {
        data = data.filter(l => l.user_email === userRoleFilter);
      }
    }

    // Sidebar: Date Range
    if (fromDate) {
      const from = new Date(fromDate).getTime();
      data = data.filter(l => {
        if (l.created_at) return new Date(l.created_at).getTime() >= from;
        if (!l.requested_at) return true;
        const parts = l.requested_at.split(/[- :]/);
        if (parts.length >= 3) {
          const d = new Date(parts[2], parts[1] - 1, parts[0]).getTime();
          return d >= from;
        }
        return new Date(l.requested_at).getTime() >= from;
      });
    }

    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      const toTime = to.getTime();
      data = data.filter(l => {
        if (l.created_at) return new Date(l.created_at).getTime() <= toTime;
        if (!l.requested_at) return true;
        const parts = l.requested_at.split(/[- :]/);
        if (parts.length >= 3) {
          const d = new Date(parts[2], parts[1] - 1, parts[0]).getTime();
          return d <= toTime;
        }
        return new Date(l.requested_at).getTime() <= toTime;
      });
    }

    // Column Filters
    return data.filter(l => {
      if (columnFilters.status_code && !String(l.status_code).toLowerCase().includes(columnFilters.status_code.toLowerCase())) return false;
      if (columnFilters.invoice_number && !String(l.invoice_number || '').toLowerCase().includes(columnFilters.invoice_number.toLowerCase())) return false;
      if (columnFilters.document_name && !String(l.document_name || '').toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.type && !String(l.type || '').toLowerCase().includes(columnFilters.type.toLowerCase())) return false;
      if (columnFilters.cabinet_name && !String(l.cabinet_name || '').toLowerCase().includes(columnFilters.cabinet_name.toLowerCase())) return false;
      if (columnFilters.user_role && !String(l.user_role || '').toLowerCase().includes(columnFilters.user_role.toLowerCase())) return false;
      if (columnFilters.requested_at && !String(l.requested_at || '').toLowerCase().includes(columnFilters.requested_at.toLowerCase())) return false;
      if (columnFilters.request_status && !String(l.request_status || '').toLowerCase().includes(columnFilters.request_status.toLowerCase())) return false;
      if (columnFilters.execution_time && !String(l.execution_time || '').toLowerCase().includes(columnFilters.execution_time.toLowerCase())) return false;
      return true;
    });
  }, [logs, statusFilter, cabinetFilter, userRoleFilter, fromDate, toDate, columnFilters]);

  // Pagination Calculations
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredLogs.slice(start, start + itemsPerPage);
  }, [filteredLogs, currentPage, itemsPerPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, cabinetFilter, userRoleFilter, fromDate, toDate, columnFilters]);

  // Export to Excel
  const exportToExcel = () => {
    const exportData = filteredLogs.map((l, index) => ({
      'S.No': index + 1,
      'Cabinet Name': l.cabinet_name || 'Invoices',
      'Document Name': l.document_name || '—',
      'Invoice Number': l.invoice_number || '—',
      'Status Code': l.status_code,
      'Type': l.type || 'Create Invoice',
      'Request Status': l.request_status || 'Success',
      'Execution Time': l.execution_time || '—',
      'Requested At': l.requested_at || '—',
      'User Role': l.user_role || 'Admin',
      'API URL': l.api_url || '—'
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ERP_API_Logs');
    XLSX.writeFile(wb, `ERP_API_Logs_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // KPIs & Chart Data
  const { kpis, chartData } = useMemo(() => {
    const roleStats = {};
    const trendStats = {};
    let totalSuccess = 0;
    let totalFailed = 0;
    let totalExecutionTimeMs = 0;

    filteredLogs.forEach(l => {
      const isSuccess = l.request_status === 'Success';
      if (isSuccess) totalSuccess++;
      else totalFailed++;

      const execVal = parseFloat(l.execution_time || 0);
      if (!isNaN(execVal)) totalExecutionTimeMs += execVal;

      const role = l.user_role || 'Admin';
      if (!roleStats[role]) {
        roleStats[role] = { role, Success: 0, Failed: 0 };
      }
      if (isSuccess) roleStats[role].Success++;
      else roleStats[role].Failed++;

      const datePart = l.requested_at ? l.requested_at.split(' ')[0] : 'Today';
      if (!trendStats[datePart]) {
        trendStats[datePart] = { date: datePart, Requests: 0, Success: 0, Failed: 0 };
      }
      trendStats[datePart].Requests++;
      if (isSuccess) trendStats[datePart].Success++;
      else trendStats[datePart].Failed++;
    });

    const avgLatency = filteredLogs.length > 0 ? (totalExecutionTimeMs / filteredLogs.length).toFixed(2) : 0;
    const successRate = filteredLogs.length > 0 ? Math.round((totalSuccess / filteredLogs.length) * 100) : 100;

    return {
      kpis: {
        total: filteredLogs.length,
        success: totalSuccess,
        failed: totalFailed,
        avgLatency: avgLatency,
        successRate: successRate
      },
      chartData: {
        roleStats: Object.values(roleStats),
        trendStats: Object.values(trendStats),
        pieData: [
          { name: 'Success', value: totalSuccess },
          { name: 'Failed', value: totalFailed }
        ]
      }
    };
  }, [filteredLogs]);

  const [trendPage, setTrendPage] = useState(1);
  const paginatedTrendStats = useMemo(() => {
    const list = chartData.trendStats || [];
    const start = (trendPage - 1) * 7;
    return list.slice(start, start + 7);
  }, [chartData.trendStats, trendPage]);

  // Reset trend page on filter changes
  useEffect(() => {
    setTrendPage(1);
  }, [cabinetFilter, statusFilter, userRoleFilter, fromDate, toDate]);

  const PIE_COLORS = ['#10b981', '#f43f5e'];

  return (
    // Hard-fixed wrapper to absolutely prevent outer scrolling (Workflow layout)
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Fixed Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0 shadow-2xs z-30">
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
              <Terminal size={18} className="text-slate-700 shrink-0" />
              ERP API Logs Report
            </h1>
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${sapStatus.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
              {sapStatus.label}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto pl-4">
          {/* Toggle View Mode (List vs Dash) */}
          <ReportViewModeToggle viewMode={viewMode} onChange={setViewMode} />
          
          <Tooltip content="Refresh Logs">
            <button 
              onClick={fetchLogs} 
              disabled={loading}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-primary-600' : 'group-hover:text-primary-600'} />
            </button>
          </Tooltip>
          
          <Tooltip content="Export Report to Excel">
            <button 
              onClick={exportToExcel} 
              disabled={filteredLogs.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg text-xs shadow-sm transition-colors cursor-pointer"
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

            {/* 2. Request Status */}
            <TopFilterDropdown
              label="Request Status"
              value={statusFilter}
              options={statusOptions}
              onChange={(val) => {
                setStatusFilter(val);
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

      {/* Main Content Area (Full width) */}
      <div className="flex-1 flex flex-col relative overflow-hidden bg-white min-h-0">
          
          {viewMode === 'Chart' ? (
            selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
              <div className="flex-1 flex items-center justify-center p-12 bg-slate-50/50">
                <div className="bg-white p-8 rounded-xl border border-slate-200 shadow-sm max-w-md w-full text-center space-y-2">
                  <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                    <Database size={24} />
                  </div>
                  <p className="text-base font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                  <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                </div>
              </div>
            ) : (
            // CHART VIEW (BI Dashboard Model)
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Folder size={14}/> Total Calls
                  </span>
                  <span className="text-2xl font-bold text-slate-800">{kpis.total}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1 text-emerald-600">
                    Success
                  </span>
                  <span className="text-2xl font-bold text-emerald-600">{kpis.success}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1 text-rose-600">
                    Failed
                  </span>
                  <span className="text-2xl font-bold text-rose-600">{kpis.failed}</span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Clock size={14} className="text-indigo-500"/> Avg Latency
                  </span>
                  <span className="text-2xl font-bold text-indigo-700">
                    {kpis.avgLatency} <span className="text-sm font-medium">ms</span>
                  </span>
                </div>
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-2xs flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <ShieldCheck size={14} className="text-emerald-500"/> Success Rate
                  </span>
                  <span className="text-2xl font-bold text-emerald-600">{kpis.successRate}%</span>
                </div>
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-700 font-bold">Request Volume Over Time</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {chartData.trendStats.length} Days
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-4">Daily SAP API request throughput</p>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={paginatedTrendStats}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                          <XAxis dataKey="date" tick={{fontSize: 11}} stroke="#64748b" />
                          <YAxis tick={{fontSize: 11}} stroke="#64748b" allowDecimals={false} />
                          <RechartsTooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
                          <Legend wrapperStyle={{ fontSize: '11px' }}/>
                          <Bar dataKey="Success" fill="#10b981" radius={[4,4,0,0]} />
                          <Bar dataKey="Failed" fill="#f43f5e" radius={[4,4,0,0]} />
                          <Line type="monotone" dataKey="Requests" stroke="#6366f1" strokeWidth={2} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <ChartPagination
                    currentPage={trendPage}
                    totalItems={chartData.trendStats.length}
                    itemsPerPage={7}
                    onPageChange={setTrendPage}
                    itemLabel="days"
                  />
                </div>

                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-700 font-bold mb-1">Requests by Role</h3>
                    <p className="text-xs text-slate-400 mb-4">Distribution by Admin vs Subuser</p>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData.roleStats}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                          <XAxis dataKey="role" tick={{fontSize: 11}} stroke="#64748b" />
                          <YAxis tick={{fontSize: 11}} stroke="#64748b" allowDecimals={false} />
                          <RechartsTooltip content={<CustomChartTooltip />} cursor={{fill: '#f8fafc'}} />
                          <Legend wrapperStyle={{ fontSize: '11px' }}/>
                          <Bar dataKey="Success" stackId="a" fill="#10b981" radius={[0,0,4,4]} />
                          <Bar dataKey="Failed" stackId="a" fill="#f43f5e" radius={[4,4,0,0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-700 font-bold">Request Health Distribution</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {chartData.pieData.reduce((acc, c) => acc + (c.value || 0), 0)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-4">Percentage of successful vs failed transactions</p>
                  </div>
                  <div className="h-56 flex items-center justify-center">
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
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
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

                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex flex-col">
                  <h3 className="text-slate-700 font-bold mb-1">Service Layer Endpoint Target</h3>
                  <p className="text-xs text-slate-400 mb-4">SAP Service Layer Connection Details</p>
                  <div className="h-56 flex flex-col justify-center gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                      <span className="text-slate-500 font-semibold uppercase">Protocol & Gateway</span>
                      <span className="font-mono text-emerald-700 font-bold">HTTPS / B1S v2</span>
                    </div>
                    <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                      <span className="text-slate-500 font-semibold uppercase">Target Base URL</span>
                      <span className="font-mono text-slate-700 truncate max-w-xs">https://api.wbldc.in:50000</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 font-semibold uppercase">Active Endpoints</span>
                      <span className="text-primary-700 font-semibold">PurchaseInvoices, PurchaseOrders</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )
          ) : (
            // TABLE VIEW (Filled, Scroll only inside with column filters)
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left border-collapse min-w-max">
                  <thead className="bg-slate-50 sticky top-0 z-10">
                    {/* Header Row 1: Column Titles */}
                    <tr className="bg-slate-100">
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Cabinet Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Document Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Invoice Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Status Code</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Type</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Requested At</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">Status</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Execution Time</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 text-center w-24 border-b border-slate-200">Actions</th>
                    </tr>
                    {/* Header Row 2: Inline Column Filters */}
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
                          placeholder="Filter document..." 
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
                          value={columnFilters.status_code} 
                          onChange={e => handleColumnFilterChange('status_code', e.target.value)} 
                          className={getFilterInputClass(columnFilters.status_code)} 
                          placeholder="Filter code..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.type} 
                          onChange={e => handleColumnFilterChange('type', e.target.value)} 
                          className={getFilterInputClass(columnFilters.type)} 
                          placeholder="Filter type..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.requested_at} 
                          onChange={e => handleColumnFilterChange('requested_at', e.target.value)} 
                          className={getFilterInputClass(columnFilters.requested_at)} 
                          placeholder="Filter date..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.request_status} 
                          onChange={e => handleColumnFilterChange('request_status', e.target.value)} 
                          className={getFilterInputClass(columnFilters.request_status, 'text-center')} 
                          placeholder="Filter status..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.execution_time} 
                          onChange={e => handleColumnFilterChange('execution_time', e.target.value)} 
                          className={getFilterInputClass(columnFilters.execution_time)} 
                          placeholder="Filter time..." 
                        />
                      </td>
                      <td className="p-1 bg-slate-100/50 w-24"></td>
                    </tr>
                  </thead>
                  
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan="9" className="p-16 text-center text-slate-400">
                          <RefreshCw size={32} className="animate-spin mx-auto text-primary-500 mb-3" />
                          <span className="font-medium">Loading ERP transaction logs...</span>
                        </td>
                      </tr>
                    ) : paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="p-16 text-center text-slate-400">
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
                              <Terminal size={32} className="mx-auto mb-2 text-slate-300" />
                              <p className="font-semibold text-slate-600">No ERP API logs found</p>
                              <p className="text-xs text-slate-400 mt-0.5">Try adjusting your filters</p>
                            </>
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedLogs.map((log, idx) => {
                        const isSuccess = log.status_code >= 200 && log.status_code < 300;
                        return (
                          <tr 
                            key={log.id || idx}
                            className="hover:bg-slate-50 transition-colors border-b border-slate-200"
                          >
                            {/* 1. Cabinet Name */}
                            <td className="px-3 py-2.5 text-slate-700 border-r border-slate-200">
                              {highlightMatch(log.cabinet_name || 'Invoices', columnFilters.cabinet_name)}
                            </td>

                            {/* 2. Document Name */}
                            <td className="px-3 py-2.5 text-xs text-slate-700 font-medium border-r border-slate-200 max-w-xs truncate" title={log.document_name || '—'}>
                              {highlightMatch(log.document_name, columnFilters.document_name)}
                            </td>

                            {/* 3. Invoice Number */}
                            <td className="px-3 py-2.5 font-bold text-primary-700 border-r border-slate-200">
                              {highlightMatch(log.invoice_number, columnFilters.invoice_number)}
                            </td>

                            {/* 4. Status Code */}
                            <td className="px-3 py-2.5 border-r border-slate-200">
                              <span className={`text-xs font-bold ${
                                isSuccess ? 'text-emerald-700' : 'text-rose-700'
                              }`}>
                                {highlightMatch(log.status_code, columnFilters.status_code)}
                              </span>
                            </td>

                            {/* 5. Type */}
                            <td className="px-3 py-2.5 font-medium text-slate-700 border-r border-slate-200">
                              {highlightMatch(log.type || 'Create Invoice', columnFilters.type)}
                            </td>

                            {/* 6. Requested At */}
                            <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap border-r border-slate-200">
                              {highlightMatch(log.requested_at, columnFilters.requested_at)}
                            </td>

                            {/* 7. Status */}
                            <td className="px-3 py-2.5 text-center border-r border-slate-200">
                              <span className={`text-xs font-semibold ${
                                log.request_status === 'Success'
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                              }`}>
                                {highlightMatch(log.request_status, columnFilters.request_status)}
                              </span>
                            </td>

                            {/* 8. Execution Time */}
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-600 border-r border-slate-200">
                              {highlightMatch(log.execution_time, columnFilters.execution_time)} ms
                            </td>

                            {/* 9. Actions (Centered) */}
                            <td className="px-3 py-2.5 text-center w-24">
                              <div className="flex items-center justify-center">
                                <Tooltip content="View ERP API Log Details">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedLog(log)}
                                    className="p-1.5 text-slate-500 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors inline-flex items-center justify-center shadow-2xs border border-slate-200 cursor-pointer"
                                  >
                                    <Eye size={16} />
                                  </button>
                                </Tooltip>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Fixed Pagination Bar at Bottom */}
              <div className="bg-slate-50 border-t border-x border-slate-200 px-4 py-2 flex items-center justify-between shrink-0 text-xs text-slate-600">
                <div>
                  Showing {filteredLogs.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredLogs.length)} of {filteredLogs.length} Results
                </div>

                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 rounded border border-slate-200 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <ChevronsLeft size={14} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="p-1 rounded border border-slate-200 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <ChevronLeft size={14} />
                    </button>
                  </Tooltip>
                  <span className="px-3 py-1 font-semibold text-slate-700">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded border border-slate-200 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded border border-slate-200 hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <ChevronsRight size={14} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          )}
        </div>

      {/* Log Detail Modal */}
      <ErpLogDetailModal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        log={selectedLog}
      />
    </div>
  );
}
