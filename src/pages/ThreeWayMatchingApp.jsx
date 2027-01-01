import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  Download, Eye, FileText, Filter, RefreshCw, RotateCcw, Search, X, AlertTriangle,
  AlertCircle, Package, GitCompare, Building2, Folder, FolderTree, Calendar, Tag, Layers, FileCheck2
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import Tooltip from '../components/common/Tooltip';
import { SidebarDatePicker, getTodayStr } from '../components/common/ReportSidebarDateFilter';
import * as XLSX from 'xlsx';

// ─── Formatting Helpers ────────────────────────────────────────────────────────

const formatCurrency = (val) => {
  if (val === null || val === undefined || isNaN(Number(val))) return '—';
  const num = Number(val);
  return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return String(dateStr);
  }
};

const formatTime = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch {
    return '';
  }
};

// Helper to check if a cabinet has 2-Way or 3-Way ERP matching enabled
export const isCabinetMatchingEnabled = (c) => {
  if (!c) return false;
  const is2W = Boolean(Number(c.enable_two_way_matching));
  const is3W = Boolean(Number(c.enable_three_way_matching));
  const hasErp = Boolean(c.erp_system && c.erp_system !== 'None' && c.erp_system !== '');
  return (is2W || is3W) && (c.erp_system !== undefined ? hasErp : true);
};

