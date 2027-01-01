import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, 
  CheckCircle2, XCircle, AlertTriangle, FileText, ChevronDown, ChevronUp, Calendar, 
  Eye, Search, TrendingUp, Check, Filter, RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip as RechartsTooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from 'recharts';
import VendorScorecardDetailModal from '../components/documents/VendorScorecardDetailModal';
import Tooltip from '../components/common/Tooltip';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle, 
  VENDOR_SCORECARD_VIEW_MODES,
  ChartPagination 
} from '../components/common/ReportSidebarDateFilter';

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

export default function VendorScorecardReport() {
  const navigate = useNavigate();

  // Full-bleed zero padding hook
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

  const [scorecardData, setScorecardData] = useState([]);
  const [kpis, setKpis] = useState({
    total_vendors: 0,
    total_invoices: 0,
    total_spend: 0,
    overall_auto_match_rate: 0,
    total_discrepancies: 0
  });
  const [loading, setLoading] = useState(true);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [reRunMessage, setReRunMessage] = useState('');

  // Applied Filters
  const [selectedVendorFilter, setSelectedVendorFilter] = useState('All');
  const [searchFilter, setSearchFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Top Filter Collapse & Draft States
  const [isFilterOpen, setIsFilterOpen] = useState(true);
  const [draftVendorFilter, setDraftVendorFilter] = useState('All');
  const [draftSearchFilter, setDraftSearchFilter] = useState('');
  const [draftFromDate, setDraftFromDate] = useState('');
  const [draftToDate, setDraftToDate] = useState('');

  const handleApplyFilters = () => {
    setSelectedVendorFilter(draftVendorFilter);
    setSearchFilter(draftSearchFilter);
    setFromDate(draftFromDate);
    setToDate(draftToDate);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setDraftVendorFilter('All');
    setDraftSearchFilter('');
    setDraftFromDate('');
    setDraftToDate('');
    setSelectedVendorFilter('All');
    setSearchFilter('');
    setFromDate('');
    setToDate('');
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    selectedVendorFilter !== 'All' ||
    searchFilter ||
    fromDate ||
    toDate ||
    draftVendorFilter !== 'All' ||
    draftSearchFilter ||
    draftFromDate ||
    draftToDate
  );

  // View mode switcher: Table | Analytics
  const [viewMode, setViewMode] = useState('Table');

  // Column inline filters
  const [columnFilters, setColumnFilters] = useState({
    vendor_name: '',
    total_invoices: '',
    total_spend: '',
    exact_match_count: '',
    discrepancy_count: '',
    auto_match_rate: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const [topVendorPage, setTopVendorPage] = useState(1);

  // Reset top vendor page when filters change
  useEffect(() => {
    setTopVendorPage(1);
  }, [selectedVendorFilter, searchFilter, fromDate, toDate]);

  const fetchScorecard = async (isManual = false) => {
    setLoading(true);
    try {
      const params = { _t: Date.now() };
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      const response = await APIbridge.client.get('/reports/sap/vendor-scorecard', { params });
      const data = response?.data || {};
      setScorecardData(data.scorecard || []);
      setKpis(data.kpis || {});
      if (isManual) {
        setReRunMessage('Vendor Matching Scorecard report refreshed with live SAP B1 telemetry.');
        setTimeout(() => setReRunMessage(''), 3500);
      }
    } catch (err) {
      console.error('Failed to load Vendor Scorecard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScorecard();
  }, [fromDate, toDate]);

  const handleColumnFilterChange = (col, val) => {
    setColumnFilters(prev => ({ ...prev, [col]: val }));
    setCurrentPage(1);
  };

  // Vendor options for sidebar dropdown (replaced Compliance Grade with Vendor Search dropdown)
  const vendorOptions = useMemo(() => {
    return [
      { value: 'All', label: 'All Vendors', count: scorecardData.length },
      ...scorecardData.map(v => ({
        value: v.vendor_name,
        label: v.vendor_name,
        count: v.total_invoices
      }))
    ];
  }, [scorecardData]);

  // Filtered dataset with Date Range support
  const filteredScorecard = useMemo(() => {
    return scorecardData
      .map(item => {
        let invs = item.invoices || [];
        if (fromDate || toDate) {
          invs = invs.filter(inv => {
            const d = new Date(inv.created_at || inv.invoice_date);
            if (isNaN(d.getTime())) return false;
            if (fromDate && d.getTime() < new Date(fromDate).getTime()) return false;
            if (toDate) {
              const to = new Date(toDate);
              to.setHours(23, 59, 59, 999);
              if (d.getTime() > to.getTime()) return false;
            }
            return true;
          });

          const totalInvs = invs.length;
          const exactCount = invs.filter(i => i.match_category === 'EXACT_MATCH').length;
          const discCount = totalInvs - exactCount;
          const totalAmt = invs.reduce((acc, i) => acc + Number(i.invoice_amount || 0), 0);
          const autoRate = totalInvs > 0 ? Math.round((exactCount / totalInvs) * 100) : 0;

          return {
            ...item,
            total_invoices: totalInvs,
            total_spend: totalAmt,
            exact_match_count: exactCount,
            discrepancy_count: discCount,
            auto_match_rate: autoRate,
            invoices: invs
          };
        }
        return item;
      })
      .filter(item => {
        if (item.total_invoices === 0 && (fromDate || toDate)) return false;
        if (selectedVendorFilter !== 'All' && item.vendor_name !== selectedVendorFilter) return false;
        if (searchFilter && !item.vendor_name.toLowerCase().includes(searchFilter.toLowerCase())) return false;

        // Inline table column filters
        if (columnFilters.vendor_name && !item.vendor_name.toLowerCase().includes(columnFilters.vendor_name.toLowerCase())) return false;
        if (columnFilters.total_invoices && !String(item.total_invoices).includes(columnFilters.total_invoices)) return false;
        if (columnFilters.total_spend && !String(item.total_spend).includes(columnFilters.total_spend)) return false;
        if (columnFilters.exact_match_count && !String(item.exact_match_count).includes(columnFilters.exact_match_count)) return false;
        if (columnFilters.discrepancy_count && !String(item.discrepancy_count).includes(columnFilters.discrepancy_count)) return false;
        if (columnFilters.auto_match_rate && !String(item.auto_match_rate).includes(columnFilters.auto_match_rate)) return false;

        return true;
      });
  }, [scorecardData, selectedVendorFilter, searchFilter, fromDate, toDate, columnFilters]);

  // Paginated items
  const paginatedScorecard = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredScorecard.slice(start, start + itemsPerPage);
  }, [filteredScorecard, currentPage]);

  const totalPages = Math.ceil(filteredScorecard.length / itemsPerPage) || 1;

  // Chart data
  const matchingHealthData = useMemo(() => {
    const totalExact = filteredScorecard.reduce((acc, v) => acc + v.exact_match_count, 0);
    const totalIssues = filteredScorecard.reduce((acc, v) => acc + v.discrepancy_count, 0);
    return [
      { name: 'Clean Matches', value: totalExact, color: '#10b981' },
      { name: 'Discrepancies', value: totalIssues, color: '#ef4444' }
    ].filter(d => d.value > 0);
  }, [filteredScorecard]);

  const topSpendVendors = useMemo(() => {
    return [...filteredScorecard]
      .sort((a, b) => b.total_spend - a.total_spend)
      .slice(0, 8)
      .map(v => ({
        name: v.vendor_name,
        spend: Math.round(v.total_spend / 1000),
        matchRate: v.auto_match_rate
      }));
  }, [filteredScorecard]);

  const paginatedTopVendors = useMemo(() => {
    const start = (topVendorPage - 1) * 5;
    return (topSpendVendors || []).slice(start, start + 5);
  }, [topSpendVendors, topVendorPage]);

  // Export to Excel
  const exportToExcel = () => {
    const exportRows = filteredScorecard.map(v => ({
      'Vendor Name': v.vendor_name,
      'Total Invoices': v.total_invoices,
      'Total Spend (₹)': v.total_spend,
      'Clean Matches': v.exact_match_count,
      'Discrepancies': v.discrepancy_count,
      'Auto-Match Rate (%)': `${v.auto_match_rate}%`
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Vendor Scorecard');
    XLSX.writeFile(workbook, `Vendor_Scorecard_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Top Header Bar */}
      <div className="h-12 border-b border-slate-200 px-4 flex items-center justify-between bg-white shrink-0 z-10 shadow-3xs">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports Hub">
            <button 
              onClick={() => navigate('/reports')}
              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
          </Tooltip>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold text-slate-900 tracking-tight">
              Vendor Matching Scorecard & Accuracy Benchmark
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              SAP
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
              onClick={() => fetchScorecard(true)} 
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
            {/* 1. Select Vendor */}
            <TopFilterDropdown
              label="Select Vendor"
              value={selectedVendorFilter}
              options={vendorOptions}
              onChange={(val) => {
                setSelectedVendorFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[180px]"
            />

            {/* 2. Vendor Search */}
            <div className="flex flex-col gap-1 min-w-[160px]">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Vendor Search</span>
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                <input 
                  type="text" 
                  value={searchFilter} 
                  onChange={e => {
                    setSearchFilter(e.target.value);
                    setCurrentPage(1);
                  }} 
                  placeholder="Search vendor name..."
                  className="bg-white border border-slate-300 rounded-md pl-8 pr-2.5 py-1 text-slate-700 text-xs focus:outline-none focus:border-primary-500 shadow-2xs h-8" 
                />
              </div>
            </div>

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
                <table className="w-full text-left text-xs text-slate-700 border-collapse min-w-max">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 select-none shadow-3xs">
                    <tr className="bg-slate-100">
                      <th className="px-3 py-3 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 min-w-[280px]">VENDOR NAME</th>
                      <th className="w-36 px-3 py-3 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center whitespace-nowrap">TOTAL INVOICES</th>
                      <th className="w-44 px-3 py-3 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-right whitespace-nowrap">TOTAL SPEND</th>
                      <th className="w-36 px-3 py-3 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center whitespace-nowrap">CLEAN MATCHES</th>
                      <th className="w-36 px-3 py-3 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center whitespace-nowrap">DISCREPANCIES</th>
                      <th className="w-40 px-3 py-3 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 text-center whitespace-nowrap">AUTO-MATCH RATE</th>
                      <th className="w-20 px-3 py-3 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200 text-center whitespace-nowrap">ACTION</th>
                    </tr>

                    {/* Inline Column Filter Inputs */}
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <td className="p-1 border-r border-slate-200 min-w-[280px]">
                        <input 
                          type="text" 
                          value={columnFilters.vendor_name} 
                          onChange={e => handleColumnFilterChange('vendor_name', e.target.value)} 
                          className={getFilterInputClass(columnFilters.vendor_name)} 
                          placeholder="Filter vendor..." 
                        />
                      </td>
                      <td className="w-36 p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.total_invoices} 
                          onChange={e => handleColumnFilterChange('total_invoices', e.target.value)} 
                          className={getFilterInputClass(columnFilters.total_invoices, 'text-center')} 
                          placeholder="Count..." 
                        />
                      </td>
                      <td className="w-44 p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.total_spend} 
                          onChange={e => handleColumnFilterChange('total_spend', e.target.value)} 
                          className={getFilterInputClass(columnFilters.total_spend, 'text-right')} 
                          placeholder="Spend..." 
                        />
                      </td>
                      <td className="w-36 p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.exact_match_count} 
                          onChange={e => handleColumnFilterChange('exact_match_count', e.target.value)} 
                          className={getFilterInputClass(columnFilters.exact_match_count, 'text-center')} 
                          placeholder="Matches..." 
                        />
                      </td>
                      <td className="w-36 p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.discrepancy_count} 
                          onChange={e => handleColumnFilterChange('discrepancy_count', e.target.value)} 
                          className={getFilterInputClass(columnFilters.discrepancy_count, 'text-center')} 
                          placeholder="Issues..." 
                        />
                      </td>
                      <td className="w-40 p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.auto_match_rate} 
                          onChange={e => handleColumnFilterChange('auto_match_rate', e.target.value)} 
                          className={getFilterInputClass(columnFilters.auto_match_rate, 'text-center')} 
                          placeholder="Rate %..." 
                        />
                      </td>
                      <td className="w-20 p-1 bg-slate-100/50"></td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {loading ? (
                      <tr>
                        <td colSpan="7" className="text-center py-20 text-slate-400">
                          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary-600" />
                          <p className="text-xs font-semibold">Auditing Vendor Accuracy Records...</p>
                        </td>
                      </tr>
                    ) : paginatedScorecard.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center py-20 text-slate-400">
                          <p className="text-sm font-bold text-slate-600">No vendor scorecards found</p>
                          <p className="text-xs text-slate-400 mt-1">Adjust filters or search query to inspect vendor benchmarks.</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedScorecard.map((row) => (
                        <tr key={row.vendor_name} className="hover:bg-slate-50 transition-colors">
                          
                          {/* 1. Vendor Name */}
                          <td className="px-3 py-2 font-bold text-slate-900 border-r border-slate-200 min-w-[280px]">
                            {highlightMatch(row.vendor_name, columnFilters.vendor_name)}
                          </td>

                          {/* 2. Total Invoices */}
                          <td className="w-36 px-3 py-2 text-center font-medium text-slate-700 border-r border-slate-200 whitespace-nowrap">
                            {row.total_invoices}
                          </td>

                          {/* 3. Total Spend */}
                          <td className="w-44 px-3 py-2 text-right font-semibold text-slate-800 border-r border-slate-200 whitespace-nowrap">
                            ₹{Number(row.total_spend || 0).toLocaleString()}
                          </td>

                          {/* 4. Clean Matches */}
                          <td className="w-36 px-3 py-2 text-center font-bold text-emerald-600 border-r border-slate-200 whitespace-nowrap">
                            {row.exact_match_count}
                          </td>

                          {/* 5. Discrepancies */}
                          <td className="w-36 px-3 py-2 text-center font-bold text-rose-600 border-r border-slate-200 whitespace-nowrap">
                            {row.discrepancy_count}
                          </td>

                          {/* 6. Auto-Match Rate */}
                          <td className="w-40 px-3 py-2 text-center font-bold border-r border-slate-200 whitespace-nowrap">
                            <span className={row.auto_match_rate >= 80 ? 'text-emerald-600' : row.auto_match_rate >= 50 ? 'text-amber-600' : 'text-rose-600'}>
                              {row.auto_match_rate}%
                            </span>
                          </td>

                          {/* 7. Action */}
                          <td className="w-20 px-3 py-2 text-center whitespace-nowrap">
                            <Tooltip content="Inspect Vendor Scorecard Details">
                              <button 
                                onClick={() => setSelectedVendor(row)} 
                                className="p-1.5 text-primary-600 hover:text-primary-800 hover:bg-primary-50 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                              >
                                <Eye size={16} />
                              </button>
                            </Tooltip>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Flush Pagination Bar with () format */}
              <div className="h-11 border-t border-x border-slate-200 px-4 bg-slate-50 flex items-center justify-between text-xs text-slate-600 shrink-0 select-none">
                <div>
                  Showing {filteredScorecard.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredScorecard.length)} of {filteredScorecard.length} Results
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                      disabled={currentPage === 1}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>
                  <span className="px-2 font-medium">Page {currentPage} of {totalPages}</span>
                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronsRight size={16} />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: ANALYTICS VIEW */}
          {viewMode === 'Analytics' && (
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Audited Vendors</span>
                  <div className="text-2xl font-black text-slate-900 mt-1">{filteredScorecard.length}</div>
                  <span className="text-xs text-slate-400 font-medium">Active Vendor Masters</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Auto-Match Health</span>
                  <div className="text-2xl font-black text-emerald-600 mt-1">
                    {filteredScorecard.reduce((acc, v) => acc + v.total_invoices, 0) > 0 
                      ? Math.round((filteredScorecard.reduce((acc, v) => acc + v.exact_match_count, 0) / filteredScorecard.reduce((acc, v) => acc + v.total_invoices, 0)) * 100) 
                      : (kpis.overall_auto_match_rate || 0)}%
                  </div>
                  <span className="text-xs text-emerald-600 font-semibold">Across audited vendors</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Invoices Audited</span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {filteredScorecard.reduce((acc, v) => acc + v.total_invoices, 0)}
                  </div>
                  <span className="text-xs text-slate-400 font-medium">Across active filter</span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Total Audited Spend</span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{Number(filteredScorecard.reduce((acc, v) => acc + v.total_spend, 0)).toLocaleString()}
                  </div>
                  <span className="text-xs text-slate-400 font-medium">Gross Invoiced Billed</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Clean Matches vs Issues Breakdown Chart */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                        <CheckCircle2 size={15} className="text-emerald-600" />
                        Overall Matching Health
                      </h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        Total: {matchingHealthData.reduce((acc, c) => acc + (c.value || 0), 0)}
                      </span>
                    </div>
                  </div>
                  <div className="h-64 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={matchingHealthData.filter(d => d.value > 0)}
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
                          {matchingHealthData.filter(d => d.value > 0).map((entry, index) => (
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
                            const total = matchingHealthData.reduce((acc, c) => acc + (c.value || 0), 0);
                            const item = matchingHealthData.find(d => d.name === value);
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

                {/* Top Spend Vendors Chart */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                        <TrendingUp size={15} className="text-primary-600" />
                        Top Spend Vendors (₹ Thousands)
                      </h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {topSpendVendors.length} Vendors
                      </span>
                    </div>
                    <div style={{ height: Math.max(260, paginatedTopVendors.length * 52) }} className="w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart 
                          layout="vertical"
                          data={paginatedTopVendors} 
                          margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                          <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                          <YAxis 
                            dataKey="name" 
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
                          <Bar dataKey="spend" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Spend (₹ '000)" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <ChartPagination
                    currentPage={topVendorPage}
                    totalItems={topSpendVendors.length}
                    itemsPerPage={5}
                    onPageChange={setTopVendorPage}
                    itemLabel="vendors"
                  />
                </div>
              </div>
            </div>
          )}

        </div>

      {/* Detail Modal */}
      {selectedVendor && (
        <VendorScorecardDetailModal
          isOpen={!!selectedVendor}
          onClose={() => setSelectedVendor(null)}
          vendor={selectedVendor}
        />
      )}
    </div>
  );
}
