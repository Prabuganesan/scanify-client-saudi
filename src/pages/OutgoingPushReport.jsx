import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertTriangle, AlertCircle, FileText, ChevronDown, ChevronUp, 
  Eye, Users, Search, Copy, Check, Filter, Send, Clock, Calendar, Database, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell 
} from 'recharts';
import OutgoingPushDetailModal from '../components/documents/OutgoingPushDetailModal';
import Tooltip from '../components/common/Tooltip';
import { formatDateTime } from '../utils/dateUtils';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle, 
  SAP_VIEW_MODES 
} from '../components/common/ReportSidebarDateFilter';

export default function OutgoingPushReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [reRunMessage, setReRunMessage] = useState('');
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Vendor' | 'Chart'
  const [reportData, setReportData] = useState({ kpis: {}, vendors: [], raw_orders: [] });
  const [selectedRecord, setSelectedRecord] = useState(null);

  // Left Sidebar Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [availableCabinetList, setAvailableCabinetList] = useState([]);
  const [systemCabinets, setSystemCabinets] = useState([]);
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
      cabinet_name: '',
      document_name: '',
      invoice_number: '',
      invoice_date: '',
      vendor_name: '',
      invoice_amount: '',
      push_status: '',
      erp_doc_num: '',
      pushed_at: ''
    });
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    statusFilter !== 'All' || 
    cabinetFilter !== 'All' || 
    fromDate || 
    toDate
  );

  // Column Filters for Table View
  const [columnFilters, setColumnFilters] = useState({
    cabinet_name: '',
    document_name: '',
    invoice_number: '',
    invoice_date: '',
    vendor_name: '',
    invoice_amount: '',
    push_status: '',
    erp_doc_num: '',
    pushed_at: ''
  });

  // Expanded Vendors (for Vendor Grouped View)
  const [expandedVendors, setExpandedVendors] = useState({});
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const formatUploadTime = (dateStr) => {
    return formatDateTime(dateStr);
  };

  // Fetch Report Data
  const fetchReport = async (isLiveSync = false) => {
    if (isLiveSync) setSyncingLive(true);
    else setLoading(true);

    try {
      const params = { _t: Date.now() };
      if (statusFilter !== 'All') params.statusFilter = statusFilter;
      if (cabinetFilter !== 'All') params.cabinetFilter = cabinetFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const response = await APIbridge.client.get('/reports/sap/outgoing-push', { params });
      const res = response?.data;
      setReportData(res || { kpis: {}, vendors: [], raw_orders: [] });

      if (!params.cabinetFilter || params.cabinetFilter === 'All') {
        const uniqueCabs = Array.from(
          new Set((res?.raw_orders || []).map(o => o.cabinet_name).filter(Boolean))
        ).sort();
        setAvailableCabinetList(uniqueCabs);
      }
    } catch (err) {
      console.error('Failed to fetch Outgoing Push Report:', err);
    } finally {
      setTimeout(() => {
        setLoading(false);
        setSyncingLive(false);
      }, 500);
    }
  };

  useEffect(() => {
    fetchReport(false);
    setCurrentPage(1);
  }, [statusFilter, cabinetFilter, fromDate, toDate]);

  useEffect(() => {
    APIbridge.getCabinets()
      .then(cabs => setSystemCabinets(Array.isArray(cabs) ? cabs : (cabs?.data || [])))
      .catch(err => console.warn('Failed to load system cabinets in OutgoingPushReport:', err));
  }, []);

  // Remove padding from main.scanify-content to make report full screen without green padding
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

  const handleRefresh = async () => {
    setSyncingLive(true);
    await fetchReport(true);
    setReRunMessage('Outgoing Push report refreshed with live SAP B1 Service Layer statuses.');
    setTimeout(() => setReRunMessage(''), 3500);
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const toggleVendor = (vendorName) => {
    setExpandedVendors(prev => ({ ...prev, [vendorName]: !prev[vendorName] }));
  };

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    let orders = reportData.raw_orders || [];

    if (fromDate || toDate) {
      orders = orders.filter(o => {
        const d = new Date(o.created_at || o.invoice_date);
        if (isNaN(d.getTime())) return false;
        if (fromDate && d.getTime() < new Date(fromDate).getTime()) return false;
        if (toDate) {
          const to = new Date(toDate);
          to.setHours(23, 59, 59, 999);
          if (d.getTime() > to.getTime()) return false;
        }
        return true;
      });
    }

    return orders.filter(o => {
      const cabMatch = !columnFilters.cabinet_name || (o.cabinet_name || '').toLowerCase().includes(columnFilters.cabinet_name.toLowerCase());
      const docMatch = !columnFilters.document_name || (o.document_name || '').toLowerCase().includes(columnFilters.document_name.toLowerCase());
      const invMatch = !columnFilters.invoice_number || (o.invoice_number || '').toLowerCase().includes(columnFilters.invoice_number.toLowerCase());
      const dateMatch = !columnFilters.invoice_date || (o.invoice_date || '').toLowerCase().includes(columnFilters.invoice_date.toLowerCase());
      const venMatch = !columnFilters.vendor_name || (o.vendor_name || '').toLowerCase().includes(columnFilters.vendor_name.toLowerCase());
      const amtMatch = !columnFilters.invoice_amount || String(o.invoice_amount || '').toLowerCase().includes(columnFilters.invoice_amount.toLowerCase());
      const statMatch = !columnFilters.push_status || (o.push_status || '').toLowerCase().includes(columnFilters.push_status.toLowerCase());
      const docNumMatch = !columnFilters.erp_doc_num || String(o.erp_doc_num || '').toLowerCase().includes(columnFilters.erp_doc_num.toLowerCase());
      const pushTimeMatch = !columnFilters.pushed_at || (o.pushed_at ? formatUploadTime(o.pushed_at).toLowerCase().includes(columnFilters.pushed_at.toLowerCase()) : '—'.includes(columnFilters.pushed_at.toLowerCase()));

      return cabMatch && docMatch && invMatch && dateMatch && venMatch && amtMatch && statMatch && docNumMatch && pushTimeMatch;
    });
  }, [reportData.raw_orders, fromDate, toDate, columnFilters]);

  // Paginated Orders
  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredOrders, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;

  // KPI Calculations
  const kpis = useMemo(() => {
    const total = filteredOrders.length;
    const posted = filteredOrders.filter(o => o.push_status === 'Posted to SAP' || (o.erp_doc_entry && o.erp_doc_entry !== '—')).length;
    const ready = filteredOrders.filter(o => o.push_status === 'Ready to Push').length;
    const failed = filteredOrders.filter(o => o.push_status === 'Push Failed').length;
    const exceptions = filteredOrders.filter(o => o.push_status === 'Exception').length;
    const notInitiated = filteredOrders.filter(o => o.push_status === 'Not Initiated').length;
    const postedAmount = filteredOrders.filter(o => o.push_status === 'Posted to SAP' || (o.erp_doc_entry && o.erp_doc_entry !== '—')).reduce((acc, o) => acc + (Number(o.invoice_amount) || 0), 0);
    const successRate = total > 0 ? Math.round((posted / total) * 100) : 0;

    return { total, posted, ready, failed, exceptions, notInitiated, postedAmount, successRate };
  }, [filteredOrders]);

  // Vendor Groups Filtered
  const filteredVendors = useMemo(() => {
    let list = reportData.vendors || [];
    if (!vendorSearchQuery.trim()) return list;
    const q = vendorSearchQuery.toLowerCase();
    return list.filter(v => (v.vendor_name || '').toLowerCase().includes(q));
  }, [reportData.vendors, vendorSearchQuery]);

  // Export to Excel
  const exportToExcel = () => {
    const rows = filteredOrders.map(o => ({
      'Cabinet': o.cabinet_name || 'General',
      'File Name': o.document_name,
      'Invoice Number': o.invoice_number,
      'Invoice Date': o.invoice_date,
      'Vendor Name': o.vendor_name,
      'Invoice Amount (₹)': o.invoice_amount,
      'Push Status': o.push_status,
      'SAP DocEntry': o.erp_doc_entry !== '—' ? o.erp_doc_entry : '—',
      'SAP DocNum': o.erp_doc_num !== '—' ? o.erp_doc_num : '—',
      'Pushed Time': o.pushed_at ? formatUploadTime(o.pushed_at) : '—'
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Outgoing Push Report');
    XLSX.writeFile(wb, `Outgoing_Push_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Posted', label: 'Posted to SAP' },
    { value: 'Ready', label: 'Ready to Push' },
    { value: 'Blocked', label: 'Blocked' },
    { value: 'ERP Pending', label: 'ERP Pending Approval' },
    { value: 'Posting Queue', label: 'In Posting Queue' },
    { value: 'Exception', label: 'Exception' },
    { value: 'Not Initiated', label: 'Not Initiated' },
    { value: 'Failed', label: 'Push Failed' }
  ];

  const cabinetOptions = useMemo(() => {
    const nameSet = new Set();
    (systemCabinets || []).forEach(c => {
      const n = c.name || c.cabinet_name;
      if (n) nameSet.add(n);
    });
    (availableCabinetList || []).forEach(n => {
      if (n) nameSet.add(n);
    });
    const list = Array.from(nameSet).sort((a, b) => a.localeCompare(b));
    return [
      { value: 'All', label: 'All Cabinets' },
      ...list.map(name => ({ value: name, label: name }))
    ];
  }, [availableCabinetList, systemCabinets]);

  const selectedCabinetObj = useMemo(() => {
    if (cabinetFilter === 'All') return null;
    return (systemCabinets || []).find(c => (c.name || c.cabinet_name) === cabinetFilter);
  }, [cabinetFilter, systemCabinets]);

  const getStatusColor = (status) => {
    if (status === 'Posted to SAP') return 'text-emerald-600';
    if (status === 'Already in SAP') return 'text-emerald-500';
    if (status === 'Ready to Push') return 'text-blue-600';
    if (status === 'Push Failed') return 'text-rose-600';
    if (status === 'Exception') return 'text-orange-600';
    if (status?.startsWith('Blocked')) return 'text-amber-700';
    if (status === 'ERP Pending Approval') return 'text-violet-600';
    if (status === 'Posting Queue') return 'text-sky-600';
    if (status === 'Not Initiated') return 'text-slate-500';
    return 'text-slate-400';
  };

  const getStatusBg = (status) => {
    if (status === 'Posted to SAP') return 'bg-emerald-50 border-emerald-200';
    if (status === 'Already in SAP') return 'bg-emerald-50 border-emerald-100';
    if (status === 'Ready to Push') return 'bg-blue-50 border-blue-200';
    if (status === 'Push Failed') return 'bg-rose-50 border-rose-200';
    if (status === 'Exception') return 'bg-orange-50 border-orange-200';
    if (status?.startsWith('Blocked')) return 'bg-amber-50 border-amber-200';
    if (status === 'ERP Pending Approval') return 'bg-violet-50 border-violet-200';
    if (status === 'Posting Queue') return 'bg-sky-50 border-sky-200';
    return 'bg-slate-100 border-slate-200';
  };

  const getStatusIcon = (status) => {
    if (status === 'Posted to SAP') return <CheckCircle2 size={13} className="shrink-0" />;
    if (status === 'Already in SAP') return <CheckCircle2 size={13} className="shrink-0" />;
    if (status === 'Ready to Push') return <Send size={13} className="shrink-0" />;
    if (status === 'Push Failed') return <XCircle size={13} className="shrink-0" />;
    if (status === 'Exception') return <AlertTriangle size={13} className="shrink-0" />;
    if (status?.startsWith('Blocked')) return <AlertCircle size={13} className="shrink-0" />;
    if (status === 'ERP Pending Approval') return <Clock size={13} className="shrink-0" />;
    if (status === 'Posting Queue') return <Clock size={13} className="shrink-0" />;
    if (status === 'Not Initiated') return <Clock size={13} className="shrink-0" />;
    return <Clock size={13} className="shrink-0" />;
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Header Bar matching PO Difference Report exactly */}
      <div className="h-14 border-b border-slate-200 px-4 flex items-center justify-between bg-white shrink-0 z-30">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')} 
              className="p-1.5 hover:bg-slate-100 text-slate-500 rounded-md transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
            </button>
          </Tooltip>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-slate-800 leading-tight">Outgoing Push Report</h1>
            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-sm bg-emerald-50 text-emerald-700 border border-emerald-200">
              SAP
            </span>
          </div>
        </div>

        {/* View Switcher & Action Controls matching PO Difference Report */}
        <div className="flex items-center gap-2">
          {/* Toggle View Mode (List vs Vendor vs Dash) */}
          <ReportViewModeToggle viewMode={viewMode} onChange={setViewMode} modes={SAP_VIEW_MODES} />

          <div className="h-4 w-px bg-slate-200 mx-1"></div>

          {/* Refresh Button */}
          <Tooltip content={syncingLive ? "Refreshing live data..." : "Refresh"}>
            <button 
              onClick={handleRefresh} 
              disabled={loading || syncingLive}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0 cursor-pointer"
            >
              <RefreshCw size={14} className={loading || syncingLive ? 'animate-spin text-primary-600' : 'group-hover:text-primary-600'} />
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

            {/* 2. Push Status */}
            <TopFilterDropdown
              label="Push Status"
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
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">INVOICE AMOUNT</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">PUSH STATUS</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">SAP DOC NUM</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">ACTION</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200">PUSHED TIME</th>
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
                          placeholder="Filter amount..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.push_status} 
                          onChange={e => handleColumnFilterChange('push_status', e.target.value)} 
                          className={getFilterInputClass(columnFilters.push_status)} 
                          placeholder="Filter status..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.erp_doc_num} 
                          onChange={e => handleColumnFilterChange('erp_doc_num', e.target.value)} 
                          className={getFilterInputClass(columnFilters.erp_doc_num, 'text-center')} 
                          placeholder="Filter DocNum..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200 bg-slate-100/50"></td>
                      <td className="p-1">
                        <input 
                          type="text" 
                          value={columnFilters.pushed_at} 
                          onChange={e => handleColumnFilterChange('pushed_at', e.target.value)} 
                          className={getFilterInputClass(columnFilters.pushed_at)} 
                          placeholder="Filter time..." 
                        />
                      </td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {loading ? (
                      <tr>
                        <td colSpan="10" className="text-center py-20 text-slate-400">
                          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary-600" />
                          <p className="text-xs font-semibold">Loading Outgoing Push records...</p>
                        </td>
                      </tr>
                    ) : paginatedOrders.length === 0 ? (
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
                              <p className="text-sm font-bold text-slate-600">No push records found</p>
                              <p className="text-xs text-slate-400 mt-1">Adjust filters or date range to inspect outbound SAP B1 dispatches.</p>
                            </>
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((row) => (
                        <tr key={row.document_id} className="hover:bg-slate-50 transition-colors">
                          
                          {/* 1. Cabinet */}
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs">
                            {highlightMatch(row.cabinet_name || 'General', columnFilters.cabinet_name)}
                          </td>

                          {/* 2. File Name */}
                          <td className="px-3 py-2 font-medium text-slate-900 border-r border-slate-200 max-w-[200px] truncate" title={row.document_name}>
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
                          <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap border-r border-slate-200">
                            {highlightMatch(row.vendor_name || '—', columnFilters.vendor_name)}
                          </td>

                          {/* 6. Invoice Amount */}
                          <td className="px-3 py-2 text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs text-right font-medium">
                            ₹{Number(row.invoice_amount || 0).toLocaleString()}
                          </td>

                          {/* 7. Push Status (Clean text without outer box coverage, clickable) */}
                          <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                            <Tooltip content="Click to view SAP Service Layer payload & dispatch telemetry">
                              <button
                                type="button"
                                onClick={() => setSelectedRecord(row)}
                                className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer ${getStatusColor(row.push_status)}`}
                              >
                                {getStatusIcon(row.push_status)}
                                <span>{highlightMatch(row.push_status, columnFilters.push_status)}</span>
                                <FileText size={11} className="opacity-60 ml-0.5 shrink-0" />
                              </button>
                            </Tooltip>
                          </td>

                          {/* 8. SAP DocNum */}
                          <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap text-center border-r border-slate-200">
                            {row.erp_doc_num && row.erp_doc_num !== '—' ? (
                              <span className="font-bold text-slate-800">#{row.erp_doc_num}</span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">—</span>
                            )}
                          </td>

                          {/* 9. Action (Eye icon -> navigates to Document Details, matching PO Difference Report) */}
                          <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                            <Tooltip content="Open Document Verification Screen">
                              <button 
                                onClick={() => navigate(`/documents/${row.document_id}`)} 
                                className="p-1.5 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                              >
                                <Eye size={16} />
                              </button>
                            </Tooltip>
                          </td>

                          {/* 10. Pushed Time (Only shown if pushed to SAP, otherwise dash '—') */}
                          <td className="px-3 py-2 text-slate-500 whitespace-nowrap text-xs">
                            {row.pushed_at ? highlightMatch(formatUploadTime(row.pushed_at), columnFilters.pushed_at) : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Flush Pagination Bar matching Screenshot 2 */}
              <div className="h-11 border-t border-x border-slate-200 px-4 bg-slate-50 flex items-center justify-between text-xs text-slate-600 shrink-0 select-none">
                <div>
                  Showing {filteredOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredOrders.length)} of {filteredOrders.length} Results
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 hover:bg-slate-200 disabled:opacity-30 rounded cursor-pointer"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="p-1 hover:bg-slate-200 disabled:opacity-30 rounded cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>
                  <span className="px-2 font-medium">{currentPage} / {totalPages}</span>
                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="p-1 hover:bg-slate-200 disabled:opacity-30 rounded cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 hover:bg-slate-200 disabled:opacity-30 rounded cursor-pointer"
                    >
                      <ChevronsRight size={16} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: VENDOR GROUPED VIEW */}
          {viewMode === 'Vendor' && (
            <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
              <div className="p-4 border-b border-slate-200 bg-white flex items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search vendor groups..."
                    value={vendorSearchQuery}
                    onChange={e => setVendorSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-primary-500 focus:outline-none"
                  />
                </div>
                <div className="text-xs text-slate-500 font-medium">
                  {filteredVendors.length} Vendors Total
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {filteredVendors.length === 0 ? (
                  <div className="text-center py-20 text-slate-400">
                    {selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
                      <div className="py-6 space-y-2 max-w-md mx-auto">
                        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                          <Database size={24} />
                        </div>
                        <p className="text-sm font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                        <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                      </div>
                    ) : (
                      <p className="text-sm font-bold text-slate-600">No vendor groups found</p>
                    )}
                  </div>
                ) : (
                  filteredVendors.map((vendor) => {
                    const isExpanded = !!expandedVendors[vendor.vendor_name];
                    return (
                      <div key={vendor.vendor_name} className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
                        <div 
                          className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors select-none"
                          onClick={() => toggleVendor(vendor.vendor_name)}
                        >
                          <div className="flex items-center gap-3">
                            <span className="p-1 rounded bg-slate-100 text-slate-600">
                              <ChevronDown size={14} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                            </span>
                            <div>
                              <div className="font-bold text-slate-800 text-xs">{vendor.vendor_name}</div>
                              <div className="text-[11px] text-slate-500">{vendor.total_invoices} Invoices · Total Amount: ₹{Number(vendor.total_amount || 0).toLocaleString()}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 text-xs">
                            <span className="text-emerald-600 font-semibold">{vendor.posted_count} Posted</span>
                            <span className="text-blue-600 font-semibold">{vendor.ready_count} Ready</span>
                            <span className="text-rose-600 font-semibold">{vendor.failed_count} Failed</span>
                            <span className="text-amber-600 font-semibold">{vendor.blocked_count} Blocked</span>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-slate-200 bg-slate-50 p-3">
                            <table className="w-full text-left text-xs bg-white border border-slate-200 rounded">
                              <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold text-[11px]">
                                <tr>
                                  <th className="py-2 px-3">INVOICE NUMBER</th>
                                  <th className="py-2 px-3">INVOICE DATE</th>
                                  <th className="py-2 px-3 text-right">INVOICE AMOUNT</th>
                                  <th className="py-2 px-3 text-center">PUSH STATUS</th>
                                  <th className="py-2 px-3 text-center">SAP DOC NUM</th>
                                  <th className="py-2 px-3 text-center">ACTION</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(vendor.orders || []).map(o => (
                                  <tr key={o.document_id} className="hover:bg-slate-50">
                                    <td className="py-2 px-3 font-mono font-medium text-slate-900">{o.invoice_number}</td>
                                    <td className="py-2 px-3 text-slate-600">{o.invoice_date}</td>
                                    <td className="py-2 px-3 text-right font-medium text-slate-800">₹{Number(o.invoice_amount || 0).toLocaleString()}</td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedRecord(o)}
                                        className={`inline-flex items-center justify-center gap-1 text-[11px] font-semibold hover:opacity-80 transition-opacity cursor-pointer ${getStatusColor(o.push_status)}`}
                                      >
                                        {getStatusIcon(o.push_status)}
                                        <span>{o.push_status}</span>
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-center font-mono">
                                      {o.erp_doc_num && o.erp_doc_num !== '—' ? `#${o.erp_doc_num}` : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <Tooltip content="View Document">
                                        <button 
                                          onClick={() => navigate(`/documents/${o.document_id}`)}
                                          className="p-1 text-primary-600 hover:text-primary-800 rounded cursor-pointer"
                                        >
                                          <Eye size={15} />
                                        </button>
                                      </Tooltip>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* VIEW 3: ANALYTICS VIEW */}
          {viewMode === 'Chart' && (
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
            <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Invoices</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">{kpis.total}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Posted to SAP</div>
                  <div className="text-2xl font-black text-emerald-600 mt-1">{kpis.posted}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Push Failed</div>
                  <div className="text-2xl font-black text-rose-600 mt-1">{kpis.failed}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Posted Amount</div>
                  <div className="text-2xl font-black text-slate-800 mt-1">₹{kpis.postedAmount.toLocaleString()}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-800">Push Status Volume</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {(kpis.posted || 0) + (kpis.ready || 0) + (kpis.failed || 0) + (kpis.blocked || 0)}
                    </span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart 
                        data={[
                          { name: 'Posted', count: kpis.posted },
                          { name: 'Ready', count: kpis.ready },
                          { name: 'Failed', count: kpis.failed },
                          { name: 'Blocked', count: kpis.blocked }
                        ]}
                        margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} name="Documents" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-800">Outgoing Dispatch Distribution</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {(kpis.posted || 0) + (kpis.ready || 0) + (kpis.failed || 0) + (kpis.blocked || 0)}
                    </span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Posted to SAP', value: kpis.posted || 0, color: '#10b981' },
                            { name: 'Ready to Push', value: kpis.ready || 0, color: '#3b82f6' },
                            { name: 'Push Failed', value: kpis.failed || 0, color: '#f43f5e' },
                            { name: 'Blocked / Mismatch', value: kpis.blocked || 0, color: '#f59e0b' }
                          ].filter(d => d.value > 0)}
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
                          {[
                            { name: 'Posted to SAP', color: '#10b981' },
                            { name: 'Ready to Push', color: '#3b82f6' },
                            { name: 'Push Failed', color: '#f43f5e' },
                            { name: 'Blocked / Mismatch', color: '#f59e0b' }
                          ].map((entry, index) => (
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
                            const list = [
                              { name: 'Posted to SAP', value: kpis.posted || 0 },
                              { name: 'Ready to Push', value: kpis.ready || 0 },
                              { name: 'Push Failed', value: kpis.failed || 0 },
                              { name: 'Blocked / Mismatch', value: kpis.blocked || 0 }
                            ];
                            const total = list.reduce((acc, c) => acc + (c.value || 0), 0);
                            const item = list.find(d => d.name === value);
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
            </div>
            )
          )}

        </div>

      {/* Outgoing Push Detail Modal */}
      <OutgoingPushDetailModal
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        record={selectedRecord}
      />

    </div>
  );
}
