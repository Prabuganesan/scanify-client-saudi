export const CABINET_SEARCH_STORAGE_KEY = 'scanify_pending_cabinet_search';

export const OPERATORS_BY_TYPE = {
    text: [
        { value: 'contains', label: 'Contains' },
        { value: 'equals', label: 'Equals' },
        { value: 'starts_with', label: 'Starts With' },
        { value: 'ends_with', label: 'Ends With' },
        { value: 'not_equals', label: 'Not Equals' },
        { value: 'is_empty', label: 'Is Empty' },
        { value: 'is_not_empty', label: 'Is Not Empty' },
    ],
    number: [
        { value: 'equals', label: 'Equals (=)' },
        { value: 'not_equals', label: 'Not Equals (≠)' },
        { value: 'gt', label: 'Greater Than (>)' },
        { value: 'gte', label: 'Greater or Equal (≥)' },
        { value: 'lt', label: 'Less Than (<)' },
        { value: 'lte', label: 'Less or Equal (≤)' },
        { value: 'between', label: 'Between' },
        { value: 'is_empty', label: 'Is Empty' },
        { value: 'is_not_empty', label: 'Is Not Empty' },
    ],
    date: [
        { value: 'equals', label: 'On Date' },
        { value: 'before', label: 'Before' },
        { value: 'after', label: 'After' },
        { value: 'between', label: 'Between' },
        { value: 'is_empty', label: 'Is Empty' },
        { value: 'is_not_empty', label: 'Is Not Empty' },
    ],
    boolean: [
        { value: 'equals', label: 'Equals' },
        { value: 'is_empty', label: 'Is Empty' },
        { value: 'is_not_empty', label: 'Is Not Empty' },
    ],
};

export const createEmptyCabinetSearchState = (cabinetId = '') => ({
    cabinet: cabinetId ? String(cabinetId) : '',
    indexFilters: {},
    document_name_op: '',
    document_name: '',
    tags: '',
    created_by: '',
    created_by_aliases: [],
    created_on_op: '',
    date_from: '',
    date_to: '',
    modified_on_op: '',
    modified_from: '',
    modified_to: '',
    modified_by: '',
    modified_by_aliases: [],
    workflow_status: '',
    status: '',
});

const NO_VALUE_OPERATORS = new Set(['is_empty', 'is_not_empty']);

function validateDateRangeFilter({ label, errorKey, operator, fromVal, toVal, errors, fieldErrors }) {
    const op = String(operator || '').trim();
    const from = String(fromVal || '').trim();
    const to = String(toVal || '').trim();

    if (!op && (from || to)) {
        const msg = `${label} has a date entered — please select an operator.`;
        errors.push(msg);
        fieldErrors[errorKey] = msg;
        return;
    }
    if (!op || NO_VALUE_OPERATORS.has(op)) return;

    if (!from) {
        const msg = `${label} requires a date for the selected operator.`;
        errors.push(msg);
        fieldErrors[errorKey] = msg;
    } else if (op === 'between' && !to) {
        const msg = `${label} requires both start and end dates for "Between".`;
        errors.push(msg);
        fieldErrors[errorKey] = msg;
    } else if (op === 'between' && from > to) {
        const msg = `${label} start date cannot be after end date.`;
        errors.push(msg);
        fieldErrors[errorKey] = msg;
    }
}

