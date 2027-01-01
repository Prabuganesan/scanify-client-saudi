import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertCircle, AlertTriangle, FileText, ChevronDown, ChevronUp,
  Eye, Users, Search, Copy, Check, Filter, ArrowDownLeft, Database, Activity, Calendar, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer, 
  PieChart, Pie, Cell 
} from 'recharts';
import IncomingPullDetailModal from '../components/documents/IncomingPullDetailModal';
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

export default function IncomingPullReport() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [reRunMessage, setReRunMessage] = useState('');
  const [viewMode, setViewMode] = useState('Table'); // 'Table' | 'Vendor' | 'Chart'
  const [reportData, setReportData] = useState({ kpis: {}, vendors: [], raw_events: [] });
  const [copiedId, setCopiedId] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);

  // Left Sidebar Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [entityTypeFilter, setEntityTypeFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [availableCabinetList, setAvailableCabinetList] = useState([]);
  const [systemCabinets, setSystemCabinets] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  const handleResetFilters = () => {
    setStatusFilter('All');
    setEntityTypeFilter('All');
    setCabinetFilter('All');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      cabinet_name: '',
      document_name: '',
      entity_type: '',
      reference_number: '',
      vendor_name: '',
      invoice_number: '',
      records_fetched: '',
      sync_status: '',
      latency_ms: '',
      pulled_at: ''
    });
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    statusFilter !== 'All' || 
    entityTypeFilter !== 'All' || 
    cabinetFilter !== 'All' || 
    fromDate || 
    toDate
  );

  // Column Filters for Table View
  const [columnFilters, setColumnFilters] = useState({
    cabinet_name: '',
    document_name: '',
    entity_type: '',
    reference_number: '',
    vendor_name: '',
    invoice_number: '',
    records_fetched: '',
    sync_status: '',
    latency_ms: '',
    pulled_at: ''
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

  const copyToClipboard = (text, id) => {
    if (!text || text === '—') return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  // Fetch Report Data
  const fetchReport = async (isLiveSync = false) => {
    if (isLiveSync) setSyncingLive(true);
    else setLoading(true);

    try {
      const params = { _t: Date.now() };
      if (statusFilter !== 'All') params.statusFilter = statusFilter;
      if (entityTypeFilter !== 'All') params.entityType = entityTypeFilter;
      if (cabinetFilter !== 'All') params.cabinetFilter = cabinetFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const response = await APIbridge.client.get('/reports/sap/incoming-pull', { params });
      const res = response?.data;
      setReportData(res || { kpis: {}, vendors: [], raw_events: [] });

      if (!params.cabinetFilter || params.cabinetFilter === 'All') {
        const uniqueCabs = Array.from(
          new Set((res?.raw_events || []).map(o => o.cabinet_name).filter(Boolean))
        );
        setAvailableCabinetList(prev => Array.from(new Set([...prev, ...uniqueCabs])).sort());
      }
    } catch (err) {
      console.error('Failed to fetch Incoming Pull Report:', err);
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
  }, [statusFilter, entityTypeFilter, cabinetFilter, fromDate, toDate]);

  useEffect(() => {
    APIbridge.getCabinets()
      .then(cabs => setSystemCabinets(Array.isArray(cabs) ? cabs : (cabs?.data || [])))
      .catch(err => console.warn('Failed to load system cabinets in IncomingPullReport:', err));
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
    setReRunMessage('Incoming Pull report refreshed with live SAP B1 telemetry.');
    setTimeout(() => setReRunMessage(''), 3500);
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const toggleVendor = (vendorName) => {
    setExpandedVendors(prev => ({ ...prev, [vendorName]: !prev[vendorName] }));
  };

  // Filtered Events
  const filteredEvents = useMemo(() => {
    let events = reportData.raw_events || [];

    // 1. Sidebar filters
    if (cabinetFilter && cabinetFilter !== 'All') {
      events = events.filter(e => (e.cabinet_name || '').toLowerCase() === cabinetFilter.toLowerCase());
    }
    if (statusFilter && statusFilter !== 'All') {
      events = events.filter(e => (e.sync_status || '').toLowerCase() === statusFilter.toLowerCase());
    }
    if (entityTypeFilter && entityTypeFilter !== 'All') {
      events = events.filter(e => (e.entity_type || '').toLowerCase().includes(entityTypeFilter.toLowerCase()));
    }

    if (fromDate || toDate) {
      events = events.filter(e => {
        const d = new Date(e.created_at || e.pulled_at || e.invoice_date);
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

    return events.filter(e => {
      const cabMatch = !columnFilters.cabinet_name || (e.cabinet_name || '').toLowerCase().includes(columnFilters.cabinet_name.toLowerCase());
      const docMatch = !columnFilters.document_name || (e.document_name || '').toLowerCase().includes(columnFilters.document_name.toLowerCase());
      const entMatch = !columnFilters.entity_type || (e.entity_type || '').toLowerCase().includes(columnFilters.entity_type.toLowerCase());
      const refMatch = !columnFilters.reference_number || (e.reference_number || '').toLowerCase().includes(columnFilters.reference_number.toLowerCase());
      const venMatch = !columnFilters.vendor_name || (e.vendor_name || '').toLowerCase().includes(columnFilters.vendor_name.toLowerCase());
      const invMatch = !columnFilters.invoice_number || (e.invoice_number || '').toLowerCase().includes(columnFilters.invoice_number.toLowerCase());
      const recMatch = !columnFilters.records_fetched || String(e.records_fetched || '').toLowerCase().includes(columnFilters.records_fetched.toLowerCase());
      const statMatch = !columnFilters.sync_status || (e.sync_status || '').toLowerCase().includes(columnFilters.sync_status.toLowerCase());
      const pullTimeMatch = !columnFilters.pulled_at || formatUploadTime(e.pulled_at).toLowerCase().includes(columnFilters.pulled_at.toLowerCase());

      return cabMatch && docMatch && entMatch && refMatch && venMatch && invMatch && recMatch && statMatch && pullTimeMatch;
    });
  }, [reportData.raw_events, fromDate, toDate, columnFilters, cabinetFilter, statusFilter, entityTypeFilter]);

  // Paginated Events
  const paginatedEvents = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredEvents.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredEvents, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(filteredEvents.length / itemsPerPage) || 1;

  // KPI Calculations
  const kpis = useMemo(() => {
    const total = filteredEvents.length;
    const completed = filteredEvents.filter(e => e.sync_status === 'Completed').length;
    const missing = filteredEvents.filter(e => e.sync_status !== 'Completed').length;
    const poPulls = filteredEvents.filter(e => e.entity_type.includes('PO')).length;
    const grnPulls = filteredEvents.filter(e => e.entity_type.includes('GRN')).length;
    const bpPulls = filteredEvents.filter(e => e.entity_type.includes('BP')).length;
    const healthRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return { total, completed, missing, poPulls, grnPulls, bpPulls, healthRate };
  }, [filteredEvents]);

  // Vendor Groups Filtered
  const filteredVendors = useMemo(() => {
    let list = reportData.vendors || [];
    if (!vendorSearchQuery.trim()) return list;
    const q = vendorSearchQuery.toLowerCase();
    return list.filter(v => (v.vendor_name || '').toLowerCase().includes(q));
  }, [reportData.vendors, vendorSearchQuery]);

  // Export to Excel
  const exportToExcel = () => {
    const rows = filteredEvents.map(e => ({
      'Cabinet': e.cabinet_name || 'General',
      'File Name': e.document_name,
      'Entity Type': e.entity_type,
      'Reference #': e.reference_number,
      'Vendor Name': e.vendor_name,
      'Invoice Number': e.invoice_number,
      'Records': e.records_fetched,
      'Sync Status': e.sync_status,
      'Pulled Time': formatUploadTime(e.pulled_at)
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Incoming Pull Report');
    XLSX.writeFile(wb, `Incoming_Pull_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const statusOptions = [
    { value: 'All', label: 'All Statuses' },
    { value: 'Completed', label: 'Completed' },
    { value: 'Not in SAP', label: 'Not in SAP' }
  ];

  const entityTypeOptions = [
    { value: 'All', label: 'All Entity Types' },
    { value: 'PO', label: 'Purchase Order (PO)' },
    { value: 'GRN', label: 'Goods Receipt Note (GRN)' }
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
    if (status === 'Completed') return 'text-emerald-600';
    return 'text-rose-600';
  };

  const getStatusIcon = (status) => {
    if (status === 'Completed') return <CheckCircle2 size={13} className="shrink-0" />;
    return <XCircle size={13} className="shrink-0" />;
  };

  const getEntityBadge = (type) => {
    if (type?.includes('PO')) return 'bg-blue-50 text-blue-700 border-blue-200';
    if (type?.includes('GRN')) return 'bg-purple-50 text-purple-700 border-purple-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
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
            <h1 className="text-base font-bold text-slate-800 leading-tight">Incoming Pull Report</h1>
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

            {/* 2. Sync Status */}
            <TopFilterDropdown
              label="Sync Status"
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

            {/* 5. Entity Type */}
            <TopFilterDropdown
              label="Entity Type"
              value={entityTypeFilter}
              options={entityTypeOptions}
              onChange={(val) => {
                setEntityTypeFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[150px]"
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
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">CABINET</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">FILE NAME</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">ENTITY TYPE</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">REFERENCE #</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">VENDOR NAME</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 whitespace-nowrap">INVOICE NUMBER</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center whitespace-nowrap">RECORDS</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center whitespace-nowrap">SYNC STATUS</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center whitespace-nowrap">ACTION</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200 whitespace-nowrap">PULLED TIME</th>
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
                          value={columnFilters.entity_type} 
                          onChange={e => handleColumnFilterChange('entity_type', e.target.value)} 
                          className={getFilterInputClass(columnFilters.entity_type)} 
                          placeholder="Filter entity..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.reference_number} 
                          onChange={e => handleColumnFilterChange('reference_number', e.target.value)} 
                          className={getFilterInputClass(columnFilters.reference_number)} 
                          placeholder="Filter ref..." 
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
                          value={columnFilters.records_fetched} 
                          onChange={e => handleColumnFilterChange('records_fetched', e.target.value)} 
                          className={getFilterInputClass(columnFilters.records_fetched, 'text-center')} 
                          placeholder="Filter count..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.sync_status} 
                          onChange={e => handleColumnFilterChange('sync_status', e.target.value)} 
                          className={getFilterInputClass(columnFilters.sync_status)} 
                          placeholder="Filter status..." 
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200 bg-slate-100/50"></td>
                      <td className="p-1">
                        <input 
                          type="text" 
                          value={columnFilters.pulled_at} 
                          onChange={e => handleColumnFilterChange('pulled_at', e.target.value)} 
                          className={getFilterInputClass(columnFilters.pulled_at)} 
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
                          <p className="text-xs font-semibold">Loading Incoming Pull records...</p>
                        </td>
                      </tr>
                    ) : paginatedEvents.length === 0 ? (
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
                              <p className="text-sm font-bold text-slate-600">No pull records found</p>
                              <p className="text-xs text-slate-400 mt-1">Adjust filters or date range to inspect inbound SAP B1 entity queries.</p>
                            </>
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedEvents.map((row) => (
                        <tr key={row.event_id} className="hover:bg-slate-50 transition-colors">
                          
                          {/* 1. Cabinet */}
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200 text-xs">
                            {highlightMatch(row.cabinet_name || 'General', columnFilters.cabinet_name)}
                          </td>

                          {/* 2. File Name */}
                          <td className="px-3 py-2 font-medium text-slate-900 border-r border-slate-200 max-w-[180px] truncate" title={row.document_name}>
                            <button
                              onClick={() => navigate(`/documents/${row.document_id}`)}
                              className="text-left hover:text-primary-600 hover:underline truncate block w-full cursor-pointer"
                            >
                              {highlightMatch(row.document_name, columnFilters.document_name)}
                            </button>
                          </td>

                          {/* 3. Entity Type */}
                          <td className="px-3 py-2 whitespace-nowrap border-r border-slate-200">
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-sm border ${getEntityBadge(row.entity_type)}`}>
                              {highlightMatch(row.entity_type, columnFilters.entity_type)}
                            </span>
                          </td>

                          {/* 4. Reference # */}
                          <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                            <div className="flex items-center gap-1.5">
                              <span>{highlightMatch(row.reference_number || '—', columnFilters.reference_number)}</span>
                              <Tooltip content="Copy Reference #">
                                <button 
                                  onClick={() => copyToClipboard(row.reference_number, row.event_id)}
                                  className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                                >
                                  {copiedId === row.event_id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                                </button>
                              </Tooltip>
                            </div>
                          </td>

                          {/* 5. Vendor Name */}
                          <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap border-r border-slate-200">
                            {highlightMatch(row.vendor_name || '—', columnFilters.vendor_name)}
                          </td>

                          {/* 6. Invoice Number */}
                          <td className="px-3 py-2 text-slate-600 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                            {highlightMatch(row.invoice_number || '—', columnFilters.invoice_number)}
                          </td>

                          {/* 7. Records */}
                          <td className="px-3 py-2 text-slate-700 font-bold text-xs whitespace-nowrap text-center border-r border-slate-200">
                            {row.records_fetched}
                          </td>

                          {/* 8. Sync Status (Clean text without outer box coverage, clickable) */}
                          <td className="px-3 py-2 whitespace-nowrap text-center border-r border-slate-200">
                            <Tooltip content="Click to view SAP B1 telemetry and pull steps">
                              <button
                                type="button"
                                onClick={() => setSelectedRecord(row)}
                                className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer ${getStatusColor(row.sync_status)}`}
                              >
                                {getStatusIcon(row.sync_status)}
                                <span>{highlightMatch(row.sync_status, columnFilters.sync_status)}</span>
                                <FileText size={11} className="opacity-60 ml-0.5 shrink-0" />
                              </button>
                            </Tooltip>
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

                          {/* 11. Pulled Time */}
                          <td className="px-3 py-2 text-slate-500 whitespace-nowrap text-xs">
                            {highlightMatch(formatUploadTime(row.pulled_at), columnFilters.pulled_at)}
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
                  Showing {filteredEvents.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredEvents.length)} of {filteredEvents.length} Results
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
                              <div className="text-[11px] text-slate-500">{vendor.total_pulls} Telemetry Pulls</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 text-xs">
                            <span className="text-emerald-600 font-semibold">{vendor.completed_count} Synced</span>
                            <span className="text-rose-600 font-semibold">{vendor.missing_count} Missing</span>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-slate-200 bg-slate-50 p-3">
                            <table className="w-full text-left text-xs bg-white border border-slate-200 rounded">
                              <thead className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold text-[11px]">
                                <tr>
                                  <th className="py-2 px-3">ENTITY TYPE</th>
                                  <th className="py-2 px-3">REFERENCE #</th>
                                  <th className="py-2 px-3">INVOICE NUMBER</th>
                                  <th className="py-2 px-3 text-center">SYNC STATUS</th>
                                  <th className="py-2 px-3 text-right">LATENCY</th>
                                  <th className="py-2 px-3 text-center">ACTION</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(vendor.events || []).map(ev => (
                                  <tr key={ev.event_id} className="hover:bg-slate-50">
                                    <td className="py-2 px-3">
                                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-sm border ${getEntityBadge(ev.entity_type)}`}>
                                        {ev.entity_type}
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 font-mono font-medium text-slate-900">{ev.reference_number}</td>
                                    <td className="py-2 px-3 text-slate-600 font-mono">{ev.invoice_number}</td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedRecord(ev)}
                                        className={`inline-flex items-center justify-center gap-1 text-[11px] font-semibold hover:opacity-80 transition-opacity cursor-pointer ${getStatusColor(ev.sync_status)}`}
                                      >
                                        {getStatusIcon(ev.sync_status)}
                                        <span>{ev.sync_status}</span>
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono text-slate-600">{ev.latency_ms} ms</td>
                                    <td className="py-2 px-3 text-center">
                                      <Tooltip content="View Document">
                                        <button 
                                          onClick={() => navigate(`/documents/${ev.document_id}`)}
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
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Pulls</div>
                  <div className="text-2xl font-black text-slate-900 mt-1">{kpis.total}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Completed Syncs</div>
                  <div className="text-2xl font-black text-emerald-600 mt-1">{kpis.completed}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Not in SAP (Missing)</div>
                  <div className="text-2xl font-black text-rose-600 mt-1">{kpis.missing}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Average Latency</div>
                  <div className="text-2xl font-black text-slate-800 mt-1">{kpis.avgLatency} ms</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-800">Pull Telemetry by Entity Type</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {(kpis.poPulls || 0) + (kpis.grnPulls || 0) + (kpis.bpPulls || 0)}
                    </span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart 
                        data={[
                          { name: 'Purchase Orders (PO)', count: kpis.poPulls },
                          { name: 'Goods Receipts (GRN)', count: kpis.grnPulls },
                          { name: 'Vendor Master (BP)', count: kpis.bpPulls }
                        ]}
                        margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis 
                          dataKey="name" 
                          tick={({ x, y, payload }) => {
                            const val = String(payload?.value || '');
                            return (
                              <g transform={`translate(${x},${y})`}>
                                <text x={0} y={0} dy={10} textAnchor="end" fill="#64748b" fontSize={10} transform="rotate(-15)" className="cursor-pointer hover:fill-blue-600 font-medium">
                                  <title>{val}</title>
                                  {val}
                                </text>
                              </g>
                            );
                          }}
                          interval={0}
                        />
                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Pulls" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-800">Master Data Sync Health</h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {(kpis.completed || 0) + (kpis.missing || 0)}
                    </span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[
                            { name: 'Completed in SAP', value: kpis.completed || 0, color: '#10b981' },
                            { name: 'Not in SAP (Missing)', value: kpis.missing || 0, color: '#f43f5e' }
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
                            { name: 'Completed in SAP', color: '#10b981' },
                            { name: 'Not in SAP (Missing)', color: '#f43f5e' }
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
                              { name: 'Completed in SAP', value: kpis.completed || 0 },
                              { name: 'Not in SAP (Missing)', value: kpis.missing || 0 }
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

      {/* Incoming Pull Detail Modal */}
      <IncomingPullDetailModal
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        record={selectedRecord}
      />

    </div>
  );
}
