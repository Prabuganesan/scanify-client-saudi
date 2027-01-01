import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertTriangle, FileText, ChevronDown, ChevronUp, Calendar, 
  Eye, Users, Search, Clock, ShieldAlert, GitCompare, Filter, Layers, Percent, Scale, Database, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from 'recharts';
import PoDifferenceDetailModal from '../components/documents/PoDifferenceDetailModal';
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

const PIE_COLORS = {
  'Compliant': '#10B981',
  'Price Variance Exceeded': '#EF4444',
  'Quantity Variance Exceeded': '#F59E0B',
  'Unmatched / Missing PO': '#6366F1',
  'Missing GRN': '#3B82F6'
};

export default function SapToleranceVarianceReport() {
  const navigate = useNavigate();

  // Full-bleed zero padding hook to match Blocked Invoices report
  useEffect(() => {
    const parentContainer = document.querySelector('.scanify-content');
    if (parentContainer) {
      const origPadding = parentContainer.style.padding;
      parentContainer.style.padding = '0';
      return () => {
        parentContainer.style.padding = origPadding;
      };
    }
  }, []);

  const [invoices, setInvoices] = useState([]);
  const [reportData, setReportData] = useState(null);
  const [cabinets, setCabinets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reRunMessage, setReRunMessage] = useState('');

  // Applied Filters
  const [complianceFilter, setComplianceFilter] = useState('All');
  const [bucketFilter, setBucketFilter] = useState('All');
  const [cabinetFilter, setCabinetFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  const handleResetFilters = () => {
    setComplianceFilter('All');
    setBucketFilter('All');
    setCabinetFilter('All');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      invoice_number: '',
      vendor_name: '',
      cabinet_name: '',
      po_number: '',
      invoice_amount: '',
      po_amount: '',
      variance_amount: '',
      variance_percent: '',
      compliance_status: '',
      variance_reason: ''
    });
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    complianceFilter !== 'All' || 
    bucketFilter !== 'All' || 
    cabinetFilter !== 'All' || 
    fromDate || 
    toDate
  );

  // View mode switcher: Table | Analytics
  const [viewMode, setViewMode] = useState('Table');

  // Column inline filters
  const [columnFilters, setColumnFilters] = useState({
    invoice_number: '',
    vendor_name: '',
    cabinet_name: '',
    po_number: '',
    grn_number: '',
    invoice_amount: '',
    price_variance_pct: '',
    qty_variance_pct: '',
    compliance_status: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Selected document modal inspection
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Fetch Cabinets
  useEffect(() => {
    const fetchCabinets = async () => {
      try {
        const res = await APIbridge.getCabinets();
        const list = Array.isArray(res) ? res : (res?.data || []);
        setCabinets(list);
      } catch (err) {
        console.error('Failed to load cabinets:', err);
      }
    };
    fetchCabinets();
  }, []);

  // Fetch Report Data
  const fetchToleranceReport = async (isManual = false) => {
    setLoading(true);
    setError(null);
    try {
      const params = { _t: Date.now() };
      if (cabinetFilter !== 'All') params.cabinetId = cabinetFilter;
      if (complianceFilter !== 'All') params.complianceStatus = complianceFilter;
      if (bucketFilter !== 'All') params.toleranceBucket = bucketFilter;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = `${toDate} 23:59:59`;

      const response = await APIbridge.client.get('/reports/sap/tolerance-variance', { params });
      const data = response?.data || {};
      setReportData(data);
      setInvoices(data.invoices || []);

      if (isManual) {
        setReRunMessage('SAP Tolerance Variance & Compliance report refreshed with live SAP B1 telemetry.');
        setTimeout(() => setReRunMessage(''), 3500);
      }
    } catch (err) {
      console.error('Failed to fetch SAP Tolerance Report:', err);
      setError(err.response?.data?.message || 'Failed to load report data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchToleranceReport();
  }, [cabinetFilter, complianceFilter, bucketFilter, fromDate, toDate]);

  const handleColumnFilterChange = (col, val) => {
    setColumnFilters(prev => ({ ...prev, [col]: val }));
    setCurrentPage(1);
  };

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    return invoices.filter(item => {
      if (fromDate) {
        const from = new Date(fromDate).getTime();
        if (new Date(item.created_at || item.invoice_date).getTime() < from) return false;
      }
      if (toDate) {
        const to = new Date(toDate);
        to.setHours(23, 59, 59, 999);
        if (new Date(item.created_at || item.invoice_date).getTime() > to.getTime()) return false;
      }

      if (columnFilters.invoice_number && !(item.invoice_number || '').toLowerCase().includes(columnFilters.invoice_number.toLowerCase())) return false;
      if (columnFilters.vendor_name && !(item.vendor_name || '').toLowerCase().includes(columnFilters.vendor_name.toLowerCase())) return false;
      if (columnFilters.cabinet_name && !(item.cabinet_name || '').toLowerCase().includes(columnFilters.cabinet_name.toLowerCase())) return false;
      if (columnFilters.po_number && !(item.po_number || '').toLowerCase().includes(columnFilters.po_number.toLowerCase())) return false;
      if (columnFilters.grn_number && !(item.grn_number || '').toLowerCase().includes(columnFilters.grn_number.toLowerCase())) return false;
      if (columnFilters.invoice_amount && !String(item.invoice_amount || '').includes(columnFilters.invoice_amount)) return false;
      if (columnFilters.price_variance_pct && !String(item.price_variance_pct || '').includes(columnFilters.price_variance_pct)) return false;
      if (columnFilters.qty_variance_pct && !String(item.qty_variance_pct || '').includes(columnFilters.qty_variance_pct)) return false;
      if (columnFilters.compliance_status && !(item.compliance_status || '').toLowerCase().includes(columnFilters.compliance_status.toLowerCase())) return false;
      return true;
    });
  }, [invoices, columnFilters]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredInvoices.length / itemsPerPage) || 1;
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredInvoices.slice(start, start + itemsPerPage);
  }, [filteredInvoices, currentPage, itemsPerPage]);

  // Export to Excel
  const exportToExcel = () => {
    if (!filteredInvoices.length) return;

    const dataToExport = filteredInvoices.map((inv, idx) => ({
      '#': idx + 1,
      'Cabinet': inv.cabinet_name || 'General',
      'Invoice Number': inv.invoice_number,
      'Vendor Name': inv.vendor_name,
      'PO Number': inv.po_number,
      'GRN Number': inv.grn_number,
      'Invoice Date': inv.invoice_date,
      'Invoice Amount (₹)': inv.invoice_amount,
      'Price Var %': inv.price_variance_pct,
      'Qty Var %': inv.qty_variance_pct,
      'Net Variance Amount (₹)': inv.net_variance_amount,
      'Price Tol %': inv.price_tolerance_pct,
      'Qty Tol %': inv.quantity_tolerance_pct,
      'Compliance Status': inv.compliance_status,
      'Variance Reason': inv.variance_reason
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Tolerance Report');
    XLSX.writeFile(workbook, `SAP_Tolerance_Variance_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const cabinetOptions = useMemo(() => {
    const map = new Map();
    (cabinets || []).forEach(c => {
      const name = c.name || c.cabinet_name;
      const id = c.id || c.cabinet_id;
      if (name && id && !map.has(String(id))) {
        map.set(String(id), { value: String(id), label: name, ...c });
      }
    });
    const sorted = Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    return [
      { value: 'All', label: 'All Cabinets' },
      ...sorted
    ];
  }, [cabinets]);

  const selectedCabinetObj = useMemo(() => {
    if (cabinetFilter === 'All') return null;
    return (cabinets || []).find(c => String(c.id || c.cabinet_id) === String(cabinetFilter));
  }, [cabinetFilter, cabinets]);

  const selectedCabinetName = useMemo(() => {
    if (cabinetFilter === 'All') return '';
    const found = cabinetOptions.find(o => String(o.value) === String(cabinetFilter));
    return found?.label || '';
  }, [cabinetOptions, cabinetFilter]);

  const complianceOptions = [
    { value: 'All', label: 'All Compliance Statuses', count: invoices.length },
    { value: 'Compliant', label: 'Compliant (Within Tolerance)', count: invoices.filter(i => i.is_compliant).length },
    { value: 'Price Variance Exceeded', label: 'Price Variance Exceeded', count: invoices.filter(i => i.compliance_status === 'Price Variance Exceeded').length },
    { value: 'Quantity Variance Exceeded', label: 'Quantity Variance Exceeded', count: invoices.filter(i => i.compliance_status === 'Quantity Variance Exceeded').length },
    { value: 'Unmatched / Missing PO', label: 'Unmatched / Missing PO', count: invoices.filter(i => i.compliance_status === 'Unmatched / Missing PO').length },
    { value: 'Missing GRN', label: 'Missing GRN', count: invoices.filter(i => i.compliance_status === 'Missing GRN').length }
  ];

  const bucketOptions = [
    { value: 'All', label: 'All Variance Ranges', count: invoices.length },
    { value: 'Within Tolerance', label: 'Within Tolerance', count: invoices.filter(i => i.tolerance_bucket === 'Within Tolerance').length },
    { value: '0-5% Minor Variance', label: '0-5% Minor Variance', count: invoices.filter(i => i.tolerance_bucket === '0-5% Minor Variance').length },
    { value: '5-10% Moderate Variance', label: '5-10% Moderate Variance', count: invoices.filter(i => i.tolerance_bucket === '5-10% Moderate Variance').length },
    { value: '> 10% High Variance', label: '> 10% High Variance', count: invoices.filter(i => i.tolerance_bucket === '> 10% High Variance').length }
  ];

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(amount || 0);
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Top Header Bar matching Blocked Aging Report */}
      <div className="h-12 border-b border-slate-200 px-4 flex items-center justify-between shrink-0 bg-white">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')} 
              className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
            </button>
          </Tooltip>
          
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-black text-slate-900 tracking-tight">
              SAP Tolerance Variance & Compliance Report
            </h1>
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
              SAP B1 Audit
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* View Switcher Tabs */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => setViewMode('Table')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                viewMode === 'Table'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <TableIcon size={13} />
              <span>Data Table</span>
            </button>
            <button
              onClick={() => setViewMode('Analytics')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                viewMode === 'Analytics'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <BarChart2 size={13} />
              <span>Analytics</span>
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200 mx-1" />

          {/* Refresh */}
          <Tooltip content="Refresh">
            <button 
              onClick={() => fetchToleranceReport(true)} 
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors group shrink-0 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-primary-600' : 'group-hover:text-primary-600'} />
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

            {/* 2. Compliance Status */}
            <TopFilterDropdown
              label="Compliance Status"
              value={complianceFilter}
              options={complianceOptions}
              onChange={(val) => {
                setComplianceFilter(val);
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

            {/* 5. Variance Range */}
            <TopFilterDropdown
              label="Variance Range"
              value={bucketFilter}
              options={bucketOptions}
              onChange={(val) => {
                setBucketFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[170px]"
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

          {/* VIEW MODE: ANALYTICS */}
          {viewMode === 'Analytics' ? (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                {/* Donut Chart */}
                {/* Compliance Status Breakdown Donut Chart */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                        <ShieldAlert size={14} className="text-indigo-600" />
                        Compliance Status Breakdown
                      </h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {(reportData?.compliance_breakdown || []).reduce((acc, c) => acc + (c.count || 0), 0)}
                      </span>
                    </div>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={(reportData?.compliance_breakdown || []).filter(d => (d.count || 0) > 0)}
                          dataKey="count"
                          nameKey="status"
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={75}
                          paddingAngle={3}
                          label={({ percent }) => percent > 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                          labelLine={false}
                        >
                          {(reportData?.compliance_breakdown || []).filter(d => (d.count || 0) > 0).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[entry.status] || '#94A3B8'} />
                          ))}
                        </Pie>
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Legend 
                          verticalAlign="bottom" 
                          height={36} 
                          iconType="circle" 
                          wrapperStyle={{ fontSize: '11px' }}
                          formatter={(value) => {
                            const list = reportData?.compliance_breakdown || [];
                            const total = list.reduce((acc, c) => acc + (c.count || 0), 0);
                            const item = list.find(d => d.status === value);
                            const val = item ? item.count : 0;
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

                {/* Bar Chart */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                      <BarChart2 size={14} className="text-indigo-600" />
                      Variance Range Distribution
                    </h3>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      Total: {(reportData?.variance_buckets || []).reduce((acc, c) => acc + (c.count || 0), 0)}
                    </span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={reportData?.variance_buckets || []} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                        <XAxis dataKey="bucket" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                        <RechartsTooltip content={<CustomChartTooltip />} />
                        <Bar dataKey="count" fill="#6366F1" radius={[4, 4, 0, 0]} name="Invoices" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* VIEW MODE: TABLE */
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              
              {/* Main Data Table */}
              <div className="flex-1 overflow-auto bg-white min-h-0 border-x border-slate-200">
                <table className="w-full text-left text-xs text-slate-700 border-collapse min-w-[1100px]">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 select-none shadow-3xs">
                    <tr className="bg-slate-100">
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center w-10">#</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">CABINET</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">INVOICE NUMBER</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">VENDOR NAME</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">PO LINK</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">GRN LINK</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right">INVOICE AMOUNT</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">PRICE VAR %</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center">QTY VAR %</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200">COMPLIANCE STATUS</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200 text-center w-16">ACTION</th>
                    </tr>

                    {/* Column Inline Filter Row with Distinct Color Shade */}
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <td className="p-1 border-r border-slate-200"></td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter cabinet..."
                          value={columnFilters.cabinet_name}
                          onChange={e => handleColumnFilterChange('cabinet_name', e.target.value)}
                          className={getFilterInputClass(columnFilters.cabinet_name)}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter invoice..."
                          value={columnFilters.invoice_number}
                          onChange={e => handleColumnFilterChange('invoice_number', e.target.value)}
                          className={getFilterInputClass(columnFilters.invoice_number)}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter vendor..."
                          value={columnFilters.vendor_name}
                          onChange={e => handleColumnFilterChange('vendor_name', e.target.value)}
                          className={getFilterInputClass(columnFilters.vendor_name)}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter PO..."
                          value={columnFilters.po_number}
                          onChange={e => handleColumnFilterChange('po_number', e.target.value)}
                          className={getFilterInputClass(columnFilters.po_number, 'text-center')}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter GRN..."
                          value={columnFilters.grn_number}
                          onChange={e => handleColumnFilterChange('grn_number', e.target.value)}
                          className={getFilterInputClass(columnFilters.grn_number, 'text-center')}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Amount..."
                          value={columnFilters.invoice_amount}
                          onChange={e => handleColumnFilterChange('invoice_amount', e.target.value)}
                          className={getFilterInputClass(columnFilters.invoice_amount, 'text-right')}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Price %..."
                          value={columnFilters.price_variance_pct}
                          onChange={e => handleColumnFilterChange('price_variance_pct', e.target.value)}
                          className={getFilterInputClass(columnFilters.price_variance_pct, 'text-center')}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Qty %..."
                          value={columnFilters.qty_variance_pct}
                          onChange={e => handleColumnFilterChange('qty_variance_pct', e.target.value)}
                          className={getFilterInputClass(columnFilters.qty_variance_pct, 'text-center')}
                        />
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        <input
                          type="text"
                          placeholder="Filter status..."
                          value={columnFilters.compliance_status}
                          onChange={e => handleColumnFilterChange('compliance_status', e.target.value)}
                          className={getFilterInputClass(columnFilters.compliance_status, 'text-center')}
                        />
                      </td>
                      <td className="p-1 bg-slate-100/50"></td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {loading ? (
                      <tr>
                        <td colSpan={11} className="py-20 text-center text-slate-400">
                          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary-600" />
                          <p className="text-xs font-semibold">Auditing SAP Tolerance & Variance Records...</p>
                        </td>
                      </tr>
                    ) : paginatedInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-20 text-center text-slate-400">
                          {selectedCabinetObj && (!selectedCabinetObj.erp_system || selectedCabinetObj.erp_system === 'None' || selectedCabinetObj.erp_system.trim() === '') ? (
                            <div className="py-6 space-y-2 max-w-md mx-auto">
                              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 mb-3">
                                <Database size={24} />
                              </div>
                              <p className="text-sm font-bold text-slate-800">No ERP Configured for this Cabinet</p>
                              <p className="text-xs text-slate-500">Cabinet "{selectedCabinetName || cabinetFilter}" does not have an ERP integration or SAP connection attached.</p>
                            </div>
                          ) : (
                            <>
                              <ShieldAlert size={28} className="mx-auto mb-2 text-slate-300" />
                              <p className="text-sm font-bold text-slate-600">No invoices match the selected filter criteria</p>
                              <p className="text-xs text-slate-400 mt-1">Adjust sidebar filters or search queries to inspect tolerance variances.</p>
                            </>
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedInvoices.map((inv, idx) => {
                        const globalIdx = (currentPage - 1) * itemsPerPage + idx + 1;
                        return (
                          <tr key={inv.document_id} className="hover:bg-slate-50 transition-colors border-b border-slate-100">
                            {/* 1. # Index */}
                            <td className="px-3 py-2 text-slate-500 text-center border-r border-slate-200 text-xs font-medium whitespace-nowrap">
                              {globalIdx}
                            </td>

                            {/* 2. Cabinet */}
                            <td className="px-3 py-2 text-slate-700 whitespace-nowrap border-r border-slate-200 text-xs font-medium">
                              {highlightMatch(inv.cabinet_name || 'General', columnFilters.cabinet_name)}
                            </td>

                            {/* 3. Invoice Number */}
                            <td className="px-3 py-2 font-medium whitespace-nowrap border-r border-slate-200">
                              <span className="text-primary-700 font-semibold text-xs">
                                {highlightMatch(inv.invoice_number, columnFilters.invoice_number)}
                              </span>
                              {inv.invoice_date && (
                                <div className="text-[10px] text-slate-400 font-normal">{inv.invoice_date}</div>
                              )}
                            </td>

                            {/* 4. Vendor Name */}
                            <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs truncate max-w-[160px]" title={inv.vendor_name}>
                              {highlightMatch(inv.vendor_name, columnFilters.vendor_name)}
                            </td>

                            {/* 5. PO Link */}
                            <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                              {inv.po_number && inv.po_number !== 'N/A' && inv.po_number !== '—' ? (
                                <span className="font-semibold text-primary-700">
                                  {highlightMatch(inv.po_number, columnFilters.po_number)}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">Not in Invoice</span>
                              )}
                            </td>

                            {/* 6. GRN Link */}
                            <td className="px-3 py-2 text-slate-700 font-mono text-xs whitespace-nowrap border-r border-slate-200">
                              {inv.grn_number && inv.grn_number !== 'N/A' && inv.grn_number !== '—' ? (
                                <span className="font-semibold text-primary-700">
                                  {highlightMatch(inv.grn_number, columnFilters.grn_number)}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">Not in Invoice</span>
                              )}
                            </td>

                            {/* 7. Invoice Amount */}
                            <td className="px-3 py-2 text-slate-800 whitespace-nowrap border-r border-slate-200 text-xs text-right font-medium">
                              ₹{Number(inv.invoice_amount || 0).toLocaleString()}
                            </td>

                            {/* 8. Price Var % — shows "X% > Tol Y%" or "X% ≤ Tol Y%" */}
                            <td className="px-3 py-2 text-center border-r border-slate-200 text-xs whitespace-nowrap">
                              {(() => {
                                const pv = Math.abs(inv.price_variance_pct);
                                const pt = inv.price_tolerance_pct;
                                const exceeded = pv > pt;
                                return (
                                  <>
                                    <span className={`font-bold ${exceeded ? 'text-rose-600' : 'text-emerald-600'}`}>
                                      {inv.price_variance_pct > 0 ? `+${inv.price_variance_pct}%` : `${inv.price_variance_pct}%`}
                                    </span>
                                    <div className={`text-[10px] font-semibold mt-0.5 ${exceeded ? 'text-rose-500' : 'text-emerald-500'}`}>
                                      {exceeded ? `> Tol ${pt}%` : `≤ Tol ${pt}%`}
                                    </div>
                                  </>
                                );
                              })()}
                            </td>

                            {/* 9. Qty Var % — shows "X% > Tol Y%" or "X% ≤ Tol Y%" */}
                            <td className="px-3 py-2 text-center border-r border-slate-200 text-xs whitespace-nowrap">
                              {(() => {
                                const qv = Math.abs(inv.qty_variance_pct);
                                const qt = inv.quantity_tolerance_pct;
                                const exceeded = qv > qt;
                                return (
                                  <>
                                    <span className={`font-bold ${exceeded ? 'text-amber-600' : 'text-emerald-600'}`}>
                                      {inv.qty_variance_pct > 0 ? `+${inv.qty_variance_pct}%` : `${inv.qty_variance_pct}%`}
                                    </span>
                                    <div className={`text-[10px] font-semibold mt-0.5 ${exceeded ? 'text-amber-500' : 'text-emerald-500'}`}>
                                      {exceeded ? `> Tol ${qt}%` : `≤ Tol ${qt}%`}
                                    </div>
                                  </>
                                );
                              })()}
                            </td>

                            {/* 10. Compliance Status — plain colored text, no background pill */}
                            <td className="px-3 py-2 whitespace-nowrap border-r border-slate-200">
                              <Tooltip content="Inspect Tolerance Diagnosis Details">
                                <button
                                  type="button"
                                  onClick={() => { setSelectedRecord(inv); setIsModalOpen(true); }}
                                  className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-80 transition-opacity cursor-pointer ${
                                    inv.is_compliant
                                      ? 'text-emerald-600'
                                      : inv.compliance_badge === 'rose'
                                      ? 'text-rose-600'
                                      : inv.compliance_badge === 'amber'
                                      ? 'text-amber-600'
                                      : 'text-indigo-600'
                                  }`}
                                >
                                  {inv.is_compliant
                                    ? <CheckCircle2 size={12} />
                                    : <AlertTriangle size={12} />
                                  }
                                  <span>{inv.compliance_status}</span>
                                </button>
                              </Tooltip>
                              <p className="text-[10px] text-slate-400 font-normal truncate max-w-[200px] mt-0.5" title={inv.variance_reason}>{inv.variance_reason}</p>
                            </td>

                            {/* 11. Action */}
                            <td className="px-3 py-2 text-center whitespace-nowrap">
                              <Tooltip content="Inspect Tolerance Diagnosis Details">
                                <button
                                  onClick={() => { setSelectedRecord(inv); setIsModalOpen(true); }}
                                  className="p-1.5 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Eye size={16} />
                                </button>
                              </Tooltip>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Flush Bottom Pagination Bar matching Blocked Aging Report */}
              <div className="h-11 border-t border-x border-slate-200 px-4 bg-slate-50 flex items-center justify-between text-xs text-slate-600 shrink-0 select-none">
                <div>
                  Showing {filteredInvoices.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredInvoices.length)} of {filteredInvoices.length} Results
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>
                  <span className="px-2 font-medium text-slate-700">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <ChevronsRight size={16} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          )}
        </div>

      {/* Detail Diagnosis Modal */}
      {isModalOpen && selectedRecord && (
        <PoDifferenceDetailModal
          isOpen={isModalOpen}
          record={selectedRecord}
          onClose={() => {
            setIsModalOpen(false);
            setSelectedRecord(null);
          }}
        />
      )}
    </div>
  );
}
