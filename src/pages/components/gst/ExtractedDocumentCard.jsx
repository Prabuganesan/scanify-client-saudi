import React, { useState } from 'react';
import { 
  FileText, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Copy, 
  Check, 
  Calendar, 
  MapPin, 
  DollarSign, 
  Hash, 
  Layers, 
  ArrowRightLeft,
  ExternalLink,
  ShieldCheck,
  Building,
  CreditCard
} from 'lucide-react';

export default function ExtractedDocumentCard({ 
  doc, 
  comparison, 
  gstData, 
  onCopy, 
  copiedId 
}) {
  const [activeTab, setActiveTab] = useState('overview');

  if (!doc) {
    return (
      <div className="bg-slate-50/70 rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center flex flex-col items-center justify-center min-h-[450px]">
        <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shadow-sm mb-4">
          <FileText className="text-slate-400" size={32} />
        </div>
        <h4 className="text-sm font-bold text-slate-800">No Document Selected</h4>
        <p className="text-xs text-slate-500 max-w-sm mt-1">
          Select an invoice from the list to view its extracted data alongside live GST Gateway verification.
        </p>
      </div>
    );
  }

  const isNameMatch = comparison?.isNameMatch;
  const isFullMatch = comparison?.isFullMatch;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col transition-all">
      {/* Header Banner - Matching visual weight of TCS GST portal card */}
      <div className="p-6 border-b border-slate-100 bg-gradient-to-br from-slate-900 via-slate-850 to-emerald-950 text-white relative">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1 min-w-0">
            {/* Top Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Extracted Document
              </span>

              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 text-slate-200 border border-white/10">
                {doc.cabinet_name || 'Cabinet'}
              </span>

              {isFullMatch ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle2 size={11} /> Match Verified
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                  <AlertTriangle size={11} /> Attention Needed
                </span>
              )}
            </div>

            {/* Vendor Name */}
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight truncate" title={doc.vendor_name}>
              {doc.vendor_name || 'Unknown Vendor'}
            </h3>

            {/* Document / Invoice ID */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
              <span className="font-semibold text-slate-100 flex items-center gap-1">
                <Hash size={12} className="text-emerald-400" />
                {doc.invoice_number || 'N/A'}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-slate-300">
                <Calendar size={12} className="text-emerald-400" />
                {doc.invoice_date || 'N/A'}
              </span>
              <span>•</span>
              <span className="text-emerald-400 font-bold font-mono">
                {doc.total_amount || 'N/A'}
              </span>
            </div>

            {/* Extracted GSTIN with Copy */}
            <div className="flex items-center gap-2 pt-1">
              <span className="font-mono text-xs text-emerald-400 font-semibold tracking-wider bg-slate-800/80 px-2 py-0.5 rounded-lg border border-slate-700">
                {doc.vendor_gstin}
              </span>
              <button
                type="button"
                onClick={() => onCopy && onCopy(doc.vendor_gstin, doc.id)}
                className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                title="Copy Extracted GSTIN"
              >
                {copiedId === doc.id ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              </button>
            </div>
          </div>

          {/* Document File Pill */}
          <div className="self-start text-right">
            <span className="text-[10px] font-medium text-slate-400 block">Source File</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-mono text-slate-200 border border-white/10 max-w-[160px] truncate" title={doc.document_name}>
              <FileText size={11} className="text-emerald-400 shrink-0" />
              <span className="truncate">{doc.document_name}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-slate-100 bg-slate-50/70 px-4 text-xs font-semibold">
        {[
          { id: 'overview', label: 'Extracted Overview', icon: FileText },
          { id: 'reconciliation', label: 'Portal Comparison', icon: ArrowRightLeft },
          { id: 'fields', label: 'All Fields', icon: Layers },
        ].map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`py-3 px-3.5 border-b-2 font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === t.id
                ? 'border-emerald-600 text-emerald-700 bg-white font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <t.icon size={13} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: Extracted Overview */}
      {activeTab === 'overview' && (
        <div className="p-6 space-y-5">
          {/* Financial Breakdown Grid */}
          <div>
            <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <DollarSign size={13} className="text-emerald-600" />
              Financial &amp; Tax Summary
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Total Amount</span>
                <span className="text-sm font-black font-mono text-slate-900 mt-0.5 block truncate">
                  {doc.total_amount || 'N/A'}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Taxable Value</span>
                <span className="text-xs font-bold font-mono text-slate-700 mt-0.5 block truncate">
                  {doc.taxable_amount || '—'}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Taxes (CGST + SGST)</span>
                <span className="text-xs font-bold font-mono text-emerald-700 mt-0.5 block truncate">
                  {doc.cgst_amount && doc.sgst_amount ? `${doc.cgst_amount} + ${doc.sgst_amount}` : (doc.igst_amount || '—')}
                </span>
              </div>
            </div>
          </div>

          {/* Vendor Details Section */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Building size={13} className="text-emerald-600" />
              Extracted Vendor Details
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-1">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Vendor Name on Invoice</span>
                <span className="font-bold text-slate-900 block leading-snug">
                  {doc.vendor_name || '—'}
                </span>
                <div className="flex items-center gap-1 pt-1">
                  {isNameMatch ? (
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded flex items-center gap-1">
                      <CheckCircle2 size={10} /> Matches GST Portal
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded flex items-center gap-1">
                      <AlertTriangle size={10} /> Differs from Legal Entity
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-1">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Extracted GSTIN</span>
                <span className="font-mono font-bold text-slate-900 block text-xs">
                  {doc.vendor_gstin}
                </span>
                <div className="flex items-center gap-1 pt-1">
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded flex items-center gap-1 ${
                    comparison?.isActive ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50'
                  }`}>
                    {comparison?.isActive ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                    {comparison?.gstStatus || 'Checking...'}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-2 bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-1">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block flex items-center gap-1">
                  <MapPin size={11} /> Extracted Vendor Address
                </span>
                <p className="text-slate-800 font-medium leading-relaxed">
                  {doc.vendor_address || 'No physical address extracted from document.'}
                </p>
                {doc.vendor_state && (
                  <span className="inline-block text-[10px] font-bold text-slate-600 bg-slate-200/60 px-2 py-0.5 rounded mt-1">
                    State: {doc.vendor_state}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Document Ingestion & AI Status */}
          <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-3.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
              <div>
                <span className="font-bold text-slate-900">AI Extraction Status:</span>{' '}
                <span className="font-medium text-emerald-800">{doc.ai_status || 'Completed'}</span>
              </div>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Cabinet: <span className="font-bold text-slate-700">{doc.cabinet_name}</span>
            </span>
          </div>
        </div>
      )}

      {/* Tab 2: Field Comparison with TCS GST Portal */}
      {activeTab === 'reconciliation' && (
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Extracted Data vs Live GST Portal
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Direct comparison between document OCR extraction and live government portal records.
              </p>
            </div>
            {isFullMatch ? (
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                <CheckCircle2 size={13} className="text-emerald-600" />
                100% Match
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                <AlertTriangle size={13} className="text-amber-600" />
                Attention Required
              </span>
            )}
          </div>

          {/* Comparison Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 text-xs">
            <div className="grid grid-cols-12 bg-slate-50/80 p-2.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <div className="col-span-3">Field</div>
              <div className="col-span-4">Extracted from Invoice</div>
              <div className="col-span-4">Live GST Portal Record</div>
              <div className="col-span-1 text-center">Status</div>
            </div>

            {/* Vendor Name */}
            <div className="grid grid-cols-12 p-3 items-center">
              <div className="col-span-3 font-semibold text-slate-700">Vendor Name</div>
              <div className="col-span-4 font-bold text-slate-900 break-words pr-2">
                {doc.vendor_name}
              </div>
              <div className="col-span-4 font-bold text-slate-900 break-words pr-2">
                {comparison?.gstLegalName || 'Fetching...'}
              </div>
              <div className="col-span-1 flex justify-center">
                {isNameMatch ? (
                  <CheckCircle2 size={16} className="text-emerald-600" title="Name Matches" />
                ) : (
                  <AlertTriangle size={16} className="text-amber-500" title="Name Discrepancy" />
                )}
              </div>
            </div>

            {/* GSTIN & Registration Status */}
            <div className="grid grid-cols-12 p-3 items-center">
              <div className="col-span-3 font-semibold text-slate-700">GSTIN Status</div>
              <div className="col-span-4 font-mono font-bold text-slate-800">
                {doc.vendor_gstin}
              </div>
              <div className="col-span-4">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  comparison?.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {comparison?.gstStatus || 'Checking...'}
                </span>
              </div>
              <div className="col-span-1 flex justify-center">
                {comparison?.isActive ? (
                  <CheckCircle2 size={16} className="text-emerald-600" />
                ) : (
                  <XCircle size={16} className="text-rose-600" />
                )}
              </div>
            </div>

            {/* Jurisdiction */}
            <div className="grid grid-cols-12 p-3 items-center">
              <div className="col-span-3 font-semibold text-slate-700">Jurisdiction</div>
              <div className="col-span-4 text-slate-700">
                {doc.vendor_state || doc.vendor_address || 'India'}
              </div>
              <div className="col-span-4 font-medium text-slate-800">
                {comparison?.stateJuri ? `${comparison.stateJuri} (${comparison.centreJuri})` : '—'}
              </div>
              <div className="col-span-1 flex justify-center">
                <CheckCircle2 size={16} className="text-emerald-600" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: All Extracted Raw Fields */}
      {activeTab === 'fields' && (
        <div className="p-6 space-y-3">
          <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            All Extracted Fields (Key / Value)
          </h4>
          <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 text-xs">
            {[
              { label: 'Invoice Number', value: doc.invoice_number },
              { label: 'Invoice Date', value: doc.invoice_date },
              { label: 'Total Amount', value: doc.total_amount },
              { label: 'Taxable Amount', value: doc.taxable_amount || '—' },
              { label: 'CGST Amount', value: doc.cgst_amount || '—' },
              { label: 'SGST Amount', value: doc.sgst_amount || '—' },
              { label: 'IGST Amount', value: doc.igst_amount || '—' },
              { label: 'Vendor Legal Name', value: doc.vendor_name },
              { label: 'Vendor Tax ID / GSTIN', value: doc.vendor_gstin },
              { label: 'Vendor Address', value: doc.vendor_address || '—' },
              { label: 'Vendor State', value: doc.vendor_state || '—' },
              { label: 'Document Name', value: doc.document_name },
              { label: 'Cabinet', value: doc.cabinet_name },
              { label: 'Due Date', value: doc.due_date || '—' },
              { label: 'PO Number', value: doc.po_number || '—' },
            ].map((f, i) => (
              <div key={i} className="grid grid-cols-12 p-2.5 items-center hover:bg-slate-50 transition-colors">
                <div className="col-span-4 font-semibold text-slate-600">{f.label}</div>
                <div className="col-span-8 font-mono text-slate-900 break-words font-medium">{f.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

