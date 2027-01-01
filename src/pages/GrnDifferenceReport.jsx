import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertCircle, FileText, ChevronDown, ChevronUp, Calendar, 
  Eye, Users, Search, History, Copy, Check, Filter, Trash2, ExternalLink,
  Folder, Truck, X, GitCompare, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell 
} from 'recharts';
import GrnDifferenceDetailModal from '../components/documents/GrnDifferenceDetailModal';
import { formatDateTime } from '../utils/dateUtils';
import Tooltip from '../components/common/Tooltip';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle, 
  SAP_VIEW_MODES 
} from '../components/common/ReportSidebarDateFilter';

export default function GrnDifferenceReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [reRunning, setReRunning] = useState(false);
  const [reRunProgress, setReRunProgress] = useState({ current: 0, total: 0 });
  const [reRunMessage, setReRunMessage] = useState('');
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Vendor' | 'Chart'
  const [reportData, setReportData] = useState({ kpis: {}, vendors: [], raw_orders: [] });
  const [copiedGrn, setCopiedGrn] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [sapStatus, setSapStatus] = useState({
    isActive: true,
    label: 'SAP'
  });

  // Applied Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [availableCabinetList, setAvailableCabinetList] = useState([]);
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
      date: '',
      vendor_name: '',
      grn_number: '',
      invoice_amount: '',
      grn_amount: '',
      net_variance_amount: '',
      variance_status: '',
      upload_time: ''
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
    date: '',
    vendor_name: '',
    grn_number: '',
    invoice_amount: '',
    grn_amount: '',
    net_variance_amount: '',
    variance_status: '',
    upload_time: ''
  });

  // Expanded Vendors (for Vendor View)
  const [expandedVendors, setExpandedVendors] = useState({});
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const formatUploadTime = (dateStr) => {
    return formatDateTime(dateStr);
  };

  const copyToClipboard = (text, id) => {
    if (!text || text === '—') return;
    navigator.clipboard.writeText(text);
    setCopiedGrn(id);
    setTimeout(() => setCopiedGrn(null), 1500);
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

      const response = await APIbridge.client.get('/reports/sap/grn-difference', { params });
      const res = response?.data;
      if (res) {
        setReportData({
          kpis: res.kpis || {},
          vendors: Array.isArray(res.vendors) ? res.vendors : [],
          raw_orders: Array.isArray(res.raw_orders) ? res.raw_orders : []
        });

        // Extract cabinets
        const cabs = new Set();
        (res.raw_orders || []).forEach(o => {
          if (o.cabinet_name) cabs.add(o.cabinet_name);
        });
        setAvailableCabinetList(Array.from(cabs));
      }
    } catch (err) {
      console.error('Failed to fetch GRN Difference Report:', err);
    } finally {
      setTimeout(() => {
        setLoading(false);
        setSyncingLive(false);
      }, 600);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [statusFilter, cabinetFilter, fromDate, toDate]);

  // Handle column filters
  const handleColumnFilterChange = (key, val) => {
    setColumnFilters(prev => ({ ...prev, [key]: val }));
    setCurrentPage(1);
  };

  // Filter raw orders
  const filteredOrders = useMemo(() => {
    let list = reportData.raw_orders || [];

    // Date range
    if (fromDate) {
      const from = new Date(fromDate).getTime();
      list = list.filter(o => new Date(o.created_at || o.invoice_date).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      list = list.filter(o => new Date(o.created_at || o.invoice_date).getTime() <= to.getTime());
    }

    // Column Filters
    return list.filter(o => {
      const cabMatch = !columnFilters.cabinet_name || (o.cabinet_name || '').toLowerCase().includes(columnFilters.cabinet_name.toLowerCase());
      const docMatch = !columnFilters.document_name || (o.document_name || '').toLowerCase().includes(columnFilters.document_name.toLowerCase());
      const invMatch = !columnFilters.invoice_number || (o.invoice_number || '').toLowerCase().includes(columnFilters.invoice_number.toLowerCase());
      const dateMatch = !columnFilters.date || (o.invoice_date || '').toLowerCase().includes(columnFilters.date.toLowerCase());
      const venMatch = !columnFilters.vendor_name || (o.vendor_name || '').toLowerCase().includes(columnFilters.vendor_name.toLowerCase());
      const grnMatch = !columnFilters.grn_number || (o.grn_number || '').toLowerCase().includes(columnFilters.grn_number.toLowerCase());
      const invAmtMatch = !columnFilters.invoice_amount || String(o.invoice_amount || '').toLowerCase().includes(columnFilters.invoice_amount.toLowerCase());
      const grnAmtMatch = !columnFilters.grn_amount || String(o.grn_amount || '').toLowerCase().includes(columnFilters.grn_amount.toLowerCase());
      const varAmtMatch = !columnFilters.net_variance_amount || String(o.net_variance_amount || '').toLowerCase().includes(columnFilters.net_variance_amount.toLowerCase());
      const statMatch = !columnFilters.variance_status || (o.variance_status || '').toLowerCase().includes(columnFilters.variance_status.toLowerCase());
      const uploadMatch = !columnFilters.upload_time || formatUploadTime(o.created_at).toLowerCase().includes(columnFilters.upload_time.toLowerCase());

      return cabMatch && docMatch && invMatch && dateMatch && venMatch && grnMatch && invAmtMatch && grnAmtMatch && varAmtMatch && statMatch && uploadMatch;
    });
  }, [reportData.raw_orders, fromDate, toDate, columnFilters]);

  // Paginated Orders
  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredOrders, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;

  // KPIs
  const kpiMetrics = useMemo(() => {
    const total = filteredOrders.length;
    const zeroVariance = filteredOrders.filter(o => o.variance_status === 'Zero Variance').length;
    const partiallyMatched = filteredOrders.filter(o => o.variance_status === 'Partially Matched' || o.variance_status === 'Within Tolerance').length;
    const shortage = filteredOrders.filter(o => o.variance_status.includes('Shortage')).length;
    const excess = filteredOrders.filter(o => o.variance_status.includes('Excess')).length;
    const rateDiscrepancy = filteredOrders.filter(o => o.variance_status.includes('Rate')).length;
    const grnNotFound = filteredOrders.filter(o => o.variance_status === 'GRN Not Found').length;
    const totalVarianceVal = filteredOrders.reduce((acc, o) => acc + Math.abs(Number(o.net_variance_amount || 0)), 0);
    const rate = total > 0 ? Math.round(((zeroVariance + partiallyMatched) / total) * 100) : 0;

    return { total, zeroVariance, partiallyMatched, shortage, excess, rateDiscrepancy, grnNotFound, totalVarianceVal, rate };
  }, [filteredOrders]);

  // Vendor Groups Filtered
  const filteredVendors = useMemo(() => {
    let list = reportData.vendors || [];
    if (!vendorSearchQuery.trim()) return list;
    const q = vendorSearchQuery.toLowerCase();
    return list.filter(v => (v.vendor_name || '').toLowerCase().includes(q));
  }, [reportData.vendors, vendorSearchQuery]);

  const toggleVendorExpand = (vName) => {
    setExpandedVendors(prev => ({ ...prev, [vName]: !prev[vName] }));
  };

  // Re-run batch check
  const handleRefresh = async () => {
    setSyncingLive(true);
    await fetchReport(true);
    setReRunMessage('GRN Difference report refreshed with live extraction & tolerance calculations.');
    setTimeout(() => setReRunMessage(''), 3500);
  };

  const getNetVarianceColor = (order) => {
    const isMissing = order?.variance_status === 'GRN Not Found' || !order?.grn_number || order?.grn_number === '—' || order?.grn_number === 'Not in Invoice';
    if (isMissing) {
      return 'text-blue-600';
    }
    const netVar = Number(order?.net_variance_amount || 0);
    const isWithinTol = order?.variance_status === 'Within Tolerance' || order?.variance_status === 'Partially Matched' || Boolean(order?.is_within_tolerance);
    const isZero = netVar === 0 || order?.variance_status === 'Zero Variance';

    if (isZero || isWithinTol) {
      return 'text-emerald-600';
    }

    if (order?.variance_status?.includes('Shortage') || order?.variance_status?.includes('Excess') || order?.variance_status?.includes('Quantity')) {
      return 'text-amber-600';
    }

    // Rate / Price Discrepancy
    return 'text-rose-600';
  };

  // Export to Excel
  const exportToExcel = () => {
    const rows = filteredOrders.map(o => ({
      'Cabinet': o.cabinet_name || 'General',
      'File Name': o.document_name,
      'Invoice Number': o.invoice_number,
      'Invoice Date': o.invoice_date,
      'Vendor Name': o.vendor_name,
      'GRN Number': o.grn_number,
      'Invoice Amount (₹)': o.invoice_amount,
      'GRN Received Amount (₹)': o.grn_amount,
      'Net Variance (₹)': o.net_variance_amount,
      'Delivery Status': o.variance_status,
      'Upload Time': formatUploadTime(o.created_at)
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'GRN_Difference_Report');
    XLSX.writeFile(wb, `GRN_Difference_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Zero Variance', label: 'Zero Variance' },
    { value: 'Partially Matched', label: 'Partially Matched' },
    { value: 'Quantity Shortage', label: 'Quantity Shortage' },
    { value: 'Quantity Excess', label: 'Quantity Excess' },
    { value: 'Rate Discrepancy', label: 'Rate Discrepancy' },
    { value: 'GRN Not Found', label: 'GRN Not Found' }
  ];

  const cabinetOptions = useMemo(() => {
    const list = availableCabinetList.map(c => ({ value: c, label: c }));
    return [{ value: 'All', label: 'All Cabinets' }, ...list];
  }, [availableCabinetList]);

  return (
    // Exact outer wrapper matching PoDifferenceReport.jsx
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Fixed Header */}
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
            <h1 className="text-lg font-bold text-slate-800 tracking-tight">
              GRN Difference Report
            </h1>
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${sapStatus.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
              {sapStatus.label}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto pl-4">
          {/* View Mode Toggle (Data Table, Vendor Grouped, Analytics) */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button 
              onClick={() => setViewMode('Table')}
              className={`flex items-center gap-1.5 px-3 py-1 font-medium rounded text-xs transition-colors cursor-pointer ${viewMode === 'Table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <TableIcon size={13} /> Data Table
            </button>
            <button 
              onClick={() => setViewMode('Vendor')}
              className={`flex items-center gap-1.5 px-3 py-1 font-medium rounded text-xs transition-colors cursor-pointer ${viewMode === 'Vendor' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <Users size={13} /> Vendor Grouped
            </button>
            <button 
              onClick={() => setViewMode('Chart')}
              className={`flex items-center gap-1.5 px-3 py-1 font-medium rounded text-xs transition-colors cursor-pointer ${viewMode === 'Chart' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <BarChart2 size={13} /> Analytics
            </button>
          </div>
          
          {/* Refresh / Re-check Button */}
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

            {/* 2. Delivery Status */}
            <TopFilterDropdown
              label="Delivery Status"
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

          {/* VIEW 1: DATA TABLE VIEW */}
          {viewMode === 'Table' && (
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left border-collapse min-w-max">
                  {/* Two-tier Sticky Header */}
                  <thead className="bg-slate-50 sticky top-0 z-10">
                    <tr className="bg-slate-100">
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Cabinet</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">File Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Invoice Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Invoice Date</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Vendor Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">GRN Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">Invoice Amount</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">GRN Amount</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">Net Variance</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">Delivery Status</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">Action</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200">Upload Time</th>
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
                          value={columnFilters.date} 
                          onChange={e => handleColumnFilterChange('date', e.target.value)} 
                          className={getFilterInputClass(columnFilters.date)} 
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
                          value={columnFilters.grn_number} 
                          onChange={e => handleColumnFilterChange('grn_number', e.target.value)} 
                          className={getFilterInputClass(columnFilters.grn_number)} 
                          placeholder="Filter GRN..." 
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
                          value={columnFilters.grn_amount} 
                          onChange={e => handleColumnFilterChange('grn_amount', e.target.value)} 
                          className={getFilterInputClass(columnFilters.grn_amount, 'text-right')} 
                          placeholder="Filter GRN amt..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.net_variance_amount} 
                          onChange={e => handleColumnFilterChange('net_variance_amount', e.target.value)} 
                          className={getFilterInputClass(columnFilters.net_variance_amount, 'text-right')} 
                          placeholder="Filter variance..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.variance_status} 
                          onChange={e => handleColumnFilterChange('variance_status', e.target.value)} 
                          className={getFilterInputClass(columnFilters.variance_status, 'text-center')} 
                          placeholder="Filter status..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200 bg-slate-100/50"></td>
                      <td className="p-1">
                        <input 
                          type="text" 
                          value={columnFilters.upload_time} 
                          onChange={e => handleColumnFilterChange('upload_time', e.target.value)} 
                          className={getFilterInputClass(columnFilters.upload_time)} 
                          placeholder="Filter upload..." 
                        />
                      </td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan="12" className="p-16 text-center text-slate-400">
                          <RefreshCw size={32} className="animate-spin mx-auto text-primary-500 mb-3" />
                          <span className="font-medium">Loading GRN Difference records...</span>
                        </td>
                      </tr>
                    ) : paginatedOrders.length === 0 ? (
                      <tr>
                        <td colSpan="12" className="p-12 text-center text-slate-400">
                          No matching GRN Difference records found.
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((row, idx) => {
                        const isZero = row.variance_status === 'Zero Variance' || row.variance_status === 'Within Tolerance' || row.variance_status === 'Partially Matched' || Boolean(row.is_within_tolerance);
                        const isMissing = row.variance_status === 'GRN Not Found' || !row?.grn_number || row?.grn_number === '—' || row?.grn_number === 'Not in Invoice';
                        const rowClass = 'hover:bg-slate-50 transition-colors border-b border-slate-100';

                        return (
                          <tr key={row.document_id || idx} className={rowClass}>
                            {/* 1. Cabinet */}
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap border-r border-slate-200 text-xs font-medium">
                              {highlightMatch(row.cabinet_name || 'General', columnFilters.cabinet_name)}
                            </td>

                            {/* 2. File Name */}
                            <td className="px-3 py-2 text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs max-w-[180px] truncate" title={row.document_name}>
                              {highlightMatch(row.document_name || '—', columnFilters.document_name)}
                            </td>

                            {/* 3. Invoice Number */}
                            <td className="px-3 py-2 font-medium whitespace-nowrap border-r border-slate-200">
                              <span className="text-primary-700 font-semibold">
                                {highlightMatch(row.invoice_number, columnFilters.invoice_number)}
                              </span>
                            </td>

                            {/* 4. Invoice Date */}
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs">
                              {highlightMatch(row.invoice_date || '—', columnFilters.date)}
                            </td>

                            {/* 5. Vendor Name */}
                            <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap border-r border-slate-200">
                              {highlightMatch(row.vendor_name || '—', columnFilters.vendor_name)}
                            </td>

                            {/* 6. GRN Number */}
                            <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                              {row.grn_number && row.grn_number !== '—' ? (
                                <div className="flex items-center gap-1.5">
                                  <span>{highlightMatch(row.grn_number, columnFilters.grn_number)}</span>
                                  <Tooltip content="Copy GRN">
                                    <button 
                                      onClick={() => copyToClipboard(row.grn_number, row.document_id)}
                                      className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                                    >
                                      {copiedGrn === row.document_id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                                    </button>
                                  </Tooltip>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">Not in Invoice</span>
                              )}
                            </td>

                            {/* 7. Invoice Amount */}
                            <td className="px-3 py-2 text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs text-right font-medium">
                              ₹{Number(row.invoice_amount || 0).toLocaleString()}
                            </td>

                            {/* 8. GRN Amount */}
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs text-right font-medium">
                              ₹{Number(row.grn_amount || 0).toLocaleString()}
                            </td>

                            {/* 9. Net Variance */}
                            <td className={`px-3 py-2 whitespace-nowrap border-r border-slate-200 text-xs text-right font-bold ${getNetVarianceColor(row)}`}>
                              {row.net_variance_amount > 0 ? `+₹${row.net_variance_amount.toLocaleString()}` : `₹${row.net_variance_amount.toLocaleString()}`}
                            </td>

                            {/* 10. Delivery Status (Clean text without outer box coverage, clickable) */}
                            <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                              <Tooltip content="Click to view GRN difference line details">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRecord(row)}
                                  className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                    isMissing
                                      ? 'text-blue-600 font-semibold'
                                      : isZero
                                      ? 'text-emerald-600'
                                      : row.variance_status?.includes('Shortage') || row.variance_status?.includes('Excess') || row.variance_status?.includes('Quantity')
                                      ? 'text-amber-600'
                                      : 'text-rose-600'
                                  }`}
                                >
                                  <span>{highlightMatch(row.variance_status, columnFilters.variance_status)}</span>
                                  <FileText size={12} className="opacity-70 shrink-0" />
                                </button>
                              </Tooltip>
                            </td>

                            {/* 11. Action (Eye icon -> opens 3-Way Matching Verification Screen) */}
                            <td className="px-3 py-2 text-center whitespace-nowrap border-r border-slate-200">
                              <Tooltip content="Open 3-Way Matching Verification Screen">
                                <button
                                  onClick={() => navigate(`/documents/${row.document_id}/3way-match`)}
                                  className="p-1.5 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Eye size={16} />
                                </button>
                              </Tooltip>
                            </td>

                            {/* 12. Upload Time */}
                            <td className="px-3 py-2 text-slate-500 whitespace-nowrap text-xs">
                              {formatUploadTime(row.created_at)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Sticky Pagination matching PoDifferenceReport.jsx */}
              <div className="bg-white border-t border-x border-slate-200 px-4 py-2 flex items-center justify-between shrink-0 text-xs text-slate-600">
                <div>
                  Showing {filteredOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredOrders.length)} of {filteredOrders.length} Results
                </div>

                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button 
                      onClick={() => setCurrentPage(1)} 
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button 
                      onClick={() => setCurrentPage(p => Math.max(p - 1, 1))} 
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>
                  <span className="px-2 font-bold">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Tooltip content="Next Page">
                    <button 
                      onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))} 
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button 
                      onClick={() => setCurrentPage(totalPages)} 
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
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
            <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden min-h-0 p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="relative w-72">
                  <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                  <input 
                    type="text" 
                    value={vendorSearchQuery} 
                    onChange={e => setVendorSearchQuery(e.target.value)}
                    placeholder="Search vendors..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:border-primary-500 focus:outline-none"
                  />
                </div>
                <span className="text-xs text-slate-500">
                  Showing <strong>{filteredVendors.length}</strong> vendors
                </span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3">
                {filteredVendors.length === 0 ? (
                  <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
                    No vendors found.
                  </div>
                ) : (
                  filteredVendors.map((vendor, vIdx) => {
                    const isExpanded = !!expandedVendors[vendor.vendor_name];

                    return (
                      <div key={vIdx} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                        <div 
                          onClick={() => toggleVendorExpand(vendor.vendor_name)}
                          className="px-4 py-3 bg-slate-50/80 hover:bg-slate-100/80 cursor-pointer flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-slate-400">
                              <ChevronDown size={16} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                            </span>
                            <div>
                              <h3 className="text-sm font-bold text-slate-900">{vendor.vendor_name}</h3>
                              <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                                <span>{vendor.total_invoices} Invoices</span>
                                <span>•</span>
                                <span className="text-emerald-600 font-semibold">{vendor.zero_variance_count} Zero Variance</span>
                                {vendor.partially_matched_count > 0 && (
                                  <>
                                    <span>•</span>
                                    <span className="text-emerald-600 font-semibold">{vendor.partially_matched_count} Partially Matched</span>
                                  </>
                                )}
                                <span>•</span>
                                <span className="text-amber-600 font-semibold">{vendor.shortage_count} Shortages</span>
                                <span>•</span>
                                <span className="text-amber-600 font-semibold">{vendor.excess_count} Excess</span>
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-xs font-bold text-slate-700">
                              Net Variance: <span className={vendor.total_net_variance > 0 ? 'text-rose-600' : vendor.total_net_variance < 0 ? 'text-emerald-600' : 'text-slate-600'}>
                                {vendor.total_net_variance > 0 ? `+₹${vendor.total_net_variance.toLocaleString()}` : `₹${vendor.total_net_variance.toLocaleString()}`}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Billed: ₹{vendor.total_invoice_amount.toLocaleString()} | Delivered: ₹{vendor.total_grn_amount.toLocaleString()}
                            </div>
                          </div>
                        </div>

                        {/* Collapsible Order list for vendor */}
                        {isExpanded && (
                          <div className="border-t border-slate-200 p-2 bg-white">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                <tr>
                                  <th className="py-2 px-3">Invoice #</th>
                                  <th className="py-2 px-3">Date</th>
                                  <th className="py-2 px-3">GRN #</th>
                                  <th className="py-2 px-3 text-right">Inv Amount</th>
                                  <th className="py-2 px-3 text-right">GRN Amount</th>
                                  <th className="py-2 px-3 text-right">Net Variance</th>
                                  <th className="py-2 px-3 text-center">Status</th>
                                  <th className="py-2 px-3 text-center">Detail</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {vendor.orders.map((o, oIdx) => (
                                  <tr key={oIdx} className="hover:bg-slate-50/60 transition-colors">
                                    <td className="py-2 px-3 font-semibold text-primary-700">{o.invoice_number}</td>
                                    <td className="py-2 px-3 text-slate-500">{o.invoice_date}</td>
                                    <td className="py-2 px-3 font-mono text-slate-600">{o.grn_number}</td>
                                    <td className="py-2 px-3 text-right text-slate-800">₹{Number(o.invoice_amount || 0).toLocaleString()}</td>
                                    <td className="py-2 px-3 text-right text-slate-600">₹{Number(o.grn_amount || 0).toLocaleString()}</td>
                                    <td className={`py-2 px-3 text-right font-bold ${getNetVarianceColor(o)}`}>
                                      {o.net_variance_amount > 0 ? `+₹${o.net_variance_amount.toLocaleString()}` : `₹${o.net_variance_amount.toLocaleString()}`}
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                       <Tooltip content="Click to view GRN difference details">
                                          <button
                                            type="button"
                                            onClick={() => setSelectedRecord(o)}
                                            className={`inline-flex items-center justify-center gap-1 text-[11px] font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                              isMissing ? 'text-blue-600' : isZero ? 'text-emerald-600' : 'text-rose-600'
                                            }`}
                                          >
                                            <span>{o.variance_status}</span>
                                            <FileText size={11} className="opacity-70 shrink-0" />
                                          </button>
                                        </Tooltip>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <Tooltip content="View Details">
                                        <button 
                                          onClick={() => setSelectedRecord(o)}
                                          className="text-primary-600 hover:text-primary-800 p-1 rounded cursor-pointer"
                                        >
                                          <FileText size={14} />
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
            <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Invoices</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">{kpiMetrics.total}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Zero Variance</div>
                  <div className="text-2xl font-black text-emerald-600 mt-1">{kpiMetrics.zeroVariance}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Shortages / Excess</div>
                  <div className="text-2xl font-black text-rose-600 mt-1">{kpiMetrics.shortage + kpiMetrics.excess}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Net Variance</div>
                  <div className="text-2xl font-black text-slate-800 mt-1">₹{kpiMetrics.totalVarianceVal.toLocaleString()}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-800">Delivery Status Breakdown</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {kpiMetrics.totalOrders || 0}
                    </span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={[
                        { name: 'Zero Variance', count: kpiMetrics.zeroVariance },
                        { name: 'Shortages', count: kpiMetrics.shortage },
                        { name: 'Excess', count: kpiMetrics.excess },
                        { name: 'Rate Diff', count: kpiMetrics.rateDiscrepancy },
                        { name: 'GRN Missing', count: kpiMetrics.grnNotFound }
                      ]}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} name="Invoices" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-800">Variance Distribution</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {kpiMetrics.totalOrders || 0}
                    </span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Zero Variance', value: kpiMetrics.zeroVariance || 0, color: '#10b981' },
                            { name: 'Shortages', value: kpiMetrics.shortage || 0, color: '#f43f5e' },
                            { name: 'Excess', value: kpiMetrics.excess || 0, color: '#f59e0b' },
                            { name: 'Rate Diff', value: kpiMetrics.rateDiscrepancy || 0, color: '#6366f1' },
                            { name: 'GRN Missing', value: kpiMetrics.grnNotFound || 0, color: '#a855f7' }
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
                            { name: 'Zero Variance', color: '#10b981' },
                            { name: 'Shortages', color: '#f43f5e' },
                            { name: 'Excess', color: '#f59e0b' },
                            { name: 'Rate Diff', color: '#6366f1' },
                            { name: 'GRN Missing', color: '#a855f7' }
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
                            const pieList = [
                              { name: 'Zero Variance', value: kpiMetrics.zeroVariance || 0 },
                              { name: 'Shortages', value: kpiMetrics.shortage || 0 },
                              { name: 'Excess', value: kpiMetrics.excess || 0 },
                              { name: 'Rate Diff', value: kpiMetrics.rateDiscrepancy || 0 },
                              { name: 'GRN Missing', value: kpiMetrics.grnNotFound || 0 }
                            ];
                            const total = pieList.reduce((acc, c) => acc + (c.value || 0), 0);
                            const item = pieList.find(d => d.name === value);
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
          )}

        </div>

      {/* Line Item Detail Modal */}
      <GrnDifferenceDetailModal 
        isOpen={!!selectedRecord} 
        onClose={() => setSelectedRecord(null)} 
        record={selectedRecord} 
      />
    </div>
  );
}
