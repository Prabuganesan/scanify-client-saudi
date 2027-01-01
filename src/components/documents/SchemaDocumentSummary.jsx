import { useMemo } from 'react';
import { Building2, CalendarDays, CheckCircle2, Edit, FileText, FileType, HardDrive, Hash, History, Inbox, Lock, Plus, RotateCw, Upload, User, UserCheck, X, XCircle, Zap } from 'lucide-react';
import DocumentTagsSection from './DocumentTagsSection';
import DocumentCommentsSection from './DocumentCommentsSection';

/* ─────────────────────────────────────────────────────────────
   Helpers
───────────────────────────────────────────────────────────── */

/**
 * Match an editField key against a candidate string.
 * Strategy (in order):
 *   1. Exact match:           "invoice_number" === "invoice_number"
 *   2. Suffix segment match:  "header.invoice_number" ends with ".invoice_number"
 *   3. Full-path suffix:      "vendorDetails.taxId" ends with "vendorDetails.taxId"
 *      (only when candidate contains "." - avoids false positives on short keys)
 * Deliberately NO k.includes(candidate) — that causes "id" to match "invalid_id".
 */
function keyMatches(k, candidate) {
  const kL = k.toLowerCase();
  const cL = candidate.toLowerCase();
  if (kL === cL) return true;
  if (kL.endsWith(`.${cL}`)) return true;
  // For dotted paths like "vendorDetails.name" — suffix-match the whole path
  if (cL.includes('.') && (kL === cL || kL.endsWith(`.${cL}`))) return true;
  return false;
}

/** Find the first matching editField value for a given field_key / field_path / aliases */
function resolveValue(editFields, fieldDef) {
  const candidates = [
    fieldDef.field_key,
    fieldDef.field_path,
    ...(fieldDef.aliases || [])
  ].filter(Boolean);

  for (const candidate of candidates) {
    const match = (editFields || []).find(f => keyMatches(String(f?.key || ''), candidate));
    if (match && match.value !== undefined && match.value !== null && String(match.value).trim() !== '') {
      return match.value;
    }
  }
  return null;
}