// ─── Subcomponent: Date Range Filter Popover (Exact Application UI - Image 3) ──
function ThreeWayDateFilterPopover({ startDate, endDate, onStartDateChange, onEndDateChange, onReset }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const todayStr = useMemo(() => getTodayStr(), []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Format display range for trigger button
  const triggerLabel = useMemo(() => {
    const formatDMY = (iso) => {
      if (!iso) return '';
      const p = iso.split('-');
      if (p.length === 3) return `${p[2]}-${p[1]}-${p[0]}`;
      return iso;
    };

    if (startDate && endDate) {
      return `${formatDMY(startDate)} → ${formatDMY(endDate)}`;
    }
    if (startDate) {
      return `From: ${formatDMY(startDate)}`;
    }
    if (endDate) {
      return `To: ${formatDMY(endDate)}`;
    }
    return 'Date Filter';
  }, [startDate, endDate]);

  const hasActiveDate = Boolean(startDate || endDate);

  // Preset shortcuts
  const handlePreset = (type) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const today = `${y}-${m}-${d}`;

    if (type === 'today') {
      onStartDateChange(today);
      onEndDateChange(today);
    } else if (type === '7days') {
      const past = new Date(now);
      past.setDate(past.getDate() - 6);
      const py = past.getFullYear();
      const pm = String(past.getMonth() + 1).padStart(2, '0');
      const pd = String(past.getDate()).padStart(2, '0');
      onStartDateChange(`${py}-${pm}-${pd}`);
      onEndDateChange(today);
    } else if (type === 'month') {
      const firstDay = `${y}-${m}-01`;
      onStartDateChange(firstDay);
      onEndDateChange(today);
    }
  };

  return (
    <div className="relative min-w-[190px]" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`w-full bg-white border rounded-xl px-4 text-sm font-bold transition-all flex items-center justify-between gap-2 shadow-2xs h-10 cursor-pointer ${
          hasActiveDate ? 'border-blue-400 text-blue-900 bg-blue-50/30' : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Calendar size={16} className={hasActiveDate ? "text-blue-600 shrink-0" : "text-slate-400 shrink-0"} />
          <span className="truncate">{triggerLabel}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {hasActiveDate && (
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
          )}
          <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-80 sm:w-84 bg-white rounded-2xl shadow-2xl border border-slate-200/90 p-4 space-y-3.5 animate-in fade-in zoom-in-95 duration-100">
          {/* Header (Matching Image 3) */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                <Calendar size={14} />
              </div>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Date Range Filter</h4>
                <p className="text-[10px] text-slate-400 font-semibold">Strict DD-MM-YYYY past dates only</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>

          {/* Quick Presets (Matching Image 3) */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePreset('today')}
              className="flex-1 py-1.5 px-2 text-[10px] font-bold rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handlePreset('7days')}
              className="flex-1 py-1.5 px-2 text-[10px] font-bold rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => handlePreset('month')}
              className="flex-1 py-1.5 px-2 text-[10px] font-bold rounded-lg bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200/70 transition-colors cursor-pointer"
            >
              This Month
            </button>
          </div>

          {/* Pickers (From Date & To Date - Matching Image 3) */}
          <div className="space-y-2.5">
            <SidebarDatePicker
              label="FROM DATE"
              value={startDate}
              onChange={(val) => {
                if (val && val > todayStr) return;
                if (val && endDate && val > endDate) {
                  onEndDateChange(val);
                }
                onStartDateChange(val);
              }}
              maxDate={endDate && endDate < todayStr ? endDate : todayStr}
            />

            <SidebarDatePicker
              label="TO DATE"
              value={endDate}
              onChange={(val) => {
                if (val && val > todayStr) return;
                if (val && startDate && val < startDate) {
                  onStartDateChange(val);
                }
                onEndDateChange(val);
              }}
              minDate={startDate || undefined}
              maxDate={todayStr}
            />
          </div>

          {/* Footer Actions (Matching Image 3) */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            {hasActiveDate ? (
              <button
                type="button"
                onClick={() => {
                  onStartDateChange('');
                  onEndDateChange('');
                  if (onReset) onReset();
                }}
                className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
              >
                Clear Dates
              </button>
            ) : <div />}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs cursor-pointer"
            >
              Apply Filter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Filter State Persistence Key ─────────────────────────────────────────────
const MATCHING_FILTERS_KEY = 'scanify_matching_filters_state';

const getInitialFilterState = () => {
  try {
    const saved = sessionStorage.getItem(MATCHING_FILTERS_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {}
  return null;
};

export default function ThreeWayMatchingApp() {
  const navigate = useNavigate();

  // Load any previously persisted filter state
  const savedFilters = useMemo(() => getInitialFilterState(), []);

  // Data states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [systemCabinets, setSystemCabinets] = useState([]);
  const [reportData, setReportData] = useState({ kpis: {}, vendors: [], raw_orders: [] });
  const [downloadedDocIds, setDownloadedDocIds] = useState(new Set());

  // Cabinet selection: 'All' or specific cabinet name
  const [selectedCabinet, setSelectedCabinet] = useState(savedFilters?.selectedCabinet || 'All');
  const [isCabinetDropdownOpen, setIsCabinetDropdownOpen] = useState(false);
  const [cabinetSearch, setCabinetSearch] = useState('');
  const cabinetDropdownRef = useRef(null);
  const todayStr = useMemo(() => getTodayStr(), []);

  // Mode detection based on selected cabinet
  const selectedCabinetObj = useMemo(() => {
    if (!selectedCabinet || selectedCabinet === 'All') return null;
    const target = String(selectedCabinet).toLowerCase();
    return systemCabinets.find(c =>
      String(c.name || '').toLowerCase() === target ||
      String(c.cabinet_name || '').toLowerCase() === target ||
      String(c.id) === target
    ) || null;
  }, [selectedCabinet, systemCabinets]);

  const isTwoWayCabinet = Boolean(Number(selectedCabinetObj?.enable_two_way_matching));
  const isThreeWayCabinet = Boolean(Number(selectedCabinetObj?.enable_three_way_matching));
  const isAllCabinets = !selectedCabinet || selectedCabinet === 'All';

  // Filters & Search (Persisted in sessionStorage so navigating away & back preserves state)
  const [searchQuery, setSearchQuery] = useState(savedFilters?.searchQuery || '');
  const [statusFilter, setStatusFilter] = useState(savedFilters?.statusFilter || 'All'); // 'All' | 'Matched' | 'Mismatch' | 'PO Issues' | 'PO Not Found' | 'PO Not in Doc' | 'GRN Not Found' | 'Not Initiated'
  const [vendorFilter, setVendorFilter] = useState(savedFilters?.vendorFilter || 'All');
  const [poFilter, setPoFilter] = useState(savedFilters?.poFilter || 'All'); // 'All' | 'Present' | 'PO Not in Doc' | 'PO Not Found'
  const [grnFilter, setGrnFilter] = useState(savedFilters?.grnFilter || 'All'); // 'All' | 'Present' | 'GRN Not Found'
  const [fromDate, setFromDate] = useState(savedFilters?.fromDate || '');
  const [toDate, setToDate] = useState(savedFilters?.toDate || '');
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  // Pagination (Persisted in sessionStorage)
  const [currentPage, setCurrentPage] = useState(savedFilters?.currentPage || 1);
  const [pageSize, setPageSize] = useState(10);

  // Sync state to sessionStorage whenever filters or pagination change
  useEffect(() => {
    try {
      const stateToSave = {
        selectedCabinet,
        searchQuery,
        statusFilter,
        vendorFilter,
        poFilter,
        grnFilter,
        fromDate,
        toDate,
        currentPage
      };
      sessionStorage.setItem(MATCHING_FILTERS_KEY, JSON.stringify(stateToSave));
    } catch (e) {}
  }, [selectedCabinet, searchQuery, statusFilter, vendorFilter, poFilter, grnFilter, fromDate, toDate, currentPage]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (cabinetDropdownRef.current && !cabinetDropdownRef.current.contains(e.target)) {
        setIsCabinetDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper to parse extraction & matching data from a raw cabinet document
  const parseDocFields = useCallback((d, cabName, cabId, cabObj = null) => {
    let ext = {};
    try {
      ext = typeof d.extraction_data === 'string' ? JSON.parse(d.extraction_data) : (d.extraction_data || {});
      if (ext && typeof ext.text === 'string') {
        let t = ext.text.replace(/```json/g, '').replace(/```/g, '').trim();
        ext = JSON.parse(t);
      }
      if (ext?.scanify_document?.extracted_json) {
        let ej = ext.scanify_document.extracted_json;
        ext = typeof ej === 'string' ? JSON.parse(ej) : ej;
      }
      if (Array.isArray(ext?.documents) && ext.documents.length > 0) ext = ext.documents[0];
      else if (Array.isArray(ext) && ext.length > 0) ext = ext[0];
    } catch {}

    if (!ext || Object.keys(ext).length === 0) {
      try {
        if (d.ai_response_log) {
          let ar = typeof d.ai_response_log === 'string' ? JSON.parse(d.ai_response_log) : d.ai_response_log;
          if (ar?.scanify_document?.extracted_json) {
            ar = ar.scanify_document.extracted_json;
          }
          if (typeof ar === 'string') ar = JSON.parse(ar);
          if (Array.isArray(ar?.documents) && ar.documents.length > 0) ar = ar.documents[0];
          else if (Array.isArray(ar) && ar.length > 0) ar = ar[0];
          if (ar && typeof ar === 'object') ext = ar;
        }
      } catch {}
    }

    const matchData = typeof d.matching_data === 'string' ? JSON.parse(d.matching_data) : (d.matching_data || {});
    const matchHeader = matchData?.header || {};

    const twoWayData = typeof d.two_way_matching_data === 'string' ? JSON.parse(d.two_way_matching_data) : (d.two_way_matching_data || {});
    const twoWayHeader = twoWayData?.header || {};

    // Check if document has valid extraction or matching data; if not extracted yet, skip it completely
    const hasExtractionData = Boolean(
      (ext && Object.keys(ext).length > 0 && (ext.invoice_number || ext.invoiceNo || ext.invoice_no || ext.bill_no || ext.total_amount || ext.totalAmount || ext.net_amount || ext.vendor_name || ext.supplier_name || (Array.isArray(ext.line_items) && ext.line_items.length > 0) || (Array.isArray(ext.items) && ext.items.length > 0))) ||
      (d.matching_data && Object.keys(matchData).length > 0 && ((matchHeader?.invoice_number && matchHeader.invoice_number !== '—' && !matchHeader.invoice_number.endsWith('.png') && !matchHeader.invoice_number.endsWith('.pdf')) || Number(matchHeader?.total_amount) > 0)) ||
      (d.two_way_matching_data && Object.keys(twoWayData).length > 0 && ((twoWayHeader?.invoice_number && twoWayHeader.invoice_number !== '—' && !twoWayHeader.invoice_number.endsWith('.png') && !twoWayHeader.invoice_number.endsWith('.pdf')) || Number(twoWayHeader?.total_amount) > 0)) ||
      d.is_extracted === true || d.is_extracted === 1 || d.extraction_status === 'completed' || d.extraction_status === 'Success'
    );

    // If document has no extraction at all (user request: "documnet extracte agatha document dont show hear"), exclude it
    if (!hasExtractionData) {
      return null;
    }

    const is2WayCabinet = Boolean(Number(cabObj?.enable_two_way_matching));
    const twoWayStatus = d.two_way_matching_status || twoWayData?.matching_status;
    const isTwoWay = is2WayCabinet || Boolean(twoWayStatus && twoWayStatus !== 'Not Initiated' && (!d.matching_status || d.matching_status === 'Not Initiated'));

    // Do NOT fallback to d.document_name for invoice number so filenames never display as invoice numbers
    const invNumber = ext?.invoice_number || ext?.invoiceNo || ext?.invoice_no || ext?.bill_no || ext?.inv_num || matchHeader?.invoice_number || twoWayHeader?.invoice_number || '—';
    const invDate = ext?.invoice_date || ext?.invoiceDate || ext?.bill_date || matchHeader?.invoice_date || twoWayHeader?.invoice_date || d.creation || d.created_at;
    const invVendor = ext?.vendor_name || ext?.vendorDetails?.name || ext?.supplier_name || matchHeader?.vendor_name || twoWayHeader?.vendor_name || '—';
    const invAmount = Number(String(ext?.total_amount || ext?.totalAmount || ext?.net_amount || ext?.total || matchHeader?.total_amount || twoWayHeader?.total_amount || 0).replace(/,/g, '')) || 0;

    // Strict exclusion of unextracted placeholder documents
    const isUnextracted = (
      (!invNumber || invNumber === '—' || invNumber === d.document_name || invNumber.endsWith('.png') || invNumber.endsWith('.pdf') || invNumber.endsWith('.jpg')) &&
      Number(invAmount) === 0 &&
      (!invVendor || invVendor === '—' || invVendor === 'Vendor' || invVendor === 'Unknown Vendor')
    );
    if (isUnextracted) {
      return null;
    }
    const poNum = matchHeader?.po_number || twoWayHeader?.po_number || ext?.po_number || ext?.purchaseOrder || ext?.po_no || '—';
    const hasPo = Boolean(poNum && poNum !== 'null' && poNum !== '—' && poNum !== 'Missing' && poNum !== 'N/A');
    
    const grnNum = isTwoWay
      ? '— (Direct PO)'
      : ((matchHeader?.grn_number && matchHeader?.grn_number !== 'N/A')
          ? String(matchHeader.grn_number)
          : (ext?.grn_number || ext?.grn_no || ext?.delivery_note || ext?.challan_number || '—'));

    let rawStatus = isTwoWay
      ? (twoWayStatus || d.matching_status || 'Not Initiated')
      : (d.matching_status || matchData?.matching_status || 'Not Initiated');

    // Separate PO Not Found (in ERP) from PO Not in Doc (Missing in Document)
    if ((rawStatus === 'PO Not Found' || rawStatus === 'po not found') && !hasPo) {
      rawStatus = 'PO Not in Doc';
    } else if ((rawStatus === 'PO Not in Doc' || rawStatus === 'po not in doc') && hasPo) {
      rawStatus = 'PO Not Found';
    }

    return {
      document_id: d.id || d.name,
      document_name: d.document_name || d.name || `Document #${d.id || d.name}`,
      cabinet_id: cabId,
      cabinet_name: cabName,
      invoice_number: invNumber,
      invoice_date: invDate,
      vendor_name: invVendor,
      invoice_amount: invAmount,
      po_number: poNum,
      grn_number: grnNum,
      matching_status: rawStatus,
      matching_mode: isTwoWay ? '2way' : '3way',
      is_two_way: isTwoWay,
      two_way_matching_status: twoWayStatus,
      created_at: d.creation || d.created_at,
      is_trashed: Boolean(d.is_trashed)
    };
  }, []);

  // Fetch Cabinets and Report Data (Live Sync triggers reconciliation for all cabinets)
  const loadData = useCallback(async (isLiveSync = false) => {
    if (isLiveSync) setRefreshing(true);
    else setLoading(true);

    const minSpinPromise = isLiveSync ? new Promise(res => setTimeout(res, 850)) : Promise.resolve();

    try {
      const [cabsRes, reportRes] = await Promise.all([
        APIbridge.getCabinets().catch(() => []),
        APIbridge.getThreeWayMatchingReport().catch(() => ({ kpis: {}, vendors: [], raw_orders: [] }))
      ]);

      let safeCabs = Array.isArray(cabsRes) ? cabsRes : [];
      if (safeCabs.length === 0) {
        safeCabs = await APIbridge.getList('Scanify Cabinet').catch(() => []);
      }
      setSystemCabinets(safeCabs);

      let rawOrders = Array.isArray(reportRes?.raw_orders) ? reportRes.raw_orders : [];

      // Strictly filter cabinets that have 2-Way or 3-Way matching enabled (and ERP configured)
      const matchingCabs = safeCabs.filter(isCabinetMatchingEnabled);

      // Only fetch documents from matching-enabled cabinets in real time
      if (matchingCabs.length > 0) {
        try {
          const docPromises = matchingCabs.map(cab => {
            const cabKey = cab.id || cab.name;
            const cabDisplayName = cab.cabinet_name || cab.name || 'General';
            return APIbridge.getList('Scanify Document', { filters: { cabinet: cabKey } })
              .then(docs => (docs || []).map(d => parseDocFields(d, cabDisplayName, cabKey, cab)).filter(Boolean))
              .catch(() => []);
          });
          const cabDocLists = await Promise.all(docPromises);
          const allCabDocs = cabDocLists.flat().filter(Boolean);

          // If Live Sync was clicked: trigger 2-way or 3-way matching on any new / un-matched documents across matching-enabled cabinets
          if (isLiveSync) {
            const unMatchedDocs = allCabDocs.filter(d => 
              (!d.matching_status || d.matching_status === 'Not Initiated' || d.matching_status === 'Pending') && !d.is_trashed
            );

            if (unMatchedDocs.length > 0) {
              await Promise.allSettled(
                unMatchedDocs.slice(0, 15).map(d => {
                  if (d.matching_mode === '2way' || d.is_two_way) {
                    return APIbridge.reRunTwoWayMatch(d.document_id).catch(() => null);
                  }
                  return APIbridge.performThreeWayMatch(d.document_id).catch(() => null);
                })
              );

              // Re-fetch report after triggering match so all freshly matched docs are reflected
              try {
                const refreshedReport = await APIbridge.getThreeWayMatchingReport();
                if (Array.isArray(refreshedReport?.raw_orders)) {
                  rawOrders = refreshedReport.raw_orders;
                }
              } catch (e) {}
            }
          }

          // Merge by document_id (strictly keep only documents belonging to matching-enabled cabinets)
          const orderMap = new Map();
          rawOrders.forEach(o => {
            if (o && !o.is_deleted && !o.is_trashed) {
              // Exclude unextracted documents from raw orders if any sneaked in
              const isUnextracted = (
                (!o.invoice_number || o.invoice_number === '—' || o.invoice_number === o.document_name || o.invoice_number.endsWith('.png') || o.invoice_number.endsWith('.pdf') || o.invoice_number.endsWith('.jpg')) &&
                Number(o.invoice_amount || 0) === 0 &&
                (!o.vendor_name || o.vendor_name === '—' || o.vendor_name === 'Vendor' || o.vendor_name === 'Unknown Vendor')
              );
              if (isUnextracted) return;

              // Strictly verify cabinet has matching enabled
              const targetCab = matchingCabs.find(c =>
                String(c.id) === String(o.cabinet_id) ||
                String(c.name).toLowerCase() === String(o.cabinet_name || '').toLowerCase() ||
                String(c.cabinet_name || '').toLowerCase() === String(o.cabinet_name || '').toLowerCase()
              );
              if (!targetCab) return; // SKIP documents from disabled cabinets

              const is2Way = Boolean(Number(targetCab?.enable_two_way_matching) || o.matching_mode === '2way' || o.is_two_way);
              let mStatus = o.matching_status || 'Not Initiated';
              const hasPo = Boolean(o.po_number && o.po_number !== 'null' && o.po_number !== '—' && o.po_number !== 'Missing' && o.po_number !== 'N/A');
              if ((mStatus === 'PO Not Found' || mStatus === 'po not found') && !hasPo) {
                mStatus = 'PO Not in Doc';
              }

              orderMap.set(String(o.document_id), {
                ...o,
                matching_status: mStatus,
                matching_mode: is2Way ? '2way' : '3way',
                is_two_way: is2Way,
                grn_number: is2Way ? '— (Direct PO)' : o.grn_number
              });
            }
          });

          allCabDocs.forEach(d => {
            if (!d) return;
            const isUnextracted = (
              (!d.invoice_number || d.invoice_number === '—' || d.invoice_number === d.document_name || d.invoice_number.endsWith('.png') || d.invoice_number.endsWith('.pdf') || d.invoice_number.endsWith('.jpg')) &&
              Number(d.invoice_amount || 0) === 0 &&
              (!d.vendor_name || d.vendor_name === '—' || d.vendor_name === 'Vendor' || d.vendor_name === 'Unknown Vendor')
            );
            if (isUnextracted) return;

            const key = String(d.document_id);
            if (!orderMap.has(key) && !d.is_trashed) {
              orderMap.set(key, d);
            } else if (orderMap.has(key)) {
              const existing = orderMap.get(key);
              if (d.cabinet_name && (!existing.cabinet_name || existing.cabinet_name === 'General')) {
                existing.cabinet_name = d.cabinet_name;
              }
              if (d.is_two_way) {
                existing.is_two_way = true;
                existing.matching_mode = '2way';
                existing.grn_number = '— (Direct PO)';
              }
            }
          });

          rawOrders = Array.from(orderMap.values());
        } catch (e) {
          console.warn('Cabinet documents fetch error:', e);
        }
      } else {
        rawOrders = [];
      }

      setReportData({
        ...reportRes,
        raw_orders: rawOrders
      });

    } catch (err) {
      console.error('Failed to load matching data:', err);
    } finally {
      await minSpinPromise;
      setLoading(false);
      setRefreshing(false);
    }
  }, [parseDocFields]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Deduplicated list of available cabinet names (Strictly matching-enabled cabinets)
  const availableCabinets = useMemo(() => {
    const map = new Map();
    systemCabinets.forEach(c => {
      if (!isCabinetMatchingEnabled(c)) return;
      const name = c.cabinet_name || c.name;
      if (name) map.set(String(name).toLowerCase(), {
        id: c.id,
        name,
        enable_two_way_matching: Number(c.enable_two_way_matching) || 0,
        enable_three_way_matching: Number(c.enable_three_way_matching) || 0,
        erp_system: c.erp_system || ''
      });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [systemCabinets]);

  // Auto-reset selectedCabinet if it was previously set to a cabinet that is now disabled
  useEffect(() => {
    if (selectedCabinet !== 'All' && availableCabinets.length > 0) {
      const exists = availableCabinets.some(c =>
        c.name.toLowerCase() === String(selectedCabinet).toLowerCase() ||
        String(c.id) === String(selectedCabinet)
      );
      if (!exists) {
        setSelectedCabinet('All');
      }
    }
  }, [availableCabinets, selectedCabinet]);

  const filteredCabinets = useMemo(() => {
    if (!cabinetSearch.trim()) return availableCabinets;
    const q = cabinetSearch.toLowerCase();
    return availableCabinets.filter(c => c.name.toLowerCase().includes(q));
  }, [availableCabinets, cabinetSearch]);

  // Distinct Vendors list for enhanced filter
  const availableVendors = useMemo(() => {
    const set = new Set();
    (reportData.raw_orders || []).forEach(o => {
      if (o.vendor_name && o.vendor_name !== '—' && o.vendor_name !== 'Unknown Vendor') {
        set.add(o.vendor_name);
      }
    });
    return Array.from(set).sort();
  }, [reportData.raw_orders]);

  // Cabinet count map (Strictly counts documents for matching-enabled cabinets)
  const cabinetDocCounts = useMemo(() => {
    const allowedCabNames = new Set(availableCabinets.map(c => c.name.toLowerCase()));
    const counts = {};
    (reportData.raw_orders || []).forEach(o => {
      if (o.is_deleted || o.is_trashed) return;
      const isUnextracted = (
        (!o.invoice_number || o.invoice_number === '—' || o.invoice_number === o.document_name || o.invoice_number.endsWith('.png') || o.invoice_number.endsWith('.pdf') || o.invoice_number.endsWith('.jpg')) &&
        Number(o.invoice_amount || 0) === 0 &&
        (!o.vendor_name || o.vendor_name === '—' || o.vendor_name === 'Vendor' || o.vendor_name === 'Unknown Vendor')
      );
      if (isUnextracted) return;
      const cabName = String(o.cabinet_name || 'General').toLowerCase();
      if (!allowedCabNames.has(cabName)) return; // Exclude documents from disabled cabinets
      counts[cabName] = (counts[cabName] || 0) + 1;
    });
    return counts;
  }, [reportData.raw_orders, availableCabinets]);

  // Filtered orders scoped to selected cabinet
  const cabinetScopedOrders = useMemo(() => {
    const allowedCabNames = new Set(availableCabinets.map(c => c.name.toLowerCase()));
    const allowedCabIds = new Set(availableCabinets.map(c => String(c.id)));

    let list = (reportData.raw_orders || []).filter(r => {
      if (r.is_deleted || r.is_trashed || r.matching_status === 'Removed') return false;

      // Strictly ensure the order's cabinet is one of the matching-enabled cabinets
      const cabName = String(r.cabinet_name || '').toLowerCase();
      const cabId = String(r.cabinet_id || '');
      if (!allowedCabNames.has(cabName) && !allowedCabIds.has(cabId)) {
        return false;
      }

      const isUnextracted = (
        (!r.invoice_number || r.invoice_number === '—' || r.invoice_number === r.document_name || r.invoice_number.endsWith('.png') || r.invoice_number.endsWith('.pdf') || r.invoice_number.endsWith('.jpg')) &&
        Number(r.invoice_amount || 0) === 0 &&
        (!r.vendor_name || r.vendor_name === '—' || r.vendor_name === 'Vendor' || r.vendor_name === 'Unknown Vendor')
      );
      if (isUnextracted) return false;
      return true;
    });
    if (selectedCabinet !== 'All') {
      const target = String(selectedCabinet).toLowerCase();
      list = list.filter(r =>
        String(r.cabinet_name || '').toLowerCase() === target ||
        String(r.cabinet_id || '').toLowerCase() === target
      );
    }
    return list;
  }, [reportData.raw_orders, selectedCabinet]);

  // ─── 5 Matching Specific KPI Cards (Adapts to 2-Way vs 3-Way) ────────────────
  const kpiMetrics = useMemo(() => {
    const total = cabinetScopedOrders.length;
    let matched = 0;
    let mismatch = 0;
    let poNotFound = 0; // PO number in Doc but not found in ERP (SAP/Tally)
    let poNotInDoc = 0; // PO number completely missing in Invoice Doc extraction
    let grnNotFound = 0;
    let directPoCount = 0;

    cabinetScopedOrders.forEach(o => {
      const is2Way = o.matching_mode === '2way' || o.is_two_way;
      const ms = String(o.matching_status || '').toLowerCase();
      const hasPo = Boolean(o.po_number && o.po_number !== 'null' && o.po_number !== '—' && o.po_number !== 'Missing' && o.po_number !== 'N/A');
      const hasGrn = Boolean(o.grn_number && o.grn_number !== 'null' && o.grn_number !== '—' && o.grn_number !== 'Missing' && !o.grn_number.includes('Direct PO'));

      if (is2Way) {
        directPoCount++;
      }

      if (ms === 'matched' || ms === 'success') {
        matched++;
      } else if (ms === 'po not in doc' || !hasPo) {
        poNotInDoc++;
      } else if (ms === 'po not found') {
        poNotFound++;
      } else if (!is2Way && (ms === 'grn not found' || !hasGrn)) {
        grnNotFound++;
      } else {
        mismatch++;
      }
    });

    const totalPoIssues = poNotFound + poNotInDoc;

    return {
      total,
      matched,
      mismatch,
      poNotFound,
      poNotInDoc,
      totalPoIssues,
      grnNotFound,
      directPoCount
    };
  }, [cabinetScopedOrders]);

  // ─── Local Filtering for the Table ───────────────────────────────────────────
  const filteredOrders = useMemo(() => {
    let list = cabinetScopedOrders;

    // 1. Matching Status Filter
    if (statusFilter && statusFilter !== 'All') {
      const sf = statusFilter.toLowerCase();
      list = list.filter(r => {
        const is2Way = r.matching_mode === '2way' || r.is_two_way;
        const ms = String(r.matching_status || '').toLowerCase();
        const hasPo = Boolean(r.po_number && r.po_number !== 'null' && r.po_number !== '—' && r.po_number !== 'Missing' && r.po_number !== 'N/A');
        const hasGrn = Boolean(r.grn_number && r.grn_number !== 'null' && r.grn_number !== '—' && r.grn_number !== 'Missing' && !r.grn_number.includes('Direct PO'));

        if (sf === 'matched') return ms === 'matched' || ms === 'success';
        if (sf === 'mismatch') {
          if (is2Way) return (ms === 'mismatch' || ms === 'mismatched' || ms === 'partial match') && hasPo;
          return (ms === 'mismatch' || ms === 'mismatched' || ms === 'partial match') && hasPo && hasGrn;
        }
        if (sf === 'po issues') return ms === 'po not found' || ms === 'po not in doc' || !hasPo;
        if (sf === 'po not found') return (ms === 'po not found') && hasPo;
        if (sf === 'po not in doc') return ms === 'po not in doc' || !hasPo;
        if (sf === 'grn not found') return !is2Way && (ms === 'grn not found' || !hasGrn);
        if (sf === 'not initiated') return ms === 'not initiated' || !ms;
        return ms === sf;
      });
    }

    // 2. Vendor Filter
    if (vendorFilter && vendorFilter !== 'All') {
      list = list.filter(r => String(r.vendor_name || '').toLowerCase() === vendorFilter.toLowerCase());
    }

    // 3. PO Filter
    if (poFilter && poFilter !== 'All') {
      list = list.filter(r => {
        const ms = String(r.matching_status || '').toLowerCase();
        const hasPo = Boolean(r.po_number && r.po_number !== 'null' && r.po_number !== '—' && r.po_number !== 'Missing' && r.po_number !== 'N/A');
        if (poFilter === 'Present') return hasPo;
        if (poFilter === 'PO Not in Doc') return !hasPo || ms === 'po not in doc';
        if (poFilter === 'PO Not Found') return hasPo && (ms === 'po not found');
        return true;
      });
    }

    // 4. GRN Filter
    if (grnFilter && grnFilter !== 'All') {
      list = list.filter(r => {
        const is2Way = r.matching_mode === '2way' || r.is_two_way;
        if (is2Way) return true;
        const hasGrn = Boolean(r.grn_number && r.grn_number !== 'null' && r.grn_number !== '—' && r.grn_number !== 'Missing' && !r.grn_number.includes('Direct PO'));
        return grnFilter === 'Present' ? hasGrn : !hasGrn;
      });
    }

    // 5. Date Range Filter
    if (fromDate) {
      const fromMs = new Date(fromDate).getTime();
      list = list.filter(r => new Date(r.created_at || r.invoice_date).getTime() >= fromMs);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      list = list.filter(r => new Date(r.created_at || r.invoice_date).getTime() <= to.getTime());
    }

    // 6. Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(o => {
        const docName = String(o.document_name || '').toLowerCase();
        const invNum = String(o.invoice_number || '').toLowerCase();
        const vendor = String(o.vendor_name || '').toLowerCase();
        const poNum = String(o.po_number || '').toLowerCase();
        const grnNum = String(o.grn_number || '').toLowerCase();
        const cabName = String(o.cabinet_name || '').toLowerCase();
        const ms = String(o.matching_status || '').toLowerCase();
        const amt = String(o.invoice_amount || '').toLowerCase();
        const mode = (o.matching_mode === '2way' || o.is_two_way) ? '2-way' : '3-way';

        return (
          docName.includes(q) ||
          invNum.includes(q) ||
          vendor.includes(q) ||
          poNum.includes(q) ||
          grnNum.includes(q) ||
          cabName.includes(q) ||
          ms.includes(q) ||
          amt.includes(q) ||
          mode.includes(q)
        );
      });
    }

    return list;
  }, [cabinetScopedOrders, statusFilter, vendorFilter, poFilter, grnFilter, fromDate, toDate, searchQuery]);

  // Reset pagination when filters change (skip initial mount to preserve persisted page)
  const isFirstFilterMount = useRef(true);
  useEffect(() => {
    if (isFirstFilterMount.current) {
      isFirstFilterMount.current = false;
      return;
    }
    setCurrentPage(1);
  }, [selectedCabinet, statusFilter, vendorFilter, poFilter, grnFilter, fromDate, toDate, searchQuery]);

  // Paginated Orders
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  // Check if any filters are active
  const activeFilterList = useMemo(() => {
    const list = [];
    if (statusFilter !== 'All') {
      let sLabel = statusFilter;
      if (statusFilter === 'PO Issues') sLabel = 'PO Issues';
      else if (statusFilter === 'PO Not Found') sLabel = 'PO Not Found (ERP)';
      else if (statusFilter === 'PO Not in Doc') sLabel = 'PO Not in Doc';
      list.push({ key: 'status', label: `Status: ${sLabel}`, onClear: () => setStatusFilter('All') });
    }
    if (vendorFilter !== 'All') list.push({ key: 'vendor', label: `Vendor: ${vendorFilter}`, onClear: () => setVendorFilter('All') });
    if (poFilter !== 'All') {
      let pLabel = poFilter;
      if (poFilter === 'Present') pLabel = 'PO Available in Doc';
      else if (poFilter === 'PO Not in Doc') pLabel = 'PO Not in Doc';
      else if (poFilter === 'PO Not Found') pLabel = 'PO Not Found in ERP';
      list.push({ key: 'po', label: `PO: ${pLabel}`, onClear: () => setPoFilter('All') });
    }
    if (grnFilter !== 'All') list.push({ key: 'grn', label: `GRN: ${grnFilter === 'Present' ? 'Available' : 'GRN Not Found'}`, onClear: () => setGrnFilter('All') });
    if (fromDate || toDate) {
      const fromLabel = fromDate ? formatDate(fromDate) : 'Start';
      const toLabel = toDate ? formatDate(toDate) : 'End';
      list.push({ key: 'date', label: `Date: ${fromLabel} → ${toLabel}`, onClear: () => { setFromDate(''); setToDate(''); } });
    }
    if (searchQuery.trim()) {
      list.push({ key: 'search', label: `Search: "${searchQuery}"`, onClear: () => setSearchQuery('') });
    }
    return list;
  }, [statusFilter, vendorFilter, poFilter, grnFilter, fromDate, toDate, searchQuery]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setVendorFilter('All');
    setPoFilter('All');
    setGrnFilter('All');
    setFromDate('');
    setToDate('');
    setCurrentPage(1);
    try {
      sessionStorage.removeItem(MATCHING_FILTERS_KEY);
    } catch (e) {}
  };

  // ─── Export Handlers ─────────────────────────────────────────────────────────
  const handleExportExcel = () => {
    const rows = filteredOrders.map((o, idx) => {
      const is2Way = o.matching_mode === '2way' || o.is_two_way;
      return {
        'Sl No': idx + 1,
        'Cabinet': o.cabinet_name || 'General',
        'Matching Mode': is2Way ? '2-Way (Invoice ↔ PO)' : '3-Way (Invoice ↔ PO ↔ GRN)',
        'Invoice / Document Name': o.document_name,
        'Vendor Name': o.vendor_name || '—',
        'Invoice Number': o.invoice_number || '—',
        'Invoice Date': formatDate(o.invoice_date || o.created_at),
        'PO Number': o.po_number && o.po_number !== 'null' && o.po_number !== '—' && o.po_number !== 'Missing' ? o.po_number : 'PO Not Found',
        'GRN Number': is2Way ? '— (Direct PO)' : (o.grn_number && o.grn_number !== 'null' && o.grn_number !== '—' && o.grn_number !== 'Missing' ? o.grn_number : 'GRN Not Found'),
        'Invoice Amount': formatCurrency(o.invoice_amount),
        'Matching Status': o.matching_status || 'Not Initiated',
        'Upload Time': formatDate(o.created_at) + ' ' + formatTime(o.created_at)
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    const sheetName = isTwoWayCabinet ? '2_Way_Matching' : isThreeWayCabinet ? '3_Way_Matching' : 'Matching_Report';
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    const cabLabel = selectedCabinet === 'All' ? 'All_Cabinets' : selectedCabinet.replace(/\s+/g, '_');
    const filePrefix = isTwoWayCabinet ? '2_Way_Matching' : isThreeWayCabinet ? '3_Way_Matching' : 'Matching_Report';
    XLSX.writeFile(wb, `${filePrefix}_${cabLabel}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportJson = () => {
    const exportData = filteredOrders.map(o => {
      const is2Way = o.matching_mode === '2way' || o.is_two_way;
      return {
        id: o.document_id,
        document_name: o.document_name,
        cabinet: o.cabinet_name || 'General',
        matching_mode: is2Way ? '2-Way' : '3-Way',
        vendor_name: o.vendor_name || '—',
        invoice_number: o.invoice_number || '—',
        invoice_date: o.invoice_date || o.created_at,
        po_number: o.po_number && o.po_number !== 'null' && o.po_number !== '—' && o.po_number !== 'Missing' ? o.po_number : 'PO Not Found',
        grn_number: is2Way ? '— (Direct PO)' : (o.grn_number && o.grn_number !== 'null' && o.grn_number !== '—' && o.grn_number !== 'Missing' ? o.grn_number : 'GRN Not Found'),
        total_amount: o.invoice_amount,
        matching_status: o.matching_status || 'Not Initiated',
        created_at: o.created_at
      };
    });

    const jsonStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", jsonStr);
    const cabLabel = selectedCabinet === 'All' ? 'All_Cabinets' : selectedCabinet.replace(/\s+/g, '_');
    const filePrefix = isTwoWayCabinet ? '2_Way_Matching' : isThreeWayCabinet ? '3_Way_Matching' : 'Matching_Report';
    downloadAnchor.setAttribute("download", `${filePrefix}_${cabLabel}_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // ─── File Download Handler ───────────────────────────────────────────────────
  const handleDownloadDoc = async (docId, fileName) => {
    try {
      const name = fileName || 'document';
      const downloadUrl = `/api/documents/${docId}/download`;
      const res = await fetch(downloadUrl);
      if (res.ok) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);

        setDownloadedDocIds(prev => new Set(prev).add(docId));
        setTimeout(() => {
          setDownloadedDocIds(prev => {
            const next = new Set(prev);
            next.delete(docId);
            return next;
          });
        }, 3000);
      }
    } catch (err) {
      console.error('Download failed:', err);
    }
  };

  return (
    <div className="w-full max-w-full space-y-4">

      {/* ─── Top Control Bar (Matching Image 2 Dashboard Bar) ─────────────── */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border shadow-2xs ${
              isTwoWayCabinet
                ? 'bg-indigo-50 text-indigo-600 border-indigo-200/80'
                : 'bg-blue-50 text-blue-600 border-blue-200/80'
            }`}>
              <Layers size={19} />
            </div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">
              {isTwoWayCabinet
                ? '2-Way Matching'
                : isThreeWayCabinet
                ? '3-Way Matching'
                : '3-Way & 2-Way Matching'}
            </h1>
            <span className={`px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border ${
              isTwoWayCabinet
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                : isThreeWayCabinet
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}>
              {isTwoWayCabinet
                ? 'Direct PO Validation (Invoice ↔ PO)'
                : isThreeWayCabinet
                ? 'Invoice ↔ PO ↔ GRN'
                : 'Unified Matching Hub'}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {isTwoWayCabinet
              ? 'Reconciling line items and header totals directly against ERP Purchase Orders (No GRN Required)'
              : isThreeWayCabinet
              ? 'Reconciling line items and header totals against Purchase Orders and Goods Receipt Notes'
              : 'A quick snapshot of your active cabinets, 2-way and 3-way matching metrics'}
          </p>
        </div>

        {/* Right Controls: Cabinet Dropdown, Date Filter, Sync Button */}
        <div className="flex items-center flex-wrap gap-2.5 shrink-0">

          {/* 1. Cabinet Dropdown (Matching Image 2 / Image 3) */}
          <div className="relative min-w-[210px]" ref={cabinetDropdownRef}>
            <button
              type="button"
              onClick={() => setIsCabinetDropdownOpen(prev => !prev)}
              className={`w-full bg-white border rounded-xl px-4 text-sm font-bold transition-all flex items-center justify-between gap-2 shadow-2xs h-10 cursor-pointer ${
                selectedCabinet !== 'All'
                  ? isTwoWayCabinet
                    ? 'border-indigo-400 text-indigo-900 bg-indigo-50/20'
                    : 'border-blue-400 text-blue-900 bg-blue-50/20'
                  : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Folder size={16} className={selectedCabinet !== 'All' ? (isTwoWayCabinet ? "text-indigo-600 shrink-0" : "text-blue-600 shrink-0") : "text-slate-400 shrink-0"} />
                <span className="truncate">
                  {selectedCabinet === 'All' ? 'All Cabinets' : selectedCabinet}
                </span>
                {selectedCabinet !== 'All' && (
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 border ${
                    isTwoWayCabinet
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    {isTwoWayCabinet ? '2-Way' : '3-Way'}
                  </span>
                )}
              </div>
              <ChevronDown size={14} className={`text-slate-400 shrink-0 transition-transform duration-200 ${isCabinetDropdownOpen ? 'rotate-180 text-blue-600' : ''}`} />
            </button>

            {isCabinetDropdownOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-72 bg-white rounded-2xl shadow-xl border border-slate-200/90 p-2 space-y-1.5 animate-in fade-in zoom-in-95 duration-100">
                {availableCabinets.length > 4 && (
                  <div className="relative mb-1">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={cabinetSearch}
                      onChange={(e) => setCabinetSearch(e.target.value)}
                      placeholder="Search cabinets..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-blue-500 font-medium"
                      autoFocus
                    />
                  </div>
                )}

                <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
                  {/* Option: All Cabinets */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCabinet('All');
                      setIsCabinetDropdownOpen(false);
                      setCabinetSearch('');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${selectedCabinet === 'All' ? 'bg-blue-50 text-blue-700 font-extrabold' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    <span className="flex items-center gap-2">
                      <Layers size={14} className={selectedCabinet === 'All' ? "text-blue-600" : "text-slate-400"} />
                      All Cabinets
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                        {availableCabinets.reduce((sum, c) => sum + (cabinetDocCounts[c.name.toLowerCase()] || 0), 0)}
                      </span>
                      {selectedCabinet === 'All' && <Check size={13} className="text-blue-600" />}
                    </div>
                  </button>

                  {/* Individual Cabinets */}
                  {filteredCabinets.map(cab => {
                    const count = cabinetDocCounts[cab.name.toLowerCase()] || 0;
                    const isSelected = selectedCabinet.toLowerCase() === cab.name.toLowerCase();
                    const is2W = Boolean(cab.enable_two_way_matching);
                    const is3W = Boolean(cab.enable_three_way_matching);

                    return (
                      <button
                        key={cab.id || cab.name}
                        type="button"
                        onClick={() => {
                          setSelectedCabinet(cab.name);
                          setIsCabinetDropdownOpen(false);
                          setCabinetSearch('');
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${isSelected ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Folder size={14} className={isSelected ? "text-blue-600" : "text-slate-400"} />
                          <span className="truncate">{cab.name}</span>
                          {is2W ? (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                              2-Way
                            </span>
                          ) : is3W ? (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                              3-Way
                            </span>
                          ) : null}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                            {count}
                          </span>
                          {isSelected && <Check size={13} className="text-blue-600" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 2. Date Filter Popover (Exact Application UI - Image 3) */}
          <ThreeWayDateFilterPopover
            startDate={fromDate}
            endDate={toDate}
            onStartDateChange={setFromDate}
            onEndDateChange={setToDate}
            onReset={() => {
              setFromDate('');
              setToDate('');
            }}
          />

          {/* 3. Sync Button (Matching Image 2 / Image 3) */}
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            className="flex items-center justify-center gap-2 px-5 h-10 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-sm font-bold shadow-sm hover:shadow-md transition-all cursor-pointer shrink-0"
            title="Sync New Documents in All Cabinets"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin text-white shrink-0" : "text-white shrink-0"} />
            <span>{refreshing ? "Syncing..." : "Sync"}</span>
          </button>
        </div>
      </div>

      {/* ─── 5 Matching Specific KPI Cards (Adapts to 2-Way vs 3-Way) ────────── */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isTwoWayCabinet ? 'lg:grid-cols-4' : 'md:grid-cols-3 xl:grid-cols-5'} gap-4`}>

        {/* CARD 1: TOTAL INVOICES */}
        <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
          <div>
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  TOTAL DOCUMENTS
                </span>
                <div className="text-3xl font-extrabold text-slate-800 mt-2">
                  {kpiMetrics.total}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-500 flex items-center justify-center shrink-0 border border-blue-100/60">
                <FileText size={18} />
              </div>
            </div>
          </div>
          <div className="mt-5 pt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
              title="Export to Excel"
            >
              <Download size={12} className="text-blue-600" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
              title="Export to JSON"
            >
              <Download size={12} className="text-blue-600" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* CARD 2: MATCHING SUCCESS */}
        <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
          <div>
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  MATCHING SUCCESS
                </span>
                <div className="text-3xl font-extrabold text-slate-800 mt-2">
                  {kpiMetrics.matched}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0 border border-emerald-100/60">
                <CheckCircle2 size={18} />
              </div>
            </div>
          </div>
          <div className="mt-5 pt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-emerald-600">
              {kpiMetrics.matched} files matched
            </span>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('Matched');
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
            >
              <Eye size={12} className="text-emerald-600" />
              <span>View Files</span>
            </button>
          </div>
        </div>

        {/* CARD 3: MATCHING FAILED (MISMATCH) */}
        <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
          <div>
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  MATCHING FAILED
                </span>
                <div className="text-3xl font-extrabold text-slate-800 mt-2">
                  {kpiMetrics.mismatch}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0 border border-rose-100/60">
                <AlertTriangle size={18} />
              </div>
            </div>
          </div>
          <div className="mt-5 pt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-rose-600">
              {kpiMetrics.mismatch} files mismatch
            </span>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('Mismatch');
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
            >
              <Eye size={12} className="text-rose-600" />
              <span>View Files</span>
            </button>
          </div>
        </div>

        {/* CARD 4: PO NOT FOUND / PO ISSUES */}
        <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
          <div>
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  PO NOT FOUND
                </span>
                <div className="text-3xl font-extrabold text-slate-800 mt-2">
                  {kpiMetrics.totalPoIssues}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0 border border-rose-100/60">
                <AlertCircle size={18} />
              </div>
            </div>
          </div>
          <div className="mt-5 pt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-rose-600 truncate" title={`${kpiMetrics.poNotFound} in ERP · ${kpiMetrics.poNotInDoc} in Doc`}>
              {kpiMetrics.poNotFound > 0 || kpiMetrics.poNotInDoc > 0
                ? `${kpiMetrics.poNotFound} in ERP · ${kpiMetrics.poNotInDoc} in Doc`
                : '0 files missing PO'}
            </span>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('PO Issues');
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
            >
              <Eye size={12} className="text-rose-600" />
              <span>View Files</span>
            </button>
          </div>
        </div>

        {/* CARD 5: GRN NOT FOUND (Only rendered for 3-Way; completely removed for 2-Way) */}
        {!isTwoWayCabinet && (
          <div className="rounded-2xl border border-slate-100/80 bg-white p-5 shadow-xs flex flex-col justify-between hover:shadow-sm transition-all h-full min-h-[148px]">
            <div>
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    GRN NOT FOUND
                  </span>
                  <div className="text-3xl font-extrabold text-slate-800 mt-2">
                    {kpiMetrics.grnNotFound}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-500 flex items-center justify-center shrink-0 border border-purple-100/60">
                  <Package size={18} />
                </div>
              </div>
            </div>
            <div className="mt-5 pt-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-purple-600">
                {kpiMetrics.grnNotFound} files missing GRN
              </span>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('GRN Not Found');
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
              >
                <Eye size={12} className="text-purple-600" />
                <span>View Files</span>
              </button>
            </div>
          </div>
        )}

      </div>

      {/* ─── Bottom Section: Document List Table with Enhanced Filter ───────── */}
      <div className="rounded-2xl border border-slate-100/80 bg-white p-6 shadow-xs space-y-4">

        {/* Table Top Header: Search & Filter Trigger (Invoices header removed per request) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3">
          <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto justify-end">

            {/* Search Input */}
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search invoice, vendor, PO, GRN..."
                className="pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 w-64 sm:w-72 text-slate-800 placeholder:text-slate-400 shadow-2xs font-medium transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Filters Button (Matching Image 4) */}
            <button
              type="button"
              onClick={() => setIsFilterDrawerOpen(prev => !prev)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs border ${activeFilterList.length > 0
                  ? 'bg-blue-50 text-blue-800 border-blue-300 ring-2 ring-blue-200/50'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200/90 hover:border-slate-300'
                }`}
            >
              <Filter size={15} className={activeFilterList.length > 0 ? "text-blue-600" : "text-slate-500"} />
              <span>Filters</span>
              {activeFilterList.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-blue-600 inline-block animate-pulse" />
              )}
            </button>

            {/* Clear All Filter Button */}
            {activeFilterList.length > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-2.5 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all cursor-pointer border border-rose-200/60 flex items-center gap-1.5"
                title="Clear all filters"
              >
                <RotateCcw size={12} />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* ─── ENHANCED FILTER DRAWER (Multi-Field Filters) ───────────────────── */}
        {isFilterDrawerOpen && (
          <div className="p-4 bg-slate-50/80 border border-slate-200/90 rounded-2xl space-y-4 animate-in fade-in duration-150">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">

              {/* 1. MATCHING STATUS */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                  Matching Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                >
                  <option value="All">All Statuses</option>
                  <option value="Matched">Matched</option>
                  <option value="Mismatch">Mismatch / Variance</option>
                  <option value="PO Issues">All PO Issues</option>
                  <option value="PO Not Found">PO Not Found (in ERP)</option>
                  <option value="PO Not in Doc">PO Not in Doc (Missing in Invoice)</option>
                  {!isTwoWayCabinet && <option value="GRN Not Found">GRN Not Found</option>}
                  <option value="Not Initiated">Not Initiated</option>
                </select>
              </div>

              {/* 2. VENDOR NAME */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                  Vendor Name
                </label>
                <select
                  value={vendorFilter}
                  onChange={(e) => setVendorFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                >
                  <option value="All">All Vendors</option>
                  {availableVendors.map(v => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>

              {/* 3. PO AVAILABILITY */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                  PO Availability
                </label>
                <select
                  value={poFilter}
                  onChange={(e) => setPoFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                >
                  <option value="All">All PO States</option>
                  <option value="Present">PO Available in Doc</option>
                  <option value="PO Not in Doc">PO Not in Doc (Missing)</option>
                  <option value="PO Not Found">PO Not Found (in ERP)</option>
                </select>
              </div>

              {/* 4. GRN AVAILABILITY */}
              {!isTwoWayCabinet && (
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                    GRN Availability
                  </label>
                  <select
                    value={grnFilter}
                    onChange={(e) => setGrnFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                  >
                    <option value="All">All GRN States</option>
                    <option value="Present">GRN Available</option>
                    <option value="GRN Not Found">GRN Not Found</option>
                  </select>
                </div>
              )}

              {/* 5. CABINET SCOPE */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                  Cabinet
                </label>
                <select
                  value={selectedCabinet}
                  onChange={(e) => setSelectedCabinet(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                >
                  <option value="All">All Cabinets</option>
                  {availableCabinets.map(c => (
                    <option key={c.id || c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>

            </div>

            {/* Date Pickers in Filter Drawer (Exact Application UI) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-slate-200/60">
              <SidebarDatePicker
                label="FROM DATE"
                value={fromDate}
                onChange={(val) => {
                  if (val && val > todayStr) return;
                  if (val && toDate && val > toDate) {
                    setToDate(val);
                  }
                  setFromDate(val);
                }}
                maxDate={toDate && toDate < todayStr ? toDate : todayStr}
              />

              <SidebarDatePicker
                label="TO DATE"
                value={toDate}
                onChange={(val) => {
                  if (val && val > todayStr) return;
                  if (val && fromDate && val < fromDate) {
                    setFromDate(val);
                  }
                  setToDate(val);
                }}
                minDate={fromDate || undefined}
                maxDate={todayStr}
              />
            </div>
          </div>
        )}

        {/* Active Filter Chips Bar */}
        {activeFilterList.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Active Filters:
            </span>
            {activeFilterList.map(item => (
              <span
                key={item.key}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold"
              >
                <span>{item.label}</span>
                <button
                  type="button"
                  onClick={item.onClear}
                  className="hover:text-blue-900 cursor-pointer p-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 ml-1 cursor-pointer"
            >
              Clear All
            </button>
          </div>
        )}

        {/* ─── The 3-Way Matching Data Table ─────────────────────────────────── */}
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200/90 text-slate-500 font-bold text-[11px]">
                <th className="py-3 px-3">Document Name</th>
                <th className="py-3 px-3">Cabinet</th>
                <th className="py-3 px-3">Vendor Name</th>
                <th className="py-3 px-3 max-w-[130px]">Invoice #</th>
                <th className="py-3 px-3">Amount</th>
                <th className="py-3 px-3">Matching Status</th>
                <th className="py-3 px-3">Created At</th>
                <th className="py-3 px-3 text-center">Matching Details</th>
                <th className="py-3 px-3 text-center">Validation</th>
                <th className="py-3 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <RefreshCw size={24} className="animate-spin text-blue-500 mx-auto mb-2" />
                    <span className="text-xs font-bold">Loading 3-way matching records...</span>
                  </td>
                </tr>
              ) : paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <FileText size={28} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-sm font-bold text-slate-600">No matching documents found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {activeFilterList.length > 0 ? 'Try adjusting your filters or search query.' : 'No invoices matched in this cabinet yet.'}
                    </p>
                    {activeFilterList.length > 0 && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="mt-3 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order, idx) => {
                  const ms = order.matching_status || 'Not Initiated';
                  const msLower = ms.toLowerCase();
                  const isSuccess = msLower === 'matched' || msLower === 'success';
                  const isPartial = msLower === 'partial match';
                  const isMismatch = msLower === 'mismatch' || msLower === 'mismatched';
                  const isPoNotFound = msLower === 'po not found';
                  const isPoNotInDoc = msLower === 'po not in doc';
                  const isGrnNotFound = msLower === 'grn not found';

                  let statusBadgeBg = 'bg-slate-400';
                  if (isSuccess) statusBadgeBg = 'bg-[#00a887]';
                  else if (isPartial) statusBadgeBg = 'bg-[#f59e0b]';
                  else if (isMismatch) statusBadgeBg = 'bg-[#ff6452]';
                  else if (isPoNotFound) statusBadgeBg = 'bg-[#ff6452]';
                  else if (isPoNotInDoc) statusBadgeBg = 'bg-[#f97316]';
                  else if (isGrnNotFound) statusBadgeBg = 'bg-[#ff6452]';

                  const createdAt = order.created_at ? (formatDate(order.created_at) + ' ' + formatTime(order.created_at)) : '—';
                  const hasPo = Boolean(order.po_number && order.po_number !== 'null' && order.po_number !== '—' && order.po_number !== 'Missing');
                  const hasGrn = Boolean(order.grn_number && order.grn_number !== 'null' && order.grn_number !== '—' && order.grn_number !== 'Missing');

                  return (
                    <tr key={order.document_id || idx} className="hover:bg-slate-50/70 transition-colors border-b border-slate-100">

                      {/* Document Name */}
                      <td className="py-3 px-3 font-semibold text-slate-800 text-[12px] truncate max-w-[170px]" title={order.document_name}>
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText size={15} className="text-blue-500 shrink-0" />
                          <span className="truncate">{order.document_name}</span>
                        </div>
                      </td>

                      {/* Cabinet & Matching Mode */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80">
                            <Archive size={10} className="text-blue-600 shrink-0" />
                            <span className="truncate max-w-[90px]">{order.cabinet_name || 'General'}</span>
                          </span>
                          {(order.matching_mode === '2way' || order.is_two_way) ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200/80 shrink-0">
                              2-Way
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200/80 shrink-0">
                              3-Way
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Vendor Name */}
                      <td className="py-3 px-3 text-slate-700 font-medium truncate max-w-[130px]" title={order.vendor_name}>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Building2 size={13} className="text-slate-400 shrink-0" />
                          <span className="truncate">{order.vendor_name || '—'}</span>
                        </div>
                      </td>

                      {/* Invoice Number */}
                      <td className="py-3 px-3 text-slate-700 font-mono text-[11px] max-w-[125px] truncate" title={order.invoice_number}>
                        <span className="truncate block max-w-[125px]">{order.invoice_number || '—'}</span>
                      </td>

                      {/* Invoice Amount */}
                      <td className="py-3 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        {formatCurrency(order.invoice_amount)}
                      </td>

                      {/* Matching Status */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center justify-center min-w-[75px] text-center px-2 py-0.5 rounded text-[10px] font-bold text-white shadow-2xs ${statusBadgeBg}`}>
                          {ms}
                        </span>
                      </td>

                      {/* Created At */}
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap text-[11px]">
                        {createdAt}
                      </td>

                      {/* Matching Details: [👁 View Match] */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {(order.matching_mode === '2way' || order.is_two_way) ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/documents/${order.document_id}/2way-match`, { state: { fromMatchingHub: true, fromCabinet: selectedCabinet } })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
                            title="Open 2-Way Match Reconciliation"
                          >
                            <Eye size={12} className="text-indigo-600" />
                            <span>View Match</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigate(`/documents/${order.document_id}/3way-match`, { state: { fromMatchingHub: true, fromCabinet: selectedCabinet } })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
                            title="Open 3-Way Match Reconciliation"
                          >
                            <Eye size={12} className="text-blue-600" />
                            <span>View Match</span>
                          </button>
                        )}
                      </td>

                      {/* Validation Result: [👁 View Invoice] */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(`/documents/${order.document_id}`, { state: { fromMatchingHub: true, fromCabinet: selectedCabinet } })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/90 rounded-md text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
                        >
                          <Eye size={12} className="text-slate-500" />
                          <span>View Invoice</span>
                        </button>
                      </td>

                      {/* Action: Download */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center">
                          {downloadedDocIds.has(order.document_id) ? (
                            <div className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-[#ecfdf5] text-[#10b981] border border-[#a7f3d0]/60 shadow-2xs animate-in fade-in zoom-in-75 duration-200" title="Downloaded!">
                              <Check size={16} className="stroke-[2.5]" />
                            </div>
                          ) : (
                            <button
                              type="button"
                              title="Download Document"
                              onClick={() => handleDownloadDoc(order.document_id, order.document_name)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                              <Download size={14} />
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ─── Pagination Controls ────────────────────────────────────────── */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            Showing <span className="font-bold text-slate-700">{filteredOrders.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}</span> to{' '}
            <span className="font-bold text-slate-700">{Math.min(currentPage * pageSize, filteredOrders.length)}</span> of{' '}
            <span className="font-bold text-slate-700">{filteredOrders.length}</span> invoices
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 mr-2">
              <span className="text-[11px]">Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronLeft size={14} />
            </button>

            <span className="px-2 font-bold text-slate-700">
              {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}
