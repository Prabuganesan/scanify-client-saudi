import { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useParams, Link, useLocation } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, Eye, FileCheck2, FileText, Filter, Info, Layers, Package, RefreshCw, RotateCw, Maximize2, Sliders, X, ZoomIn, ZoomOut, Clock } from 'lucide-react';
import APIbridge from '../services/APIbridge';
import DocumentPreview from '../components/documents/DocumentPreview';
import Tooltip from '../components/common/Tooltip';
import {
  getCurrencyPrecision,
  getCurrencySymbol,
  hasStoredToleranceMismatch,
  resolveDisplayTolerances,
} from '../components/cabinet/erpMatchingUtils';
import MismatchResolutionModal from '../components/notifications/MismatchResolutionModal';

export default function ThreeWayMatching({ documentId, embedded = false }) {
  const params = useParams();
  const location = useLocation();
  const id = documentId || params.id;

  const [loading, setLoading] = useState(true);
  const [matchingData, setMatchingData] = useState(null);
  const [documentData, setDocumentData] = useState(null);
  const [error, setError] = useState('');
  const [mismatchOnly, setMismatchOnly] = useState(false);
  const [reRunning, setReRunning] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showDocPreview, setShowDocPreview] = useState(true);
  const [matchingViewStyle, setMatchingViewStyle] = useState('matrix'); // 'matrix' | 'cards'
  const [resolutionModalOpen, setResolutionModalOpen] = useState(false);
  const [activeNotification, setActiveNotification] = useState(null);

  const [cabinetData, setCabinetData] = useState(null);

  // Document Viewer Controls
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const handleRotate = () => {
    setRotation(prev => (prev + 90) % 360);
    const scrollContainer = document.getElementById('pdf-scroll-container');
    if (scrollContainer) {
      scrollContainer.scrollTop = 0;
      scrollContainer.scrollLeft = 0;
    }
  };

  const handleResetZoom = () => {
    setZoom(1);
    const scrollContainer = document.getElementById('pdf-scroll-container');
    if (scrollContainer) {
      scrollContainer.scrollTop = 0;
      scrollContainer.scrollLeft = 0;
    }
  };

  // Close modal with ESC, lock body scroll, and reset zoom & rotation on open/close
  useEffect(() => {
    if (!showModal) {
      setZoom(1);
      setRotation(0);
      return;
    }
    setZoom(1);
    setRotation(0);
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowModal(false);
        setZoom(1);
        setRotation(0);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      setZoom(1);
      setRotation(0);
    };
  }, [showModal]);

  // Reset zoom and rotation on document change
  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [id]);

  const loadData = async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const doc = await APIbridge.getDoc('Scanify Document', id);
      setDocumentData(doc);

      // Check current cabinet tolerance config to always reflect active settings
      let cab = null;
      const cabId = doc?.cabinet || doc?.cabinet_id;
      if (cabId) {
        try {
          cab = await APIbridge.getDoc('Scanify Cabinet', cabId);
          setCabinetData(cab);
        } catch (e) {}
      }

      let storedData = doc?.matching_data;
      if (typeof storedData === 'string') {
        try {
          storedData = JSON.parse(storedData);
        } catch (e) { }
      }

      const storedTol = storedData?.tolerances || {};
      const tolMismatch = Boolean(cab && hasStoredToleranceMismatch(storedTol, cab?.three_way_match_config));

      const storedErp = String(storedData?.erp_system || storedData?.header?.erp_system || '').toUpperCase();
      const currentErp = String(cab?.erp_system || '').toUpperCase();
      const erpMismatch = Boolean(cab && storedErp && currentErp && storedErp !== currentErp);

      if (!forceRefresh && storedData && typeof storedData === 'object' && storedData.header && !tolMismatch && !erpMismatch) {
        setMatchingData(storedData);
      } else {
        const matchRes = await APIbridge.performThreeWayMatch(id);
        setMatchingData(matchRes);
      }

      // Check for active mismatch notification for this document
      try {
        const notifRes = await APIbridge.getNotifications({ page: 1, limit: 1, search: id, category: 'mismatches' });
        if (notifRes?.notifications?.length > 0) {
          setActiveNotification(notifRes.notifications[0]);
        } else {
          setActiveNotification(null);
        }
      } catch (e) {}
    } catch (err) {
      console.error('Failed to load 3-Way Matching data', err);
      setError(err?.message || 'Failed to load matching data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, [id]);

  const handleReRunMatch = async () => {
    setReRunning(true);
    try {
      await loadData(true);
    } catch (err) {
      console.error('Re-run match error', err);
    } finally {
      setReRunning(false);
    }
  };

  const header = matchingData?.header || {};
  const status = matchingData?.matching_status || 'Not Initiated';
  const tolerances = matchingData?.tolerances || { priceTolPct: 0, amountTolPct: 0, quantityTolPct: 0 };

  const rawInvoiceLines = matchingData?.invoice_lines || [];
  const rawPoLines = matchingData?.po_lines || [];
  const rawGrnLines = matchingData?.grn_lines || [];
  const comparisons = matchingData?.comparisons || [];

  // Filter lines if Mismatch Only toggle is ON
  const filteredIndices = useMemo(() => {
    if (!mismatchOnly) return rawInvoiceLines.map((_, idx) => idx);
    return rawInvoiceLines
      .map((_, idx) => idx)
      .filter(idx => {
        const comp = comparisons[idx];
        return !comp || (!comp.is_matched && !comp.is_na && comp.status !== 'Not Applicable' && comp.status !== 'No Value');
      });
  }, [rawInvoiceLines, comparisons, mismatchOnly]);

  // Total Summary Row Calculations
  const invoiceTotals = useMemo(() => {
    const qty = rawInvoiceLines.reduce((acc, line) => acc + (line ? Number(line.quantity) || 0 : 0), 0);
    const amt = rawInvoiceLines.reduce((acc, line) => acc + (line ? Number(line.amount) || 0 : 0), 0);
    return { qty, amt };
  }, [rawInvoiceLines]);

  const poTotals = useMemo(() => {
    const qty = rawPoLines.reduce((acc, line) => acc + (line ? Number(line.quantity) || 0 : 0), 0);
    const amt = rawPoLines.reduce((acc, line) => acc + (line ? Number(line.amount) || 0 : 0), 0);
    return { qty, amt };
  }, [rawPoLines]);

  const grnTotals = useMemo(() => {
    const qty = rawGrnLines.reduce((acc, line) => acc + (line ? Number(line.quantity) || 0 : 0), 0);
    const amt = rawGrnLines.reduce((acc, line) => acc + (line ? Number(line.amount) || 0 : 0), 0);
    return { qty, amt };
  }, [rawGrnLines]);

  const activeCurrency = matchingData?.tolerances?.currency || 'INR';
  const formatCurrency = (val) => {
    const safeVal = (val === null || val === undefined || isNaN(val)) ? 0 : val;
    return new Intl.NumberFormat(activeCurrency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: activeCurrency,
    }).format(safeVal);
  };

  const getProductName = (inv, po, grn, idx) => {
    let extLine = null;
    try {
      const ext = typeof documentData?.extraction_data === 'string'
        ? JSON.parse(documentData.extraction_data)
        : (documentData?.extraction_data || {});
      const lines = ext.lineItems || ext.line_items || ext.items || [];
      if (idx !== undefined && lines[idx]) {
        extLine = lines[idx];
      }
    } catch (e) {}

    const isPureCode = (str) => {
      if (!str) return false;
      const s = String(str).trim();
      if (/^\d+$/.test(s)) return true;
      if (/^[A-Z0-9.\-_]{1,10}$/i.test(s) && !s.includes(' ')) return true;
      return false;
    };

    const candidates = [
      extLine?.description,
      extLine?.product_name,
      extLine?.item,
      inv?.description,
      po?.description,
      grn?.description,
      po?.product,
      grn?.product,
      inv?.product,
      extLine?.productCode,
      extLine?.itemCode,
      po?.item_code,
      grn?.item_code,
      inv?.item_code
    ].filter(Boolean);

    const descriptive = candidates.find(c => !isPureCode(c));
    return descriptive || candidates[0] || (idx !== undefined ? `Item ${idx + 1}` : 'Item');
  };

  const getItemCode = (inv, po, grn, idx) => {
    let extLine = null;
    try {
      const ext = typeof documentData?.extraction_data === 'string'
        ? JSON.parse(documentData.extraction_data)
        : (documentData?.extraction_data || {});
      const lines = ext.lineItems || ext.line_items || ext.items || [];
      if (idx !== undefined && lines[idx]) {
        extLine = lines[idx];
      }
    } catch (e) {}

    return extLine?.itemCode || extLine?.productCode || inv?.item_code || po?.item_code || grn?.item_code || (inv?.product && /^\d+$/.test(inv.product) ? inv.product : '');
  };

  const getStatusBadge = () => {
    if (status === 'Matched') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-sm">
          <CheckCircle2 size={14} className="text-emerald-600" />
          Matched
        </span>
      );
    }
    if (status === 'Mismatch') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-300 shadow-sm">
          <AlertTriangle size={14} className="text-rose-600" />
          Mismatch
        </span>
      );
    }
    if (status === 'Partial Match') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300 shadow-sm">
          <AlertTriangle size={14} className="text-amber-600" />
          Partial Match
        </span>
      );
    }
    if (status === 'PO Not Found' || status === 'GRN Not Found') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-300 shadow-sm">
          <AlertTriangle size={14} className="text-rose-600" />
          {status}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black bg-slate-100 text-slate-700 border border-slate-300 shadow-sm">
        <Info size={14} className="text-slate-500" />
        {status}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-slate-500">
        <div className="w-12 h-12 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin"></div>
        <p className="text-xs font-bold uppercase tracking-wider">Fetching 3-Way Match Validation Data...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* ── 1. Top Header & Breadcrumb (only when standalone) ── */}
      {!embedded ? (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div>
            <h2 className="text-base font-black text-slate-800">3-Way PO / Invoice / GRN Verification</h2>
            <p className="text-xs text-slate-500 font-medium">Reconciling line items and header totals against ERP records (SAP / Tally)</p>
          </div >

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setZoom(1);
                setRotation(0);
                setShowModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 transition-all shadow-sm cursor-pointer"
            >
              <Eye size={14} />
              View Document Preview
            </button>
            <Link
              to={location.state?.fromMatchingHub ? '/three-way-matching' : `/documents/${id}`}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-all"
            >
              <ArrowLeft size={14} />
              {location.state?.fromMatchingHub ? 'Back to Matching' : 'Back to Document'}
            </Link>
            <button
              onClick={handleReRunMatch}
              disabled={reRunning}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-all shadow-sm disabled:opacity-50"
            >
              <RefreshCw size={14} className={reRunning ? 'animate-spin' : ''} />
              {reRunning ? 'Matching...' : 'Re-run Match'}
            </button>
          </div>
        </div >
      ) : (
        <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
              <FileCheck2 size={20} className="text-indigo-600" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800">3-Way PO / Invoice / GRN Verification</h2>
              <p className="text-xs text-slate-500 font-medium">Reconciling line items and header totals against SAP Business One / Tally ERP records</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleReRunMatch}
              disabled={reRunning}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all shadow-sm disabled:opacity-50"
            >
              <RefreshCw size={14} className={reRunning ? 'animate-spin' : ''} />
              {reRunning ? 'Matching...' : 'Re-run 3-Way Match'}
            </button>
          </div>
        </div>
      )
      }

      {/* ── Mismatch & Discrepancy Notification Banner ── */}
      {status !== 'Matched' && status !== 'Not Initiated' && status !== 'Not Applicable' && status !== 'No Value' && (
        <div className={`p-4 rounded-2xl border transition-all ${
          activeNotification?.resolution_status === 'Resolved'
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
            : activeNotification?.resolution_status === 'In Progress'
            ? 'bg-blue-50/70 border-blue-200 text-blue-900'
            : 'bg-rose-50/70 border-rose-200 text-rose-900'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeNotification?.resolution_status === 'Resolved'
                  ? 'bg-emerald-100 text-emerald-700'
                  : activeNotification?.resolution_status === 'In Progress'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-rose-100 text-rose-700'
              }`}>
                {activeNotification?.resolution_status === 'Resolved' ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertTriangle size={18} />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black uppercase tracking-wider">
                    3-Way Matching Discrepancy Detected
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                    status === 'PO Not Found' || status === 'GRN Not Found'
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}>
                    {status}
                  </span>
                </div>
                <p className="text-xs text-slate-700 mt-1">
                  {activeNotification?.message || `Discrepancies identified during 3-way verification. Please review line items and totals against PO and GRN records.`}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 2. Header Summary KPI Cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Invoice No</p>
          <p className="text-sm font-bold text-slate-800 truncate mt-0.5">{header.invoice_number || 'N/A'}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Invoice Date</p>
          <p className="text-sm font-bold text-slate-800 truncate mt-0.5">{header.invoice_date || 'N/A'}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Amount</p>
          <p className="text-sm font-bold text-indigo-700 truncate mt-0.5">{formatCurrency(header.total_amount)}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">ERP PO No</p>
          <p className="text-sm font-bold text-slate-800 truncate mt-0.5">{header.po_number || 'N/A'}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Vendor</p>
          <p className="text-sm font-bold text-slate-800 truncate mt-0.5" title={header.vendor_name}>{header.vendor_name || 'N/A'}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Customer</p>
          <p className="text-sm font-bold text-slate-800 truncate mt-0.5" title={header.customer_name}>{header.customer_name || 'N/A'}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center items-start">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Matching Status</p>
          {getStatusBadge()}
        </div>
      </div>

      {/* Applied Cabinet Tolerances Info Bar */}
      {(() => {
        const { hasTolerances, toleranceType, currency: tolCurrency, effectiveTolerances } = resolveDisplayTolerances(
          cabinetData?.three_way_match_config,
          tolerances
        );
        const tolSymbol = getCurrencySymbol(tolCurrency).trim();
        const tolPrecision = getCurrencyPrecision(tolCurrency);
        const isFixed = toleranceType === 'fixed';

        return (
          <div className="bg-indigo-50/70 border border-indigo-100 p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-indigo-900">
            <div className="flex items-center gap-2 font-bold">
              <Sliders size={16} className="text-indigo-600" />
              <span>Cabinet Tolerance Thresholds ({isFixed ? `Fixed ${tolCurrency}` : 'Percentage'}):</span>
            </div>
            {hasTolerances ? (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-200 font-semibold">
                  Unit Price: <strong className="text-indigo-700">
                    {isFixed ? `±${tolSymbol}${Number(effectiveTolerances.priceTol || 0).toFixed(tolPrecision)}` : `±${effectiveTolerances.priceTolPct}%`}
                  </strong>
                </span>
                <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-200 font-semibold">
                  Line Total Amount: <strong className="text-indigo-700">
                    {isFixed ? `±${tolSymbol}${Number(effectiveTolerances.amountTol || 0).toFixed(tolPrecision)}` : `±${effectiveTolerances.amountTolPct}%`}
                  </strong>
                </span>
                <span className="bg-white px-2.5 py-1 rounded-lg border border-indigo-200 font-semibold">
                  Quantity: <strong className="text-indigo-700">
                    {isFixed ? `±${effectiveTolerances.quantityTol} Unit` : `±${effectiveTolerances.quantityTolPct}%`}
                  </strong>
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="bg-white text-slate-600 px-3 py-1 rounded-lg border border-indigo-200 font-semibold">
                  Disabled (Strict 0% Matching)
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {
        matchingData?.message && status !== 'Matched' && (
          <div className="bg-rose-50 border border-rose-200 p-4 rounded-xl flex gap-3 text-xs text-rose-800">
            <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-rose-900">Match Discrepancy Notice</p>
              <p className="mt-0.5 text-rose-700">{matchingData.message}</p>
            </div>
          </div>
        )
      }

      {/* ── 4. BOTTOM MAIN CENTERPIECE: 3-WAY MATCHING DETAILS MATRIX ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
        {/* Section Header & View Style Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-slate-900 text-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-xl border border-indigo-500/30">
              <Layers size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-wide">Matching Details & Comparison Matrix</h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Detailed side-by-side verification of Invoice, Purchase Order, and Goods Receipt Note
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700">
              <button
                onClick={() => setMatchingViewStyle('matrix')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${matchingViewStyle === 'matrix' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
              >
                📊 Unified Matrix
              </button>
              <button
                onClick={() => setMatchingViewStyle('cards')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${matchingViewStyle === 'cards' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
              >
                📑 3-Panel View
              </button>
            </div>

            {/* Mismatch Only Toggle */}
            <div className="flex items-center gap-2 bg-slate-800 px-3.5 py-1.5 rounded-xl border border-slate-700">
              <span className="text-xs font-bold text-slate-300">Mismatch Only</span>
              <button
                type="button"
                onClick={() => setMismatchOnly(!mismatchOnly)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${mismatchOnly ? 'bg-rose-500' : 'bg-slate-600'}`}
              >
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${mismatchOnly ? 'translate-x-4' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
        </div>

        {/* View Mode 1: Unified Matrix Table */}
        {matchingViewStyle === 'matrix' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[11px] font-black uppercase tracking-wider">
                  <th className="py-3 px-3 w-12 text-center border-r border-slate-800">#</th>
                  <th className="py-3 px-4 border-r border-slate-800 min-w-[220px]">Product / Description</th>
                  <th colSpan={3} className="py-3 px-3 text-center border-r border-slate-800 bg-blue-900/60 text-blue-200">
                    📄 Invoice Document
                  </th>
                  <th colSpan={3} className="py-3 px-3 text-center border-r border-slate-800 bg-indigo-900/60 text-indigo-200">
                    📦 ERP Purchase Order ({header.po_number || 'PO'})
                  </th>
                  <th colSpan={3} className="py-3 px-3 text-center border-r border-slate-800 bg-emerald-900/60 text-emerald-200">
                    ✅ ERP Goods Receipt (GRN)
                  </th>
                  <th className="py-3 px-3 text-center min-w-[140px]">Match Result</th>
                </tr>
                <tr className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-300">
                  <th className="py-2 px-3 border-r border-slate-200"></th>
                  <th className="py-2 px-4 border-r border-slate-200"></th>
                  {/* Invoice */}
                  <th className="py-2 px-3 text-right bg-blue-50/60">Qty</th>
                  <th className="py-2 px-3 text-right bg-blue-50/60">Unit Price</th>
                  <th className="py-2 px-3 text-right border-r border-slate-200 bg-blue-50/60">Line Amount</th>
                  {/* PO */}
                  <th className="py-2 px-3 text-right bg-indigo-50/60">Qty</th>
                  <th className="py-2 px-3 text-right bg-indigo-50/60">Unit Price</th>
                  <th className="py-2 px-3 text-right border-r border-slate-200 bg-indigo-50/60">Line Amount</th>
                  {/* GRN */}
                  <th className="py-2 px-3 text-right bg-emerald-50/60">Qty</th>
                  <th className="py-2 px-3 text-right bg-emerald-50/60">Unit Price</th>
                  <th className="py-2 px-3 text-right border-r border-slate-200 bg-emerald-50/60">Line Amount</th>
                  <th className="py-2 px-3 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-semibold text-slate-700">
                {filteredIndices.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-slate-400 font-bold">
                      {mismatchOnly ? 'No mismatched line items found.' : 'No matching line items available.'}
                    </td>
                  </tr>
                ) : (
                  filteredIndices.map(idx => {
                    const inv = rawInvoiceLines[idx] || {};
                    const po = rawPoLines[idx] || {};
                    const grn = rawGrnLines[idx] || {};
                    const comp = comparisons[idx] || {};
                    const isNa = Boolean(comp.is_na || comp.status === 'Not Applicable' || comp.status === 'No Value');
                    const isMatched = Boolean(comp.is_matched);
                    const isMismatch = !isMatched && !isNa;
                    const productName = getProductName(inv, po, grn, idx);
                    const itemCode = getItemCode(inv, po, grn, idx);
                    const showCode = itemCode && itemCode !== productName;

                    return (
                      <tr key={idx} className={isMismatch ? 'bg-rose-50/70 hover:bg-rose-100/50' : 'hover:bg-slate-50'}>
                        <td className="py-3.5 px-3 text-center border-r border-slate-200 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-3.5 px-4 border-r border-slate-200 font-bold text-slate-900 min-w-[220px]">
                          <div>
                            <span className="font-bold text-slate-900">{productName}</span>
                            {showCode && (
                              <div className="text-[10px] text-slate-400 font-mono font-medium mt-0.5">
                                Code: {itemCode}
                              </div>
                            )}
                          </div>
                        </td>
                        {/* Invoice Values */}
                        <td className={`py-3.5 px-3 text-right ${comp && !isNa && !comp.qty_matched ? 'text-rose-600 font-black bg-rose-100/50' : ''}`}>
                          {inv.quantity ?? '—'}
                        </td>
                        <td className={`py-3.5 px-3 text-right ${comp && !isNa && !comp.price_matched ? 'text-rose-600 font-black bg-rose-100/50' : ''}`}>
                          {formatCurrency(inv.price)}
                        </td>
                        <td className={`py-3.5 px-3 text-right border-r border-slate-200 ${comp && !isNa && !comp.amount_matched ? 'text-rose-600 font-black bg-rose-100/50' : 'text-slate-800'}`}>
                          {formatCurrency(inv.amount)}
                        </td>
                        {/* PO Values */}
                        <td className="py-3.5 px-3 text-right text-slate-800">{po.quantity ?? '—'}</td>
                        <td className="py-3.5 px-3 text-right text-slate-800">{formatCurrency(po.price)}</td>
                        <td className="py-3.5 px-3 text-right border-r border-slate-200 text-slate-800">{formatCurrency(po.amount)}</td>
                        {/* GRN Values */}
                        <td className="py-3.5 px-3 text-right text-slate-800">{grn.quantity ?? '—'}</td>
                        <td className="py-3.5 px-3 text-right text-slate-800">{formatCurrency(grn.price)}</td>
                        <td className="py-3.5 px-3 text-right border-r border-slate-200 text-slate-800">{formatCurrency(grn.amount)}</td>
                        {/* Match Result Status */}
                        <td className="py-3.5 px-3 text-center">
                          {isNa ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-600 border border-slate-300">
                              <Info size={12} className="text-slate-500" /> Not Applicable
                            </span>
                          ) : isMatched ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <CheckCircle2 size={12} className="text-emerald-600" /> Matched
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300" title={comp?.discrepancies?.join(', ')}>
                              <AlertTriangle size={12} className="text-rose-600" /> Mismatch
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {/* Table Totals Row */}
              <tfoot className="bg-slate-100 font-black text-slate-800 border-t-2 border-slate-300 text-xs">
                <tr>
                  <td colSpan={2} className="py-3.5 px-4 border-r border-slate-300 uppercase tracking-wider text-slate-600">Total Summary</td>
                  {/* Invoice Totals */}
                  <td className="py-3.5 px-3 text-right text-blue-900">{invoiceTotals.qty}</td>
                  <td className="py-3.5 px-3 text-right">—</td>
                  <td className="py-3.5 px-3 text-right border-r border-slate-300 text-blue-900">{formatCurrency(invoiceTotals.amt)}</td>
                  {/* PO Totals */}
                  <td className="py-3.5 px-3 text-right text-indigo-900">{poTotals.qty}</td>
                  <td className="py-3.5 px-3 text-right">—</td>
                  <td className="py-3.5 px-3 text-right border-r border-slate-300 text-indigo-900">{formatCurrency(poTotals.amt)}</td>
                  {/* GRN Totals */}
                  <td className="py-3.5 px-3 text-right text-emerald-900">{grnTotals.qty}</td>
                  <td className="py-3.5 px-3 text-right">—</td>
                  <td className="py-3.5 px-3 text-right border-r border-slate-300 text-emerald-900">{formatCurrency(grnTotals.amt)}</td>
                  <td className="py-3.5 px-3 text-center"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          /* View Mode 2: 3-Panel Card Layout */
          <div className="p-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Panel 1: Invoice Lines */}
              <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-white">
                <div className="bg-slate-100 p-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <FileText size={15} className="text-blue-600" />
                    Invoice Lines
                  </h3>
                  <span className="text-[11px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-md">
                    {rawInvoiceLines.length} Items
                  </span>
                </div>
                <div className="overflow-x-auto max-h-[450px]">
                  <table className="w-full text-xs text-left text-slate-700">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Product</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">Line Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {filteredIndices.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-400">
                            {mismatchOnly ? 'No mismatched line items found.' : 'No invoice lines extracted.'}
                          </td>
                        </tr>
                      ) : (
                        filteredIndices.map(idx => {
                          const item = rawInvoiceLines[idx];
                          const comp = comparisons[idx];
                          const isNa = Boolean(comp?.is_na || comp?.status === 'Not Applicable' || comp?.status === 'No Value');
                          const isError = comp && !comp.is_matched && !isNa;
                          return (
                            <tr key={idx} className={isError ? 'bg-rose-50/60' : 'hover:bg-slate-50'}>
                              <td className="py-2.5 px-3 font-semibold text-slate-800 truncate max-w-[140px]" title={getProductName(item, rawPoLines[idx], rawGrnLines[idx], idx)}>
                                {getProductName(item, rawPoLines[idx], rawGrnLines[idx], idx)}
                              </td>
                              <td className={`py-2.5 px-3 text-right ${comp && !isNa && !comp.qty_matched ? 'text-rose-600 font-bold' : ''}`}>
                                {item?.quantity ?? '—'}
                              </td>
                              <td className={`py-2.5 px-3 text-right ${comp && !isNa && !comp.price_matched ? 'text-rose-600 font-bold' : ''}`}>
                                {formatCurrency(item?.price)}
                              </td>
                              <td className={`py-2.5 px-3 text-right font-bold ${comp && !isNa && !comp.amount_matched ? 'text-rose-600' : 'text-slate-800'}`}>
                                {formatCurrency(item?.amount)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="bg-slate-50 p-3 border-t border-slate-200 mt-auto flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Total</span>
                  <div className="flex gap-4">
                    <span>Qty: {invoiceTotals.qty}</span>
                    <span>Amt: {formatCurrency(invoiceTotals.amt)}</span>
                  </div>
                </div>
              </div>

              {/* Panel 2: SAP PO Lines */}
              <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-white">
                <div className="bg-slate-100 p-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <Package size={15} className="text-indigo-600" />
                    PO Lines (SAP)
                  </h3>
                  <span className="text-[11px] font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-md">
                    {rawPoLines.length} Items
                  </span>
                </div>
                <div className="overflow-x-auto max-h-[450px]">
                  <table className="w-full text-xs text-left text-slate-700">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Product</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">Line Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {rawPoLines.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-400">
                            No PO lines retrieved from SAP.
                          </td>
                        </tr>
                      ) : (
                        filteredIndices.map(idx => {
                          const item = rawPoLines[idx];
                          const comp = comparisons[idx];
                          const isNa = Boolean(comp?.is_na || comp?.status === 'Not Applicable' || comp?.status === 'No Value');
                          const isError = comp && !comp.is_matched && !isNa;
                          if (!item) {
                            if (isNa) {
                              return (
                                <tr key={idx} className="text-slate-400">
                                  <td colSpan={4} className="py-2.5 px-3 text-center">Not Applicable</td>
                                </tr>
                              );
                            }
                            return (
                              <tr key={idx} className="bg-rose-50/60 text-rose-500 italic">
                                <td colSpan={4} className="py-2.5 px-3 text-center">Missing corresponding PO line</td>
                              </tr>
                            );
                          }
                          return (
                            <tr key={idx} className={isError ? 'bg-rose-50/60' : 'hover:bg-slate-50'}>
                              <td className="py-2.5 px-3 font-semibold text-slate-800 truncate max-w-[140px]" title={getProductName(rawInvoiceLines[idx], item, rawGrnLines[idx], idx)}>
                                {getProductName(rawInvoiceLines[idx], item, rawGrnLines[idx], idx)}
                              </td>
                              <td className="py-2.5 px-3 text-right">{item?.quantity ?? '—'}</td>
                              <td className="py-2.5 px-3 text-right">{formatCurrency(item?.price)}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-800">{formatCurrency(item?.amount)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="bg-slate-50 p-3 border-t border-slate-200 mt-auto flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Total</span>
                  <div className="flex gap-4">
                    <span>Qty: {poTotals.qty}</span>
                    <span>Amt: {formatCurrency(poTotals.amt)}</span>
                  </div>
                </div>
              </div>

              {/* Panel 3: SAP GRN Lines */}
              <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-white">
                <div className="bg-slate-100 p-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600" />
                    GRN Lines (SAP)
                  </h3>
                  <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md">
                    {rawGrnLines.length} Items
                  </span>
                </div>
                <div className="overflow-x-auto max-h-[450px]">
                  <table className="w-full text-xs text-left text-slate-700">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Product</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">Line Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {rawGrnLines.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-400">
                            No GRN lines retrieved from SAP.
                          </td>
                        </tr>
                      ) : (
                        filteredIndices.map(idx => {
                          const item = rawGrnLines[idx];
                          const comp = comparisons[idx];
                          const isNa = Boolean(comp?.is_na || comp?.status === 'Not Applicable' || comp?.status === 'No Value');
                          if (!item) {
                            if (isNa) {
                              return (
                                <tr key={idx} className="text-slate-400">
                                  <td colSpan={4} className="py-2.5 px-3 text-center">Not Applicable</td>
                                </tr>
                              );
                            }
                            return (
                              <tr key={idx} className="bg-amber-50/60 text-amber-600 italic">
                                <td colSpan={4} className="py-2.5 px-3 text-center">GRN Pending / Not Received</td>
                              </tr>
                            );
                          }
                          return (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-semibold text-slate-800 truncate max-w-[140px]" title={getProductName(rawInvoiceLines[idx], rawPoLines[idx], item, idx)}>
                                {getProductName(rawInvoiceLines[idx], rawPoLines[idx], item, idx)}
                              </td>
                              <td className="py-2.5 px-3 text-right">{item?.quantity ?? '—'}</td>
                              <td className="py-2.5 px-3 text-right">{formatCurrency(item?.price)}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-800">{formatCurrency(item?.amount)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="bg-slate-50 p-3 border-t border-slate-200 mt-auto flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Total</span>
                  <div className="flex gap-4">
                    <span>Qty: {grnTotals.qty}</span>
                    <span>Amt: {formatCurrency(grnTotals.amt)}</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}
      </div>

      {/* ── Fullscreen Document Modal (Portaled with z-[9999] so Sidebar & Header never obscure it) ── */}
      {showModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex flex-col p-4 sm:p-6"
          onClick={() => {
            setShowModal(false);
            setZoom(1);
            setRotation(0);
          }}
        >
          <div
            className="bg-slate-900 rounded-t-2xl px-6 py-4 flex items-center justify-between border-b border-slate-800 text-white shadow-xl w-full max-w-6xl mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl border border-indigo-500/30">
                <FileText size={20} />
              </div>
              <div>
                <h3 className="text-sm font-black truncate max-w-md">{documentData?.document_name || 'Invoice Document'}</h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Fullscreen Full Document Preview</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700">
                <Tooltip content="Zoom Out">
                  <button 
                    onClick={() => setZoom(prev => Math.max(prev - 0.25, 0.5))} 
                    className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors cursor-pointer" 
                    aria-label="Zoom Out"
                  >
                    <ZoomOut size={16} />
                  </button>
                </Tooltip>

                <Tooltip content="Reset to 100%">
                  <button 
                    onClick={handleResetZoom}
                    className="text-xs font-mono font-bold text-white px-2 py-0.5 rounded hover:bg-slate-700/60 transition-colors cursor-pointer"
                    aria-label="Reset to 100%"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                </Tooltip>

                <Tooltip content="Zoom In">
                  <button 
                    onClick={() => setZoom(prev => Math.min(prev + 0.25, 3))} 
                    className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors cursor-pointer" 
                    aria-label="Zoom In"
                  >
                    <ZoomIn size={16} />
                  </button>
                </Tooltip>

                <div className="w-px h-4 bg-slate-700 mx-1" />

                <Tooltip content="Reset Zoom (100%)">
                  <button 
                    onClick={handleResetZoom} 
                    className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors cursor-pointer" 
                    aria-label="Reset Zoom"
                  >
                    <Maximize2 size={16} />
                  </button>
                </Tooltip>

                <Tooltip content="Rotate Document (90°)">
                  <button 
                    onClick={handleRotate} 
                    className="p-1 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors cursor-pointer" 
                    aria-label="Rotate Document"
                  >
                    <RotateCw size={16} />
                  </button>
                </Tooltip>
              </div>

              <Tooltip content="Close Fullscreen (Esc)">
                <button
                  onClick={() => {
                    setShowModal(false);
                    setZoom(1);
                    setRotation(0);
                  }}
                  className="p-2.5 bg-slate-800 hover:bg-rose-600 text-white rounded-xl transition-colors cursor-pointer"
                  aria-label="Close Fullscreen"
                >
                  <X size={18} />
                </button>
              </Tooltip>
            </div>
          </div>
          <div
            className="flex-1 min-h-0 bg-slate-950 rounded-b-2xl overflow-hidden p-3 sm:p-5 flex flex-col items-center justify-center w-full max-w-6xl mx-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <DocumentPreview
              fileUrl={`/api/documents/${id}/download?inline=true`}
              title={documentData?.document_name || 'Invoice Document'}
              ext={documentData?.file_type?.toLowerCase() || documentData?.file_path?.split('.').pop()?.toLowerCase()}
              className="w-full h-full max-w-5xl"
              zoom={zoom}
              rotation={rotation}
            />
          </div>
        </div>,
        document.body
      )}

      {/* ── Mismatch Resolution Modal ── */}
      {activeNotification && (
        <MismatchResolutionModal
          isOpen={resolutionModalOpen}
          onClose={() => setResolutionModalOpen(false)}
          notification={activeNotification}
          onResolved={(updated) => {
            setActiveNotification(updated);
          }}
        />
      )}

    </div >
  );
}
