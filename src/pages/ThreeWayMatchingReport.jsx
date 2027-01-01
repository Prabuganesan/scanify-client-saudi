import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertCircle, AlertTriangle, FileText, ChevronDown, ChevronUp, Calendar, 
  Eye, Users, GitCompare, Search, X, Info, Database, Filter, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import SapVerificationLogModal from '../components/documents/SapVerificationLogModal';
import Tooltip from '../components/common/Tooltip';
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
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell, LabelList 
} from 'recharts';

// Helper for dynamic SVG tspan multi-line wrapping
const wrapText = (str, maxChars = 26) => {
  if (!str) return [''];
  if (str.length <= maxChars) return [str];
  const words = String(str).split(' ');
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

export default function ThreeWayMatchingReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [reRunning, setReRunning] = useState(false);
  const [reRunProgress, setReRunProgress] = useState({ current: 0, total: 0 });
  const [reRunMessage, setReRunMessage] = useState('');
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Vendor' | 'Chart'
  const [reportData, setReportData] = useState({ kpis: {}, vendors: [], raw_orders: [] });
  const [selectedLogRecord, setSelectedLogRecord] = useState(null);
  const [sapStatus, setSapStatus] = useState({
    isActive: true,
    label: 'SAP Active'
  });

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
      date: '',
      vendor_name: '',
      po_number: '',
      grn_number: '',
      matching_status: '',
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
    po_number: '',
    grn_number: '',
    matching_status: '',
    upload_time: ''
  });

  // Expanded Vendors (for Vendor View)
  const [expandedVendors, setExpandedVendors] = useState({});
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');

  // Top Vendors Reconciliation Card State
  const [topVendorSearchQuery, setTopVendorSearchQuery] = useState('');
  const [topVendorLimit, setTopVendorLimit] = useState('10');
  const [topVendorViewMode, setTopVendorViewMode] = useState('chart');
  const [topVendorPage, setTopVendorPage] = useState(1);

  // Reset top vendor page when filters change
  useEffect(() => {
    setTopVendorPage(1);
  }, [cabinetFilter, statusFilter, fromDate, toDate]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const formatUploadTime = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch {
      return '—';
    }
  };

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

  const fetchReport = async (isLiveSync = false) => {
    if (isLiveSync) setSyncingLive(true);
    else setLoading(true);

    try {
      const params = {};
      if (statusFilter !== 'All') params.statusFilter = statusFilter;
      if (cabinetFilter !== 'All') params.cabinetFilter = cabinetFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const res = await APIbridge.getThreeWayMatchingReport(params);
      setReportData(res || { kpis: {}, vendors: [], raw_orders: [] });

      // Update cabinet list ONLY with cabinets that actually contain documents
      if (!params.cabinetFilter || params.cabinetFilter === 'All') {
        const uniqueCabs = Array.from(
          new Set((res?.raw_orders || []).map(o => o.cabinet_name).filter(Boolean))
        ).sort();
        setAvailableCabinetList(uniqueCabs);
      }

      // All vendors start collapsed by default
      setExpandedVendors({});
    } catch (error) {
      console.error('Failed to fetch Three-Way Matching Report:', error);
    } finally {
      setTimeout(() => {
        setLoading(false);
        setSyncingLive(false);
      }, 150);
    }
  };

  useEffect(() => {
    fetchReport(false);
    setCurrentPage(1);
  }, [statusFilter, cabinetFilter, fromDate, toDate]);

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
    // 1. Identify non-matched records to re-run (Strictly skip 'Matched' records)
    const unmatchedOrders = (reportData.raw_orders || []).filter(
      r => !r.is_deleted && r.matching_status !== 'Matched' && r.matching_status !== 'Removed'
    );

    if (unmatchedOrders.length === 0) {
      await fetchReport(true);
      return;
    }

    setReRunning(true);
    setReRunProgress({ current: 0, total: unmatchedOrders.length });
    setReRunMessage(`Re-checking ${unmatchedOrders.length} unmatched record(s) against ERP...`);

    try {
      for (let i = 0; i < unmatchedOrders.length; i++) {
        const order = unmatchedOrders[i];
        setReRunProgress({ current: i + 1, total: unmatchedOrders.length });
        try {
          await APIbridge.performThreeWayMatch(order.document_id);
        } catch (err) {
          console.warn(`[ThreeWayMatchingReport] Re-run failed for doc ${order.document_id}:`, err);
        }
        if (i < unmatchedOrders.length - 1) {
          await new Promise(res => setTimeout(res, 250));
        }
      }
    } finally {
      await fetchReport(true);
      setReRunning(false);
      setReRunMessage(`Re-check complete: ${unmatchedOrders.length} records evaluated. Matched records preserved.`);
      setTimeout(() => setReRunMessage(''), 5000);
    }
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const toggleVendor = (vendorName) => {
    setExpandedVendors(prev => ({ ...prev, [vendorName]: !prev[vendorName] }));
  };

  // Local filtering combining sidebar + date + column filters (Strictly no deleted records)
  const filteredOrders = useMemo(() => {
    let list = (reportData.raw_orders || []).filter(r => !r.is_deleted && r.matching_status !== 'Removed');

    if (statusFilter && statusFilter !== 'All') {
      list = list.filter(r => {
        if (statusFilter === 'Matched') return r.matching_status === 'Matched';
        if (statusFilter === 'Partial Match') return r.matching_status === 'Partial Match';
        if (statusFilter === 'Mismatch') return r.matching_status === 'Mismatch' || r.matching_status === 'Mismatched';
        if (statusFilter === 'PO Not Found') return r.matching_status === 'PO Not Found';
        if (statusFilter === 'GRN Not Found') return r.matching_status === 'GRN Not Found';
        return r.matching_status === statusFilter;
      });
    }

    if (cabinetFilter && cabinetFilter !== 'All') {
      list = list.filter(r => (r.cabinet_name || 'General') === cabinetFilter || String(r.cabinet_id) === String(cabinetFilter));
    }

    if (fromDate) {
      const from = new Date(fromDate).getTime();
      list = list.filter(r => new Date(r.created_at || r.invoice_date).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      list = list.filter(r => new Date(r.created_at || r.invoice_date).getTime() <= to.getTime());
    }

    return list.filter(row => {
      if (columnFilters.cabinet_name) {
        const cab = (row.cabinet_name || 'General').toLowerCase();
        if (!cab.includes(columnFilters.cabinet_name.toLowerCase())) return false;
      }
      if (columnFilters.document_name && !row.document_name?.toLowerCase().includes(columnFilters.document_name.toLowerCase())) return false;
      if (columnFilters.invoice_number && !row.invoice_number?.toLowerCase().includes(columnFilters.invoice_number.toLowerCase())) return false;
      if (columnFilters.date) {
        const d = (row.invoice_date || '').toLowerCase();
        if (!d.includes(columnFilters.date.toLowerCase())) return false;
      }
      if (columnFilters.vendor_name && !row.vendor_name?.toLowerCase().includes(columnFilters.vendor_name.toLowerCase())) return false;
      if (columnFilters.po_number && !row.po_number?.toLowerCase().includes(columnFilters.po_number.toLowerCase())) return false;
      if (columnFilters.grn_number && !row.grn_number?.toLowerCase().includes(columnFilters.grn_number.toLowerCase())) return false;
      if (columnFilters.matching_status) {
        const effectiveStatus = (row.matching_status || '').toLowerCase();
        if (!effectiveStatus.includes(columnFilters.matching_status.toLowerCase())) return false;
      }
      if (columnFilters.upload_time) {
        const ut = formatUploadTime(row.created_at).toLowerCase();
        if (!ut.includes(columnFilters.upload_time.toLowerCase())) return false;
      }
      return true;
    });
  }, [reportData.raw_orders, statusFilter, cabinetFilter, fromDate, toDate, columnFilters]);

  // Paginated Data
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredOrders, currentPage]);

  // Group filtered orders by vendor for Vendor View with Vendor Name Search
  const filteredVendors = useMemo(() => {
    const vMap = new Map();
    const activeOrders = filteredOrders;

    activeOrders.forEach(o => {
      const key = o.vendor_name || 'Unassigned Vendor';
      if (!vMap.has(key)) {
        vMap.set(key, {
          vendor_name: key,
          orders: [],
          total_invoices: 0,
          matched_count: 0,
          partial_match_count: 0,
          mismatch_count: 0,
          po_not_found_count: 0,
          grn_not_found_count: 0,
          total_invoice_value: 0
        });
      }
      const group = vMap.get(key);
      group.orders.push(o);
      group.total_invoices++;
      if (o.matching_status === 'Matched') group.matched_count++;
      else if (o.matching_status === 'Partial Match') group.partial_match_count++;
      else if (o.matching_status === 'Mismatch' || o.matching_status === 'Mismatched') group.mismatch_count++;
      else if (o.matching_status === 'PO Not Found') group.po_not_found_count++;
      else if (o.matching_status === 'GRN Not Found') group.grn_not_found_count++;
      else group.mismatch_count++;
      group.total_invoice_value += Number(o.invoice_amount || 0);
    });

    let list = Array.from(vMap.values());
    if (vendorSearchQuery.trim()) {
      const q = vendorSearchQuery.trim().toLowerCase();
      list = list.filter(v => (v.vendor_name || '').toLowerCase().includes(q));
    }
    // Ascending alphabetical sort: e.g. 'Blue' before 'Boddy' (A -> Z)
    list.sort((a, b) => (a.vendor_name || '').localeCompare(b.vendor_name || '', undefined, { sensitivity: 'base' }));
    return list;
  }, [filteredOrders, vendorSearchQuery]);

  // Export to Excel
  const exportToExcel = () => {
    const rows = filteredOrders.map((o, idx) => ({
      'Sl No': idx + 1,
      'Cabinet': o.cabinet_name || 'General',
      'Invoice Name': o.document_name,
      'Vendor Name': o.vendor_name,
      'Invoice Number': o.invoice_number,
      'Invoice Date': o.invoice_date,
      'PO Number': o.po_number,
      'GRN Number': o.grn_number,
      'Matching Status': o.matching_status,
      'Upload Time': formatUploadTime(o.created_at)
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Three_Way_Matching_Report');
    XLSX.writeFile(wb, `Three_Way_Matching_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // KPIs & Chart Data
  const { kpiMetrics, chartData } = useMemo(() => {
    const total = filteredOrders.length;
    let matched = 0;
    let partialMatch = 0;
    let mismatch = 0;
    let poNotFound = 0;
    let grnNotFound = 0;
    const vendorBarMap = {};

    filteredOrders.forEach(o => {
      const st = o.matching_status;
      if (st === 'Matched') matched++;
      else if (st === 'Partial Match') partialMatch++;
      else if (st === 'Mismatch' || st === 'Mismatched') mismatch++;
      else if (st === 'PO Not Found') poNotFound++;
      else if (st === 'GRN Not Found') grnNotFound++;
      else mismatch++;

      const v = o.vendor_name || 'Other';
      if (!vendorBarMap[v]) {
        vendorBarMap[v] = { 
          vendor: v, 
          Matched: 0, 
          'Partial Match': 0,
          Mismatch: 0, 
          'PO Not Found': 0,
          'GRN Not Found': 0
        };
      }
      if (st === 'Matched') vendorBarMap[v].Matched++;
      else if (st === 'Partial Match') vendorBarMap[v]['Partial Match']++;
      else if (st === 'Mismatch' || st === 'Mismatched') vendorBarMap[v].Mismatch++;
      else if (st === 'PO Not Found') vendorBarMap[v]['PO Not Found']++;
      else if (st === 'GRN Not Found') vendorBarMap[v]['GRN Not Found']++;
      else vendorBarMap[v].Mismatch++;
    });

    const vendorChart = Object.values(vendorBarMap)
      .map(v => ({
        ...v,
        total: (v.Matched || 0) + (v['Partial Match'] || 0) + (v.Mismatch || 0) + (v['PO Not Found'] || 0) + (v['GRN Not Found'] || 0)
      }))
      .sort((a, b) => b.total - a.total);

    const pieItems = [
      { name: 'Matched', value: matched, color: '#10b981' },
      { name: 'Partial Match', value: partialMatch, color: '#f59e0b' },
      { name: 'Mismatch', value: mismatch, color: '#ef4444' },
      { name: 'PO Not Found', value: poNotFound, color: '#8b5cf6' },
      { name: 'GRN Not Found', value: grnNotFound, color: '#64748b' }
    ].filter(p => p.value > 0);

    return {
      kpiMetrics: {
        total,
        matched,
        partialMatch,
        mismatch,
        poNotFound,
        grnNotFound,
        rate: total > 0 ? Math.round((matched / total) * 100) : 0
      },
      chartData: {
        pie: pieItems,
        vendors: vendorChart
      }
    };
  }, [filteredOrders]);

  // Derived Top Vendors Filtering & Pagination for UI Model
  const filteredTopVendors = useMemo(() => {
    const list = chartData?.vendors || [];
    if (!topVendorSearchQuery.trim()) return list;
    const q = topVendorSearchQuery.toLowerCase().trim();
    return list.filter(v => (v.vendor || '').toLowerCase().includes(q));
  }, [chartData?.vendors, topVendorSearchQuery]);

  const activeTopVendors = filteredTopVendors;

  const topVendorPageSize = 5;
  const topVendorTotalPages = useMemo(() => {
    return Math.ceil(activeTopVendors.length / topVendorPageSize) || 1;
  }, [activeTopVendors.length]);

  const paginatedTopVendors = useMemo(() => {
    const start = (topVendorPage - 1) * topVendorPageSize;
    return activeTopVendors.slice(start, start + topVendorPageSize);
  }, [activeTopVendors, topVendorPage]);

  const topVendorShowingStart = activeTopVendors.length > 0 ? (topVendorPage - 1) * topVendorPageSize + 1 : 0;
  const topVendorShowingEnd = Math.min(topVendorPage * topVendorPageSize, activeTopVendors.length);

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Matched', label: 'Matched' },
    { value: 'Partial Match', label: 'Partial Match' },
    { value: 'Mismatch', label: 'Mismatch' },
    { value: 'PO Not Found', label: 'PO Not Found' },
    { value: 'GRN Not Found', label: 'GRN Not Found' }
  ];

  return (
    // Fixed wrapper matching PO and GRN Availability Reports (removes green margin/padding & prevents screen movement)
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Fixed Non-Movable Header */}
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
              Three-Way Matching Report
            </h1>
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${sapStatus.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
              {sapStatus.label}
            </span>
          </div>
        </div>

        {/* View Toggle & Actions (Only 3 views: Data Table, Vendor Grouped, Analytics) */}
        <div className="flex items-center gap-3">
          <div className="flex bg-slate-100 p-0.5 rounded-md border border-slate-200">
            <button 
              onClick={() => setViewMode('Table')}
              className={`flex items-center gap-1.5 px-3 py-1 font-medium rounded text-xs transition-colors ${viewMode === 'Table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <TableIcon size={13} /> Data Table
            </button>
            <button 
              onClick={() => setViewMode('Vendor')}
              className={`flex items-center gap-1.5 px-3 py-1 font-medium rounded text-xs transition-colors ${viewMode === 'Vendor' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <Users size={13} /> Vendor Grouped
            </button>
            <button 
              onClick={() => setViewMode('Chart')}
              className={`flex items-center gap-1.5 px-3 py-1 font-medium rounded text-xs transition-colors ${viewMode === 'Chart' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <BarChart2 size={13} /> Analytics
            </button>
          </div>
          
          {/* Refresh Button */}
          <Tooltip content={reRunning ? `Re-checking ${reRunProgress.current} of ${reRunProgress.total}...` : "Refresh"}>
            <button 
              onClick={handleRefresh} 
              disabled={loading || syncingLive || reRunning}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0 cursor-pointer"
            >
              <RefreshCw size={14} className={loading || syncingLive || reRunning ? 'animate-spin text-primary-600' : 'group-hover:text-primary-600'} />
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
          <button onClick={() => setReRunMessage('')} className="text-emerald-600 hover:text-emerald-900 font-bold ml-4">✕</button>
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

            {/* 2. Matching Status */}
            <TopFilterDropdown
              label="Matching Status"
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
      <div className="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
          
          {/* VIEW MODE 1: DATA TABLE */}
          {viewMode === 'Table' && (
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 h-full overflow-hidden">
              {/* Scrollable Table Container */}
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 sticky top-0 z-10">
                    <tr className="bg-slate-100">
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Cabinet</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Invoice Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Vendor Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Invoice Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">Invoice Date</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">PO Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">GRN Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">Matching Status</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">Action</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200">Upload Time</th>
                    </tr>
                    {/* Column Search/Filter Row */}
                    <tr className="bg-slate-50 border-b border-slate-200 font-normal">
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
                          placeholder="Filter name..." 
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
                          value={columnFilters.po_number} 
                          onChange={e => handleColumnFilterChange('po_number', e.target.value)} 
                          className={getFilterInputClass(columnFilters.po_number)} 
                          placeholder="Filter PO..." 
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
                          value={columnFilters.matching_status} 
                          onChange={e => handleColumnFilterChange('matching_status', e.target.value)} 
                          className={getFilterInputClass(columnFilters.matching_status, 'text-center')} 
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
                        <td colSpan="10" className="p-16 text-center text-slate-400">
                          <RefreshCw size={32} className="animate-spin mx-auto text-primary-500 mb-3" />
                          <span className="font-medium">Loading Three-Way Matching records...</span>
                        </td>
                      </tr>
                    ) : paginatedOrders.length === 0 ? (
                      <tr>
                        <td colSpan="10" className="p-16 text-center text-slate-400">
                          {selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
                            <div className="py-6 space-y-2 max-w-md mx-auto">
                              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                                <Database size={24} />
                              </div>
                              <p className="text-sm font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                              <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                            </div>
                          ) : (
                            'No matching records found.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((row, idx) => {
                        const rowClass = 'hover:bg-slate-50 transition-colors border-b border-slate-100';

                        return (
                          <tr key={row.document_id || idx} className={rowClass}>
                            {/* 1. Cabinet */}
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap border-r border-slate-200 text-xs font-medium">
                              {highlightMatch(row.cabinet_name || 'General', columnFilters.cabinet_name)}
                            </td>

                            {/* 2. Invoice Name */}
                            <td className="px-3 py-2 text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs max-w-[180px] truncate" title={row.document_name}>
                              {highlightMatch(row.document_name, columnFilters.document_name)}
                            </td>

                            {/* 3. Vendor Name */}
                            <td className="px-3 py-2 text-slate-800 font-semibold whitespace-nowrap border-r border-slate-200 max-w-[200px] truncate" title={row.vendor_name}>
                              {highlightMatch(row.vendor_name, columnFilters.vendor_name)}
                            </td>

                            {/* 4. Invoice Number */}
                            <td className="px-3 py-2 font-medium whitespace-nowrap border-r border-slate-200">
                              <span className="text-primary-700 font-semibold">
                                {highlightMatch(row.invoice_number, columnFilters.invoice_number)}
                              </span>
                            </td>

                            {/* 5. Invoice Date */}
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs">
                              {highlightMatch(row.invoice_date, columnFilters.date)}
                            </td>

                            {/* 6. PO Number */}
                            <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                              {row.po_number && row.po_number !== '—' ? (
                                <span className="font-semibold text-slate-800">{highlightMatch(row.po_number, columnFilters.po_number)}</span>
                              ) : (
                                <span className="text-slate-400 italic">—</span>
                              )}
                            </td>

                            {/* 7. GRN Number */}
                            <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                              {row.grn_number && row.grn_number !== '—' ? (
                                <span className="font-semibold text-slate-800">{highlightMatch(row.grn_number, columnFilters.grn_number)}</span>
                              ) : (
                                <span className="text-slate-400 italic">—</span>
                              )}
                            </td>

                            {/* 8. Matching Status (Clean text without box, plus log touch button) */}
                            <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                              <Tooltip content="View SAP Verification Log">
                                <button
                                  type="button"
                                  onClick={() => setSelectedLogRecord({ ...row, type: '3WAY', matching_status: row.matching_status })}
                                  className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                    row.matching_status === 'Matched' ? 'text-emerald-600' :
                                    row.matching_status === 'Partial Match' ? 'text-amber-600' : 'text-rose-600'
                                  }`}
                                >
                                  <span>{highlightMatch(row.matching_status, columnFilters.matching_status)}</span>
                                  <FileText size={12} className="opacity-70 shrink-0" />
                                </button>
                              </Tooltip>
                            </td>

                            {/* 9. Action (Eye icon) */}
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

                            {/* 10. Upload Time (after Eye button) */}
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap text-xs">
                              {highlightMatch(formatUploadTime(row.created_at), columnFilters.upload_time)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Flush ERP-Style Pagination */}
              {!loading && totalPages > 0 && (
                <div className="bg-slate-50 border-t border-x border-slate-200 px-3 py-1 flex items-center justify-between shrink-0 text-xs">
                  <div className="text-slate-600 font-medium ml-2">
                    Showing {filteredOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredOrders.length)} of {filteredOrders.length} Results
                  </div>
                  
                  <div className="flex items-center gap-1">
                    <Tooltip content="First Page">
                      <button
                        onClick={() => setCurrentPage(1)}
                        disabled={currentPage === 1}
                        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:text-slate-400 disabled:hover:bg-transparent cursor-pointer"
                      >
                        <ChevronsLeft size={16} />
                      </button>
                    </Tooltip>
                    <Tooltip content="Previous Page">
                      <button
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:text-slate-400 disabled:hover:bg-transparent cursor-pointer"
                      >
                        <ChevronLeft size={16} />
                      </button>
                    </Tooltip>
                    
                    <span className="px-2 font-semibold text-slate-800">
                      Page {currentPage} of {totalPages}
                    </span>

                    <Tooltip content="Next Page">
                      <button
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:text-slate-400 disabled:hover:bg-transparent cursor-pointer"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </Tooltip>
                    <Tooltip content="Last Page">
                      <button
                        onClick={() => setCurrentPage(totalPages)}
                        disabled={currentPage === totalPages}
                        className="p-1 rounded hover:bg-slate-200 text-slate-700 disabled:text-slate-400 disabled:hover:bg-transparent cursor-pointer"
                      >
                        <ChevronsRight size={16} />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              )}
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
                            ₹{vendorGroup.total_invoice_value.toLocaleString('en-IN')}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {vendorGroup.matched_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded font-semibold">
                                {vendorGroup.matched_count} Matched
                              </span>
                            )}
                            {vendorGroup.partial_match_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded font-semibold">
                                {vendorGroup.partial_match_count} Partial Match
                              </span>
                            )}
                            {vendorGroup.mismatch_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded font-semibold">
                                {vendorGroup.mismatch_count} Mismatch
                              </span>
                            )}
                            {vendorGroup.po_not_found_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded font-semibold">
                                {vendorGroup.po_not_found_count} PO Not Found
                              </span>
                            )}
                            {vendorGroup.grn_not_found_count > 0 && (
                              <span className="text-[11px] px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded font-semibold">
                                {vendorGroup.grn_not_found_count} GRN Not Found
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
                                <th className="px-4 py-2 border-r border-slate-200">Invoice Name</th>
                                <th className="px-4 py-2 border-r border-slate-200">Invoice Number</th>
                                <th className="px-4 py-2 border-r border-slate-200">Date</th>
                                <th className="px-4 py-2 border-r border-slate-200">PO Number</th>
                                <th className="px-4 py-2 border-r border-slate-200">GRN Number</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-center">Status</th>
                                <th className="px-4 py-2 border-r border-slate-200 text-center">Action</th>
                                <th className="px-4 py-2">Upload Time</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                            {vendorGroup.orders.map((o, oIdx) => {
                                const oRowClass = 'hover:bg-slate-50/80 transition-colors';

                                return (
                                  <tr key={oIdx} className={oRowClass}>
                                  <td className="px-4 py-2 text-slate-700 font-medium border-r border-slate-200">{o.cabinet_name || 'General'}</td>
                                  <td className="px-4 py-2 text-slate-700 border-r border-slate-200 max-w-[180px] truncate" title={o.document_name}>{o.document_name}</td>
                                  <td className="px-4 py-2 font-medium text-primary-700 border-r border-slate-200">
                                    {o.invoice_number}
                                  </td>
                                  <td className="px-4 py-2 text-slate-600 border-r border-slate-200">{o.invoice_date || '—'}</td>
                                  <td className="px-4 py-2 font-mono text-slate-700 border-r border-slate-200">{o.po_number}</td>
                                  <td className="px-4 py-2 font-mono text-slate-700 border-r border-slate-200">{o.grn_number}</td>
                                  <td className="px-4 py-2 text-center border-r border-slate-200">
                                    <Tooltip content="View SAP Verification Log">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedLogRecord({ ...o, type: '3WAY', matching_status: o.matching_status })}
                                          className={`inline-flex items-center justify-center gap-1 text-[11px] font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                            o.matching_status === 'Matched' ? 'text-emerald-600' :
                                            o.matching_status === 'Partial Match' ? 'text-amber-600' : 'text-rose-600'
                                          }`}
                                        >
                                          <span>{o.matching_status}</span>
                                          <FileText size={11} className="opacity-70 shrink-0" />
                                        </button>
                                      </Tooltip>
                                  </td>
                                  <td className="px-4 py-2 text-center border-r border-slate-200">
                                    <Tooltip content="Open 3-Way Matching Screen">
                                      <button 
                                        onClick={() => navigate(`/documents/${o.document_id}/3way-match`)}
                                        className="p-1 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded cursor-pointer"
                                      >
                                        <Eye size={15} />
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

          {/* VIEW MODE 3: ANALYTICS */}
          {viewMode === 'Chart' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-3xs">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Total Invoices</span>
                    <FileText size={16} className="text-slate-400" />
                  </div>
                  <div className="text-2xl font-black text-slate-800">{kpiMetrics.total}</div>
                  <div className="text-[11px] text-slate-400 mt-1">Total active documents</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-3xs">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">3-Way Matched</span>
                    <CheckCircle2 size={16} className="text-emerald-500" />
                  </div>
                  <div className="text-2xl font-black text-emerald-600">{kpiMetrics.matched}</div>
                  <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                    {kpiMetrics.rate}% matching accuracy
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-3xs">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Partial Match</span>
                    <AlertTriangle size={16} className="text-amber-500" />
                  </div>
                  <div className="text-2xl font-black text-amber-600">{kpiMetrics.partialMatch}</div>
                  <div className="text-[11px] text-amber-600 font-medium mt-1">Some lines matched</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-3xs">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-600">Mismatch</span>
                    <XCircle size={16} className="text-rose-500" />
                  </div>
                  <div className="text-2xl font-black text-rose-600">{kpiMetrics.mismatch}</div>
                  <div className="text-[11px] text-rose-500 font-medium mt-1">Tolerance exceeded</div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-3xs">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-purple-600">Missing in SAP</span>
                    <AlertCircle size={16} className="text-purple-500" />
                  </div>
                  <div className="text-2xl font-black text-purple-600">{kpiMetrics.poNotFound + kpiMetrics.grnNotFound}</div>
                  <div className="text-[11px] text-slate-400 mt-1">PO: {kpiMetrics.poNotFound} | GRN: {kpiMetrics.grnNotFound}</div>
                </div>
              </div>

              {/* 2-Column Side-by-Side Split Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                
                {/* Left Side: Status Breakdown (Donut/Pie Chart Card) */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-slate-900 tracking-tight">Three-Way Matching Status Distribution</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {chartData.pie.reduce((acc, c) => acc + (c.value || 0), 0)}
                    </span>
                  </div>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={chartData.pie.filter(d => d.value > 0)}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={3}
                          dataKey="value"
                          label={({ percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                          labelLine={false}
                        >
                          {chartData.pie.filter(d => d.value > 0).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <RechartsTooltip />
                        <Legend 
                          verticalAlign="bottom" 
                          height={36} 
                          iconType="circle" 
                          wrapperStyle={{ fontSize: '11px' }}
                          formatter={(value) => {
                            const total = chartData.pie.reduce((acc, c) => acc + (c.value || 0), 0);
                            const item = chartData.pie.find(d => d.name === value);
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

                {/* Right Side: TOP VENDORS RECONCILIATION CARD (Side-by-Side Split) */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                  
                  {/* Header Row: Title + Info Icon (Left) & Search Input (Right) */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 tracking-tight">Top Vendors Reconciliation</h3>
                      <div className="relative group cursor-pointer text-slate-400 hover:text-slate-600">
                        <Info size={16} />
                        <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 hidden group-hover:block w-56 p-2 bg-slate-900 text-white text-[11px] rounded shadow-lg z-30 text-center pointer-events-none">
                          Breakdown of 3-way matching status by top vendors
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
                      <span>Matched</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                      <span>Partial Match</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" />
                      <span>Mismatch</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#8b5cf6]" />
                      <span>PO Not Found</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#64748b]" />
                      <span>GRN Not Found</span>
                    </div>
                  </div>

                  {/* Main Bar Chart Area (Hardcoded 5 Vendors per Page) */}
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
                          <RechartsTooltip content={<CustomChartTooltip />} />
                          <Bar dataKey="Matched" stackId="a" fill="#10b981" />
                          <Bar dataKey="Partial Match" stackId="a" fill="#f59e0b" />
                          <Bar dataKey="Mismatch" stackId="a" fill="#ef4444" />
                          <Bar dataKey="PO Not Found" stackId="a" fill="#8b5cf6" />
                          <Bar dataKey="GRN Not Found" stackId="a" fill="#64748b">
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

      {/* SAP Verification Log Modal (Workflow-style Reference UI) */}
      <SapVerificationLogModal
        isOpen={!!selectedLogRecord}
        onClose={() => setSelectedLogRecord(null)}
        record={selectedLogRecord}
      />

    </div>
  );
}
