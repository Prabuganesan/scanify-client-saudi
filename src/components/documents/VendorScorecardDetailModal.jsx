import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, CheckCircle2, AlertTriangle, XCircle, FileText, 
  ExternalLink, GitCompare, Award, DollarSign
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function VendorScorecardDetailModal({ isOpen, onClose, vendor }) {
  const navigate = useNavigate();

  if (!isOpen || !vendor) return null;

  const invoices = vendor.invoices || [];

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs font-sans"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.15 }}
          onClick={e => e.stopPropagation()}
          className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden font-sans"
        >
          {/* Top Header (Fixed) */}
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary-50 border border-primary-200 flex items-center justify-center text-primary-600 shrink-0">
                <Award size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Vendor Scorecard — {vendor.vendor_name}
                  </h3>
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    vendor.auto_match_rate >= 80
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : vendor.auto_match_rate >= 50
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}>
                    {vendor.auto_match_rate}% Auto-Match
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Audited Invoices: <span className="font-semibold text-slate-700">{vendor.total_invoices}</span> · Total Spend: <span className="font-semibold text-slate-700">₹{Number(vendor.total_spend || 0).toLocaleString()}</span>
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

          {/* Simple Metrics Summary (4 Cards) */}
          <div className="px-6 py-3.5 bg-white border-b border-slate-100 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Invoices</span>
                <div className="text-base font-bold text-slate-900 mt-0.5">
                  {vendor.total_invoices}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Billed Spend</span>
                <div className="text-base font-bold text-slate-900 mt-0.5 truncate">
                  ₹{Number(vendor.total_spend || 0).toLocaleString()}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Clean Matches</span>
                <div className="text-base font-bold text-emerald-600 mt-0.5">
                  {vendor.exact_match_count}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Invoices with Issues</span>
                <div className={`text-base font-bold mt-0.5 ${vendor.discrepancy_count > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {vendor.discrepancy_count}
                </div>
              </div>
            </div>
          </div>

          {/* Scrollable Invoices Section */}
          <div className="px-6 py-4 flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Audited Invoices ({invoices.length})
              </h4>
            </div>

            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 font-bold text-[11px] text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">INVOICE NUMBER</th>
                    <th className="py-2.5 px-3">DATE</th>
                    <th className="py-2.5 px-3 text-right">AMOUNT</th>
                    <th className="py-2.5 px-3 text-center">MATCH STATUS</th>
                    <th className="py-2.5 px-3 text-center">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="py-8 text-center text-slate-400">
                        No invoice records available for this vendor.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.document_id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2 px-3 font-mono font-medium text-slate-900">{inv.invoice_number}</td>
                        <td className="py-2 px-3 text-slate-600">{inv.invoice_date}</td>
                        <td className="py-2 px-3 text-right font-medium text-slate-800">₹{Number(inv.invoice_amount || 0).toLocaleString()}</td>
                        <td className="py-2 px-3 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-bold ${
                            inv.match_category === 'EXACT_MATCH'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : inv.match_category === 'PRICE_MISMATCH'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : inv.match_category === 'QTY_MISMATCH'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}>
                            {inv.matching_status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => {
                                onClose();
                                navigate(`/documents/${inv.document_id}/3way-match`);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-primary-700 bg-primary-50 hover:bg-primary-100 rounded border border-primary-200 text-xs font-semibold transition-colors cursor-pointer"
                              title="Open 3-Way Match Verification"
                            >
                              <GitCompare size={12} />
                              <span>Match</span>
                            </button>
                            <button
                              onClick={() => {
                                onClose();
                                navigate(`/documents/${inv.document_id}`);
                              }}
                              className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                              title="View Document"
                            >
                              <ExternalLink size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Modal Footer (Fixed) */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs shrink-0">
            <span className="text-slate-500 font-medium">
              Vendor Master: <strong className="text-slate-700">{vendor.vendor_name}</strong>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
