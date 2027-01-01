import { AlertTriangle, Zap, CheckCircle2 } from 'lucide-react';

const inputClassName = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none transition-all focus:border-primary-400 focus:ring-2 focus:ring-primary-400/20 disabled:bg-slate-100/90 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-default cursor-default';
const textareaClassName = `${inputClassName} min-h-[92px] resize-y`;

const reportDetailsFields = [
    { label: 'Document Type', keys: ['document_type'] },
    { label: 'Company Name', keys: ['company_name'] },
    { label: 'Plant Location', keys: ['plant_location'] },
    { label: 'Form Number', keys: ['form_number'] },
    { label: 'Report Date', keys: ['report_date'] },
    { label: 'Lot Number', keys: ['lot_number'] },
    { label: 'Grading Start Time', keys: ['grading_start_time'] },
    { label: 'Grading Finish Time', keys: ['grading_finish_time'] },
];

const quantitiesYieldFields = [
    { label: 'Total Grading Qty', keys: ['total_grading_qty'] },
    { label: 'HOSO Count', keys: ['hoso_count'] },
    { label: 'HOSO Quantity', keys: ['hoso_quantity'] },
    { label: 'HLSO Quantity', keys: ['hlso_quantity'] },
    { label: 'Yield Percentage (%)', keys: ['yield_percentage'] },
    { label: 'Yield Final (%)', keys: ['yield_final'] },
    { label: 'Grading Loss', keys: ['grading_loss'] },
    { label: 'Grading Count', keys: ['grading_count'] },
];

const signatureFields = [
    { label: 'Supervisor Signature', keys: ['supervisor_signature_present'], type: 'boolean' },
    { label: 'Shift Incharge Signature', keys: ['shift_incharge_signature_present'], type: 'boolean' },
    { label: 'Production Mgr Signature', keys: ['production_manager_signature_present'], type: 'boolean' },
];

const lineItemFields = [
    { label: 'Grade', key: 'grade' },
    { label: 'Variety', key: 'variety' },
    { label: 'HLSO Qty', key: 'hlso_qty' },
    { label: 'Count per lb', key: 'count_per_lb' },
    { label: 'Uniformity Ratio', key: 'uniformity_ratio' },
    { label: 'Remarks %', key: 'remarks_percentage' },
];

const valueOrEmpty = (value) => (value !== null && value !== undefined ? String(value) : '');

