import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Upload, Zap, CheckCircle2 } from 'lucide-react';

/* ─────────────────────────────────────────────────────────────
   Style constants
───────────────────────────────────────────────────────────── */
const inputBase =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none transition-all focus:border-primary-400 focus:ring-2 focus:ring-primary-400/20 disabled:bg-slate-100/90 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-default cursor-default';
const textareaBase = `${inputBase} min-h-[88px] resize-y`;

/* ─────────────────────────────────────────────────────────────
   Helpers
───────────────────────────────────────────────────────────── */

/** Humanise snake_case, camelCase, dot.notation into Title Case */
function humanise(key) {
  return String(key || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[_.\s]+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Match key against candidate without substring false-positives
 */
function keyMatches(k, candidate) {
  const kL = k.toLowerCase();
  const cL = candidate.toLowerCase();
  if (kL === cL) return true;
  if (kL.endsWith(`.${cL}`)) return true;
  if (cL.includes('.') && (kL === cL || kL.endsWith(`.${cL}`))) return true;
  return false;
}

/**
 * Look up the current editable key for a field definition.
 * Searches by field_key, field_path and aliases in editFields.
 */
function resolveKey(editFields, fieldDef) {
  const candidates = [
    fieldDef.field_key,
    fieldDef.field_path,
    ...(fieldDef.aliases || [])
  ].filter(Boolean);

  for (const candidate of candidates) {
    const match = (editFields || []).find(f => keyMatches(String(f?.key || ''), candidate));
    if (match) return match.key;
  }
  // Fallback: return the plain field_key
  return fieldDef.field_key;
}

function resolveValue(editFields, fieldDef) {
  const key = resolveKey(editFields, fieldDef);
  const match = (editFields || []).find(f => f.key === key);
  if (match && match.value !== null && match.value !== undefined) {
    return String(match.value);
  }
  return '';
}

/**
 * Build a list of {rowIndex, cells} for a table section.
 * Uses section's table_name / section_name, escaped for regex.
 */
function buildTableRows(editFields, sec) {
  const names = Array.from(new Set([
    sec.table_name,
    sec.section_name,
    'line_items',
    'lineItems',
    'items'
  ].filter(Boolean))).map(n => String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

  if (!names) return [];

  const rows = {};
  const tableRegex = new RegExp(`(?:^|\\.)(?:${names})\\.(\\d+)\\.([^.]+)$`, 'i');

  (editFields || []).forEach(f => {
    const k = String(f?.key || '');
    const m = k.match(tableRegex);
    if (!m) return;
    const rowIdx = Number(m[1]);
    const subKey = m[2].toLowerCase();
    if (!rows[rowIdx]) rows[rowIdx] = {};
    rows[rowIdx][subKey] = { key: f.key, value: f.value };
  });

  const sorted = Object.keys(rows)
    .map(Number)
    .sort((a, b) => a - b);

  return sorted.map(idx => ({
    rowIndex: idx,
    cells: rows[idx],
  }));
}

/* ─────────────────────────────────────────────────────────────
   Field renderer for scalars
───────────────────────────────────────────────────────────── */
function ScalarField({ fieldDef, editFields, handleFieldChange, hideLabel, isEditable = true }) {
  const key = resolveKey(editFields, fieldDef);
  const value = resolveValue(editFields, fieldDef);
  const label = fieldDef.label || humanise(fieldDef.field_key);
  const dt = fieldDef.data_type;

  const onChange = e => handleFieldChange(key, e.target.value, label);

  const isSignatureOrBool = dt === 'boolean' || 
    typeof value === 'boolean' || 
    value === 'true' || 
    value === 'false' || 
    fieldDef.field_key.toLowerCase().endsWith('_present') ||
    fieldDef.field_key.toLowerCase().includes('signature') ||
    (fieldDef.field_key.toLowerCase().startsWith('verification_details.') && !fieldDef.field_key.toLowerCase().includes('remark')) ||
    (fieldDef.field_key.toLowerCase().startsWith('verificationdetails.') && !fieldDef.field_key.toLowerCase().includes('remark')) ||
    ['checked_verified_by', 'prepared_by', 'received_by', 'verified_by', 'checkedverifiedby', 'preparedby', 'receivedby', 'verifiedby'].includes(fieldDef.field_key.toLowerCase().replace(/[_.]/g, ''));

  if (isSignatureOrBool) {
    const isChecked = value === 'true' || value === true || value === 'Yes' || value === 'yes';
    return (
      <div
        className={`col-span-2 flex items-center gap-3 p-3 rounded-xl border transition-all ${
          isEditable ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
        } ${
          isChecked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
        }`}
        onClick={() => isEditable && handleFieldChange(key, !isChecked ? 'true' : 'false', label)}
      >
        <div
          className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
            isChecked ? 'bg-emerald-500 text-white shadow-sm' : 'bg-white border border-slate-300'
          }`}
        >
          {isChecked && <CheckCircle2 size={14} />}
        </div>
        <p className="text-sm font-bold text-slate-700">{label}</p>
      </div>
    );
  }

  if (dt === 'date') {
    return (
      <div>
        {!hideLabel && <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>}
        <input
          type="date"
          value={value}
          onChange={onChange}
          disabled={!isEditable}
          className={inputBase}
          placeholder={hideLabel ? label : undefined}
        />
      </div>
    );
  }

  if (dt === 'number') {
    return (
      <div>
        {!hideLabel && <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>}
        <input
          type="number"
          value={value}
          onChange={onChange}
          disabled={!isEditable}
          className={inputBase}
          placeholder={hideLabel ? label : undefined}
        />
      </div>
    );
  }

  // For long string fields or multiline, use textarea
  const isLong = dt === 'string' && (
    fieldDef.field_key.toLowerCase().includes('address') ||
    fieldDef.field_key.toLowerCase().includes('description') ||
    fieldDef.field_key.toLowerCase().includes('remarks') ||
    fieldDef.field_key.toLowerCase().includes('notes') ||
    fieldDef.field_key.toLowerCase().includes('comment')
  );

  return (
    <div className={isLong ? 'col-span-2' : ''}>
      {!hideLabel && <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>}
      {isLong ? (
        <textarea value={value} onChange={onChange} disabled={!isEditable} className={textareaBase} placeholder={hideLabel ? label : undefined} />
      ) : (
        <input type="text" value={value} onChange={onChange} disabled={!isEditable} className={inputBase} placeholder={hideLabel ? label : undefined} />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Table section renderer (line-item / row navigator)
───────────────────────────────────────────────────────────── */
function TableSection({ sec, editFields, handleFieldChange, isEditable = true }) {
  const rows = useMemo(() => buildTableRows(editFields, sec), [editFields, sec]);
  const [activeIdx, setActiveIdx] = useState(0);

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-slate-500 text-sm">
        No {sec.section_name.toLowerCase()} extracted.
      </div>
    );
  }

  const activeRow = rows[activeIdx] || rows[0];

  return (
    <div className="space-y-3">
      {/* Row navigator */}
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {rows.map((row, i) => (
            <button
              key={row.rowIndex}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-colors ${
                activeIdx === i
                  ? 'bg-primary-500 text-white border-primary-400'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Row {i + 1}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveIdx(i => Math.max(0, i - 1))}
            disabled={activeIdx === 0}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft size={12} />
          </button>
          <span className="text-[10px] font-black text-slate-500 px-1">
            {activeIdx + 1}/{rows.length}
          </span>
          <button
            type="button"
            onClick={() => setActiveIdx(i => Math.min(rows.length - 1, i + 1))}
            disabled={activeIdx === rows.length - 1}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight size={12} />
          </button>
        </div>
      </div>

      {/* Active row fields */}
      {activeRow && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3">
            {sec.section_name} — Row {activeIdx + 1}
          </p>
          <div className="grid grid-cols-2 gap-3">
            {(sec.fields || []).filter(fd => {
              const taxTypeField = (editFields || []).find(f => keyMatches(String(f?.key || ''), 'taxType') || keyMatches(String(f?.key || ''), 'tax_type'));
              const taxTypeVal = taxTypeField?.value ? String(taxTypeField.value).toUpperCase() : '';
              const key = String(fd.field_key || '').toLowerCase();
              const isIgst = taxTypeVal.includes('IGST');
              const isCgstSgst = taxTypeVal.includes('CGST') || taxTypeVal.includes('SGST');
              
              if (key.includes('igst')) return isIgst || (!isIgst && !isCgstSgst);
              if (key.includes('cgst') || key.includes('sgst')) return isCgstSgst || (!isIgst && !isCgstSgst);
              return true;
            }).map(fd => {
              const tableName = (sec.table_name || sec.section_name || '').toLowerCase();
              const candidateKeys = [
                fd.field_key,
                ...(fd.aliases || []),
                ...(fd.field_key.toLowerCase().includes('quantity') ? ['quantity', 'qty', 'invoicequantity', 'grnquantity'] : []),
                ...(fd.field_key.toLowerCase().includes('price') || fd.field_key.toLowerCase().includes('rate') ? ['unit_price', 'unitprice', 'rate', 'price'] : []),
                ...(fd.field_key.toLowerCase().includes('amount') || fd.field_key.toLowerCase().includes('total') ? ['amount', 'line_total', 'linetotal', 'total'] : []),
                ...(fd.field_key.toLowerCase().includes('code') || fd.field_key.toLowerCase().includes('hsn') ? ['item_code', 'itemcode', 'hsn', 'sac', 'product_code', 'productcode'] : []),
                ...(fd.field_key.toLowerCase().includes('unit') || fd.field_key.toLowerCase().includes('uom') ? ['uom', 'unit'] : []),
              ].map(k => String(k || '').toLowerCase().replace(/_/g, ''));

              let matchedCell = null;
              if (activeRow?.cells) {
                for (const ck of candidateKeys) {
                  for (const [cellKey, cellObj] of Object.entries(activeRow.cells)) {
                    if (cellKey.replace(/_/g, '') === ck) {
                      matchedCell = cellObj;
                      break;
                    }
                  }
                  if (matchedCell) break;
                }
              }

              const rowKey = matchedCell?.key || `${tableName}.${activeRow.rowIndex}.${fd.field_key}`;
              const rawVal = matchedCell?.value;
              const val = rawVal !== undefined && rawVal !== null ? String(rawVal) : '';
              const label = fd.label || humanise(fd.field_key);
              const isLong = fd.field_key.toLowerCase().includes('description') || fd.field_key.toLowerCase().includes('remarks');

              return (
                <div key={fd.field_key} className={isLong ? 'col-span-2' : ''}>
                  <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>
                  {isLong ? (
                    <textarea
                      value={val}
                      onChange={e => handleFieldChange(rowKey, e.target.value, label)}
                      disabled={!isEditable}
                      className={textareaBase}
                    />
                  ) : (
                    <input
                      type={fd.data_type === 'number' ? 'number' : fd.data_type === 'date' ? 'date' : 'text'}
                      value={val}
                      onChange={e => handleFieldChange(rowKey, e.target.value, label)}
                      disabled={!isEditable}
                      className={inputBase}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Fallback: generic field editor (no schema)
───────────────────────────────────────────────────────────── */
function FallbackEditor({ editFields, handleFieldChange }) {
  const GENERIC_META = new Set(['document_type', 'confidence_score', 'confidence_reason', 'validation_message']);

  const scalarFields = (editFields || []).filter(f => {
    const k = String(f?.key || '');
    if (GENERIC_META.has(k.toLowerCase())) return false;
    if (/(?:^|\.)[^.]+\.\d+\.[^.]+/i.test(k)) return false;
    return true;
  });

  const tableKeys = (editFields || []).filter(f =>
    /(?:^|\.)[^.]+\.\d+\.[^.]+/i.test(String(f?.key || ''))
  );

  // Group table rows by prefix dynamically
  const tableGroups = useMemo(() => {
    const groups = {};
    tableKeys.forEach(f => {
      const m = String(f.key).match(/(?:^|\.)([^.]+)\.(\d+)\.([^.]+)$/i);
      if (!m) return;
      const prefix = m[1];
      const rowIdx = Number(m[2]);
      const subKey = m[3].toLowerCase();

      if (!groups[prefix]) groups[prefix] = {};
      if (!groups[prefix][rowIdx]) groups[prefix][rowIdx] = {};
      groups[prefix][rowIdx][subKey] = { key: f.key, value: f.value };
    });

    return Object.entries(groups).map(([prefix, rowMap]) => ({
      prefix,
      label: humanise(prefix),
      rows: Object.keys(rowMap).map(Number).sort((a, b) => a - b).map(idx => ({ rowIndex: idx, cells: rowMap[idx] }))
    }));
  }, [tableKeys]);

  const [activeRowIndices, setActiveRowIndices] = useState({});

  return (
    <>
      {scalarFields.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">
            Extracted Fields
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {scalarFields.map(f => {
              const label = f.label || humanise(f.key);
              const isLong = f.key.toLowerCase().includes('address') || f.key.toLowerCase().includes('description') || f.key.toLowerCase().includes('remark');
              const keyLower = String(f.key || '').toLowerCase();
              const isBool = typeof f.value === 'boolean' || 
                f.value === 'true' || 
                f.value === 'false' || 
                keyLower.endsWith('_present') ||
                keyLower.includes('signature') ||
                (keyLower.startsWith('verification_details.') && !keyLower.includes('remark')) ||
                (keyLower.startsWith('verificationdetails.') && !keyLower.includes('remark')) ||
                ['checked_verified_by', 'prepared_by', 'received_by', 'verified_by', 'checkedverifiedby', 'preparedby', 'receivedby', 'verifiedby'].includes(keyLower.replace(/[_.]/g, ''));
              if (isBool) {
                const isChecked = f.value === true || f.value === 'true' || f.value === 'Yes' || f.value === 'yes';
                return (
                  <div
                    key={f.key}
                    className={`col-span-2 flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                      isChecked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                    }`}
                    onClick={() => handleFieldChange(f.key, !isChecked ? 'true' : 'false', label)}
                  >
                    <div
                      className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
                        isChecked ? 'bg-emerald-500 text-white shadow-sm' : 'bg-white border border-slate-300'
                      }`}
                    >
                      {isChecked && <CheckCircle2 size={14} />}
                    </div>
                    <p className="text-sm font-bold text-slate-700">{label}</p>
                  </div>
                );
              }

              return (
                <div key={f.key} className={isLong ? 'col-span-2' : ''}>
                  <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>
                  {isLong ? (
                    <textarea
                      value={f.value !== null && f.value !== undefined ? String(f.value) : ''}
                      onChange={e => handleFieldChange(f.key, e.target.value, label)}
                      className={textareaBase}
                    />
                  ) : (
                    <input
                      type="text"
                      value={f.value !== null && f.value !== undefined ? String(f.value) : ''}
                      onChange={e => handleFieldChange(f.key, e.target.value, label)}
                      className={inputBase}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tableGroups.map(({ prefix, label, rows }) => {
        const activeRowIdx = activeRowIndices[prefix] || 0;
        return (
          <div key={prefix} className="space-y-3">
            <div className="flex items-center justify-between border-b border-primary-500/15 pb-2">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-700">{label}</h3>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                {rows.length} item{rows.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {rows.map((row, i) => (
                <button
                  key={row.rowIndex}
                  type="button"
                  onClick={() => setActiveRowIndices(prev => ({ ...prev, [prefix]: i }))}
                  className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-colors ${
                    activeRowIdx === i
                      ? 'bg-primary-500 text-white border-primary-400'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Row {i + 1}
                </button>
              ))}
            </div>
            {rows[activeRowIdx] && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="grid grid-cols-2 gap-3">
                  {Object.entries(rows[activeRowIdx].cells || {}).map(([subKey, cell]) => {
                    const subLabel = humanise(subKey);
                    return (
                      <div key={cell.key}>
                        <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{subLabel}</p>
                        <input
                          type="text"
                          value={cell.value !== null && cell.value !== undefined ? String(cell.value) : ''}
                          onChange={e => handleFieldChange(cell.key, e.target.value, subLabel)}
                          className={inputBase}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

/* ─────────────────────────────────────────────────────────────
   Main component
───────────────────────────────────────────────────────────── */

export default function SchemaExtractionReview({
  schema,
  doc,
  docType,
  confidenceValue,
  confidenceReason,
  editFields,
  handleFieldChange,
  formatDateTime,
  isEditable = true,
}) {
  const sections = schema?.schema_definition || schema?.sections || [];
  const hasSchema = sections.length > 0;

  return (
    <div className="flex-1 w-full bg-slate-100 overflow-y-auto overflow-x-hidden">
      <div className="p-6 md:p-8 pb-6 max-w-2xl mx-auto space-y-6">

        {/* Confidence / doc header */}
        <div className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 bg-slate-50">
          <div className="flex items-center gap-4 min-w-0">
            <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-200 flex-shrink-0">
              <Zap size={22} style={{ color: '#d97706' }} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">
                Extraction Confidence
              </p>
              <p className="text-xl font-black text-slate-800">
                {confidenceValue != null ? `${Number(confidenceValue).toFixed(0)}%` : '—'}
              </p>
            </div>
          </div>
          <div className="sm:text-right min-w-0">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">Document</p>
            <p className="text-sm font-bold text-slate-800 truncate" title={docType || 'Document'}>
              {docType || 'Document'}
            </p>
          </div>
        </div>

        {/* Confidence reason warning */}
        {confidenceReason && (
          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-50 flex items-start gap-3">
            <AlertTriangle size={18} className="text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs font-bold text-amber-700 uppercase tracking-wide mb-1">AI Extraction Note</p>
              <p className="text-sm font-semibold text-amber-800">{confidenceReason}</p>
            </div>
          </div>
        )}



        {/* Schema-driven sections OR fallback */}
        {hasSchema ? (
          (() => {
            const vendorSec = sections.find(s => s.section_name.toLowerCase() === 'vendor details');
            const customerSec = sections.find(s => s.section_name.toLowerCase() === 'customer details');
            const otherSections = sections.filter(s => s.section_name.toLowerCase() !== 'vendor details' && s.section_name.toLowerCase() !== 'customer details');

            return (
              <>
                {(vendorSec || customerSec) && (
                  <div className="grid grid-cols-2 gap-6 mb-6">
                    {vendorSec ? (
                      <div className="space-y-3">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">
                          {vendorSec.section_name}
                        </h3>
                        <div className="flex flex-col gap-3">
                          {(vendorSec.fields || []).map(fd => (
                            <ScalarField
                              key={fd.field_key}
                              fieldDef={fd}
                              editFields={editFields}
                              handleFieldChange={handleFieldChange}
                              hideLabel={true}
                              isEditable={isEditable}
                            />
                          ))}
                        </div>
                      </div>
                    ) : <div />}
                    {customerSec ? (
                      <div className="space-y-3">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">
                          {customerSec.section_name}
                        </h3>
                        <div className="flex flex-col gap-3">
                          {(customerSec.fields || []).map(fd => (
                            <ScalarField
                              key={fd.field_key}
                              fieldDef={fd}
                              editFields={editFields}
                              handleFieldChange={handleFieldChange}
                              hideLabel={true}
                              isEditable={isEditable}
                            />
                          ))}
                        </div>
                      </div>
                    ) : <div />}
                  </div>
                )}

                {otherSections.map(sec => (
                  <div key={sec.section_name} className="space-y-3 mb-6">
                    {sec.section_name && (
                      <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">
                        {sec.section_name}
                      </h3>
                    )}

                    {sec.section_type === 'table' ? (
                      <TableSection
                        sec={sec}
                        editFields={editFields}
                        handleFieldChange={handleFieldChange}
                        isEditable={isEditable}
                      />
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {(sec.fields || []).filter(fd => {
                          const taxTypeField = (editFields || []).find(f => keyMatches(String(f?.key || ''), 'taxType') || keyMatches(String(f?.key || ''), 'tax_type'));
                          const taxTypeVal = taxTypeField?.value ? String(taxTypeField.value).toUpperCase() : '';
                          const key = String(fd.field_key || '').toLowerCase();
                          const isIgst = taxTypeVal.includes('IGST');
                          const isCgstSgst = taxTypeVal.includes('CGST') || taxTypeVal.includes('SGST');
                          
                          if (key.includes('igst')) return isIgst || (!isIgst && !isCgstSgst);
                          if (key.includes('cgst') || key.includes('sgst')) return isCgstSgst || (!isIgst && !isCgstSgst);
                          return true;
                        }).map(fd => (
                          <ScalarField
                            key={fd.field_key}
                            fieldDef={fd}
                            editFields={editFields}
                            handleFieldChange={handleFieldChange}
                            isEditable={isEditable}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </>
            );
          })()
        ) : (
          <FallbackEditor editFields={editFields} handleFieldChange={handleFieldChange} />
        )}
      </div>
    </div>
  );
}