export function validateCabinetSearch(filters = {}) {
    const errors = [];
    const fieldErrors = {};

    if (!String(filters.cabinet || '').trim()) {
        const msg = 'Please select a Cabinet before executing search.';
        errors.push(msg);
        fieldErrors.cabinet = msg;
    }

    const indexFilters = filters.indexFilters || {};
    Object.entries(indexFilters).forEach(([key, cfg]) => {
        if (!cfg || typeof cfg !== 'object') return;
        const op = String(cfg.operator || '').trim();
        const val = String(cfg.value ?? '').trim();
        const valTo = String(cfg.valueTo ?? '').trim();
        const label = cfg.label || key;
        const dataType = cfg.dataType || 'text';

        if (!op && (val || valTo)) {
            const msg = `"${label}" has a value entered — please select an operator.`;
            errors.push(msg);
            fieldErrors[`index:${key}`] = msg;
            return;
        }

        if (op && !NO_VALUE_OPERATORS.has(op)) {
            if (!val) {
                const msg = `"${label}" requires a value for the selected operator.`;
                errors.push(msg);
                fieldErrors[`index:${key}`] = msg;
                return;
            }
            if (op === 'between' && !valTo) {
                const msg = `"${label}" requires both start and end values for "Between".`;
                errors.push(msg);
                fieldErrors[`index:${key}`] = msg;
                return;
            }
            if (dataType === 'number') {
                if (Number.isNaN(Number(val))) {
                    const msg = `"${label}" must be a valid number.`;
                    errors.push(msg);
                    fieldErrors[`index:${key}`] = msg;
                    return;
                }
                if (op === 'between') {
                    if (Number.isNaN(Number(valTo))) {
                        const msg = `"${label}" end value must be a valid number.`;
                        errors.push(msg);
                        fieldErrors[`index:${key}`] = msg;
                        return;
                    }
                    if (Number(val) > Number(valTo)) {
                        const msg = `"${label}" minimum value cannot exceed maximum value.`;
                        errors.push(msg);
                        fieldErrors[`index:${key}`] = msg;
                        return;
                    }
                }
            }
            if (dataType === 'date' && op === 'between' && val > valTo) {
                const msg = `"${label}" start date cannot be after end date.`;
                errors.push(msg);
                fieldErrors[`index:${key}`] = msg;
            }
        }
    });

    const docNameOp = String(filters.document_name_op || '').trim();
    const docNameVal = String(filters.document_name || '').trim();
    if (docNameOp && !NO_VALUE_OPERATORS.has(docNameOp) && !docNameVal) {
        const msg = 'Document Name requires a value for the selected operator.';
        errors.push(msg);
        fieldErrors.document_name = msg;
    } else if (!docNameOp && docNameVal) {
        const msg = 'Document Name has a value entered — please select an operator.';
        errors.push(msg);
        fieldErrors.document_name = msg;
    }

    validateDateRangeFilter({
        label: 'Created On',
        errorKey: 'created_on',
        operator: filters.created_on_op,
        fromVal: filters.date_from,
        toVal: filters.date_to,
        errors,
        fieldErrors,
    });

    validateDateRangeFilter({
        label: 'Last Modified On',
        errorKey: 'modified_on',
        operator: filters.modified_on_op,
        fromVal: filters.modified_from,
        toVal: filters.modified_to,
        errors,
        fieldErrors,
    });

    return {
        valid: errors.length === 0,
        errors,
        fieldErrors,
    };
}

