import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, UserSquare2, 
  ChevronDown, Database, Users, Shield, Clock, LogIn, LogOut, Globe, Calendar
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  Legend, ResponsiveContainer, PieChart, Pie, Cell 
} from 'recharts';
import { formatDateTime } from '../utils/dateUtils';
import { SidebarDateRangeFilter, CustomChartTooltip, ChartPagination } from '../components/common/ReportSidebarDateFilter';

// Custom Dropdown Component

// Custom Dropdown Component matching WorkflowReport / RetentionReport benchmark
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
          <div className="mt-1 bg-white border border-slate-200 rounded-md shadow-inner max-h-60 overflow-y-auto py-1 z-30">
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

// Helper to highlight matching text in column search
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

export default function LoginActivity() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); // 'Table' or 'Chart'

  // Data state
  const [logs, setLogs] = useState([]);

  // Primary Sidebar Filters
  const [actionFilter, setActionFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Column-Level Search Filters
  const [columnFilters, setColumnFilters] = useState({
    username: '',
    email: '',
    role: '',
    action: '',
    ip_address: '',
    date: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await APIbridge.getLogs({
        page: 1,
        limit: 1000,
        type: 'login'
      });
      let data = res.data || [];
      // Filter strictly to login and logout events
      data = data.filter(log => {
        const act = String(log.action || '').toLowerCase();
        return act === 'login' || act === 'logout';
      });
      setLogs(data);
    } catch (err) {
      console.error('Failed to fetch login activity:', err);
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

  const actionOptions = [
    { value: 'All', label: 'All Actions' },
    { value: 'LOGIN', label: 'Login' },
    { value: 'LOGOUT', label: 'Logout' }
  ];

  const roleOptions = [
    { value: 'All', label: 'All Roles' },
    { value: 'super_admin', label: 'Super Admin' },
    { value: 'org_admin', label: 'Admin' },
    { value: 'user', label: 'User' },
    { value: 'system', label: 'System' }
  ];

  // Local filtering based on all criteria
  const filteredLogs = useMemo(() => {
    let data = logs;

    if (actionFilter !== 'All') {
      const af = actionFilter.toLowerCase();
      data = data.filter(log => (log.action || '').toLowerCase() === af);
    }

    if (roleFilter !== 'All') {
      const rf = roleFilter.toLowerCase();
      data = data.filter(log => (log.role || '').toLowerCase() === rf);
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
      if (columnFilters.username && !(log.username || '').toLowerCase().includes(columnFilters.username.toLowerCase())) return false;
      if (columnFilters.email && !(log.user_email || '').toLowerCase().includes(columnFilters.email.toLowerCase())) return false;
      if (columnFilters.role && !(log.role || '').toLowerCase().includes(columnFilters.role.toLowerCase())) return false;
      if (columnFilters.action && !(log.action || '').toLowerCase().includes(columnFilters.action.toLowerCase())) return false;
      if (columnFilters.ip_address && !(log.ip_address || '').toLowerCase().includes(columnFilters.ip_address.toLowerCase())) return false;
      if (columnFilters.date) {
        const dateStr = log.created_at ? formatDateTime(log.created_at).toLowerCase() : '';
        if (!dateStr.includes(columnFilters.date.toLowerCase())) return false;
      }
      return true;
    });
  }, [logs, actionFilter, roleFilter, fromDate, toDate, columnFilters]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const paginatedLogs = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredLogs.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredLogs, currentPage]);

  // KPI Calculations & Visual Chart Datasets
  const { kpis, chartData } = useMemo(() => {
    const roleCounts = {};
    const userSessionCounts = {};
    const dailyLoginCounts = {};
    let totalLogins = 0;
    let totalLogouts = 0;
    let adminSessions = 0;
    const uniqueUsers = new Set();

    filteredLogs.forEach(log => {
      const act = String(log.action || '').toUpperCase();
      if (act === 'LOGIN') totalLogins++;
      if (act === 'LOGOUT') totalLogouts++;

      const r = String(log.role || 'user').toLowerCase();
      roleCounts[r] = (roleCounts[r] || 0) + 1;
      if (r === 'super_admin' || r === 'org_admin') adminSessions++;

      if (log.user_email) uniqueUsers.add(log.user_email);

      const userDisplay = log.username || log.user_email?.split('@')[0] || 'Unknown';
      userSessionCounts[userDisplay] = (userSessionCounts[userDisplay] || 0) + 1;

      if (log.created_at) {
        const d = new Date(log.created_at);
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!dailyLoginCounts[dateKey]) {
          dailyLoginCounts[dateKey] = { dateKey, Logins: 0, Logouts: 0 };
        }
        if (act === 'LOGIN') dailyLoginCounts[dateKey].Logins++;
        if (act === 'LOGOUT') dailyLoginCounts[dateKey].Logouts++;
      }
    });

    const rolePieData = Object.entries(roleCounts).map(([role, value]) => ({
      name: role.replace('_', ' ').toUpperCase(),
      value
    }));

    const topUsersData = Object.entries(userSessionCounts)
      .map(([user, count]) => ({ user, count }))
      .sort((a, b) => b.count - a.count);

    const trendData = Object.values(dailyLoginCounts)
      .sort((a, b) => new Date(a.dateKey) - new Date(b.dateKey))
      .map(item => {
        const d = new Date(item.dateKey);
        return {
          ...item,
          date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
        };
      });

    return {
      kpis: {
        totalLogins,
        totalLogouts,
        uniqueUsers: uniqueUsers.size,
        adminSessions
      },
      chartData: {
        rolePieData,
        topUsersData,
        trendData
      }
    };
  }, [filteredLogs]);

  const [trendPage, setTrendPage] = useState(1);
  const paginatedTrendData = useMemo(() => {
    const list = chartData.trendData || [];
    const start = (trendPage - 1) * 7;
    return list.slice(start, start + 7);
  }, [chartData.trendData, trendPage]);

  const [userPage, setUserPage] = useState(1);
  const paginatedTopUsers = useMemo(() => {
    const list = chartData.topUsersData || [];
    const start = (userPage - 1) * 5;
    return list.slice(start, start + 5);
  }, [chartData.topUsersData, userPage]);

  // Reset chart pages on filter changes
  useEffect(() => {
    setTrendPage(1);
    setUserPage(1);
  }, [selectedRole, selectedAction, startDate, endDate]);

  // Export to Excel handler
  const exportToExcel = () => {
    const exportRows = filteredLogs.map(log => ({
      'User Name': log.username || '-',
      'Email Address': log.user_email || '-',
      'Role': log.role || 'user',
      'Action': log.action || 'LOGIN',
      'IP Address': log.ip_address || 'localhost',
      'Date & Time': log.created_at ? formatDateTime(log.created_at) : '-'
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Login_Activity');
    XLSX.writeFile(wb, `Login_Activity_${new Date().toISOString().split('T')[0]}.xlsx`);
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

  const getActionBadge = (action) => {
    const act = String(action || '').toUpperCase();
    if (act === 'LOGIN') {
      return (
        <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-semibold">
          <LogIn size={11} /> LOGIN
        </span>
      );
    }
    if (act === 'LOGOUT') {
      return (
        <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold">
          <LogOut size={11} /> LOGOUT
        </span>
      );
    }
    return <span className="bg-slate-50 text-slate-600 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold">{action}</span>;
  };

  return (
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
              <UserSquare2 size={18} className="text-slate-700 shrink-0" />
              Login Activity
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
            
            {/* 1. Action Type */}
            <CustomDropdown 
              label="Action Type"
              value={actionFilter}
              options={actionOptions}
              onChange={(val) => { setActionFilter(val); setCurrentPage(1); }}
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

            {/* 3. User Role */}
            <CustomDropdown 
              label="User Role"
              value={roleFilter}
              options={roleOptions}
              onChange={(val) => { setRoleFilter(val); setCurrentPage(1); }}
            />

            {/* 4. Reset All Filters at Bottom */}
            {(actionFilter !== 'All' || roleFilter !== 'All' || fromDate || toDate || Object.values(columnFilters).some(v => v !== '')) && (
              <button
                onClick={() => {
                  setActionFilter('All');
                  setRoleFilter('All');
                  setFromDate('');
                  setToDate('');
                  setColumnFilters({ username: '', email: '', role: '', action: '', ip_address: '', date: '' });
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
          {viewMode === 'Chart' ? (
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <LogIn size={14} className="text-emerald-500" /> Total Logins
                  </span>
                  <span className="text-2xl font-bold text-slate-800">{kpis.totalLogins}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <LogOut size={14} className="text-slate-500" /> Total Logouts
                  </span>
                  <span className="text-2xl font-bold text-slate-600">{kpis.totalLogouts}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Users size={14} className="text-indigo-500" /> Active Users
                  </span>
                  <span className="text-2xl font-bold text-indigo-600">{kpis.uniqueUsers}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Shield size={14} className="text-rose-500" /> Admin Sessions
                  </span>
                  <span className="text-2xl font-bold text-rose-600">{kpis.adminSessions}</span>
                </div>
              </div>

              {/* Row 1: Login vs Logout Daily Activity + Role Breakdown */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-700 font-bold">Login & Logout Activity Trend</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {chartData.trendData.length} Days
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-4">Daily volume of login versus logout sessions</p>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={paginatedTrendData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748b" />
                          <YAxis tick={{ fontSize: 11 }} stroke="#64748b" allowDecimals={false} />
                          <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Bar dataKey="Logins" fill="#10b981" radius={[4, 4, 0, 0]} name="Logins" />
                          <Bar dataKey="Logouts" fill="#94a3b8" radius={[4, 4, 0, 0]} name="Logouts" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <ChartPagination
                    currentPage={trendPage}
                    totalItems={chartData.trendData.length}
                    itemsPerPage={7}
                    onPageChange={setTrendPage}
                    itemLabel="days"
                  />
                </div>

                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-700 font-bold">Sessions by Role</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {chartData.rolePieData.reduce((acc, c) => acc + (c.value || 0), 0)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-4">Distribution of login sessions across user roles</p>
                  </div>
                  <div className="h-64 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie 
                          data={chartData.rolePieData} 
                          innerRadius={50} 
                          outerRadius={75} 
                          paddingAngle={3} 
                          dataKey="value"
                          label={({ percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                          labelLine={false}
                        >
                          {chartData.rolePieData.map((entry, index) => (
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
                            const total = chartData.rolePieData.reduce((acc, c) => acc + (c.value || 0), 0);
                            const item = chartData.rolePieData.find(d => d.name === value);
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

              {/* Row 2: Top Active Users */}
              <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-slate-700 font-bold">Most Active Users by Session Count</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {chartData.topUsersData.length} Users
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mb-4">Users with highest frequency of sessions</p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={paginatedTopUsers}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="user" tick={{ fontSize: 11 }} stroke="#64748b" />
                        <YAxis tick={{ fontSize: 11 }} stroke="#64748b" allowDecimals={false} />
                        <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                        <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Sessions" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <ChartPagination
                  currentPage={userPage}
                  totalItems={chartData.topUsersData.length}
                  itemsPerPage={5}
                  onPageChange={setUserPage}
                  itemLabel="users"
                />
              </div>

            </div>
          ) : (
            // DATA TABLE VIEW
            <div className="flex-1 flex flex-col bg-white overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto">
                <table className="w-full text-left border-collapse min-w-max">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-300">
                    <tr>
                      <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-b border-slate-200 bg-slate-100">User Name</th>
                      <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-b border-slate-200 bg-slate-100">Email Address</th>
                      <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-b border-slate-200 bg-slate-100">Role</th>
                      <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-b border-slate-200 bg-slate-100">Action</th>
                      <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-r border-b border-slate-200 bg-slate-100">IP Address</th>
                      <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-bold text-slate-600 border-b border-slate-200 bg-slate-100">Date & Time</th>
                    </tr>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {/* User Name Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.username} 
                          onChange={e => handleColumnFilterChange('username', e.target.value)} 
                          className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                            columnFilters.username 
                              ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                              : 'border-slate-300 focus:border-primary-500 bg-white'
                          }`}
                          placeholder="Filter user..." 
                        />
                      </td>

                      {/* Email Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.email} 
                          onChange={e => handleColumnFilterChange('email', e.target.value)} 
                          className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                            columnFilters.email 
                              ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                              : 'border-slate-300 focus:border-primary-500 bg-white'
                          }`}
                          placeholder="Filter email..." 
                        />
                      </td>

                      {/* Role Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.role} 
                          onChange={e => handleColumnFilterChange('role', e.target.value)} 
                          className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                            columnFilters.role 
                              ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                              : 'border-slate-300 focus:border-primary-500 bg-white'
                          }`}
                          placeholder="Filter role..." 
                        />
                      </td>

                      {/* Action Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.action} 
                          onChange={e => handleColumnFilterChange('action', e.target.value)} 
                          className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                            columnFilters.action 
                              ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                              : 'border-slate-300 focus:border-primary-500 bg-white'
                          }`}
                          placeholder="Filter action..." 
                        />
                      </td>

                      {/* IP Address Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.ip_address} 
                          onChange={e => handleColumnFilterChange('ip_address', e.target.value)} 
                          className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                            columnFilters.ip_address 
                              ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                              : 'border-slate-300 focus:border-primary-500 bg-white'
                          }`}
                          placeholder="Filter IP..." 
                        />
                      </td>

                      {/* Date Search */}
                      <td className="p-1 border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.date} 
                          onChange={e => handleColumnFilterChange('date', e.target.value)} 
                          className={`w-full text-xs px-2 py-1.5 border rounded focus:outline-none transition-colors ${
                            columnFilters.date 
                              ? 'border-primary-500 bg-primary-50 text-primary-900 font-semibold ring-1 ring-primary-400/30' 
                              : 'border-slate-300 focus:border-primary-500 bg-white'
                          }`}
                          placeholder="Filter date..." 
                        />
                      </td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 text-xs">
                    {loading && paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="px-4 py-16 text-center text-slate-500">
                          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary-600" />
                          <p className="font-semibold">Loading login activity...</p>
                        </td>
                      </tr>
                    ) : paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="px-4 py-16 text-center text-slate-400">
                          <UserSquare2 size={32} className="mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                          <p className="text-slate-600 font-medium">No login activities match your filter criteria.</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-3 py-2 text-slate-900 font-semibold border-r border-slate-200 max-w-[180px] truncate" title={log.username}>
                            {highlightMatch(log.username || '-', columnFilters.username)}
                          </td>
                          <td className="px-3 py-2 text-slate-600 border-r border-slate-200 max-w-[220px] truncate" title={log.user_email}>
                            {highlightMatch(log.user_email || '-', columnFilters.email)}
                          </td>
                          <td className="px-3 py-2 border-r border-slate-200">
                            {getRoleBadge(log.role)}
                          </td>
                          <td className="px-3 py-2 border-r border-slate-200">
                            {getActionBadge(log.action)}
                          </td>
                          <td className="px-3 py-2 text-slate-600 font-mono text-[11px] border-r border-slate-200">
                            {highlightMatch(log.ip_address || 'localhost', columnFilters.ip_address)}
                          </td>
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                            {highlightMatch(log.created_at ? formatDateTime(log.created_at) : '-', columnFilters.date)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Pagination Bar matching WorkflowReport */}
              <div className="bg-white border-t border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-inner z-20">
                <div className="text-xs text-slate-500 font-medium">
                  Showing {filteredLogs.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, filteredLogs.length)} of {filteredLogs.length} entries
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="First Page"
                  >
                    <ChevronsLeft size={16} />
                  </button>
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Previous Page"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  <span className="text-xs font-semibold text-slate-700 px-2">
                    Page {currentPage} of {totalPages}
                  </span>

                  <button
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Next Page"
                  >
                    <ChevronRight size={16} />
                  </button>
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage === totalPages}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Last Page"
                  >
                    <ChevronsRight size={16} />
                  </button>
                </div>
              </div>

            </div>
          )}

        </div>
      </div>
    </div>
  );
}
