import React, { useEffect } from 'react';
import { 
  X, CheckCircle2, XCircle, AlertCircle, AlertTriangle, Info,
  FileText, Download, Database, GitCompare, ExternalLink, Activity, Server, Clock, Layers
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

export default function IncomingPullDetailModal({ isOpen, onClose, record }) {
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

  const isCompleted = record.sync_status === 'Completed';

  // Friendly label map for SAP entity types
  const entityLabel = {
    PurchaseDeliveryNotes: 'Goods Receipt Note (GRN)',
    PurchaseOrders: 'Purchase Order (PO)',
    PurchaseInvoices: 'Purchase Invoice',
    BusinessPartners: 'Vendor / Business Partner',
  };
  const friendlyEntity = entityLabel[record.service_layer_resource] || record.entity_type || 'SAP Document';

  const diagnosticSteps = [
    {
      title: 'Connection to SAP B1',
      status: 'Connected',
      desc: 'Successfully established a secure connection to the SAP B1 system.',
      success: true
    },
    {
      title: `SAP Data Lookup — ${friendlyEntity}`,
      status: isCompleted ? 'Found' : 'Not Found in SAP',
      desc: isCompleted
        ? `Successfully retrieved the record for reference "${record.reference_number || 'N/A'}" from SAP.`
        : `No matching record was found in SAP for reference "${record.reference_number || 'N/A'}". This document may not have been created in SAP yet, or the reference number may not match.`,
      success: isCompleted,
      danger: !isCompleted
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
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isCompleted ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-rose-50 border-rose-200 text-rose-500'
              }`}>
                <Download size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">
                    {friendlyEntity} — {record.vendor_name || 'Unknown Vendor'}
                  </h3>
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    isCompleted
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : record.sync_status === 'Unlinked / Missing PO'
                      ? 'bg-orange-50 text-orange-700 border-orange-200'
                      : record.sync_status === 'Pending GRN / Not Linked'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}>
                    {isCompleted
                      ? 'Found in SAP'
                      : record.sync_status === 'Unlinked / Missing PO'
                      ? 'PO Not Found in SAP'
                      : record.sync_status === 'Pending GRN / Not Linked'
                      ? 'GRN Not Found in SAP'
                      : record.sync_status === 'Not in SAP'
                      ? 'Not Found in SAP'
                      : record.sync_status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Document Type: <span className="font-semibold text-slate-700">{friendlyEntity}</span> | Reference: <span className="font-semibold text-slate-700 font-mono">{record.reference_number && record.reference_number !== 'Unlinked' ? record.reference_number : 'Not yet assigned in SAP'}</span> | Vendor: <span className="font-semibold text-slate-700">{record.vendor_name}</span>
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
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Document Type</span>
                <div className="text-sm font-black text-slate-900 mt-0.5 leading-tight">
                  {friendlyEntity}
                </div>
                <span className="text-[10px] text-slate-400">SAP Document Category</span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Records Found</span>
                <div className="text-base font-black text-slate-900 font-mono mt-0.5 truncate">
                  {record.records_fetched || 0} Records
                </div>
                <span className="text-[10px] text-slate-400">Returned from SAP</span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Response Time</span>
                <div className="text-base font-black text-slate-900 font-mono mt-0.5 truncate">
                  {record.latency_ms || 120} ms
                </div>
                <span className="text-[10px] text-slate-400">SAP Lookup Duration</span>
              </div>

              <div className={`border rounded-xl p-2.5 flex flex-col justify-between ${
                isCompleted
                  ? 'bg-emerald-50 border-emerald-200'
                  : record.sync_status === 'Unlinked / Missing PO' || record.sync_status === 'Pending GRN / Not Linked'
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-rose-50 border-rose-200'
              }`}>
                <div>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${
                    isCompleted ? 'text-emerald-700'
                    : record.sync_status === 'Unlinked / Missing PO' || record.sync_status === 'Pending GRN / Not Linked'
                    ? 'text-amber-700'
                    : 'text-rose-700'
                  }`}>
                    SAP Match Status
                  </span>
                  <div className="mt-0.5">
                    <span className={`inline-block text-[9px] font-extrabold px-1.5 py-0.2 rounded-full uppercase tracking-wider ${
                      isCompleted ? 'bg-emerald-100 text-emerald-800'
                      : record.sync_status === 'Unlinked / Missing PO' || record.sync_status === 'Pending GRN / Not Linked'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                    }`}>
                      {isCompleted ? 'Matched' : 'Not Matched'}
                    </span>
                  </div>
                </div>
                <div className={`text-sm font-black mt-1 leading-tight ${
                  isCompleted ? 'text-emerald-700'
                  : record.sync_status === 'Unlinked / Missing PO' || record.sync_status === 'Pending GRN / Not Linked'
                  ? 'text-amber-700'
                  : 'text-rose-700'
                }`}>
                  {isCompleted
                    ? 'Found in SAP'
                    : record.sync_status === 'Unlinked / Missing PO'
                    ? 'PO Not Found'
                    : record.sync_status === 'Pending GRN / Not Linked'
                    ? 'GRN Not Found'
                    : 'Not Found in SAP'}
                </div>
              </div>
            </div>

            {/* Verdict Message Banner */}
            <div className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
              isCompleted
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {isCompleted ? (
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              ) : (
                <XCircle size={16} className="text-rose-600 shrink-0" />
              )}
              <span className="leading-tight">
                {isCompleted
                ? `${friendlyEntity} data was successfully retrieved from SAP for vendor ${record.vendor_name}.`
                : `The ${friendlyEntity} for vendor ${record.vendor_name} was not found in SAP. Please verify that this document has been created in SAP and the reference number is correct.`}
              </span>
            </div>
          </div>

          {/* Scrollable Diagnostic Timeline Section */}
          <div className="px-6 py-3 flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Pull Audit Steps ({diagnosticSteps.length} Steps)
              </h4>
              <span className="text-[11px] text-slate-400">
                SAP Entity: {friendlyEntity}
              </span>
            </div>

            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-y-auto p-3 space-y-2.5 bg-slate-50/50 shadow-2xs">
              {diagnosticSteps.map((s, idx) => (
                <div key={idx} className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-3xs flex items-start gap-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    s.success
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}>
                    {s.success ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="text-xs font-black text-slate-900 font-mono">
                        {s.title}
                      </h5>
                      <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        s.success 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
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
              Document Reference: <strong className="text-slate-700">{record.reference_number && record.reference_number !== 'Unlinked' ? record.reference_number : (record.invoice_number || '—')}</strong>
            </span>
            <div className="flex items-center gap-2">
              {record.document_id && (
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
