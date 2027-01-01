import React, { useEffect } from 'react';
import { 
  X, CheckCircle2, XCircle, AlertCircle, AlertTriangle, 
  FileText, PackageCheck, ExternalLink, Calendar, Building, DollarSign, GitCompare, Truck, Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

export default function GrnDifferenceDetailModal({ isOpen, onClose, record }) {
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !record) return null;

  const lineItems = Array.isArray(record.line_items) ? record.line_items : [];
  const grnReceivedAmount = Number(record.grn_amount || 0);
  const netVariance = Number(record.net_variance_amount || 0);
  const priceTol = Number(record.price_tolerance_pct ?? 5);
  const qtyTol = Number(record.quantity_tolerance_pct ?? 5);
  const amtTol = Number(record.amount_tolerance_pct ?? priceTol);

  const isGrnNotFound = record.variance_status === 'GRN Not Found' || !record.grn_number || record.grn_number === '—' || record.grn_number === 'Not in Invoice';
  const isQtyDiscrepancy = Boolean(record.variance_status?.includes('Shortage') || record.variance_status?.includes('Excess') || record.variance_status?.includes('Quantity') || Number(record.shortage_count || 0) > 0 || Number(record.excess_count || 0) > 0);
  const isRateDiscrepancy = Boolean(record.variance_status?.includes('Rate') || Number(record.rate_discrepancy_count || 0) > 0);
  const isUnderTolerance = !isGrnNotFound && !isQtyDiscrepancy && !isRateDiscrepancy && (record.variance_status === 'Partially Matched' || record.variance_status === 'Within Tolerance' || Boolean(record.is_within_tolerance));
  const isExactMatch = !isGrnNotFound && !isQtyDiscrepancy && !isRateDiscrepancy && !isUnderTolerance && (record.variance_status === 'Zero Variance' || netVariance === 0);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 md:p-8 overflow-hidden">
        <motion.div 
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[82vh] overflow-hidden flex flex-col my-auto"
        >
          {/* Top Header (Fixed) */}
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                <Truck size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">
                    GRN Difference Audit — {record.invoice_number}
                  </h3>
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    isGrnNotFound
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : isQtyDiscrepancy
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : isRateDiscrepancy
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : (isExactMatch || isUnderTolerance)
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}>
                    {isGrnNotFound ? 'GRN NOT FOUND' : record.variance_status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Vendor: <span className="font-semibold text-slate-700">{record.vendor_name}</span> | GRN #: <span className="font-semibold text-slate-700">{record.grn_number}</span> | Cabinet: <span className="font-semibold text-slate-700">{record.cabinet_name}</span>
                </p>
              </div>
            </div>

            <button 
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Fixed Top Summary Section (Cards & Verdict Message) */}
          <div className="px-6 pt-3.5 pb-3 space-y-2.5 bg-white border-b border-slate-100 shrink-0">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Invoice Amount</span>
                <div className="text-base font-black text-slate-900 mt-0.5">
                  ₹{Number(record.invoice_amount || 0).toLocaleString()}
                </div>
                <span className="text-[10px] text-slate-400">Total Billed</span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">GRN Received Amount</span>
                <div className="text-base font-black text-slate-900 mt-0.5">
                  ₹{Number(record.grn_amount || 0).toLocaleString()}
                </div>
                <span className="text-[10px] text-slate-400">Total Delivered</span>
              </div>

              <div className={`border rounded-xl p-2.5 flex flex-col justify-between ${
                isGrnNotFound
                  ? 'bg-blue-50 border-blue-200'
                  : isQtyDiscrepancy
                  ? 'bg-amber-50 border-amber-200'
                  : isRateDiscrepancy
                  ? 'bg-rose-50 border-rose-200'
                  : (isExactMatch || isUnderTolerance)
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-rose-50 border-rose-200'
              }`}>
                <div>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${
                    isGrnNotFound
                      ? 'text-blue-700'
                      : isQtyDiscrepancy
                      ? 'text-amber-700'
                      : isRateDiscrepancy
                      ? 'text-rose-700'
                      : (isExactMatch || isUnderTolerance)
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}>
                    Net Difference
                  </span>
                  <div className="mt-0.5">
                    <span className={`inline-block text-[9px] font-extrabold px-1.5 py-0.2 rounded-full uppercase tracking-wider ${
                      isGrnNotFound
                        ? 'bg-blue-100 text-blue-800'
                        : isQtyDiscrepancy
                        ? 'bg-amber-100 text-amber-800'
                        : isRateDiscrepancy
                        ? 'bg-rose-100 text-rose-800'
                        : (isExactMatch || isUnderTolerance)
                        ? 'bg-emerald-100 text-emerald-800' 
                        : 'bg-rose-100 text-rose-800'
                    }`}>
                      {isGrnNotFound ? 'GRN Not Found' : isQtyDiscrepancy ? 'Shortage / Excess' : isRateDiscrepancy ? 'Rate Discrepancy' : isUnderTolerance ? 'Partially Matched' : 'Zero Variance'}
                    </span>
                  </div>
                </div>
                <div className={`text-base font-black mt-1 ${
                  isGrnNotFound
                    ? 'text-blue-700'
                    : isQtyDiscrepancy
                    ? 'text-amber-700'
                    : isRateDiscrepancy
                    ? 'text-rose-700'
                    : (isExactMatch || isUnderTolerance)
                    ? 'text-emerald-700'
                    : 'text-rose-700'
                }`}>
                  {netVariance > 0 ? `+₹${netVariance.toLocaleString()}` : `₹${netVariance.toLocaleString()}`}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Cabinet Tolerances
                </span>
                <div className="space-y-0.5 text-[11px] text-slate-700">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Price:</span>
                    <span className="font-bold text-slate-900">±{priceTol}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Qty:</span>
                    <span className="font-bold text-slate-900">±{qtyTol}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Amount:</span>
                    <span className="font-bold text-slate-900">±{amtTol}%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tolerance Verdict Message Banner */}
            <div className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
              isGrnNotFound
                ? 'bg-blue-50 border-blue-200 text-blue-800'
                : isQtyDiscrepancy
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : isRateDiscrepancy
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : (isExactMatch || isUnderTolerance)
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {isGrnNotFound ? (
                <Info size={15} className="text-blue-600 shrink-0" />
              ) : isQtyDiscrepancy ? (
                <AlertCircle size={15} className="text-amber-600 shrink-0" />
              ) : isRateDiscrepancy ? (
                <AlertTriangle size={15} className="text-rose-600 shrink-0" />
              ) : (isExactMatch || isUnderTolerance) ? (
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle size={15} className="text-rose-600 shrink-0" />
              )}
              <span className="leading-tight">
                {isGrnNotFound
                  ? 'GRN not found in SAP or not provided on invoice. Net variance cannot be calculated against physical receipts.'
                  : isQtyDiscrepancy
                  ? 'Delivery discrepancy detected between invoice and Goods Receipt Note (GRN).'
                  : isRateDiscrepancy
                  ? 'Unit rate discrepancy detected between invoice and Goods Receipt Note.'
                  : isUnderTolerance
                  ? 'Difference is within allowable cabinet tolerance limits (Partially Matched).'
                  : 'Difference is ₹0 (100% exact match within tolerance).'}
              </span>
            </div>
          </div>

          {/* Scrollable Line Items Table Section (Only this table scrolls!) */}
          <div className="px-6 py-3 flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Line-by-Line GRN Discrepancy Breakdown ({lineItems.length} lines)
              </h4>
              <div className="flex items-center gap-3 text-[11px]">
                <span>Shortages: <strong className="text-rose-600">{Number(record.shortage_count || 0)}</strong></span>
                <span>Excess: <strong className="text-amber-600">{Number(record.excess_count || 0)}</strong></span>
                <span>Rate Diff: <strong className="text-indigo-600">{Number(record.rate_discrepancy_count || 0)}</strong></span>
              </div>
            </div>

            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-y-auto shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100/95 backdrop-blur-xs sticky top-0 z-10 text-slate-700 font-bold border-b border-slate-200 shadow-3xs">
                  <tr>
                    <th className="py-2 px-3 w-10 text-center">#</th>
                    <th className="py-2 px-3">Item Description</th>
                    <th className="py-2 px-3 text-right">Inv Qty</th>
                    <th className="py-2 px-3 text-right">GRN Qty</th>
                    <th className="py-2 px-3 text-right">Qty Diff</th>
                    <th className="py-2 px-3 text-right">Inv Rate (₹)</th>
                    <th className="py-2 px-3 text-right">GRN Rate (₹)</th>
                    <th className="py-2 px-3 text-right">Rate Diff %</th>
                    <th className="py-2 px-3 text-right">Variance (₹)</th>
                    <th className="py-2 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lineItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No line items found for this record.
                      </td>
                    </tr>
                  ) : (
                    lineItems.map((line, idx) => {
                      const hasRateDiff = Number(line.rate_diff || 0) !== 0;
                      const hasQtyDiff = Number(line.qty_diff || 0) !== 0;

                      return (
                        <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 text-center text-slate-400 font-semibold">{line.line_num || idx + 1}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{line.product}</td>
                          <td className="py-2.5 px-3 text-right font-medium text-slate-600">
                            {line.invoiced_qty}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-slate-600">
                            {line.grn_qty}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-bold ${
                            Number(line.qty_diff || 0) > 0 ? 'text-amber-600' : Number(line.qty_diff || 0) < 0 ? 'text-rose-600' : 'text-slate-400'
                          }`}>
                            {Number(line.qty_diff || 0) > 0 ? `+${line.qty_diff}` : `${line.qty_diff || 0}`}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-medium ${hasRateDiff ? 'text-rose-600 font-bold' : 'text-slate-600'}`}>
                            ₹{Number(line.invoiced_rate || 0).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-slate-600">
                            ₹{Number(line.grn_rate || 0).toLocaleString()}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-bold ${
                            Number(line.rate_diff_pct || 0) > 0 ? 'text-rose-600' : Number(line.rate_diff_pct || 0) < 0 ? 'text-emerald-600' : 'text-slate-400'
                          }`}>
                            {Number(line.rate_diff_pct || 0) > 0 ? `+${line.rate_diff_pct}%` : `${Number(line.rate_diff_pct || 0)}%`}
                          </td>
                          <td className={`py-2.5 px-3 text-right font-black ${
                            Number(line.line_variance || 0) > 0 ? 'text-rose-600' : Number(line.line_variance || 0) < 0 ? 'text-emerald-600' : 'text-slate-600'
                          }`}>
                            {Number(line.line_variance || 0) > 0 ? `+₹${Number(line.line_variance || 0).toLocaleString()}` : `₹${Number(line.line_variance || 0).toLocaleString()}`}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span className={`inline-block text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                              line.line_status === 'Zero Variance' || line.line_status?.includes('Within')
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : line.line_status?.includes('Shortage') || line.line_status?.includes('Excess') || line.line_status?.includes('Quantity')
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : line.line_status?.includes('GRN Not Found')
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                              {line.line_status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Modal Footer (Fixed) */}
          <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs shrink-0">
            <span className="text-slate-500 font-medium">
              Document ID: <strong className="text-slate-700">{record.document_id}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/documents/${record.document_id}/3way-match`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary-300 bg-primary-50 hover:bg-primary-100 text-primary-700 font-bold transition-colors cursor-pointer"
                title="Open 3-Way Matching Verification Screen"
              >
                <GitCompare size={13} />
                <span>3-Way Matching Screen</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/documents/${record.document_id}`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold transition-colors cursor-pointer"
              >
                <span>View Full Invoice</span>
                <ExternalLink size={13} />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
