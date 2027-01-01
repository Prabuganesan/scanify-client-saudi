import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertCircle, FileText, ChevronDown, ChevronUp, Calendar, 
  Eye, Users, Search, History, Copy, Check, Filter, Trash2, ExternalLink,
  Folder, Scale, X, GitCompare, Info, Database, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell, LabelList
} from 'recharts';
import PoDifferenceDetailModal from '../components/documents/PoDifferenceDetailModal';
import { formatDateTime } from '../utils/dateUtils';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle, 
  SAP_VIEW_MODES,
  ChartPagination 
} from '../components/common/ReportSidebarDateFilter';
import Tooltip from '../components/common/Tooltip';

// Helper for dynamic SVG tspan multi-line wrapping
const wrapText = (str, maxChars = 26) => {
  if (!str) return [''];
  if (str.length <= maxChars) return [str];
  const words = str.split(' ');
  const lines = [];
  let currentLine = '';

  words.forEach(w => {
    if ((currentLine + ' ' + w).trim().length <= maxChars) {
      currentLine = (currentLine + ' ' + w).trim();
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = w;
    }
  });
  if (currentLine) lines.push(currentLine);
  return lines;
};

export default function PoDifferenceReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [reRunning, setReRunning] = useState(false);
  const [reRunProgress, setReRunProgress] = useState({ current: 0, total: 0 });
  const [reRunMessage, setReRunMessage] = useState('');
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Vendor' | 'Chart'
  const [reportData, setReportData] = useState({ kpis: {}, vendors: [], raw_orders: [] });
  const [copiedPo, setCopiedPo] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [sapStatus, setSapStatus] = useState({
    isActive: true,
    label: 'SAP'
  });

  // Variance status options
  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Zero Variance', label: 'Zero Variance' },
    { value: 'Partially Matched', label: 'Partially Matched' },
    { value: 'Price Discrepancy', label: 'Price Discrepancy' },
    { value: 'Quantity Discrepancy', label: 'Quantity Discrepancy' },
    { value: 'PO Not Found', label: 'PO Not Found' }
  ];

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  // Primary Applied Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [availableCabinetList, setAvailableCabinetList] = useState([]);
  const [systemCabinets, setSystemCabinets] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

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
      po_number: '',
      invoice_amount: '',
      po_contract_amount: '',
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

  // Column Filters for Table View (matching PoAvailabilityReport.jsx)
  const [columnFilters, setColumnFilters] = useState({
    cabinet_name: '',
    document_name: '',
    invoice_number: '',
    date: '',
    vendor_name: '',
    po_number: '',
    invoice_amount: '',
    po_contract_amount: '',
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
    setCopiedPo(id);
    setTimeout(() => setCopiedPo(null), 1500);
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

      const response = await APIbridge.client.get('/reports/sap/po-difference', { params });
      const res = response?.data;
      setReportData(res || { kpis: {}, vendors: [], raw_orders: [] });

      if (!params.cabinetFilter || params.cabinetFilter === 'All') {
        const uniqueCabs = Array.from(
          new Set((res?.raw_orders || []).map(o => o.cabinet_name).filter(Boolean))
        ).sort();
        setAvailableCabinetList(uniqueCabs);
      }
    } catch (err) {
      console.error('Failed to fetch PO Difference Report:', err);
    } finally {
      setTimeout(() => {
        setLoading(false);
        setSyncingLive(false);
      }, 600);
    }
  };

  useEffect(() => {
    fetchReport(false);
    setCurrentPage(1);
  }, [statusFilter, cabinetFilter, fromDate, toDate]);

  // Fetch all system cabinets on mount
  useEffect(() => {
    let isMounted = true;
    APIbridge.getCabinets().then(cabs => {
      if (isMounted && Array.isArray(cabs)) {
        setSystemCabinets(cabs);
      }
    }).catch(() => {});
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    APIbridge.client.get('/org/integrations').then(res => {
      if (!isMounted) return;
      const list = Array.isArray(res?.data) ? res.data : [];
      const sap = list.find(i => i.integration_key === 'sap' || i.integration_key === 'sap_b1');
      if (sap) {
        const isEnabled = Boolean(sap.is_enabled);
        setSapStatus({
          isActive: isEnabled,
          label: isEnabled ? 'SAP' : 'SAP Inactive'
        });
      }
    }).catch(() => {});
    return () => { isMounted = false; };
  }, []);

  const handleRefresh = async () => {
    setSyncingLive(true);
    await fetchReport(true);
    setReRunMessage('Report data refreshed with live extraction & tolerance calculations.');
    setTimeout(() => setReRunMessage(''), 3500);
  };

  const getNetVarianceColor = (order) => {
    const isMissing = order?.variance_status === 'PO Not Found' || !order?.po_number || order?.po_number === '—' || order?.po_number === 'Not in Invoice';
    if (isMissing) {
      return 'text-blue-600';
    }
    const netVar = Number(order?.net_variance_amount || 0);
    const isWithinTol = order?.variance_status === 'Within Tolerance' || order?.variance_status === 'Partially Matched' || Boolean(order?.is_within_tolerance);
    const isZero = netVar === 0 || order?.variance_status === 'Zero Variance';

    if (isZero || isWithinTol) {
      return 'text-emerald-600';
    }

    if (order?.variance_status?.includes('Quantity')) {
      return 'text-amber-600';
    }

    // Price Discrepancy or other discrepancy outside tolerance
    return 'text-rose-600';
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

    Object.keys(columnFilters).forEach(key => {
      const filterVal = columnFilters[key].trim().toLowerCase();
      if (!filterVal) return;

      orders = orders.filter(o => {
        if (key === 'date') {
          return (o.invoice_date || '').toLowerCase().includes(filterVal);
        }
        if (key === 'upload_time') {
          return formatUploadTime(o.created_at).toLowerCase().includes(filterVal);
        }
        if (key === 'invoice_amount') {
          return String(o.invoice_amount || '').toLowerCase().includes(filterVal);
        }
        if (key === 'po_contract_amount') {
          return String(o.po_contract_amount || '').toLowerCase().includes(filterVal);
        }
        if (key === 'net_variance_amount') {
          return String(o.net_variance_amount || '').toLowerCase().includes(filterVal);
        }
        return String(o[key] || '').toLowerCase().includes(filterVal);
      });
    });

    return orders;
  }, [reportData.raw_orders, fromDate, toDate, columnFilters]);

  // Grouped by Vendor with Vendor Name Search
  const filteredVendors = useMemo(() => {
    const map = {};
    filteredOrders.forEach(o => {
      const v = o.vendor_name || 'Unassigned Vendor';
      if (!map[v]) {
        map[v] = {
          vendor_name: v,
          orders: [],
          total_invoices: 0,
          zero_variance_count: 0,
          price_discrepancy_count: 0,
          qty_discrepancy_count: 0,
          po_not_found_count: 0,
          total_invoice_amount: 0,
          total_po_amount: 0,
          total_net_variance: 0
        };
      }
      map[v].orders.push(o);
      map[v].total_invoices += 1;
      if (o.variance_status === 'Zero Variance') {
        map[v].zero_variance_count += 1;
      } else if (o.variance_status === 'Partially Matched' || o.variance_status === 'Within Tolerance') {
        map[v].partially_matched_count = (map[v].partially_matched_count || 0) + 1;
      } else if (o.variance_status === 'PO Not Found') {
        map[v].po_not_found_count += 1;
      } else if (o.variance_status?.includes('Price') && o.variance_status?.includes('Quantity')) {
        map[v].price_discrepancy_count += 1;
        map[v].qty_discrepancy_count += 1;
      } else if (o.variance_status?.includes('Price')) {
        map[v].price_discrepancy_count += 1;
      } else if (o.variance_status?.includes('Quantity')) {
        map[v].qty_discrepancy_count += 1;
      } else {
        map[v].price_discrepancy_count += 1;
      }
      map[v].total_invoice_amount += Number(o.invoice_amount || 0);
      map[v].total_po_amount += Number(o.po_contract_amount || 0);
      map[v].total_net_variance += Number(o.net_variance_amount || 0);
    });

    let list = Object.values(map);
    if (vendorSearchQuery.trim()) {
      const q = vendorSearchQuery.trim().toLowerCase();
      list = list.filter(v => (v.vendor_name || '').toLowerCase().includes(q));
    }
    list.sort((a, b) => (a.vendor_name || '').localeCompare(b.vendor_name || '', undefined, { sensitivity: 'base' }));
    return list;
  }, [filteredOrders, vendorSearchQuery]);

  // KPIs & Chart Data
  const { kpiMetrics, chartData } = useMemo(() => {
    const total = filteredOrders.length;
    let zeroVariance = 0;
    let partiallyMatched = 0;
    let priceDiscrepancy = 0;
    let qtyDiscrepancy = 0;
    let poNotFound = 0;
    let totalNetVariance = 0;
    const vendorBarMap = {};

    filteredOrders.forEach(o => {
      const st = o.variance_status;
      const netV = Math.abs(Number(o.net_variance_amount || 0));
      totalNetVariance += netV;

      if (st === 'Zero Variance') zeroVariance++;
      else if (st === 'Partially Matched' || st === 'Within Tolerance') partiallyMatched++;
      else if (st?.includes('Price') && st?.includes('Quantity')) {
        priceDiscrepancy++;
        qtyDiscrepancy++;
      }
      else if (st?.includes('Quantity')) qtyDiscrepancy++;
      else if (st?.includes('Price')) priceDiscrepancy++;
      else if (st === 'PO Not Found') poNotFound++;
      else priceDiscrepancy++;

      const v = o.vendor_name || 'Unassigned Vendor';
      if (!vendorBarMap[v]) {
        vendorBarMap[v] = { 
          vendor: v, 
          'Zero Variance': 0, 
          'Partially Matched': 0,
          'Price Discrepancy': 0,
          'Quantity Discrepancy': 0,
          'PO Not Found': 0,
          total: 0
        };
      }
      if (st === 'Zero Variance') vendorBarMap[v]['Zero Variance']++;
      else if (st === 'Partially Matched' || st === 'Within Tolerance') vendorBarMap[v]['Partially Matched']++;
      else if (st?.includes('Quantity')) vendorBarMap[v]['Quantity Discrepancy']++;
      else if (st?.includes('Price')) vendorBarMap[v]['Price Discrepancy']++;
      else if (st === 'PO Not Found') vendorBarMap[v]['PO Not Found']++;
      else vendorBarMap[v]['Price Discrepancy']++;
      vendorBarMap[v].total++;
    });

    const vendorChart = Object.values(vendorBarMap);

    return {
      kpiMetrics: {
        total,
        zeroVariance,
        partiallyMatched,
        priceDiscrepancy,
        qtyDiscrepancy,
        poNotFound,
        totalNetVariance,
        rate: total > 0 ? Math.round(((zeroVariance + partiallyMatched) / total) * 100) : 0
      },
      chartData: {
        vendorChart,
        pieData: [
          { name: 'Zero Variance', value: zeroVariance, color: '#10b981' },
          { name: 'Partially Matched', value: partiallyMatched, color: '#059669' },
          { name: 'Price Discrepancy', value: priceDiscrepancy, color: '#f43f5e' },
          { name: 'Quantity Discrepancy', value: qtyDiscrepancy, color: '#f59e0b' },
          { name: 'PO Not Found', value: poNotFound, color: '#2563eb' }
        ].filter(p => p.value > 0)
      }
    };
  }, [filteredOrders]);

  // Top Vendors Chart State & Pagination
  const [topVendorSearchQuery, setTopVendorSearchQuery] = useState('');
  const [topVendorPage, setTopVendorPage] = useState(1);

  // Reset top vendor page when filters change
  useEffect(() => {
    setTopVendorPage(1);
  }, [cabinetFilter, statusFilter, fromDate, toDate]);

  const activeTopVendors = useMemo(() => {
    let list = chartData.vendorChart || [];
    if (topVendorSearchQuery.trim()) {
      const q = topVendorSearchQuery.toLowerCase().trim();
      list = list.filter(item => (item.vendor || '').toLowerCase().includes(q));
    }
    list = [...list].sort((a, b) => (b.total || 0) - (a.total || 0));
    return list;
  }, [chartData.vendorChart, topVendorSearchQuery]);

  const topVendorTotalPages = Math.max(1, Math.ceil(activeTopVendors.length / 5));
  const paginatedTopVendors = useMemo(() => {
    const start = (topVendorPage - 1) * 5;
    return activeTopVendors.slice(start, start + 5);
  }, [activeTopVendors, topVendorPage]);

  const topVendorShowingStart = activeTopVendors.length === 0 ? 0 : (topVendorPage - 1) * 5 + 1;
  const topVendorShowingEnd = Math.min(topVendorPage * 5, activeTopVendors.length);

  // Export to Excel
  const exportToExcel = () => {
    const rows = filteredOrders.map((o, idx) => ({
      'Sl No': idx + 1,
      'Cabinet': o.cabinet_name || 'General',
      'File Name': o.document_name,
      'Invoice Number': o.invoice_number,
      'Invoice Date': o.invoice_date,
      'Vendor Name': o.vendor_name,
      'PO Number': o.po_number,
      'Invoice Amount (₹)': o.invoice_amount,
      'PO Contract Amount (₹)': o.po_contract_amount,
      'Net Variance (₹)': o.net_variance_amount,
      'Variance Status': o.variance_status,
      'Price Tolerance %': o.price_tolerance_pct,
      'Qty Tolerance %': o.quantity_tolerance_pct,
      'Upload Time': formatUploadTime(o.created_at)
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PO_Difference_Report');
    XLSX.writeFile(wb, `PO_Difference_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };


  // Cabinet options combining all system cabinets and document cabinets (strictly deduplicated)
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
    return [{ value: 'All', label: 'All Cabinets' }, ...list.map(c => ({ value: c, label: c }))];
  }, [systemCabinets, availableCabinetList]);

  const selectedCabinetObj = useMemo(() => {
    if (cabinetFilter === 'All') return null;
    return (systemCabinets || []).find(c => (c.name || c.cabinet_name) === cabinetFilter || String(c.id) === String(cabinetFilter));
  }, [systemCabinets, cabinetFilter]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(start, start + itemsPerPage);
  }, [filteredOrders, currentPage, itemsPerPage]);

  return (
    // Exact outer wrapper matching PoAvailabilityReport.jsx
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
              PO Difference Report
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
          <Tooltip content={syncingLive ? "Refreshing live data..." : "Refresh Report Data"}>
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

            {/* 2. Variance Status */}
            <TopFilterDropdown
              label="Variance Status"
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

          {/* VIEW 1: DATA TABLE VIEW (Primary Cleaned Tabular View matching PoAvailabilityReport.jsx) */}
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
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">PO Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">Invoice Amount</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">PO Amount</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">Net Variance</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">Variance Status</th>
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
                          value={columnFilters.po_number} 
                          onChange={e => handleColumnFilterChange('po_number', e.target.value)} 
                          className={getFilterInputClass(columnFilters.po_number)} 
                          placeholder="Filter PO..." 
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
                          value={columnFilters.po_contract_amount} 
                          onChange={e => handleColumnFilterChange('po_contract_amount', e.target.value)} 
                          className={getFilterInputClass(columnFilters.po_contract_amount, 'text-right')} 
                          placeholder="Filter PO amount..." 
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
                          <span className="font-medium">Loading PO Difference records...</span>
                        </td>
                      </tr>
                    ) : paginatedOrders.length === 0 ? (
                      <tr>
                        <td colSpan="12" className="p-16 text-center text-slate-400">
                          {selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
                            <div className="py-6 space-y-2 max-w-md mx-auto">
                              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                                <Database size={24} />
                              </div>
                              <p className="text-sm font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                              <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                            </div>
                          ) : (
                            'No matching PO Difference records found.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((row, idx) => {
                        const isZero = row.variance_status === 'Zero Variance' || row.variance_status === 'Within Tolerance' || row.variance_status === 'Partially Matched' || Boolean(row.is_within_tolerance);
                        const isMissing = row.variance_status === 'PO Not Found' || !row?.po_number || row?.po_number === '—' || row?.po_number === 'Not in Invoice';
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

                             {/* 6. PO Number */}
                            <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                              {row.po_number && row.po_number !== '—' ? (
                                <div className="flex items-center gap-1.5">
                                  <span>{highlightMatch(row.po_number, columnFilters.po_number)}</span>
                                  <Tooltip content="Copy PO">
                                    <button 
                                      onClick={() => copyToClipboard(row.po_number, row.document_id)}
                                      className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                                    >
                                      {copiedPo === row.document_id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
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

                            {/* 8. PO Amount */}
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs text-right font-medium">
                              ₹{Number(row.po_contract_amount || 0).toLocaleString()}
                            </td>

                            {/* 9. Net Variance */}
                            <td className={`px-3 py-2 whitespace-nowrap border-r border-slate-200 text-xs text-right font-bold ${getNetVarianceColor(row)}`}>
                              {row.net_variance_amount > 0 ? `+₹${row.net_variance_amount.toLocaleString()}` : `₹${row.net_variance_amount.toLocaleString()}`}
                            </td>

                            {/* 10. Variance Status (Clean text without outer box coverage, clickable) */}
                            <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                              <Tooltip content="Click to view PO difference line details">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRecord(row)}
                                  className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                    isMissing
                                      ? 'text-blue-600'
                                      : isZero
                                      ? 'text-emerald-600'
                                      : row.variance_status?.includes('Quantity')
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

              {/* Sticky Pagination matching PoAvailabilityReport.jsx */}
              <div className="bg-white border-t border-x border-slate-200 px-4 py-2 flex items-center justify-between shrink-0 text-xs text-slate-600">
                <div>
                  Showing {filteredOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredOrders.length)} of {filteredOrders.length} Results
                </div>

                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button 
                      onClick={() => setCurrentPage(1)} 
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button 
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} 
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>
                  
                  <span className="px-3 py-1 font-semibold text-slate-800">
                    {currentPage} / {totalPages}
                  </span>

                  <Tooltip content="Next Page">
                    <button 
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} 
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button 
                      onClick={() => setCurrentPage(totalPages)} 
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronsRight size={16} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          )}

          {/* VIEW MODE 2: VENDOR GROUPED */}
          {viewMode === 'Vendor' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3 bg-white p-3 rounded-lg border border-slate-200 shadow-3xs">
                <div>
                  <span className="text-xs font-bold text-slate-800">
                    Grouped by Vendor ({filteredVendors.length} active vendors)
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search vendor name..."
                      value={vendorSearchQuery}
                      onChange={(e) => setVendorSearchQuery(e.target.value)}
                      className="pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-primary-500 focus:bg-white w-56 transition-all"
                    />
                    {vendorSearchQuery && (
                      <button 
                        onClick={() => setVendorSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center border-l border-slate-200 pl-3">
                    <button 
                      type="button"
                      onClick={() => {
                        const isAnyExpanded = filteredVendors.some(v => expandedVendors[v.vendor_name]);
                        if (isAnyExpanded) {
                          setExpandedVendors({});
                        } else {
                          const allExp = {};
                          filteredVendors.forEach(v => allExp[v.vendor_name] = true);
                          setExpandedVendors(allExp);
                        }
                      }}
                      className="text-xs px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded transition-colors cursor-pointer"
                    >
                      {filteredVendors.some(v => expandedVendors[v.vendor_name]) ? 'Collapse All' : 'Expand All'}
                    </button>
                  </div>
                </div>
              </div>

              {filteredVendors.length === 0 ? (
                <div className="p-12 text-center bg-white border border-slate-200 rounded-lg">
                  {selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
                    <div className="py-6 space-y-2 max-w-md mx-auto">
                      <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                        <Database size={24} />
                      </div>
                      <p className="text-sm font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                      <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                    </div>
                  ) : (
                    <span className="text-slate-400">No vendor records found matching your filters.</span>
                  )}
                </div>
              ) : (
                filteredVendors.map((vendorGroup, idx) => {
                  const isExp = !!expandedVendors[vendorGroup.vendor_name];

                  return (
                    <div key={idx} className="bg-white border border-slate-200 rounded-lg shadow-3xs overflow-hidden transition-all">
                      <div 
                        onClick={() => toggleVendor(vendorGroup.vendor_name)}
                        className="px-5 py-3.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between cursor-pointer border-b border-slate-200 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <ChevronDown size={16} className={`text-slate-400 transition-transform ${isExp ? 'rotate-180' : ''}`} />
                          <span className="font-bold text-slate-900 text-sm">
                            {highlightMatch(vendorGroup.vendor_name, vendorSearchQuery)}
                          </span>
                          <span className="text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-full shadow-3xs">
                            {vendorGroup.total_invoices} Invoices
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-xs text-slate-700 font-bold">
                            ₹{vendorGroup.total_invoice_amount.toLocaleString('en-IN')}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {vendorGroup.zero_variance_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded font-semibold">
                                {vendorGroup.zero_variance_count} Zero Variance
                              </span>
                            )}
                            {vendorGroup.partially_matched_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded font-semibold">
                                {vendorGroup.partially_matched_count} Partially Matched
                              </span>
                            )}
                            {vendorGroup.price_discrepancy_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded font-semibold">
                                {vendorGroup.price_discrepancy_count} Price Diff
                              </span>
                            )}
                            {vendorGroup.qty_discrepancy_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded font-semibold">
                                {vendorGroup.qty_discrepancy_count} Qty Diff
                              </span>
                            )}
                            {vendorGroup.po_not_found_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded font-semibold">
                                {vendorGroup.po_not_found_count} PO Not Found
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {isExp && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 font-medium">
                              <tr>
                                <th className="px-4 py-2 border-r border-slate-200">Cabinet</th>
                                <th className="px-4 py-2 border-r border-slate-200">File Name</th>
                                <th className="px-4 py-2 border-r border-slate-200">Invoice Number</th>
                                <th className="px-4 py-2 border-r border-slate-200">Date</th>
                                <th className="px-4 py-2 border-r border-slate-200">PO Number</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-right">Invoice Amount</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-right">PO Amount</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-right">Net Variance</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-center">Variance Status</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-center">Action</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-center">3-Way Screen</th>
                                <th className="px-4 py-2">Upload Time</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {vendorGroup.orders.map((o, oIdx) => {
                                const isZero = o.variance_status === 'Zero Variance' || o.variance_status === 'Within Tolerance' || o.variance_status === 'Partially Matched' || Boolean(o.is_within_tolerance);
                                const isMissing = o.variance_status === 'PO Not Found' || !o.po_number || o.po_number === '—';

                                return (
                                  <tr key={oIdx} className="hover:bg-slate-50/80 transition-colors">
                                    <td className="px-4 py-2 text-slate-700 font-medium border-r border-slate-200">{o.cabinet_name || 'General'}</td>
                                    <td className="px-4 py-2 text-slate-700 border-r border-slate-200 max-w-[180px] truncate" title={o.document_name}>{o.document_name}</td>
                                    <td className="px-4 py-2 font-medium text-primary-700 border-r border-slate-200">{o.invoice_number}</td>
                                    <td className="px-4 py-2 text-slate-600 border-r border-slate-200">{o.invoice_date || '—'}</td>
                                    <td className="px-4 py-2 font-mono text-slate-700 border-r border-slate-200">{o.po_number || '—'}</td>
                                    <td className="px-4 py-2 text-slate-800 text-right font-medium border-r border-slate-200">₹{Number(o.invoice_amount || 0).toLocaleString()}</td>
                                    <td className="px-4 py-2 text-slate-600 text-right font-medium border-r border-slate-200">₹{Number(o.po_contract_amount || 0).toLocaleString()}</td>
                                    <td className={`px-4 py-2 text-right font-bold border-r border-slate-200 ${getNetVarianceColor(o)}`}>
                                      {o.net_variance_amount > 0 ? `+₹${o.net_variance_amount.toLocaleString()}` : `₹${o.net_variance_amount.toLocaleString()}`}
                                    </td>
                                    <td className="px-4 py-2 text-center border-r border-slate-200">
                                       <Tooltip content="Click to view PO difference details">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedRecord(o)}
                                          className={`inline-flex items-center justify-center gap-1 text-[11px] font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                            isMissing
                                              ? 'text-blue-600'
                                              : isZero
                                              ? 'text-emerald-600'
                                              : o.variance_status?.includes('Quantity')
                                              ? 'text-amber-600'
                                              : 'text-rose-600'
                                          }`}
                                        >
                                          <span>{o.variance_status}</span>
                                          <FileText size={11} className="opacity-70 shrink-0" />
                                        </button>
                                      </Tooltip>
                                    </td>
                                    <td className="px-4 py-2 text-center border-r border-slate-200">
                                      <Tooltip content="View Line-Item PO Differences">
                                        <button
                                          onClick={() => setSelectedRecord(o)}
                                          className="p-1 text-slate-400 hover:text-teal-600 hover:bg-slate-100 rounded transition-colors cursor-pointer inline-flex items-center justify-center"
                                        >
                                          <Eye size={15} />
                                        </button>
                                      </Tooltip>
                                    </td>
                                    <td className="px-4 py-2 text-center border-r border-slate-200">
                                      <Tooltip content="Open 3-Way Matching Verification Screen">
                                        <button
                                          onClick={() => navigate(`/documents/${o.document_id}/3way-match`)}
                                          className="p-1 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded transition-colors cursor-pointer inline-flex items-center justify-center"
                                        >
                                          <GitCompare size={15} />
                                        </button>
                                      </Tooltip>
                                    </td>
                                    <td className="px-4 py-2 text-slate-600 text-xs">{formatUploadTime(o.created_at)}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* VIEW 3: ANALYTICS VIEW */}
          {viewMode === 'Chart' && (
            <div className="flex-1 overflow-auto p-6 space-y-6">
              {/* KPI Metrics Row */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Invoices</span>
                  <div className="text-2xl font-black text-slate-800 mt-1">{kpiMetrics.total}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Evaluated documents</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Zero Variance</span>
                  <div className="text-2xl font-black text-emerald-600 mt-1">{kpiMetrics.zeroVariance}</div>
                  <div className="text-[11px] text-emerald-600 mt-0.5">{kpiMetrics.rate}% exact agreement</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-600">Price Discrepancy</span>
                  <div className="text-2xl font-black text-rose-600 mt-1">{kpiMetrics.priceDiscrepancy}</div>
                  <div className="text-[11px] text-rose-500 mt-0.5">Unit rate variance</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-600">Net Variance</span>
                  <div className="text-2xl font-black text-rose-600 mt-1">
                    ₹{Number(kpiMetrics.totalNetVariance || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-rose-500 mt-0.5">Financial exposure</div>
                </div>
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Variance Breakdown</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {chartData.pieData.reduce((acc, c) => acc + (c.value || 0), 0)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-3">Distribution across PO variance types</p>
                  </div>
                  <div className="h-64 w-full">
                    {chartData.pieData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie 
                            data={chartData.pieData.filter(d => d.value > 0)} 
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
                            {chartData.pieData.filter(d => d.value > 0).map((entry, index) => (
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
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">No chart data</div>
                    )}
                  </div>
                </div>

                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col lg:col-span-2">
                  
                  {/* Header Row: Title + Info Icon (Left) & Search Input (Right) */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 tracking-tight">Top Vendors Variance Breakdown</h3>
                      <div className="relative group cursor-pointer text-slate-400 hover:text-slate-600">
                        <Info size={16} />
                        <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 hidden group-hover:block w-56 p-2 bg-slate-900 text-white text-[11px] rounded shadow-lg z-30 text-center pointer-events-none">
                          Breakdown of PO variance categories by top vendors
                        </div>
                      </div>
                    </div>

                    {/* Search Vendor Name Input */}
                    <div className="relative">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search vendor name..."
                        value={topVendorSearchQuery}
                        onChange={(e) => { setTopVendorSearchQuery(e.target.value); setTopVendorPage(1); }}
                        className="pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-primary-500 focus:bg-white text-slate-700 w-48 transition-colors font-medium"
                      />
                      {topVendorSearchQuery && (
                        <button onClick={() => setTopVendorSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Custom Status Legend Row */}
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 mb-4 font-medium border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#10b981]" />
                      <span>Zero Variance</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" />
                      <span>Partially Matched</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#f43f5e]" />
                      <span>Price Discrepancy</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                      <span>Quantity Discrepancy</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#2563eb]" />
                      <span>PO Not Found</span>
                    </div>
                  </div>

                  {/* Main Bar Chart Area (5 Vendors per Page) */}
                  <div style={{ height: Math.max(300, paginatedTopVendors.length * 56) }} className="w-full">
                    {paginatedTopVendors.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart 
                          layout="vertical" 
                          data={paginatedTopVendors} 
                          margin={{ top: 10, right: 40, left: 0, bottom: 20 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                          <XAxis 
                            type="number" 
                            tick={{ fontSize: 11, fill: '#64748b' }} 
                            allowDecimals={false}
                            stroke="#cbd5e1"
                            label={{ value: 'Number of Invoices', position: 'bottom', offset: 5, style: { fontSize: 11, fill: '#64748b', fontWeight: 600 } }}
                          />
                          <YAxis
                            dataKey="vendor"
                            type="category"
                            width={205}
                            stroke="#cbd5e1"
                            tick={({ x, y, payload }) => {
                              const text = String(payload.value || '');
                              const lines = wrapText(text, 26);
                              
                              if (lines.length > 1) {
                                const startY = -((lines.length - 1) * 6);
                                return (
                                  <g transform={`translate(${x},${y})`}>
                                    <text x={-195} y={startY} textAnchor="start" fill="#1e293b" fontSize={11} className="font-semibold">
                                      <title>{text}</title>
                                      {lines.map((line, idx) => (
                                        <tspan key={idx} x={-195} dy={idx === 0 ? 0 : 14}>{line}</tspan>
                                      ))}
                                    </text>
                                  </g>
                                );
                              }

                              return (
                                <g transform={`translate(${x},${y})`}>
                                  <text x={-195} y={4} textAnchor="start" fill="#1e293b" fontSize={11} className="font-semibold">
                                    <title>{text}</title>
                                    {text}
                                  </text>
                                </g>
                              );
                            }}
                            interval={0}
                          />
                          <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                          <Bar dataKey="Zero Variance" stackId="a" fill="#10b981" />
                          <Bar dataKey="Partially Matched" stackId="a" fill="#059669" />
                          <Bar dataKey="Price Discrepancy" stackId="a" fill="#f43f5e" />
                          <Bar dataKey="Quantity Discrepancy" stackId="a" fill="#f59e0b" />
                          <Bar dataKey="PO Not Found" stackId="a" fill="#2563eb">
                            <LabelList 
                              dataKey="total" 
                              position="right" 
                              style={{ fill: '#0f172a', fontWeight: 800, fontSize: 12 }} 
                            />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">
                        No vendors match your search criteria.
                      </div>
                    )}
                  </div>

                  {/* Footer Row: Vendor Count + 5-per-page Pagination */}
                  <ChartPagination
                    currentPage={topVendorPage}
                    totalItems={activeTopVendors.length}
                    itemsPerPage={5}
                    onPageChange={setTopVendorPage}
                    itemLabel="vendors"
                  />

                </div>
              </div>
            </div>
          )}

        </div>

      {/* PO Difference Detail Modal */}
      {selectedRecord && (
        <PoDifferenceDetailModal
          isOpen={Boolean(selectedRecord)}
          onClose={() => setSelectedRecord(null)}
          record={selectedRecord}
        />
      )}

    </div>
  );
}
