import React, { useEffect } from 'react';
import { 
  X, CheckCircle2, XCircle, AlertCircle, AlertTriangle,
  FileText, ShieldCheck, Database, GitCompare,
  ArrowRight, ExternalLink, Calendar, Building, Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

export default function SapVerificationLogModal({ isOpen, onClose, record }) {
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

  const isPo = record.type === 'PO' || !!record.extracted_po_number;
  const isGrn = record.type === 'GRN' || !!record.extracted_grn_number;
  const is3Way = record.type === '3WAY' || !!record.matching_status;

  const rawStatus = (record.matching_status || record.po_status || record.grn_status || 'Unknown').toString();
  const isDeleted = record.is_deleted || rawStatus === 'Removed';
  const isMatched = rawStatus === 'Matched';
  const isMismatched = rawStatus === 'Mismatched' || rawStatus === 'Mismatch';
  
  const extractedNum = record.extracted_po_number || record.extracted_grn_number || record.po_number || record.grn_number || '—';
  const sapNum = record.sap_po_number || record.sap_grn_number || (isMatched ? 'Matched in SAP' : '—');
  const hasValidSapDoc = Boolean(sapNum && sapNum !== '—' && !sapNum.toLowerCase().includes('not'));

  const isAvailable = !isDeleted && !isMismatched && !rawStatus.toLowerCase().includes('not') && (isMatched || hasValidSapDoc);
  
  const displayStatus = isDeleted 
    ? 'Removed' 
    : isAvailable 
    ? (isMatched ? 'Matched' : 'Available in SAP') 
    : isMismatched 
    ? 'Mismatched' 
    : 'Not in SAP';

  const isMissing = displayStatus === 'Not in SAP';

  const causeMessage = record.matching_message || record.validation_remarks ||
    (isAvailable 
      ? 'Record confirmed and verified in SAP B1 live database.'
      : isDeleted
      ? 'Document was moved to trash or marked as removed.'
      : isMismatched
      ? 'Reconciliation variance exceeded tolerance between Invoice, PO, and GRN line items.'
      : (extractedNum && extractedNum !== '—' 
          ? `Reference #${extractedNum} could not be located in SAP B1 database.` 
          : 'No PO or GRN reference extracted on document; record not found in SAP B1.'));

  const steps = [
    {
      title: 'Document OCR Extraction',
      status: 'Completed',
      desc: extractedNum !== '—' 
        ? `Extracted reference #${extractedNum} from invoice OCR payload.` 
        : 'Document OCR processed. No reference number detected on invoice.',
      success: true
    },
    {
      title: 'Cabinet ERP Policy Check',
      status: 'Active',
      desc: `Cabinet "${record.cabinet_name || 'General'}" has SAP B1 integration policy enabled.`,
      success: true
    },
    {
      title: is3Way ? 'SAP B1 3-Way Reconciliation' : 'SAP B1 Database Lookup',
      status: isAvailable ? 'Matched' : isMismatched ? 'Tolerance Failed' : 'Not in SAP',
      desc: causeMessage,
      success: isAvailable,
      warning: isMismatched,
      danger: isMissing
    },
    {
      title: 'Verification Status Outcome',
      status: displayStatus,
      desc: isAvailable 
        ? 'Verified in SAP B1. Ready for ERP settlement and 3-way reconciliation.'
        : isMismatched
        ? 'Marked as Mismatched. Line-item discrepancies detected; requires manual review.'
        : isDeleted
        ? 'Document removed from active verification queue.'
        : 'Marked as Not in SAP. Please check SAP B1 or upload missing purchase order/GRN.',
      success: isAvailable,
      warning: isMismatched,
      danger: isMissing
    }
  ];

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 md:p-8 overflow-hidden font-sans"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          onClick={e => e.stopPropagation()}
          className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[82vh] overflow-hidden flex flex-col my-auto"
        >
          {/* Top Header (Fixed) */}
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                <ShieldCheck size={20} strokeWidth={2.2} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">
                    SAP Verification Log — {record.invoice_number || record.document_name || 'Document'}
                  </h3>
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    isAvailable
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isMismatched
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : isDeleted
                      ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}>
                    {displayStatus}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Vendor: <span className="font-semibold text-slate-700">{record.vendor_name || 'General'}</span> | Cabinet: <span className="font-semibold text-slate-700">{record.cabinet_name || 'General'}</span> | File: <span className="font-semibold text-slate-700">{record.document_name || '—'}</span>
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

          {/* Fixed Top Summary Section (4 Cards + Verdict Banner) */}
          <div className="px-6 pt-3.5 pb-3 space-y-2.5 bg-white border-b border-slate-100 shrink-0">
            {/* 4 Box Cards Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Invoice Number</span>
                <div className="text-base font-black text-slate-900 mt-0.5 truncate">
                  {record.invoice_number || '—'}
                </div>
                <span className="text-[10px] text-slate-400">Document Reference</span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Cabinet</span>
                <div className="text-base font-black text-slate-900 mt-0.5 truncate">
                  {record.cabinet_name || 'General'}
                </div>
                <span className="text-[10px] text-slate-400">ERP Policy Active</span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {isGrn ? 'Extracted GRN #' : 'Extracted PO #'}
                </span>
                <div className="text-base font-black text-slate-900 font-mono mt-0.5 truncate">
                  {extractedNum}
                </div>
                <span className="text-[10px] text-slate-400">From Invoice OCR</span>
              </div>

              <div className={`border rounded-xl p-2.5 flex flex-col justify-between ${
                isAvailable
                  ? 'bg-emerald-50 border-emerald-200'
                  : isMismatched
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-rose-50 border-rose-200'
              }`}>
                <div>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${
                    isAvailable ? 'text-emerald-700' : isMismatched ? 'text-amber-700' : 'text-rose-700'
                  }`}>
                    {isGrn ? 'SAP GRN Record' : isPo ? 'SAP PO Record' : 'SAP Status'}
                  </span>
                  <div className="mt-0.5">
                    <span className={`inline-block text-[9px] font-extrabold px-1.5 py-0.2 rounded-full uppercase tracking-wider ${
                      isAvailable
                        ? 'bg-emerald-100 text-emerald-800'
                        : isMismatched
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}>
                      {displayStatus}
                    </span>
                  </div>
                </div>
                <div className={`text-base font-black font-mono mt-1 truncate ${
                  isAvailable ? 'text-emerald-700' : isMismatched ? 'text-amber-700' : 'text-rose-700'
                }`}>
                  {sapNum !== '—' ? sapNum : 'Not in SAP'}
                </div>
              </div>
            </div>

            {/* Verdict Message Banner */}
            <div className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
              isAvailable 
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                : isMismatched
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {isAvailable ? (
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              ) : isMismatched ? (
                <AlertCircle size={16} className="text-amber-600 shrink-0" />
              ) : (
                <XCircle size={16} className="text-rose-600 shrink-0" />
              )}
              <span className="leading-tight">
                {causeMessage}
              </span>
            </div>
          </div>

          {/* Scrollable Step-by-Step Verification Audit Section */}
          <div className="px-6 py-3 flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Step-by-Step Verification Audit ({steps.length} Steps)
              </h4>
              <span className="text-[11px] text-slate-400">
                SAP B1 Live Query Trail
              </span>
            </div>

            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-y-auto p-3 space-y-2.5 bg-slate-50/50 shadow-2xs">
              {steps.map((s, idx) => (
                <div key={idx} className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-3xs flex items-start gap-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    s.success
                      ? 'bg-emerald-100 text-emerald-700'
                      : s.danger
                      ? 'bg-rose-100 text-rose-700'
                      : s.warning
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}>
                    {s.success ? (
                      <CheckCircle2 size={14} />
                    ) : s.danger ? (
                      <XCircle size={14} />
                    ) : s.warning ? (
                      <AlertCircle size={14} />
                    ) : (
                      <span className="text-[10px] font-bold">{idx + 1}</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="text-xs font-black text-slate-900">
                        {s.title}
                      </h5>
                      <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        s.success 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : s.danger
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : s.warning
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        {s.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                      {s.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Modal Footer (Fixed) */}
          <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs shrink-0">
            <span className="text-slate-500 font-medium">
              Vendor: <strong className="text-slate-700">{record.vendor_name || 'General'}</strong>
              {record.document_id && (
                <span className="ml-3 text-slate-400">Doc ID: <strong className="text-slate-600">{record.document_id}</strong></span>
              )}
            </span>

            <div className="flex items-center gap-2">
              {record.document_id && (
                <>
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
                </>
              )}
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
