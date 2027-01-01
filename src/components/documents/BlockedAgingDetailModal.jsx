import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, AlertTriangle, AlertCircle, Clock, ExternalLink, 
  GitCompare, ShieldAlert, FileText
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function BlockedAgingDetailModal({ isOpen, onClose, record }) {
  const navigate = useNavigate();

  if (!isOpen || !record) return null;

  const isCritical = record.severity === 'Critical' || record.days_in_pipeline > 60;
  const isHigh = record.severity === 'High' || record.days_in_pipeline > 30;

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
          className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden font-sans"
        >
          {/* Top Header */}
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isCritical 
                  ? 'bg-rose-50 border-rose-200 text-rose-600'
                  : isHigh 
                  ? 'bg-amber-50 border-amber-200 text-amber-600'
                  : 'bg-blue-50 border-blue-200 text-blue-600'
              }`}>
                <ShieldAlert size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Blocked Invoice Details — {record.invoice_number || record.document_name}
                  </h3>
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    isCritical
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : isHigh
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    {record.aging_bucket}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Vendor: <span className="font-semibold text-slate-700">{record.vendor_name || '—'}</span> · Cabinet: <span className="font-semibold text-slate-700">{record.cabinet_name || 'General'}</span>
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

          {/* Simple Details Body */}
          <div className="p-6 space-y-4 bg-white">
            {/* 4 Essential Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Invoice Amount</span>
                <div className="text-base font-bold text-slate-900 mt-0.5 truncate">
                  ₹{Number(record.invoice_amount || 0).toLocaleString()}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Invoice Date</span>
                <div className="text-sm font-semibold text-slate-800 mt-1 truncate">
                  {record.invoice_date || '—'}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Days Pending</span>
                <div className={`text-base font-bold mt-0.5 ${record.days_in_pipeline > 30 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {record.days_in_pipeline} Days
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Status</span>
                <div className="text-sm font-semibold text-slate-800 mt-1 truncate">
                  {record.status || 'Pending'}
                </div>
              </div>
            </div>

            {/* Clear Blocking Reason Banner */}
            <div className={`p-4 rounded-xl border flex items-start gap-3 ${
              isCritical
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : isHigh
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}>
              <AlertCircle size={20} className={`shrink-0 mt-0.5 ${
                isCritical ? 'text-rose-600' : isHigh ? 'text-amber-600' : 'text-blue-600'
              }`} />
              <div className="flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">
                  Blocking Reason
                </span>
                <p className="text-sm font-semibold mt-0.5">
                  {record.bottleneck_reason}
                </p>
                <div className="text-xs text-slate-500 font-medium mt-2 pt-2 border-t border-slate-200/60 flex items-center gap-1.5">
                  <FileText size={13} className="text-slate-400" />
                  <span>File: <strong>{record.document_name}</strong></span>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 text-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/documents/${record.document_id}/3way-match`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary-300 bg-primary-50 hover:bg-primary-100 text-primary-700 font-bold transition-colors cursor-pointer"
            >
              <GitCompare size={14} />
              <span>Resolve in 3-Way Match</span>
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
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
