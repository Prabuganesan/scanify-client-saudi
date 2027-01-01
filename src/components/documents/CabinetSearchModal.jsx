import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X,
    Search,
    FolderSearch,
    AlertCircle,
    Loader2,
    RotateCcw,
} from 'lucide-react';
import APIbridge from '../../services/APIbridge';
import CustomDropdown from '../common/CustomDropdown';
import CustomDatePicker from '../common/CustomDatePicker';
import { extractCabinetFields } from '../cabinet/workflow/utils/cabinetFields';
import {
    OPERATORS_BY_TYPE,
    createEmptyCabinetSearchState,
    validateCabinetSearch,
} from '../../utils/cabinetSearchUtils';

const NO_VALUE_OPERATORS = new Set(['is_empty', 'is_not_empty']);

const WORKFLOW_STATUS_OPTIONS = [
    { value: '', label: 'Select...' },
    { value: 'New', label: 'New' },
    { value: 'QC Pending', label: 'QC Pending' },
    { value: 'QC Completed', label: 'QC Completed' },
    { value: 'Pending Approval', label: 'Pending Approval' },
    { value: 'ERP Pending', label: 'ERP Pending' },
    { value: 'ERP Push Failed', label: 'ERP Push Failed' },
    { value: 'Pushed to ERP', label: 'ERP Pushed' },
    { value: 'Rejected', label: 'Rejected' },
];

