import React, { useEffect } from 'react';
import { 
  X, CheckCircle2, XCircle, AlertCircle, AlertTriangle, Info,
  FileText, Send, Database, GitCompare, ExternalLink, Code2, Server, Clock, Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

export default function OutgoingPushDetailModal({ isOpen, onClose, record }) {
  const navigate = useNavigate();
  const [copied, setCopied] = React.useState(false);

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

  const isPosted = record.push_status === 'Posted to SAP' || record.push_status === 'Already in SAP';
  const isFailed = record.push_status === 'Push Failed';
  const isReady = record.push_status === 'Ready to Push';
  const isException = record.push_status === 'Exception';
  const isBlocked = record.push_status?.startsWith('Blocked');
  const isErpPending = record.push_status === 'ERP Pending Approval';
  const isQueue = record.push_status === 'Posting Queue';
  const isNotInitiated = !isPosted && !isFailed && !isReady && !isException && !isBlocked && !isErpPending && !isQueue;

  const statusTheme = (() => {
    if (isPosted)      return { card: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-800', http: '201 Created', banner: 'bg-emerald-50 border-emerald-200 text-emerald-800', icon: <CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> };
    if (isReady)       return { card: 'bg-blue-50 border-blue-200', text: 'text-blue-700', badge: 'bg-blue-100 text-blue-800', http: 'Ready for Push', banner: 'bg-blue-50 border-blue-200 text-blue-800', icon: <Info size={16} className="text-blue-600 shrink-0" /> };
    if (isFailed)      return { card: 'bg-rose-50 border-rose-200', text: 'text-rose-700', badge: 'bg-rose-100 text-rose-800', http: '500 Error', banner: 'bg-rose-50 border-rose-200 text-rose-800', icon: <XCircle size={16} className="text-rose-600 shrink-0" /> };
    if (isException)   return { card: 'bg-orange-50 border-orange-200', text: 'text-orange-700', badge: 'bg-orange-100 text-orange-800', http: 'Exception', banner: 'bg-orange-50 border-orange-200 text-orange-800', icon: <AlertTriangle size={16} className="text-orange-500 shrink-0" /> };
    if (isBlocked)     return { card: 'bg-amber-50 border-amber-200', text: 'text-amber-700', badge: 'bg-amber-100 text-amber-800', http: 'Blocked', banner: 'bg-amber-50 border-amber-200 text-amber-800', icon: <AlertCircle size={16} className="text-amber-600 shrink-0" /> };
    if (isErpPending)  return { card: 'bg-violet-50 border-violet-200', text: 'text-violet-700', badge: 'bg-violet-100 text-violet-800', http: 'Awaiting Approval', banner: 'bg-violet-50 border-violet-200 text-violet-800', icon: <Clock size={16} className="text-violet-600 shrink-0" /> };
    if (isQueue)       return { card: 'bg-sky-50 border-sky-200', text: 'text-sky-700', badge: 'bg-sky-100 text-sky-800', http: 'Queued', banner: 'bg-sky-50 border-sky-200 text-sky-800', icon: <Clock size={16} className="text-sky-600 shrink-0" /> };
    return             { card: 'bg-slate-100 border-slate-200', text: 'text-slate-600', badge: 'bg-slate-200 text-slate-700', http: 'Not Started', banner: 'bg-slate-50 border-slate-200 text-slate-700', icon: <Clock size={16} className="text-slate-500 shrink-0" /> };
  })();

  const samplePayload = {
    DocType: "dDocument_Items",
    CardCode: record.vendor_name ? `V-${String(record.vendor_name).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}` : "V-UNKNOWN",
    DocDate: record.invoice_date || "2026-08-20",
    DocDueDate: record.invoice_date || "2026-08-20",
    NumAtCard: record.invoice_number || "INV-001",
    Comments: `Scanify AI auto-posting for Document #${record.document_id}`,
    DocTotal: Number(record.invoice_amount || 0),
    DocumentLines: [
      {
        LineNum: 0,
        ItemCode: "ITEM-GEN-01",
        ItemDescription: record.document_name || "Invoice Line Item",
        Quantity: 1,
        Price: Number(record.invoice_amount || 0),
        LineTotal: Number(record.invoice_amount || 0)
      }
    ]
  };

  const copyPayload = () => {
    navigator.clipboard.writeText(JSON.stringify(samplePayload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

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
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 shrink-0">
                <Send size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">
                    Outgoing Push Audit — {record.invoice_number || record.document_name || 'Document'}
                  </h3>
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${statusTheme.card} ${statusTheme.text}`}>
                    {record.push_status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Vendor: <span className="font-semibold text-slate-700">{record.vendor_name}</span> | Cabinet: <span className="font-semibold text-slate-700">{record.cabinet_name}</span> | Endpoint: <span className="font-mono text-slate-700 font-semibold">{record.service_layer_endpoint}</span>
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
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Invoice Amount</span>
                <div className="text-base font-black text-slate-900 mt-0.5 truncate">
                  ₹{Number(record.invoice_amount || 0).toLocaleString()}
                </div>
                <span className="text-[10px] text-slate-400">Total Billed Payload</span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">SAP AP DocEntry</span>
                <div className="text-base font-black text-slate-900 font-mono mt-0.5 truncate">
                  {record.erp_doc_entry !== '—' ? record.erp_doc_entry : 'Not Generated'}
                </div>
                <span className="text-[10px] text-slate-400">SAP Primary Key</span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">SAP AP DocNum</span>
                <div className="text-base font-black text-slate-900 font-mono mt-0.5 truncate">
                  {record.erp_doc_num !== '—' ? record.erp_doc_num : '—'}
                </div>
                <span className="text-[10px] text-slate-400">SAP Document Number</span>
              </div>

              <div className={`border rounded-xl p-2.5 flex flex-col justify-between ${statusTheme.card}`}>
                <div>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${statusTheme.text}`}>
                    ERP Push Status
                  </span>
                  <div className="mt-0.5">
                    <span className={`inline-block text-[9px] font-extrabold px-1.5 py-0.2 rounded-full uppercase tracking-wider ${statusTheme.badge}`}>
                      {statusTheme.http}
                    </span>
                  </div>
                </div>
                <div className={`text-base font-black mt-1 ${statusTheme.text}`}>
                  {record.push_status}
                </div>
              </div>
            </div>

            {/* Verdict Message Banner */}
            <div className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold ${statusTheme.banner}`}>
              {statusTheme.icon}
              <span className="leading-tight">
                {record.response_message}
              </span>
            </div>
          </div>

          {/* Scrollable Payload Inspector Section */}
          <div className="px-6 py-3 flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <div className="flex items-center gap-2">
                <Code2 size={15} className="text-slate-500" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  SAP Service Layer Request Payload (POST {record.service_layer_endpoint})
                </h4>
              </div>
              <button
                type="button"
                onClick={copyPayload}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 px-2 py-0.5 rounded border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copied ? <Check size={12} className="text-emerald-600" /> : <FileText size={12} />}
                <span>{copied ? 'Copied' : 'Copy JSON'}</span>
              </button>
            </div>

            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-y-auto p-3 bg-slate-900 text-slate-200 font-mono text-[11px] shadow-inner">
              <pre>{JSON.stringify(samplePayload, null, 2)}</pre>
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