export function parseExtractionObject(doc) {
    if (!doc) return {};
    let raw = doc.extraction_data ?? doc.ai_response_log ?? {};
    if (typeof raw === 'string') {
        try {
            let cleaned = raw.trim();
            if (cleaned.startsWith('```json')) cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
            else if (cleaned.startsWith('```')) cleaned = cleaned.replace(/^```\s*/, '').replace(/```$/, '').trim();
            raw = JSON.parse(cleaned || '{}');
        } catch {
            return {};
        }
    }
    if (raw && typeof raw === 'object' && typeof raw.text === 'string') {
        try {
            let inner = raw.text.trim();
            if (inner.includes('```json')) inner = inner.replace(/```json/gi, '').replace(/```/g, '').trim();
            else if (inner.includes('```')) inner = inner.replace(/```/g, '').trim();
            return JSON.parse(inner || '{}');
        } catch {
            return raw;
        }
    }
    return raw && typeof raw === 'object' ? raw : {};
}

const normalizeKeyName = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function resolveDocumentFieldValue(doc, fieldKey) {
    if (!doc) return undefined;

    const keyLower = String(fieldKey || '').toLowerCase();
    if (keyLower === 'accuracy' || keyLower === 'confidence') {
        if (doc.confidence !== undefined && doc.confidence !== null) {
            return doc.confidence;
        }
    }

    const ext = parseExtractionObject(doc);
    if (!ext || typeof ext !== 'object') return undefined;

    const parts = String(fieldKey || '').split('.');
    let current = ext;
    let foundPath = true;
    for (const part of parts) {
        if (current && typeof current === 'object' && part in current) {
            current = current[part];
        } else {
            foundPath = false;
            break;
        }
    }
    if (foundPath && current !== undefined && current !== null && typeof current !== 'object') {
        return current;
    }

    if (Array.isArray(ext.fields)) {
        const targetNorm = normalizeKeyName(fieldKey);
        const match = ext.fields.find((f) => {
            const k = String(f?.field_key || f?.key || f?.name || f?.label || '');
            return k.toLowerCase() === keyLower || normalizeKeyName(k) === targetNorm;
        });
        if (match) return match.value ?? match.field_value;
    }

    const leafPart = parts[parts.length - 1] || '';
    const leafLower = leafPart.toLowerCase();
    const leafNorm = normalizeKeyName(leafPart);
    const fullNorm = normalizeKeyName(fieldKey);

    const findRecursive = (obj, depth = 0) => {
        if (!obj || typeof obj !== 'object' || depth > 5) return undefined;
        if (Array.isArray(obj)) return undefined;
        for (const [k, v] of Object.entries(obj)) {
            const kLower = k.toLowerCase();
            const kNorm = normalizeKeyName(k);
            if (
                (kLower === keyLower || kLower === leafLower || kNorm === fullNorm || kNorm === leafNorm) &&
                v !== null &&
                v !== undefined &&
                typeof v !== 'object'
            ) {
                return v;
            }
        }
        for (const v of Object.values(obj)) {
            if (v && typeof v === 'object' && !Array.isArray(v)) {
                const nested = findRecursive(v, depth + 1);
                if (nested !== undefined) return nested;
            }
        }
        return undefined;
    };

    return findRecursive(ext);
}

const toComparableDateString = (raw) => {
    if (!raw) return '';
    const s = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const ddmmyyyy = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;

    const d = new Date(s);
    if (Number.isNaN(d.getTime())) {
        return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
    }
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

export function evaluateOperator(rawValue, operator, filterVal, filterValTo, dataType = 'text') {
    const isEmpty = rawValue === undefined || rawValue === null || String(rawValue).trim() === '';
    if (operator === 'is_empty') return isEmpty;
    if (operator === 'is_not_empty') return !isEmpty;
    if (isEmpty) return false;

    if (dataType === 'number') {
        const cleaned = String(rawValue).replace(/[^0-9.-]/g, '');
        if (!cleaned || cleaned === '-' || cleaned === '.') return false;
        const num = Number(cleaned);
        const target = Number(filterVal);
        if (Number.isNaN(num) || Number.isNaN(target)) return false;
        if (operator === 'equals') return num === target;
        if (operator === 'not_equals') return num !== target;
        if (operator === 'gt') return num > target;
        if (operator === 'gte') return num >= target;
        if (operator === 'lt') return num < target;
        if (operator === 'lte') return num <= target;
        if (operator === 'between') {
            const targetTo = Number(filterValTo);
            if (Number.isNaN(targetTo)) return false;
            return num >= target && num <= targetTo;
        }
        return false;
    }

    if (dataType === 'date') {
        const docDate = toComparableDateString(rawValue);
        const fDate = toComparableDateString(filterVal);
        if (!docDate || !fDate) return false;
        if (operator === 'equals') return docDate === fDate;
        if (operator === 'before') return docDate < fDate;
        if (operator === 'after') return docDate > fDate;
        if (operator === 'between') {
            const fDateTo = toComparableDateString(filterValTo);
            if (!fDateTo) return false;
            return docDate >= fDate && docDate <= fDateTo;
        }
        return false;
    }

    if (dataType === 'boolean') {
        const normBool = (v) => {
            const s = String(v).toLowerCase().trim();
            if (['true', '1', 'yes'].includes(s)) return 'true';
            if (['false', '0', 'no'].includes(s)) return 'false';
            return s;
        };
        if (operator === 'equals') return normBool(rawValue) === normBool(filterVal);
        return false;
    }

    const strVal = String(rawValue).toLowerCase();
    const targetStr = String(filterVal || '').toLowerCase().trim();
    if (operator === 'contains') return strVal.includes(targetStr);
    if (operator === 'equals') return strVal === targetStr;
    if (operator === 'not_equals') return strVal !== targetStr;
    if (operator === 'starts_with') return strVal.startsWith(targetStr);
    if (operator === 'ends_with') return strVal.endsWith(targetStr);
    return true;
}

export function matchesCabinetSearchFilters(doc, filters = {}) {
    if (!doc) return false;

    if (filters.cabinet && String(doc.cabinet) !== String(filters.cabinet)) {
        return false;
    }

    const indexFilters = filters.indexFilters || {};
    for (const [key, cfg] of Object.entries(indexFilters)) {
        if (!cfg || !cfg.operator) continue;
        const val = resolveDocumentFieldValue(doc, key);
        if (!evaluateOperator(val, cfg.operator, cfg.value, cfg.valueTo, cfg.dataType || 'text')) {
            return false;
        }
    }

    if (filters.document_name_op) {
        if (!evaluateOperator(doc.document_name, filters.document_name_op, filters.document_name, '', 'text')) {
            return false;
        }
    } else if (filters.document_name) {
        if (!String(doc.document_name || '').toLowerCase().includes(String(filters.document_name).toLowerCase())) {
            return false;
        }
    }

    if (filters.tags && !String(doc.tags || '').toLowerCase().includes(String(filters.tags).toLowerCase().trim())) {
        return false;
    }

    if (filters.created_by) {
        const ownerStr = String(doc.owner || '').toLowerCase().trim();
        const candidates = [filters.created_by, ...(filters.created_by_aliases || [])]
            .map((c) => String(c || '').toLowerCase().trim())
            .filter(Boolean);
        if (!candidates.includes(ownerStr)) {
            return false;
        }
    }

    if (filters.created_on_op) {
        if (!evaluateOperator(doc.creation, filters.created_on_op, filters.date_from, filters.date_to, 'date')) {
            return false;
        }
    } else {
        const docDate = toComparableDateString(doc.creation);
        if (filters.date_from && (!docDate || docDate < filters.date_from)) return false;
        if (filters.date_to && (!docDate || docDate > filters.date_to)) return false;
    }

    if (filters.modified_on_op) {
        const modDate = doc.updated_at || doc.creation;
        if (!evaluateOperator(modDate, filters.modified_on_op, filters.modified_from, filters.modified_to, 'date')) {
            return false;
        }
    }

    if (filters.modified_by) {
        const modBy = String(doc.modified_by || '').toLowerCase().trim();
        const candidates = [filters.modified_by, ...(filters.modified_by_aliases || [])]
            .map((c) => String(c || '').toLowerCase().trim())
            .filter(Boolean);
        if (!candidates.includes(modBy)) {
            return false;
        }
    }

    if (filters.status && doc.ai_status !== filters.status) return false;
    if (filters.workflow_status && doc.workflow_status !== filters.workflow_status) return false;

    return true;
}

export function countActiveCabinetFilters(filters = {}) {
    let count = 0;
    if (filters.cabinet) count += 1;
    Object.values(filters.indexFilters || {}).forEach((cfg) => {
        if (cfg?.operator) count += 1;
    });
    if (filters.document_name_op || filters.document_name) count += 1;
    if (filters.tags) count += 1;
    if (filters.created_by) count += 1;
    if (filters.created_on_op || filters.date_from || filters.date_to) count += 1;
    if (filters.modified_on_op || filters.modified_from || filters.modified_to) count += 1;
    if (filters.modified_by) count += 1;
    if (filters.workflow_status) count += 1;
    if (filters.status) count += 1;
    return count;
}
