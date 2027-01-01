import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertCircle, FileText, ChevronDown, ChevronUp, Calendar, 
  Eye, Users, Search, History, Copy, Check, Filter, Trash2, ExternalLink,
  Folder, Info, X, Database, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell, LabelList 
} from 'recharts';
import SapVerificationLogModal from '../components/documents/SapVerificationLogModal';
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

// Helper to reliably determine if PO is available in SAP B1
export const isPoAvailableInSap = (row) => {
  if (!row) return false;
  if (row.is_deleted || row.po_status === 'Removed') return false;
  const sapNum = (row.sap_po_number || '').trim();
  const hasValidSap = Boolean(sapNum && sapNum !== '—' && !sapNum.toLowerCase().includes('not'));
  const rawStatus = (row.po_status || '').toLowerCase();
  if (rawStatus.includes('not')) return false;
  return hasValidSap && (rawStatus === 'available in sap' || rawStatus.includes('available'));
};

export const getPoDisplayStatus = (row) => {
  if (!row) return 'Not in SAP';
  return isPoAvailableInSap(row) ? 'Available in SAP' : 'Not in SAP';
};

export default function PoAvailabilityReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [reRunning, setReRunning] = useState(false);
  const [reRunProgress, setReRunProgress] = useState({ current: 0, total: 0 });
  const [reRunMessage, setReRunMessage] = useState('');
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Cabinet' | 'Vendor' | 'Chart'
  const [reportData, setReportData] = useState({ kpis: {}, vendors: [], raw_orders: [] });
  const [copiedPo, setCopiedPo] = useState(null);
  const [sapStatus, setSapStatus] = useState({
    isActive: true,
    label: 'SAP Active'
  });

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  // Primary Applied Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [availableCabinetList, setAvailableCabinetList] = useState([]);
  const [systemCabinets, setSystemCabinets] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedLogRecord, setSelectedLogRecord] = useState(null);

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
      extracted_po_number: '',
      sap_po_number: '',
      po_status: '',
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
    extracted_po_number: '',
    sap_po_number: '',
    po_status: '',
    upload_time: ''
  });

  // Expanded Revision Rows
  const [expandedRevisions, setExpandedRevisions] = useState({});
  // Expanded Vendors (for Vendor View)
  const [expandedVendors, setExpandedVendors] = useState({});

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const formatUploadTime = (dateStr) => {
    return formatDateTime(dateStr);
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

      const res = await APIbridge.getPoAvailabilityReport(params);
      setReportData(res || { kpis: {}, vendors: [], raw_orders: [] });

      // Update cabinet list ONLY with cabinets that actually contain documents
      if (!params.cabinetFilter || params.cabinetFilter === 'All') {
        const uniqueCabs = Array.from(
          new Set((res?.raw_orders || []).map(o => o.cabinet_name).filter(Boolean))
        ).sort();
        setAvailableCabinetList(uniqueCabs);
      }

      // Auto-expand first 3 vendors in vendor view
      if (res?.vendors && Array.isArray(res.vendors)) {
        const initExp = {};
        res.vendors.slice(0, 3).forEach((v, idx) => {
          initExp[v.vendor_name || idx] = true;
        });
        setExpandedVendors(prev => ({ ...initExp, ...prev }));
      }
    } catch (error) {
      console.error('Failed to fetch PO Availability Report:', error);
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
    // 1. Identify records that are NOT available in SAP (strictly skip already verified records)
    const unverifiedOrders = (reportData.raw_orders || []).filter(
      r => !r.is_deleted && !isPoAvailableInSap(r) && r.po_status !== 'Removed'
    );

    if (unverifiedOrders.length === 0) {
      await fetchReport(true);
      return;
    }

    setReRunning(true);
    setReRunProgress({ current: 0, total: unverifiedOrders.length });
    setReRunMessage(`Re-checking ${unverifiedOrders.length} unverified PO record(s) in SAP...`);

    try {
      for (let i = 0; i < unverifiedOrders.length; i++) {
        const order = unverifiedOrders[i];
        setReRunProgress({ current: i + 1, total: unverifiedOrders.length });
        try {
          await APIbridge.performThreeWayMatch(order.document_id);
        } catch (err) {
          console.warn(`[PoAvailabilityReport] Re-check failed for doc ${order.document_id}:`, err);
        }
        if (i < unverifiedOrders.length - 1) {
          await new Promise(res => setTimeout(res, 250));
        }
      }
    } finally {
      await fetchReport(true);
      setReRunning(false);
      setReRunMessage(`Re-check complete: ${unverifiedOrders.length} PO records evaluated. Verified records preserved.`);
      setTimeout(() => setReRunMessage(''), 5000);
    }
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const toggleRevision = (orderId) => {
    setExpandedRevisions(prev => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const toggleVendor = (vendorName) => {
    setExpandedVendors(prev => ({ ...prev, [vendorName]: !prev[vendorName] }));
  };

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedPo(id);
    setTimeout(() => setCopiedPo(null), 1800);
  };

  // Local filtering combining sidebar + date + column filters (Strictly no deleted records)
  const filteredOrders = useMemo(() => {
    let list = (reportData.raw_orders || []).filter(r => !r.is_deleted && r.po_status !== 'Removed');

    if (statusFilter && statusFilter !== 'All') {
      if (statusFilter === 'Available') {
        list = list.filter(r => isPoAvailableInSap(r));
      } else if (statusFilter === 'Not Available') {
        list = list.filter(r => !isPoAvailableInSap(r));
      }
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
      if (columnFilters.extracted_po_number && !row.extracted_po_number?.toLowerCase().includes(columnFilters.extracted_po_number.toLowerCase())) return false;
      if (columnFilters.sap_po_number && !row.sap_po_number?.toLowerCase().includes(columnFilters.sap_po_number.toLowerCase())) return false;
      if (columnFilters.po_status) {
        const displaySt = getPoDisplayStatus(row).toLowerCase();
        if (!displaySt.includes(columnFilters.po_status.toLowerCase())) return false;
      }
      if (columnFilters.upload_time) {
        const ut = formatUploadTime(row.created_at).toLowerCase();
        if (!ut.includes(columnFilters.upload_time.toLowerCase())) return false;
      }
      return true;
    });
  }, [reportData.raw_orders, cabinetFilter, fromDate, toDate, columnFilters]);

  // Paginated Data
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredOrders, currentPage]);

  // Group filtered orders by vendor for Vendor View (Exclude deleted/removed documents per user instruction)
  const filteredVendors = useMemo(() => {
    const vMap = new Map();
    const activeOrders = filteredOrders.filter(o => !o.is_deleted && o.po_status !== 'Removed');

    activeOrders.forEach(o => {
      const key = o.vendor_name || 'Unassigned Vendor';
      if (!vMap.has(key)) {
        vMap.set(key, {
          vendor_name: key,
          orders: [],
          total_invoices: 0,
          available_count: 0,
          missing_count: 0,
          pending_count: 0,
          total_invoice_value: 0,
          total_po_value: 0
        });
      }
      const group = vMap.get(key);
      group.orders.push(o);
      group.total_invoices++;
      if (isPoAvailableInSap(o)) group.available_count++;
      else group.missing_count++;
      group.total_invoice_value += Number(o.invoice_amount || 0);
      group.total_po_value += Number(o.po_value || 0);
    });

    const list = Array.from(vMap.values());
    list.sort((a, b) => (a.vendor_name || '').localeCompare(b.vendor_name || '', undefined, { sensitivity: 'base' }));
    return list;
  }, [filteredOrders]);

  // Export to Excel
  const exportToExcel = () => {
    const rows = filteredOrders.map((o, idx) => ({
      'Sl No': idx + 1,
      'Cabinet': o.cabinet_name || 'General',
      'File Name': o.document_name || '—',
      'Invoice Number': o.invoice_number,
      'Invoice Date': o.invoice_date,
      'Vendor Name': o.vendor_name,
      'Extracted PO Number': o.extracted_po_number !== '—' ? o.extracted_po_number : 'Not in Invoice',
      'SAP PO Number': o.sap_po_number !== '—' ? o.sap_po_number : 'Not in SAP',
      'PO Status': getPoDisplayStatus(o),
      'Upload Time': formatUploadTime(o.created_at)
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PO_Availability_Report');
    XLSX.writeFile(wb, `PO_Availability_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // KPIs & Chart Data (Revised POs count replaces Deleted Invoices per user instruction)
  const { kpiMetrics, chartData } = useMemo(() => {
    const total = filteredOrders.length;
    let available = 0;
    let missing = 0;
    let pending = 0;
    let revisions = 0;
    const vendorBarMap = {};

    filteredOrders.forEach(o => {
      const isRemoved = o.is_deleted || o.po_status === 'Removed';
      if (!isRemoved) {
        if (isPoAvailableInSap(o)) available++;
        else missing++;
      }

      if (
        o.number_of_po_matches?.includes('Multiple') || 
        o.po_type?.includes('Revised') || 
        (Array.isArray(o.revisions) && o.revisions.length > 0)
      ) {
        revisions++;
      }

      const v = o.vendor_name || 'Unassigned Vendor';
      if (!vendorBarMap[v]) {
        vendorBarMap[v] = { vendor: v, Available: 0, Missing: 0, Pending: 0, total: 0 };
      }
      if (isPoAvailableInSap(o)) vendorBarMap[v].Available++;
      else vendorBarMap[v].Missing++;
      vendorBarMap[v].total++;
    });

    const vendorChart = Object.values(vendorBarMap);

    return {
      kpiMetrics: {
        total,
        available,
        missing,
        pending,
        revisions: revisions || reportData.kpis?.revision_count || 0
      },
      chartData: {
        vendorChart,
        pieData: [
          { name: 'Available in SAP', value: available },
          { name: 'Not in SAP', value: missing }
        ].filter(p => p.value > 0)
      }
    };
  }, [filteredOrders, reportData.kpis]);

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

  const PIE_COLORS = ['#10b981', '#f43f5e', '#f59e0b'];

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Available', label: 'Available in SAP' },
    { value: 'Not Available', label: 'Not in SAP' }
  ];

  return (
    // Hard-fixed wrapper matching WorkflowReport.jsx
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Fixed Header (Cleaned: icon and SAP B1 badge removed per user instruction) */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0 shadow-sm z-30">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')} 
              className="p-1.5 hover:bg-slate-100 rounded text-slate-500 transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft size={18} strokeWidth={2} /> 
            </button>
          </Tooltip>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <h1 className="text-lg font-bold text-slate-800 tracking-tight">
              PO Availability Report
            </h1>
            <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${sapStatus.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
              {sapStatus.label}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto pl-4">
          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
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
          <Tooltip content={reRunning ? `Re-checking ${reRunProgress.current} of ${reRunProgress.total}...` : "Refresh Report Data"}>
            <button 
              onClick={handleRefresh} 
              disabled={loading || syncingLive || reRunning}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0"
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

            {/* 2. PO Status */}
            <TopFilterDropdown
              label="PO Status"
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

          {/* VIEW 1: DATA TABLE VIEW (Primary Cleaned Tabular View) */}
          {viewMode === 'Table' && (
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left border-collapse min-w-max">
                  {/* Two-tier Sticky Header */}
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-300">
                    <tr>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Cabinet</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">File Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Invoice Number</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Invoice Date</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Vendor Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Extracted PO</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">SAP PO</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100 text-center">PO Status</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100 text-center">Action</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200 bg-slate-100">Upload Time</th>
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
                          value={columnFilters.extracted_po_number} 
                          onChange={e => handleColumnFilterChange('extracted_po_number', e.target.value)} 
                          className={getFilterInputClass(columnFilters.extracted_po_number)}
                          placeholder="Filter extracted..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.sap_po_number} 
                          onChange={e => handleColumnFilterChange('sap_po_number', e.target.value)} 
                          className={getFilterInputClass(columnFilters.sap_po_number)}
                          placeholder="Filter SAP PO..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.po_status} 
                          onChange={e => handleColumnFilterChange('po_status', e.target.value)} 
                          className={getFilterInputClass(columnFilters.po_status, 'text-center')}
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
                          <span className="font-medium">Loading PO Availability records...</span>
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
                            'No matching Purchase Orders found.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((row, idx) => {
                        const isAvailable = isPoAvailableInSap(row);
                        const displayStatus = getPoDisplayStatus(row);
                        const rowClass = 'hover:bg-slate-50 transition-colors border-b border-slate-100';

                        return (
                          <tr key={row.document_id || idx} className={rowClass}>
                            {/* 1. Cabinet (Simple text alone) */}
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap border-r border-slate-200 text-xs font-medium">
                              {highlightMatch(row.cabinet_name || 'General', columnFilters.cabinet_name)}
                            </td>

                            {/* 2. File Name */}
                            <td className="px-3 py-2 text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs max-w-[180px] truncate" title={row.document_name}>
                              {highlightMatch(row.document_name || '—', columnFilters.document_name)}
                            </td>

                            {/* 3. Invoice Number (No deleted badge, clean text) */}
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
                            <td className="px-3 py-2 text-slate-800 font-semibold whitespace-nowrap border-r border-slate-200 max-w-[200px] truncate" title={row.vendor_name}>
                              {highlightMatch(row.vendor_name, columnFilters.vendor_name)}
                            </td>

                            {/* 6. Extracted PO Number ("Not in Invoice" fallback) */}
                            <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                              {row.extracted_po_number && row.extracted_po_number !== '—' ? (
                                highlightMatch(row.extracted_po_number, columnFilters.extracted_po_number)
                              ) : (
                                <span className="text-slate-400 italic">Not in Invoice</span>
                              )}
                            </td>

                            {/* 7. SAP PO Number (Plain text without box, no copy button) */}
                            <td className="px-3 py-2 whitespace-nowrap border-r border-slate-200">
                              {row.sap_po_number && row.sap_po_number !== '—' ? (
                                <span className="font-mono text-xs font-semibold text-slate-800">
                                  {highlightMatch(row.sap_po_number, columnFilters.sap_po_number)}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">Not in SAP</span>
                              )}
                            </td>

                            {/* 8. PO Status */}
                            <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                              <Tooltip content="View SAP Verification Log">
                                <button
                                  type="button"
                                  onClick={() => setSelectedLogRecord({ ...row, type: 'PO', po_status: displayStatus })}
                                  className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                    isAvailable ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  <span>{highlightMatch(displayStatus, columnFilters.po_status)}</span>
                                  <FileText size={12} className="opacity-70 shrink-0" />
                                </button>
                              </Tooltip>
                            </td>

                            {/* 9. Action (Eye icon alone) */}
                            <td className="px-3 py-2 text-center whitespace-nowrap border-r border-slate-200">
                              <Tooltip content="View Document Details">
                                <button
                                  onClick={() => navigate(`/documents/${row.document_id || row.invoice_number}`)}
                                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Eye size={15} />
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
                  <div className="flex items-center gap-0">
                    <Tooltip content="First Page">
                      <button 
                        onClick={() => setCurrentPage(1)} 
                        disabled={currentPage === 1}
                        className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700"
                      >
                        <ChevronsLeft size={14} />
                      </button>
                    </Tooltip>
                    <Tooltip content="Previous Page">
                      <button 
                        onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} 
                        disabled={currentPage === 1}
                        className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700"
                      >
                        <ChevronLeft size={14} />
                      </button>
                    </Tooltip>
                    
                    <div className="px-2 py-0.5 bg-white border border-slate-300 text-slate-800 rounded font-bold mx-1">
                      {currentPage}
                    </div>
                    
                    <Tooltip content="Next Page">
                      <button 
                        onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} 
                        disabled={currentPage === totalPages}
                        className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </Tooltip>
                    <Tooltip content="Last Page">
                      <button 
                        onClick={() => setCurrentPage(totalPages)} 
                        disabled={currentPage === totalPages}
                        className="p-1 rounded hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700"
                      >
                        <ChevronsRight size={14} />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: VENDOR GROUPED VIEW (Accordion by Vendor 1, Vendor 2...) */}
          {viewMode === 'Vendor' && (
            <div className="flex-1 overflow-auto p-4 bg-slate-50/50 space-y-4">
              {filteredVendors.length === 0 ? (
                <div className="p-12 text-center bg-white rounded-lg border border-slate-200">
                  {selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
                    <div className="py-6 space-y-2 max-w-md mx-auto">
                      <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                        <Database size={24} />
                      </div>
                      <p className="text-sm font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                      <p className="text-xs text-slate-500">Cabinet "{cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                    </div>
                  ) : (
                    <span className="text-slate-400">No vendors found matching the current filters.</span>
                  )}
                </div>
              ) : (
                filteredVendors.map((vendor, vIdx) => {
                  const isExp = expandedVendors[vendor.vendor_name];

                  return (
                    <div key={vIdx} className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden transition-all">
                      {/* Vendor Accordion Header */}
                      <div 
                        onClick={() => toggleVendor(vendor.vendor_name)}
                        className="px-4 py-3 bg-slate-50 hover:bg-slate-100 cursor-pointer flex items-center justify-between border-b border-slate-200"
                      >
                        <div className="flex items-center gap-3">
                          <span className={`p-1 rounded text-slate-400 transition-transform ${isExp ? 'rotate-90 text-primary-600' : ''}`}>
                            <ChevronRight size={16} />
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">{vendor.vendor_name}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                                {vendor.total_invoices} Invoices
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {vendor.available_count} Available in SAP • {vendor.missing_count + vendor.pending_count} Not in SAP
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-700">
                            {vendor.available_count} Available
                          </span>
                          {(vendor.missing_count + vendor.pending_count) > 0 && (
                            <span className="px-2.5 py-1 rounded text-xs font-bold bg-rose-100 text-rose-700">
                              {vendor.missing_count + vendor.pending_count} Not in SAP
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Vendor Table of Invoices */}
                      {isExp && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                              <tr>
                                <th className="px-3 py-2">Cabinet</th>
                                <th className="px-3 py-2">File Name</th>
                                <th className="px-3 py-2">Invoice #</th>
                                <th className="px-3 py-2">Invoice Date</th>
                                <th className="px-3 py-2">Extracted PO</th>
                                <th className="px-3 py-2">SAP PO</th>
                                <th className="px-3 py-2 text-center">PO Status</th>
                                <th className="px-3 py-2 text-center">Action</th>
                                <th className="px-3 py-2">Upload Time</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {vendor.orders.map((ord, oIdx) => {
                                const isOrdAvail = isPoAvailableInSap(ord);
                                const ordStatus = getPoDisplayStatus(ord);

                                return (
                                <tr key={oIdx} className="hover:bg-slate-50 transition-colors">
                                  <td className="px-3 py-2 text-slate-700 font-medium">{ord.cabinet_name || 'General'}</td>
                                  <td className="px-3 py-2 text-slate-700 max-w-[160px] truncate" title={ord.document_name}>{ord.document_name || '—'}</td>
                                  <td className="px-3 py-2 font-semibold text-primary-700">
                                    {ord.invoice_number}
                                  </td>
                                  <td className="px-3 py-2 text-slate-600">{ord.invoice_date || '—'}</td>
                                  <td className="px-3 py-2 font-mono text-slate-700">
                                    {ord.extracted_po_number !== '—' ? ord.extracted_po_number : <span className="text-slate-400 italic">Not in Invoice</span>}
                                  </td>
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                                    {ord.sap_po_number !== '—' ? ord.sap_po_number : <span className="text-slate-400 font-sans font-normal">Not in SAP</span>}
                                  </td>
                                  <td className="px-3 py-2 text-center">
                                    <Tooltip content="View SAP Verification Log">
                                      <button 
                                        type="button"
                                        onClick={() => setSelectedLogRecord({ ...ord, type: 'PO', po_status: ordStatus })}
                                        className={`inline-flex items-center justify-center gap-1 text-[11px] font-semibold hover:opacity-80 transition-opacity cursor-pointer ${isOrdAvail ? 'text-emerald-600' : 'text-rose-600'}`}
                                      >
                                        <span>{ordStatus}</span>
                                        <FileText size={11} className="opacity-70 shrink-0" />
                                      </button>
                                    </Tooltip>
                                  </td>
                                  <td className="px-3 py-2 text-center">
                                    <Tooltip content="View Document Details">
                                      <button 
                                        onClick={() => navigate(`/documents/${ord.document_id || ord.invoice_number}`)}
                                        className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                                      >
                                        <Eye size={14} />
                                      </button>
                                    </Tooltip>
                                  </td>
                                  <td className="px-3 py-2 text-slate-600">{formatUploadTime(ord.created_at)}</td>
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

          {/* VIEW 3: BI ANALYTICS (Charts Mode with scrollable vendor chart) */}
          {viewMode === 'Chart' && (
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              
              {/* 4 KPI Cards (Revised PO Count replaces Deleted Invoices per user instruction) */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <FileText size={14} /> Total Invoices
                  </span>
                  <span className="text-2xl font-bold text-slate-800">{kpiMetrics.total}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <CheckCircle2 size={14} className="text-emerald-500" /> Available in SAP
                  </span>
                  <span className="text-2xl font-bold text-emerald-600">{kpiMetrics.available}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <XCircle size={14} className="text-rose-500" /> Missing in SAP
                  </span>
                  <span className="text-2xl font-bold text-rose-600">{kpiMetrics.missing}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <History size={14} className="text-indigo-500" /> Revised PO Count
                  </span>
                  <span className="text-2xl font-bold text-indigo-600">{kpiMetrics.revisions}</span>
                </div>
              </div>

              {/* Two Recharts BI Charts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                
                {/* 1. Availability Breakdown Pie Chart */}
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-700 font-bold">PO Availability Breakdown</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {chartData.pieData.reduce((acc, c) => acc + (c.value || 0), 0)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-4">Proportion of invoice POs found in SAP vs missing</p>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={chartData.pieData.filter(d => d.value > 0)}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={75}
                          paddingAngle={3}
                          dataKey="value"
                          label={({ percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                          labelLine={false}
                        >
                          {chartData.pieData.filter(d => d.value > 0).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip />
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
                  </div>
                </div>

                {/* 2. Vendor Volume Stacked Bar Chart matching Top Vendors Reconciliation design */}
                <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  
                  {/* Header Row: Title + Info Icon (Left) & Search Input (Right) */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 tracking-tight">PO Status by Vendors</h3>
                      <div className="relative group cursor-pointer text-slate-400 hover:text-slate-600">
                        <Info size={16} />
                        <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 hidden group-hover:block w-56 p-2 bg-slate-900 text-white text-[11px] rounded shadow-lg z-30 text-center pointer-events-none">
                          Breakdown of PO availability status by top vendors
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
                      <span>Available in SAP</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#f43f5e]" />
                      <span>Missing in SAP</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                      <span>Verification Pending</span>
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
                          <Bar dataKey="Available" stackId="a" fill="#10b981" />
                          <Bar dataKey="Missing" stackId="a" fill="#f43f5e" />
                          <Bar dataKey="Pending" stackId="a" fill="#f59e0b">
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

      {/* SAP Verification Log Modal */}
      <SapVerificationLogModal
        isOpen={!!selectedLogRecord}
        onClose={() => setSelectedLogRecord(null)}
        record={selectedLogRecord}
      />
    </div>
  );
}