/** Humanise a snake_case / camelCase key into Title Case */
function humanise(key) {
  return String(key || '')
    // Split on underscores, dots, spaces, and camelCase boundaries
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[_.\s]+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Count the number of distinct row indices for a table section.
 * The tableName comes from schema (sec.table_name || sec.section_name) — no hardcoded default.
 * Escapes the name for use in a RegExp.
 */
function countTableRows(editFields, tableName) {
  if (!tableName) return 0;
  // Escape any special regex characters in the table name
  const escaped = tableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').toLowerCase();
  const indices = new Set();
  (editFields || []).forEach(f => {
    const k = String(f?.key || '').toLowerCase();
    const m = k.match(new RegExp(`(?:^|\\.)${escaped}\\.(\\d+)\\.`));
    if (m) indices.add(m[1]);
  });
  return indices.size;
}

/**
 * Generic detection of ANY nested table field: any key matching prefix.digit.suffix
 * e.g. lineItems.0.description, assets.2.name, deliverables.1.amount
 * Does NOT hardcode prefix names.
 */
const NESTED_TABLE_RE = /(?:^|\.)([^.]+)\.\d+\.[^.]+/;

/** Generic AI-meta keys to always hide (not invoice-specific) */
const GENERIC_META_KEYS = new Set([
  'document_type',
  'confidence_score',
  'confidence_reason',
  'validation_message',
]);

/* ─────────────────────────────────────────────────────────────
   Main component
───────────────────────────────────────────────────────────── */

export default function SchemaDocumentSummary({
  // Schema (field_definitions JSON from backend)
  schema,
  // Standard props shared with KpManishDocumentSummary
  doc,
  editFields,
  showVersioningUI,
  uploading,
  fileInputRef,
  handleFileUpload,
  setShowVersions,
  confidenceValue,
  removeTag,
  newTag,
  setNewTag,
  addTag,
  displayedDocumentType,
  cabinets,
  formatDateTime,
  setSaveAttempted,
  setEditMode,
  activeCabinetPermissions,
  canUploadVersion,
  setShowHistoryModal,
  hasWorkflow,
  isCurrentApprover,
  isFutureApprover,
  isPastApprover,
  hasApprovedCurrentStep,
  hasRejectedCurrentStep,
  onWorkflowAction,
  canTriggerWorkflow,
  onTriggerWorkflow,
  aiTriggering,
  isEditable = true,
}) {
  const sections = schema?.schema_definition || schema?.sections || [];

  /* Identifier fields → shown as top highlight cards */
  const identifierFields = useMemo(() => {
    const out = [];
    sections.forEach(sec => {
      if (sec.section_type === 'table') return;
      (sec.fields || []).forEach(fd => {
        if (fd.is_identifier) out.push(fd);
      });
    });
    return out;
  }, [sections]);

  /* Non-identifier scalar / object sections */
  const scalarSections = useMemo(() =>
    sections.filter(s => s.section_type !== 'table'),
    [sections]);

  /* Table sections */
  const tableSections = useMemo(() =>
    sections.filter(s => s.section_type === 'table'),
    [sections]);

  /**
   * Fallback when NO schema linked:
   * - Scalars: any field that is NOT a nested table row (pattern: prefix.digit.suffix)
   *            and is NOT a generic meta key.
   * - Shows top 8 so the card doesn't overflow.
   */
  const fallbackScalars = useMemo(() => {
    if (sections.length > 0) return [];
    return (editFields || [])
      .filter(f => {
        const k = String(f?.key || '');
        if (GENERIC_META_KEYS.has(k.toLowerCase())) return false;
        if (NESTED_TABLE_RE.test(k)) return false;
        return true;
      })
      .slice(0, 8);
  }, [editFields, sections]);

  /**
   * Fallback table groups: detect all distinct table prefixes from editFields
   * and compute a row count for each.
   */
  const fallbackTables = useMemo(() => {
    if (sections.length > 0) return [];
    const prefixCounts = {};
    (editFields || []).forEach(f => {
      const k = String(f?.key || '');
      const m = k.match(/(?:^|\.)([^.]+)\.(\d+)\.[^.]+/);
      if (!m) return;
      const prefix = m[1];
      if (!prefixCounts[prefix]) prefixCounts[prefix] = new Set();
      prefixCounts[prefix].add(m[2]);
    });
    return Object.entries(prefixCounts).map(([prefix, idxSet]) => ({
      prefix,
      label: humanise(prefix),
      rowCount: idxSet.size,
    }));
  }, [editFields, sections]);

  const hasExtractionData = (editFields?.length || 0) > 0;

  return (
    <div
      className="flex flex-col h-full overflow-hidden w-full max-w-[420px] min-w-[360px]"
      style={{ flexBasis: '400px', background: '#f4f6fa' }}
    >
      <div className="flex-1 overflow-y-auto space-y-5 custom-scrollbar pb-32 pr-6 mt-6 pl-2">

        {/* ── Actions card ── */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div
            className="px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-between"
            style={{ background: '#1c2d43' }}
          >
            Actions
          </div>
          <div className="p-5 space-y-3">
            {showVersioningUI && (
              <>
                {(canUploadVersion !== undefined ? canUploadVersion : (!activeCabinetPermissions || activeCabinetPermissions.can_version_upload)) && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="w-full flex items-center justify-center gap-2 py-2 text-xs font-black uppercase tracking-widest rounded bg-primary-900 text-white shadow-md hover:bg-primary-800 transition-all"
                  >
                    {uploading ? <RotateCw size={13} className="animate-spin" /> : <Upload size={13} />}
                    {uploading ? 'Uploading…' : 'Upload New Version'}
                  </button>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept=".pdf,.png,.jpg,.jpeg,.tiff,.docx,.xlsx,.csv,.txt,.msg,.eml"
                  onChange={handleFileUpload}
                />
                <button
                  onClick={() => setShowVersions(true)}
                  className="w-full flex items-center justify-center gap-2 py-2 text-xs font-black uppercase tracking-widest rounded bg-white text-primary-900 border border-primary-200 hover:bg-primary-50 transition-all"
                >
                  <History size={13} /> File Versions
                </button>
              </>
            )}
            {!showVersioningUI && (
              <p className="text-[10px] text-slate-400 text-center py-2 italic font-medium">
                Versioning is not enabled for this cabinet.
              </p>
            )}

            <button
              onClick={() => setShowHistoryModal && setShowHistoryModal(true)}
              className="w-full flex items-center justify-center gap-2 py-2 text-xs font-black uppercase tracking-widest rounded bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:text-slate-800 transition-all"
            >
              <History size={13} /> Workflow History
            </button>

            {canTriggerWorkflow && onTriggerWorkflow && (
              <button
                onClick={onTriggerWorkflow}
                disabled={aiTriggering}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-black uppercase tracking-widest rounded text-white shadow-md transition-all disabled:opacity-50"
                style={{ background: '#4f46e5' }}
              >
                {aiTriggering ? <RotateCw size={13} className="animate-spin" /> : <Zap size={13} />}
                {aiTriggering ? 'Triggering…' : 'Trigger Workflow'}
              </button>
            )}

            {hasWorkflow && isCurrentApprover && onWorkflowAction && (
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

        {/* ── Extraction Summary ── */}
        {!hasExtractionData ? (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 text-center text-slate-400">
            No extraction data available yet.
          </div>
        ) : (
          <>
            {/* ── Schema-driven identifier cards ── */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div
                className="px-4 py-3 text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-between"
                style={{ background: '#1c2d43' }}
              >
                <span>Extraction Summary</span>
                <button
                  onClick={() => { setSaveAttempted(false); setEditMode(true); }}
                  className="px-3 py-1 bg-white/20 hover:bg-white/30 text-white text-[10px] font-black uppercase tracking-widest rounded-lg flex items-center gap-1 transition-all"
                >
                  <Lock size={10} /> Edit Fields
                </button>
              </div>

              {/* Custom Summary Grid requested by user */}
              <div className="grid grid-cols-2 divide-x divide-y divide-slate-100">
                {(() => {
                  let summaryItems = [];

                  if (sections.length > 0) {
                    const idFields = [];
                    const otherFields = [];

                    sections.forEach(sec => {
                      if (sec.section_type === 'table') return;
                      (sec.fields || []).forEach(f => {
                        if (f.is_identifier) {
                          idFields.push(f);
                        } else {
                          otherFields.push(f);
                        }
                      });
                    });

                    // Combine identifiers first, then fill up with non-identifiers to get at least 3 fields
                    const selectedFields = [...idFields, ...otherFields].slice(0, 3);

                    summaryItems = selectedFields.map(f => {
                      const val = resolveValue(editFields, f);
                      return {
                        label: humanise(f.field_key),
                        value: val
                      };
                    });
                  } else {
                    // Fallback to default invoice summary keys when no schema is present
                    const summaryKeys = [
                      { label: 'Invoice Number', keys: ['invoice_no', 'invoiceno', 'invoice_number'] },
                      { label: 'Invoice Date', keys: ['invoice_date', 'date'] },
                      { label: 'PO Number', keys: ['po_number', 'ponumber'] }
                    ];
                    summaryItems = summaryKeys.map(sk => {
                      const match = (editFields || []).find(f => sk.keys.some(k => keyMatches(String(f?.key || ''), k)));
                      const val = match && match.value !== undefined && match.value !== null && String(match.value).trim() !== '' ? String(match.value) : null;
                      return {
                        label: sk.label,
                        value: val
                      };
                    });
                  }

                  return summaryItems.map(item => {
                    return (
                      <div key={item.label} className="p-4">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">{item.label}</p>
                        <p className="text-sm font-bold text-slate-800 truncate" title={item.value || '—'}>
                          {item.value || <span className="text-slate-300">—</span>}
                        </p>
                      </div>
                    );
                  });
                })()}
                {/* Always show confidence score */}
                <div className="p-4">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">Confidence</p>
                  <p className="text-sm font-bold" style={{ color: '#1c2d43' }}>
                    {confidenceValue != null ? `${Number(confidenceValue).toFixed(0)}%` : '—'}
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

        {/* ── Document Tags ── */}
        <DocumentTagsSection
          doc={doc}
          editFields={editFields}
          removeTag={removeTag}
          newTag={newTag}
          setNewTag={setNewTag}
          addTag={addTag}
        />

        {/* ── Comments Section ── */}
        <DocumentCommentsSection doc={doc} formatDateTime={formatDateTime} />

        {/* ── Document Properties ── */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div
            className="px-4 py-2.5 text-white text-[10px] font-black uppercase tracking-widest"
            style={{ background: '#1c2d43' }}
          >
            Document Properties
          </div>
          <div className="px-5 py-4 space-y-4">
            {[
              [Hash, 'Document ID', doc?.name],
              [FileType, 'Document Type', displayedDocumentType],
              [FileText, 'File Name', doc?.document_name],
              [HardDrive, 'File Size', doc?.file_size_mb ? `${Number(doc.file_size_mb).toFixed(2)} MB` : '—'],
              ...(showVersioningUI ? [[History, 'Version', doc?.current_version || 1]] : []),
              [Building2, 'Cabinet', cabinets?.find(c => c?.name === (typeof doc?.cabinet === 'object' ? (doc.cabinet.name || doc.cabinet.id) : doc?.cabinet))?.cabinet_name || (typeof doc?.cabinet === 'object' ? doc.cabinet.cabinet_name : doc?.cabinet) || '—'],
              [User, 'Created By', doc?.owner || '—'],
              [UserCheck, 'Modified By', doc?.modified_by || '—'],
              [CalendarDays, 'Upload Date', doc?.upload_date ? formatDateTime(doc.upload_date) : (doc?.creation ? formatDateTime(doc.creation) : '—')],
              [Zap, 'AI Status', doc?.ai_status || '—'],
              [Inbox, 'Document Source', doc?.document_source || 'Manual Upload'],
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
