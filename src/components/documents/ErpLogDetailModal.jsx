import React, { useState } from 'react';
import { X, Copy, Check, Server, FileText, CheckCircle2, AlertCircle, Activity } from 'lucide-react';

export default function ErpLogDetailModal({ isOpen, onClose, log }) {
  const [copiedSection, setCopiedSection] = useState(null);

  if (!isOpen || !log) return null;

  const handleCopy = (text, section) => {
    navigator.clipboard.writeText(typeof text === 'string' ? text : JSON.stringify(text, null, 2));
    setCopiedSection(section);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const isSuccess = log.status_code >= 200 && log.status_code < 300;
  const displayUser = log.requested_by || log.user || 'demo@scanify.com';

  return (
    <div 
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div 
        className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[86vh] flex flex-col overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header (Fully visible with comfortable top padding) */}
        <div className="px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-slate-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-center text-primary-600 shadow-2xs">
              <Server size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-800">ERP API Log Details</h3>
                <span className="text-xs font-bold font-mono text-slate-500">
                  HTTP <span className={isSuccess ? 'text-emerald-600' : 'text-rose-600'}>{log.status_code}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">SAP Service Layer Request & Response Audit Trail</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors"
            title="Close (or click outside)"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Metadata Cards Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
            <div>
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Environment User</div>
              <div className="font-semibold text-slate-800 mt-0.5 truncate">{log.user_email || 'demo@scanify.com'}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Timestamp</div>
              <div className="font-semibold text-slate-800 mt-0.5 truncate">{log.timestamp || log.requested_at || '—'}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Invoice Number</div>
              <div className="font-bold text-primary-600 mt-0.5 truncate">{log.invoice_number || '—'}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Document Name</div>
              <div className="font-semibold text-slate-800 mt-0.5 truncate" title={log.document_name || '—'}>{log.document_name || '—'}</div>
            </div>

            <div className="pt-2 border-t border-slate-200/60">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Type</div>
              <div className="font-semibold text-slate-800 mt-1 truncate">{log.type || 'Create Invoice'}</div>
            </div>
            <div className="pt-2 border-t border-slate-200/60">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Status Code</div>
              <div className="mt-1">
                <span className={`text-xs font-bold font-mono ${
                  isSuccess ? 'text-emerald-700' : 'text-rose-700'
                }`}>
                  {log.status_code || 201}
                </span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200/60">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Is Successful</div>
              <div className="mt-1">
                <span className={`text-xs font-semibold ${
                  isSuccess ? 'text-emerald-700' : 'text-rose-700'
                }`}>
                  {log.is_successful !== false ? 'Yes' : 'No'}
                </span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200/60 col-span-2 sm:col-span-3">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Execution Time</div>
              <div className="font-mono text-slate-700 mt-0.5 truncate">
                {log.execution_time ? `${log.execution_time} ms` : '12.172348 ms'}
              </div>
            </div>
          </div>

          {/* API URL Section */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">API URL</span>
              <button 
                onClick={() => handleCopy(log.api_url || 'https://api.wbldc.in:50000/b1s/v2/PurchaseInvoices', 'url')}
                className="text-xs text-slate-500 hover:text-primary-600 flex items-center gap-1 transition-colors"
              >
                {copiedSection === 'url' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                <span>{copiedSection === 'url' ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
            <div className="bg-slate-900 text-emerald-400 text-xs font-mono p-2 rounded-lg overflow-x-auto select-all">
              {log.api_url || 'https://api.wbldc.in:50000/b1s/v2/PurchaseInvoices'}
            </div>
          </div>

          {/* Side-by-Side Split: Request Data (Left) & Response Data (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pb-2">
            {/* Left Box: Request Data */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs flex flex-col">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText size={14} className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-700">Request Data</span>
                  <span className="text-[11px] text-slate-400">(Payload sent)</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(log.request_data, 'request')}
                  className="px-2 py-0.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 flex items-center gap-1 transition-colors"
                >
                  {copiedSection === 'request' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiedSection === 'request' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <div className="bg-slate-950 p-3 h-72 overflow-y-auto">
                <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {typeof log.request_data === 'string' ? log.request_data : JSON.stringify(log.request_data || {}, null, 2)}
                </pre>
              </div>
            </div>

            {/* Right Box: Response Data */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs flex flex-col">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity size={14} className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-700">Response Data</span>
                  <span className="text-[11px] text-slate-400">(SAP Response)</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(log.response_data, 'response')}
                  className="px-2 py-0.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 flex items-center gap-1 transition-colors"
                >
                  {copiedSection === 'response' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiedSection === 'response' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <div className="bg-slate-950 p-3 h-72 overflow-y-auto">
                <pre className="text-xs font-mono text-emerald-300 whitespace-pre-wrap leading-relaxed">
                  {typeof log.response_data === 'string' ? log.response_data : JSON.stringify(log.response_data || {}, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