export default function SilGradingReportReview({
    doc,
    docType,
    confidenceValue,
    confidenceReason,
    responseValue,
    lookupField,
    editFields,
    responseLineItems,
    lineItems,
    activeLineItemIndex,
    setActiveLineItemIndex,
    handleFieldChange,
    formatDateTime,
}) {
    const currentLineItems = (() => {
        if (lineItems?.length) return lineItems;
        if (responseLineItems?.length) return responseLineItems;
        
        const itemFields = (editFields || []).filter(f => {
            const key = String(f?.key || '');
            return key.startsWith('line_items.') || key.startsWith('items.');
        });
        
        if (itemFields.length === 0) return [];
        
        const rows = {};
        itemFields.forEach(field => {
            const parts = String(field.key).split('.');
            const rowIdx = parts.length >= 2 ? parts[parts.length - 2] : '0';
            if (!rows[rowIdx]) rows[rowIdx] = [];
            rows[rowIdx].push(field);
        });
        
        return Object.keys(rows).sort((a, b) => Number(a) - Number(b)).map(idx => ({ index: idx, fields: rows[idx] }));
    })();
    const activeLineItem = currentLineItems?.[activeLineItemIndex] || null;

    const findFieldKey = (keys) => {
        for (const candidate of keys) {
            const needle = String(candidate || '').toLowerCase();
            const match = (editFields || []).find((field) => {
                const key = String(field?.key || '').toLowerCase();
                return key === needle || key.endsWith(`.${needle}`) || key.includes(needle);
            });
            if (match?.key) return match.key;
        }
        return keys[0];
    };

    const getFieldValue = (keys) => {
        const fieldKey = findFieldKey(keys);
        const match = (editFields || []).find((field) => field?.key === fieldKey);
        if (match && match.value !== null && match.value !== undefined) {
            return match.value;
        }
        const liveValue = lookupField?.(...keys);
        if (liveValue !== undefined && liveValue !== null && liveValue !== '') return liveValue;
        const extractedValue = responseValue?.(...keys);
        return extractedValue;
    };

    const getLineItemFieldKey = (index, fieldName) => {
        const match = (editFields || []).find((field) => {
            const key = String(field?.key || '');
            return new RegExp(`(?:^|\\.)(?:line_items|items)\\.${index}\\.${fieldName}$`, 'i').test(key);
        });
        return match?.key || `line_items.${index}.${fieldName}`;
    };

    const getLineItemValue = (index, fieldName) => {
        const key = getLineItemFieldKey(index, fieldName);
        const match = (editFields || []).find((field) => field?.key === key);
        if (match && match.value !== null && match.value !== undefined) {
            return valueOrEmpty(match.value);
        }
        const item = currentLineItems?.[index];
        return valueOrEmpty(item?.[fieldName]);
    };

    const renderField = (field) => {
        const fieldKey = findFieldKey(field.keys);
        const value = getFieldValue(field.keys);

        if (field.type === 'boolean') {
            const isChecked = value === true || value === 'true' || value === 'Yes';
            return (
                <div key={field.label} className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${isChecked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'} cursor-pointer`} onClick={() => handleFieldChange(fieldKey, !isChecked, field.label)}>
                    <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 ${isChecked ? 'bg-emerald-500 text-white' : 'bg-white border border-slate-300'}`}>
                        {isChecked && <CheckCircle2 size={14} />}
                    </div>
                    <p className="text-sm font-bold text-slate-700">{field.label}</p>
                </div>
            );
        }

        return (
            <div key={field.label} className={field.span || ''}>
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{field.label}</p>
                {field.multiline ? (
                    <textarea
                        value={valueOrEmpty(value)}
                        onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                        className={textareaClassName}
                    />
                ) : (
                    <input
                        type="text"
                        value={valueOrEmpty(value)}
                        onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                        className={inputClassName}
                    />
                )}
            </div>
        );
    };

    return (
        <div className="flex-1 w-full bg-slate-100 overflow-y-auto overflow-x-hidden">
            <div className="p-6 md:p-8 pb-6 max-w-2xl mx-auto space-y-6">
                <div className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 bg-slate-50">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-200 flex-shrink-0">
                            <Zap size={22} style={{ color: '#d97706' }} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">Extraction Confidence</p>
                            <p className="text-xl font-black text-slate-800">
                                {confidenceValue != null ? `${Number(confidenceValue).toFixed(0)}%` : '—'}
                            </p>
                        </div>
                    </div>
                    <div className="sm:text-right min-w-0">
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">Document</p>
                        <p className="text-sm font-bold text-slate-800 truncate" title={docType || 'Grading Report'}>{docType || 'Grading Report'}</p>
                    </div>
                </div>

                {confidenceReason && (
                    <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-50 flex items-start gap-3">
                        <AlertTriangle size={18} className="text-amber-400 mt-0.5 flex-shrink-0" />
                        <div>
                            <p className="text-xs font-bold text-amber-700 uppercase tracking-wide mb-1">AI Extraction Note</p>
                            <p className="text-sm font-semibold text-amber-800">{confidenceReason}</p>
                        </div>
                    </div>
                )}

                <div className="space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Report Details</h3>
                    <div className="grid grid-cols-2 gap-3">
                        {reportDetailsFields.map(renderField)}
                    </div>
                </div>

                <div className="space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Quantities & Yield</h3>
                    <div className="grid grid-cols-2 gap-3">
                        {quantitiesYieldFields.map(renderField)}
                    </div>
                </div>

                <div className="space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Signatures</h3>
                    <div className="flex flex-col gap-3">
                        {signatureFields.map(renderField)}
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-primary-500/15 pb-2">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-700">Line Items</h3>
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                            {currentLineItems.length} item{currentLineItems.length === 1 ? '' : 's'}
                        </span>
                    </div>

                    {currentLineItems.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-slate-500 text-sm">
                            No line items extracted.
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-wrap gap-2">
                                {currentLineItems.map((item, index) => (
                                    <button
                                        key={`${item.index || index}-${index}`}
                                        type="button"
                                        onClick={() => setActiveLineItemIndex(index)}
                                        className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-colors ${activeLineItemIndex === index
                                                ? 'bg-primary-500 text-white border-primary-400'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                            }`}
                                    >
                                        Line {index + 1}
                                    </button>
                                ))}
                            </div>

                            {activeLineItem && (
                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Active Line</p>
                                            <p className="text-sm font-bold text-slate-800">Line {activeLineItemIndex + 1}</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        {lineItemFields.map((field) => {
                                            const value = getLineItemValue(activeLineItemIndex, field.key);
                                            const fieldKey = getLineItemFieldKey(activeLineItemIndex, field.key);

                                            return (
                                                <div key={field.key} className={field.span || ''}>
                                                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{field.label}</p>
                                                    {field.multiline ? (
                                                        <textarea
                                                            value={value}
                                                            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                                                            className={textareaClassName}
                                                        />
                                                    ) : (
                                                        <input
                                                            type="text"
                                                            value={value}
                                                            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                                                            className={inputClassName}
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
