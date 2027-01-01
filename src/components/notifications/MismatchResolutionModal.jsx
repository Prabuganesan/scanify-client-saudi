import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, AlertTriangle, Clock, RefreshCw, FileText, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import APIbridge from '../../services/APIbridge';

const CORRECTIVE_ACTIONS = [
  'Vendor Issued Revised Invoice',
  'Vendor Issued Credit Note',
  'Purchase Order Price Amended in ERP',
  'Purchase Order Quantity Amended in ERP',
  'Tolerance Variance Exception Approved',
  'Warehouse Goods Receipt Note (GRN) Corrected',
  'Line Item Description / Code Re-mapped',
  'Manual Override Approved by Finance',
  'Other Action',
];

export default function MismatchResolutionModal({
  isOpen,
  onClose,
  notification,
  onSaved,
}) {
  const [status, setStatus] = useState('Pending');
  const [selectedAction, setSelectedAction] = useState(CORRECTIVE_ACTIONS[0]);
  const [customAction, setCustomAction] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showDiscrepancies, setShowDiscrepancies] = useState(true);

  useEffect(() => {
    if (notification) {
      setStatus(notification.resolution_status || 'Pending');
      const action = notification.corrective_action || '';
      if (CORRECTIVE_ACTIONS.includes(action)) {
        setSelectedAction(action);
        setCustomAction('');
      } else if (action) {
        setSelectedAction('Other Action');
        setCustomAction(action);
      } else {
        setSelectedAction(CORRECTIVE_ACTIONS[0]);
        setCustomAction('');
      }
      setNotes(notification.resolution_notes || '');
      setError('');
    }
  }, [notification]);

  if (!isOpen || !notification) return null;

  const metadata = notification.metadata || {};
  const discrepancies = metadata.discrepancies || [];
  const matchingType = metadata.matching_type || (notification.notification_type?.includes('2way') ? 'Two-Way Matching' : 'Three-Way Matching');
  const invoiceNum = metadata.invoice_number || notification.document_name || 'N/A';
  const vendorName = metadata.vendor_name || 'Vendor';
  const poNum = metadata.po_number || 'N/A';
  const grnNum = metadata.grn_number || 'N/A';
  const docDate = metadata.document_date || notification.created_at;

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const finalAction = selectedAction === 'Other Action' ? customAction.trim() : selectedAction;
      const payload = {
        resolution_status: status,
        corrective_action: finalAction || null,
        resolution_notes: notes.trim() || null,
      };

      const res = await APIbridge.updateNotificationResolution(notification.id, payload);
      if (onSaved) onSaved(res);
      onClose();
    } catch (err) {
      console.error('Failed to update resolution status', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to save resolution.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <AlertTriangle size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Update Mismatch Resolution
              </h2>
              <p className="text-xs text-slate-400">
                {matchingType} • Invoice #{invoiceNum}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors cursor-pointer p-1 rounded-lg hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Invoice Summary Card */}
          <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-slate-400 font-medium block">Invoice No:</span>
              <span className="font-bold text-slate-800 truncate block">{invoiceNum}</span>
            </div>
            <div>
              <span className="text-slate-400 font-medium block">Vendor:</span>
              <span className="font-bold text-slate-800 truncate block">{vendorName}</span>
            </div>
            <div>
              <span className="text-slate-400 font-medium block">PO Number:</span>
              <span className="font-bold text-slate-800 truncate block">{poNum}</span>
            </div>
            {metadata.grn_number && metadata.grn_number !== 'N/A' && (
              <div>
                <span className="text-slate-400 font-medium block">GRN Number:</span>
                <span className="font-bold text-slate-800 truncate block">{grnNum}</span>
              </div>
            )}
            <div>
              <span className="text-slate-400 font-medium block">Document Date:</span>
              <span className="font-bold text-slate-800">
                {docDate ? new Date(docDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 font-medium block">Discrepancies:</span>
              <span className="font-black text-rose-600">{discrepancies.length} detected</span>
            </div>
          </div>

          {/* Discrepancies Details Table */}
          {discrepancies.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <div
                onClick={() => setShowDiscrepancies(!showDiscrepancies)}
                className="px-4 py-2.5 bg-slate-100/70 flex items-center justify-between cursor-pointer hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Discrepancy Breakdown ({discrepancies.length})
                  </span>
                  <span className="text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                    Expected vs Actual
                  </span>
                </div>
                {showDiscrepancies ? <ChevronUp size={15} className="text-slate-500" /> : <ChevronDown size={15} className="text-slate-500" />}
              </div>

              {showDiscrepancies && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                        <th className="py-2 px-3">Item / Field</th>
                        <th className="py-2 px-3">Discrepancy Type</th>
                        <th className="py-2 px-3">Expected (PO/GRN)</th>
                        <th className="py-2 px-3">Actual (Invoice)</th>
                        <th className="py-2 px-3">Variance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {discrepancies.map((d, i) => (
                        <tr key={i} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 font-semibold text-slate-800 max-w-[140px] truncate">
                            {d.line_num ? `Line ${d.line_num}: ` : ''}{d.item_description || d.field || 'Invoice'}
                          </td>
                          <td className="py-2 px-3">
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              {d.type}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-600">
                            {typeof d.expected_value === 'number' ? d.expected_value.toLocaleString('en-IN') : String(d.expected_value || '—')}
                          </td>
                          <td className="py-2 px-3 font-bold text-rose-600">
                            {typeof d.actual_value === 'number' ? d.actual_value.toLocaleString('en-IN') : String(d.actual_value || '—')}
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-700">
                            {d.difference || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Status Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              Resolution Status
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setStatus('Pending')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  status === 'Pending'
                    ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Clock size={14} />
                <span>Pending</span>
              </button>

              <button
                type="button"
                onClick={() => setStatus('In Progress')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  status === 'In Progress'
                    ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <RefreshCw size={14} />
                <span>In Progress</span>
              </button>

              <button
                type="button"
                onClick={() => setStatus('Resolved')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  status === 'Resolved'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <CheckCircle2 size={14} />
                <span>Resolved</span>
              </button>
            </div>
          </div>

          {/* Corrective Action Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              Corrective Action Taken
            </label>
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              {CORRECTIVE_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {action}
                </option>
              ))}
            </select>

            {selectedAction === 'Other Action' && (
              <input
                type="text"
                placeholder="Specify corrective action taken..."
                value={customAction}
                onChange={(e) => setCustomAction(e.target.value)}
                className="w-full mt-2 px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            )}
          </div>

          {/* Resolution Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              Resolution Notes & Remarks
            </label>
            <textarea
              rows={3}
              placeholder="Enter details on how the discrepancy was identified, investigated, and settled..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 rounded-xl hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              {saving && <RefreshCw size={13} className="animate-spin" />}
              <span>Save Resolution</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

