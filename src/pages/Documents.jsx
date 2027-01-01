import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AlertCircle, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Clock, Eye, FileText, Filter, FolderTree, GitBranch, LayoutGrid, List as ListIcon, RefreshCw, RotateCcw, Scissors, Search, ShieldAlert, Terminal, Trash, Trash2, Upload, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import APIbridge from '../services/APIbridge';
import CabinetWorkflows from '../components/cabinet/CabinetWorkflows';
import ExtractionModal from '../components/documents/ExtractionModal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import DuplicateDocumentDialog from '../components/common/DuplicateDocumentDialog';
import Tooltip from '../components/common/Tooltip';
import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { getCleanExtension } from '../utils/fileFormatResolver';
import { ALL_SUPPORTED_ACCEPT, isFileAllowedInCabinet } from '../utils/allowedDocumentTypes';
import { formatDate, formatDateTime } from '../utils/dateUtils';
import { formatAiFailureReason, formatStructuredFailureInfo, sanitizeTechnicalLogForClient } from '../utils/aiErrorFormatter';
import { TRASH_UNDO_DURATION_MS, savePendingTrashUndo, readPendingTrashUndo, clearPendingTrashUndo } from '../utils/trashUndo';
import { getStoredCabinetZatcaFlag, isZatcaEnabled } from '../config/cabinetConfigRegistry';
import CabinetSearchModal from '../components/documents/CabinetSearchModal';
import {
    CABINET_SEARCH_STORAGE_KEY,
    createEmptyCabinetSearchState,
    matchesCabinetSearchFilters,
} from '../utils/cabinetSearchUtils';

const normalizeDocument = (doc) => ({
    ...doc,
    name: doc.name || doc.id,
    document_name: doc.document_name || doc.name || doc.id,
    status: doc.status || doc.workflow_status || 'New',
    creation: doc.creation || doc.uploaded_at || new Date().toISOString(),
    updated_at: doc.updated_at || doc.modified || null,
    file_size_mb: Number(doc.file_size_mb || 0),
    tags: doc.tags || '',
});

const ITEMS_PER_PAGE = 32;
const DOCS_VIEW_STATE_PREFIX = 'scanify_docs_view_state::';

const DEFAULT_DOC_FILTERS = createEmptyCabinetSearchState('');

