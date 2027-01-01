import { Building2, CalendarDays, CheckCircle2, Edit, FileText, FileType, HardDrive, Hash, History, Inbox, Lock, Plus, RotateCw, Upload, User, UserCheck, X, XCircle, Zap } from 'lucide-react';
import DocumentCommentsSection from './DocumentCommentsSection';

export default function KpManishDocumentSummary({
    doc, editFields, showVersioningUI, uploading, fileInputRef, handleFileUpload, setShowVersions,
    confidenceValue, removeTag, newTag, setNewTag, addTag, displayedDocumentType, cabinets, formatDateTime, setSaveAttempted, setEditMode, activeCabinetPermissions, canUploadVersion, setShowHistoryModal, hasWorkflow, isCurrentApprover, isFutureApprover, isPastApprover, hasApprovedCurrentStep, hasRejectedCurrentStep, onWorkflowAction,
    canTriggerWorkflow, onTriggerWorkflow, aiTriggering, isEditable = true
}) {
    return (
        <div className="flex flex-col h-full overflow-hidden w-full max-w-[420px] min-w-[360px]" style={{ flexBasis: '400px', background: '#f4f6fa' }}>
            <div className="flex-1 overflow-y-auto space-y-5 custom-scrollbar pb-32 pr-6 mt-6 pl-2">
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-between" style={{ background: '#1c2d43' }}>
                        Actions
                    </div>
                    <div className="p-5 space-y-3">

                        {showVersioningUI && (
                            <>
                                {(canUploadVersion !== undefined ? canUploadVersion : (!activeCabinetPermissions || activeCabinetPermissions.can_version_upload)) && (
                                    <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
                                        className="w-full flex items-center justify-center gap-2 py-2 text-xs font-black uppercase tracking-widest rounded bg-primary-900 text-white shadow-md hover:bg-primary-800 transition-all">
                                        {uploading ? <RotateCw size={13} className="animate-spin" /> : <Upload size={13} />} {uploading ? 'Uploading…' : 'Upload New Version'}
                                    </button>
                                )}
                                <input type="file" ref={fileInputRef} className="hidden" accept=".pdf,.png,.jpg,.jpeg,.tiff,.docx,.xlsx,.csv,.txt,.msg,.eml" onChange={handleFileUpload} />
                                <button onClick={() => setShowVersions(true)}
                                    className="w-full flex items-center justify-center gap-2 py-2 text-xs font-black uppercase tracking-widest rounded bg-white text-primary-900 border border-primary-200 hover:bg-primary-50 transition-all">
                                    <History size={13} /> File Versions
                                </button>
                            </>
                        )}
                        {!showVersioningUI && (
                            <p className="text-[10px] text-slate-400 text-center py-2 italic font-medium">Versioning is not enabled for this cabinet.</p>
                        )}

                        <button onClick={() => setShowHistoryModal && setShowHistoryModal(true)}
                            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-black uppercase tracking-widest rounded bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:text-slate-800 transition-all">
                            <History size={13} /> Workflow History
                        </button>

                        {/* ── Trigger Workflow manually ── */}
                        {canTriggerWorkflow && onTriggerWorkflow && (
                            <button
                                onClick={onTriggerWorkflow}
                                disabled={aiTriggering}
                                className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-black uppercase tracking-widest rounded text-white shadow-md transition-all bg-indigo-650 hover:bg-indigo-700 disabled:opacity-50"
                                style={{ background: '#4f46e5' }}
                            >
                                {aiTriggering ? <RotateCw size={13} className="animate-spin" /> : <Zap size={13} />}
                                {aiTriggering ? 'Triggering…' : 'Trigger Workflow'}
                            </button>
                        )}

                        {/* ── Workflow Approval Actions ── */}
                        {hasWorkflow && isCurrentApprover && onWorkflowAction && (
                            <>
                                <div className="border-t border-slate-100 pt-3 mt-1">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2">
                                        Pending Your Approval
                                    </p>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => onWorkflowAction('approve')}
                                            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-black uppercase tracking-widest rounded bg-emerald-600 text-white hover:bg-emerald-700 shadow-md transition-all"
                                        >
                                            <CheckCircle2 size={13} /> Approve
                                        </button>
                                        <button
                                            onClick={() => onWorkflowAction('reject')}
                                            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-black uppercase tracking-widest rounded bg-rose-600 text-white hover:bg-rose-700 shadow-md transition-all"
                                        >
                                            <XCircle size={13} /> Reject
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {hasWorkflow && hasApprovedCurrentStep && (
                            <div className="border-t border-slate-100 pt-3 mt-1">
                                <div className="flex items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-semibold">
                                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                                    <span>You approved this step • Waiting for other approvers</span>
                                </div>
                            </div>
                        )}

                        {hasWorkflow && hasRejectedCurrentStep && (
                            <div className="border-t border-slate-100 pt-3 mt-1">
                                <div className="flex items-center gap-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs font-semibold">
                                    <XCircle size={16} className="text-rose-600 shrink-0" />
                                    <span>You rejected this step • Waiting for other approvers</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Extracted Fields Sections (View Mode) */}
                {!(editFields?.length > 0) ? (
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 text-center text-slate-400">
                        No extraction data available yet.
                    </div>
                ) : (
                    <>
                        {/* Summary Card — 4 key fields */}
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="px-4 py-3 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-between" style={{ background: '#1c2d43' }}>
                                <span>Extraction Summary</span>
                                <button onClick={() => { setSaveAttempted(false); setEditMode(true); }}
                                    className="px-3 py-1 bg-white/20 hover:bg-white/30 text-white text-[10px] font-black uppercase tracking-widest rounded-lg flex items-center gap-1 transition-all">
                                    <Lock size={10} /> Edit Card
                                </button>
                            </div>
                            <div className="grid grid-cols-2 divide-x divide-y divide-slate-100">
                                {/* Invoice Number */}
                                {(() => {
                                    const f = (editFields || []).find(x => {
                                        const k = (x?.key || '').toLowerCase();
                                        return k === 'invoice_number' || k === 'invoiceno' || k === 'invoice_no' || k === 'invoicenumber' || k === 'bill_no';
                                    });
                                    return (
                                        <div className="p-4">
                                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">Invoice Number</p>
                                            <p className="text-sm font-bold text-slate-800">{f?.value || <span className="text-slate-300">—</span>}</p>
                                        </div>
                                    );
                                })()}
                                {/* Invoice Date */}
                                {(() => {
                                    const f = (editFields || []).find(x => {
                                        const k = (x?.key || '').toLowerCase();
                                        return k === 'invoice_date' || k === 'invoicedate' || k === 'bill_date';
                                    });
                                    return (
                                        <div className="p-4">
                                            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">Invoice Date</p>
                                            <p className="text-sm font-bold text-slate-800">{f?.value || <span className="text-slate-300">—</span>}</p>
                                        </div>
                                    );
                                })()}
                                {/* Total Amount */}
                                <div className="p-4">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">Total Amount</p>
                                    <p className="text-sm font-bold text-slate-800">
                                        {(() => {
                                            const f = (editFields || []).find(x => {
                                                const k = (x?.key || '').toLowerCase();
                                                return k === 'total_amount' || k === 'totalamount' || k === 'net_payable_amount';
                                            });
                                            if (f?.value !== undefined && f?.value !== null && f?.value !== '') {
                                                return typeof f.value === 'number' ? `₹${f.value}` : String(f.value);
                                            }
                                            const lineItemIndices = new Set(
                                                (editFields || [])
                                                    .filter(x => x?.key && /^(?:line_items|items|lineItems)\./i.test(x.key))
                                                    .map(x => x.key.split('.')[1])
                                            );
                                            return lineItemIndices.size > 0 ? `${lineItemIndices.size} Line Item(s)` : '—';
                                        })()}
                                    </p>
                                </div>
                                {/* Confidence */}
                                <div className="p-4">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">Confidence</p>
                                    <p className="text-sm font-bold" style={{ color: '#1c2d43' }}>
                                        {confidenceValue != null ? Number(confidenceValue).toFixed(0) + '%' : '—'}
                                        {confidenceValue != null && (
                                            <span className={`ml-2 text-[9px] font-black uppercase ${confidenceValue >= 90 ? 'text-emerald-500' : 'text-amber-500'}`}>
                                                {confidenceValue >= 90 ? 'High' : 'Review'}
                                            </span>
                                        )}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </>
                )}

                {/* Tags */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-between" style={{ background: '#1c2d43' }}>
                        <span>Document Tags</span>
                    </div>
                    <div className="p-5">
                        {/* Tag chips */}
                        <div className="flex flex-wrap gap-1.5 mb-3 min-h-[24px]">
                            {(doc?.tags ? doc.tags.split(',') : []).map(t => t.trim()).filter(Boolean).map(tag => (
                                <span key={tag} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border border-slate-200 bg-slate-100 text-slate-700 group">
                                    {tag}
                                    <button onClick={() => removeTag(tag)} className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-500 transition-all"><X size={10} /></button>
                                </span>
                            ))}
                            {!doc?.tags?.trim() && <p className="text-[10px] text-slate-300 font-medium">No tags yet</p>}
                        </div>
                        {/* Tag input */}
                        <div className="flex gap-2">
                            <input
                                type="text"
                                placeholder="Type a tag and press Enter…"
                                value={newTag}
                                onChange={e => setNewTag(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && addTag()}
                                className="flex-1 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50 transition-all"
                            />
                            <button onClick={addTag} className="px-3 py-2 text-white rounded-lg text-[10px] font-black flex items-center gap-1" style={{ background: '#0B132B' }}>
                                <Plus size={12} /> Add
                            </button>
                        </div>
                    </div>
                </div>

                {/* Comments Section */}
                <DocumentCommentsSection doc={doc} formatDateTime={formatDateTime} />

                {/* Document Properties */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest" style={{ background: '#1c2d43' }}>
                        Document Properties
                    </div>
                    <div className="px-5 py-4 space-y-4">
                        {[
                            [Hash, 'Document ID', doc.name],
                            [FileType, 'Document Type', displayedDocumentType],
                            [FileText, 'File Name', doc.document_name],
                            [HardDrive, 'File Size', doc.file_size_mb ? Number(doc.file_size_mb).toFixed(2) + ' MB' : '—'],
                            ...(showVersioningUI ? [[History, 'Version', doc.current_version || 1]] : []),
                            [Building2, 'Cabinet', cabinets?.find(c => c?.name === (typeof doc.cabinet === 'object' ? (doc.cabinet.name || doc.cabinet.id) : doc.cabinet))?.cabinet_name || (typeof doc.cabinet === 'object' ? (doc.cabinet.cabinet_name || doc.cabinet.name) : doc.cabinet) || '—'],
                            [User, 'Created By', doc.owner || '—'],
                            [UserCheck, 'Modified By', doc.modified_by || '—'],
                            [CalendarDays, 'Upload Date', doc.upload_date ? formatDateTime(doc.upload_date) : (doc.creation ? formatDateTime(doc.creation) : '—')],
                            [Zap, 'AI Status', doc.ai_status || '—'],
                            [Inbox, 'Document Source', doc.document_source || 'Manual Upload'],
                        ].map(([Icon, label, value]) => (
                            <div key={label} className="flex items-start gap-3">
                                <Icon size={13} className="text-slate-400 flex-shrink-0 mt-0.5" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
                                    <p className="text-xs font-bold text-slate-800 truncate">{value}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