const AI_STATUS_OPTIONS = [
    { value: '', label: 'Select...' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Processing', label: 'Processing' },
    { value: 'Completed', label: 'Completed' },
    { value: 'Failed', label: 'Failed' },
];

const CabinetSearchModalContent = ({
    onClose,
    onSearch,
    initialFilters = null,
    cabinets: propCabinets = null,
}) => {
    const [filters, setFilters] = useState(() => ({
        ...createEmptyCabinetSearchState(),
        ...(initialFilters || {}),
        indexFilters: { ...(initialFilters?.indexFilters || {}) },
    }));
    const [fetchedCabinets, setFetchedCabinets] = useState([]);
    const [cabinetsLoading, setCabinetsLoading] = useState(true);

    const cabinets = useMemo(() => {
        if (fetchedCabinets.length > 0) return fetchedCabinets;
        return Array.isArray(propCabinets) ? propCabinets : [];
    }, [propCabinets, fetchedCabinets]);

    const [dynamicFields, setDynamicFields] = useState([]);
    const [loadedCabinetId, setLoadedCabinetId] = useState('');

    const [orgUsers, setOrgUsers] = useState([]);
    const [validationErrors, setValidationErrors] = useState([]);
    const [fieldErrors, setFieldErrors] = useState({});

    const loadSeqRef = useRef(0);

    // Always fetch all accessible cabinets across all workspaces for global cabinet search
    useEffect(() => {
        let cancelled = false;
        APIbridge.getList('Scanify Cabinet')
            .then((list) => {
                if (!cancelled) setFetchedCabinets(Array.isArray(list) ? list : []);
            })
            .catch(() => {
                if (!cancelled) setFetchedCabinets([]);
            })
            .finally(() => {
                if (!cancelled) setCabinetsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        APIbridge.getOrgUsers()
            .then((res) => {
                if (cancelled) return;
                const list = Array.isArray(res)
                    ? res
                    : (Array.isArray(res?.users) ? res.users : (Array.isArray(res?.data) ? res.data : []));
                setOrgUsers(list);
            })
            .catch(() => {
                if (!cancelled) setOrgUsers([]);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const cabId = String(filters.cabinet || '').trim();
        if (!cabId) return;

        const seq = ++loadSeqRef.current;

        Promise.all([
            APIbridge.client.get(`/schemas/cabinet/${cabId}`).catch(() => ({ data: null })),
            APIbridge.client.get(`/cabinets/${cabId}/documents`).catch(() => ({ data: [] })),
        ])
            .then(([schemaRes, docsRes]) => {
                if (seq !== loadSeqRef.current) return;
                const docs = Array.isArray(docsRes?.data) ? docsRes.data : [];
                const fields = extractCabinetFields(docs, schemaRes?.data || null);
                setDynamicFields(Array.isArray(fields) ? fields : []);
                setLoadedCabinetId(cabId);
            })
            .catch(() => {
                if (seq !== loadSeqRef.current) return;
                setDynamicFields([]);
                setLoadedCabinetId(cabId);
            });
    }, [filters.cabinet]);

    const activeCabId = String(filters.cabinet || '').trim();
    const fieldsLoading = Boolean(activeCabId) && loadedCabinetId !== activeCabId;
    const effectiveDynamicFields = activeCabId && loadedCabinetId === activeCabId ? dynamicFields : [];

    useEffect(() => {
        const handleKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [onClose]);

    const selectedCabinetObj = useMemo(
        () => cabinets.find((c) => String(c.name || c.id) === String(filters.cabinet)),
        [cabinets, filters.cabinet]
    );

    const handleCabinetChange = (newCabId) => {
        setValidationErrors([]);
        setFieldErrors({});
        setFilters((prev) => ({
            ...prev,
            cabinet: newCabId,
            indexFilters: {},
        }));
    };

    const updateIndexFilter = (field, patch) => {
        setValidationErrors([]);
        setFieldErrors((prev) => {
            const next = { ...prev };
            delete next[`index:${field.key}`];
            return next;
        });
        setFilters((prev) => {
            const current = prev.indexFilters?.[field.key] || {
                operator: '',
                value: '',
                valueTo: '',
                dataType: field.type || 'text',
                label: field.label || field.key,
            };
            const updated = {
                ...current,
                ...patch,
                dataType: field.type || current.dataType || 'text',
                label: field.label || current.label || field.key,
            };
            return {
                ...prev,
                indexFilters: {
                    ...(prev.indexFilters || {}),
                    [field.key]: updated,
                },
            };
        });
    };

    const updateProp = (patch, errorKey = null) => {
        setValidationErrors([]);
        if (errorKey) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next[errorKey];
                return next;
            });
        }
        setFilters((prev) => ({ ...prev, ...patch }));
    };

    const handleClear = () => {
        setValidationErrors([]);
        setFieldErrors({});
        setFilters(createEmptyCabinetSearchState(''));
    };

    const handleSubmit = (e) => {
        e?.preventDefault?.();
        const result = validateCabinetSearch(filters);
        if (!result.valid) {
            setValidationErrors(result.errors);
            setFieldErrors(result.fieldErrors);
            return;
        }
        onSearch?.(filters, selectedCabinetObj);
    };

    const cabinetOptions = useMemo(() => {
        const opts = [{ value: '', label: cabinetsLoading ? 'Loading cabinets...' : 'Select Cabinet...' }];
        (cabinets || []).forEach((c) => {
            const id = String(c.name || c.id);
            const label = c.cabinet_name || c.name;
            opts.push({
                value: id,
                label: c.workspace_name ? `${label} (${c.workspace_name})` : label,
            });
        });
        return opts;
    }, [cabinets, cabinetsLoading]);

    const userOptions = useMemo(() => {
        const opts = [{ value: '', label: 'Select User', aliases: [] }];
        (orgUsers || []).forEach((u) => {
            const identifier = u.username || u.email || u.name || String(u.id || '');
            if (!identifier) return;
            const fullName = u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim();
            const display = fullName || identifier;
            const aliases = [u.username, u.email, fullName, u.name, u.id ? String(u.id) : ''].filter(Boolean);
            opts.push({
                value: identifier,
                label: display !== identifier ? `${display} (${identifier})` : display,
                aliases,
            });
        });
        return opts;
    }, [orgUsers]);

    const textOpOptions = useMemo(
        () => [{ value: '', label: 'Select...' }, ...OPERATORS_BY_TYPE.text],
        []
    );
    const dateOpOptions = useMemo(
        () => [{ value: '', label: 'Select...' }, ...OPERATORS_BY_TYPE.date],
        []
    );

    const renderIndexValueInput = (field, current, hasError, isNoVal) => {
        const fType = field.type || 'text';
        const inputType = fType === 'number' ? 'number' : 'text';
        const step = fType === 'number' ? 'any' : undefined;
        const borderStyle = hasError ? 'border-rose-400' : 'border-slate-200 focus:border-indigo-500';

        if (fType === 'date') {
            if (current.operator === 'between') {
                return (
                    <div className="flex items-center gap-2">
                        <CustomDatePicker
                            value={current.value}
                            onChange={(val) => updateIndexFilter(field, { value: val })}
                            hasError={hasError}
                            className="flex-1 min-w-0"
                        />
                        <span className="text-xs text-slate-400 font-medium">to</span>
                        <CustomDatePicker
                            value={current.valueTo || ''}
                            onChange={(val) => updateIndexFilter(field, { valueTo: val })}
                            hasError={hasError}
                            className="flex-1 min-w-0"
                        />
                    </div>
                );
            }
            return (
                <CustomDatePicker
                    value={isNoVal ? '' : current.value}
                    onChange={(val) => updateIndexFilter(field, { value: val })}
                    disabled={isNoVal}
                    hasError={hasError}
                    placeholder={isNoVal ? 'No value required' : 'DD-MM-YYYY'}
                />
            );
        }

        if (current.operator === 'between') {
            return (
                <div className="flex items-center gap-2">
                    <input
                        type={inputType}
                        step={step}
                        value={current.value}
                        onChange={(e) => updateIndexFilter(field, { value: e.target.value })}
                        placeholder="From"
                        className={`flex-1 min-w-0 h-10 bg-white border rounded-xl px-3.5 text-sm outline-none ${borderStyle}`}
                    />
                    <span className="text-xs text-slate-400 font-medium">to</span>
                    <input
                        type={inputType}
                        step={step}
                        value={current.valueTo || ''}
                        onChange={(e) => updateIndexFilter(field, { valueTo: e.target.value })}
                        placeholder="To"
                        className={`flex-1 min-w-0 h-10 bg-white border rounded-xl px-3.5 text-sm outline-none ${borderStyle}`}
                    />
                </div>
            );
        }

        return (
            <input
                type={inputType}
                step={step}
                disabled={isNoVal}
                value={isNoVal ? '' : current.value}
                onChange={(e) => updateIndexFilter(field, { value: e.target.value })}
                placeholder={isNoVal ? 'No value required' : `Enter ${field.label.toLowerCase()}...`}
                className={`w-full h-10 bg-white border rounded-xl px-3.5 text-sm outline-none disabled:bg-slate-100 disabled:text-slate-400 ${borderStyle}`}
            />
        );
    };

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />

            <motion.form
                onSubmit={handleSubmit}
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ duration: 0.18 }}
                className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl border border-slate-200 relative z-10 flex flex-col overflow-hidden max-h-[90vh]"
            >
                {/* Modal Header */}
                <div className="bg-white border-b border-slate-200 px-5 sm:px-6 py-4 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 border border-primary-100 flex items-center justify-center shrink-0">
                            <FolderSearch size={19} />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">Document Search</h2>
                            <p className="text-xs text-slate-500 truncate">
                                {selectedCabinetObj
                                    ? `Cabinet: ${selectedCabinetObj.cabinet_name || selectedCabinetObj.name}`
                                    : 'Select a cabinet to search documents'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                        aria-label="Close Document Search"
                    >
                        <X size={19} />
                    </button>
                </div>

                {/* Modal Body */}
                <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
                    {validationErrors.length > 0 && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-rose-700">
                            <AlertCircle size={17} className="shrink-0 mt-0.5" />
                            <div className="text-xs sm:text-sm space-y-1">
                                <p className="font-bold">Please fix the following before searching:</p>
                                <ul className="list-disc pl-4 space-y-0.5">
                                    {validationErrors.map((err, idx) => (
                                        <li key={idx}>{err}</li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    )}

                    {/* 1. Cabinet Selection */}
                    <section className="space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
                                Cabinet Selection
                            </h3>
                            {Boolean(filters.cabinet) && !fieldsLoading && (
                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                                    {effectiveDynamicFields.length} index {effectiveDynamicFields.length === 1 ? 'field' : 'fields'}
                                </span>
                            )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-[165px_1fr] items-center gap-2 sm:gap-4">
                            <label className="text-sm font-bold text-slate-700">
                                Cabinet <span className="text-rose-500">*</span>
                            </label>
                            <CustomDropdown
                                options={cabinetOptions}
                                value={filters.cabinet}
                                onChange={handleCabinetChange}
                                disabled={cabinetsLoading}
                                placeholder={cabinetsLoading ? 'Loading cabinets...' : 'Select Cabinet...'}
                                className="w-full"
                                buttonClassName={fieldErrors.cabinet ? '!border-rose-400 !ring-2 !ring-rose-500/15' : ''}
                            />
                        </div>
                    </section>

                    {/* 2. Available Document Indexes (Shown after selecting a Cabinet) */}
                    {Boolean(filters.cabinet) && (
                        <section className="space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
                                    Available Document Indexes
                                </h3>
                                {fieldsLoading && (
                                    <span className="inline-flex items-center gap-1.5 text-xs text-indigo-600 font-medium">
                                        <Loader2 size={13} className="animate-spin" />
                                        Loading fields...
                                    </span>
                                )}
                            </div>

                            {fieldsLoading ? (
                                <div className="space-y-2.5 py-2">
                                    {[1, 2, 3].map((n) => (
                                        <div key={n} className="h-10 rounded-xl bg-slate-100 animate-pulse" />
                                    ))}
                                </div>
                            ) : effectiveDynamicFields.length === 0 ? (
                                <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-4 py-4 text-xs sm:text-sm text-slate-500">
                                    No schema or extracted index fields found for this cabinet yet. You can still filter using Document Properties below.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {effectiveDynamicFields.map((field) => {
                                        const fType = field.type || 'text';
                                        const ops = [
                                            { value: '', label: 'Select...' },
                                            ...(OPERATORS_BY_TYPE[fType] || OPERATORS_BY_TYPE.text),
                                        ];
                                        const current = filters.indexFilters?.[field.key] || {
                                            operator: '',
                                            value: '',
                                            valueTo: '',
                                        };
                                        const hasError = Boolean(fieldErrors[`index:${field.key}`]);
                                        const isNoVal = NO_VALUE_OPERATORS.has(current.operator);

                                        return (
                                            <div
                                                key={field.key}
                                                className="grid grid-cols-1 sm:grid-cols-[165px_160px_1fr] items-center gap-2 sm:gap-3"
                                            >
                                                <label className="text-sm font-bold text-slate-700 truncate" title={field.label}>
                                                    {field.label}
                                                </label>
                                                <CustomDropdown
                                                    options={ops}
                                                    value={current.operator}
                                                    onChange={(val) => updateIndexFilter(field, { operator: val })}
                                                    placeholder="Select..."
                                                    className="w-full"
                                                    buttonClassName={hasError ? '!border-rose-400' : ''}
                                                />

                                                {renderIndexValueInput(field, current, hasError, isNoVal)}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    )}

                    {/* 3. Document Properties */}
                    <section className="space-y-3">
                        <div className="border-b border-slate-100 pb-2">
                            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">
                                Document Properties
                            </h3>
                        </div>

                        <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-[165px_160px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">Document Name</label>
                                <CustomDropdown
                                    options={textOpOptions}
                                    value={filters.document_name_op}
                                    onChange={(val) => updateProp({ document_name_op: val }, 'document_name')}
                                    placeholder="Select..."
                                    className="w-full"
                                    buttonClassName={fieldErrors.document_name ? '!border-rose-400' : ''}
                                />
                                <input
                                    type="text"
                                    disabled={NO_VALUE_OPERATORS.has(filters.document_name_op)}
                                    value={NO_VALUE_OPERATORS.has(filters.document_name_op) ? '' : filters.document_name}
                                    onChange={(e) => updateProp({ document_name: e.target.value }, 'document_name')}
                                    placeholder="Enter document name..."
                                    className={`w-full h-10 bg-white border rounded-xl px-3.5 text-sm outline-none disabled:bg-slate-100 ${
                                        fieldErrors.document_name ? 'border-rose-400' : 'border-slate-200 focus:border-indigo-500'
                                    }`}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[165px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">Document Tags</label>
                                <input
                                    type="text"
                                    value={filters.tags}
                                    onChange={(e) => updateProp({ tags: e.target.value })}
                                    placeholder="Enter tags..."
                                    className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3.5 text-sm outline-none focus:border-indigo-500"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[165px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">Created By</label>
                                <CustomDropdown
                                    options={userOptions}
                                    value={filters.created_by}
                                    onChange={(val) => {
                                        const found = userOptions.find((o) => String(o.value) === String(val));
                                        updateProp({ created_by: val, created_by_aliases: found?.aliases || [] });
                                    }}
                                    placeholder="Select User"
                                    className="w-full"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[165px_160px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">Created On</label>
                                <CustomDropdown
                                    options={dateOpOptions}
                                    value={filters.created_on_op}
                                    onChange={(val) => updateProp({ created_on_op: val }, 'created_on')}
                                    placeholder="Select..."
                                    className="w-full"
                                    buttonClassName={fieldErrors.created_on ? '!border-rose-400' : ''}
                                />
                                {filters.created_on_op === 'between' ? (
                                    <div className="flex items-center gap-2">
                                        <CustomDatePicker
                                            value={filters.date_from}
                                            onChange={(val) => updateProp({ date_from: val }, 'created_on')}
                                            hasError={Boolean(fieldErrors.created_on)}
                                            className="flex-1 min-w-0"
                                        />
                                        <span className="text-xs text-slate-400">to</span>
                                        <CustomDatePicker
                                            value={filters.date_to}
                                            onChange={(val) => updateProp({ date_to: val }, 'created_on')}
                                            hasError={Boolean(fieldErrors.created_on)}
                                            className="flex-1 min-w-0"
                                        />
                                    </div>
                                ) : (
                                    <CustomDatePicker
                                        disabled={NO_VALUE_OPERATORS.has(filters.created_on_op)}
                                        value={NO_VALUE_OPERATORS.has(filters.created_on_op) ? '' : filters.date_from}
                                        onChange={(val) => updateProp({ date_from: val }, 'created_on')}
                                        hasError={Boolean(fieldErrors.created_on)}
                                    />
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[165px_160px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">Last Modified On</label>
                                <CustomDropdown
                                    options={dateOpOptions}
                                    value={filters.modified_on_op}
                                    onChange={(val) => updateProp({ modified_on_op: val }, 'modified_on')}
                                    placeholder="Select..."
                                    className="w-full"
                                    menuPlacement="top"
                                    buttonClassName={fieldErrors.modified_on ? '!border-rose-400' : ''}
                                />
                                {filters.modified_on_op === 'between' ? (
                                    <div className="flex items-center gap-2">
                                        <CustomDatePicker
                                            value={filters.modified_from}
                                            onChange={(val) => updateProp({ modified_from: val }, 'modified_on')}
                                            hasError={Boolean(fieldErrors.modified_on)}
                                            placement="top"
                                            className="flex-1 min-w-0"
                                        />
                                        <span className="text-xs text-slate-400">to</span>
                                        <CustomDatePicker
                                            value={filters.modified_to}
                                            onChange={(val) => updateProp({ modified_to: val }, 'modified_on')}
                                            hasError={Boolean(fieldErrors.modified_on)}
                                            placement="top"
                                            className="flex-1 min-w-0"
                                        />
                                    </div>
                                ) : (
                                    <CustomDatePicker
                                        disabled={NO_VALUE_OPERATORS.has(filters.modified_on_op)}
                                        value={NO_VALUE_OPERATORS.has(filters.modified_on_op) ? '' : filters.modified_from}
                                        onChange={(val) => updateProp({ modified_from: val }, 'modified_on')}
                                        hasError={Boolean(fieldErrors.modified_on)}
                                        placement="top"
                                    />
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[165px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">Last Modified By</label>
                                <CustomDropdown
                                    options={userOptions}
                                    value={filters.modified_by}
                                    onChange={(val) => {
                                        const found = userOptions.find((o) => String(o.value) === String(val));
                                        updateProp({ modified_by: val, modified_by_aliases: found?.aliases || [] });
                                    }}
                                    placeholder="Select User"
                                    menuPlacement="top"
                                    className="w-full"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[165px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">Workflow Status</label>
                                <CustomDropdown
                                    options={WORKFLOW_STATUS_OPTIONS}
                                    value={filters.workflow_status}
                                    onChange={(val) => updateProp({ workflow_status: val })}
                                    placeholder="Select..."
                                    menuPlacement="top"
                                    className="w-full"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[165px_1fr] items-center gap-2 sm:gap-3">
                                <label className="text-sm font-bold text-slate-700">AI Status</label>
                                <CustomDropdown
                                    options={AI_STATUS_OPTIONS}
                                    value={filters.status}
                                    onChange={(val) => updateProp({ status: val })}
                                    placeholder="Select..."
                                    menuPlacement="top"
                                    className="w-full"
                                />
                            </div>
                        </div>
                    </section>
                </div>

                {/* Modal Footer */}
                <div className="px-5 sm:px-6 py-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 shrink-0">
                    <button
                        type="button"
                        onClick={handleClear}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-800 transition-colors"
                    >
                        <RotateCcw size={14} />
                        Clear Filters
                    </button>
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold rounded-xl transition-colors shadow-sm"
                        >
                            <Search size={15} />
                            Search
                        </button>
                    </div>
                </div>
            </motion.form>
        </div>
    );
};

const CabinetSearchModal = ({ isOpen, onClose, onSearch, initialFilters = null, cabinets = null }) => {
    const content = (
        <AnimatePresence>
            {isOpen && (
                <CabinetSearchModalContent
                    onClose={onClose}
                    onSearch={onSearch}
                    initialFilters={initialFilters}
                    cabinets={cabinets}
                />
            )}
        </AnimatePresence>
    );

    if (typeof document === 'undefined') return content;
    return createPortal(content, document.body);
};

export default CabinetSearchModal;