const readDocsViewState = (scopeKey) => {
    try {
        const raw = sessionStorage.getItem(`${DOCS_VIEW_STATE_PREFIX}${scopeKey}`);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

const writeDocsViewState = (scopeKey, payload) => {
    try {
        sessionStorage.setItem(`${DOCS_VIEW_STATE_PREFIX}${scopeKey}`, JSON.stringify(payload));
    } catch {
        // Ignore storage errors
    }
};

const highlightMatch = (text, searchTerm) => {
    if (text === undefined || text === null) return '';
    const str = String(text);
    const q = String(searchTerm || '').trim();
    if (!q) return str;

    try {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(${escaped})`, 'gi');
        const parts = str.split(regex);
        if (parts.length === 1) return str;
        const lowerQ = q.toLowerCase();

        return parts.map((part, idx) =>
            part.toLowerCase() === lowerQ ? (
                <mark key={idx} className="bg-amber-200 text-amber-950 font-bold px-0.5 rounded-xs">
                    {part}
                </mark>
            ) : (
                part
            )
        );
    } catch {
        return str;
    }
};

const getDocumentBadge = (doc) => {
    const ws = String(doc.workflow_status || '').toLowerCase();

    // If an active workflow run exists, show Pending Approval badge
    if (doc.workflow_run_status === 'Running' || doc.workflow_run_status === 'Pending') {
        return 'PENDING APPROVAL';
    }

    if (ws === 'erp pushed' || ws === 'pushed to erp') return 'ERP PUSHED';
    if (ws === 'erp pending') return 'ERP PENDING';
    if (ws === 'rejected') return 'REJECTED';
    if (ws === 'pending approval') return 'APPROVAL PENDING';
    if (ws === 'new') return null;

    return doc.workflow_status ? doc.workflow_status.toUpperCase() : null;
};

const formatElapsedTime = (startTime, now) => {
    if (!startTime) return '0s';
    const start = typeof startTime === 'number' ? startTime : new Date(startTime).getTime();
    if (isNaN(start)) return '0s';
    const totalSec = Math.max(0, Math.floor((now - start) / 1000));
    if (totalSec < 60) return `${totalSec}s`;
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}m ${secs}s`;
};

const Documents = () => {
    const { user, activeCabinetPermissions, activeCabinet, activeWorkspace, workspaces, cabinets, setActiveCabinet, setActiveWorkspace, fetchCabinets } = useApp();
    const isAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const location = useLocation();
    const fromWorkspace = location.state?.fromWorkspace;
    const initialScopeKey = `${searchParams.get('workspace') || activeWorkspace || ''}::${searchParams.get('clear_cabinet') === 'true' ? '' : (searchParams.get('cabinet') || activeCabinet || '')}`;
    const fileInputRef = useRef(null);
    const gridScrollRef = useRef(null);
    const listScrollRef = useRef(null);
    const scrollTopRef = useRef(0);
    const scrollSaveTimerRef = useRef(null);
    const restoredScrollScopeRef = useRef('');
    const lastAppliedStateRef = useRef(null);
    const [documents, setDocuments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isSyncingOdoo, setIsSyncingOdoo] = useState(false);
    const [isPolling, setIsPolling] = useState(false);
    const [timerNow, setTimerNow] = useState(Date.now());
    const [query, setQuery] = useState(() => readDocsViewState(initialScopeKey)?.query || '');
    const [deletingDoc, setDeletingDoc] = useState(null);
    const [alertMessage, setAlertMessage] = useState(null);
    const [duplicateFiles, setDuplicateFiles] = useState([]);
    const [viewMode, setViewMode] = useState(() => readDocsViewState(initialScopeKey)?.viewMode || 'grid');
    const [pageState, setPageState] = useState(() => readDocsViewState(initialScopeKey)?.pageState || { scope: '', page: 1 });
    const [selectionState, setSelectionState] = useState({ scope: '', ids: [] });
    const [bulkTrashConfirm, setBulkTrashConfirm] = useState(false);
    const [isBulkTrashing, setIsBulkTrashing] = useState(false);
    const [toast, setToast] = useState(() => {
        const initialUndo = location.state?.trashedUndo || readPendingTrashUndo();
        if (initialUndo?.ids?.length) {
            return {
                msg: initialUndo.msg || `${initialUndo.ids.length} document${initialUndo.ids.length === 1 ? '' : 's'} moved to trash.`,
                type: 'success',
                undoIds: initialUndo.ids,
                undoLoading: false,
                expiresAt: initialUndo.expiresAt || null,
                duration: TRASH_UNDO_DURATION_MS,
            };
        }
        return null;
    });
    const toastTimerRef = useRef(null);
    const [showCabinetPicker, setShowCabinetPicker] = useState(false);
    const [pendingUpload, setPendingUpload] = useState(false);
    const [selectedWorkspaceForUpload, setSelectedWorkspaceForUpload] = useState('');
    const [selectedCabinetForUpload, setSelectedCabinetForUpload] = useState('');
    const [uploadWorkspaceOptions, setUploadWorkspaceOptions] = useState([]);
    const [uploadCabinetOptions, setUploadCabinetOptions] = useState([]);

    // Modal State
    const [selectedDoc, setSelectedDoc] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedLogDoc, setSelectedLogDoc] = useState(null);
    const [isLogModalOpen, setIsLogModalOpen] = useState(false);
    const [aiLogLoading, setAiLogLoading] = useState(false);
    const [aiLogTrace, setAiLogTrace] = useState(null);
    const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
    const [loadingDocs, setLoadingDocs] = useState(new Set());
    const loadingDocsRef = useRef(new Set()); // ref to avoid stale closure in fetchDocuments
    const retryTimeoutsRef = useRef({});      // per-doc safety timeout handles
    const retryPollCountRef = useRef({});     // consecutive 'Failed' poll count per doc
    const [runStartTimes, setRunStartTimes] = useState({});
    const runStartTimesRef = useRef({});
    const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
    const [trashConfirmDoc, setTrashConfirmDoc] = useState(null);

    const dismissToast = useCallback(() => {
        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
        }
        clearPendingTrashUndo();
        setToast(null);
    }, []);

    const showToast = useCallback((msg, type = 'success', options = {}) => {
        const undoIds = Array.isArray(options.undoIds) && options.undoIds.length > 0 ? options.undoIds : null;
        if (undoIds) {
            const saved = savePendingTrashUndo(undoIds, msg);
            setToast({
                msg,
                type,
                undoIds,
                undoLoading: false,
                duration: TRASH_UNDO_DURATION_MS,
                expiresAt: saved?.expiresAt ?? (Date.now() + TRASH_UNDO_DURATION_MS),
            });
            return;
        }
        clearPendingTrashUndo();
        const duration = options.duration ?? 4000;
        setToast({
            msg,
            type,
            undoIds: null,
            undoLoading: false,
            duration,
            expiresAt: Date.now() + duration,
        });
    }, []);

    useEffect(() => {
        if (location.state?.trashedUndo) {
            const nextState = { ...location.state };
            delete nextState.trashedUndo;
            try {
                window.history.replaceState({ ...(window.history.state || {}), usr: nextState }, '');
            } catch {
                // ignore history state update errors
            }
        }
    }, [location.state]);

    useEffect(() => {
        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
        }
        if (!toast || toast.undoLoading) return undefined;

        const remaining = toast.expiresAt
            ? Math.max(0, toast.expiresAt - Date.now())
            : (toast.duration ?? 4000);

        toastTimerRef.current = setTimeout(() => {
            if (toast.undoIds) clearPendingTrashUndo();
            setToast(null);
            toastTimerRef.current = null;
        }, remaining);

        return () => {
            if (toastTimerRef.current) {
                clearTimeout(toastTimerRef.current);
                toastTimerRef.current = null;
            }
        };
    }, [toast]);

    const [showWorkflowModal, setShowWorkflowModal] = useState(false);

    const getDocElapsedTime = useCallback((doc) => {
        const started = runStartTimes[doc.name];
        if (started) {
            return formatElapsedTime(started, timerNow);
        }
        const fallbackTime = doc.updated_at || doc.creation || doc.uploaded_at;
        return formatElapsedTime(fallbackTime, timerNow);
    }, [runStartTimes, timerNow]);

    const resolveCabinet = useCallback((ident, cabList = cabinets) => {
        if (!ident) return null;
        const sIdent = String(ident).trim().toLowerCase();
        return (cabList || []).find(c =>
            String(c.id || '').trim().toLowerCase() === sIdent ||
            String(c.name || '').trim().toLowerCase() === sIdent ||
            String(c.cabinet_name || '').trim().toLowerCase() === sIdent
        ) || null;
    }, [cabinets]);

    const checkCabinetHasAgent = useCallback((cab) => {
        if (!cab) return false;
        const agentVal = cab.ai_agent_service || cab.ai_agent_id;
        if (agentVal === undefined || agentVal === null) return false;
        const safe = String(agentVal).trim();
        if (!safe) return false;
        const lower = safe.toLowerCase();
        return lower !== '0' && lower !== 'null' && lower !== 'undefined' && lower !== 'none' && lower !== 'no service assigned' && lower !== 'no agent assigned';
    }, []);

    const handleOpenAiLog = useCallback(async (doc) => {
        setSelectedLogDoc(doc);
        setAiLogTrace(null);
        setShowTechnicalDetails(false);
        setIsLogModalOpen(true);

        if (doc?.ai_status === 'Failed' && doc?.name) {
            setAiLogLoading(true);
            try {
                const enriched = await APIbridge.getDocumentAiLog(doc.name, true);
                if (enriched) {
                    const updatedLog = enriched.ai_response_log || enriched.rootCause || doc.ai_response_log;
                    setAiLogTrace(enriched.agentTrace || null);
                    setSelectedLogDoc((prev) =>
                        prev && String(prev.name) === String(doc.name)
                            ? {
                                ...prev,
                                ai_response_log: updatedLog,
                                rootCause: enriched.rootCause || prev.rootCause,
                                failureDetails: enriched.failureDetails || null,
                                fullExecutionLog: enriched.fullExecutionLog || null,
                            }
                            : prev
                    );
                    if (updatedLog && updatedLog !== doc.ai_response_log) {
                        setDocuments((prevDocs) =>
                            prevDocs.map((d) =>
                                String(d.name) === String(doc.name) ? { ...d, ai_response_log: updatedLog } : d
                            )
                        );
                    }
                }
            } finally {
                setAiLogLoading(false);
            }
        } else {
            setAiLogLoading(false);
        }
    }, []);

    const activeCabinetObj = useMemo(() => resolveCabinet(activeCabinet), [resolveCabinet, activeCabinet]);
    const activeCabinetId = activeCabinetObj?.name || activeCabinetObj?.id || activeCabinet;
    const activeCabinetName = activeCabinetObj?.cabinet_name || activeCabinet;

    const isZatcaCabinet = useMemo(() => {
        if (!isZatcaEnabled() || !activeCabinetObj) return false;
        return Boolean(
            Number(activeCabinetObj.enable_zatca_validation) === 1 ||
            getStoredCabinetZatcaFlag(activeCabinetObj.id)
        );
    }, [activeCabinetObj]);

    const handleSyncOdooRejected = async () => {
        if (!activeCabinetId || isSyncingOdoo) return;
        setIsSyncingOdoo(true);
        try {
            const res = await APIbridge.client.post('/org/integrations/odoo/sync-rejected', {
                cabinetId: String(activeCabinetObj?.id ?? activeCabinetId),
                limit: 50,
                force: false,
            });
            const results = Array.isArray(res?.data?.results) ? res.data.results : [];
            const uploaded = results.filter(r => r.ok && !r.duplicate).length;
            const dupes = results.filter(r => r.ok && r.duplicate).length;
            const failed = results.filter(r => !r.ok);
            setAlertMessage(
                `Odoo ZATCA Sync: ${uploaded} uploaded, ${dupes} duplicate(s), ${failed.length} failed.`
            );
            await fetchDocuments(false);
        } catch (err) {
            setAlertMessage(`Odoo Sync Failed: ${APIbridge.getError(err)}`);
        } finally {
            setIsSyncingOdoo(false);
        }
    };

    const [wfToggleCounter, setWfToggleCounter] = useState(0);
    useEffect(() => {
        const onToggle = () => setWfToggleCounter(c => c + 1);
        window.addEventListener('scanify_cabinet_workflow_toggled', onToggle);
        return () => window.removeEventListener('scanify_cabinet_workflow_toggled', onToggle);
    }, []);

    const isCabinetWorkflowActive = useMemo(() => {
        if (!activeCabinetObj && !activeCabinetId) return false;
        return !!(
            activeCabinetObj?.enable_workflow === true || activeCabinetObj?.enable_workflow === 1 || activeCabinetObj?.enable_workflow === '1' ||
            activeCabinetObj?.three_way_match_config?.enable_workflow === true || activeCabinetObj?.three_way_match_config?.enable_workflow === 1 || activeCabinetObj?.three_way_match_config?.enable_workflow === '1'
        );
    }, [activeCabinetObj, activeCabinetId, wfToggleCounter]);

    // Filter State
    const defaultFilters = DEFAULT_DOC_FILTERS;
    const [advancedFilters, setAdvancedFilters] = useState(() => readDocsViewState(initialScopeKey)?.appliedFilters || defaultFilters);
    const [appliedFilters, setAppliedFilters] = useState(() => readDocsViewState(initialScopeKey)?.appliedFilters || defaultFilters);

    useEffect(() => {
        const ws = searchParams.get('workspace');
        const cab = searchParams.get('cabinet');
        const tags = searchParams.get('tags');
        const clearCab = searchParams.get('clear_cabinet');
        if (ws && ws !== activeWorkspace) setActiveWorkspace(ws);

        if (clearCab === 'true' && activeCabinet) {
            setActiveCabinet(null);
        } else if (cab && cab !== activeCabinet) {
            setActiveCabinet(cab);
        }

        const statusParam = searchParams.get('status') || searchParams.get('ai_status');
        const excludeFailed = searchParams.get('exclude_failed');
        const matchingParam = searchParams.get('matching');

        if (matchingParam) {
            setAdvancedFilters(state => ({ ...state, matching: matchingParam }));
            setAppliedFilters(state => ({ ...state, matching: matchingParam }));
        } else if (excludeFailed === 'true') {
            setAdvancedFilters(state => ({ ...state, exclude_failed: true }));
            setAppliedFilters(state => ({ ...state, exclude_failed: true }));
        } else if (statusParam) {
            setAdvancedFilters(state => ({ ...state, status: statusParam }));
            setAppliedFilters(state => ({ ...state, status: statusParam }));
        }

        if (tags) {
            setAdvancedFilters((state) => ({ ...state, tags }));
            setAppliedFilters((state) => ({ ...state, tags }));
        }

        const cabSearchFlag = searchParams.get('cabSearch');
        const stateFilters = location.state?.cabinetSearchFilters;
        if (stateFilters && lastAppliedStateRef.current !== stateFilters) {
            lastAppliedStateRef.current = stateFilters;
            setAdvancedFilters(stateFilters);
            setAppliedFilters(stateFilters);
            try {
                sessionStorage.removeItem(CABINET_SEARCH_STORAGE_KEY);
            } catch {
                // ignore
            }
        } else if (cabSearchFlag === '1') {
            try {
                const raw = sessionStorage.getItem(CABINET_SEARCH_STORAGE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    setAdvancedFilters(parsed);
                    setAppliedFilters(parsed);
                    sessionStorage.removeItem(CABINET_SEARCH_STORAGE_KEY);
                }
            } catch {
                // ignore
            }
        }
    }, [searchParams, location.state, activeWorkspace, activeCabinet, setActiveWorkspace, setActiveCabinet]);

    useEffect(() => {
        const uploadParam = searchParams.get('upload');
        if (uploadParam === 'true') {
            const cab = searchParams.get('cabinet');
            if (cab && cabinets && cabinets.length > 0) {
                const currentCabObj = cabinets.find(c => c.name === cab);
                if (currentCabObj) {
                    if (currentCabObj.workspace && currentCabObj.workspace !== activeWorkspace) {
                        setActiveWorkspace(currentCabObj.workspace);
                    }
                    if (cab !== activeCabinet) {
                        setActiveCabinet(cab);
                    }
                    if (currentCabObj.status === 'Archived') {
                        setAlertMessage('Cannot upload to an archived cabinet. Please restore it to Active first.');
                        return;
                    }

                    const newParams = new URLSearchParams(searchParams);
                    newParams.delete('upload');
                    navigate({ search: newParams.toString() }, { replace: true });

                    setTimeout(() => {
                        if (fileInputRef.current) {
                            fileInputRef.current.click();
                        }
                    }, 200);
                }
            }
        }
    }, [searchParams, cabinets, activeCabinet, activeWorkspace, setActiveWorkspace, setActiveCabinet, navigate]);

    const fetchDocuments = useCallback(async (showLoading = true) => {
        if (!activeWorkspace && !activeCabinet) {
            setDocuments([]);
            setIsPolling(false);
            return;
        }

        if (showLoading) setLoading(true);
        try {
            const filters = {};
            if (activeCabinet) filters.cabinet = activeCabinet;
            else if (activeWorkspace) filters.workspace = activeWorkspace;

            const list = await APIbridge.getList('Scanify Document', {
                fields: '["name","document_name","status","creation","ai_status","workflow_status","erp_status","upload_date","cabinet","workspace","file","confidence","file_size_mb","tags","ai_response_log","fraud_status","fraud_data"]',
                filters,
                order_by: 'modified desc',
                limit_page_length: 500,
            });

            const currentCabObj = resolveCabinet(activeCabinet);
            const cabinetHasAgent = checkCabinetHasAgent(currentCabObj);

            const docsList = (Array.isArray(list) ? list.map(normalizeDocument) : []).map(doc => {
                if (!cabinetHasAgent && (doc.ai_status === 'Pending' || doc.ai_status === 'pending' || !doc.ai_status)) {
                    return {
                        ...doc,
                        ai_status: 'Failed',
                        ai_response_log: doc.ai_response_log || 'Agent not assigned to this cabinet. Please assign an agent to the cabinet.'
                    };
                }
                return doc;
            });
            setDocuments(docsList);

            // Smart cleanup: track consecutive 'Failed' polls after a manual retry
            if (loadingDocsRef.current.size > 0) {
                const next = new Set(loadingDocsRef.current);
                docsList.forEach(d => {
                    if (!next.has(d.name)) return;

                    if (d.ai_status !== 'Failed') {
                        // Status changed — engine picked it up, clear the loading state
                        next.delete(d.name);
                        delete retryPollCountRef.current[d.name];
                        if (retryTimeoutsRef.current[d.name]) {
                            clearTimeout(retryTimeoutsRef.current[d.name]);
                            delete retryTimeoutsRef.current[d.name];
                        }
                    } else {
                        // Still Failed — increment consecutive failure count
                        retryPollCountRef.current[d.name] = (retryPollCountRef.current[d.name] || 0) + 1;
                        if (retryPollCountRef.current[d.name] >= 3) {
                            // Engine not responding after 3 polls (~15s), give up
                            next.delete(d.name);
                            delete retryPollCountRef.current[d.name];
                            delete runStartTimesRef.current[d.name];
                            setRunStartTimes(prev => {
                                const copy = { ...prev };
                                delete copy[d.name];
                                return copy;
                            });
                            if (retryTimeoutsRef.current[d.name]) {
                                clearTimeout(retryTimeoutsRef.current[d.name]);
                                delete retryTimeoutsRef.current[d.name];
                            }
                        }
                    }
                });
                loadingDocsRef.current = next;
                setLoadingDocs(new Set(next));
            }

            // Cleanup stopped timers for completed / failed docs
            docsList.forEach(d => {
                if (['Completed', 'Failed'].includes(d.ai_status) && !loadingDocsRef.current.has(d.name)) {
                    if (runStartTimesRef.current[d.name]) {
                        delete runStartTimesRef.current[d.name];
                    }
                }
            });

            const hasProcessing = docsList.some((doc) => ['Pending', 'Processing', 'Splitting'].includes(doc.ai_status));
            if (isPolling && !hasProcessing) {
                try { window.dispatchEvent(new CustomEvent('scanify_notifications_updated')); } catch (e) { }
            }
            setIsPolling(hasProcessing || loadingDocsRef.current.size > 0);
        } catch (error) {
            console.error("Fetch Documents Error:", error);
            setDocuments([]);
            setIsPolling(false);
        } finally {
            if (showLoading) setLoading(false);
        }
    }, [activeCabinet, activeWorkspace]);

    useEffect(() => {
        fetchDocuments(true);
    }, [fetchDocuments]);

    useEffect(() => {
        let interval;
        if (isPolling) {
            interval = setInterval(() => {
                fetchDocuments(false);
            }, 5000);
        }
        return () => clearInterval(interval);
    }, [isPolling, fetchDocuments]);

    // Live second-by-second timer update while processing
    useEffect(() => {
        let timer;
        if (isPolling) {
            setTimerNow(Date.now());
            timer = setInterval(() => {
                setTimerNow(Date.now());
            }, 1000);
        }
        return () => clearInterval(timer);
    }, [isPolling]);

    const handleUpload = async (files) => {
        if (!activeWorkspace || !activeCabinet) {
            setAlertMessage('Please select a cabinet before uploading.');
            return;
        }

        let currentCabObj = resolveCabinet(activeCabinet);
        if (!currentCabObj || !checkCabinetHasAgent(currentCabObj)) {
            try {
                if (fetchCabinets) {
                    const freshCabinets = await fetchCabinets(activeWorkspace);
                    currentCabObj = resolveCabinet(activeCabinet, freshCabinets);
                }
            } catch (e) {
                console.warn('Failed to refresh cabinets in handleUpload', e);
            }
        }

        if (currentCabObj?.status === 'Archived') {
            setAlertMessage('Cannot upload to an archived cabinet. Please restore it to Active first.');
            return;
        }

        if (!checkCabinetHasAgent(currentCabObj)) {
            setAlertMessage('Agent not assigned to this cabinet. Please assign an agent to the cabinet.');
            return;
        }

        const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'svg', 'ico']);

        const fileList = Array.from(files);
        const allowedTypes = currentCabObj?.allowed_document_types;
        if (allowedTypes && allowedTypes.length > 0 && !allowedTypes.includes('*')) {
            const invalidFiles = fileList
                .filter(file => !isFileAllowedInCabinet(file, allowedTypes))
                .map(file => file.name);

            if (invalidFiles.length > 0) {
                const errMessage = `File format not supported. \n\nThe following file(s) cannot be uploaded: ${invalidFiles.join(', ')}.\n\nThis cabinet only accepts: ${allowedTypes.map(t => t.toUpperCase()).join(', ')}`;
                setAlertMessage(errMessage);
                return;
            }
        }

        if (fileList.length > 5) {
            setAlertMessage(`Single-shot limit exceeded: You have selected ${fileList.length} files. Please upload a maximum of 5 documents at a time to ensure optimal processing speed.`);
            return;
        }

        setIsUploading(true);
        const duplicateWarnings = [];
        try {
            const MSGReader = (await import('@kenjiuno/msgreader')).default;

            const targetUploadCabId = currentCabObj?.name || currentCabObj?.id || activeCabinet;
            for (const file of fileList) {
                const ext = getCleanExtension(file.name);

                // 1. Upload the file — backend creates the document record automatically
                // If the file is a duplicate (same SHA-256 hash already in cabinet), the
                // backend returns 409 and APIbridge throws an Error. We catch it per-file.
                try {
                    const uploaded = await APIbridge.uploadFile(file, { cabinetId: targetUploadCabId });
                    if (uploaded?.document_id) {
                        runStartTimesRef.current[uploaded.document_id] = Date.now();
                        setRunStartTimes(prev => ({ ...prev, [uploaded.document_id]: Date.now() }));
                    }
                    if (!uploaded?.document_id && !uploaded?.file_url) {
                        console.warn('Upload returned no document id for', file.name);
                    }
                } catch (fileErr) {
                    const msg = fileErr?.message || 'Duplicate detected';
                    if (msg.toLowerCase().includes('duplicate') || fileErr?.isDuplicate) {
                        const data = fileErr?.duplicateData || {};
                        duplicateWarnings.push({
                            fileName: file.name,
                            existingDocumentId: data.existing_document_id || data.document_id,
                            uploadDate: data.upload_date || data.creation,
                            cabinetName: data.cabinet_name || currentCabObj?.cabinet_name || activeCabinet,
                        });
                        continue;
                    }
                    // For other errors, rethrow to stop the batch
                    throw fileErr;
                }

                // 2. If it's a .msg file, extract and upload attachments into the same cabinet
                if (ext === 'msg') {
                    try {
                        const buffer = await file.arrayBuffer();
                        const reader = new MSGReader(buffer);
                        const fileData = reader.getFileData();

                        if (fileData.attachments && fileData.attachments.length > 0) {
                            for (let i = 0; i < fileData.attachments.length; i++) {
                                const att = fileData.attachments[i];
                                if (allowedTypes && allowedTypes.length > 0) {
                                    const attExt = getCleanExtension(att.fileName);
                                    if (!allowedTypes.map(t => t.toLowerCase()).includes(attExt)) {
                                        console.warn(`Skipping attachment ${att.fileName}: format restricted in cabinet.`);
                                        continue;
                                    }
                                }
                                let content = att.content;
                                if (!content && typeof reader.getAttachment === 'function') {
                                    const fullAtt = reader.getAttachment(i);
                                    content = fullAtt?.content || fullAtt?.data;
                                }
                                if (!content) {
                                    console.warn(`Attachment ${i} has no content`, att);
                                    continue;
                                }
                                const attBlob = new Blob([content]);
                                const attFile = new File([attBlob], att.fileName || 'attachment', { type: 'application/octet-stream' });
                                try {
                                    await APIbridge.uploadFile(attFile, { cabinetId: targetUploadCabId });
                                } catch (attErr) {
                                    console.warn(`Could not upload attachment ${att.fileName}:`, attErr);
                                }
                            }
                        }
                    } catch (msgErr) {
                        console.error('Failed to extract msg attachments', msgErr);
                    }
                }
            }
            await fetchDocuments(true);
            try { window.dispatchEvent(new CustomEvent('scanify_notifications_updated')); } catch (e) { }
            if (duplicateWarnings.length > 0) {
                setDuplicateFiles(duplicateWarnings);
            }
        } catch (e) {
            console.error('Upload failed', e);
            setAlertMessage(APIbridge.getError(e) || 'Upload failed');
        } finally {
            setIsUploading(false);
        }
    };

    const handleUploadButtonClick = async () => {
        // If cabinet is already in context, skip the picker and go straight to file input
        if (activeCabinet && activeWorkspace) {
            let currentCabObj = resolveCabinet(activeCabinet);
            if (!currentCabObj || !checkCabinetHasAgent(currentCabObj)) {
                try {
                    if (fetchCabinets) {
                        const freshCabinets = await fetchCabinets(activeWorkspace);
                        currentCabObj = resolveCabinet(activeCabinet, freshCabinets);
                    }
                } catch (e) {
                    console.warn('Failed to refresh cabinets before upload check', e);
                }
            }
            if (currentCabObj?.status === 'Archived') {
                setAlertMessage('Cannot upload to an archived cabinet. Please restore it to Active first.');
                return;
            }
            if (!checkCabinetHasAgent(currentCabObj)) {
                setAlertMessage('Agent not assigned to this cabinet. Please assign an agent to the cabinet.');
                return;
            }
            setPendingUpload(false);
            setTimeout(() => fileInputRef.current?.click(), 50);
            return;
        }
        try {
            const liveWorkspaces = await APIbridge.getList('Scanify Workspace', {
                fields: ['name', 'workspace_name', 'status'],
                filters: { status: 'Active' },
                order_by: 'modified desc',
                limit_page_length: 500,
            });
            const liveCabinets = await APIbridge.getList('Scanify Cabinet', {
                fields: ['name', 'cabinet_name', 'workspace', 'status'],
                filters: { status: 'Active' },
                order_by: 'modified desc',
                limit_page_length: 500,
            });
            const workspaceOptions = Array.isArray(liveWorkspaces) ? liveWorkspaces : [];
            const options = Array.isArray(liveCabinets) ? liveCabinets : [];
            setUploadWorkspaceOptions(workspaceOptions);
            setUploadCabinetOptions(options);
            const currentCab = options.find((c) => c.name === activeCabinet);
            const defaultWorkspace = currentCab?.workspace || activeWorkspace || workspaceOptions[0]?.name || '';
            const cabinetsInWorkspace = options.filter((c) => c.workspace === defaultWorkspace);
            const defaultCabinet = currentCab?.name || cabinetsInWorkspace[0]?.name || options[0]?.name || '';
            setSelectedWorkspaceForUpload(defaultWorkspace);
            setSelectedCabinetForUpload(defaultCabinet);
        } catch (err) {
            setError(APIbridge.getError(err));
        } finally {
            const fallbackWorkspaces = [];
            const fallback = Array.isArray(cabinets) ? cabinets : [];
            setUploadWorkspaceOptions(fallbackWorkspaces);
            setUploadCabinetOptions(fallback);
            setSelectedWorkspaceForUpload(activeWorkspace || '');
            const defaultCabinet = activeCabinet || fallback[0]?.name || '';
            setSelectedCabinetForUpload(defaultCabinet);
        }
        setPendingUpload(true);
        setShowCabinetPicker(true);
    };

    const confirmCabinetAndUpload = () => {
        if (!selectedWorkspaceForUpload) {
            setAlertMessage('Please choose a workspace.');
            return;
        }
        if (!selectedCabinetForUpload) {
            setAlertMessage('Please choose a cabinet.');
            return;
        }
        const chosenCab = resolveCabinet(selectedCabinetForUpload, uploadCabinetOptions);
        if (!checkCabinetHasAgent(chosenCab)) {
            setAlertMessage('Agent not assigned to this cabinet. Please assign an agent to the cabinet.');
            return;
        }
        setActiveWorkspace(selectedWorkspaceForUpload);
        setActiveCabinet(selectedCabinetForUpload);
        setShowCabinetPicker(false);
        if (pendingUpload) {
            setPendingUpload(false);
            setTimeout(() => fileInputRef.current?.click(), 50);
        }
    };

    const filteredUploadCabinets = useMemo(() => {
        if (!selectedWorkspaceForUpload) return [];
        return (uploadCabinetOptions || []).filter((cab) => cab.workspace === selectedWorkspaceForUpload);
    }, [uploadCabinetOptions, selectedWorkspaceForUpload]);

    useEffect(() => {
        if (!showCabinetPicker) return;
        if (!selectedWorkspaceForUpload) return;
        const valid = filteredUploadCabinets.some((cab) => cab.name === selectedCabinetForUpload);
        if (!valid) {
            setSelectedCabinetForUpload(filteredUploadCabinets[0]?.name || '');
        }
    }, [showCabinetPicker, selectedWorkspaceForUpload, filteredUploadCabinets, selectedCabinetForUpload]);

    const handleTriggerAI = async (docName) => {
        let currentCabObj = resolveCabinet(activeCabinet);
        if (!currentCabObj || !checkCabinetHasAgent(currentCabObj)) {
            try {
                if (fetchCabinets) {
                    const freshCabinets = await fetchCabinets(activeWorkspace);
                    currentCabObj = resolveCabinet(activeCabinet, freshCabinets);
                }
            } catch (e) {
                console.warn('Failed to refresh cabinets in handleTriggerAI', e);
            }
        }
        if (!checkCabinetHasAgent(currentCabObj)) {
            setAlertMessage('Agent not assigned to this cabinet. Please assign an agent to the cabinet.');
            return;
        }

        // Add to both ref and state so the spinner appears immediately
        loadingDocsRef.current = new Set(loadingDocsRef.current).add(docName);
        setLoadingDocs(new Set(loadingDocsRef.current));
        runStartTimesRef.current[docName] = Date.now();
        setRunStartTimes(prev => ({ ...prev, [docName]: Date.now() }));
        setDocuments(prev => prev.map(d => d.name === docName ? { ...d, ai_status: 'Processing' } : d));
        retryPollCountRef.current[docName] = 0; // reset consecutive failure counter
        setIsPolling(true);

        // Hard safety timeout: force-clear after 30 seconds as a last resort
        if (retryTimeoutsRef.current[docName]) clearTimeout(retryTimeoutsRef.current[docName]);
        retryTimeoutsRef.current[docName] = setTimeout(() => {
            loadingDocsRef.current.delete(docName);
            delete retryPollCountRef.current[docName];
            delete runStartTimesRef.current[docName];
            setRunStartTimes(prev => {
                const copy = { ...prev };
                delete copy[docName];
                return copy;
            });
            setLoadingDocs(new Set(loadingDocsRef.current));
            setIsPolling(loadingDocsRef.current.size > 0);
            delete retryTimeoutsRef.current[docName];
        }, 30000);

        try {
            await APIbridge.callMethod('agent.triggerManualExtraction', {
                document_id: docName
            });
            // Poll immediately after trigger
            setTimeout(() => fetchDocuments(false), 2000);
        } catch (error) {
            console.error("Trigger AI Error:", error);
            setAlertMessage("Failed to trigger AI extraction.");
            // Clear on failure
            loadingDocsRef.current.delete(docName);
            delete retryPollCountRef.current[docName];
            delete runStartTimesRef.current[docName];
            setRunStartTimes(prev => {
                const copy = { ...prev };
                delete copy[docName];
                return copy;
            });
            setLoadingDocs(new Set(loadingDocsRef.current));
            if (retryTimeoutsRef.current[docName]) {
                clearTimeout(retryTimeoutsRef.current[docName]);
                delete retryTimeoutsRef.current[docName];
            }
            setIsPolling(loadingDocsRef.current.size > 0);
            await fetchDocuments(false);
        }
    };

    const moveToTrash = async (doc) => {
        setDeletingDoc(doc.name);
        try {
            const res = await APIbridge.callMethod('dashboard.moveDocumentToTrash', { name: doc.name });
            if (res?.heldForApproval) {
                setAlertMessage(res.message || 'Move to trash is held for approval by assigned reviewers.');
                await fetchDocuments(false);
            } else {
                setSelectedIds((prev) => prev.filter((id) => id !== doc.name));
                await fetchDocuments(false);
                showToast('1 document moved to trash.', 'success', { undoIds: [doc.name] });
            }
        } catch (error) {
            console.error('Move to trash failed', error);
            setAlertMessage(error?.response?.data?.message || 'Failed to move document to trash.');
        } finally {
            setDeletingDoc(null);
        }
    };

    const getAIStatusStyles = (status) => {
        switch (status) {
            case 'Pending':
                return "bg-slate-100 text-slate-500 border-slate-200";
            case 'Processing':
                return "bg-amber-50 text-amber-600 border-amber-100";
            case 'Splitting':
                return "bg-indigo-50 text-indigo-600 border-indigo-200 shadow-sm shadow-indigo-100";
            case 'Split':
                return "bg-purple-50 text-purple-600 border-purple-200 shadow-sm shadow-purple-100";
            case 'Completed':
                return "bg-emerald-50 text-emerald-600 border-emerald-100";
            case 'Failed':
                return "bg-rose-50 text-rose-600 border-rose-100";
            default:
                return "bg-slate-50 text-slate-500";
        }
    };

    const getDocExtractionObj = useCallback((doc) => {
        if (!doc) return null;
        const raw = doc.extraction_data;
        if (!raw || raw === '{}') return null;
        try {
            let parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (parsed && typeof parsed === 'object' && typeof parsed.text === 'string') {
                try {
                    let rawText = parsed.text;
                    if (rawText.includes('```json')) {
                        rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
                    } else if (rawText.includes('```')) {
                        rawText = rawText.replace(/```/g, '').trim();
                    }
                    parsed = JSON.parse(rawText);
                } catch {
                    // ignore unparseable text wrapper
                }
            }
            if (parsed && typeof parsed === 'object' && 'scanify_document' in parsed) {
                const inner = parsed.scanify_document;
                if (inner && inner.extracted_json) {
                    try {
                        parsed = typeof inner.extracted_json === 'string'
                            ? JSON.parse(inner.extracted_json)
                            : inner.extracted_json;
                    } catch {
                        // ignore unparseable extracted_json
                    }
                } else if (inner && typeof inner === 'object') {
                    parsed = inner;
                }
            }
            if (parsed && typeof parsed === 'object') {
                if (Array.isArray(parsed.documents) && parsed.documents.length > 0) return parsed.documents[0];
                if (Array.isArray(parsed) && parsed.length > 0) return parsed[0];
                return parsed;
            }
        } catch {
            // ignore invalid JSON
        }
        return null;
    }, []);

    const getDocInvoiceNumber = useCallback((doc) => {
        if (!doc) return '—';
        const direct = doc.invoice_number || doc.invoiceNo || doc.invoice_no || doc.invoiceno;
        if (direct !== undefined && direct !== null && String(direct).trim() !== '') {
            return String(direct).trim();
        }
        const ext = getDocExtractionObj(doc);
        if (!ext || typeof ext !== 'object') return '—';

        const pickFromObj = (obj) => {
            if (!obj || typeof obj !== 'object') return '';
            const keys = ['invoice_number', 'invoiceNo', 'invoiceNumber', 'invoice_no', 'invoiceno', 'invoicenumber', 'invoice_id', 'bill_no', 'inv_no', 'inv_num'];
            for (const k of keys) {
                const v = obj[k];
                if (v !== undefined && v !== null && typeof v !== 'object' && String(v).trim() !== '') {
                    return String(v).trim();
                }
            }
            return '';
        };

        const topMatch = pickFromObj(ext);
        if (topMatch) return topMatch;

        const sections = [ext.header, ext.invoiceDetails, ext.invoice_details, ext.invoice, ext.summary, ext.document_info];
        for (const sec of sections) {
            const secMatch = pickFromObj(sec);
            if (secMatch) return secMatch;
        }

        const INV_KEY_SET = new Set(['invoicenumber', 'invoiceno', 'invoiceid', 'billno', 'invno', 'invnum']);
        const SKIP_NESTED = new Set(['line_items', 'lineitems', 'items', 'assets', 'tables']);
        const findRecursive = (node, depth = 0) => {
            if (!node || typeof node !== 'object' || depth > 4) return '';
            if (Array.isArray(node)) {
                for (const item of node) {
                    if (item && typeof item === 'object' && 'key' in item && 'value' in item) {
                        const normKey = String(item.key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                        if (INV_KEY_SET.has(normKey) && item.value !== undefined && item.value !== null && String(item.value).trim() !== '') {
                            return String(item.value).trim();
                        }
                    }
                }
                return '';
            }
            for (const [k, v] of Object.entries(node)) {
                const normKey = k.toLowerCase().replace(/[^a-z0-9]/g, '');
                if (SKIP_NESTED.has(normKey)) continue;
                if (INV_KEY_SET.has(normKey) && v !== undefined && v !== null && typeof v !== 'object' && String(v).trim() !== '') {
                    return String(v).trim();
                }
                if (v && typeof v === 'object') {
                    const nested = findRecursive(v, depth + 1);
                    if (nested) return nested;
                }
            }
            return '';
        };

        return findRecursive(ext) || '—';
    }, [getDocExtractionObj]);

    const getDocPageCount = useCallback((doc) => {
        if (!doc) return '—';
        const direct = Number(doc.page_count || 0);
        if (direct > 0) return direct;
        const ext = getDocExtractionObj(doc);
        if (ext && typeof ext === 'object') {
            const extPages = Number(ext.page_count ?? ext.pages ?? ext.total_pages ?? ext.num_pages ?? ext.pageCount ?? ext.totalPages ?? 0);
            if (extPages > 0) return extPages;
        }
        return '—';
    }, [getDocExtractionObj]);

    const filteredDocuments = useMemo(() => {
        const q = query.trim().toLowerCase();
        return documents.filter((d) => {
            // Text query
            let matchesQuery = true;
            if (q) {
                const invNo = getDocInvoiceNumber(d);
                const badgeText = getDocumentBadge(d) || '';
                const dateText = formatDate(d.creation) || '';
                const dateTimeText = formatDateTime(d.creation) || '';
                const createdByText = d.owner || 'System';
                matchesQuery = (
                    String(d.document_name || '').toLowerCase().includes(q) ||
                    String(d.name || '').toLowerCase().includes(q) ||
                    String(d.status || '').toLowerCase().includes(q) ||
                    String(d.workflow_status || '').toLowerCase().includes(q) ||
                    String(d.ai_status || '').toLowerCase().includes(q) ||
                    badgeText.toLowerCase().includes(q) ||
                    dateText.toLowerCase().includes(q) ||
                    dateTimeText.toLowerCase().includes(q) ||
                    createdByText.toLowerCase().includes(q) ||
                    (invNo !== '—' && invNo.toLowerCase().includes(q))
                );
            }
            if (!matchesQuery) return false;

            // Advanced filters
            if (appliedFilters.matching) {
                // Only consider extracted documents; exclude extraction failed files
                const isExtractionFailed = d.ai_status === 'Failed' || String(d.workflow_status || '').toLowerCase() === 'failed';
                if (isExtractionFailed) return false;

                const ms = String(d.matching_status || d.match_status || d.three_way_match_status || '').toLowerCase();
                const isSuccess = ms === 'matched' || ms === 'success';
                const isMismatch = ms === 'mismatched' || ms === 'mismatch' || ms.includes('fail') || ms.includes('not found') || ms.includes('discrepancy');
                if (appliedFilters.matching === 'success' && !isSuccess) return false;
                if (appliedFilters.matching === 'failed' && !isMismatch) return false;
            }
            if (appliedFilters.exclude_failed && (d.ai_status === 'Failed' || String(d.workflow_status || '').toLowerCase() === 'failed')) return false;
            if (!matchesCabinetSearchFilters(d, appliedFilters)) return false;

            return true;
        });
    }, [documents, query, appliedFilters, getDocInvoiceNumber]);

    const scopeKey = `${activeWorkspace || ''}::${activeCabinet || ''}`;
    const filterKey = useMemo(
        () => `${scopeKey}::${query}::${JSON.stringify(appliedFilters)}`,
        [scopeKey, query, appliedFilters]
    );
    const totalPages = Math.max(1, Math.ceil(filteredDocuments.length / ITEMS_PER_PAGE));

    const currentPage = useMemo(() => {
        const raw = pageState.scope === filterKey ? pageState.page : 1;
        return Math.min(Math.max(1, raw), totalPages);
    }, [pageState, filterKey, totalPages]);

    const saveCurrentViewState = useCallback((overrides = {}) => {
        const activeEl = viewMode === 'grid' ? gridScrollRef.current : listScrollRef.current;
        const liveScroll = activeEl ? activeEl.scrollTop : scrollTopRef.current;
        const nextScroll = overrides.scrollTop !== undefined ? overrides.scrollTop : liveScroll;
        scrollTopRef.current = nextScroll;
        writeDocsViewState(scopeKey, {
            viewMode: overrides.viewMode ?? viewMode,
            pageState: overrides.pageState ?? { scope: filterKey, page: currentPage },
            query: overrides.query ?? query,
            appliedFilters: overrides.appliedFilters ?? appliedFilters,
            scrollTop: nextScroll,
        });
    }, [scopeKey, viewMode, filterKey, currentPage, query, appliedFilters]);

    const openDocument = useCallback((doc) => {
        saveCurrentViewState();
        navigate(`/documents/${doc.name}`, { state: { fromWorkspace } });
    }, [saveCurrentViewState, navigate, fromWorkspace]);

    const handleContainerScroll = useCallback((e) => {
        const nextScroll = e.currentTarget.scrollTop;
        scrollTopRef.current = nextScroll;
        if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
        scrollSaveTimerRef.current = setTimeout(() => {
            saveCurrentViewState({ scrollTop: nextScroll });
            scrollSaveTimerRef.current = null;
        }, 120);
    }, [saveCurrentViewState]);

    useEffect(() => {
        return () => {
            if (scrollSaveTimerRef.current) {
                clearTimeout(scrollSaveTimerRef.current);
                scrollSaveTimerRef.current = null;
            }
        };
    }, []);

    const handleChangeViewMode = useCallback((nextMode) => {
        if (nextMode === viewMode) return;
        scrollTopRef.current = 0;
        setViewMode(nextMode);
        saveCurrentViewState({ viewMode: nextMode, scrollTop: 0 });
    }, [viewMode, saveCurrentViewState]);

    const setCurrentPage = useCallback((updater) => {
        const base = pageState.scope === filterKey ? pageState.page : 1;
        const nextPage = Math.min(Math.max(1, typeof updater === 'function' ? updater(base) : updater), totalPages);
        const nextState = { scope: filterKey, page: nextPage };
        setPageState(nextState);
        scrollTopRef.current = 0;
        const activeEl = viewMode === 'grid' ? gridScrollRef.current : listScrollRef.current;
        if (activeEl) activeEl.scrollTop = 0;
        saveCurrentViewState({ pageState: nextState, scrollTop: 0 });
    }, [pageState, filterKey, totalPages, viewMode, saveCurrentViewState]);

    const validDocIds = useMemo(() => new Set(documents.map((d) => d.name)), [documents]);
    const selectedIds = useMemo(() => {
        const raw = selectionState.scope === scopeKey ? selectionState.ids : [];
        return raw.filter((id) => validDocIds.has(id));
    }, [selectionState, scopeKey, validDocIds]);

    const setSelectedIds = useCallback((updater) => {
        setSelectionState((prev) => {
            const base = prev.scope === scopeKey ? prev.ids : [];
            const nextIds = typeof updater === 'function' ? updater(base) : updater;
            return { scope: scopeKey, ids: nextIds };
        });
    }, [scopeKey]);

    const paginatedDocuments = useMemo(() => {
        const start = (currentPage - 1) * ITEMS_PER_PAGE;
        return filteredDocuments.slice(start, start + ITEMS_PER_PAGE);
    }, [filteredDocuments, currentPage]);

    useEffect(() => {
        if (loading || paginatedDocuments.length === 0) return;
        if (restoredScrollScopeRef.current === scopeKey) return;

        restoredScrollScopeRef.current = scopeKey;
        const saved = readDocsViewState(scopeKey);
        if (!saved || typeof saved.scrollTop !== 'number' || saved.scrollTop <= 0) return;

        const targetScroll = saved.scrollTop;
        const rafId = requestAnimationFrame(() => {
            const activeEl = viewMode === 'grid' ? gridScrollRef.current : listScrollRef.current;
            if (activeEl) {
                activeEl.scrollTop = targetScroll;
                scrollTopRef.current = targetScroll;
            }
        });
        return () => cancelAnimationFrame(rafId);
    }, [loading, paginatedDocuments.length, scopeKey, viewMode]);

    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
    const canDelete = !activeCabinetPermissions || activeCabinetPermissions.can_delete;

    const isAllFilteredSelected = filteredDocuments.length > 0 && filteredDocuments.every((d) => selectedIdSet.has(d.name));

    const toggleSelect = useCallback((docName) => {
        setSelectedIds((prev) =>
            prev.includes(docName) ? prev.filter((id) => id !== docName) : [...prev, docName]
        );
    }, [setSelectedIds]);

    const toggleSelectAll = useCallback(() => {
        const allIds = filteredDocuments.map((d) => d.name);
        if (isAllFilteredSelected) {
            const allSet = new Set(allIds);
            setSelectedIds((prev) => prev.filter((id) => !allSet.has(id)));
        } else {
            setSelectedIds((prev) => Array.from(new Set([...prev, ...allIds])));
        }
    }, [filteredDocuments, isAllFilteredSelected, setSelectedIds]);

    const handleUndoTrash = async (undoIds) => {
        if (!Array.isArray(undoIds) || undoIds.length === 0) return;
        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
        }
        setToast((prev) => (prev ? { ...prev, undoLoading: true } : null));
        try {
            if (undoIds.length === 1) {
                await APIbridge.callMethod('dashboard.restoreDocumentFromTrash', { name: undoIds[0] });
                await fetchDocuments(false);
                showToast('Restored 1 document from trash.', 'success');
            } else {
                const res = await APIbridge.callMethod('dashboard.bulkRestoreTrash', { ids: undoIds });
                await fetchDocuments(false);
                const restored = Number(res?.restoredCount ?? undoIds.length);
                const skipped = Number(res?.skippedCount ?? 0);
                if (skipped > 0) {
                    showToast(`Restored ${restored} document(s) (${skipped} skipped due to duplicates).`, 'success');
                } else {
                    showToast(`Restored ${restored} document${restored === 1 ? '' : 's'} from trash.`, 'success');
                }
            }
        } catch (err) {
            console.error('Undo move to trash failed', err);
            const msg = err?.response?.data?.message || err?.message || 'Failed to restore document(s) from trash.';
            showToast(msg, 'error');
        }
    };

    const handleBulkMoveToTrash = async () => {
        if (selectedIds.length === 0) return;
        const targetIds = [...selectedIds];
        setBulkTrashConfirm(false);
        setIsBulkTrashing(true);

        let movedCount = 0;
        let heldCount = 0;
        let failedCount = 0;
        let firstError = '';
        const movedIds = [];
        const processedIds = new Set();

        const BATCH_SIZE = 5;
        for (let i = 0; i < targetIds.length; i += BATCH_SIZE) {
            const batch = targetIds.slice(i, i + BATCH_SIZE);
            const results = await Promise.allSettled(
                batch.map(async (id) => {
                    const res = await APIbridge.callMethod('dashboard.moveDocumentToTrash', { name: id });
                    return { id, res };
                })
            );
            results.forEach((result) => {
                if (result.status === 'fulfilled') {
                    const { id, res } = result.value;
                    processedIds.add(id);
                    if (res?.heldForApproval) {
                        heldCount += 1;
                    } else {
                        movedCount += 1;
                        movedIds.push(id);
                    }
                } else {
                    failedCount += 1;
                    if (!firstError) {
                        firstError =
                            result.reason?.response?.data?.message ||
                            result.reason?.message ||
                            'Failed to move document to trash.';
                    }
                }
            });
        }

        setSelectedIds((prev) => prev.filter((id) => !processedIds.has(id)));
        await fetchDocuments(false);
        setIsBulkTrashing(false);

        if (failedCount > 0 || heldCount > 0) {
            const parts = [];
            if (movedCount > 0) parts.push(`${movedCount} document(s) moved to trash.`);
            if (heldCount > 0) parts.push(`${heldCount} document(s) held for approval by assigned reviewers.`);
            if (failedCount > 0) parts.push(`${failedCount} document(s) could not be moved (${firstError}).`);
            setAlertMessage(parts.join('\n'));
        }
        if (movedIds.length > 0) {
            showToast(`${movedCount} document${movedCount === 1 ? '' : 's'} moved to trash.`, 'success', { undoIds: movedIds });
        }
    };

    const formatSize = (mb) => {
        const value = Number(mb || 0);
        if (value >= 1024) return `${(value / 1024).toFixed(2)} GB`;
        return `${value.toFixed(2)} MB`;
    };

    const searchHighlightTerm = query.trim();
    const docNameHighlightTerm = searchHighlightTerm || String(appliedFilters.document_name || '').trim();

    const renderAIStatusPill = (doc, compact = false) => {
        const isDocProcessing = ['Pending', 'Processing', 'Splitting'].includes(doc.ai_status) || loadingDocs.has(doc.name);
        const aiText = isDocProcessing ? `Processing · ${getDocElapsedTime(doc)}` : (doc.ai_status || 'Pending');
        return (
            <div
                title={doc.ai_status === 'Failed' && doc.ai_response_log ? formatAiFailureReason(doc.ai_response_log) : undefined}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border text-xs font-semibold shadow-sm ${compact ? 'px-2.5 py-1' : 'px-3 py-1'} ${getAIStatusStyles(isDocProcessing ? 'Processing' : doc.ai_status)} ${isDocProcessing ? 'animate-pulse' : ''}`}
            >
                {isDocProcessing && <RefreshCw size={12} className="animate-spin text-amber-600 shrink-0" />}
                {!isDocProcessing && doc.ai_status === 'Completed' && <CheckCircle2 size={12} className="shrink-0" />}
                {!isDocProcessing && doc.ai_status === 'Failed' && <AlertCircle size={12} className="shrink-0" />}
                {!isDocProcessing && doc.ai_status === 'Split' && <Scissors size={12} className="text-purple-500 shrink-0" />}
                <span>
                    {highlightMatch(aiText, searchHighlightTerm)}
                </span>
            </div>
        );
    };

    const formatListLabel = (val) => {
        if (!val) return '';
        return String(val)
            .trim()
            .split(/\s+/)
            .map((word) => {
                const upper = word.toUpperCase();
                if (upper === 'QC' || upper === 'ERP' || upper === 'AI') return upper;
                return upper.charAt(0) + upper.slice(1).toLowerCase();
            })
            .join(' ');
    };

    const renderDocActions = (doc, variant = 'grid') => {
        const isList = variant === 'list';
        const iconSize = 14;

        if (isList) {
            return (
                <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    {(doc.ai_status || 'Pending') !== 'Pending' && (
                        <Tooltip content="View AI Log">
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleOpenAiLog(doc); }}
                                className="p-2 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded transition-colors cursor-pointer"
                            >
                                <Terminal size={iconSize} />
                            </button>
                        </Tooltip>
                    )}
                    {doc.ai_status === 'Failed' && (
                        <Tooltip content="Retry AI Extraction">
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleTriggerAI(doc.name); }}
                                className="p-2 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded transition-colors cursor-pointer"
                            >
                                <RefreshCw size={iconSize} />
                            </button>
                        </Tooltip>
                    )}
                    <Tooltip content="View Extraction">
                        <button
                            type="button"
                            onClick={() => openDocument(doc)}
                            className="p-2 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded transition-colors cursor-pointer"
                        >
                            <Eye size={iconSize} />
                        </button>
                    </Tooltip>
                    {canDelete && (
                        <Tooltip content="Move to Trash">
                            <button
                                type="button"
                                onClick={() => setTrashConfirmDoc(doc)}
                                className="p-2 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                disabled={deletingDoc === doc.name || isBulkTrashing}
                            >
                                {deletingDoc === doc.name ? <RefreshCw size={iconSize} className="animate-spin" /> : <Trash2 size={iconSize} />}
                            </button>
                        </Tooltip>
                    )}
                </div>
            );
        }

        const btnBase = 'p-1.5 rounded-lg transition-all';

        return (
            <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                {(doc.ai_status || 'Pending') !== 'Pending' && (
                    <Tooltip content="View AI Log">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleOpenAiLog(doc); }}
                            className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-100 transition-colors cursor-pointer"
                        >
                            <Terminal size={iconSize} />
                        </button>
                    </Tooltip>
                )}
                {doc.ai_status === 'Failed' && (
                    <Tooltip content="Retry AI Extraction">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleTriggerAI(doc.name); }}
                            className={`${btnBase} text-amber-600 hover:bg-amber-100 border-transparent cursor-pointer`}
                        >
                            <RefreshCw size={iconSize} />
                        </button>
                    </Tooltip>
                )}
                <Tooltip content="View Extraction">
                    <button
                        type="button"
                        onClick={() => openDocument(doc)}
                        className={`${btnBase} text-slate-500 hover:text-primary-600 hover:bg-primary-50 border-transparent cursor-pointer`}
                    >
                        <Eye size={iconSize} />
                    </button>
                </Tooltip>
                {canDelete && (
                    <Tooltip content="Move to Trash">
                        <button
                            type="button"
                            onClick={() => setTrashConfirmDoc(doc)}
                            className="p-1.5 rounded-lg transition-all text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            disabled={deletingDoc === doc.name || isBulkTrashing}
                        >
                            {deletingDoc === doc.name ? <RefreshCw size={iconSize} className="animate-spin" /> : <Trash2 size={iconSize} />}
                        </button>
                    </Tooltip>
                )}
            </div>
        );
    };

    const renderFooterBar = () => {
        const startIdx = filteredDocuments.length === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1;
        const endIdx = Math.min(currentPage * ITEMS_PER_PAGE, filteredDocuments.length);

        return (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 flex-shrink-0 w-full">
                <div className="text-sm text-slate-600 tabular-nums">
                    Showing {filteredDocuments.length === 0 ? 0 : `${startIdx}-${endIdx}`} of {filteredDocuments.length} Results
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setCurrentPage(1)}
                        disabled={currentPage <= 1}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
                        title="First Page"
                    >
                        <ChevronsLeft size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage <= 1}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
                        title="Previous Page"
                    >
                        <ChevronLeft size={16} />
                    </button>

                    <div className="flex items-center gap-2 text-sm text-slate-700 font-semibold">
                        <span>Page</span>
                        <select
                            value={currentPage}
                            onChange={(e) => setCurrentPage(Number(e.target.value))}
                            aria-label="Select page"
                            className="bg-white border border-slate-200 rounded-lg px-2 py-1 outline-none text-slate-800 cursor-pointer"
                        >
                            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNo) => (
                                <option key={`page-opt-${pageNo}`} value={pageNo}>{pageNo}</option>
                            ))}
                        </select>
                        <span>of {totalPages}</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage >= totalPages}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
                        title="Next Page"
                    >
                        <ChevronRight size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setCurrentPage(totalPages)}
                        disabled={currentPage >= totalPages}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 cursor-pointer"
                        title="Last Page"
                    >
                        <ChevronsRight size={16} />
                    </button>
                </div>
            </div>
        );
    };

    if (!activeWorkspace) {
        return (
            <div className="flex flex-col items-center justify-center py-20 bg-white border border-slate-200 rounded-2xl">
                <FileText size={48} className="text-slate-700 mb-4" />
                <h2 className="text-xl font-bold text-slate-800">No Workspace Selected</h2>
                <p className="text-slate-500 mt-2">Please select a workspace.</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-[calc(100vh-106px)] w-full gap-4">
            <ConfirmDialog
                open={!!trashConfirmDoc}
                title="Move document to trash?"
                message={trashConfirmDoc ? `Move "${trashConfirmDoc.document_name || trashConfirmDoc.name}" to trash? You can restore it later from the Trash page.` : ''}
                confirmLabel="Move to Trash"
                hideCancel={true}
                tone="rose"
                onCancel={() => setTrashConfirmDoc(null)}
                onConfirm={async () => {
                    const doc = trashConfirmDoc;
                    if (!doc) return;
                    setTrashConfirmDoc(null);
                    await moveToTrash(doc);
                }}
            />
            <ConfirmDialog
                open={bulkTrashConfirm}
                title="Move selected documents to trash?"
                message={`Move ${selectedIds.length} selected document${selectedIds.length === 1 ? '' : 's'} to trash? You can restore them later from the Trash page.`}
                confirmLabel={isBulkTrashing ? 'Moving...' : 'Move to Trash'}
                tone="rose"
                onCancel={() => setBulkTrashConfirm(false)}
                onConfirm={handleBulkMoveToTrash}
            />
            <ConfirmDialog
                open={!!alertMessage}
                title="Notice"
                message={alertMessage || ''}
                confirmLabel="OK"
                hideCancel={true}
                tone="amber"
                image="assets/kodivian_scanify/kodivian-scanify-ai-logo.png"
                onCancel={() => setAlertMessage(null)}
                onConfirm={() => setAlertMessage(null)}
            />
            <DuplicateDocumentDialog
                open={duplicateFiles.length > 0}
                onClose={() => setDuplicateFiles([])}
                duplicates={duplicateFiles}
                activeWorkspace={activeWorkspace}
                activeCabinet={activeCabinet}
            />
            {/* Header */}
            <div className="border-b border-slate-200 pb-4 flex-shrink-0">
                <h1 className="text-3xl font-black text-slate-900 mt-1">Documents</h1>
                <div className="flex items-center gap-2 text-sm text-slate-500 mt-1">
                    {activeCabinet ? (
                        <>
                            <span
                                className="hover:text-primary-600 cursor-pointer flex items-center gap-1.5"
                                onClick={() => navigate('/workspaces')}
                            >
                                <FolderTree size={14} className="text-primary-600" />
                                <span>Workspace</span>
                            </span>
                            <ChevronRight size={14} />
                            <span
                                className="hover:text-primary-600 cursor-pointer"
                                onClick={() => navigate(`/workspaces/${activeWorkspace}`)}
                            >
                                {workspaces?.find(w => String(w.name) === String(activeWorkspace))?.workspace_name || activeWorkspace || 'Workspace'}
                            </span>
                            <ChevronRight size={14} />
                            <span className="font-semibold text-slate-700">
                                {cabinets?.find(c => String(c.name) === String(activeCabinet) || String(c.id) === String(activeCabinet))?.cabinet_name || 'Cabinet'}
                            </span>
                        </>
                    ) : (
                        <div className="flex items-center gap-2">
                            <span
                                className="hover:text-primary-600 cursor-pointer flex items-center gap-1.5"
                                onClick={() => navigate('/workspaces')}
                            >
                                <FolderTree size={14} className="text-primary-600" />
                                <span>Workspace</span>
                            </span>
                            {activeWorkspace && (
                                <>
                                    <ChevronRight size={14} />
                                    <span className="font-semibold text-slate-700">
                                        {workspaces?.find(w => String(w.name) === String(activeWorkspace))?.workspace_name || activeWorkspace}
                                    </span>
                                </>
                            )}
                        </div>
                    )}
                </div>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mt-3">
                    <div className="flex items-center gap-2">
                        {/* View toggle */}
                        <div className="flex bg-white border border-slate-200 rounded-lg p-1">
                            <Tooltip content="Card View">
                                <button
                                    onClick={() => handleChangeViewMode('grid')}
                                    className={'p-2 rounded ' + (viewMode === 'grid' ? 'bg-primary-600 text-white' : 'text-slate-500 hover:text-slate-700')}
                                >
                                    <LayoutGrid size={14} />
                                </button>
                            </Tooltip>
                            <Tooltip content="List View">
                                <button
                                    onClick={() => handleChangeViewMode('list')}
                                    className={'p-2 rounded ' + (viewMode === 'list' ? 'bg-primary-600 text-white' : 'text-slate-500 hover:text-slate-700')}
                                >
                                    <ListIcon size={14} />
                                </button>
                            </Tooltip>
                        </div>
                        {viewMode === 'list' && selectedIds.length > 0 && canDelete && (
                            <button
                                type="button"
                                onClick={() => setBulkTrashConfirm(true)}
                                disabled={isBulkTrashing}
                                className="ml-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                {isBulkTrashing ? <RefreshCw size={13} className="animate-spin" /> : <Trash2 size={13} />}
                                Move to Trash
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex gap-2">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                                <input
                                    type="text"
                                    value={query}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setQuery(val);
                                        saveCurrentViewState({ query: val, scrollTop: 0 });
                                    }}
                                    placeholder="Search documents..."
                                    className="bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 w-64"
                                />
                            </div>
                        </div>

                        {activeCabinet && Boolean(Number(activeCabinetObj?.enable_fraud_detection)) && (
                            <Link
                                to={`/fraud-dashboard?cabinet=${activeCabinet}`}
                                className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                            >
                                <ShieldAlert size={16} />
                                Fraud Detection
                            </Link>
                        )}

                        {activeCabinetId && isAdmin && isCabinetWorkflowActive && (
                            <button
                                onClick={() => setShowWorkflowModal(true)}
                                className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                            >
                                <GitBranch size={16} />
                                Workflow
                            </button>
                        )}

                        {activeCabinetId && isZatcaCabinet && (
                            <button
                                onClick={handleSyncOdooRejected}
                                disabled={isSyncingOdoo}
                                className={`px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-all shadow-sm ${isSyncingOdoo ? 'opacity-50' : ''}`}
                            >
                                <RefreshCw size={16} className={isSyncingOdoo ? 'animate-spin' : ''} />
                                {isSyncingOdoo ? 'Syncing Odoo...' : 'Sync Odoo'}
                            </button>
                        )}

                        {(!activeCabinetPermissions || activeCabinetPermissions.can_upload) && (
                            <button
                                onClick={handleUploadButtonClick}
                                disabled={isUploading}
                                className={`btn-primary ${isUploading ? 'opacity-50' : ''}`}
                            >
                                {isUploading ? <RefreshCw size={18} className="animate-spin" /> : <Upload size={18} />}
                                {isUploading ? 'Uploading...' : 'Upload Files'}
                            </button>
                        )}
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            className="hidden"
                            accept={(() => {
                                const activeCab = resolveCabinet(activeCabinet);
                                const allowed = activeCab?.allowed_document_types;
                                if (allowed?.length > 0 && !allowed.includes('*')) {
                                    return [
                                        ...allowed.map(t => `.${t.toLowerCase()}`),
                                        ...(allowed.some(t => t.toLowerCase() === 'tiff') ? ['.tif'] : [])
                                    ].join(',');
                                }
                                return ALL_SUPPORTED_ACCEPT;
                            })()}
                            onChange={(e) => {
                                const files = e.target.files ? Array.from(e.target.files) : [];
                                e.target.value = '';
                                if (files.length > 0) handleUpload(files);
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Document Grid / List View */}
            {viewMode === 'grid' ? (
                <div
                    ref={gridScrollRef}
                    onScroll={handleContainerScroll}
                    className="flex-1 overflow-y-auto min-h-0 pr-1"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch content-start pb-2">
                        {loading && documents.length === 0 ? (
                            <div className="col-span-full text-center py-20 text-slate-500">Loading documents...</div>
                        ) : filteredDocuments.length === 0 ? (
                            <div className="col-span-full text-center py-20 text-slate-500">No documents found.</div>
                        ) : paginatedDocuments.map((doc) => {
                            const badge = getDocumentBadge(doc);
                            return (
                                <div
                                    key={doc.name}
                                    className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-primary-300 hover:shadow-md transition-all group cursor-pointer flex flex-col h-full"
                                    onClick={() => openDocument(doc)}
                                >
                                    <div className="flex justify-between items-start gap-2 mb-3">
                                        <div className="p-3 bg-slate-100 text-slate-500 rounded-xl group-hover:bg-primary-600 group-hover:text-white transition-all shrink-0">
                                            <FileText size={22} />
                                        </div>
                                        {renderAIStatusPill(doc, true)}
                                    </div>

                                    <p
                                        className="text-sm font-bold text-slate-800 line-clamp-2 break-words min-h-[2.5rem] mb-3"
                                        title={doc.document_name}
                                    >
                                        {highlightMatch(doc.document_name, docNameHighlightTerm)}
                                    </p>

                                    <div className="mt-auto">
                                        <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2 min-h-[28px] text-xs text-slate-500">
                                            {badge ? (
                                                <span className="px-2 py-0.5 bg-slate-100 rounded-md font-bold text-slate-600 uppercase whitespace-nowrap truncate max-w-[160px]">
                                                    {highlightMatch(badge, searchHighlightTerm)}
                                                </span>
                                            ) : (
                                                <span />
                                            )}
                                            <span className="ml-auto whitespace-nowrap shrink-0 tabular-nums">
                                                {highlightMatch(formatDate(doc.creation), searchHighlightTerm)}
                                            </span>
                                        </div>
                                        <div className="mt-3 pt-1 min-h-[30px] flex items-center justify-end">
                                            {renderDocActions(doc, 'grid')}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col flex-1 min-h-0 w-full">
                    <div
                        ref={listScrollRef}
                        onScroll={handleContainerScroll}
                        className="overflow-auto flex-1 min-h-0 w-full"
                    >
                        <table className="w-full text-left border-collapse min-w-max">
                            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                                <tr>
                                    <th className="w-12 px-4 py-3.5 text-center align-middle">
                                        <Tooltip content={isAllFilteredSelected ? 'Deselect All' : 'Select All'}>
                                            <input
                                                type="checkbox"
                                                checked={isAllFilteredSelected}
                                                onChange={toggleSelectAll}
                                                aria-label="Select all documents"
                                                className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-slate-300 cursor-pointer accent-primary-600 align-middle"
                                            />
                                        </Tooltip>
                                    </th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">Document</th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">Invoice No.</th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">File Size</th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center whitespace-nowrap align-middle">Pages</th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">Status</th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">AI Extraction</th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">Created By</th>
                                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">Created Date</th>
                                    <th className="px-4 py-3.5 text-right pr-5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap align-middle">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 bg-white">
                                {loading && documents.length === 0 ? (
                                    <tr><td colSpan={10} className="text-center py-20 text-sm text-slate-500">Loading documents...</td></tr>
                                ) : filteredDocuments.length === 0 ? (
                                    <tr><td colSpan={10} className="text-center py-20 text-sm text-slate-500">No documents found.</td></tr>
                                ) : paginatedDocuments.map((doc) => {
                                    const isSelected = selectedIdSet.has(doc.name);
                                    const badge = getDocumentBadge(doc);
                                    const invoiceNo = getDocInvoiceNumber(doc);
                                    const pageCount = getDocPageCount(doc);
                                    const isDocProcessing = ['Pending', 'Processing', 'Splitting'].includes(doc.ai_status) || loadingDocs.has(doc.name);
                                    const aiStatusLabel = isDocProcessing ? `Processing · ${getDocElapsedTime(doc)}` : (doc.ai_status || 'Pending');
                                    const createdBy = doc.owner || 'System';
                                    return (
                                        <tr
                                            key={doc.name}
                                            className={`group transition-colors ${isSelected ? 'bg-slate-100/80 hover:bg-slate-100' : 'hover:bg-slate-50'
                                                }`}
                                        >
                                            <td className="w-12 px-4 py-3.5 text-center align-middle">
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => toggleSelect(doc.name)}
                                                    aria-label={`Select ${doc.document_name}`}
                                                    className={`w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-slate-300 cursor-pointer accent-primary-600 align-middle transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                                                        }`}
                                                />
                                            </td>
                                            <td className="px-4 py-3.5 align-middle max-w-[260px]">
                                                <div
                                                    className="flex items-center gap-2.5 cursor-pointer"
                                                    onClick={() => openDocument(doc)}
                                                >
                                                    <FileText size={16} className="text-slate-400 shrink-0" />
                                                    <span
                                                        className="text-sm font-semibold text-slate-800 hover:text-primary-600 truncate transition-colors"
                                                        title={doc.document_name}
                                                    >
                                                        {highlightMatch(doc.document_name, docNameHighlightTerm)}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap align-middle">
                                                {invoiceNo !== '—' ? highlightMatch(invoiceNo, searchHighlightTerm) : '—'}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap align-middle tabular-nums">
                                                {formatSize(doc.file_size_mb)}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 font-medium text-center whitespace-nowrap align-middle tabular-nums">
                                                {pageCount}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap align-middle">
                                                {badge ? highlightMatch(formatListLabel(badge), searchHighlightTerm) : '—'}
                                            </td>
                                            <td
                                                className="px-4 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap align-middle"
                                                title={doc.ai_status === 'Failed' && doc.ai_response_log ? formatAiFailureReason(doc.ai_response_log) : undefined}
                                            >
                                                {highlightMatch(aiStatusLabel, searchHighlightTerm)}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap align-middle">
                                                {highlightMatch(createdBy, searchHighlightTerm)}
                                            </td>
                                            <td className="px-4 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap align-middle tabular-nums">
                                                {highlightMatch(formatDateTime(doc.creation), searchHighlightTerm)}
                                            </td>
                                            <td className="px-4 py-3.5 text-right pr-5 whitespace-nowrap align-middle">
                                                {renderDocActions(doc, 'list')}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {renderFooterBar()}

            <ExtractionModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                document={selectedDoc}
                onSaved={() => fetchDocuments(false)}
            />

            <AnimatePresence>
                {showCabinetPicker && (
                    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => {
                                setShowCabinetPicker(false);
                                setPendingUpload(false);
                            }}
                            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 10 }}
                            className="bg-white rounded-3xl w-full max-w-md p-8 shadow-2xl relative z-10"
                        >
                            <h2 className="text-2xl font-bold text-slate-900 mb-2">Select Workspace & Cabinet</h2>
                            <p className="text-slate-500 text-sm mb-6">Choose where this file should be uploaded.</p>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 block">Workspace</label>
                                    <select
                                        value={selectedWorkspaceForUpload}
                                        onChange={(e) => setSelectedWorkspaceForUpload(e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none appearance-none"
                                    >
                                        <option value="" disabled>Select workspace</option>
                                        {(uploadWorkspaceOptions || []).map((ws) => (
                                            <option key={ws.name} value={ws.name}>
                                                {ws.workspace_name || ws.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 block">Cabinet</label>
                                    <select
                                        value={selectedCabinetForUpload}
                                        onChange={(e) => setSelectedCabinetForUpload(e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none appearance-none"
                                    >
                                        <option value="" disabled>Select cabinet</option>
                                        {filteredUploadCabinets.map((cab) => (
                                            <option key={cab.name} value={cab.name}>
                                                {cab.cabinet_name || cab.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="flex gap-3 pt-6">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowCabinetPicker(false);
                                        setPendingUpload(false);
                                    }}
                                    className="flex-1 px-4 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={confirmCabinetAndUpload}
                                    className="flex-1 px-4 py-3 bg-primary-600 text-white rounded-xl font-bold"
                                >
                                    Continue
                                </button>
                            </div>
                            {(uploadWorkspaceOptions || []).length === 0 && (
                                <p className="text-rose-600 text-xs mt-4">No active workspaces available.</p>
                            )}
                            {(uploadWorkspaceOptions || []).length > 0 && filteredUploadCabinets.length === 0 && (
                                <p className="text-rose-600 text-xs mt-4">No cabinets in selected workspace. Please create a cabinet first.</p>
                            )}
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Advanced Filters Modal */}
            <AnimatePresence>
            <CabinetSearchModal
                isOpen={isFilterModalOpen}
                onClose={() => setIsFilterModalOpen(false)}
                cabinets={cabinets}
                initialFilters={{
                    ...advancedFilters,
                    cabinet: advancedFilters.cabinet || (activeCabinetId ? String(activeCabinetId) : ''),
                }}
                onSearch={(nextFilters, cabinetObj) => {
                    const nextWs = cabinetObj?.workspace_id || cabinetObj?.workspace;
                    if (nextWs && String(nextWs) !== String(activeWorkspace || '')) {
                        setActiveWorkspace(nextWs);
                    }
                    if (nextFilters.cabinet && String(nextFilters.cabinet) !== String(activeCabinetId || '')) {
                        setActiveCabinet(nextFilters.cabinet);
                    }
                    setAdvancedFilters(nextFilters);
                    setAppliedFilters(nextFilters);
                    setIsFilterModalOpen(false);
                    saveCurrentViewState({ appliedFilters: nextFilters, scrollTop: 0 });
                }}
            />
            </AnimatePresence>

            {/* AI Log Modal */}
            <AnimatePresence>
                {isLogModalOpen && selectedLogDoc && (() => {
                    let parsedFraud = null;
                    try {
                        if (selectedLogDoc.fraud_data) {
                            parsedFraud = typeof selectedLogDoc.fraud_data === 'string'
                                ? JSON.parse(selectedLogDoc.fraud_data)
                                : selectedLogDoc.fraud_data;
                        }
                    } catch (e) { }

                    const docCabinet = resolveCabinet(selectedLogDoc.cabinet || activeCabinet);
                    const cabHasAgent = checkCabinetHasAgent(docCabinet);

                    const logText = selectedLogDoc.ai_response_log || (!cabHasAgent ? 'Agent not assigned to this cabinet. Please assign an agent to the cabinet.' : '');
                    const isFailed = selectedLogDoc.ai_status === 'Failed' || !cabHasAgent;
                    const fallbackFailureInfo = formatStructuredFailureInfo(
                        !cabHasAgent ? 'Agent not assigned to this cabinet. Please assign an agent to the cabinet.' : (selectedLogDoc.rootCause || logText),
                        parsedFraud,
                        aiLogTrace
                    );
                    const failureInfo = (!cabHasAgent || !selectedLogDoc.failureDetails)
                        ? fallbackFailureInfo
                        : selectedLogDoc.failureDetails;

                    const normalizeForCompare = (val) => String(val || '').replace(/\s+/g, ' ').trim().toLowerCase();
                    const fullExecutionLogText = isFailed ? (selectedLogDoc.fullExecutionLog || '') : logText;

                    const sanitizedSteps = Array.isArray(aiLogTrace?.executionSteps)
                        ? aiLogTrace.executionSteps.map((s, idx) => {
                            const label = s.nodeLabel || s.nodeName || `Step ${idx + 1}`;
                            const status = s.status || 'UNKNOWN';
                            const safeErr = s.error ? sanitizeTechnicalLogForClient(s.error) : '';
                            return `${idx + 1}. ${label} [${status}]${safeErr ? ` -> ${safeErr}` : ''}`;
                        })
                        : [];
                    const sanitizedTimeline = Array.isArray(aiLogTrace?.logTimeline)
                        ? aiLogTrace.logTimeline.map((line) => sanitizeTechnicalLogForClient(line)).filter(Boolean)
                        : [];

                    const executionLogParts = [];
                    if (sanitizedSteps.length > 0) {
                        executionLogParts.push(`Execution Steps:\n  ${sanitizedSteps.join('\n  ')}`);
                    }
                    if (sanitizedTimeline.length > 0) {
                        executionLogParts.push(`Kodivian Agent Logs:\n${sanitizedTimeline.join('\n')}`);
                    }
                    const structuredExecutionLogsText = executionLogParts.join('\n\n');

                    const legacyExecutionLogsMatch = isFailed
                        ? fullExecutionLogText.match(/^(Execution Steps:[\s\S]*?|Kodivian Agent Logs:[\s\S]*?)(?=\n\n(?:Raw Agent Error|Recorded Error Detail):|$)/)
                        : null;
                    const displayExecutionLogsText = structuredExecutionLogsText || (legacyExecutionLogsMatch ? sanitizeTechnicalLogForClient(legacyExecutionLogsMatch[1]) : '');

                    const recordedDetailMatch = isFailed
                        ? fullExecutionLogText.match(/(?:Raw Agent Error|Recorded Error Detail):\n([\s\S]+)$/)
                        : null;
                    const candidateRawError = sanitizeTechnicalLogForClient(
                        aiLogTrace?.rawError || (recordedDetailMatch ? recordedDetailMatch[1] : '')
                    );
                    const sanitizedRawErrorText = (
                        candidateRawError &&
                        normalizeForCompare(candidateRawError) !== normalizeForCompare(failureInfo.summary) &&
                        normalizeForCompare(candidateRawError) !== normalizeForCompare(selectedLogDoc.rootCause)
                    ) ? candidateRawError : '';

                    const hasAgentTraceGroup = Boolean(aiLogTrace?.agentflowId || aiLogTrace?.chatflowId || aiLogTrace?.nodeLabel || aiLogTrace?.nodeName);
                    const hasModelInfoGroup = Boolean(aiLogTrace?.model || aiLogTrace?.provider);
                    const hasExecutionInfoGroup = Boolean(aiLogTrace?.executionId);
                    const hasExecutionLogsGroup = Boolean(displayExecutionLogsText);
                    const hasRawErrorGroup = Boolean(sanitizedRawErrorText);
                    const hasTechnicalDetails = isFailed && (
                        hasAgentTraceGroup ||
                        hasModelInfoGroup ||
                        hasExecutionInfoGroup ||
                        hasExecutionLogsGroup ||
                        hasRawErrorGroup
                    );

                    const showCompletedLog = !isFailed && Boolean(fullExecutionLogText);

                    return (
                        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={() => setIsLogModalOpen(false)}
                                className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                            />
                            <motion.div
                                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                                className="bg-slate-900 rounded-2xl w-full max-w-4xl shadow-2xl relative z-10 flex flex-col overflow-hidden max-h-[85vh] border border-slate-700"
                            >
                                <div className="bg-slate-800 px-6 py-4 flex items-center justify-between text-white border-b border-slate-700">
                                    <div className="flex items-center gap-3">
                                        <Terminal size={20} className={isFailed ? "text-red-400" : "text-emerald-400"} />
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h2 className="text-base font-bold text-white">AI Log: {selectedLogDoc.document_name}</h2>
                                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${isFailed ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                                    }`}>
                                                    {isFailed ? 'Failed' : (selectedLogDoc.ai_status || 'Pending')}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-slate-400">Document ID: #{selectedLogDoc.name}</p>
                                        </div>
                                    </div>
                                    <button onClick={() => setIsLogModalOpen(false)} className="text-slate-400 hover:text-white transition-colors bg-slate-700 hover:bg-rose-600 rounded-lg p-1.5">
                                        <X size={18} />
                                    </button>
                                </div>

                                <div className="p-6 overflow-y-auto w-full font-mono text-sm leading-relaxed bg-slate-950 text-slate-200 selection:bg-indigo-500/30 space-y-4">
                                    {/* Concise Error Banner */}
                                    {isFailed && (
                                        <>
                                            <div className="bg-red-950/80 border border-red-800/80 rounded-xl p-4 text-red-200 flex items-start gap-3 font-sans">
                                                <AlertCircle size={20} className="text-red-400 flex-shrink-0 mt-0.5" />
                                                <div className="space-y-1 flex-1 min-w-0">
                                                    <h4 className="font-black text-xs uppercase tracking-widest text-red-300">
                                                        {parsedFraud?.stage_results?.tamper_analysis?.findings?.length > 0 ? 'Extraction Blocked' : failureInfo.title}
                                                    </h4>
                                                    <p className="text-xs font-semibold text-white leading-relaxed">
                                                        {failureInfo.summary}
                                                    </p>
                                                    {aiLogLoading && (
                                                        <p className="text-[11px] text-red-200/80 flex items-center gap-1.5 pt-1">
                                                            <RefreshCw size={12} className="animate-spin" />
                                                            Checking Kodivian agent logs...
                                                        </p>
                                                    )}
                                                    {parsedFraud?.stage_results?.tamper_analysis?.findings?.length > 0 && (
                                                        <div className="pt-2 border-t border-red-800/50 mt-2 space-y-1">
                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-red-300">Security Findings:</span>
                                                            <ul className="list-disc list-inside text-xs text-red-200 space-y-1 pl-1">
                                                                {parsedFraud.stage_results.tamper_analysis.findings.map((f, idx) => (
                                                                    <li key={idx} className="font-semibold">{f}</li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {failureInfo.errorDetails?.length > 0 && (
                                                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-1.5 font-sans">
                                                    <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                                                        Error Details
                                                    </span>
                                                    <div className="space-y-1 font-mono text-xs text-slate-200">
                                                        {failureInfo.errorDetails.map((line, idx) => (
                                                            <div key={idx} className="break-words">{line}</div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {failureInfo.suggestedActions?.length > 0 && (
                                                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-2 font-sans">
                                                    <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                                                        Suggested Actions
                                                    </span>
                                                    <ol className="list-decimal list-inside space-y-1 text-xs text-slate-200">
                                                        {failureInfo.suggestedActions.map((step, idx) => (
                                                            <li key={idx}>{step}</li>
                                                        ))}
                                                    </ol>
                                                </div>
                                            )}

                                            {hasTechnicalDetails && (
                                                <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-900/60 font-sans">
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowTechnicalDetails((prev) => !prev)}
                                                        className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
                                                    >
                                                        <span className="flex items-center gap-2">
                                                            {showTechnicalDetails ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                                            {showTechnicalDetails ? 'Hide Technical Details' : 'View Technical Details'}
                                                        </span>
                                                        <span className="text-[10px] text-slate-500 uppercase tracking-wider">Execution Trace</span>
                                                    </button>

                                                    {showTechnicalDetails && (
                                                        <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-3">
                                                            {(hasAgentTraceGroup || hasModelInfoGroup || hasExecutionInfoGroup) && (
                                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                                    {hasAgentTraceGroup && (
                                                                        <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800 space-y-1 text-xs">
                                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 block">Agent Trace</span>
                                                                            {aiLogTrace.agentflowId && (
                                                                                <div><span className="text-slate-400">Workflow:</span> <span className="text-slate-200 font-mono break-all">{aiLogTrace.agentflowId}</span></div>
                                                                            )}
                                                                            {aiLogTrace.chatflowId && (
                                                                                <div><span className="text-slate-400">Agent:</span> <span className="text-slate-200 font-mono break-all">{aiLogTrace.chatflowId}</span></div>
                                                                            )}
                                                                            {(aiLogTrace.nodeLabel || aiLogTrace.nodeName) && (
                                                                                <div><span className="text-slate-400">Node:</span> <span className="text-slate-200 font-mono break-all">{aiLogTrace.nodeLabel || aiLogTrace.nodeName}</span></div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                    {hasModelInfoGroup && (
                                                                        <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800 space-y-1 text-xs">
                                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">Model Information</span>
                                                                            {aiLogTrace.model && (
                                                                                <div><span className="text-slate-400">Model:</span> <span className="text-amber-300 font-mono break-all">{aiLogTrace.model}</span></div>
                                                                            )}
                                                                            {aiLogTrace.provider && (
                                                                                <div><span className="text-slate-400">Provider:</span> <span className="text-slate-200 font-mono break-all">{aiLogTrace.provider}</span></div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                    {hasExecutionInfoGroup && (
                                                                        <div className="bg-slate-950/70 p-3 rounded-lg border border-slate-800 space-y-1 text-xs">
                                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block">Execution Information</span>
                                                                            <div><span className="text-slate-400">Execution ID:</span> <span className="text-slate-200 font-mono break-all">{aiLogTrace.executionId}</span></div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                            {hasExecutionLogsGroup && (
                                                                <div className="space-y-1.5">
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Execution Logs</span>
                                                                    <pre className="whitespace-pre-wrap break-words bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs text-slate-300 font-mono">{displayExecutionLogsText}</pre>
                                                                </div>
                                                            )}
                                                            {hasRawErrorGroup && (
                                                                <div className="space-y-1.5">
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300 block">Sanitized Raw Error</span>
                                                                    <pre className="whitespace-pre-wrap break-words bg-slate-950 p-3 rounded-lg border border-slate-800 text-[11px] text-rose-200 font-mono">{sanitizedRawErrorText}</pre>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}

                                    {!isFailed && (
                                        showCompletedLog ? (
                                            <div className="space-y-2 font-sans">
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Full Execution Log:</span>
                                                <pre className="whitespace-pre-wrap break-words bg-slate-900/90 p-4 rounded-xl border border-slate-800 text-xs text-slate-300 font-mono">{fullExecutionLogText}</pre>
                                            </div>
                                        ) : (
                                            <div className="text-slate-500 italic text-center py-10 font-sans">No AI response log recorded for this document yet.</div>
                                        )
                                    )}
                                </div>
                            </motion.div>
                        </div>
                    );
                })()}
            </AnimatePresence>

            {/* Cabinet Workflows Modal */}
            {typeof document !== 'undefined' && createPortal(
                <AnimatePresence>
                    {showWorkflowModal && isAdmin && activeCabinetId && (
                        <div
                            className="fixed inset-y-0 right-0 z-[120] flex flex-col bg-slate-50 overflow-hidden shadow-2xl border-l border-slate-200 transition-[left] duration-300 ease-out"
                            style={{ left: 'var(--sidebar-width, 72px)' }}
                        >
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="w-full h-full flex flex-col overflow-hidden bg-slate-50"
                            >
                                <CabinetWorkflows
                                    cabinetId={activeCabinetId}
                                    cabinetName={activeCabinetName}
                                    onClose={() => setShowWorkflowModal(false)}
                                />
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <AnimatePresence>
                {toast && (
                    <motion.div
                        key={toast.expiresAt || toast.msg}
                        initial={{ opacity: 0, y: 14, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.98 }}
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                        className={`fixed bottom-16 right-6 z-50 min-w-[290px] max-w-[420px] rounded-xl shadow-2xl overflow-hidden backdrop-blur-md border ${
                            toast.type === 'error'
                                ? 'bg-rose-600/95 border-rose-500 text-white'
                                : 'bg-slate-900/95 border-slate-700/80 text-white'
                        }`}
                    >
                        <div className="flex items-center gap-3 px-3.5 py-2.5">
                            <span
                                className={`p-1.5 rounded-lg shrink-0 ${
                                    toast.type === 'error'
                                        ? 'bg-white/15 text-white'
                                        : 'bg-emerald-500/15 text-emerald-400'
                                }`}
                            >
                                {toast.type === 'error' ? <XCircle size={15} /> : <CheckCircle2 size={15} />}
                            </span>
                            <span className="text-[13px] font-medium text-slate-100 flex-1 leading-snug">
                                {toast.msg}
                            </span>
                            {toast.undoIds && toast.undoIds.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => handleUndoTrash(toast.undoIds)}
                                    disabled={toast.undoLoading}
                                    className="px-2.5 py-1 rounded-lg bg-white text-slate-900 hover:bg-slate-100 font-semibold text-xs shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                                >
                                    {toast.undoLoading ? (
                                        <RefreshCw size={12} className="animate-spin" />
                                    ) : (
                                        <RotateCcw size={12} />
                                    )}
                                    Undo
                                </button>
                            )}
                            <span className={`h-4 w-px shrink-0 ${toast.type === 'error' ? 'bg-rose-400/50' : 'bg-slate-700/80'}`} />
                            <button
                                type="button"
                                onClick={dismissToast}
                                aria-label="Dismiss"
                                className="p-1 -mr-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                            >
                                <X size={14} />
                            </button>
                        </div>
                        {toast.undoIds && toast.undoIds.length > 0 && !toast.undoLoading && (
                            <motion.div
                                initial={{ scaleX: 1 }}
                                animate={{ scaleX: 0 }}
                                transition={{ duration: TRASH_UNDO_DURATION_MS / 1000, ease: 'linear' }}
                                style={{ transformOrigin: 'left' }}
                                className="h-0.5 w-full bg-emerald-400/85"
                            />
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Documents;
