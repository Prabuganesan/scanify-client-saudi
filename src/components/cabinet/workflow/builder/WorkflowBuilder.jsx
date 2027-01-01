import WorkflowHelpModal from './WorkflowHelpModal';
import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import APIbridge from '../../../../services/APIbridge';
import { useApp } from '../../../../context/AppContext';
import { workflowService } from '../services/workflowService';
import { getWorkflowNameError, WORKFLOW_DESC_MAX_LENGTH, WORKFLOW_NAME_MAX_LENGTH } from '../utils/validation';
import AutoResizeTextarea from '../../../common/AutoResizeTextarea';
import { extractCabinetFields } from '../utils/cabinetFields';
import {
  Check, CheckCircle2, AlertCircle, AlertTriangle, ArrowLeft, ArrowRight, Zap,
  Plus, Clock, X, FileText, ChevronLeft, ChevronRight, ChevronDown, Hash, Calendar, ToggleLeft,
  Users, Layers, Workflow, Trash2, Edit2, Sparkles, Folder, Settings,
  GripVertical, ZoomIn, ZoomOut, RotateCcw, RefreshCw, GitFork, GitBranch, Search,
  Ban, Play, Bell, Route, HelpCircle
} from 'lucide-react';

const BUILDER_STEPS = [
  { id: 1, label: 'Configure Fields' },
  { id: 2, label: 'Design Workflow' },
  { id: 3, label: 'Configure' }
];

const BASE_TRIGGER_CATALOG = [
  { id: 'doc_uploaded', trigger_type: 'upload', trigger_status: null, label: 'When document is uploaded', desc: 'Triggers automatically when a new document is uploaded into this cabinet' },
  { id: 'status_qc_completed', trigger_type: 'status_change', trigger_status: 'QC Completed', label: 'When status changes to QC Completed', desc: 'Triggers when a reviewer finishes verifying document fields and completes QC' },
  { id: 'erp_pushed', trigger_type: 'erp_push', trigger_status: null, label: 'When document is ERP pushed', desc: 'Triggers when extracted document data is posted/synced to ERP (Tally, SAP, etc.)' },
  { id: 'doc_trash', trigger_type: 'trash', trigger_status: null, label: 'When document is moved to trash', desc: 'Triggers when a document is moved to the recycle / trash bin' },
  { id: 'manual_trigger', trigger_type: 'manual', trigger_status: null, label: 'Manual Trigger', desc: 'Initiates workflow manually when an authorized user clicks Trigger Workflow in Workflow History' },
];

const CONDITION_OPERATOR_OPTIONS = [
  { value: '=', label: 'Equals (=)' },
  { value: '!=', label: 'Not equals (!=)' },
  { value: 'between', label: 'Between min and max' },
  { value: '>', label: 'Greater than (>)' },
  { value: '<', label: 'Less than (<)' },
  { value: '>=', label: 'Greater than or equal (>=)' },
  { value: '<=', label: 'Less than or equal (<=)' },
  { value: 'contains', label: 'Contains text' },
  { value: 'not_contains', label: 'Does not contain' },
  { value: 'starts_with', label: 'Starts with' },
  { value: 'is_empty', label: 'Is empty / missing' },
  { value: 'is_not_empty', label: 'Is available (not empty)' },
];

const NUMBER_ALLOWED_OPERATORS = ['=', '!=', 'between', '>', '<', '>=', '<=', 'is_empty', 'is_not_empty'];
const DATE_ALLOWED_OPERATORS = ['=', '!=', 'between', '>', '<', '>=', '<=', 'is_empty', 'is_not_empty'];
const BOOLEAN_ALLOWED_OPERATORS = ['=', '!=', 'is_empty', 'is_not_empty'];
const TEXT_ALLOWED_OPERATORS = ['=', '!=', 'contains', 'not_contains', 'starts_with', 'is_empty', 'is_not_empty'];

const normalizeRuleFieldType = (rawType) => {
  const t = String(rawType || '').trim().toLowerCase();
  if (!t) return null;
  if (['number', 'numeric', 'int', 'integer', 'float', 'decimal', 'currency', 'amount'].includes(t)) return 'number';
  if (['date', 'datetime', 'timestamp'].includes(t)) return 'date';
  if (['boolean', 'bool'].includes(t)) return 'boolean';
  return 'text';
};

const findMatchingCabinetField = (fieldRef, availableFields = []) => {
  if (!fieldRef) return null;
  const refObj = typeof fieldRef === 'object' ? fieldRef : null;
  const searchKey = String(
    refObj ? (refObj.fieldKey || refObj.key || refObj.field || refObj.label || '') : fieldRef
  ).trim().toLowerCase();
  if (!searchKey) return null;
  return (availableFields || []).find(
    (f) => String(f.key || '').trim().toLowerCase() === searchKey || String(f.label || '').trim().toLowerCase() === searchKey
  ) || null;
};

const resolveFieldType = (fieldRef, availableFields = []) => {
  if (!fieldRef) return 'text';
  const refObj = typeof fieldRef === 'object' ? fieldRef : null;
  const match = findMatchingCabinetField(fieldRef, availableFields);
  return normalizeRuleFieldType(match?.type) || normalizeRuleFieldType(refObj?.type) || 'text';
};

const getOperatorsForFieldType = (fieldType = 'text') => {
  const t = String(fieldType || 'text').toLowerCase();
  const allowed = t === 'number'
    ? NUMBER_ALLOWED_OPERATORS
    : t === 'date'
      ? DATE_ALLOWED_OPERATORS
      : t === 'boolean'
        ? BOOLEAN_ALLOWED_OPERATORS
        : TEXT_ALLOWED_OPERATORS;
  return CONDITION_OPERATOR_OPTIONS.filter((opt) => allowed.includes(opt.value));
};

const isOperatorValidForFieldType = (operator, fieldType = 'text') => {
  const op = String(operator || '=').trim().toLowerCase();
  return getOperatorsForFieldType(fieldType).some((opt) => opt.value === op);
};

const parseStrictNumberValue = (raw) => {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || /[a-zA-Z]/.test(str)) return null;
  const stripped = str.replace(/[₹$€£¥,\s]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(stripped)) return null;
  const num = Number(stripped);
  return Number.isFinite(num) ? num : null;
};

const parseStrictDateValue = (raw) => {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || parseStrictNumberValue(str) !== null) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
  if (iso) {
    const yr = Number(iso[1]);
    const mo = Number(iso[2]);
    const dy = Number(iso[3]);
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return Date.UTC(yr, mo - 1, dy);
    }
    return null;
  }
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(str);
  if (dmy) {
    const dy = Number(dmy[1]);
    const mo = Number(dmy[2]);
    const yr = Number(dmy[3]);
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return Date.UTC(yr, mo - 1, dy);
    }
  }
  return null;
};

const validateRuleValueAndSchema = (rule, availableFields = []) => {
  const fieldLabel = rule?.field || rule?.fieldKey || 'field';
  const fieldMeta = findMatchingCabinetField(rule, availableFields);
  const fieldType = resolveFieldType(rule, availableFields);
  const op = String(rule?.operator || '=').trim().toLowerCase();

  if (!isOperatorValidForFieldType(op, fieldType)) {
    return `Invalid operator "${rule?.operator || '='}" for selected ${fieldType} field "${fieldLabel}".`;
  }
  if (['is_empty', 'is_not_empty'].includes(op)) {
    return '';
  }

  if (op === 'between') {
    const v1 = String(rule?.val1 ?? '').trim();
    const v2 = String(rule?.val2 ?? '').trim();
    if (!v1 || !v2) {
      return `Condition "${fieldLabel} between" requires both Min and Max values.`;
    }
    if (fieldType === 'number') {
      const n1 = parseStrictNumberValue(v1);
      const n2 = parseStrictNumberValue(v2);
      if (n1 === null || n2 === null) {
        return `"${fieldLabel}" requires valid numeric Min and Max values.`;
      }
      if (n1 >= n2) {
        return `Invalid range for "${fieldLabel}": Min value (${v1}) must be less than Max value (${v2}).`;
      }
      const schemaRules = fieldMeta?.schemaRules;
      if (schemaRules?.min !== undefined && (n1 < schemaRules.min || n2 < schemaRules.min)) {
        return `"${fieldLabel}" values cannot be less than schema minimum (${schemaRules.min}).`;
      }
      if (schemaRules?.max !== undefined && (n1 > schemaRules.max || n2 > schemaRules.max)) {
        return `"${fieldLabel}" values cannot exceed schema maximum (${schemaRules.max}).`;
      }
    } else if (fieldType === 'date') {
      const d1 = parseStrictDateValue(v1);
      const d2 = parseStrictDateValue(v2);
      if (d1 === null || d2 === null) {
        return `"${fieldLabel}" requires valid Min and Max dates.`;
      }
      if (d1 >= d2) {
        return `Invalid date range for "${fieldLabel}": Min date (${v1}) must be earlier than Max date (${v2}).`;
      }
    }
    return '';
  }

  const singleVal = String(rule?.value ?? '').trim();
  if (!singleVal) {
    return `Condition value is required for "${fieldLabel}".`;
  }
  if (fieldType === 'number') {
    const n = parseStrictNumberValue(singleVal);
    if (n === null) {
      return `"${fieldLabel}" requires a valid numeric value (text is not allowed).`;
    }
    const schemaRules = fieldMeta?.schemaRules;
    if (schemaRules?.min !== undefined && n < schemaRules.min) {
      return `"${fieldLabel}" cannot be less than schema minimum (${schemaRules.min}).`;
    }
    if (schemaRules?.max !== undefined && n > schemaRules.max) {
      return `"${fieldLabel}" cannot exceed schema maximum (${schemaRules.max}).`;
    }
  } else if (fieldType === 'date') {
    if (parseStrictDateValue(singleVal) === null) {
      return `"${fieldLabel}" requires a valid date value (YYYY-MM-DD).`;
    }
  } else if (fieldType === 'boolean') {
    if (!['true', 'false'].includes(singleVal.toLowerCase())) {
      return `"${fieldLabel}" requires a boolean value (True or False).`;
    }
  } else if (fieldMeta?.schemaRules?.pattern) {
    try {
      const re = new RegExp(fieldMeta.schemaRules.pattern);
      if (!re.test(singleVal)) {
        return `"${fieldLabel}" value does not match schema pattern (${fieldMeta.schemaRules.pattern}).`;
      }
    } catch { /* ignore invalid regex in schema */ }
  }
  return '';
};

function CustomSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  hasError = false,
  className = '',
  buttonClassName = '',
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Search...'
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const selectedOpt = options.find(o => String(o.value) === String(value));
  const filteredOpts = searchable && searchTerm.trim()
    ? options.filter(o =>
      String(o.label || '').toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
      String(o.value || '').toLowerCase().includes(searchTerm.trim().toLowerCase())
    )
    : options;

  return (
    <div className={`relative ${className}`} ref={ref}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(prev => {
          if (prev) setSearchTerm('');
          return !prev;
        })}
        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold outline-none transition-all flex items-center justify-between cursor-pointer ${hasError
          ? 'border-rose-400 bg-rose-50/30 text-rose-700 focus:border-rose-500'
          : 'border-slate-300 hover:border-slate-400 focus:border-blue-500 bg-white text-slate-800'
          } ${disabled ? 'opacity-60 cursor-not-allowed bg-slate-50' : ''} ${buttonClassName}`}
      >
        <span className={`truncate mr-2 ${!selectedOpt || selectedOpt.value === '' ? 'text-slate-400 font-medium' : 'text-slate-800'}`}>
          {selectedOpt ? selectedOpt.label : placeholder}
        </span>
        <ChevronDown
          size={14}
          className={`text-slate-400 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-blue-600' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1.5 w-full min-w-[180px] bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden animate-fadeIn">
          {searchable && (
            <div className="p-2 border-b border-slate-100 bg-slate-50/80">
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={searchPlaceholder}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  className="w-full pl-7 pr-6 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 outline-none focus:border-blue-500"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSearchTerm('');
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="max-h-56 overflow-y-auto custom-scrollbar p-1">
            {filteredOpts.length === 0 ? (
              <div className="px-3 py-2.5 text-[11px] text-slate-400 text-center font-medium">
                No matching options
              </div>
            ) : (
              filteredOpts.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      setSearchTerm('');
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-between cursor-pointer ${isSelected
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    <span className="truncate mr-2">{opt.label}</span>
                    {isSelected && <Check size={13} className="text-blue-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function WorkflowBuilder({
  wfId,
  isActive = false,
  name,
  setName,
  description,
  setDescription,
  mode,
  setMode,
  combinator,
  setConditions,
  conditionalLevels = [],
  setConditionalLevels,
  uiSteps = [],
  approvalMode = 'any',
  rejectionPolicy = 'stop',
  setRejectionPolicy,
  autoTriggerExisting = false,
  setAutoTriggerExisting,
  workflows = [],
  users = [],
  onRefreshUsers,
  cabinetFields = [],
  cabinetsList = [],
  cabinetId = '',
  cabinetName = '',
  onClearErrors,
  onAddConditionRule,
  onRemoveConditionRule,
  onUpdateConditionRule,
  onAddUiStep,
  onInsertUiStepAt,
  onRemoveUiStep,
  onUpdateUiStep,
  onSaveWorkflow,
  onBack,
  isPublishing = false,
  initialCanvasLayout = null
}) {
  const [currentStep, setCurrentStep] = useState(1);
  const [fieldSearchQuery, setFieldSearchQuery] = useState('');
  const [step1Attempted, setStep1Attempted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [retryingUsers, setRetryingUsers] = useState(false);

  const retryLoadUsersIfEmpty = useCallback((force = false) => {
    if ((!force && Array.isArray(users) && users.length > 0) || typeof onRefreshUsers !== 'function') {
      return;
    }
    setRetryingUsers(true);
    Promise.resolve(onRefreshUsers()).finally(() => {
      setRetryingUsers(false);
    });
  }, [users, onRefreshUsers]);

  // Top Custom Alert Banner notification state
  const [topAlert, setTopAlert] = useState(null);
  const topAlertTimerRef = useRef(null);

  const showCustomAlert = useCallback((message, type = 'error') => {
    if (topAlertTimerRef.current) clearTimeout(topAlertTimerRef.current);
    setTopAlert({ message, type });
    topAlertTimerRef.current = setTimeout(() => {
      setTopAlert(null);
    }, 4500);
  }, []);

  const { showToast } = useApp() || {};

  // Formatted Cabinet dropdown options for CustomSelect
  const cabinetOptions = useMemo(() => {
    const opts = [{ value: '', label: '-- Select Cabinet --' }];
    (cabinetsList || []).forEach((c) => {
      const val = c.name || String(c.id);
      opts.push({
        value: val,
        label: c.cabinet_name || c.name || String(c.id)
      });
    });
    return opts;
  }, [cabinetsList]);

  // Helper to find a cabinet by ID, slug, or display name
  const findCabinet = useCallback((val) => {
    if (!val) return null;
    const str = String(val).trim().toLowerCase();
    return (cabinetsList || []).find(c =>
      String(c.id).trim().toLowerCase() === str ||
      String(c.name || '').trim().toLowerCase() === str ||
      String(c.cabinet_name || '').trim().toLowerCase() === str
    ) || null;
  }, [cabinetsList]);

  // Determine whether workflow is File-Based (Always execute sequence) or Rule-Based (Based on Condition)
  const isFileBased = mode === 'Always' || mode === 'file' || mode === 'File Based' || mode === 'file-based' || mode === 'file_based';

  // Multi-cabinet selection state (supports N cabinets for File-Based and general routing)
  const [selectedCabinetIds, setSelectedCabinetIds] = useState(() => {
    // Preserve active cabinet when editing or creating from a filtered cabinet view
    if (cabinetId && cabinetId !== 'all') {
      const match = findCabinet(cabinetId) || findCabinet(cabinetName);
      if (match) return [String(match.id)];
      return [String(cabinetId)];
    }
    // For a new workflow, only auto-select if there is exactly 1 cabinet total
    if (!wfId && cabinetsList && cabinetsList.length === 1) {
      const single = cabinetsList[0];
      return [String(single.id)];
    }
    // Multiple cabinets exist: default to unselected ("-- Select Cabinet --")
    return [];
  });

  // Keep selectedCabinetIds in sync with cabinetId / cabinetName prop ONLY when editing an existing workflow
  useEffect(() => {
    if (!wfId) return;
    const t = setTimeout(() => {
      const match = findCabinet(cabinetId) || findCabinet(cabinetName);
      if (match) {
        setSelectedCabinetIds([String(match.id)]);
      } else if (cabinetId && cabinetId !== 'all') {
        setSelectedCabinetIds([String(cabinetId)]);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [wfId, cabinetId, cabinetName, findCabinet]);

  // Derived current selected cabinet (string ID or name)
  const currentSelectedCabinet = useMemo(() => {
    if (selectedCabinetIds && selectedCabinetIds.length > 0 && selectedCabinetIds[0] !== '') {
      return selectedCabinetIds[0];
    }
    if (wfId && cabinetId && cabinetId !== 'all' && String(cabinetId).trim() !== '') {
      return cabinetId;
    }
    if (!wfId && cabinetsList && cabinetsList.length === 1) {
      return cabinetsList[0].name || String(cabinetsList[0].id);
    }
    return '';
  }, [selectedCabinetIds, wfId, cabinetId, cabinetsList]);

  const isCabinetSelected = Boolean(
    currentSelectedCabinet &&
    currentSelectedCabinet !== 'all' &&
    String(currentSelectedCabinet).trim() !== ''
  );

  const isNameDuplicate = useMemo(() => {
    if (!name || !name.trim()) return false;
    const cleanName = name.trim().toLowerCase();
    const targetCab = selectedCabinetIds?.[0] || (cabinetId !== 'all' ? cabinetId : null);
    const cabObj = findCabinet(targetCab);
    const targetIdStr = cabObj ? String(cabObj.id) : (targetCab ? String(targetCab) : null);
    const targetNameStr = cabObj ? String(cabObj.name || '').toLowerCase() : null;

    return (workflows || []).some(w => {
      if (wfId && String(w.id) === String(wfId)) return false;
      if (String(w.name || '').trim().toLowerCase() !== cleanName) return false;
      if (targetIdStr) {
        const wCabId = String(w.cabinet_id || w.cabinetId || '');
        const wCabName = String(w.cabinet_name || w.cabinetName || '').toLowerCase();
        return wCabId === targetIdStr || (targetNameStr && wCabName === targetNameStr);
      }
      return true;
    });
  }, [name, workflows, wfId, selectedCabinetIds, cabinetId, findCabinet]);

  const nameLength = (name || '').trim().length;
  const nameRuleError = useMemo(
    () => getWorkflowNameError(name, { requiredMessage: 'Workflow Name is mandatory.' }),
    [name]
  );
  const showNameRuleError = Boolean(
    !isNameDuplicate && nameRuleError && (step1Attempted || nameTouched || nameLength > 25)
  );
  const descLength = (description || '').trim().length;
  const isDescTooLong = descLength > 200;
  const isNameValid = Boolean(!nameRuleError && !isNameDuplicate);

  const validateAndProceedToStep2 = () => {
    setStep1Attempted(true);
    if (nameRuleError) {
      showCustomAlert(nameRuleError, 'error');
      showToast?.(nameRuleError, 'error');
      return;
    }
    if (isDescTooLong) {
      showCustomAlert(`Description cannot exceed 200 characters (currently ${descLength}).`, 'error');
      showToast?.(`Description cannot exceed 200 characters (currently ${descLength}).`, 'error');
      return;
    }
    if (isNameDuplicate) {
      showCustomAlert(`A workflow named "${name.trim()}" already exists in this cabinet. Workflow name must be unique.`, 'error');
      showToast?.(`A workflow named "${name.trim()}" already exists in this cabinet. Workflow name must be unique.`, 'error');
      return;
    }
    if (!isCabinetSelected) {
      showCustomAlert('Cabinet is mandatory. Please select a cabinet to continue.', 'error');
      showToast?.('Cabinet is mandatory. Please select a cabinet to continue.', 'error');
      return;
    }
    navigateToStep(2);
  };

  // Dynamic cabinet fields state (loads live on cabinet switch without page unmount/refresh)
  const latestCabReqRef = useRef(0);
  const [loadedFieldsCabKey, setLoadedFieldsCabKey] = useState(null);
  const [localCabinetFields, setLocalCabinetFields] = useState(() => {
    if (wfId && Array.isArray(cabinetFields)) return cabinetFields;
    return [];
  });

  const fetchCabinetFieldsLive = useCallback(async (targetCab) => {
    const reqId = ++latestCabReqRef.current;
    if (!targetCab || targetCab === 'all') {
      setLocalCabinetFields([]);
      setLoadedFieldsCabKey(null);
      return;
    }
    try {
      const cab = findCabinet(targetCab);
      const cId = cab?.id || targetCab;
      const [docsRes, schemaRes] = await Promise.all([
        APIbridge.client.get(`/cabinets/${cId}/documents`).catch(() => ({ data: [] })),
        APIbridge.client.get(`/schemas/cabinet/${cId}`).catch(() => ({ data: null }))
      ]);
      if (reqId !== latestCabReqRef.current) return;
      const docs = Array.isArray(docsRes?.data) ? docsRes.data : [];
      const extracted = extractCabinetFields(docs, schemaRes?.data);
      setLocalCabinetFields(Array.isArray(extracted) ? extracted : []);
      setLoadedFieldsCabKey(String(targetCab));
    } catch (e) {
      if (reqId !== latestCabReqRef.current) return;
      console.warn('Failed to dynamically load fields for cabinet', targetCab, e);
      setLocalCabinetFields([]);
      setLoadedFieldsCabKey(String(targetCab));
    }
  }, [findCabinet]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (currentSelectedCabinet) {
        fetchCabinetFieldsLive(currentSelectedCabinet);
      } else {
        setLocalCabinetFields([]);
        setLoadedFieldsCabKey(null);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [currentSelectedCabinet, fetchCabinetFieldsLive]);

  const selectedCabinetNames = useMemo(() => {
    if (!selectedCabinetIds || selectedCabinetIds.length === 0) return [cabinetName || 'Cabinet'];
    const names = selectedCabinetIds.map(id => {
      const found = findCabinet(id);
      return found?.cabinet_name || found?.name || (String(id) === String(cabinetId) ? cabinetName : null) || id;
    });
    return Array.from(new Set(names.filter(Boolean)));
  }, [selectedCabinetIds, findCabinet, cabinetName, cabinetId]);

  // Available real extraction fields strictly for the selected cabinet (no cross-cabinet or fake defaults)
  const availableCabinetFields = useMemo(() => {
    if (!isCabinetSelected) {
      return [];
    }

    const list = [];
    const seen = new Set();
    const hasLoadedTarget = loadedFieldsCabKey !== null && String(loadedFieldsCabKey) === String(currentSelectedCabinet);
    const targetFields = hasLoadedTarget
      ? localCabinetFields
      : (localCabinetFields && localCabinetFields.length > 0)
        ? localCabinetFields
        : (cabinetId && String(cabinetId) === String(currentSelectedCabinet) && Array.isArray(cabinetFields) ? cabinetFields : []);

    if (Array.isArray(targetFields) && targetFields.length > 0) {
      targetFields.forEach((cf, idx) => {
        const key = String(cf?.key || cf?.name || cf?.field_name || cf?.value || `field_${idx}`);
        const label = String(cf?.label || cf?.name || cf?.field_name || key);
        const lowerLabel = label.toLowerCase();
        if (
          lowerLabel.includes('chat') ||
          lowerLabel === 'checked verified by' ||
          lowerLabel.includes('session id') ||
          lowerLabel.includes('stream valid') ||
          lowerLabel === 'verification details'
        ) {
          return;
        }
        if (!seen.has(lowerLabel) && !seen.has(key.toLowerCase())) {
          seen.add(lowerLabel);
          seen.add(key.toLowerCase());
          list.push({
            key,
            label,
            type: cf?.type || (lowerLabel.includes('amount') || lowerLabel.includes('total') || lowerLabel.includes('price') || lowerLabel.includes('cost') || lowerLabel.includes('score') || lowerLabel.includes('accuracy') ? 'number' : lowerLabel.includes('date') ? 'date' : 'text'),
            description: cf?.description || `Field from ${cabinetName || 'Cabinet'}`,
            ...(cf?.schemaRules ? { schemaRules: cf.schemaRules } : {})
          });
        }
      });
    }

    return list;
  }, [localCabinetFields, loadedFieldsCabKey, cabinetFields, cabinetName, isCabinetSelected, currentSelectedCabinet, cabinetId]);

  const filteredCabinetFields = useMemo(() => {
    if (!fieldSearchQuery.trim()) return availableCabinetFields;
    const q = fieldSearchQuery.toLowerCase();
    return availableCabinetFields.filter(f =>
      f.label.toLowerCase().includes(q) || f.key.toLowerCase().includes(q) || (f.type && f.type.toLowerCase().includes(q))
    );
  }, [availableCabinetFields, fieldSearchQuery]);

  // Derived current configured rules list (clean: only real rules configured in Step 1, deduplicated)
  const currentRules = useMemo(() => {
    if (conditionalLevels && conditionalLevels[0]?.rules) {
      const raw = conditionalLevels[0].rules.filter(r =>
        r &&
        typeof r.field === 'string' &&
        r.field.trim() !== ''
      );
      const seen = new Set();
      return raw.filter(r => {
        const key = `${r.field}|${r.operator}|${r.value}|${r.val1}|${r.val2}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    return [];
  }, [conditionalLevels]);

  // Active rule condition editor (for Tab 1 drop / click / edit)
  const [activeRuleForm, setActiveRuleForm] = useState(null);
  // { id, field, fieldKey, type, operator, value, val1, val2, isEditingIndex: null | number }
  const [dragOverCanvas, setDragOverCanvas] = useState(false);

  // Design Workflow Zoom (Tab 2: Design Workflow)
  const [zoomLevel, setZoomLevel] = useState(1);

  // Drawer state for Step 2: Design workflow (Slide-over drawer matching Zoho)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [triggerDropdownOpen, setTriggerDropdownOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState('stage'); // 'stage' | 'rule' | 'trigger' | 'stop' | 'decision'
  const [editingStageIndex, setEditingStageIndex] = useState(null); // null = new, number = edit
  const [insertAtIndex, setInsertAtIndex] = useState(null); // if inserting at specific point
  const [drawerStageName, setDrawerStageName] = useState('');
  const [drawerStageDesc, setDrawerStageDesc] = useState('');
  const [drawerUsers, setDrawerUsers] = useState([]);
  const [drawerPolicy, setDrawerPolicy] = useState('any'); // 'any' | 'all'
  const [drawerRejectionAction, setDrawerRejectionAction] = useState('stop'); // 'stop' | 'continue'
  const [drawerStageRules, setDrawerStageRules] = useState([]);
  const [drawerStageRuleCombinator, setDrawerStageRuleCombinator] = useState('AND');
  const [userSearchQuery, setUserSearchQuery] = useState('');

  // Decision Branch Drawer State
  const [editingDecisionId, setEditingDecisionId] = useState(null);
  const [drawerDecisionLabel, setDrawerDecisionLabel] = useState('Decision Branch');
  const [drawerDecisionMode, setDrawerDecisionMode] = useState('parallel'); // 'parallel' | 'condition'
  const [drawerDecisionCombinator, setDrawerDecisionCombinator] = useState('AND');
  const [drawerDecisionRules, setDrawerDecisionRules] = useState([]);

  const [triggerNotify, setTriggerNotify] = useState(initialCanvasLayout?.send_notification_alert !== false);
  const [triggerScope, setTriggerScope] = useState(() => {
    if (autoTriggerExisting) return 'all';
    return initialCanvasLayout?.execution_scope || 'future';
  });
  const [showSidebarConfiguredFields, setShowSidebarConfiguredFields] = useState(true);

  // Document Trigger Catalog Event State (matching user uploaded screenshot)
  const [dynamicTriggerCatalog, setDynamicTriggerCatalog] = useState(BASE_TRIGGER_CATALOG);
  const effectiveCabinetId = selectedCabinetIds?.[0] || (cabinetId !== 'all' ? cabinetId : null) || cabinetsList?.[0]?.id;

  useEffect(() => {
    let active = true;
    if (effectiveCabinetId) {
      workflowService.getCabinetTriggerOptions(effectiveCabinetId)
        .then(options => {
          if (active && Array.isArray(options) && options.length > 0) {
            setDynamicTriggerCatalog(options);
          }
        })
        .catch(() => { });
    }
    return () => { active = false; };
  }, [effectiveCabinetId]);

  const navigateToStep = (step) => {
    setDrawerOpen(false);
    setTriggerDropdownOpen(false);
    setCurrentStep(step);
  };

  const availableTriggers = useMemo(() => {
    const catalog = dynamicTriggerCatalog?.length > 0 ? dynamicTriggerCatalog : BASE_TRIGGER_CATALOG;
    if (!isFileBased) {
      return catalog.filter(t => t.id === 'doc_uploaded' || t.trigger_type === 'upload');
    }
    return catalog;
  }, [isFileBased, dynamicTriggerCatalog]);

  const resolveInitialTriggerLabel = useCallback((layout, catalog) => {
    const list = Array.isArray(catalog) && catalog.length > 0 ? catalog : BASE_TRIGGER_CATALOG;
    const rawType = layout?.trigger_type ? (layout.trigger_type === 'erp_pushed' ? 'erp_push' : layout.trigger_type) : null;
    if (layout?.trigger_event_label) {
      const byLabel = list.find(t => t.label === layout.trigger_event_label);
      if (byLabel && (!rawType || byLabel.trigger_type === rawType)) return byLabel.label;
      if (!rawType) return layout.trigger_event_label;
    }
    if (rawType) {
      const byType = list.find(t => {
        if (t.trigger_type !== rawType) return false;
        if (rawType === 'status_change' && layout.trigger_status) {
          return String(t.trigger_status || '').toLowerCase() === String(layout.trigger_status).toLowerCase();
        }
        return true;
      });
      if (byType) return byType.label;
    }
    return 'When document is uploaded';
  }, []);

  const [selectedTriggerEvent, setSelectedTriggerEvent] = useState(() =>
    resolveInitialTriggerLabel(initialCanvasLayout, BASE_TRIGGER_CATALOG)
  );
  const [tempTriggerEvent, setTempTriggerEvent] = useState(() =>
    resolveInitialTriggerLabel(initialCanvasLayout, BASE_TRIGGER_CATALOG)
  );
  const [tempTriggerScope, setTempTriggerScope] = useState(() => {
    if (initialCanvasLayout?.execution_scope) return initialCanvasLayout.execution_scope;
    return autoTriggerExisting ? 'all' : 'future';
  });
  const isWorkflowEnabled = Boolean(isActive);
  const hasEditedTriggerRef = useRef(false);
  const prevTriggerInitRef = useRef({ wfId: undefined, layout: undefined });

  useEffect(() => {
    const t = setTimeout(() => {
      const wfChanged = prevTriggerInitRef.current.wfId !== wfId;
      const layoutChanged = prevTriggerInitRef.current.layout !== initialCanvasLayout;
      if (wfChanged || layoutChanged) {
        prevTriggerInitRef.current = { wfId, layout: initialCanvasLayout };
        hasEditedTriggerRef.current = false;
        const initialScope = initialCanvasLayout?.execution_scope || (autoTriggerExisting ? 'all' : 'future');
        setTriggerScope(initialScope);
        setTempTriggerScope(initialScope);
        setTriggerNotify(initialCanvasLayout?.send_notification_alert !== false);
      }

      if (!hasEditedTriggerRef.current) {
        const resolvedLabel = resolveInitialTriggerLabel(initialCanvasLayout, availableTriggers);
        setSelectedTriggerEvent(resolvedLabel);
        setTempTriggerEvent(resolvedLabel);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [wfId, initialCanvasLayout, availableTriggers, resolveInitialTriggerLabel, autoTriggerExisting]);

  // Auto-ensure at least 1 uiStep for File-Based mode
  useEffect(() => {
    if (isFileBased && (!uiSteps || uiSteps.length === 0) && onAddUiStep) {
      onAddUiStep();
    }
  }, [isFileBased, uiSteps, onAddUiStep]);

  // Canvas nodes states: Multi-container, Standalone Decision Diamonds, Standalone Stop Nodes
  const [canvasContainers, setCanvasContainers] = useState(() => {
    if (initialCanvasLayout?.containers?.length > 0) {
      return initialCanvasLayout.containers;
    }
    // Only auto-reconstruct if editing an existing workflow (saved, published, or draft)
    if (wfId) {
      if (isFileBased) {
        if (uiSteps && uiSteps.length > 0) {
          return uiSteps.map((s, idx) => ({
            id: `container-${idx + 1}`,
            title: s.name || `Stage ${idx + 1} - Approval`,
            userEmails: s.userEmails || [],
            logic: s.logic || 'any',
            rules: []
          }));
        }
        return [{
          id: 'container-1',
          title: 'Stage 1 - Approval',
          userEmails: [],
          rules: []
        }];
      }
      // Rule-Based Workflow: If editing existing with rules, reconstruct stages
      const validLevels = (conditionalLevels || []).filter(l => l && l.rules && l.rules.length > 0);
      if (validLevels.length > 0) {
        return validLevels.map((lvl, idx) => {
          const ruleUsers = (lvl.rules || []).flatMap(r => Array.isArray(r.user) ? r.user : [r.user]).filter(Boolean);
          const stepUsers = uiSteps?.[idx]?.userEmails || [];
          const emails = Array.from(new Set([...ruleUsers, ...stepUsers]));
          return {
            id: `container-${idx + 1}`,
            title: `Stage ${idx + 1}`,
            userEmails: emails,
            rules: lvl.rules || [],
            logic: lvl.combinator || 'AND'
          };
        });
      }
    }
    return [];
  });

  const [canvasDecisions, setCanvasDecisions] = useState(() => {
    if (initialCanvasLayout?.decisions?.length > 0) {
      return initialCanvasLayout.decisions;
    }
    return [];
  });

  const [canvasStops, setCanvasStops] = useState(() => {
    if (initialCanvasLayout?.stops?.length > 0) {
      return initialCanvasLayout.stops;
    }
    if (wfId) {
      const hasRules = (conditionalLevels || []).some(l => l && l.rules && l.rules.length > 0);
      if (isFileBased || hasRules) {
        return [{ id: 'stop-1', policy: rejectionPolicy || 'stop' }];
      }
    }
    return [];
  });

  // Universal connections list: Default connected flow for File-Based or reconstructed Rule-Based
  const [canvasConnections, setCanvasConnections] = useState(() => {
    if (initialCanvasLayout?.connections?.length > 0) {
      return initialCanvasLayout.connections;
    }
    if (wfId) {
      const validLevels = (conditionalLevels || []).filter(l => l && l.rules && l.rules.length > 0);
      if (isFileBased || validLevels.length > 0) {
        const count = isFileBased
          ? Math.max(1, uiSteps?.length || 1)
          : Math.max(1, validLevels.length);
        const conns = [
          { id: 'c-trig-cont-1', from: 'trigger', to: 'container-1', color: 'normal', portFrom: 'bottom', portTo: 'top' }
        ];
        for (let i = 1; i < count; i++) {
          conns.push({
            id: `c-cont-${i}-cont-${i + 1}`,
            from: `container-${i}`,
            to: `container-${i + 1}`,
            color: 'normal',
            portFrom: 'bottom',
            portTo: 'top'
          });
        }
        conns.push({
          id: 'c-cont-stop',
          from: `container-${count}`,
          to: 'stop-1',
          color: 'rejected',
          label: 'Reject',
          portFrom: 'bottom',
          portTo: 'top'
        });
        return conns;
      }
    }
    return [];
  });

  const canvasRef = useRef(null);

  const getDim = (id) => {
    if (!id) return { width: 235, height: 64 };
    if (id === 'trigger') return { width: 250, height: 64 };
    if (id.startsWith('container')) {
      const c = canvasContainers.find(item => item.id === id);
      return { width: 235, height: 75 + (c?.rules?.length || 0) * 28 };
    }
    if (id.startsWith('decision')) return { width: 56, height: 56 };
    if (id.startsWith('stop')) return { width: 160, height: 48 };
    return { width: 235, height: 64 };
  };

  const validNodeIds = useMemo(() => new Set([
    'trigger',
    ...canvasContainers.map(c => c.id),
    ...canvasDecisions.map(d => d.id),
    ...canvasStops.map(s => s.id)
  ]), [canvasContainers, canvasDecisions, canvasStops]);

  // Clean up any stale or orphan connections whose nodes no longer exist
  useEffect(() => {
    const t = setTimeout(() => {
      setCanvasConnections(prev => {
        const valid = prev.filter(c => validNodeIds.has(c.from) && validNodeIds.has(c.to));
        if (valid.length !== prev.length) return valid;
        return prev;
      });
    }, 0);
    return () => clearTimeout(t);
  }, [validNodeIds]);

  // Comprehensive Workflow Connectivity Validation for Step 3
  const workflowConnectivity = useMemo(() => {
    const errors = [];

    // 1. Trigger Event must connect to exactly 1 starting stage or decision branch
    const triggerOutConns = canvasConnections.filter(c => c.from === 'trigger' && validNodeIds.has(c.to));
    if (triggerOutConns.length === 0) {
      errors.push('Trigger Event is not connected to any approval stage. Please connect Trigger to a starting stage or decision router.');
    } else if (triggerOutConns.length > 1) {
      errors.push('Trigger Event can only connect directly to 1 starting node. Use a Decision Branch to split flows.');
    }

    // 2. At least one Approval Stage / Container must be added, and each stage must have both input and output connections
    if (canvasContainers.length === 0) {
      errors.push('At least one Approval Stage must be added to the workflow canvas.');
    } else {
      canvasContainers.forEach((cont, idx) => {
        const stageName = cont.title ? cont.title.replace(/^Container/i, 'Stage') : `Stage ${idx + 1}`;
        const hasIn = canvasConnections.some(c => c.to === cont.id && validNodeIds.has(c.from));
        const forwardOut = canvasConnections.filter(c => c.from === cont.id && !String(c.to).startsWith('stop') && validNodeIds.has(c.to));
        const allOut = canvasConnections.filter(c => c.from === cont.id && validNodeIds.has(c.to));
        const hasApprovedOut = allOut.some(c => c.color === 'approved');
        const hasRejectedOut = allOut.some(c => c.color === 'rejected');
        const approvedOutCount = allOut.filter(c => c.color === 'approved').length;
        const rejectedOutCount = allOut.filter(c => c.color === 'rejected').length;

        if (!hasIn) {
          errors.push(`${stageName} is missing an incoming connection from Trigger or a previous stage.`);
        }
        if (allOut.length === 0) {
          errors.push(`${stageName} has no outgoing connection. Connect ${stageName} to the next stage, a Decision Branch, or Stop Flow.`);
        }
        if (approvedOutCount > 1) {
          errors.push(`Duplicate connection detected: ${stageName} has ${approvedOutCount} Approved outgoing connections.`);
        }
        if (rejectedOutCount > 1) {
          errors.push(`Duplicate connection detected: ${stageName} has ${rejectedOutCount} Reject outgoing connections.`);
        }
        if (hasApprovedOut && !hasRejectedOut) {
          errors.push(`${stageName} has an Approved branch without a matching Reject branch. Connect a Red (Reject) arrow to Stop Flow.`);
        }

        if (forwardOut.length > 1) {
          errors.push(`${stageName} cannot connect directly to multiple forward stages without a Decision Branch. Use a Decision Branch to split flows.`);
        }
      });
    }

    // 3. At least one Stop Flow node must be added and connected
    if (canvasStops.length === 0) {
      errors.push('A Stop Flow node is required. Add and connect a Stop / End Flow node to complete the workflow pipeline.');
    } else {
      canvasStops.forEach((stop, idx) => {
        const hasIn = canvasConnections.some(c => c.to === stop.id && validNodeIds.has(c.from));
        if (!hasIn) {
          const stopLabel = canvasStops.length > 1 ? `Stop Flow ${idx + 1}` : 'Stop Flow';
          errors.push(`${stopLabel} has no incoming connection. All workflow paths must terminate at Stop Flow.`);
        }
      });
    }

    // 4. Any Decision Branches must have incoming connection, valid condition when in condition mode, and outgoing branches
    canvasDecisions.forEach((dec, idx) => {
      const decName = dec.label || `Decision Branch ${idx + 1}`;
      const hasIn = canvasConnections.some(c => c.to === dec.id && validNodeIds.has(c.from));
      const outConns = canvasConnections.filter(c => c.from === dec.id && validNodeIds.has(c.to));

      if (!hasIn) {
        errors.push(`${decName} is missing an incoming connection from a stage or trigger.`);
      }
      if ((dec.mode || 'condition') === 'condition') {
        const decRules = (dec.condition?.rules || []).filter((r) => r && (r.fieldKey || r.field));
        if (decRules.length === 0) {
          errors.push(`${decName} requires a valid condition. Configure at least one condition or switch to Parallel Split mode.`);
        }
      }
      if (outConns.length === 0) {
        errors.push(`${decName} has no outgoing branches. Connect at least 2 outgoing branches.`);
      } else if (outConns.length < 2) {
        errors.push(`${decName} must connect to at least 2 outgoing branches.`);
      }
    });

    return {
      isValid: errors.length === 0,
      errors
    };
  }, [canvasContainers, canvasConnections, canvasDecisions, canvasStops, validNodeIds]);

  const testConfigKey = useMemo(() => JSON.stringify({
    wfId,
    name,
    cabinetId,
    selectedCabinetIds,
    mode,
    selectedTriggerEvent,
    triggerScope,
    canvasContainers,
    canvasDecisions,
    canvasStops,
    canvasConnections,
    conditionalLevels,
    uiSteps,
    currentStep,
  }), [
    wfId,
    name,
    cabinetId,
    selectedCabinetIds,
    mode,
    selectedTriggerEvent,
    triggerScope,
    canvasContainers,
    canvasDecisions,
    canvasStops,
    canvasConnections,
    conditionalLevels,
    uiSteps,
    currentStep,
  ]);

  // Step 3 Background Test Run state (Publish button stays hidden until all checks pass)
  const [rawTestRunState, setTestRunState] = useState({
    status: 'idle', // 'idle' | 'running' | 'passed' | 'failed'
    checks: [],
    summary: null,
    durationMs: null,
    httpStatus: null,
    failedStepTarget: null,
    snapshotKey: '',
  });

  const testRunState = useMemo(() => {
    if (
      rawTestRunState.status !== 'idle' &&
      rawTestRunState.status !== 'running' &&
      rawTestRunState.snapshotKey !== testConfigKey
    ) {
      return {
        status: 'idle',
        checks: [],
        summary: null,
        durationMs: null,
        httpStatus: null,
        failedStepTarget: null,
      };
    }
    return rawTestRunState;
  }, [rawTestRunState, testConfigKey]);

  const [nodePositions, setNodePositions] = useState(() => {
    if (initialCanvasLayout?.positions) {
      return initialCanvasLayout.positions;
    }
    if (wfId) {
      const validLevels = (conditionalLevels || []).filter(l => l && l.rules && l.rules.length > 0);
      if (isFileBased || validLevels.length > 0) {
        const count = isFileBased
          ? Math.max(1, uiSteps?.length || 1)
          : Math.max(1, validLevels.length);
        const positions = {
          trigger: { x: 380, y: 50 },
          'stop-1': { x: 425, y: 190 + count * 150 }
        };
        for (let i = 0; i < count; i++) {
          positions[`container-${i + 1}`] = { x: 387, y: 180 + i * 150 };
        }
        return positions;
      }
    }
    return {
      trigger: { x: 380, y: 50 }
    };
  });

  const buildCanvasLayout = useCallback(() => {
    const selectedTriggerObj = availableTriggers.find(t => t.label === selectedTriggerEvent) || availableTriggers[0];
    return {
      containers: canvasContainers,
      decisions: canvasDecisions,
      stops: canvasStops,
      connections: canvasConnections,
      positions: nodePositions,
      execution_scope: triggerScope || 'future',
      trigger_type: selectedTriggerObj?.trigger_type || (selectedTriggerEvent.includes('status') ? 'status_change' : 'upload'),
      trigger_status: selectedTriggerObj?.trigger_status || (selectedTriggerEvent.includes('status') ? selectedTriggerEvent.replace('When status changes to ', '').trim() : null),
      trigger_event_label: selectedTriggerEvent,
      send_notification_alert: triggerNotify,
      is_file_based: isFileBased
    };
  }, [
    availableTriggers, selectedTriggerEvent, canvasContainers, canvasDecisions,
    canvasStops, canvasConnections, nodePositions, triggerScope, triggerNotify, isFileBased
  ]);

  const buildSampleMockDataForRules = useCallback((levelsList = []) => {
    const mock = {};
    const flatRules = levelsList.flatMap((lvl) => (Array.isArray(lvl?.rules) ? lvl.rules : []));
    flatRules.forEach((r) => {
      const key = String(r?.fieldKey || r?.field || '').trim();
      if (!key) return;
      const op = String(r?.operator || '=').trim().toLowerCase();
      const rawVal1 = r?.val1 !== undefined && r?.val1 !== '' ? r.val1 : r?.value;
      const rawVal2 = r?.val2;
      const parseCurNum = (v) => {
        const s = String(v ?? '').replace(/[₹$€£¥,\s]/g, '').trim();
        if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return NaN;
        return Number(s);
      };
      const num1 = parseCurNum(rawVal1);
      const num2 = parseCurNum(rawVal2);
      const date1 = parseStrictDateValue(rawVal1);
      const date2 = parseStrictDateValue(rawVal2);

      if (op === 'is_empty') {
        mock[key] = '';
      } else if (op === 'is_not_empty') {
        mock[key] = 'Sample Value';
      } else if (op === 'between' && Number.isFinite(num1) && Number.isFinite(num2)) {
        const low = Math.min(num1, num2);
        const high = Math.max(num1, num2);
        mock[key] = Number(((low + high) / 2).toFixed(2));
      } else if (op === 'between' && date1 !== null && date2 !== null) {
        const mid = new Date(Math.round((Math.min(date1, date2) + Math.max(date1, date2)) / 2));
        mock[key] = mid.toISOString().slice(0, 10);
      } else if ((op === '>' || op === '>=') && Number.isFinite(num1)) {
        mock[key] = op === '>' ? num1 + 10 : num1;
      } else if ((op === '<' || op === '<=') && Number.isFinite(num1)) {
        mock[key] = op === '<' ? num1 - 10 : num1;
      } else if ((op === '>' || op === '>=') && date1 !== null) {
        mock[key] = new Date(date1 + (op === '>' ? 86400000 : 0)).toISOString().slice(0, 10);
      } else if ((op === '<' || op === '<=') && date1 !== null) {
        mock[key] = new Date(date1 - (op === '<' ? 86400000 : 0)).toISOString().slice(0, 10);
      } else if (op === '!=') {
        mock[key] = `${String(rawVal1 ?? 'Sample')}_different`;
      } else if (op === 'contains' || op === 'starts_with') {
        mock[key] = `${String(rawVal1 ?? 'Sample')} Value`;
      } else if (op === 'not_contains') {
        mock[key] = 'Unrelated Sample Value';
      } else if (Number.isFinite(num1) && String(rawVal1 ?? '').trim() !== '') {
        mock[key] = num1;
      } else {
        mock[key] = String(rawVal1 ?? 'Sample');
      }
    });
    return mock;
  }, []);

  const runFlowTest = useCallback(async () => {
    const startTs = performance.now();
    const initialChecks = [
      { key: 'identity', label: 'Workflow name, cabinet & policy check', status: 'running', detail: 'Validating naming & cabinet quota...' },
      { key: 'trigger', label: 'Trigger event & execution scope', status: 'pending', detail: 'Waiting...' },
      { key: 'graph', label: 'Canvas path & connectivity traversal', status: 'pending', detail: 'Waiting...' },
      { key: 'approvers', label: 'Stage approvers & transition rules', status: 'pending', detail: 'Waiting...' },
      { key: 'backend', label: isFileBased ? 'Backend workflow engine handshake' : 'Rule criteria & backend dry-run', status: 'pending', detail: 'Waiting...' },
    ];
    setTestRunState({
      status: 'running',
      checks: initialChecks,
      summary: null,
      durationMs: null,
      httpStatus: null,
      failedStepTarget: null,
      snapshotKey: testConfigKey,
    });

    const updateCheck = (key, patch) => {
      setTestRunState((prev) => ({
        ...prev,
        checks: prev.checks.map((c) => (c.key === key ? { ...c, ...patch } : c)),
      }));
    };

    const failRun = (key, detail, failedStepTarget = 2, httpStatus = '422 Check Failed') => {
      const elapsed = Math.max(1, Math.round(performance.now() - startTs));
      setTestRunState((prev) => ({
        status: 'failed',
        checks: prev.checks.map((c) =>
          c.key === key
            ? { ...c, status: 'failed', detail }
            : c.status === 'pending' || c.status === 'running'
              ? { ...c, status: 'failed', detail: 'Skipped after earlier failure' }
              : c
        ),
        summary: null,
        durationMs: elapsed,
        httpStatus,
        failedStepTarget,
        snapshotKey: testConfigKey,
      }));
    };

    await new Promise((r) => setTimeout(r, 120));

    // 1. Identity, cabinet & limit check
    const targetCabId = selectedCabinetIds?.[0] || (cabinetId !== 'all' ? cabinetId : null) || cabinetsList?.[0]?.id || cabinetsList?.[0]?.name;
    if (nameRuleError) {
      failRun('identity', `${nameRuleError} Complete Step 1 first.`, 1);
      return;
    }
    if (isDescTooLong) {
      failRun('identity', `Description exceeds 200 characters (${descLength}).`, 1);
      return;
    }
    if (isNameDuplicate) {
      failRun('identity', `Duplicate name "${name.trim()}" already exists in this cabinet.`, 1);
      return;
    }
    if (!targetCabId) {
      failRun('identity', 'No target cabinet is selected.', 1);
      return;
    }
    const sameCabActiveSameMode = (workflows || []).filter(
      (w) =>
        w.is_active &&
        String(w.id) !== String(wfId || '') &&
        w.execution_mode === (isFileBased ? 'Always' : 'Based on Condition') &&
        (String(w.cabinet_id) === String(targetCabId) ||
          String(w.cabinet_name || '').toLowerCase() === String(cabinetName || targetCabId).toLowerCase())
    );
    updateCheck('identity', {
      status: 'passed',
      detail: sameCabActiveSameMode.length > 0
        ? `Valid ("${name.trim()}") · Will replace active ${isFileBased ? 'File-based' : 'Rule-based'} flow on publish`
        : `Valid ("${name.trim()}") · Cabinet slot available`,
    });

    updateCheck('trigger', { status: 'running', detail: 'Inspecting trigger event & scope...' });
    await new Promise((r) => setTimeout(r, 100));

    // 2. Trigger & Execution Scope
    const layout = buildCanvasLayout();
    const validTriggers = ['upload', 'status_change', 'erp_push', 'trash', 'manual'];
    if (!validTriggers.includes(layout.trigger_type)) {
      failRun('trigger', `Unsupported trigger event "${layout.trigger_event_label || layout.trigger_type}".`, 2);
      return;
    }
    if (!isFileBased && layout.trigger_type !== 'upload') {
      failRun('trigger', 'Rule-based workflows must trigger "When document is uploaded".', 2);
      return;
    }
    updateCheck('trigger', {
      status: 'passed',
      detail: `${layout.trigger_event_label} · Scope: ${layout.execution_scope}`,
    });

    updateCheck('graph', { status: 'running', detail: 'Traversing workflow graph paths...' });
    await new Promise((r) => setTimeout(r, 120));

    // 3. Flow Connectivity + BFS Path Traversal from Trigger -> Stages -> Stop Flow
    if (!workflowConnectivity.isValid) {
      failRun('graph', workflowConnectivity.errors[0] || 'Canvas workflow paths are incomplete.', 2);
      return;
    }
    const adj = new Map();
    canvasConnections.forEach((c) => {
      if (!validNodeIds.has(c.from) || !validNodeIds.has(c.to)) return;
      if (!adj.has(c.from)) adj.set(c.from, []);
      adj.get(c.from).push(c.to);
    });
    const reachableFromTrigger = new Set(['trigger']);
    const queue = ['trigger'];
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const next of adj.get(curr) || []) {
        if (!reachableFromTrigger.has(next)) {
          reachableFromTrigger.add(next);
          queue.push(next);
        }
      }
    }
    const unreachableStages = canvasContainers.filter((cont) => !reachableFromTrigger.has(cont.id));
    if (unreachableStages.length > 0) {
      failRun('graph', `${unreachableStages[0].title || 'Approval stage'} cannot be reached from Trigger Event.`, 2);
      return;
    }
    const canReachStop = (startId) => {
      const seen = new Set([startId]);
      const q = [startId];
      while (q.length > 0) {
        const cur = q.shift();
        if (String(cur).startsWith('stop')) return true;
        for (const nxt of adj.get(cur) || []) {
          if (!seen.has(nxt)) {
            seen.add(nxt);
            q.push(nxt);
          }
        }
      }
      return false;
    };
    const deadEndStage = canvasContainers.find((cont) => !canReachStop(cont.id));
    if (deadEndStage) {
      failRun('graph', `${deadEndStage.title || 'Approval stage'} does not terminate at any Stop / End Flow node.`, 2);
      return;
    }
    updateCheck('graph', {
      status: 'passed',
      detail: `${canvasContainers.length} stage${canvasContainers.length === 1 ? '' : 's'}, ${canvasConnections.length} links verified`,
    });

    updateCheck('approvers', { status: 'running', detail: 'Validating stage approvers & policies...' });
    await new Promise((r) => setTimeout(r, 100));

    // 4. Approvers & Stage Policies
    const knownEmails = new Set(
      (users || [])
        .map((u) => String(u.email || u.username || u.name || '').trim().toLowerCase())
        .filter(Boolean)
    );
    let totalAssignedApprovers = 0;
    for (let idx = 0; idx < canvasContainers.length; idx++) {
      const cont = canvasContainers[idx];
      const stepFallback = uiSteps?.[idx] || {};
      const stageTitle = cont.title || stepFallback.name || `Stage ${idx + 1}`;
      const ruleEmails = (cont.rules || [])
        .flatMap((r) => (Array.isArray(r.user) ? r.user : [r.user]))
        .filter(Boolean);
      const emails = Array.from(
        new Set(
          (cont.userEmails?.length ? cont.userEmails : stepFallback.userEmails?.length ? stepFallback.userEmails : ruleEmails)
            .map((e) => String(e || '').trim())
            .filter(Boolean)
        )
      );
      if (emails.length === 0) {
        failRun('approvers', `"${stageTitle}" has no approvers assigned. Open Stage settings in Step 2 to assign at least one user.`, 2);
        return;
      }
      if (knownEmails.size > 0) {
        const missingUser = emails.find((e) => !knownEmails.has(e.toLowerCase()));
        if (missingUser) {
          failRun('approvers', `Assigned user "${missingUser}" in "${stageTitle}" was not found in active organization users.`, 2);
          return;
        }
      }
      totalAssignedApprovers += emails.length;
    }
    updateCheck('approvers', {
      status: 'passed',
      detail: `${totalAssignedApprovers} approver assignment${totalAssignedApprovers === 1 ? '' : 's'} verified`,
    });

    updateCheck('backend', {
      status: 'running',
      detail: isFileBased ? 'Verifying cabinet status via backend...' : 'Running backend condition dry-run (/simulate)...',
    });

    // 5. Real Backend Verification & Rule Simulation
    try {
      const enabledCabs = await workflowService.getEnabledCabinets();
      const cabStillEnabled = Array.isArray(enabledCabs) && enabledCabs.some(
        (c) =>
          String(c.id) === String(targetCabId) ||
          String(c.name || '').toLowerCase() === String(cabinetName || targetCabId).toLowerCase()
      );
      if (!cabStillEnabled) {
        failRun('backend', `Workflow engine is currently disabled on cabinet "${cabinetName || targetCabId}" in Cabinet Settings.`, 1, '403 Disabled');
        return;
      }

      let simStatusLabel = 'Verified';
      let samplePayload = null;

      // Collect per-stage, decision-branch, and Step 1 condition groups
      const containerRuleLevels = canvasContainers
        .map((cont, idx) => ({
          id: idx + 1,
          label: cont.title || `Stage ${idx + 1}`,
          combinator: String(cont.ruleCombinator || cont.logic || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND',
          rules: cont.rules || [],
        }))
        .filter((lvl) => lvl.rules.length > 0);
      const decisionRuleLevels = (canvasDecisions || [])
        .map((dec, idx) => ({
          id: 100 + idx + 1,
          label: dec.label || `Decision Branch ${idx + 1}`,
          combinator: String(dec.condition?.combinator || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND',
          rules: dec.condition?.rules || [],
        }))
        .filter((lvl) => lvl.rules.length > 0);
      const condLevels = !isFileBased
        ? (conditionalLevels || []).filter((lvl) => Array.isArray(lvl?.rules) && lvl.rules.length > 0)
        : [];
      const graphGroups = [...containerRuleLevels, ...decisionRuleLevels];
      const effectiveLevels = graphGroups.length > 0 ? graphGroups : condLevels;

      if (effectiveLevels.length > 0) {
        for (const lvl of effectiveLevels) {
          for (const rule of lvl.rules || []) {
            const field = rule.fieldKey || rule.field;
            if (!field) {
              failRun('backend', 'One of the workflow rule conditions is missing a field selection.', 1);
              return;
            }
            const fieldSearch = String(field).trim().toLowerCase();
            const matchedCabinetField = availableCabinetFields.find(
              (f) => String(f.key || '').trim().toLowerCase() === fieldSearch || String(f.label || '').trim().toLowerCase() === fieldSearch
            );
            if (isCabinetSelected && loadedFieldsCabKey !== null && !matchedCabinetField) {
              failRun('backend', `Field dependency detected: condition field "${rule.field || field}" is not enabled for the selected cabinet schema.`, graphGroups.length > 0 ? 2 : 1);
              return;
            }
            const ruleValidationError = validateRuleValueAndSchema(rule, availableCabinetFields);
            if (ruleValidationError) {
              failRun('backend', ruleValidationError, graphGroups.length > 0 ? 2 : 1);
              return;
            }
          }
        }
      }

      if (!isFileBased) {
        if (effectiveLevels.length > 0) {
          // Simulate each rule group individually so mutually exclusive branch thresholds (e.g. <= 50000 vs > 50000) don't collide
          for (const lvl of effectiveLevels) {
            const lvlSample = buildSampleMockDataForRules([lvl]);
            samplePayload = { ...(samplePayload || {}), ...lvlSample };
            const simRes = await workflowService.simulateWorkflow(
              { combinator: lvl.combinator || 'AND', levels: [lvl] },
              lvlSample
            );
            if (!simRes?.isMatch) {
              failRun(
                'backend',
                `Rule conditions${lvl.label ? ` in "${lvl.label}"` : ''} did not match during backend dry-run. Review conflicting conditions in Step 1 / Step 2.`,
                graphGroups.length > 0 ? 2 : 1
              );
              return;
            }
          }
          simStatusLabel = 'Matched';
        } else {
          simStatusLabel = 'All Docs (No Rule Filter)';
        }
      }

      const elapsed = Math.max(1, Math.round(performance.now() - startTs));
      updateCheck('backend', {
        status: 'passed',
        detail: isFileBased
          ? `Cabinet active & trigger "${layout.trigger_type}" verified (${elapsed} ms)`
          : `Backend dry-run ${simStatusLabel} (${elapsed} ms)`,
      });

      setTestRunState((prev) => ({
        status: 'passed',
        checks: prev.checks.map((c) =>
          c.key === 'backend'
            ? {
              ...c,
              status: 'passed',
              detail: isFileBased
                ? `Cabinet active & trigger "${layout.trigger_type}" verified`
                : `Backend dry-run: ${simStatusLabel}`,
            }
            : c
        ),
        summary: {
          workflow: name.trim(),
          cabinet: cabinetName || String(targetCabId),
          mode: isFileBased ? 'File-based' : 'Rule-based',
          trigger: layout.trigger_type,
          scope: layout.execution_scope,
          stages: canvasContainers.length,
          approvers: totalAssignedApprovers,
          simulation: simStatusLabel,
          ...(samplePayload ? { sample: samplePayload } : {}),
        },
        durationMs: elapsed,
        httpStatus: '200 OK',
        failedStepTarget: null,
        snapshotKey: testConfigKey,
      }));
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Backend workflow check failed.';
      failRun('backend', errMsg, 2, `ERR ${err?.response?.status || 'API'}`);
    }
  }, [
    selectedCabinetIds,
    cabinetId,
    cabinetsList,
    name,
    nameRuleError,
    descLength,
    isDescTooLong,
    isNameDuplicate,
    workflows,
    wfId,
    isFileBased,
    cabinetName,
    buildCanvasLayout,
    workflowConnectivity,
    canvasConnections,
    validNodeIds,
    canvasContainers,
    canvasDecisions,
    uiSteps,
    users,
    conditionalLevels,
    availableCabinetFields,
    isCabinetSelected,
    loadedFieldsCabKey,
    buildSampleMockDataForRules,
    testConfigKey,
  ]);

  // Helper to auto-reconstruct or populate the canvas if empty (only for existing workflows lacking saved layout)
  const populateCanvasIfEmpty = useCallback(() => {
    if (!wfId) return; // Do not auto-populate for brand new workflows
    if (initialCanvasLayout?.containers?.length > 0) {
      setCanvasContainers(initialCanvasLayout.containers);
      setCanvasDecisions(initialCanvasLayout.decisions || []);
      setCanvasStops(initialCanvasLayout.stops?.length > 0 ? initialCanvasLayout.stops : [{ id: 'stop-1', policy: rejectionPolicy || 'stop' }]);
      setCanvasConnections(initialCanvasLayout.connections || []);
      if (initialCanvasLayout.positions) setNodePositions(initialCanvasLayout.positions);
      return;
    }

    if (isFileBased) {
      const count = Math.max(1, uiSteps?.length || 1);
      const containers = (uiSteps && uiSteps.length > 0) ? uiSteps.map((s, idx) => ({
        id: `container-${idx + 1}`,
        title: s.name || `Stage ${idx + 1} - Approval`,
        userEmails: s.userEmails || [],
        logic: s.logic || 'any',
        rejectionPolicy: s.rejectionPolicy || rejectionPolicy || 'stop',
        ruleCombinator: s.ruleCombinator || 'AND',
        rules: Array.isArray(s.rules) ? s.rules : []
      })) : [{
        id: 'container-1',
        title: 'Stage 1 - Approval',
        userEmails: [],
        rules: []
      }];
      setCanvasContainers(containers);
      setCanvasDecisions([]);
      setCanvasStops([{ id: 'stop-1', policy: rejectionPolicy || 'stop' }]);
      const conns = [
        { id: 'c-trig-cont-1', from: 'trigger', to: 'container-1', color: 'normal', portFrom: 'bottom', portTo: 'top' }
      ];
      for (let i = 1; i < count; i++) {
        conns.push({
          id: `c-cont-${i}-cont-${i + 1}`,
          from: `container-${i}`,
          to: `container-${i + 1}`,
          color: 'normal',
          portFrom: 'bottom',
          portTo: 'top'
        });
      }
      conns.push({
        id: 'c-cont-stop',
        from: `container-${count}`,
        to: 'stop-1',
        color: 'rejected',
        label: 'Reject',
        portFrom: 'bottom',
        portTo: 'top'
      });
      setCanvasConnections(conns);

      const positions = {
        trigger: { x: 380, y: 50 },
        'stop-1': { x: 425, y: 190 + count * 150 }
      };
      for (let i = 0; i < count; i++) {
        positions[`container-${i + 1}`] = { x: 387, y: 180 + i * 150 };
      }
      setNodePositions(positions);
      return;
    }

    const validLevels = (conditionalLevels || []).filter(l => l && l.rules && l.rules.length > 0);
    const levelsToUse = validLevels.length > 0 ? validLevels : (conditionalLevels || []);
    if (levelsToUse.length > 0) {
      const containers = levelsToUse.map((lvl, idx) => {
        const ruleUsers = (lvl.rules || []).flatMap(r => Array.isArray(r.user) ? r.user : [r.user]).filter(Boolean);
        const stepUsers = uiSteps?.[idx]?.userEmails || [];
        const emails = Array.from(new Set([...ruleUsers, ...stepUsers]));
        return {
          id: `container-${idx + 1}`,
          title: `Stage ${idx + 1}`,
          userEmails: emails,
          rules: lvl.rules || [],
          logic: lvl.combinator || 'AND'
        };
      });
      setCanvasContainers(containers);
      setCanvasDecisions([]);
      setCanvasStops([{ id: 'stop-1', policy: rejectionPolicy || 'stop' }]);

      const count = containers.length;
      const conns = [
        { id: 'c-trig-cont-1', from: 'trigger', to: 'container-1', color: 'normal', portFrom: 'bottom', portTo: 'top' }
      ];
      for (let i = 1; i < count; i++) {
        conns.push({
          id: `c-cont-${i}-cont-${i + 1}`,
          from: `container-${i}`,
          to: `container-${i + 1}`,
          color: 'normal',
          portFrom: 'bottom',
          portTo: 'top'
        });
      }
      conns.push({
        id: 'c-cont-stop',
        from: `container-${count}`,
        to: 'stop-1',
        color: 'rejected',
        label: 'Reject',
        portFrom: 'bottom',
        portTo: 'top'
      });
      setCanvasConnections(conns);

      const positions = {
        trigger: { x: 380, y: 50 },
        'stop-1': { x: 425, y: 190 + count * 150 }
      };
      for (let i = 0; i < count; i++) {
        positions[`container-${i + 1}`] = { x: 387, y: 180 + i * 150 };
      }
      setNodePositions(positions);
    }
  }, [
    wfId,
    initialCanvasLayout,
    isFileBased,
    uiSteps,
    conditionalLevels,
    rejectionPolicy,
    setCanvasContainers,
    setCanvasDecisions,
    setCanvasStops,
    setCanvasConnections,
    setNodePositions,
  ]);

  // Re-sync canvas layout when opening an existing workflow or switching between workflows
  const prevWfIdRef = useRef();
  const prevLayoutRef = useRef();
  useEffect(() => {
    const isWfChanged = prevWfIdRef.current !== wfId;
    const isLayoutChanged = initialCanvasLayout && initialCanvasLayout !== prevLayoutRef.current;
    if (isWfChanged || isLayoutChanged) {
      prevWfIdRef.current = wfId;
      prevLayoutRef.current = initialCanvasLayout;
      const t = setTimeout(() => {
        if (initialCanvasLayout?.containers?.length > 0) {
          setCanvasContainers(initialCanvasLayout.containers);
          setCanvasDecisions(initialCanvasLayout.decisions || []);
          setCanvasStops(initialCanvasLayout.stops?.length > 0 ? initialCanvasLayout.stops : [{ id: 'stop-1', policy: rejectionPolicy || 'stop' }]);
          setCanvasConnections(initialCanvasLayout.connections || []);
          if (initialCanvasLayout.positions) setNodePositions(initialCanvasLayout.positions);
        } else if (wfId) {
          // Existing workflow without saved canvas_layout: reconstruct stages
          populateCanvasIfEmpty();
        } else {
          // Brand new workflow: strictly clean slate with ONLY the Trigger Event node
          setCanvasContainers([]);
          setCanvasDecisions([]);
          setCanvasStops([]);
          setCanvasConnections([]);
          setNodePositions({
            trigger: { x: 380, y: 50 }
          });
        }
      }, 0);
      return () => clearTimeout(t);
    }
  }, [wfId, initialCanvasLayout, populateCanvasIfEmpty, rejectionPolicy]);

  const [draggingNode, setDraggingNode] = useState(null);
  const isDraggingNodeRef = useRef(false);
  const dragDistanceRef = useRef(0);
  const [connectingFrom, setConnectingFrom] = useState(null); // null | { id: string, port: string }
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  // Add a new Container / Stage to canvas
  const handleAddContainer = (pos = null) => {
    const newId = `container-${Date.now()}`;
    const count = canvasContainers.length + 1;
    const lastContainer = canvasContainers[canvasContainers.length - 1];
    const lastPos = lastContainer ? (nodePositions[lastContainer.id] || { x: 380, y: 190 }) : { x: 380, y: 50 };
    const x = pos ? pos.x : 380;
    const y = pos ? pos.y : (isFileBased ? lastPos.y + 150 : 200 + (canvasContainers.length % 4) * 60);

    setCanvasContainers(prev => [...prev, {
      id: newId,
      title: isFileBased ? `Stage ${count} - Approval` : `Stage ${count}`,
      userEmails: [],
      rules: []
    }]);
    setNodePositions(prev => ({
      ...prev,
      [newId]: { x, y }
    }));
    if (onAddUiStep) {
      onAddUiStep();
    }
  };

  const handleRemoveContainer = (id) => {
    const idx = canvasContainers.findIndex(c => c.id === id);
    if (idx >= 0 && onRemoveUiStep) {
      onRemoveUiStep(idx);
    }
    setCanvasContainers(prev => prev.filter(c => c.id !== id));
    setCanvasConnections(prev => prev.filter(conn => conn.from !== id && conn.to !== id));
  };

  // Add a new Decision Diamond to canvas (alone without auto-spawning branches)
  const handleAddDecision = (pos = null) => {
    const newId = `decision-${Date.now()}`;
    let defaultX;
    let defaultY;

    if (canvasContainers.length > 0) {
      const lastCont = canvasContainers[canvasContainers.length - 1];
      const lastPos = nodePositions[lastCont.id] || { x: 380, y: 180 };
      defaultX = lastPos.x + 40;
      defaultY = lastPos.y + 120;
    } else {
      defaultX = 440;
      defaultY = 160;
    }

    if (canvasDecisions.length > 0) {
      defaultX += (canvasDecisions.length % 3) * 120;
      defaultY += Math.floor(canvasDecisions.length / 3) * 60;
    }

    const x = pos ? pos.x : defaultX;
    const y = pos ? pos.y : defaultY;

    setCanvasDecisions(prev => [...prev, { id: newId }]);
    setNodePositions(prev => ({
      ...prev,
      [newId]: { x, y }
    }));

    setTimeout(() => {
      const el = document.getElementById(newId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }, 50);
  };

  const handleRemoveDecision = (id) => {
    setCanvasDecisions(prev => prev.filter(d => d.id !== id));
    setCanvasConnections(prev => prev.filter(conn => conn.from !== id && conn.to !== id));
  };

  // Add a new Stop node to canvas
  const handleAddStop = (pos = null) => {
    const newId = `stop-${Date.now()}`;
    let defaultX;
    let defaultY;

    if (canvasContainers.length > 0) {
      const lastCont = canvasContainers[canvasContainers.length - 1];
      const lastPos = nodePositions[lastCont.id] || { x: 380, y: 180 };
      defaultX = lastPos.x + 35;
      defaultY = lastPos.y + 130;
    } else if (canvasDecisions.length > 0) {
      const lastDec = canvasDecisions[canvasDecisions.length - 1];
      const lastPos = nodePositions[lastDec.id] || { x: 440, y: 200 };
      defaultX = lastPos.x + 30;
      defaultY = lastPos.y + 120;
    } else {
      defaultX = 425;
      defaultY = 170;
    }

    if (canvasStops.length > 0) {
      defaultX += (canvasStops.length % 3) * 170;
      defaultY += Math.floor(canvasStops.length / 3) * 60;
    }

    const x = pos ? pos.x : defaultX;
    const y = pos ? pos.y : defaultY;

    setCanvasStops(prev => [...prev, { id: newId, policy: rejectionPolicy || 'stop' }]);
    setNodePositions(prev => ({
      ...prev,
      [newId]: { x, y }
    }));

    setTimeout(() => {
      const el = document.getElementById(newId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }, 50);
  };

  const handleRemoveStop = (id) => {
    setCanvasStops(prev => prev.filter(s => s.id !== id));
    setCanvasConnections(prev => prev.filter(conn => conn.from !== id && conn.to !== id));
  };

  // Helper: prevent circular loops in directed workflow graph
  const wouldCreateCycle = (sourceId, targetId, connections) => {
    if (sourceId === targetId) return true;
    const queue = [targetId];
    const visited = new Set();
    while (queue.length > 0) {
      const curr = queue.shift();
      if (curr === sourceId) return true;
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const conn of connections) {
        if (conn.from === curr && !visited.has(conn.to)) {
          queue.push(conn.to);
        }
      }
    }
    return false;
  };

  // Universal touch to connect and touch same end to disconnect (ignores accidental drag clicks!)
  const handleNodeOrPortConnect = (targetId, portName = 'top') => {
    if (isDraggingNodeRef.current || dragDistanceRef.current > 4) return;

    if (!connectingFrom) {
      // Stop Flow is strictly an END node: it only receives coming lines, CANNOT have outgoing lines!
      if (String(targetId).startsWith('stop')) {
        return;
      }
      setConnectingFrom({ id: targetId, port: portName });
    } else {
      const sourceId = connectingFrom.id;
      if (sourceId === targetId) {
        // Touching the same node/port again cancels connecting mode
        setConnectingFrom(null);
      } else {
        // Stop Flow cannot be a source
        if (String(sourceId).startsWith('stop')) {
          setConnectingFrom(null);
          return;
        }

        // TRIGGER EVENT RULES:
        // 1. Trigger can only be a starting node, never a destination
        if (targetId === 'trigger') {
          setConnectingFrom(null);
          return;
        }

        // 2. Trigger can only connect to a starting approval stage or decision branch (NEVER directly to Stop Flow)
        if (sourceId === 'trigger' && String(targetId).startsWith('stop')) {
          showCustomAlert('Trigger Event cannot connect directly to Stop Flow. Add at least one Approval Stage first.', 'error');
          setConnectingFrom(null);
          return;
        }

        // Limit decision outgoing lines to 6
        if (String(sourceId).startsWith('decision')) {
          const currentOut = canvasConnections.filter(c => c.from === sourceId).length;
          if (currentOut >= 6) {
            setConnectingFrom(null);
            return;
          }
        }

        setCanvasConnections(prev => {
          const existing = prev.find(c => (c.from === sourceId && c.to === targetId) || (c.from === targetId && c.to === sourceId));
          if (existing) {
            // If already connected between these two boxes, touching them again DISCONNECTS!
            return prev.filter(c => c.id !== existing.id);
          } else {
            // Circular loop guard (except disconnect handled above)
            if (wouldCreateCycle(sourceId, targetId, prev)) {
              showCustomAlert('Circular connections (loops) are not allowed.', 'error');
              return prev;
            }

            let workingConnections = prev;
            if (sourceId === 'trigger') {
              const currentTriggerOut = prev.filter(c => c.from === 'trigger' && validNodeIds.has(c.to)).length;
              if (currentTriggerOut >= 4) {
                return prev;
              }
            }

            // Determine connection color & label strictly by source node type
            let color = 'normal';
            let label = '';
            if (sourceId === 'trigger') {
              // Trigger outgoing connections are strictly neutral Blue with no Approved/Rejected label
              color = 'normal';
              label = '';
            } else if (String(sourceId).startsWith('decision')) {
              if (String(targetId).startsWith('stop')) {
                color = 'rejected';
                label = 'Failed';
              } else {
                color = 'approved';
                label = 'Passed';
              }
            } else if (String(sourceId).startsWith('container')) {
              const existingApproved = prev.find(c => c.from === sourceId && (c.color === 'approved' || c.color === 'normal' || !c.color));
              const existingRejected = prev.find(c => c.from === sourceId && c.color === 'rejected');

              if (String(targetId).startsWith('stop')) {
                if (existingApproved && existingRejected) {
                  // Replace old rejected path if both outcome paths already exist
                  workingConnections = prev.filter(c => c.id !== existingRejected.id);
                  color = 'rejected';
                  label = 'Reject';
                } else if (existingApproved && !existingRejected) {
                  color = 'rejected';
                  label = 'Reject';
                } else {
                  color = 'approved';
                  label = 'Approved';
                }
              } else {
                // Target is another Stage or Decision node
                if (existingApproved && existingRejected) {
                  workingConnections = prev.filter(c => c.id !== existingApproved.id);
                  color = 'approved';
                  label = 'Approved';
                } else if (existingApproved && !existingRejected) {
                  // Stage already has an Approved edge (e.g. Approved -> End), so second edge defaults to Reject -> Next Stage
                  color = 'rejected';
                  label = 'Reject';
                } else {
                  color = 'approved';
                  label = 'Approved';
                }
              }
            }

            return [...workingConnections, {
              id: `${sourceId}-${targetId}-${Date.now()}`,
              from: sourceId,
              to: targetId,
              color,
              label
            }];
          }
        });
        setConnectingFrom(null);
      }
    }
  };

  const handleToggleConnectionOutcome = (connId) => {
    const targetConn = canvasConnections.find(c => c.id === connId);
    if (!targetConn) return;
    const isDec = String(targetConn.from).startsWith('decision');
    const nextColor = targetConn.color === 'approved' ? 'rejected' : 'approved';
    if (!isDec) {
      const duplicateSameOutcome = canvasConnections.some(
        c => c.id !== connId && c.from === targetConn.from && c.color === nextColor
      );
      if (duplicateSameOutcome) {
        showCustomAlert(
          `Duplicate connection detected: this stage already has an ${nextColor === 'approved' ? 'Approved' : 'Reject'} connection.`,
          'error'
        );
        return;
      }
    }
    const nextLabel = isDec
      ? (nextColor === 'approved' ? 'Passed' : 'Failed')
      : (nextColor === 'approved' ? 'Approved' : 'Reject');
    setCanvasConnections(prev => prev.map(c => (
      c.id === connId ? { ...c, color: nextColor, label: nextLabel } : c
    )));
  };

  // Start dragging any node smoothly across the canvas
  const handleStartDragNode = (id, e) => {
    if (connectingFrom) return; // In connecting mode, touches/clicks are to connect, NOT drag!
    if (e.target.closest('button, input, select, .port-circle, .no-drag')) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    dragDistanceRef.current = 0;
    isDraggingNodeRef.current = false;
    setDraggingNode({
      id,
      startX: clientX,
      startY: clientY,
      origX: nodePositions[id]?.x || 0,
      origY: nodePositions[id]?.y || 0
    });
  };

  // Helper to calculate smooth SVG curve between two nodes based on their live relative positions
  const getSmartConnectionPath = (fromPos, fromDim, toPos, toDim) => {
    if (!fromPos || !toPos) return { path: '', midX: 0, midY: 0 };
    const fromCenter = { x: fromPos.x + fromDim.width / 2, y: fromPos.y + fromDim.height / 2 };
    const toCenter = { x: toPos.x + toDim.width / 2, y: toPos.y + toDim.height / 2 };

    const dx = toCenter.x - fromCenter.x;
    const dy = toCenter.y - fromCenter.y;

    let startX, startY, endX, endY;

    if (Math.abs(dy) >= Math.abs(dx)) {
      if (dy >= 0) {
        startX = fromCenter.x;
        startY = fromPos.y + fromDim.height;
        endX = toCenter.x;
        endY = toPos.y;
      } else {
        startX = fromCenter.x;
        startY = fromPos.y;
        endX = toCenter.x;
        endY = toPos.y + toDim.height;
      }
      const distY = Math.abs(endY - startY);
      const cpY = Math.max(30, distY * 0.45);
      const cp1Y = startY < endY ? startY + cpY : startY - cpY;
      const cp2Y = startY < endY ? endY - cpY : endY + cpY;
      return {
        path: `M ${startX} ${startY} C ${startX} ${cp1Y}, ${endX} ${cp2Y}, ${endX} ${endY}`,
        startX, startY, endX, endY,
        midX: (startX + endX) / 2,
        midY: (startY + endY) / 2
      };
    } else {
      if (dx >= 0) {
        startX = fromPos.x + fromDim.width;
        startY = fromCenter.y;
        endX = toPos.x;
        endY = toCenter.y;
      } else {
        startX = fromPos.x;
        startY = fromCenter.y;
        endX = toPos.x + toDim.width;
        endY = toCenter.y;
      }
      const distX = Math.abs(endX - startX);
      const cpX = Math.max(30, distX * 0.45);
      const cp1X = startX < endX ? startX + cpX : startX - cpX;
      const cp2X = startX < endX ? endX - cpX : endX + cpX;
      return {
        path: `M ${startX} ${startY} C ${cp1X} ${startY}, ${cp2X} ${endY}, ${endX} ${endY}`,
        startX, startY, endX, endY,
        midX: (startX + endX) / 2,
        midY: (startY + endY) / 2
      };
    }
  };

  // Smooth window-level drag listener so dragging across canvas is completely fluid
  useEffect(() => {
    if (!draggingNode) return;

    const onWindowMouseMove = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const dx = (clientX - draggingNode.startX) / (zoomLevel || 1);
      const dy = (clientY - draggingNode.startY) / (zoomLevel || 1);
      const dist = Math.hypot(dx, dy);
      dragDistanceRef.current = dist;
      if (dist > 5) {
        isDraggingNodeRef.current = true;
      }
      setNodePositions(prev => ({
        ...prev,
        [draggingNode.id]: {
          x: Math.max(10, Math.round(draggingNode.origX + dx)),
          y: Math.max(10, Math.round(draggingNode.origY + dy))
        }
      }));
    };

    const onWindowMouseUp = () => {
      setDraggingNode(null);
      setTimeout(() => {
        isDraggingNodeRef.current = false;
        dragDistanceRef.current = 0;
      }, 100);
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('touchmove', onWindowMouseMove, { passive: true });
    window.addEventListener('touchend', onWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('touchmove', onWindowMouseMove);
      window.removeEventListener('touchend', onWindowMouseUp);
    };
  }, [draggingNode, zoomLevel]);

  const handleCanvasMouseMove = (e) => {
    if (connectingFrom && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const scrollLeft = canvasRef.current.scrollLeft || 0;
      const scrollTop = canvasRef.current.scrollTop || 0;
      setMousePos({
        x: Math.round((e.clientX - rect.left + scrollLeft) / (zoomLevel || 1)),
        y: Math.round((e.clientY - rect.top + scrollTop) / (zoomLevel || 1))
      });
    }
  };

  const handleCanvasMouseUp = () => {
    // Handled by window listener
  };

  // Automatically clean up rules from canvas containers if their field was deleted in Step 1
  useEffect(() => {
    if (mode === 'Based on Condition' && !isFileBased) {
      const activeFieldNames = new Set(currentRules.map(r => r.field));
      const t = setTimeout(() => {
        setCanvasContainers(prev => {
          let hasChanges = false;
          const updated = prev.map(c => {
            if (!c.rules || c.rules.length === 0) return c;
            const filteredRules = c.rules.filter(r => activeFieldNames.has(r.field));
            if (filteredRules.length !== c.rules.length) {
              hasChanges = true;
              return { ...c, rules: filteredRules };
            }
            // Also sync any updated values/operators from currentRules
            const syncedRules = filteredRules.map(r => {
              const masterRule = currentRules.find(cr => cr.field === r.field);
              if (masterRule && (masterRule.operator !== r.operator || masterRule.value !== r.value || masterRule.val1 !== r.val1 || masterRule.val2 !== r.val2)) {
                hasChanges = true;
                return {
                  ...r,
                  operator: masterRule.operator,
                  value: masterRule.value,
                  val1: masterRule.val1,
                  val2: masterRule.val2
                };
              }
              return r;
            });
            return { ...c, rules: syncedRules };
          });
          return hasChanges ? updated : prev;
        });
      }, 0);
      return () => clearTimeout(t);
    }
  }, [currentRules, mode, isFileBased]);

  // Drop field into container: ONE time per container (no repeats in same container), but CAN be added to another container!
  const handleDropFieldIntoContainer = (containerId, fieldData) => {
    if (!fieldData || !fieldData.field) return;
    setCanvasContainers(prev => prev.map(c => {
      if (c.id !== containerId) return c;
      const alreadyInThisContainer = c.rules && c.rules.some(r => r.field === fieldData.field);
      if (alreadyInThisContainer) {
        return c; // Repeat in same container not allowed!
      }
      const newRule = {
        id: fieldData.id || Date.now(),
        field: fieldData.field,
        fieldKey: fieldData.fieldKey || fieldData.field,
        operator: fieldData.operator || '=',
        value: fieldData.value !== undefined ? fieldData.value : '',
        val1: fieldData.val1 || '',
        val2: fieldData.val2 || '',
        user: fieldData.user || [],
        logic: fieldData.logic || 'any'
      };
      return { ...c, rules: [...(c.rules || []), newRule] };
    }));
  };

  const handleRemoveFieldFromContainer = (containerId, ruleIndex) => {
    setCanvasContainers(prev => prev.map(c => {
      if (c.id !== containerId) return c;
      return { ...c, rules: c.rules.filter((_, idx) => idx !== ruleIndex) };
    }));
  };

  // Trigger Event Drawer Opener
  const handleOpenTriggerDrawer = () => {
    setDrawerMode('trigger');
    setTempTriggerEvent(selectedTriggerEvent);
    setTempTriggerScope(triggerScope || 'future');
    setTriggerDropdownOpen(false);
    setDrawerOpen(true);
  };

  // Helper to format user display name
  const getUserDisplayName = (email) => {
    if (!email) return 'User';
    const emailStr = typeof email === 'string' ? email : (email?.email || email?.name || String(email));
    const userList = Array.isArray(users) ? users : [];
    const found = userList.find(u => u && (u.email === emailStr || u.name === emailStr || u.username === emailStr));
    if (found) {
      return found.username || found.full_name || found.name || (emailStr.includes('@') ? emailStr.split('@')[0] : emailStr);
    }
    return emailStr.includes('@') ? emailStr.split('@')[0] : emailStr;
  };

  // Helper to format field type icon
  const getFieldIcon = (type) => {
    if (type === 'number') return Hash;
    if (type === 'date') return Calendar;
    if (type === 'boolean') return ToggleLeft;
    return FileText;
  };

  // Open drawer to add a new stage
  const handleOpenAddStage = (insertAt = null) => {
    setDrawerMode('stage');
    setEditingStageIndex(null);
    setInsertAtIndex(insertAt);
    const targetNum = insertAt !== null ? insertAt + 1 : (uiSteps?.length || 0) + 1;
    setDrawerStageName(`Stage ${targetNum} - Approval`);
    setDrawerStageDesc('');
    setDrawerUsers([]);
    setDrawerPolicy('any');
    setDrawerRejectionAction(rejectionPolicy || 'stop');
    setDrawerStageRules([]);
    setDrawerStageRuleCombinator('AND');
    setUserSearchQuery('');
    setDrawerOpen(true);
    retryLoadUsersIfEmpty();
  };

  // Open drawer to edit an existing stage
  const handleOpenEditStage = (index) => {
    setDrawerMode('stage');
    const stepObj = (uiSteps && uiSteps[index]) ? uiSteps[index] : {};
    const containerObj = (canvasContainers && canvasContainers[index]) ? canvasContainers[index] : {};
    setEditingStageIndex(index);
    setInsertAtIndex(null);
    setDrawerStageName(stepObj.name || containerObj.title || `Stage ${index + 1} - Approval`);
    setDrawerStageDesc(stepObj.description || '');
    setDrawerUsers(stepObj.userEmails || containerObj.userEmails || []);
    setDrawerPolicy(stepObj.logic || containerObj.logic || approvalMode || 'any');
    setDrawerRejectionAction(containerObj.rejectionPolicy || stepObj.rejectionPolicy || rejectionPolicy || 'stop');
    const existingStageRules = Array.isArray(containerObj.rules) ? containerObj.rules : [];
    setDrawerStageRules(existingStageRules.map((r, rIdx) => ({
      id: r.id || Date.now() + rIdx,
      field: r.field || '',
      fieldKey: r.fieldKey || r.field || '',
      operator: r.operator || '=',
      value: r.value !== undefined ? r.value : '',
      val1: r.val1 || '',
      val2: r.val2 || '',
      user: r.user || [],
      logic: r.logic || 'any'
    })));
    setDrawerStageRuleCombinator(containerObj.ruleCombinator || 'AND');
    setUserSearchQuery('');
    setDrawerOpen(true);
    retryLoadUsersIfEmpty();
  };

  // Open drawer to configure Decision Branch node
  const handleOpenDecisionDrawer = (decisionId) => {
    const dec = canvasDecisions.find(d => d.id === decisionId);
    if (!dec) return;
    setDrawerMode('decision');
    setEditingDecisionId(decisionId);
    setDrawerDecisionLabel(dec.label || 'Decision Branch');
    const hasRules = Boolean(dec.condition?.rules?.length);
    setDrawerDecisionMode(dec.mode || (hasRules ? 'condition' : 'parallel'));
    setDrawerDecisionCombinator(dec.condition?.combinator || 'AND');
    setDrawerDecisionRules((dec.condition?.rules || []).map((r, rIdx) => ({
      id: r.id || Date.now() + rIdx,
      field: r.field || '',
      fieldKey: r.fieldKey || r.field || '',
      operator: r.operator || '=',
      value: r.value !== undefined ? r.value : '',
      val1: r.val1 || '',
      val2: r.val2 || ''
    })));
    setDrawerOpen(true);
  };

  // Save Decision Branch drawer
  const handleSaveDecisionDrawer = () => {
    if (!editingDecisionId) {
      setDrawerOpen(false);
      return;
    }

    if (drawerDecisionMode === 'condition') {
      const validRows = (drawerDecisionRules || []).filter(r => r && (r.fieldKey || r.field));
      if (validRows.length === 0) {
        showCustomAlert('Configure a valid condition rule before saving this Decision Branch.', 'error');
        return;
      }
      for (const r of validRows) {
        const ruleErr = validateRuleValueAndSchema(r, availableCabinetFields);
        if (ruleErr) {
          showCustomAlert(ruleErr, 'error');
          return;
        }
      }
    }

    const cleanRules = drawerDecisionMode === 'condition'
      ? drawerDecisionRules.filter(r => r && (r.fieldKey || r.field)).map(r => ({
        id: r.id || Date.now(),
        field: r.field || r.fieldKey,
        fieldKey: r.fieldKey || r.field,
        operator: r.operator || '=',
        value: !['is_empty', 'is_not_empty'].includes(String(r.operator || '=').toLowerCase()) && r.value !== undefined ? r.value : '',
        val1: !['is_empty', 'is_not_empty'].includes(String(r.operator || '=').toLowerCase()) ? (r.val1 || '') : '',
        val2: !['is_empty', 'is_not_empty'].includes(String(r.operator || '=').toLowerCase()) ? (r.val2 || '') : ''
      }))
      : [];

    setCanvasDecisions(prev => prev.map(d => {
      if (d.id !== editingDecisionId) return d;
      return {
        ...d,
        label: (drawerDecisionLabel || 'Decision Branch').trim(),
        mode: drawerDecisionMode,
        ...(drawerDecisionMode === 'condition' && cleanRules.length > 0
          ? { condition: { combinator: drawerDecisionCombinator || 'AND', rules: cleanRules } }
          : { condition: null })
      };
    }));
    setDrawerOpen(false);
  };

  // Save stage from drawer
  const handleSaveDrawerStage = () => {
    if (isFileBased && Array.isArray(drawerStageRules) && drawerStageRules.length > 0) {
      const missingFieldRow = drawerStageRules.find(r => !r || !(r.fieldKey || r.field));
      if (missingFieldRow) {
        showCustomAlert('Please select a cabinet field for every stage condition or remove empty condition rows.', 'error');
        return;
      }
      for (const r of drawerStageRules) {
        const ruleErr = validateRuleValueAndSchema(r, availableCabinetFields);
        if (ruleErr) {
          showCustomAlert(ruleErr, 'error');
          return;
        }
      }
    }

    const cleanStageRules = isFileBased
      ? (drawerStageRules || []).filter(r => r && (r.fieldKey || r.field)).map(r => ({
        id: r.id || Date.now(),
        field: r.field || r.fieldKey || '',
        fieldKey: r.fieldKey || r.field || '',
        operator: r.operator || '=',
        value: !['is_empty', 'is_not_empty'].includes(String(r.operator || '=').toLowerCase()) && r.value !== undefined ? r.value : '',
        val1: !['is_empty', 'is_not_empty'].includes(String(r.operator || '=').toLowerCase()) ? (r.val1 || '') : '',
        val2: !['is_empty', 'is_not_empty'].includes(String(r.operator || '=').toLowerCase()) ? (r.val2 || '') : '',
        user: drawerUsers || [],
        logic: drawerPolicy || 'any'
      }))
      : [];

    if (editingStageIndex !== null) {
      if (onUpdateUiStep) {
        onUpdateUiStep(editingStageIndex, drawerUsers, drawerPolicy, drawerStageName, drawerRejectionAction);
      }
      setCanvasContainers(prev => prev.map((c, i) => {
        if (i === editingStageIndex) {
          return {
            ...c,
            title: drawerStageName,
            userEmails: drawerUsers,
            logic: drawerPolicy,
            ruleCombinator: isFileBased ? (drawerStageRuleCombinator || 'AND') : (c.ruleCombinator || 'AND'),
            rules: isFileBased ? cleanStageRules : (c.rules || []),
            rejectionPolicy: drawerRejectionAction || 'stop'
          };
        }
        return c;
      }));
    } else if (insertAtIndex !== null) {
      if (onInsertUiStepAt) {
        onInsertUiStepAt(insertAtIndex, drawerUsers, drawerPolicy, drawerStageName, drawerRejectionAction);
      } else if (onAddUiStep) {
        onAddUiStep();
      }
    } else {
      const stageCount = Array.isArray(uiSteps) ? uiSteps.length : 0;
      if (onInsertUiStepAt) {
        onInsertUiStepAt(stageCount, drawerUsers, drawerPolicy, drawerStageName, drawerRejectionAction);
      } else if (onAddUiStep) {
        onAddUiStep();
        setTimeout(() => {
          if (onUpdateUiStep && uiSteps) {
            onUpdateUiStep(stageCount, drawerUsers, drawerPolicy, drawerStageName, drawerRejectionAction);
          }
        }, 50);
      }
    }
    setDrawerOpen(false);
  };

  // Tab 1: Save configured rule from drop / form
  const handleSaveActiveRule = () => {
    if (!activeRuleForm || !activeRuleForm.field) return;
    const op = String(activeRuleForm.operator || '=').trim().toLowerCase();
    const ruleErr = validateRuleValueAndSchema(activeRuleForm, availableCabinetFields);
    if (ruleErr) {
      showCustomAlert(ruleErr, 'error');
      return;
    }
    const needsValue = !['is_empty', 'is_not_empty'].includes(op);

    const newRuleObj = {
      id: activeRuleForm.id || Date.now(),
      field: activeRuleForm.field,
      fieldKey: activeRuleForm.fieldKey || activeRuleForm.field,
      operator: activeRuleForm.operator || '=',
      value: needsValue && activeRuleForm.value !== undefined ? activeRuleForm.value : '',
      val1: needsValue ? (activeRuleForm.val1 || '') : '',
      val2: needsValue ? (activeRuleForm.val2 || '') : '',
      user: [],
      logic: 'any'
    };

    let updatedRules = [...currentRules];
    if (activeRuleForm.isEditingIndex !== null && activeRuleForm.isEditingIndex !== undefined) {
      updatedRules[activeRuleForm.isEditingIndex] = newRuleObj;
    } else {
      updatedRules.push(newRuleObj);
    }

    if (setMode) setMode('Based on Condition');

    if (setConditionalLevels) {
      setConditionalLevels([{
        id: 1,
        combinator: combinator || 'AND',
        rules: updatedRules
      }]);
    } else if (onUpdateConditionRule && activeRuleForm.isEditingIndex !== null) {
      onUpdateConditionRule(0, activeRuleForm.isEditingIndex, newRuleObj);
    } else if (onAddConditionRule) {
      onAddConditionRule(0);
      setTimeout(() => {
        if (onUpdateConditionRule) {
          onUpdateConditionRule(0, updatedRules.length - 1, newRuleObj);
        }
      }, 50);
    }

    if (setConditions) {
      setConditions(updatedRules);
    }

    showCustomAlert(`Condition rule for "${activeRuleForm.field}" saved successfully.`, 'success');
    setActiveRuleForm(null);
  };

  // Tab 1: Delete a configured rule
  const handleDeleteRule = (ruleIndex) => {
    const deletedRule = currentRules[ruleIndex];
    const deletedField = String(deletedRule?.field || '').trim().toLowerCase();
    const deletedKey = String(deletedRule?.fieldKey || deletedRule?.field || '').trim().toLowerCase();
    const matchesDeletedField = (r) => {
      if (!r || (!deletedField && !deletedKey)) return false;
      const rf = String(r.field || '').trim().toLowerCase();
      const rk = String(r.fieldKey || r.field || '').trim().toLowerCase();
      return (deletedField && (rf === deletedField || rk === deletedField)) ||
        (deletedKey && (rf === deletedKey || rk === deletedKey));
    };

    const dependentTargets = [];
    (canvasContainers || []).forEach((c, idx) => {
      if ((c.rules || []).some(matchesDeletedField)) {
        dependentTargets.push(c.title || `Stage ${idx + 1}`);
      }
    });
    (canvasDecisions || []).forEach((d, idx) => {
      if ((d.condition?.rules || []).some(matchesDeletedField)) {
        dependentTargets.push(d.label || `Decision Branch ${idx + 1}`);
      }
    });

    const updatedRules = currentRules.filter((_, idx) => idx !== ruleIndex);
    if (setConditionalLevels) {
      setConditionalLevels([{
        id: 1,
        combinator: combinator || 'AND',
        rules: updatedRules
      }]);
    } else if (onRemoveConditionRule) {
      onRemoveConditionRule(0, ruleIndex);
    }
    if (setConditions) {
      setConditions(updatedRules);
    }
    if (deletedRule && (deletedRule.field || deletedRule.fieldKey)) {
      const nextContainers = (canvasContainers || []).map(c => ({
        ...c,
        rules: (c.rules || []).filter(r => !matchesDeletedField(r))
      }));
      const nextDecisions = (canvasDecisions || []).map(d => {
        if (!d.condition?.rules?.length) return d;
        const remainingRules = d.condition.rules.filter(r => !matchesDeletedField(r));
        return {
          ...d,
          condition: remainingRules.length > 0 ? { ...d.condition, rules: remainingRules } : null
        };
      });
      setCanvasContainers(nextContainers);
      setCanvasDecisions(nextDecisions);

      const hasRemainingCanvasRules =
        nextContainers.some(c => (c.rules || []).length > 0) ||
        nextDecisions.some(d => (d.condition?.rules || []).length > 0);
      if (updatedRules.length === 0 && !hasRemainingCanvasRules && setMode) {
        setMode('Always');
      }
    } else if (updatedRules.length === 0 && setMode) {
      const hasRemainingCanvasRules =
        (canvasContainers || []).some(c => (c.rules || []).length > 0) ||
        (canvasDecisions || []).some(d => (d.condition?.rules || []).length > 0);
      if (!hasRemainingCanvasRules) {
        setMode('Always');
      }
    }
    if (dependentTargets.length > 0) {
      showCustomAlert(
        `Field dependency detected: removed "${deletedRule?.field || 'field'}" condition(s) from ${dependentTargets.join(', ')}.`,
        'warning'
      );
    } else {
      showCustomAlert(`Condition rule for "${deletedRule?.field || 'field'}" removed.`, 'info');
    }
  };

  // Filtered users for drawer
  const filteredUsers = useMemo(() => {
    const userList = Array.isArray(users) ? users : [];
    if (!userSearchQuery.trim()) return userList;
    const q = userSearchQuery.toLowerCase();
    return userList.filter(u =>
      u && (
        (u.name && String(u.name).toLowerCase().includes(q)) ||
        (u.username && String(u.username).toLowerCase().includes(q)) ||
        (u.email && String(u.email).toLowerCase().includes(q))
      )
    );
  }, [users, userSearchQuery]);

  return (
    <div className="w-full h-full font-sans bg-white flex flex-col overflow-hidden relative">

      {/* Top Custom Alert Notification Banner (replacing unstyled / dashboard alerts) */}
      {topAlert && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[9999] max-w-md w-full px-4 animate-slideDown pointer-events-auto">
          <div className={`p-3.5 rounded-2xl shadow-xl border flex items-center justify-between gap-3 backdrop-blur-md ${topAlert.type === 'error'
            ? 'bg-rose-50/95 border-rose-200 text-rose-800 shadow-rose-500/10'
            : topAlert.type === 'success'
              ? 'bg-emerald-50/95 border-emerald-200 text-emerald-800 shadow-emerald-500/10'
              : 'bg-blue-50/95 border-blue-200 text-blue-800 shadow-blue-500/10'
            }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              {topAlert.type === 'error' ? (
                <AlertCircle size={17} className="text-rose-600 shrink-0" />
              ) : topAlert.type === 'success' ? (
                <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle size={17} className="text-blue-600 shrink-0" />
              )}
              <span className="text-xs font-bold leading-snug">{topAlert.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setTopAlert(null)}
              className="p-1 rounded-lg hover:bg-black/5 text-slate-400 hover:text-slate-700 transition-colors shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* 1. Header Bar matching Zoho WorkDrive (Image 2 & 4) - Fixed at top across all 3 steps */}
      <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-white shrink-0 z-30 shadow-2xs">
        {/* Left: Clean Icon + Title (Matching Screenshot media_1794378025684_3da867aa.png) */}
        <div className="flex items-center gap-2.5">
          <Route size={20} className="text-slate-800 shrink-0" strokeWidth={2.2} />
          <h2 className="text-sm md:text-base font-bold text-slate-900 tracking-tight">
            {name || (currentStep === 3 ? 'Workflow Review' : 'New Workflow')}
          </h2>
        </div>

        {/* Center: Chevron Process Stepper (matching Google image: Process A > Process B > Process C) */}
        <div className="flex items-center overflow-hidden rounded-xl shadow-2xs border border-slate-200">
          {BUILDER_STEPS.map((step, idx) => {
            const isActive = currentStep === step.id;
            const isCompleted = currentStep > step.id;

            let bgClass = 'bg-slate-100 text-slate-600 hover:bg-slate-200';
            if (isActive) {
              bgClass = idx === 0
                ? 'bg-blue-600 text-white'
                : idx === 1
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 text-white';
            } else if (isCompleted) {
              bgClass = 'bg-emerald-500 text-white hover:bg-emerald-600';
            }

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  if (step.id > 1 && (!isNameValid || !isCabinetSelected)) {
                    setStep1Attempted(true);
                    const nameErr = isNameDuplicate
                      ? `A workflow named "${name.trim()}" already exists in this cabinet.`
                      : nameRuleError;
                    if (!isNameValid && !isCabinetSelected) {
                      showCustomAlert(`${nameErr} Also select a cabinet.`, 'error');
                      showToast?.(`${nameErr} Also select a cabinet.`, 'error');
                    } else if (!isNameValid) {
                      showCustomAlert(nameErr, 'error');
                      showToast?.(nameErr, 'error');
                    } else {
                      showCustomAlert('Cabinet is mandatory. Please select a cabinet.', 'error');
                      showToast?.('Cabinet is mandatory. Please select a cabinet.', 'error');
                    }
                    return;
                  }
                  navigateToStep(step.id);
                }}
                className={`relative flex items-center gap-2 pl-6 pr-8 py-2 text-xs font-black transition-all cursor-pointer select-none ${bgClass}`}
                style={{
                  clipPath:
                    idx === 0
                      ? 'polygon(0% 0%, calc(100% - 14px) 0%, 100% 50%, calc(100% - 14px) 100%, 0% 100%)'
                      : idx === BUILDER_STEPS.length - 1
                        ? 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 14px 50%)'
                        : 'polygon(0% 0%, calc(100% - 14px) 0%, 100% 50%, calc(100% - 14px) 100%, 0% 100%, 14px 50%)',
                  marginLeft: idx === 0 ? '0px' : '-10px',
                  zIndex: 30 - idx,
                }}
              >
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black ${isActive || isCompleted ? 'bg-white text-slate-900' : 'bg-slate-300 text-slate-700'
                    }`}
                >
                  {isCompleted ? <Check size={10} strokeWidth={3} /> : step.id}
                </span>
                <span className="whitespace-nowrap">{step.id === 1 && isFileBased ? 'Configure Workflow' : step.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Help & Close buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-all shadow-3xs cursor-pointer hover:shadow-2xs"
            title="Open Workflow Help & Documentation"
          >
            <HelpCircle size={15} className="text-blue-600" />
            <span>Help</span>
          </button>

          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all shadow-3xs cursor-pointer hover:border-slate-300"
            title="Close Builder"
          >
            <X size={15} className="text-slate-500" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* 2. Main Step Body */}
      <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden bg-slate-50/50">

        {/* ========================================================
            TAB 1: CONFIGURE FIELDS (File-Based vs Rule-Based)
            ======================================================== */}
        {currentStep === 1 && (
          isFileBased ? (
            /* File-Based Simple Configuration (No condition builder, only Name, Cabinet multi-select & Description) */
            <div className="flex-1 min-h-0 p-6 md:p-10 overflow-y-auto flex flex-col justify-between bg-slate-50/50">
              <div className="max-w-2xl w-full mx-auto space-y-6 animate-fadeIn">
                <div className="border-b border-slate-200 pb-4">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">Configure File-Based Workflow</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Set workflow name and assign a cabinet. Multi-stage approvals and rejection policy will be designed in the next step.
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-3xs space-y-4">
                  {/* Row 1: Workflow Name & Cabinet Dropdown side-by-side */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-1.5">
                        Workflow Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={name}
                        maxLength={WORKFLOW_NAME_MAX_LENGTH}
                        onChange={(e) => {
                          setName(e.target.value.slice(0, WORKFLOW_NAME_MAX_LENGTH));
                          if (onClearErrors) onClearErrors('name');
                        }}
                        onBlur={() => setNameTouched(true)}
                        placeholder="e.g. Invoice Approval"
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 outline-none transition-all ${isNameDuplicate || showNameRuleError
                          ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                          : 'border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                          }`}
                      />
                      {isNameDuplicate && (
                        <p className="text-[11px] text-rose-500 font-medium mt-1 flex items-center gap-1">
                          <AlertCircle size={12} className="shrink-0" />
                          A workflow named &quot;{name.trim()}&quot; already exists in this cabinet. Workflow name must be unique.
                        </p>
                      )}
                      {showNameRuleError && (
                        <p className="text-[11px] text-rose-500 font-medium mt-1 flex items-center gap-1">
                          <AlertCircle size={11} className="shrink-0" />
                          {nameRuleError}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">
                        Cabinet <span className="text-rose-500">*</span>
                      </label>
                      {cabinetsList && cabinetsList.length > 0 ? (
                        <>
                          <CustomSelect
                            value={
                              (() => {
                                if (!currentSelectedCabinet) return '';
                                const match = findCabinet(currentSelectedCabinet);
                                return match ? (match.name || String(match.id)) : currentSelectedCabinet;
                              })()
                            }
                            options={cabinetOptions}
                            hasError={step1Attempted && !isCabinetSelected}
                            placeholder="-- Select Cabinet --"
                            onChange={(val) => {
                              fetchCabinetFieldsLive(val);
                              const match = findCabinet(val);
                              if (match) {
                                setSelectedCabinetIds([String(match.id)]);
                              } else if (val) {
                                setSelectedCabinetIds([String(val)]);
                              } else {
                                setSelectedCabinetIds([]);
                              }
                            }}
                          />
                          {step1Attempted && !isCabinetSelected && (
                            <p className="text-[10px] text-rose-500 font-bold mt-1">Cabinet is mandatory. Please select a cabinet.</p>
                          )}
                        </>
                      ) : (
                        <div className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-500">
                          {cabinetName || 'Default Cabinet'}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Description (Optional) */}
                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-1.5">
                      Description <span className="font-normal text-slate-400 lowercase">(optional)</span>
                    </label>
                    <AutoResizeTextarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value.slice(0, WORKFLOW_DESC_MAX_LENGTH))}
                      maxLength={WORKFLOW_DESC_MAX_LENGTH}
                      minRows={1}
                      minHeight={38}
                      maxHeight={140}
                      placeholder="Describe the workflow purpose (e.g. Invoices needing finance review)"
                      className={`w-full px-3.5 py-2 rounded-xl border text-xs font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 outline-none leading-relaxed break-words ${isDescTooLong
                        ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                        : 'border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                        }`}
                    />
                    {isDescTooLong && (
                      <p className="text-[11px] text-rose-500 font-medium mt-1 flex items-center gap-1">
                        <AlertCircle size={11} className="shrink-0" />
                        Description cannot exceed 200 characters (currently {descLength}).
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Footer Actions */}
              <div className="pt-6 border-t border-slate-200 flex items-center justify-between max-w-2xl w-full mx-auto">
                <button
                  type="button"
                  onClick={onBack}
                  className="px-5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer shadow-3xs"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={validateAndProceedToStep2}
                  className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                >
                  Next: Design Workflow <ArrowRight size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Left Sidebar: Cabinet Extraction Fields Library */}
              <div className="w-full lg:w-80 border-r border-slate-200 bg-white p-5 flex flex-col shrink-0 shadow-2xs overflow-hidden h-full">
                <div className="shrink-0 mb-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">Cabinet Fields</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isCabinetSelected ? (
                      <>Extraction fields for <strong className="text-slate-700">{findCabinet(currentSelectedCabinet)?.cabinet_name || findCabinet(currentSelectedCabinet)?.name || currentSelectedCabinet}</strong></>
                    ) : (
                      'Select a cabinet to view extraction fields'
                    )}
                  </p>
                </div>

                {/* Field Search Filter */}
                <div className="relative shrink-0 mb-3">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={fieldSearchQuery}
                    onChange={(e) => setFieldSearchQuery(e.target.value)}
                    placeholder="Search cabinet fields..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none focus:border-blue-500 font-medium"
                  />
                </div>

                {/* Fields List fills the entire remaining height without unwanted bottom empty space */}
                <div className="flex-1 space-y-2 overflow-y-auto custom-scrollbar pr-1">
                  {!isCabinetSelected ? (
                    <div className="py-12 px-4 text-center">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-2.5">
                        <Folder size={20} />
                      </div>
                      <p className="text-xs font-bold text-slate-600">No Cabinet Selected</p>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-[200px] mx-auto leading-relaxed">
                        Choose a cabinet from the dropdown to load its extraction fields.
                      </p>
                    </div>
                  ) : filteredCabinetFields.length === 0 ? (
                    <div className="py-8 px-4 text-center text-slate-500 text-xs space-y-1.5">
                      <p className="font-bold text-slate-600">
                        {fieldSearchQuery ? `No fields found matching "${fieldSearchQuery}"` : 'No Document Schema / Extraction Fields'}
                      </p>
                      {!fieldSearchQuery && (
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Configure a Document Schema in Cabinet Settings &gt; Indexing or extract documents in this cabinet first.
                        </p>
                      )}
                    </div>
                  ) : (
                    filteredCabinetFields.map((f) => {
                      const Icon = getFieldIcon(f.type);
                      return (
                        <div
                          key={f.key}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', `cabinet_field:${JSON.stringify(f)}`);
                          }}
                          onClick={() => {
                            if (activeRuleForm) {
                              showCustomAlert('Save or cancel the open rule condition before adding another field.', 'info');
                              return;
                            }
                            setActiveRuleForm({
                              id: Date.now(),
                              field: f.label,
                              fieldKey: f.key,
                              type: f.type,
                              operator: '=',
                              value: '',
                              val1: '',
                              val2: '',
                              isEditingIndex: null
                            });
                          }}
                          className="group p-2.5 rounded-xl border border-dashed border-slate-200 hover:border-blue-500 bg-white hover:bg-blue-50/40 flex items-center justify-between cursor-grab active:cursor-grabbing transition-all shadow-3xs"
                          title="Drag to canvas or click (+) to add routing rule"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <GripVertical size={13} className="text-slate-300 group-hover:text-blue-400 shrink-0" />
                            <div className="p-1.5 rounded-lg bg-slate-100 group-hover:bg-blue-100 text-slate-600 group-hover:text-blue-600 transition-colors shrink-0">
                              <Icon size={13} />
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-slate-700 group-hover:text-blue-700 block truncate">
                                {f.label}
                              </span>
                              <span className="text-[10px] text-slate-400 capitalize block">
                                {f.type || 'text'}
                              </span>
                            </div>
                          </div>
                          <span className="text-slate-400 group-hover:text-blue-600 text-sm font-bold shrink-0 ml-2">
                            <Plus size={15} />
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Tips removed as per user request */}
              </div>

              {/* Right Panel: Fields Canvas & Active Editor */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!activeRuleForm) {
                    setDragOverCanvas(true);
                  }
                }}
                onDragLeave={() => setDragOverCanvas(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCanvas(false);
                  if (activeRuleForm) {
                    showCustomAlert('Save or cancel the open rule condition before adding another field.', 'info');
                    return;
                  }
                  const raw = e.dataTransfer.getData('text/plain');
                  if (raw.startsWith('cabinet_field:')) {
                    try {
                      const parsed = JSON.parse(raw.replace('cabinet_field:', ''));
                      if (parsed) {
                        const resolvedType = resolveFieldType(parsed, availableCabinetFields);
                        setActiveRuleForm({
                          id: Date.now(),
                          field: parsed.label,
                          fieldKey: parsed.key,
                          type: resolvedType,
                          operator: '=',
                          value: '',
                          val1: '',
                          val2: '',
                          isEditingIndex: null
                        });
                      }
                    } catch (err) {
                      console.error('Failed to parse dropped cabinet field:', err);
                    }
                  }
                }}
                className={`flex-1 p-6 overflow-y-auto flex flex-col justify-between transition-colors ${dragOverCanvas && !activeRuleForm ? 'bg-blue-50/40' : ''
                  }`}
              >
                <div className="space-y-6 max-w-3xl w-full mx-auto">
                  {/* Workflow General Details */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-3xs space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-1.5">
                          Workflow Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={name}
                          maxLength={WORKFLOW_NAME_MAX_LENGTH}
                          onChange={(e) => {
                            setName(e.target.value.slice(0, WORKFLOW_NAME_MAX_LENGTH));
                            if (onClearErrors) onClearErrors('name');
                          }}
                          onBlur={() => setNameTouched(true)}
                          placeholder="e.g. Invoice Approval"
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 outline-none transition-all ${isNameDuplicate || showNameRuleError
                            ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                            : 'border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                            }`}
                        />
                        {isNameDuplicate && (
                          <p className="text-[11px] text-rose-500 font-medium mt-1 flex items-center gap-1">
                            <AlertCircle size={12} className="shrink-0" />
                            A workflow named &quot;{name.trim()}&quot; already exists in this cabinet. Workflow name must be unique.
                          </p>
                        )}
                        {showNameRuleError && (
                          <p className="text-[11px] text-rose-500 font-medium mt-1 flex items-center gap-1">
                            <AlertCircle size={11} className="shrink-0" />
                            {nameRuleError}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">
                          Cabinet <span className="text-rose-500">*</span>
                        </label>
                        {cabinetsList && cabinetsList.length > 0 ? (
                          <>
                            <CustomSelect
                              value={
                                (() => {
                                  if (!currentSelectedCabinet) return '';
                                  const match = findCabinet(currentSelectedCabinet);
                                  return match ? (match.name || String(match.id)) : currentSelectedCabinet;
                                })()
                              }
                              options={cabinetOptions}
                              hasError={step1Attempted && !isCabinetSelected}
                              placeholder="-- Select Cabinet --"
                              onChange={(val) => {
                                fetchCabinetFieldsLive(val);
                                const match = findCabinet(val);
                                if (match) {
                                  setSelectedCabinetIds([String(match.id)]);
                                } else if (val) {
                                  setSelectedCabinetIds([String(val)]);
                                } else {
                                  setSelectedCabinetIds([]);
                                }
                              }}
                            />
                            {step1Attempted && !isCabinetSelected && (
                              <p className="text-[10px] text-rose-500 font-bold mt-1">Cabinet is mandatory. Please select a cabinet.</p>
                            )}
                          </>
                        ) : (
                          <input
                            type="text"
                            readOnly
                            value={cabinetName || 'Cabinet'}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 outline-none cursor-default"
                          />
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-1.5">
                        Description <span className="font-normal text-slate-400 lowercase">(optional)</span>
                      </label>
                      <AutoResizeTextarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value.slice(0, WORKFLOW_DESC_MAX_LENGTH))}
                        maxLength={WORKFLOW_DESC_MAX_LENGTH}
                        minRows={1}
                        minHeight={38}
                        maxHeight={140}
                        placeholder="Describe the workflow purpose (e.g. Invoices needing finance review)"
                        className={`w-full px-3.5 py-2 rounded-xl border text-xs font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 outline-none leading-relaxed break-words ${isDescTooLong
                          ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                          : 'border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                          }`}
                      />
                      {isDescTooLong && (
                        <p className="text-[11px] text-rose-500 font-medium mt-1 flex items-center gap-1">
                          <AlertCircle size={11} className="shrink-0" />
                          Description cannot exceed 200 characters (currently {descLength}).
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Droppable Drop-Zone */}
                  {!activeRuleForm && (
                    <div
                      className={`py-8 px-5 rounded-xl border-2 border-dashed transition-all bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:20px_20px] min-h-[80px] flex items-center justify-center ${dragOverCanvas
                        ? 'border-blue-500 bg-blue-50/40 scale-[1.005]'
                        : 'border-slate-200 hover:border-blue-300'
                        }`}
                    >
                      <p className={`text-center text-xs ${dragOverCanvas ? 'font-bold text-blue-700' : 'font-medium text-slate-400'}`}>
                        {dragOverCanvas
                          ? 'Drop field here to add rule'
                          : 'Drag a cabinet field here or click (+) on the left to add a routing rule'}
                      </p>
                    </div>
                  )}

                  {/* Field Rule Condition Configuration Card */}
                  {activeRuleForm && (
                    <div className="bg-white rounded-2xl border-2 border-blue-500/80 p-5 shadow-md space-y-4 animate-fadeIn">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                            <Settings size={15} />
                          </span>
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Configure Rule Condition</span>
                            <h4 className="text-sm font-bold text-slate-900 mt-0.5">{activeRuleForm.field}</h4>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveRuleForm(null)}
                          className="text-slate-400 hover:text-slate-700 p-1 rounded-md"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      {(() => {
                        const activeFieldType = resolveFieldType(activeRuleForm, availableCabinetFields);
                        const opLower = String(activeRuleForm.operator || '').toLowerCase();
                        const activeRuleError = validateRuleValueAndSchema(activeRuleForm, availableCabinetFields);
                        const hasEnteredValue = opLower === 'between'
                          ? Boolean(String(activeRuleForm.val1 ?? '').trim() && String(activeRuleForm.val2 ?? '').trim())
                          : Boolean(String(activeRuleForm.value ?? '').trim());
                        const showInlineError = !['is_empty', 'is_not_empty'].includes(opLower) && hasEnteredValue && Boolean(activeRuleError);
                        const inputType = activeFieldType === 'number' ? 'number' : activeFieldType === 'date' ? 'date' : 'text';

                        return (
                          <>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {/* Operator selection */}
                              <div>
                                <label className="text-[11px] font-bold text-slate-700 block mb-1">Condition Operator</label>
                                <CustomSelect
                                  value={activeRuleForm.operator}
                                  options={getOperatorsForFieldType(activeFieldType)}
                                  onChange={(val) => setActiveRuleForm({ ...activeRuleForm, operator: val })}
                                  buttonClassName="py-2"
                                />
                              </div>

                              {/* Value Input (enforces schema data type & between range rules) */}
                              {['is_empty', 'is_not_empty'].includes(opLower) ? (
                                <div className="flex items-end">
                                  <div className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                                    No value needed ({activeRuleForm.operator === 'is_empty' ? 'triggers when field is empty' : 'triggers when field has any value'})
                                  </div>
                                </div>
                              ) : activeRuleForm.operator === 'between' ? (
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                                      From / Min <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                      type={inputType}
                                      step={inputType === 'number' ? 'any' : undefined}
                                      value={activeRuleForm.val1 || ''}
                                      onChange={(e) => setActiveRuleForm({ ...activeRuleForm, val1: e.target.value })}
                                      placeholder={inputType === 'date' ? 'Start date' : 'Min value'}
                                      className={`w-full px-3 py-2 rounded-xl border text-xs font-bold text-slate-800 outline-none ${showInlineError ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-blue-500'}`}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                                      To / Max <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                      type={inputType}
                                      step={inputType === 'number' ? 'any' : undefined}
                                      value={activeRuleForm.val2 || ''}
                                      onChange={(e) => setActiveRuleForm({ ...activeRuleForm, val2: e.target.value })}
                                      placeholder={inputType === 'date' ? 'End date' : 'Max value'}
                                      className={`w-full px-3 py-2 rounded-xl border text-xs font-bold text-slate-800 outline-none ${showInlineError ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-blue-500'}`}
                                    />
                                  </div>
                                </div>
                              ) : activeFieldType === 'boolean' ? (
                                <div>
                                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                                    Boolean Value <span className="text-rose-500">*</span>
                                  </label>
                                  <CustomSelect
                                    value={String(activeRuleForm.value ?? '').toLowerCase()}
                                    options={[
                                      { value: 'true', label: 'True' },
                                      { value: 'false', label: 'False' },
                                    ]}
                                    placeholder="Select True or False"
                                    onChange={(val) => setActiveRuleForm({ ...activeRuleForm, value: val })}
                                    buttonClassName="py-2"
                                  />
                                </div>
                              ) : (
                                <div>
                                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                                    Value <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type={inputType}
                                    step={inputType === 'number' ? 'any' : undefined}
                                    value={activeRuleForm.value || ''}
                                    onChange={(e) => setActiveRuleForm({ ...activeRuleForm, value: e.target.value })}
                                    placeholder={
                                      activeFieldType === 'number'
                                        ? 'Enter number value (e.g. 80, 1000)'
                                        : activeFieldType === 'date'
                                          ? 'Select date'
                                          : 'Enter text / code value (e.g. Branch name)'
                                    }
                                    className={`w-full px-3 py-2 rounded-xl border text-xs font-bold text-slate-800 outline-none ${showInlineError ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-blue-500'}`}
                                  />
                                </div>
                              )}
                            </div>

                            {showInlineError && (
                              <p className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                                <AlertCircle size={12} className="shrink-0" />
                                {activeRuleError}
                              </p>
                            )}

                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => setActiveRuleForm(null)}
                                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveActiveRule}
                                disabled={Boolean(activeRuleError)}
                                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                              >
                                <Check size={14} /> Save Rule
                              </button>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  {/* Configured Fields List (Plain & Clean - Only user-added rules) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                        Configured Workflow Fields ({currentRules.length})
                      </h3>
                      {currentRules.length > 0 && (
                        <span className="text-[11px] text-slate-400">Rules active for automated document routing</span>
                      )}
                    </div>

                    {currentRules.length === 0 ? (
                      <div className="p-8 rounded-2xl border border-slate-200 bg-white text-center">
                        <p className="text-xs text-slate-500 font-medium">
                          No routing rules configured yet. Select or drag a cabinet field from the left panel to define criteria.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {currentRules.map((rule, idx) => {
                          const matchedField = availableCabinetFields.find(f => f.label === rule.field || f.key === rule.fieldKey);
                          const Icon = getFieldIcon(matchedField?.type || 'text');
                          return (
                            <div
                              key={rule.id || idx}
                              className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 p-3.5 flex items-center justify-between shadow-3xs transition-all"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 shrink-0">
                                  <Icon size={14} />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-slate-800 truncate">{rule.field || 'Field'}</span>
                                  </div>
                                  <div className="flex items-center gap-1 mt-0.5 font-mono text-[11px] text-purple-700">
                                    <span className="font-bold">{rule.operator || '='}</span>
                                    <span className={`font-bold truncate ${rule.value || (rule.val1 && rule.val2) ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                                      {rule.operator === 'between' ? `${rule.val1 || ''} and ${rule.val2 || ''}` : (rule.value || 'Any value')}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setActiveRuleForm({
                                    id: rule.id || Date.now(),
                                    field: rule.field,
                                    fieldKey: rule.fieldKey || rule.field,
                                    type: resolveFieldType(matchedField || rule, availableCabinetFields),
                                    operator: rule.operator || '=',
                                    value: rule.value || '',
                                    val1: rule.val1 || '',
                                    val2: rule.val2 || '',
                                    isEditingIndex: idx
                                  })}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                  title="Edit rule"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRule(idx)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="Remove rule"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Footer Actions */}
                <div className="pt-6 border-t border-slate-200 flex items-center justify-between max-w-3xl w-full mx-auto">
                  <button
                    type="button"
                    onClick={onBack}
                    className="px-5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer shadow-3xs"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={validateAndProceedToStep2}
                    className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                  >
                    Go to next step <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )
        )}

        {/* ========================================================
            TAB 2: DESIGN WORKFLOW (Flow Joining Diagram - Matching Images 4 & 5)
            ======================================================== */}
        {currentStep === 2 && (
          <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden">

            {/* Top Toolbar: Diagram Mode and Zoom Controls */}
            <div className="px-6 py-2.5 border-b border-slate-200 bg-white/95 backdrop-blur-xs flex items-center justify-between shrink-0 shadow-2xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-blue-700">
                  <Workflow size={13} /> Diagram
                </span>
              </div>

              {/* Zoom & Quick Actions */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setZoomLevel(prev => Math.max(0.7, prev - 0.1))}
                    className="p-1 rounded-lg hover:bg-white text-slate-600 transition-colors cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut size={13} />
                  </button>
                  <span className="text-[11px] font-bold text-slate-600 px-1.5 min-w-[3rem] text-center">
                    {Math.round(zoomLevel * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomLevel(prev => Math.min(1.3, prev + 0.1))}
                    className="p-1 rounded-lg hover:bg-white text-slate-600 transition-colors cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomLevel(1)}
                    className="p-1 rounded-lg hover:bg-white text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                    title="Reset Zoom"
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </div>
            </div>

            {/* Canvas Body Area with Left Flow Palette */}
            <div className="flex-1 flex overflow-hidden">

              {/* Left Flow Elements Palette */}
              <div className="w-64 border-r border-slate-200 bg-white p-4 space-y-4 overflow-y-auto shrink-0 shadow-2xs">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Workflow Nodes</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">Click or touch to configure</p>
                </div>

                <div className="space-y-2">
                  {/* Trigger Event Card */}
                  <div
                    onClick={() => handleOpenTriggerDrawer()}
                    className="p-3 rounded-xl border border-slate-200 hover:border-amber-500 bg-amber-50/50 hover:bg-amber-50 cursor-pointer transition-all flex items-center justify-between group"
                    title="Touch or click to configure Trigger Event"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-slate-900 text-amber-400 group-hover:scale-105 transition-transform">
                        <Zap size={14} fill="#f59e0b" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">Trigger Event</span>
                        <span className="text-[10px] text-slate-400 block truncate max-w-[130px]">
                          {selectedCabinetNames[0] ? `Cabinet: ${selectedCabinetNames[0]}` : 'When file uploaded'}
                        </span>
                      </div>
                    </div>
                    <Settings size={14} className="text-slate-400 group-hover:text-amber-600" />
                  </div>

                  {/* Approval Stage Card (Can add multiple stages!) */}
                  <div
                    draggable={true}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'container' }));
                    }}
                    onClick={() => handleAddContainer()}
                    className="p-3 rounded-xl border border-slate-200 hover:border-purple-500 bg-purple-50/50 hover:bg-purple-50 cursor-pointer transition-all flex items-center justify-between group"
                    title="Touch or click to add an Approval Stage to workflow"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-purple-100 text-purple-700 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                        <Layers size={14} />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">
                          Approval Stage
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Assign approvers & rules
                        </span>
                      </div>
                    </div>
                    <Plus size={14} className="text-purple-600" />
                  </div>

                  {/* Decision Branch Card (Alone Blue Diamond) - Only for Condition-Based */}
                  {!isFileBased && (
                    <div
                      draggable={true}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'decision' }));
                      }}
                      onClick={() => handleAddDecision()}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between group ${canvasDecisions.length > 0
                        ? 'border-blue-600 bg-blue-50/80 shadow-xs'
                        : 'border-slate-200 hover:border-blue-500 bg-blue-50/30 hover:bg-blue-50'
                        }`}
                      title="Touch or click to add Decision Branch alone to canvas"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="relative flex items-center justify-center w-7 h-7 shrink-0">
                          <div className={`absolute w-5 h-5 rounded-xs transition-colors ${canvasDecisions.length > 0 ? 'bg-blue-600 border border-blue-700' : 'bg-blue-100 group-hover:bg-blue-600 border border-blue-300 group-hover:border-blue-600'
                            }`} style={{ transform: 'rotate(45deg)' }} />
                          <GitFork size={11} className={`relative z-10 transition-colors ${canvasDecisions.length > 0 ? 'text-white' : 'text-blue-700 group-hover:text-white'
                            }`} />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">Decision Branch</span>
                          <span className="text-[10px] text-slate-400 block">Route based on condition</span>
                        </div>
                      </div>
                      <Plus size={14} className="text-blue-600" />
                    </div>
                  )}

                  {/* Stop / End Flow Card (Alone Stop Node) */}
                  <div
                    draggable={true}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'stop' }));
                    }}
                    onClick={() => handleAddStop()}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between group ${canvasStops.length > 0
                      ? 'border-rose-400 bg-rose-50/80 shadow-xs'
                      : 'border-slate-200 hover:border-rose-500 bg-rose-50/30 hover:bg-rose-50'
                      }`}
                    title="Touch or click to add Stop Flow alone to canvas"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-rose-100 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition-colors">
                        <Ban size={14} />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">Stop / End Flow</span>
                        <span className="text-[10px] text-slate-400 block">Halt on Rejection</span>
                      </div>
                    </div>
                    <Plus size={14} className="text-rose-600" />
                  </div>
                </div>

                {/* Configured Workflow Fields Section (Shows previously enabled fields with rules only!) - Only in Rule-Based */}
                {!isFileBased && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div
                      onClick={() => setShowSidebarConfiguredFields(!showSidebarConfiguredFields)}
                      className="flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        Workflow Fields
                      </span>
                      <ChevronRight size={13} className={`text-slate-400 transition-transform ${showSidebarConfiguredFields ? 'rotate-90' : ''}`} />
                    </div>

                    {showSidebarConfiguredFields && (
                      <div className="space-y-1.5">
                        {currentRules.length === 0 ? (
                          <p className="text-[10px] text-slate-400 italic py-1">
                            No rules configured in Step 1 yet.
                          </p>
                        ) : (
                          currentRules.map((r, rIdx) => {
                            const mf = availableCabinetFields.find(f => f.label === r.field || f.key === r.fieldKey);
                            const Icon = getFieldIcon(mf?.type || 'text');
                            return (
                              <div
                                key={r.id || rIdx}
                                draggable={true}
                                onDragStart={(e) => {
                                  e.dataTransfer.setData('text/plain', JSON.stringify(r));
                                }}
                                className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-purple-50 hover:border-purple-300 cursor-grab active:cursor-grabbing transition-all flex items-center justify-between group text-xs select-none"
                                title="Drag and drop inside container"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="p-1 rounded bg-white text-slate-600 group-hover:text-purple-600 shrink-0">
                                    <Icon size={12} />
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-bold text-slate-800 truncate block text-[11px]">{r.field}</span>
                                    <span className="text-[10px] text-purple-700 font-mono font-bold block truncate">
                                      {r.operator} {r.operator === 'between' ? `${r.val1 || ''} - ${r.val2 || ''}` : (r.value || '')}
                                    </span>
                                  </div>
                                </div>
                                <GripVertical size={12} className="text-slate-300 group-hover:text-purple-500 shrink-0 ml-1" />
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Arrow Flow Indicator section removed */}
              </div>

              {/* Main Canvas Area */}
              <div
                ref={canvasRef}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  try {
                    const raw = e.dataTransfer.getData('text/plain');
                    if (raw) {
                      const data = JSON.parse(raw);
                      const rect = canvasRef.current?.getBoundingClientRect();
                      const scrollLeft = canvasRef.current?.scrollLeft || 0;
                      const scrollTop = canvasRef.current?.scrollTop || 0;
                      const dropX = rect ? Math.max(30, Math.round((e.clientX - rect.left + scrollLeft) / (zoomLevel || 1) - 150)) : 280;
                      const dropY = rect ? Math.max(30, Math.round((e.clientY - rect.top + scrollTop) / (zoomLevel || 1) - 30)) : 220;

                      if (data.type === 'container') {
                        handleAddContainer({ x: dropX, y: dropY });
                      } else if (data.type === 'decision') {
                        handleAddDecision({ x: dropX, y: dropY });
                      } else if (data.type === 'stop') {
                        handleAddStop({ x: dropX, y: dropY });
                      } else if (data.field) {
                        if (canvasContainers.length > 0) {
                          handleDropFieldIntoContainer(canvasContainers[canvasContainers.length - 1].id, data);
                        } else {
                          const newId = `container-${Date.now()}`;
                          const newRuleObj = {
                            id: data.id || Date.now(),
                            field: data.field,
                            fieldKey: data.fieldKey || data.field,
                            operator: data.operator || '=',
                            value: data.value !== undefined ? data.value : '',
                            val1: data.val1 || '',
                            val2: data.val2 || '',
                            user: data.user || [],
                            logic: data.logic || 'any'
                          };
                          const initialEmails = Array.isArray(data.user) ? data.user : (data.user ? [data.user] : []);
                          setCanvasContainers([{
                            id: newId,
                            title: 'Stage 1',
                            userEmails: initialEmails,
                            logic: data.logic || 'any',
                            rules: [newRuleObj]
                          }]);
                          setNodePositions(prev => ({ ...prev, [newId]: { x: dropX, y: dropY } }));
                          if (onUpdateUiStep) {
                            onUpdateUiStep(0, initialEmails, data.logic || 'any', 'Stage 1');
                          }
                          if (setConditionalLevels) {
                            setConditionalLevels([{
                              id: 1,
                              combinator: combinator || 'AND',
                              rules: [newRuleObj]
                            }]);
                          }
                        }
                      } else if (data.type === 'stage') {
                        handleOpenAddStage(null);
                      }
                    }
                  } catch { /* ignore invalid drop payload */ }
                }}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUp}
                onMouseLeave={handleCanvasMouseUp}
                className="flex-1 overflow-auto p-6 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] relative"
              >

                {/* Diagram View Mode: Freeform Visual Canvas with Multi-Container & Manual Node Connection */}
                <div
                  className="relative transition-transform duration-100 min-h-[1200px] min-w-[1600px] select-none"
                  style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left' }}
                  onClick={(e) => {
                    // Click on canvas background cancels connecting mode
                    if (!e.target.closest('.canvas-node, .port-circle, button')) {
                      setConnectingFrom(null);
                    }
                  }}
                >
                  {/* Active Connecting Helper Banner at top */}
                  {connectingFrom && (
                    <div className="sticky top-4 left-1/2 -translate-x-1/2 z-50 bg-blue-600 text-white text-xs font-bold px-5 py-2.5 rounded-full shadow-xl flex items-center gap-3 animate-bounce w-fit mx-auto border-2 border-white">
                      <span>⚡ Click any node or port to connect (or click canvas background to cancel)</span>
                      <button
                        type="button"
                        onClick={() => setConnectingFrom(null)}
                        className="bg-blue-700 hover:bg-blue-800 rounded-full w-5 h-5 flex items-center justify-center text-[10px] cursor-pointer"
                        title="Cancel connection"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {/* SVG Layer for Dynamic Smart Connection Arrows */}
                  <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" style={{ zIndex: 1 }}>
                    <defs>
                      <marker id="arrow-blue" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 1 L 8 5 L 0 9 z" fill="#3b82f6" />
                      </marker>
                      <marker id="arrow-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 1 L 8 5 L 0 9 z" fill="#10b981" />
                      </marker>
                      <marker id="arrow-red" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 1 L 8 5 L 0 9 z" fill="#f43f5e" />
                      </marker>
                    </defs>

                    {/* Render All Universal Canvas Connections (Strictly valid, non-orphaned) */}
                    {canvasConnections
                      .filter(conn => validNodeIds.has(conn.from) && validNodeIds.has(conn.to) && nodePositions[conn.from] && nodePositions[conn.to])
                      .map((conn) => {
                        const fromPos = nodePositions[conn.from];
                        const toPos = nodePositions[conn.to];
                        const fromDim = getDim(conn.from);
                        const toDim = getDim(conn.to);
                        const calc = getSmartConnectionPath(fromPos, fromDim, toPos, toDim);

                        const strokeColor = conn.color === 'approved' ? '#10b981' : conn.color === 'rejected' ? '#f43f5e' : '#3b82f6';
                        const markerId = conn.color === 'approved' ? 'arrow-green' : conn.color === 'rejected' ? 'arrow-red' : 'arrow-blue';

                        return (
                          <g key={conn.id} className="group/conn">
                            <path
                              d={calc.path}
                              stroke={strokeColor}
                              strokeWidth="2.5"
                              fill="none"
                              markerEnd={`url(#${markerId})`}
                            />
                            {/* Hit path for clicking line directly to toggle color/status (Trigger stays strictly Blue) */}
                            {conn.from !== 'trigger' && (
                              <path
                                d={calc.path}
                                stroke="transparent"
                                strokeWidth="24"
                                fill="none"
                                className="pointer-events-auto cursor-pointer"
                                onClick={() => handleToggleConnectionOutcome(conn.id)}
                                title={String(conn.from).startsWith('decision') ? 'Click to toggle Passed (Green) / Failed (Red)' : 'Click to toggle Approved (Green) / Reject (Red)'}
                              />
                            )}

                            {/* Midpoint Pill: Clean centered pill without any (x) symbol */}
                            {conn.from !== 'trigger' && Boolean(conn.label || conn.color === 'approved' || conn.color === 'rejected') && (
                              <g
                                className="pointer-events-auto cursor-pointer"
                                onClick={() => handleToggleConnectionOutcome(conn.id)}
                                title="Click to toggle branch outcome"
                              >
                                <rect
                                  x={calc.midX - 28}
                                  y={calc.midY - 10}
                                  width="56"
                                  height="20"
                                  rx="10"
                                  fill="white"
                                  stroke={strokeColor}
                                  strokeWidth="1.5"
                                  className="shadow-xs hover:shadow-sm"
                                />
                                <text
                                  x={calc.midX}
                                  y={calc.midY + 3.5}
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fontWeight="800"
                                  fill={strokeColor}
                                  className="select-none pointer-events-none"
                                >
                                  {conn.label || (conn.color === 'approved' ? 'Approved' : conn.color === 'rejected' ? 'Reject' : '')}
                                </text>
                              </g>
                            )}
                          </g>
                        );
                      })}

                    {/* Live Connecting Guideline to mouse pointer */}
                    {connectingFrom && nodePositions[connectingFrom.id] && (() => {
                      const fromDim = getDim(connectingFrom.id);
                      const fromPos = nodePositions[connectingFrom.id];
                      const fromX = fromPos.x + fromDim.width / 2;
                      const fromY = fromPos.y + fromDim.height;
                      const toX = mousePos.x;
                      const toY = mousePos.y;
                      const midY = (fromY + toY) / 2;
                      return (
                        <path
                          d={`M ${fromX} ${fromY} C ${fromX} ${midY}, ${toX} ${midY}, ${toX} ${toY}`}
                          stroke="#3b82f6"
                          strokeWidth="2.5"
                          strokeDasharray="6 4"
                          fill="none"
                          className="animate-pulse"
                        />
                      );
                    })()}
                  </svg>

                  {/* ==========================================
                      1. TRIGGER EVENT CARD (Draggable on Canvas - Compact Width: 250px)
                      ========================================== */}
                  <div
                    id="trigger"
                    style={{
                      position: 'absolute',
                      left: nodePositions.trigger?.x || 380,
                      top: nodePositions.trigger?.y || 40,
                      width: 250,
                      zIndex: 10
                    }}
                    onMouseDown={(e) => handleStartDragNode('trigger', e)}
                    onTouchStart={(e) => handleStartDragNode('trigger', e)}
                    onClick={(e) => {
                      if (isDraggingNodeRef.current || dragDistanceRef.current > 5) return;
                      if (e.target.closest('.port-circle')) return;
                      handleNodeOrPortConnect('trigger');
                    }}
                    className={`canvas-node bg-white rounded-2xl border-2 shadow-sm px-3 py-2 flex items-center justify-between relative group hover:shadow-md cursor-pointer transition-all ${connectingFrom && connectingFrom.id !== 'trigger'
                      ? 'border-blue-500 ring-4 ring-blue-200'
                      : 'border-slate-900 hover:border-blue-500'
                      }`}
                    title={connectingFrom ? "Click to connect to Trigger Event" : "Trigger Event — click to configure settings (drag to move)"}
                  >
                    {/* Connection Ports on 4 sides */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNodeOrPortConnect('trigger', 'bottom');
                      }}
                      className="port-circle absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 flex items-center justify-center cursor-pointer z-30 group/port"
                      title="Bottom Port: touch to connect / disconnect"
                    >
                      <div className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow-md transition-all group-hover/port:scale-125 ${connectingFrom?.id === 'trigger'
                        ? 'bg-blue-600 ring-4 ring-blue-400 animate-pulse'
                        : 'bg-blue-600 ring-2 ring-blue-300'
                        }`} />
                    </div>
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNodeOrPortConnect('trigger', 'top');
                      }}
                      className="port-circle absolute -top-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-slate-800 border-2 border-white shadow-xs z-20 cursor-pointer hover:scale-125 transition-transform"
                      title="Top Port: touch to connect / disconnect"
                    />
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNodeOrPortConnect('trigger', 'left');
                      }}
                      className="port-circle absolute -left-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-slate-800 border-2 border-white shadow-xs z-20 cursor-pointer hover:scale-125 transition-transform"
                      title="Left Port: touch to connect / disconnect"
                    />
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNodeOrPortConnect('trigger', 'right');
                      }}
                      className="port-circle absolute -right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-slate-800 border-2 border-white shadow-xs z-20 cursor-pointer hover:scale-125 transition-transform"
                      title="Right Port: touch to connect / disconnect"
                    />

                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-slate-950 text-amber-400 flex items-center justify-center shrink-0">
                        <Zap size={14} fill="#f59e0b" className="text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[9px] font-black uppercase tracking-wider text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
                          Trigger Event
                        </span>
                        <h4 className="text-xs font-black text-slate-900 mt-0.5 truncate">
                          Cabinet: <span className="text-blue-600">{selectedCabinetNames.length > 2 ? `${selectedCabinetNames.slice(0, 2).join(', ')} +${selectedCabinetNames.length - 2}` : selectedCabinetNames.join(', ') || cabinetName || 'Invoice'}</span>
                        </h4>
                        <p className="text-[9px] text-slate-400 truncate mt-0.5" title={selectedTriggerEvent}>
                          {selectedTriggerEvent || 'When document is uploaded'}
                        </p>
                      </div>
                    </div>

                    {/* Explicit Configure Gear Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenTriggerDrawer();
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer shrink-0 ml-1"
                      title="Configure Trigger Event"
                    >
                      <Settings size={13} />
                    </button>
                  </div>

                  {/* ==========================================
                      2. MULTI-CONTAINER CARDS (Compact Width: 235px)
                      ========================================== */}
                  {canvasContainers.map((container, cIdx) => {
                    const pos = nodePositions[container.id] || { x: 260 + cIdx * 45, y: 180 + cIdx * 50 };
                    const isSourceOfConnecting = connectingFrom?.id === container.id;
                    const hasConns = canvasConnections.some(c => c.from === container.id || c.to === container.id);

                    return (
                      <div
                        key={container.id}
                        id={container.id}
                        style={{
                          position: 'absolute',
                          left: pos.x,
                          top: pos.y,
                          width: 235,
                          zIndex: 10
                        }}
                        onMouseDown={(e) => handleStartDragNode(container.id, e)}
                        onTouchStart={(e) => handleStartDragNode(container.id, e)}
                        onClick={(e) => {
                          if (isDraggingNodeRef.current || dragDistanceRef.current > 5) return;
                          if (e.target.closest('.port-circle')) return;
                          handleNodeOrPortConnect(container.id);
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (isFileBased) return;
                          try {
                            const raw = e.dataTransfer.getData('text/plain');
                            if (raw) {
                              const data = JSON.parse(raw);
                              if (data && data.field) {
                                handleDropFieldIntoContainer(container.id, data);
                              }
                            }
                          } catch { /* ignore invalid drop payload */ }
                        }}
                        className={`canvas-node bg-purple-50/90 border-2 rounded-2xl p-2.5 shadow-sm relative cursor-move select-none hover:shadow-md transition-all group ${connectingFrom && connectingFrom.id !== container.id
                          ? 'border-blue-500 ring-4 ring-blue-300 bg-blue-50/80 cursor-pointer animate-pulse'
                          : isSourceOfConnecting
                            ? 'border-purple-600 ring-4 ring-purple-300'
                            : 'border-purple-300 hover:border-purple-500'
                          }`}
                        title={connectingFrom ? "Click anywhere on this Container to connect/disconnect!" : (isFileBased ? `${container.title} — drag to move (click ⚙ to configure)` : `${container.title} — drag to move, drop fields inside`)}
                      >
                        {/* Top Connection Port */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(container.id, 'top');
                          }}
                          className="port-circle absolute -top-3 left-1/2 -translate-x-1/2 w-6 h-6 flex items-center justify-center cursor-pointer z-30 group/port"
                          title="Top Port: touch to connect / disconnect"
                        >
                          <div className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow-md transition-all group-hover/port:scale-125 ${hasConns
                            ? 'bg-purple-600 ring-2 ring-purple-300'
                            : 'bg-slate-400 group-hover/port:bg-purple-600'
                            }`} />
                        </div>

                        {/* Bottom Connection Port */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(container.id, 'bottom');
                          }}
                          className="port-circle absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 flex items-center justify-center cursor-pointer z-30 group/port"
                          title="Bottom Port: touch to connect / disconnect"
                        >
                          <div className="w-3.5 h-3.5 rounded-full bg-purple-600 group-hover/port:bg-amber-500 border-2 border-white shadow-xs transition-all group-hover/port:scale-125" />
                        </div>

                        {/* Left & Right Ports */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(container.id, 'left');
                          }}
                          className="port-circle absolute -left-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-purple-600 border-2 border-white shadow-xs z-20 cursor-pointer hover:scale-125 transition-transform"
                          title="Left Port: touch to connect / disconnect"
                        />
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(container.id, 'right');
                          }}
                          className="port-circle absolute -right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-purple-600 border-2 border-white shadow-xs z-20 cursor-pointer hover:scale-125 transition-transform"
                          title="Right Port: touch to connect / disconnect"
                        />

                        {/* Header */}
                        <div className="flex items-center justify-between pb-1 border-b border-purple-100">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="p-1 rounded-lg bg-purple-200/80 text-purple-700 shrink-0">
                              <Layers size={12} />
                            </span>
                            <span className="text-xs font-black text-purple-900 truncate">
                              {container.title ? container.title.replace(/^Container/i, 'Stage') : `Stage ${cIdx + 1}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 ml-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEditStage(cIdx);
                              }}
                              className="p-1 text-purple-500 hover:text-purple-800 hover:bg-purple-100 rounded transition-colors cursor-pointer"
                              title="Configure Stage Rules / Approvers"
                            >
                              <Settings size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveContainer(container.id);
                              }}
                              className="p-1 text-purple-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                              title="Remove Stage"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        </div>

                        {/* Body: Stage Approvers for File-Based, Dropped Rules for Rule-Based */}
                        {isFileBased ? (
                          <div className="mt-1.5 min-h-[38px] text-[10px] text-purple-900 bg-white/95 p-1.5 rounded-xl border border-purple-200 space-y-1 shadow-3xs">
                            <div className="flex items-center justify-between text-[8px] font-bold text-slate-400">
                              <span className="flex items-center gap-1">
                                APPROVERS {((uiSteps[cIdx]?.userEmails?.length || 0) || (container.userEmails?.length || 0)) > 0 ? `(${uiSteps[cIdx]?.userEmails?.length || container.userEmails?.length})` : ''}
                              </span>
                              <span className="text-purple-600 uppercase font-black text-[8px]">
                                {(uiSteps[cIdx]?.logic || container.logic) === 'all' ? 'All' : 'Any'}
                              </span>
                            </div>
                            {((uiSteps[cIdx]?.userEmails && uiSteps[cIdx].userEmails.length > 0) || (container.userEmails && container.userEmails.length > 0)) ? (
                              <div className="flex flex-wrap gap-1 max-h-14 overflow-y-auto custom-scrollbar pt-0.5 pr-0.5">
                                {(uiSteps[cIdx]?.userEmails || container.userEmails || []).map((email, eIdx) => (
                                  <span key={eIdx} className="inline-flex items-center px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[9px] font-bold truncate max-w-[95px]" title={email}>
                                    {getUserDisplayName(email)}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <p className="text-[9px] text-slate-400 italic py-0.5 text-center">
                                Click ⚙ to assign approvers
                              </p>
                            )}
                            {Array.isArray(container.rules) && container.rules.length > 0 && (
                              <div className="pt-1 mt-1 border-t border-purple-100 flex items-center justify-between text-[9px] text-blue-700 font-bold">
                                <span className="inline-flex items-center gap-1 truncate">
                                  <Sparkles size={10} className="shrink-0" />
                                  {container.rules.length} condition{container.rules.length === 1 ? '' : 's'}
                                </span>
                                <span className="text-[8px] uppercase text-slate-400 shrink-0">
                                  {container.ruleCombinator || 'AND'}
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="mt-1.5 space-y-1.5">
                            <div className="min-h-[32px] text-[10px] text-purple-800 bg-white/95 p-1.5 rounded-xl border border-purple-200 space-y-0.5 bg-[radial-gradient(#e9d5ff_1px,transparent_1px)] [background-size:16px_16px]">
                              {container.rules && container.rules.length > 0 ? (
                                container.rules.map((r, rI) => (
                                  <div key={rI} className="flex items-center justify-between font-mono text-[10px] py-0.5 border-b border-purple-50 last:border-none">
                                    <span className="font-bold text-slate-800 truncate">• {r.field}</span>
                                    <div className="flex items-center gap-1 shrink-0 ml-1">
                                      <span className="text-purple-700 font-black text-[9px]">
                                        {r.operator} {r.operator === 'between' ? `${r.val1}-${r.val2}` : r.value}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleRemoveFieldFromContainer(container.id, rI);
                                        }}
                                        className="text-slate-300 hover:text-rose-500 p-0.5 rounded cursor-pointer"
                                        title="Remove field"
                                      >
                                        <X size={10} />
                                      </button>
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <div className="text-center py-1 text-slate-400 text-[9px] italic">
                                  Drag workflow fields here
                                </div>
                              )}
                            </div>
                            <div className="bg-white/95 px-2 py-1 rounded-lg border border-purple-200/80 text-[9px]">
                              <div className="flex items-center justify-between text-[8px] font-bold text-slate-400 mb-0.5">
                                <span>APPROVERS {((uiSteps[cIdx]?.userEmails?.length || 0) || (container.userEmails?.length || 0)) > 0 ? `(${uiSteps[cIdx]?.userEmails?.length || container.userEmails?.length})` : ''}</span>
                                <span className="text-purple-600 uppercase font-black">
                                  {(uiSteps[cIdx]?.logic || container.logic) === 'all' ? 'All' : 'Any'}
                                </span>
                              </div>
                              {((uiSteps[cIdx]?.userEmails && uiSteps[cIdx].userEmails.length > 0) || (container.userEmails && container.userEmails.length > 0)) ? (
                                <div className="flex flex-wrap gap-1 max-h-12 overflow-y-auto custom-scrollbar">
                                  {(uiSteps[cIdx]?.userEmails || container.userEmails || []).map((email, eIdx) => (
                                    <span key={eIdx} className="inline-flex items-center px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[9px] font-bold truncate max-w-[95px]" title={email}>
                                      {getUserDisplayName(email)}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[9px] text-slate-400 italic text-center">Click ⚙ to assign approvers</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* ==========================================
                      3. STANDALONE DECISION DIAMONDS (Compact Size: 56px)
                      ========================================== */}
                  {canvasDecisions.map((decision, dIdx) => {
                    const pos = nodePositions[decision.id] || { x: 440 + dIdx * 50, y: 270 + dIdx * 60 };
                    return (
                      <div
                        key={decision.id}
                        id={decision.id}
                        style={{
                          position: 'absolute',
                          left: pos.x,
                          top: pos.y,
                          width: 56,
                          height: 56,
                          zIndex: 10
                        }}
                        onMouseDown={(e) => handleStartDragNode(decision.id, e)}
                        onTouchStart={(e) => handleStartDragNode(decision.id, e)}
                        onClick={(e) => {
                          if (isDraggingNodeRef.current || dragDistanceRef.current > 5) return;
                          if (connectingFrom && connectingFrom.id !== decision.id) {
                            e.stopPropagation();
                            handleNodeOrPortConnect(decision.id);
                            return;
                          }
                          if (!connectingFrom) {
                            e.stopPropagation();
                            handleOpenDecisionDrawer(decision.id);
                          }
                        }}
                        className="canvas-node flex items-center justify-center cursor-move select-none group"
                        title={connectingFrom ? "Click to connect to Decision Branch" : "Decision Branch — drag to move, click to configure conditions/branches, click ports to connect"}
                      >
                        {/* 4 Port Dots */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(decision.id, 'top');
                          }}
                          className="port-circle absolute -top-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-xs z-20 hover:scale-125 transition-transform cursor-pointer"
                          title="Top Port: click to connect"
                        />
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(decision.id, 'bottom');
                          }}
                          className="port-circle absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-xs z-20 hover:scale-125 transition-transform cursor-pointer"
                          title="Bottom Port: click to connect"
                        />
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(decision.id, 'left');
                          }}
                          className="port-circle absolute -left-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-xs z-20 hover:scale-125 transition-transform cursor-pointer"
                          title="Left Port: click to connect"
                        />
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNodeOrPortConnect(decision.id, 'right');
                          }}
                          className="port-circle absolute -right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow-xs z-20 hover:scale-125 transition-transform cursor-pointer"
                          title="Right Port: click to connect"
                        />

                        {/* Solid Blue Diamond (Compact) */}
                        <div
                          className={`w-11 h-11 bg-blue-600 hover:bg-blue-700 rounded-lg shadow-md flex items-center justify-center transition-all group-hover:scale-105 ${connectingFrom && connectingFrom.id !== decision.id ? 'ring-4 ring-blue-300 animate-pulse' : ''
                            }`}
                          style={{ transform: 'rotate(45deg)' }}
                        />
                        <span className="absolute inset-0 flex items-center justify-center text-white font-bold text-[10px] pointer-events-none tracking-tight">
                          decision
                        </span>

                        {/* Remove button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveDecision(decision.id);
                          }}
                          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-xs z-30 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          title="Remove Decision Branch"
                        >
                          <X size={9} />
                        </button>
                      </div>
                    );
                  })}

                  {/* ==========================================
                      4. STANDALONE STOP BUTTON ALONE (Compact Width: 160px)
                      ========================================== */}
                  {canvasStops.map((stop, sIdx) => {
                    const pos = nodePositions[stop.id] || { x: 420 + sIdx * 50, y: 310 + sIdx * 60 };
                    return (
                      <div
                        key={stop.id}
                        id={stop.id}
                        style={{
                          position: 'absolute',
                          left: pos.x,
                          top: pos.y,
                          width: 160,
                          zIndex: 10
                        }}
                        onMouseDown={(e) => handleStartDragNode(stop.id, e)}
                        onTouchStart={(e) => handleStartDragNode(stop.id, e)}
                        onClick={(e) => {
                          if (isDraggingNodeRef.current || dragDistanceRef.current > 5) return;
                          if (connectingFrom && connectingFrom.id !== stop.id) {
                            e.stopPropagation();
                            handleNodeOrPortConnect(stop.id);
                          } else if (!connectingFrom) {
                            setDrawerMode('stop');
                            setDrawerOpen(true);
                          }
                        }}
                        className={`canvas-node bg-white hover:bg-rose-50/80 border-2 border-rose-500 rounded-2xl px-2.5 py-1.5 shadow-sm hover:shadow-md flex items-center justify-between cursor-move select-none transition-all group ${connectingFrom && connectingFrom.id !== stop.id ? 'ring-4 ring-rose-300 animate-pulse' : ''
                          }`}
                        title={connectingFrom ? "Click to connect to Stop Flow" : "Stop Flow button — drag to move (click ⚙ to configure)"}
                      >
                        {/* Connection Ports on 4 sides (Strictly Incoming Only) */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (connectingFrom && connectingFrom.id !== stop.id) {
                              handleNodeOrPortConnect(stop.id, 'top');
                            }
                          }}
                          className={`port-circle absolute -top-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-white shadow-xs z-20 transition-transform ${connectingFrom && connectingFrom.id !== stop.id ? 'cursor-pointer hover:scale-125 animate-pulse' : 'cursor-default opacity-50'}`}
                          title={connectingFrom ? "Click to connect line to Stop Flow" : "Stop Flow (End of flow - accepts incoming line only)"}
                        />
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (connectingFrom && connectingFrom.id !== stop.id) {
                              handleNodeOrPortConnect(stop.id, 'bottom');
                            }
                          }}
                          className={`port-circle absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-white shadow-xs z-20 transition-transform ${connectingFrom && connectingFrom.id !== stop.id ? 'cursor-pointer hover:scale-125 animate-pulse' : 'cursor-default opacity-50'}`}
                          title={connectingFrom ? "Click to connect line to Stop Flow" : "Stop Flow (End of flow - accepts incoming line only)"}
                        />
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (connectingFrom && connectingFrom.id !== stop.id) {
                              handleNodeOrPortConnect(stop.id, 'left');
                            }
                          }}
                          className={`port-circle absolute -left-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-white shadow-xs z-20 transition-transform ${connectingFrom && connectingFrom.id !== stop.id ? 'cursor-pointer hover:scale-125 animate-pulse' : 'cursor-default opacity-50'}`}
                          title={connectingFrom ? "Click to connect line to Stop Flow" : "Stop Flow (End of flow - accepts incoming line only)"}
                        />
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            if (connectingFrom && connectingFrom.id !== stop.id) {
                              handleNodeOrPortConnect(stop.id, 'right');
                            }
                          }}
                          className={`port-circle absolute -right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-white shadow-xs z-20 transition-transform ${connectingFrom && connectingFrom.id !== stop.id ? 'cursor-pointer hover:scale-125 animate-pulse' : 'cursor-default opacity-50'}`}
                          title={connectingFrom ? "Click to connect line to Stop Flow" : "Stop Flow (End of flow - accepts incoming line only)"}
                        />

                        {/* Stop Button Content */}
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="w-6 h-6 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                            <Ban size={13} />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[11px] font-black text-rose-900 block truncate leading-tight">Stop Flow</span>
                            <span className="text-[9px] text-rose-500 font-bold block truncate leading-tight">
                              {rejectionPolicy === 'continue' ? 'Continue' : 'Halt'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 ml-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrawerMode('stop');
                              setDrawerOpen(true);
                            }}
                            className="p-1 rounded text-rose-400 hover:text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                            title="Configure Stop Policy"
                          >
                            <Settings size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveStop(stop.id);
                            }}
                            className="p-1 rounded text-rose-300 hover:text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                            title="Remove Stop button"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}




                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 3: REVIEW / CONFIGURE (Test Run Gate + Publish)
            ======================================================== */}
        {currentStep === 3 && (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 bg-slate-50/70 overflow-y-auto custom-scrollbar">
            <div className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200/90 shadow-xl p-7 sm:p-8 flex flex-col items-center text-center animate-fadeIn">

              {/* Status Icon Circle */}
              <div
                onClick={() => {
                  if (!workflowConnectivity.isValid || testRunState.status === 'running') return;
                  runFlowTest();
                }}
                className={`relative mb-4 transition-all select-none ${!workflowConnectivity.isValid || testRunState.status === 'running'
                  ? 'cursor-not-allowed'
                  : 'cursor-pointer hover:scale-105 active:scale-95 group'
                  }`}
                title={
                  !workflowConnectivity.isValid
                    ? 'All nodes (Trigger, Stage, and Stop Flow) must be connected in Step 2'
                    : testRunState.status !== 'passed'
                      ? 'Click to Run Background Test'
                      : 'Test Passed — Click to Re-run Test'
                }
              >
                {testRunState.status === 'running' ? (
                  <div className="w-20 h-20 rounded-full bg-blue-50 border-2 border-blue-400 flex items-center justify-center shadow-sm">
                    <div className="w-9 h-9 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : testRunState.status === 'failed' || !workflowConnectivity.isValid ? (
                  <div className="w-20 h-20 rounded-full bg-rose-50 border-2 border-dashed border-rose-300 flex items-center justify-center shadow-xs text-rose-500">
                    <AlertTriangle size={36} strokeWidth={2.2} />
                  </div>
                ) : testRunState.status === 'passed' ? (
                  <div className="w-20 h-20 rounded-full bg-[#b4e69b] border-2 border-[#52a447] flex items-center justify-center shadow-md animate-scaleIn">
                    <Check size={40} className="text-white drop-shadow-xs" strokeWidth={3.5} />
                    <span className="absolute top-1.5 right-3 text-white text-xs select-none">✦</span>
                  </div>
                ) : (
                  <div className="w-20 h-20 rounded-full bg-slate-50 hover:bg-blue-50 border-2 border-dashed border-slate-300 hover:border-blue-400 flex items-center justify-center shadow-xs transition-colors text-slate-400 hover:text-blue-600">
                    <Play size={32} className="ml-1" />
                  </div>
                )}
              </div>

              {/* Title & Subtext */}
              <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                {!workflowConnectivity.isValid
                  ? 'Workflow Path Incomplete'
                  : testRunState.status === 'running'
                    ? 'Running Workflow Verification...'
                    : testRunState.status === 'passed'
                      ? 'Test Run Passed — Ready to Publish'
                      : testRunState.status === 'failed'
                        ? 'Test Run Failed'
                        : 'Run Test Before Publishing'}
              </h3>

              {!workflowConnectivity.isValid ? (
                <div className="mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left w-full">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-xs mb-2.5">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                    <span>Pipeline Requirements Missing:</span>
                  </div>
                  <ul className="text-[11px] text-amber-800 space-y-1.5 list-disc list-inside">
                    {workflowConnectivity.errors.map((err, eIdx) => (
                      <li key={eIdx} className="leading-relaxed">{err}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => navigateToStep(2)}
                    className="mt-4 w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all text-center cursor-pointer shadow-3xs flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft size={14} /> Go to Step 2 (Design Workflow) to Connect
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-500 mt-1.5 max-w-md">
                    {testRunState.status === 'passed'
                      ? `All background checks passed for "${name.trim() || 'Workflow'}". Click "${wfId && isWorkflowEnabled ? 'Publish Changes' : 'Publish Workflow'}" below to make it live.`
                      : testRunState.status === 'failed'
                        ? 'One or more checks failed. Fix the highlighted issue and re-run the test to unlock publishing.'
                        : 'Click "Run Test" to verify trigger configuration, canvas path traversal, stage approvers, and backend rules before the Publish button is unlocked.'}
                  </p>

                  {/* Background Test Results Card (Inspired by attached Test Passed design) */}
                  {testRunState.status !== 'idle' && (
                    <div
                      className={`mt-5 w-full rounded-2xl border p-4 text-left transition-all ${testRunState.status === 'passed'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : testRunState.status === 'failed'
                          ? 'bg-rose-50/70 border-rose-200'
                          : 'bg-slate-50 border-slate-200'
                        }`}
                    >
                      {/* Card Header: Status + 200 OK · XX ms */}
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/5">
                        <div className="flex items-center gap-2">
                          {testRunState.status === 'passed' ? (
                            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                          ) : testRunState.status === 'failed' ? (
                            <AlertCircle size={16} className="text-rose-600 shrink-0" />
                          ) : (
                            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />
                          )}
                          <span
                            className={`text-xs font-black ${testRunState.status === 'passed'
                              ? 'text-emerald-800'
                              : testRunState.status === 'failed'
                                ? 'text-rose-800'
                                : 'text-slate-800'
                              }`}
                          >
                            {testRunState.status === 'passed'
                              ? 'Test passed'
                              : testRunState.status === 'failed'
                                ? 'Test failed'
                                : 'Checking workflow pipeline...'}
                          </span>
                        </div>
                        {testRunState.durationMs !== null && (
                          <span
                            className={`text-[11px] font-bold font-mono ${testRunState.status === 'passed'
                              ? 'text-emerald-700'
                              : testRunState.status === 'failed'
                                ? 'text-rose-700'
                                : 'text-slate-500'
                              }`}
                          >
                            {testRunState.httpStatus} · {testRunState.durationMs} ms
                          </span>
                        )}
                      </div>

                      {/* Step-by-step check list */}
                      <div className="mt-3 space-y-2">
                        {testRunState.checks.map((chk) => (
                          <div key={chk.key} className="flex items-start justify-between gap-3 text-[11px]">
                            <div className="flex items-start gap-2 min-w-0">
                              {chk.status === 'passed' ? (
                                <Check size={13} className="text-emerald-600 shrink-0 mt-0.5" strokeWidth={2.8} />
                              ) : chk.status === 'failed' ? (
                                <X size={13} className="text-rose-600 shrink-0 mt-0.5" strokeWidth={2.8} />
                              ) : chk.status === 'running' ? (
                                <div className="w-3 h-3 mt-0.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />
                              ) : (
                                <Clock size={12} className="text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <span className="font-bold text-slate-800 block">{chk.label}</span>
                                <span
                                  className={`block text-[10.5px] ${chk.status === 'failed' ? 'text-rose-700 font-semibold' : 'text-slate-500'
                                    }`}
                                >
                                  {chk.detail}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Trace / Payload Box on Pass (Matching Reference Screenshot Style) */}
                      {testRunState.status === 'passed' && testRunState.summary && (
                        <div className="mt-3 rounded-xl bg-white/90 border border-emerald-200/80 px-3.5 py-2.5 font-mono text-[11px] text-slate-600 space-y-0.5">
                          <div>&quot;cabinet&quot;: &quot;{testRunState.summary.cabinet}&quot;</div>
                          <div>&quot;mode&quot;: &quot;{testRunState.summary.mode}&quot;, &quot;trigger&quot;: &quot;{testRunState.summary.trigger}&quot;</div>
                          <div>&quot;stages&quot;: {testRunState.summary.stages}, &quot;approvers&quot;: {testRunState.summary.approvers}, &quot;dryRun&quot;: &quot;{testRunState.summary.simulation}&quot;</div>
                        </div>
                      )}

                      {/* Quick jump link on Fail */}
                      {testRunState.status === 'failed' && testRunState.failedStepTarget && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false);
                            navigateToStep(testRunState.failedStepTarget);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 hover:text-rose-900 hover:underline cursor-pointer"
                        >
                          <ArrowLeft size={12} />
                          Go to Step {testRunState.failedStepTarget} to fix this issue
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* Action Buttons Bar */}
              <div className="w-full mt-7 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                {/* Cancel Button */}
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-bold transition-all shadow-3xs flex items-center justify-center gap-2 cursor-pointer"
                  title="Exit without saving"
                >
                  <X size={15} className="text-slate-400" />
                  Cancel
                </button>

                {/* Action Group: Save as Draft, Test Run, and Conditional Publish */}
                <div className="flex flex-wrap items-center justify-end gap-2.5 w-full sm:w-auto">
                  {/* Save as Draft / Move to Draft Button */}
                  <button
                    type="button"
                    disabled={isPublishing || testRunState.status === 'running'}
                    onClick={async () => {
                      if (isPublishing) return;
                      if (onSaveWorkflow) {
                        const targetCab = selectedCabinetIds?.[0] || (cabinetId !== 'all' ? cabinetId : null) || cabinetsList?.[0]?.id;
                        const canvasLayout = buildCanvasLayout();
                        const res = await onSaveWorkflow(false, targetCab, canvasLayout);
                        if (res && onBack) onBack();
                      }
                    }}
                    className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border text-xs font-bold transition-all shadow-3xs flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${isWorkflowEnabled
                      ? 'border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-amber-800'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    title={isWorkflowEnabled ? 'Unpublish workflow and move to Draft' : 'Save as draft'}
                  >
                    {isPublishing ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-slate-500 border-t-transparent rounded-full animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <FileText size={15} className={isWorkflowEnabled ? 'text-amber-600' : 'text-slate-400'} />
                        {isWorkflowEnabled ? 'Move to Draft' : 'Save as Draft'}
                      </>
                    )}
                  </button>

                  {/* Test Run Button */}
                  <button
                    type="button"
                    disabled={isPublishing || testRunState.status === 'running' || !workflowConnectivity.isValid}
                    onClick={runFlowTest}
                    className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${!workflowConnectivity.isValid
                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      : testRunState.status === 'running'
                        ? 'bg-blue-100 text-blue-700 border border-blue-200 cursor-wait'
                        : testRunState.status === 'passed'
                          ? 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer'
                          : 'bg-[#0B132B] hover:bg-[#15234d] text-white shadow-xs cursor-pointer active:scale-[0.98]'
                      }`}
                    title="Run full background verification of trigger, paths, approvers, and rules"
                  >
                    {testRunState.status === 'running' ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                        Testing Flow...
                      </>
                    ) : (
                      <>
                        <Play size={14} />
                        {testRunState.status === 'passed' ? 'Re-run Test' : 'Test Run'}
                      </>
                    )}
                  </button>

                  {/* Publish Workflow / Publish Changes Button — ONLY shown after ALL Test Run checks pass */}
                  {testRunState.status === 'passed' && workflowConnectivity.isValid && (
                    <button
                      type="button"
                      disabled={isPublishing}
                      onClick={async () => {
                        if (isPublishing) return;
                        if (onSaveWorkflow) {
                          const targetCab = selectedCabinetIds?.[0] || (cabinetId !== 'all' ? cabinetId : null) || cabinetsList?.[0]?.id;
                          const canvasLayout = buildCanvasLayout();
                          const res = await onSaveWorkflow(true, targetCab, canvasLayout);
                          if (res && onBack) onBack();
                        }
                      }}
                      className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap animate-scaleIn ${isPublishing
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs hover:shadow-emerald-600/20 cursor-pointer active:scale-[0.98]'
                        }`}
                      title={wfId && isWorkflowEnabled ? 'Publish changes live' : 'Publish workflow live'}
                    >
                      {isPublishing ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Publishing...
                        </>
                      ) : (
                        <>
                          <Check size={15} strokeWidth={2.5} className="text-white" />
                          {wfId && isWorkflowEnabled ? 'Publish Changes' : 'Publish Workflow'}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Secondary button: Back to Step 2 */}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  navigateToStep(2);
                }}
                className="mt-4 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer flex items-center gap-1"
              >
                <ChevronLeft size={14} /> Back to Design Workflow
              </button>

              {/* Status footer */}
              <div className="mt-8 pt-4 border-t border-slate-100 w-full flex items-center justify-between text-xs text-slate-500">
                <span>Cabinet: <strong className="text-slate-800">{cabinetName || 'Cabinet'}</strong></span>
                <span className="inline-flex items-center gap-1.5 font-bold">
                  Status:
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${Boolean(isActive) && workflowConnectivity.isValid
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                    }`}>
                    {Boolean(isActive) && workflowConnectivity.isValid ? 'Published' : 'Draft'}
                  </span>
                </span>
              </div>

            </div>
          </div>
        )}

        {/* ========================================================
          SLIDE-OVER DRAWER (Pinned Header, Body Scroll, Pinned Footer)
          ======================================================== */}
        {drawerOpen && currentStep === 2 && (
          <div
            className="absolute inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[2px] transition-opacity animate-fadeIn"
            onClick={() => setDrawerOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden animate-slideLeft"
              onClick={(e) => e.stopPropagation()}
            >

              {drawerMode === 'trigger' ? (
                /* =================================================
                   TRIGGER EVENT DRAWER (File Trigger Catalog)
                   ================================================= */
                <>
                  {/* Drawer Header */}
                  <div className="shrink-0 px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shadow-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200/60">
                        <Zap size={18} />
                      </span>
                      <div>
                        <h3 className="text-base font-black text-slate-900">Trigger Event</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Configure trigger catalog for {cabinetName || 'Cabinet'}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Drawer Body - Inside ONLY scrolls */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6 custom-scrollbar pb-8 bg-white">
                    {/* Document Trigger Catalog Selector (matching screenshot) */}
                    <div>
                      <label className="text-sm font-bold text-slate-800 block mb-2">
                        Document trigger
                      </label>

                      {/* Dropdown Box matching screenshot */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setTriggerDropdownOpen(prev => !prev)}
                          className="w-full px-4 py-3 rounded-xl border border-blue-400/80 bg-white hover:border-blue-500 flex items-center justify-between text-left text-xs font-medium text-slate-700 shadow-3xs cursor-pointer outline-none transition-all"
                        >
                          <span className={tempTriggerEvent ? 'text-slate-900 font-bold' : 'text-slate-400'}>
                            {tempTriggerEvent || 'Choose Trigger'}
                          </span>
                          <ChevronDown size={16} className={`text-slate-400 transition-transform ${triggerDropdownOpen ? 'rotate-180 text-blue-600' : ''}`} />
                        </button>

                        {/* Dropdown Options List */}
                        {triggerDropdownOpen && (
                          <div className="mt-2 w-full bg-white rounded-2xl border border-slate-200/90 shadow-xl py-2 z-20 space-y-0.5 animate-fadeIn">
                            {availableTriggers.map((item) => {
                              const isSelected = tempTriggerEvent === item.label;
                              return (
                                <div
                                  key={item.id}
                                  onClick={() => {
                                    setTempTriggerEvent(item.label);
                                    if (item.trigger_type === 'manual') {
                                      setTempTriggerScope('manual');
                                    } else if (tempTriggerScope === 'manual') {
                                      setTempTriggerScope('future');
                                    }
                                    setTriggerDropdownOpen(false);
                                  }}
                                  className={`px-4 py-2.5 text-xs cursor-pointer transition-colors flex items-center justify-between ${isSelected
                                    ? 'bg-slate-100/90 text-slate-900 font-bold'
                                    : 'text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                  <span>{item.label}</span>
                                  {isSelected && <Check size={14} className="text-blue-600 shrink-0" />}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Selected Trigger Explanation Card */}
                      <div className="mt-3 p-3.5 rounded-xl border border-amber-200/80 bg-amber-50/40 text-xs text-amber-900 flex items-start gap-2.5">
                        <Sparkles size={16} className="text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold block text-slate-800">
                            {tempTriggerEvent}
                          </span>
                          <span className="text-[11px] text-slate-600 block mt-0.5">
                            {(availableTriggers.find(t => t.label === tempTriggerEvent) || dynamicTriggerCatalog.find(t => t.label === tempTriggerEvent))?.desc || 'Documents will trigger this workflow automatically.'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Execution Scope Section */}
                    <div className="pt-2 border-t border-slate-100">
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-2.5">
                        Execution Scope
                      </label>

                      <div className="space-y-2">
                        {/* Scope 1: Future Flow Alone */}
                        <div
                          onClick={() => setTempTriggerScope('future')}
                          className={`p-3 rounded-xl border cursor-pointer transition-all ${tempTriggerScope === 'future'
                            ? 'border-blue-600 bg-blue-50/50 shadow-3xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">Future Flow Alone</span>
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-blue-100 text-blue-700">Recommended</span>
                            </div>
                            <input
                              type="radio"
                              name="triggerScopeRadio"
                              checked={tempTriggerScope === 'future'}
                              onChange={() => setTempTriggerScope('future')}
                              className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Only new documents entering after publishing trigger the flow.
                          </p>
                        </div>

                        {/* Scope 2: Trigger All Documents (Past & Future) */}
                        <div
                          onClick={() => setTempTriggerScope('all')}
                          className={`p-3 rounded-xl border cursor-pointer transition-all ${tempTriggerScope === 'all'
                            ? 'border-blue-600 bg-blue-50/50 shadow-3xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">Trigger All Documents (Past & Future)</span>
                            <input
                              type="radio"
                              name="triggerScopeRadio"
                              checked={tempTriggerScope === 'all'}
                              onChange={() => setTempTriggerScope('all')}
                              className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Applies to existing cabinet documents and all incoming documents.
                          </p>
                        </div>

                        {/* Scope 3: Manual Trigger Only */}
                        <div
                          onClick={() => setTempTriggerScope('manual')}
                          className={`p-3 rounded-xl border cursor-pointer transition-all ${tempTriggerScope === 'manual'
                            ? 'border-blue-600 bg-blue-50/50 shadow-3xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">Manual Trigger Only</span>
                            <input
                              type="radio"
                              name="triggerScopeRadio"
                              checked={tempTriggerScope === 'manual'}
                              onChange={() => setTempTriggerScope('manual')}
                              className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Run manually by authorized users via document actions.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Notification Alert Toggle in Trigger Event */}
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bell size={16} className="text-blue-600" />
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">Send Notification Alert</span>
                          <span className="text-[10px] text-slate-500 block">Notify assigned approvers when routed</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTriggerNotify(!triggerNotify)}
                        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${triggerNotify ? 'bg-blue-600' : 'bg-slate-300'}`}
                      >
                        <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${triggerNotify ? 'left-6' : 'left-1'}`} />
                      </button>
                    </div>
                  </div>

                  {/* Drawer Footer Actions - Fixed at bottom */}
                  <div className="shrink-0 px-6 py-4 border-t border-slate-200 flex items-center justify-between bg-white z-10 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hasEditedTriggerRef.current = true;
                        setSelectedTriggerEvent(tempTriggerEvent);
                        setTriggerScope(tempTriggerScope || 'future');
                        if (setAutoTriggerExisting) {
                          setAutoTriggerExisting(tempTriggerScope === 'all');
                        }
                        setDrawerOpen(false);
                      }}
                      className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                    >
                      <Check size={14} /> Save Trigger Event
                    </button>
                  </div>
                </>
              ) : drawerMode === 'stop' ? (
                /* =================================================
                   STOP / REJECTION POLICY DRAWER
                   ================================================= */
                <>
                  {/* Drawer Header */}
                  <div className="shrink-0 px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shadow-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="p-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200/60">
                        <Ban size={18} />
                      </span>
                      <div>
                        <h3 className="text-base font-black text-slate-900">Stop / Rejection Policy</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Configure action when a document is rejected</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Drawer Body - Inside ONLY scrolls */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6 custom-scrollbar pb-8 bg-white">
                    <div>
                      <label className="text-xs font-bold text-slate-800 block mb-3">
                        If Rejected by Reviewer
                      </label>
                      <div className="space-y-3">
                        <div
                          onClick={() => setRejectionPolicy('stop')}
                          className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-start gap-3 ${rejectionPolicy === 'stop'
                            ? 'border-rose-500 bg-rose-50/60 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <input
                            type="radio"
                            name="rejectionPolicySetting"
                            checked={rejectionPolicy === 'stop'}
                            onChange={() => setRejectionPolicy('stop')}
                            className="mt-0.5 accent-rose-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">Stop immediately &amp; reject file</span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              Halt workflow execution instantly. Document will be marked as Rejected in QC Queue.
                            </span>
                          </div>
                        </div>

                        <div
                          onClick={() => setRejectionPolicy('continue')}
                          className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-start gap-3 ${rejectionPolicy === 'continue'
                            ? 'border-amber-500 bg-amber-50/60 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <input
                            type="radio"
                            name="rejectionPolicySetting"
                            checked={rejectionPolicy === 'continue'}
                            onChange={() => setRejectionPolicy('continue')}
                            className="mt-0.5 accent-amber-600 cursor-pointer"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">Continue next flow</span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              Allow document to complete remaining approval stages before recording final outcome.
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Drawer Footer Actions - Fixed at bottom */}
                  <div className="shrink-0 px-6 py-4 border-t border-slate-200 bg-white flex items-center justify-between z-10 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                    >
                      <Check size={14} /> Save Policy
                    </button>
                  </div>
                </>
              ) : drawerMode === 'decision' ? (
                /* =================================================
                   DECISION BRANCH DRAWER
                   ================================================= */
                <>
                  <div className="shrink-0 px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shadow-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/60">
                        <GitBranch size={18} />
                      </span>
                      <div>
                        <h3 className="text-base font-black text-slate-900">Decision Branch</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Configure independent or conditional branching</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5 custom-scrollbar pb-8 bg-white">
                    <div>
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">
                        Branch Name
                      </label>
                      <input
                        type="text"
                        value={drawerDecisionLabel}
                        onChange={(e) => setDrawerDecisionLabel(e.target.value)}
                        placeholder="Decision Branch"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-2">
                        Branch Evaluation Mode
                      </label>
                      <div className="space-y-2.5">
                        <label
                          onClick={() => setDrawerDecisionMode('parallel')}
                          className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-2.5 ${drawerDecisionMode === 'parallel' ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 hover:border-slate-300'}`}
                        >
                          <input
                            type="radio"
                            name="decisionBranchMode"
                            checked={drawerDecisionMode === 'parallel'}
                            onChange={() => setDrawerDecisionMode('parallel')}
                            className="mt-0.5 accent-blue-600"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">Evaluate Connected Stages Independently (Parallel Split)</span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              Each connected stage checks its own condition independently. Every matching branch runs in parallel. If none match, follows the Failed path.
                            </span>
                          </div>
                        </label>
                        <label
                          onClick={() => setDrawerDecisionMode('condition')}
                          className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-2.5 ${drawerDecisionMode === 'condition' ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 hover:border-slate-300'}`}
                        >
                          <input
                            type="radio"
                            name="decisionBranchMode"
                            checked={drawerDecisionMode === 'condition'}
                            onChange={() => setDrawerDecisionMode('condition')}
                            className="mt-0.5 accent-blue-600"
                          />
                          <div>
                            <span className="text-xs font-bold text-slate-900 block">Evaluate Single Decision Gate Condition</span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              Routes along Passed (Green) when these conditions pass, or Failed (Red) when they do not.
                            </span>
                          </div>
                        </label>
                      </div>
                    </div>

                    {drawerDecisionMode === 'condition' && (
                      <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                            Decision Conditions
                          </span>
                          <CustomSelect
                            value={drawerDecisionCombinator}
                            onChange={(val) => setDrawerDecisionCombinator(val)}
                            options={[
                              { value: 'AND', label: 'Match ALL (AND)' },
                              { value: 'OR', label: 'Match ANY (OR)' },
                            ]}
                            buttonClassName="!py-1.5 !px-2.5 !text-[11px] !rounded-lg !border-slate-200 !w-36"
                          />
                        </div>

                        {drawerDecisionRules.map((rule, rIdx) => (
                          <div key={rule.id || rIdx} className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <CustomSelect
                                value={rule.fieldKey || rule.field || ''}
                                onChange={(val) => {
                                  const fObj = availableCabinetFields.find(f => f.key === val || f.label === val);
                                  const nextType = resolveFieldType(fObj || val, availableCabinetFields);
                                  setDrawerDecisionRules(prev => prev.map((it, idx) => idx === rIdx ? {
                                    ...it,
                                    field: fObj?.label || val,
                                    fieldKey: fObj?.key || val,
                                    operator: isOperatorValidForFieldType(it.operator || '=', nextType) ? (it.operator || '=') : '='
                                  } : it));
                                }}
                                options={availableCabinetFields.map(f => ({ value: f.key, label: f.label }))}
                                placeholder="Select cabinet field..."
                                searchable={true}
                                searchPlaceholder="Search cabinet fields..."
                                className="flex-1"
                                buttonClassName="!py-2 !px-3 !text-xs !rounded-lg !border-slate-200 !bg-slate-50"
                              />
                              <button
                                type="button"
                                onClick={() => setDrawerDecisionRules(prev => prev.filter((_, idx) => idx !== rIdx))}
                                className="p-1 text-rose-500 hover:bg-rose-50 rounded-md cursor-pointer"
                              >
                                <X size={14} />
                              </button>
                            </div>
                            <div className="flex items-center gap-2">
                              <CustomSelect
                                value={rule.operator || '='}
                                onChange={(val) => setDrawerDecisionRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, operator: val } : it))}
                                options={getOperatorsForFieldType(resolveFieldType(rule, availableCabinetFields))}
                                className={!['is_empty', 'is_not_empty'].includes(rule.operator) ? 'w-40 shrink-0' : 'flex-1'}
                                buttonClassName="!py-2 !px-2.5 !text-xs !rounded-lg !border-slate-200 !bg-slate-50"
                              />
                              {!['is_empty', 'is_not_empty'].includes(rule.operator) && (() => {
                                const decFieldType = resolveFieldType(rule, availableCabinetFields);
                                const decInputType = decFieldType === 'number' ? 'number' : decFieldType === 'date' ? 'date' : 'text';
                                if (rule.operator === 'between') {
                                  return (
                                    <div className="flex items-center gap-1 flex-1">
                                      <input
                                        type={decInputType}
                                        step={decInputType === 'number' ? 'any' : undefined}
                                        value={rule.val1 || ''}
                                        onChange={(e) => setDrawerDecisionRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, val1: e.target.value } : it))}
                                        placeholder="Min"
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200"
                                      />
                                      <input
                                        type={decInputType}
                                        step={decInputType === 'number' ? 'any' : undefined}
                                        value={rule.val2 || ''}
                                        onChange={(e) => setDrawerDecisionRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, val2: e.target.value } : it))}
                                        placeholder="Max"
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200"
                                      />
                                    </div>
                                  );
                                }
                                if (decFieldType === 'boolean') {
                                  return (
                                    <CustomSelect
                                      value={String(rule.value ?? '').toLowerCase()}
                                      onChange={(val) => setDrawerDecisionRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, value: val } : it))}
                                      options={[
                                        { value: 'true', label: 'True' },
                                        { value: 'false', label: 'False' },
                                      ]}
                                      placeholder="Select..."
                                      className="flex-1"
                                      buttonClassName="!py-1.5 !px-2.5 !text-xs !rounded-lg !border-slate-200"
                                    />
                                  );
                                }
                                return (
                                  <input
                                    type={decInputType}
                                    step={decInputType === 'number' ? 'any' : undefined}
                                    value={rule.value || ''}
                                    onChange={(e) => setDrawerDecisionRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, value: e.target.value } : it))}
                                    placeholder={decInputType === 'number' ? 'Enter number...' : 'Enter value...'}
                                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200"
                                  />
                                );
                              })()}
                            </div>
                          </div>
                        ))}

                        <button
                          type="button"
                          onClick={() => setDrawerDecisionRules(prev => [...prev, { id: Date.now(), field: '', fieldKey: '', operator: '=', value: '', val1: '', val2: '' }])}
                          className="w-full py-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer"
                        >
                          + Add Decision Rule
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 px-6 py-4 border-t border-slate-200 bg-white flex items-center justify-between z-10 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveDecisionDrawer}
                      className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                    >
                      <Check size={14} /> Save Branch
                    </button>
                  </div>
                </>
              ) : (
                /* =================================================
                   APPROVAL STAGE CONFIGURATION DRAWER (Stage Mode)
                   ================================================= */
                <>
                  {/* Drawer Header */}
                  <div className="shrink-0 px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shadow-xs">
                    <div>
                      <h3 className="text-base font-black text-slate-900">
                        {editingStageIndex !== null ? 'Configure Approval Stage' : 'Create New Approval Stage'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">Define stage title, approver assignments, and approval policy</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Drawer Body Inputs - Inside ONLY scrolls */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6 custom-scrollbar pb-8 bg-white">
                    {/* Stage Name */}
                    <div>
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">
                        Stage Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={drawerStageName}
                        onChange={(e) => setDrawerStageName(e.target.value)}
                        placeholder="Enter stage name. E.g., Finance Team Review"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* Description */}
                    <div>
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 block mb-1.5">
                        Description (Optional)
                      </label>
                      <input
                        type="text"
                        value={drawerStageDesc}
                        onChange={(e) => setDrawerStageDesc(e.target.value)}
                        placeholder="Add a short description about this stage"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* Assign Approvers (Real users list with search filter) */}
                    <div className="space-y-2">
                      {/* Header & Selected Count Badge */}
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <Users size={12} className="text-blue-600" />
                          Assign Approvers <span className="text-rose-500">*</span>
                        </label>

                      </div>

                      {/* Quick Actions (Select All / Clear) */}
                      <div className="flex items-center justify-between text-xs px-0.5">
                        <span className="text-[11px] text-slate-500">
                          {userSearchQuery ? `Found ${filteredUsers.length} matching` : 'All members'}
                        </span>
                        <div className="flex items-center gap-2">
                          {filteredUsers && filteredUsers.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const visibleEmails = filteredUsers.map(u => u.email || u.name);
                                const combined = Array.from(new Set([...drawerUsers, ...visibleEmails]));
                                setDrawerUsers(combined);
                              }}
                              className="text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline transition-colors cursor-pointer"
                            >
                              Select {userSearchQuery ? 'Matching' : 'All'}
                            </button>
                          )}
                          {drawerUsers.length > 0 && (
                            <>
                              <span className="text-slate-300">|</span>
                              <button
                                type="button"
                                onClick={() => setDrawerUsers([])}
                                className="text-[11px] font-bold text-rose-500 hover:text-rose-700 hover:underline transition-colors cursor-pointer"
                              >
                                Clear
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Search input with Clear Search Button */}
                      <div className="relative">
                        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={userSearchQuery}
                          onChange={(e) => setUserSearchQuery(e.target.value)}
                          placeholder="Search users by name, username or email..."
                          className="w-full pl-8 pr-8 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none focus:border-blue-500 transition-colors shadow-xs"
                        />
                        {userSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setUserSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors"
                            title="Clear search"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      {/* Selected Approvers Pill Tray removed - list selection below is sufficient */}

                      {/* Scrollable User List (shows 5 users cleanly, vertical side scrollbar for 6+ across File-based & Rule-based) */}
                      <div className="space-y-1 max-h-[218px] overflow-y-auto custom-scrollbar [scrollbar-width:thin] [scrollbar-color:rgba(15,23,42,0.25)_transparent] border border-slate-200 rounded-xl p-1.5 bg-slate-50/50">
                        {filteredUsers && filteredUsers.length > 0 ? (
                          filteredUsers.map((u) => {
                            const email = u.email || u.name;
                            const isSelected = drawerUsers.includes(email);
                            const displayName = u.username || u.name || email;
                            return (
                              <label
                                key={email}
                                className={`min-h-[38px] flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all border ${isSelected
                                  ? 'bg-blue-50/90 border-blue-200 text-blue-900 font-bold shadow-xs'
                                  : 'bg-white/80 hover:bg-slate-100/80 border-transparent text-slate-700'
                                  }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {
                                      if (isSelected) {
                                        setDrawerUsers(drawerUsers.filter(e => e !== email));
                                      } else {
                                        setDrawerUsers([...drawerUsers, email]);
                                      }
                                    }}
                                    className="w-4 h-4 accent-blue-600 rounded shrink-0 cursor-pointer"
                                  />
                                  <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${isSelected ? 'bg-blue-200 text-blue-900' : 'bg-slate-200 text-slate-600'
                                    }`}>
                                    {displayName[0]?.toUpperCase() || 'U'}
                                  </span>
                                  <span className="text-xs truncate">{displayName}</span>
                                </div>
                                <span className="text-[10px] text-slate-400 font-mono truncate max-w-[150px] shrink-0" title={email}>
                                  {email}
                                </span>
                              </label>
                            );
                          })
                        ) : (
                          <div className="py-6 text-center text-slate-400 space-y-2">
                            <Search size={18} className="mx-auto mb-1 opacity-40" />
                            <p className="text-xs italic">
                              {retryingUsers
                                ? 'Loading organization users...'
                                : (userSearchQuery ? `No users matching "${userSearchQuery}"` : 'No users found')}
                            </p>
                            {!retryingUsers && !userSearchQuery && typeof onRefreshUsers === 'function' && (
                              <button
                                type="button"
                                onClick={() => retryLoadUsersIfEmpty(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300 text-[11px] font-bold text-blue-600 hover:text-blue-700 shadow-2xs transition-colors cursor-pointer"
                              >
                                <RefreshCw size={11} />
                                Retry Loading Users
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Transition Condition (Approval Logic: Any vs All) */}
                    <div>
                      <label className="text-xs font-bold text-slate-800 block mb-2.5">
                        TRANSITION CONDITION
                      </label>
                      <div className="space-y-2">
                        <label
                          onClick={() => setDrawerPolicy('any')}
                          className={`flex items-start gap-2.5 cursor-pointer text-xs p-3 rounded-xl border transition-all ${drawerPolicy === 'any' ? 'border-blue-500 bg-blue-50/60 shadow-3xs' : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <input
                            type="radio"
                            name="stageDrawerTransitionCondition"
                            checked={drawerPolicy === 'any'}
                            onChange={() => setDrawerPolicy('any')}
                            className="mt-0.5 w-4 h-4 accent-blue-600 cursor-pointer"
                          />
                          <div>
                            <span className={`text-xs block font-bold ${drawerPolicy === 'any' ? 'text-slate-900' : 'text-slate-700'}`}>
                              At least one user must approve (Any)
                            </span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              The first assigned approver who reviews immediately moves the document to the next stage.
                            </span>
                          </div>
                        </label>

                        <label
                          onClick={() => setDrawerPolicy('all')}
                          className={`flex items-start gap-2.5 cursor-pointer text-xs p-3 rounded-xl border transition-all ${drawerPolicy === 'all' ? 'border-blue-500 bg-blue-50/60 shadow-3xs' : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <input
                            type="radio"
                            name="stageDrawerTransitionCondition"
                            checked={drawerPolicy === 'all'}
                            onChange={() => setDrawerPolicy('all')}
                            className="mt-0.5 w-4 h-4 accent-blue-600 cursor-pointer"
                          />
                          <div>
                            <span className={`text-xs block font-bold ${drawerPolicy === 'all' ? 'text-slate-900' : 'text-slate-700'}`}>
                              Everyone must approve (All)
                            </span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              Requires unanimous approval from every assigned reviewer before moving forward.
                            </span>
                          </div>
                        </label>
                      </div>
                    </div>

                    {/* Rejection / Fail Policy Options */}
                    <div>
                      <label className="text-xs font-bold text-slate-800 block mb-2.5">
                        IF REJECTED BY REVIEWER
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <div
                          onClick={() => setDrawerRejectionAction('stop')}
                          className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${drawerRejectionAction === 'stop'
                            ? 'border-rose-500 bg-rose-50/60 shadow-3xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="stageRejectionPolicy"
                              checked={drawerRejectionAction === 'stop'}
                              onChange={() => setDrawerRejectionAction('stop')}
                              className="accent-rose-600 cursor-pointer"
                            />
                            <span className="text-xs font-bold text-rose-700">Stop Immediately</span>
                          </div>
                          <span className="text-[10px] text-slate-500 mt-1 block">Halt & mark rejected</span>
                        </div>

                        <div
                          onClick={() => setDrawerRejectionAction('continue')}
                          className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between ${drawerRejectionAction === 'continue'
                            ? 'border-amber-500 bg-amber-50/60 shadow-3xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="stageRejectionPolicy"
                              checked={drawerRejectionAction === 'continue'}
                              onChange={() => setDrawerRejectionAction('continue')}
                              className="accent-amber-600 cursor-pointer"
                            />
                            <span className="text-xs font-bold text-amber-700">Continue Next Flow</span>
                          </div>
                          <span className="text-[10px] text-slate-500 mt-1 block">Route to next stage</span>
                        </div>
                      </div>
                    </div>

                    {isFileBased && (
                      <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/40 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-blue-900 font-bold text-xs">
                            <Sparkles size={14} className="text-blue-600 shrink-0" />
                            <span>Stage-Specific Conditions</span>
                          </div>
                          <CustomSelect
                            value={drawerStageRuleCombinator}
                            onChange={(val) => setDrawerStageRuleCombinator(val)}
                            options={[
                              { value: 'AND', label: 'Match ALL (AND)' },
                              { value: 'OR', label: 'Match ANY (OR)' },
                            ]}
                            buttonClassName="!py-1.5 !px-2.5 !text-[11px] !rounded-lg !border-blue-200 !w-36"
                          />
                        </div>

                        {drawerStageRules.length === 0 ? (
                          <p className="text-[11px] text-blue-700">
                            Optional: Add cabinet field conditions if this stage should trigger only when criteria match.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {drawerStageRules.map((rule, rIdx) => {
                              const opVal = String(rule.operator || '=').toLowerCase();
                              const needsValue = opVal !== 'is_empty' && opVal !== 'is_not_empty';
                              return (
                                <div key={rule.id || rIdx} className="p-3 bg-white border border-blue-100 rounded-xl space-y-2 shadow-3xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <CustomSelect
                                      value={rule.fieldKey || rule.field || ''}
                                      onChange={(val) => {
                                        const fObj = availableCabinetFields.find(f => f.key === val || f.label === val);
                                        const nextType = resolveFieldType(fObj || val, availableCabinetFields);
                                        setDrawerStageRules(prev => prev.map((it, idx) => idx === rIdx ? {
                                          ...it,
                                          field: fObj?.label || val,
                                          fieldKey: fObj?.key || val,
                                          operator: isOperatorValidForFieldType(it.operator || '=', nextType) ? (it.operator || '=') : '='
                                        } : it));
                                      }}
                                      options={availableCabinetFields.map(f => ({ value: f.key, label: f.label }))}
                                      placeholder="Select cabinet field..."
                                      searchable={true}
                                      searchPlaceholder="Search cabinet fields..."
                                      className="flex-1"
                                      buttonClassName="!py-2 !px-3 !text-xs !rounded-lg !border-slate-200 !bg-slate-50/70"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setDrawerStageRules(prev => prev.filter((_, idx) => idx !== rIdx))}
                                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                                      title="Remove condition"
                                    >
                                      <X size={13} />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <CustomSelect
                                      value={rule.operator || '='}
                                      onChange={(val) => setDrawerStageRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, operator: val } : it))}
                                      options={getOperatorsForFieldType(resolveFieldType(rule, availableCabinetFields))}
                                      className={needsValue ? 'w-40 shrink-0' : 'flex-1'}
                                      buttonClassName="!py-2 !px-2.5 !text-xs !rounded-lg !border-slate-200 !bg-slate-50/70"
                                    />
                                    {needsValue && (() => {
                                      const stFieldType = resolveFieldType(rule, availableCabinetFields);
                                      const stInputType = stFieldType === 'number' ? 'number' : stFieldType === 'date' ? 'date' : 'text';
                                      if (opVal === 'between') {
                                        return (
                                          <div className="flex items-center gap-1 flex-1">
                                            <input
                                              type={stInputType}
                                              step={stInputType === 'number' ? 'any' : undefined}
                                              value={rule.val1 || ''}
                                              onChange={(e) => setDrawerStageRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, val1: e.target.value } : it))}
                                              placeholder="Min"
                                              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 outline-none focus:border-blue-500"
                                            />
                                            <input
                                              type={stInputType}
                                              step={stInputType === 'number' ? 'any' : undefined}
                                              value={rule.val2 || ''}
                                              onChange={(e) => setDrawerStageRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, val2: e.target.value } : it))}
                                              placeholder="Max"
                                              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 outline-none focus:border-blue-500"
                                            />
                                          </div>
                                        );
                                      }
                                      if (stFieldType === 'boolean') {
                                        return (
                                          <CustomSelect
                                            value={String(rule.value ?? '').toLowerCase()}
                                            onChange={(val) => setDrawerStageRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, value: val } : it))}
                                            options={[
                                              { value: 'true', label: 'True' },
                                              { value: 'false', label: 'False' },
                                            ]}
                                            placeholder="Select..."
                                            className="flex-1"
                                            buttonClassName="!py-2 !px-2.5 !text-xs !rounded-lg !border-slate-200"
                                          />
                                        );
                                      }
                                      return (
                                        <input
                                          type={stInputType}
                                          step={stInputType === 'number' ? 'any' : undefined}
                                          value={rule.value || ''}
                                          onChange={(e) => setDrawerStageRules(prev => prev.map((it, idx) => idx === rIdx ? { ...it, value: e.target.value } : it))}
                                          placeholder={stInputType === 'number' ? 'Enter number...' : 'Enter value...'}
                                          className="flex-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 outline-none focus:border-blue-500"
                                        />
                                      );
                                    })()}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setDrawerStageRules(prev => [...prev, { id: Date.now(), field: '', fieldKey: '', operator: '=', value: '', val1: '', val2: '' }])}
                          className="w-full py-2 rounded-xl border border-dashed border-blue-300 bg-white hover:bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer transition-colors"
                        >
                          + Add Stage Condition
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Drawer Footer Actions - Fixed at bottom */}
                  <div className="shrink-0 px-6 py-4 border-t border-slate-200 flex items-center justify-between bg-white z-10 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveDrawerStage}
                      disabled={!drawerStageName.trim()}
                      className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      {editingStageIndex !== null ? 'Save Stage' : 'Create Stage'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          WORKFLOW HELP & DOCUMENTATION MODAL (ULTRA-CLEAR GUIDE)
          ======================================================== */}
      {/* ========================================================
          WORKFLOW HELP & DOCUMENTATION MODAL (INTERACTIVE WALKTHROUGH)
          ======================================================== */}
      <WorkflowHelpModal
        open={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        isFileBased={isFileBased}
      />
    </div >
  );
}
