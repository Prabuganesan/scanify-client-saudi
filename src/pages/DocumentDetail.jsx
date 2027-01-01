import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CalendarDays, Check, CheckCircle2, ChevronRight, ChevronLeft, ChevronDown, Clock, FolderTree, Maximize, MoveHorizontal, MoveVertical, Download, Edit, Eye, EyeOff, FileText, FileSpreadsheet, FileCode, FileCheck2, History, Layers, Lock, Loader2, RotateCw, Save, ShieldAlert, Trash2, Upload, User, Workflow, X, XCircle, ZoomIn, ZoomOut } from 'lucide-react';
import { motion } from 'framer-motion';
import * as XLSX from 'xlsx';
import APIbridge from '../services/APIbridge';
import DocumentPreview from '../components/documents/DocumentPreview';
import TemplatePreview from '../components/documents/TemplatePreview';
import DocumentToolbar from '../components/documents/DocumentToolbar';
import AnnotationLayer from '../components/documents/AnnotationLayer';
import SignaturePad from '../components/documents/SignaturePad';
import WatermarkSidebar from '../components/documents/WatermarkSidebar';
import { useApp } from '../context/AppContext';
import { getTemplate } from '../documentTemplates';
import DocumentHistoryTimeline from '../components/documents/DocumentHistoryTimeline';
import DocumentReportModal from '../components/documents/DocumentReportModal';
import EnhancedExtractionReview, { removeLineItemFromFields, restoreLineItemToFields } from '../components/documents/EnhancedExtractionReview';
import SapSalesOrderModal from '../components/documents/SapSalesOrderModal';
import { getFieldMetadata } from '../utils/metadataResolver';
import { resolveFileFormat, getCleanExtension } from '../utils/fileFormatResolver';
import { isFileAllowedInCabinet } from '../utils/allowedDocumentTypes';
import IrctcExtractionReview from '../components/documents/IrctcExtractionReview';
import IrctcDocumentSummary from '../components/documents/IrctcDocumentSummary';
import KpManishExtractionReview from '../components/documents/KpManishExtractionReview';
import KpManishDocumentSummary from '../components/documents/KpManishDocumentSummary';
import ErrorBoundary from '../components/ErrorBoundary';
import { UIComponentRegistry, getCabinetConfig } from '../config/cabinetConfigRegistry';
import ShareDocumentModal from '../components/documents/ShareDocumentModal';
import Tooltip from '../components/common/Tooltip';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { flattenPdfAnnotations, flattenImageAnnotations } from '../utils/pdfFlattener';
import { formatDateTime } from '../utils/dateUtils';
import { formatAiFailureReason } from '../utils/aiErrorFormatter';
import { savePendingTrashUndo } from '../utils/trashUndo';

const workflowSteps = ['Uploaded', 'Extracted'];

function matchGroup(key, keys) {
  return keys.some(k => key?.toLowerCase().includes(k));
}

export default function DocumentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const location = useLocation();
  const fromWorkspace = location.state?.fromWorkspace;
  const { workspaces, cabinets, activeCabinet, setActiveCabinet, activeCabinetPermissions, user } = useApp();

  const [doc, setDoc] = useState(null);
  const [extraction, setExtraction] = useState(null);  // {fields, confidence, result_name, source}
  const [editFields, setEditFields] = useState([]);    // flat editable field list
  const [originalEditFields, setOriginalEditFields] = useState([]);
  const [deletedOriginalLineIndices, setDeletedOriginalLineIndices] = useState([]);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [aiTriggering, setAiTriggering] = useState(false);
  const [isWorkflowTriggered, setIsWorkflowTriggered] = useState(false);
  const [error, setError] = useState('');
  const [newTag, setNewTag] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [showTemplatePreview, setShowTemplatePreview] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [continuousScroll, setContinuousScroll] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyModalMode, setHistoryModalMode] = useState('audit');
  const [showReportModal, setShowReportModal] = useState(false);
  const [showSapModal, setShowSapModal] = useState(false);
  const [enabledIntegrations, setEnabledIntegrations] = useState([]);
  const [processingState, setProcessingState] = useState({
    active: false,
    upload: 'idle', // idle, running, done, error
    extraction: 'idle', // idle, running, done, error
    message: ''
  });
  const [showShareModal, setShowShareModal] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const [localCabinet, setLocalCabinet] = useState(null);
  const [localAgent, setLocalAgent] = useState(null);
  const [cabinetSchema, setCabinetSchema] = useState(null); // field_definitions from the linked document schema
  const [cabinetFeatureFlags, setCabinetFeatureFlags] = useState(null);
  const [previewTab, setPreviewTab] = useState('file');
  const [wfContext, setWfContext] = useState(null);
  const [workflowModal, setWorkflowModal] = useState({ isOpen: false, action: null });
  const [workflowComment, setWorkflowComment] = useState("");

  // QC Workflow States
  const [showQCPopup, setShowQCPopup] = useState(false);
  const [qcHasChanges, setQcHasChanges] = useState(false);
  const [qcSaving, setQcSaving] = useState(false);
  const [isQCDone, setIsQCDone] = useState(false); // Can be driven by doc.tags or status later
  const [erpPostingStatus, setErpPostingStatus] = useState('idle'); // idle, posting, posted, error
  const [alertModal, setAlertModal] = useState({ isOpen: false, title: '', message: '' });

  const [toast, setToast] = useState(null);
  const [permissionDialog, setPermissionDialog] = useState(null);
  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    window.showSignatureToast = showToast;
    return () => { delete window.showSignatureToast; };
  }, [showToast]);

  const loadWorkflowContext = useCallback(async () => {
    try {
      const res = await APIbridge.client.get(`/org/workflows/doc/${id}`);
      if (res.data) {
        setWfContext(res.data);
      } else {
        setWfContext(null);
      }
    } catch (e) {
      console.error('Failed to load document workflow run context', e);
    }
  }, [id]);

  const [bookmarks, setBookmarks] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('scanify_bookmarks')) || [];
    } catch (e) {
      return [];
    }
  });

  const handleBookmarkToggle = () => {
    if (!doc?.name) return;
    setBookmarks(prev => {
      const next = prev.includes(doc.name) ? prev.filter(b => b !== doc.name) : [...prev, doc.name];
      localStorage.setItem('scanify_bookmarks', JSON.stringify(next));

      const desc = next.includes(doc.name) ? 'Added Bookmark' : 'Removed Bookmark';
      APIbridge.logDocumentAnnotation(id, { actionDescription: desc, annotationType: 'bookmark' });

      return next;
    });
  };

  const handleRotate = () => {
    setRotation(r => r + 90);
    APIbridge.logDocumentAnnotation(id, { actionDescription: 'Rotated Document', annotationType: 'page' });
  };

  // Annotation States
  const [activeTool, setActiveTool] = useState(null);
  const [isSignatureMode, setIsSignatureMode] = useState(false);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [editingSignatureId, setEditingSignatureId] = useState(null);
  const [replacingSignatureId, setReplacingSignatureId] = useState(null);

  // Highlight States
  const [highlightColor, setHighlightColor] = useState('#facc15');
  const [highlightThickness, setHighlightThickness] = useState(10);
  const [isTextOnlyHighlight, setIsTextOnlyHighlight] = useState(false);
  const [isEraserActive, setIsEraserActive] = useState(false);
  const [showWatermarkModal, setShowWatermarkModal] = useState(false);
  const [editingWatermarkId, setEditingWatermarkId] = useState(null);
  const [watermarkBackup, setWatermarkBackup] = useState(null);
  const [annotations, setAnnotations] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isDocumentRendered, setIsDocumentRendered] = useState(false);
  const [isExportingDownload, setIsExportingDownload] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [showDeleteDocConfirm, setShowDeleteDocConfirm] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const handleDeleteDocument = async () => {
    setShowDeleteDocConfirm(false);
    setDeletingDoc(true);
    try {
      const res = await APIbridge.callMethod('dashboard.moveDocumentToTrash', { name: id });
      if (res?.heldForApproval) {
        showToast(res.message || 'Move to trash is held for approval by assigned reviewers.', 'info');
        await loadData();
        await loadWorkflowContext();
        return;
      }
      const trashedUndo = savePendingTrashUndo([id], '1 document moved to trash.');
      navigate('/documents', {
        state: {
          fromWorkspace,
          trashedUndo,
        },
      });
    } catch (err) {
      console.error('Failed to move document to trash', err);
      setPermissionDialog({
        title: 'Delete Restricted',
        message: err.response?.data?.message || err?.message || 'Failed to move document to trash',
      });
    } finally {
      setDeletingDoc(false);
    }
  };

  const handleDownloadDocument = async () => {
    if (!doc?.name) return;
    if (!canDownload) {
      setPermissionDialog({
        title: 'Download Restricted',
        message: 'You do not have permission to download documents from this cabinet.',
      });
      return;
    }
    setIsExportingDownload(true);
    try {
      const origFileName = doc.document_name || doc.name || 'document';
      const ext = origFileName.toLowerCase().substring(origFileName.lastIndexOf('.'));

      const downloadUrl = `/api/documents/${doc.name}/download`;
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.message || 'Failed to download document');
      }
      const fileArrayBuffer = await response.arrayBuffer();

      const activeAnns = (annotations || []).filter(a => a.id !== 'draft-watermark');

      // If no active annotations, ALWAYS download exact original file format (.docx, .xlsx, .png, .pdf)
      if (activeAnns.length === 0) {
        const blob = new Blob([fileArrayBuffer]);
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = origFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
        setDownloadSuccess(true);
        setTimeout(() => setDownloadSuccess(false), 2500);
        return;
      }

      // If active annotations exist:
      const isImage = ['.png', '.jpg', '.jpeg', '.webp'].some(e => ext.endsWith(e));
      const isPdf = ext.endsWith('.pdf');

      if (isPdf) {
        // PDF: Export as .pdf with flattened annotations
        const flattenedPdfBytes = await flattenPdfAnnotations(fileArrayBuffer, annotations, origFileName);
        const blob = new Blob([flattenedPdfBytes], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = origFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      } else if (isImage) {
        // Image: Export as .png / .jpg in original image format with flattened annotations
        const imageBlob = await flattenImageAnnotations(fileArrayBuffer, annotations, ext);
        const blobUrl = URL.createObjectURL(imageBlob || new Blob([fileArrayBuffer]));
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = origFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      } else {
        // For Word (.docx), Excel (.xlsx), etc., download in original format
        const blob = new Blob([fileArrayBuffer]);
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = origFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      }
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to export document:', err);
      setPermissionDialog({
        title: 'Download Restricted',
        message: err?.message || 'Failed to download document',
      });
    } finally {
      setIsExportingDownload(false);
    }
  };

  const handleAddAnnotation = (ann) => {
    setAnnotations(prev => {
      const next = [...prev, ann];
      if (doc?.name) localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
      return next;
    });
    let desc = `Added ${ann.type.charAt(0).toUpperCase() + ann.type.slice(1)}`;
    if (ann.type === 'text') desc = 'Added Text Annotation';
    else if (ann.type === 'highlight_rect' || ann.type === 'highlight_stroke') desc = 'Added Highlight';

    APIbridge.logDocumentAnnotation(id, {
      actionDescription: desc,
      annotationType: ann.type,
      details: JSON.stringify({
        action: 'add',
        type: ann.type,
        page: ann.page,
        x: ann.x,
        y: ann.y,
        width: ann.width,
        height: ann.height,
        meta: ann.meta
      })
    });
  };

  const handleUpdateAnnotation = (annId, data) => {
    let shouldCommit = data.skipSave !== true;

    setAnnotations(prev => {
      const next = prev.map(a => a.id === annId ? { ...a, ...data } : a);
      if (shouldCommit && doc?.name) {
        localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
      }
      return next;
    });

    if (!shouldCommit) return;

    if (data.needsSaveCommit) {
      setIsSignatureMode(false);
      setActiveTool(null);
    }

    const existing = annotations.find(a => a.id === annId);
    if (existing && existing.id !== 'draft-watermark') {
      let desc = '';
      if (data.x !== undefined && data.y !== undefined && (data.x !== existing.x || data.y !== existing.y)) {
        desc = `Moved ${existing.type.charAt(0).toUpperCase() + existing.type.slice(1)}`;
        if (existing.type === 'text') desc = 'Moved Text Annotation';
      } else if (data.width !== undefined && data.height !== undefined && (data.width !== existing.width || data.height !== existing.height)) {
        desc = `Resized ${existing.type.charAt(0).toUpperCase() + existing.type.slice(1)}`;
      } else if (data.color && data.color !== existing.color) {
        desc = `Changed ${existing.type.charAt(0).toUpperCase() + existing.type.slice(1)} Color`;
        if (existing.type.includes('highlight')) desc = 'Changed Highlight Color';
      } else if (data.fontSize && data.fontSize !== existing.fontSize) {
        desc = 'Changed Font Size';
      } else if (data.fontFamily && data.fontFamily !== existing.fontFamily) {
        desc = 'Changed Font';
      } else if (data.text !== undefined && data.text !== existing.text) {
        desc = 'Edited Text Annotation';
      } else if (data.opacity !== undefined && data.opacity !== existing.opacity) {
        desc = 'Changed Opacity';
      }
      if (desc) {
        let action = 'update';
        if (desc.startsWith('Moved')) action = 'move';
        else if (desc.startsWith('Resized')) action = 'resize';

        APIbridge.logDocumentAnnotation(id, {
          actionDescription: desc,
          annotationType: existing.type,
          details: JSON.stringify({
            action: action,
            type: existing.type,
            page: existing.page,
            old_x: existing.x, old_y: existing.y, new_x: data.x ?? existing.x, new_y: data.y ?? existing.y,
            old_width: existing.width, old_height: existing.height, new_width: data.width ?? existing.width, new_height: data.height ?? existing.height,
            colorChange: (desc.includes('Color') && data.color) ? `${existing.color} → ${data.color}` : '',
            meta: existing.meta
          })
        });
      }
    }
  };

  const handleDeleteAnnotation = (annId, options = {}) => {
    if (showWatermarkModal && editingWatermarkId === annId) {
      setShowWatermarkModal(false);
      setEditingWatermarkId(null);
      setWatermarkBackup(null);
      setActiveTool(null);
    }
    const existing = annotations.find(a => a.id === annId);
    setAnnotations(prev => {
      const next = prev.filter(a => a.id !== annId);
      if (doc?.name) localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
      return next;
    });
    if (existing && existing.id !== 'draft-watermark') {
      let desc = `Deleted ${existing.type.charAt(0).toUpperCase() + existing.type.slice(1)}`;
      if (existing.type === 'text') desc = 'Deleted Text Annotation';
      else if (existing.type === 'highlight_rect' || existing.type === 'highlight_stroke') desc = 'Deleted Highlight';
      APIbridge.logDocumentAnnotation(id, { actionDescription: desc, annotationType: existing.type });
    }
    if (options.showToast) {
      showToast('Signature removed successfully.', 'success');
    }
  };

  const handleToolSelect = (tool) => {
    if (tool === 'signature') {
      if (activeTool === 'signature') {
        setActiveTool(null);
        return;
      }
      setActiveTool(tool);
      setShowSignaturePad(true);
    } else if (tool === 'watermark') {
      if (showWatermarkModal) {
        if (editingWatermarkId === 'draft-watermark') {
          setAnnotations(prev => prev.filter(a => a.id !== 'draft-watermark'));
          APIbridge.logDocumentAnnotation(id, { actionDescription: 'Cancelled Annotation Changes', annotationType: 'watermark' });
        } else if (watermarkBackup) {
          setAnnotations(prev => prev.map(a => a.id === editingWatermarkId ? watermarkBackup : a));
          APIbridge.logDocumentAnnotation(id, { actionDescription: 'Cancelled Annotation Changes', annotationType: 'watermark' });
        }
        setShowWatermarkModal(false);
        setEditingWatermarkId(null);
        setWatermarkBackup(null);
        setActiveTool(null);
        return;
      }

      const existing = annotations.find(a => a.type === 'watermark' && a.id !== 'draft-watermark');
      if (existing) {
        setEditingWatermarkId(existing.id);
        setWatermarkBackup(existing);
      } else {
        setEditingWatermarkId('draft-watermark');
        setWatermarkBackup(null);
      }
      setShowWatermarkModal(true);
      setActiveTool('watermark');
    } else {
      setActiveTool(activeTool === tool ? null : tool);
    }
  };

  const handleSaveSignature = (sigData, meta) => {
    if (replacingSignatureId) {
      handleUpdateAnnotation(replacingSignatureId, { content: sigData, meta: meta, skipSave: true });
      setReplacingSignatureId(null);
    } else if (editingSignatureId) {
      handleUpdateAnnotation(editingSignatureId, { content: sigData, meta: meta });
      setEditingSignatureId(null);
    } else {
      const baseW = 800;
      const baseH = 1050;
      handleAddAnnotation({
        id: Date.now(),
        type: 'signature',
        content: sigData,
        x: 100,
        y: 100,
        width: 150,
        height: 75,
        normX: 100 / baseW,
        normY: 100 / baseH,
        normW: 150 / baseW,
        normH: 75 / baseH,
        containerWidth: baseW,
        containerHeight: baseH,
        page: currentPage,
        timestamp: new Date().toISOString(),
        meta: meta,
        isNew: true
      });
    }
    setShowSignaturePad(false);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setIsDocumentRendered(false);
    setError('');
    setPreviewTab('file');
    try {
      const [documentData, extractionData, versionList, activeIntegrations] = await Promise.all([
        APIbridge.getDoc('Scanify Document', id),
        APIbridge.callMethod('documents.getExtractionData', { document_id: id }),
        APIbridge.callMethod('documents.getDocumentVersions', { document_id: id }),
        APIbridge.callMethod('org.getEnabledIntegrations').catch(() => [])
      ]);

      setDoc(documentData);
      const statusLower = String(documentData?.workflow_status || '').toLowerCase();
      const erpPostedLower = String(documentData?.erp_posted_status || '').toLowerCase();
      const qcCompletedStatuses = [
        'qc completed',
        'completed',
        'approval completed',
        'erp pending',
        'erp pushed',
        'pushed to erp',
        'erp push failed',
      ];
      setIsQCDone(qcCompletedStatuses.includes(statusLower) || erpPostedLower === 'posted');
      if (erpPostedLower === 'posted' || statusLower === 'pushed to erp' || statusLower === 'erp pushed') {
        setErpPostingStatus('posted');
      } else if (statusLower === 'erp push failed') {
        setErpPostingStatus('error');
      } else {
        setErpPostingStatus('idle');
      }

      if (documentData?.cabinet) {
        APIbridge.getDoc('Scanify Cabinet', documentData.cabinet)
          .then(async cab => {
            setLocalCabinet(cab);

            // Fetch the document schema linked to this cabinet (for schema-driven UI)
            try {
              const cabinetId = cab.name || cab.id;
              const schemaRes = await APIbridge.client.get(`/schemas/cabinet/${cabinetId}`);
              if (schemaRes.status === 200) {
                const schemaData = schemaRes.data;
                // field_definitions is the schema sections/fields definition
                const defs = schemaData?.field_definitions || schemaData?.fieldDefinitions || null;
                setCabinetSchema(defs);
                setCabinetFeatureFlags(schemaData?.feature_flags || null);
              }
            } catch (err) {
              console.warn('No schema found for cabinet, using generic UI', err);
              setCabinetSchema(null);
              setCabinetFeatureFlags(null);
            }

            if (cab.ai_agent_service) {
              APIbridge.client.get('/org/ai-services')
                .then(res => {
                  const services = res.data?.services || [];
                  const agent = services.find(s => String(s.name) === String(cab.ai_agent_service) || String(s.id) === String(cab.ai_agent_service));
                  if (agent) setLocalAgent(agent);
                })
                .catch(err => console.error('Failed to load agent', err));
            }
          })
          .catch(err => console.error('Failed to load cabinet', err));
      }
      const exData = extractionData?.message || extractionData;
      if (exData && exData.fields) {
        setExtraction(exData);
        const nextFields = exData.fields.map(f => ({ ...f }));
        setEditFields(nextFields);
        setOriginalEditFields(nextFields.map(f => ({ ...f })));
        setDeletedOriginalLineIndices([]);
      }
      setVersions(Array.isArray(versionList) ? versionList : (Array.isArray(versionList?.message) ? versionList.message : []));
      setEnabledIntegrations(activeIntegrations || []);

      if (documentData && documentData.name) {
        try {
          const storedAnns = localStorage.getItem(`scanify_annotations_${documentData.name}`);
          if (storedAnns) {
            setAnnotations(JSON.parse(storedAnns));
          } else {
            setAnnotations([]);
          }
        } catch (e) {
          console.error('Failed to load annotations from local storage', e);
        }
      }
    } catch (e) {
      console.error('Failed to load document detail', e);
      setError('Failed to load document details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      loadData();
      loadWorkflowContext();
    }
  }, [id, loadData, loadWorkflowContext]);

  useEffect(() => {
    if (doc && doc.name) {
      try {
        const stored = JSON.parse(localStorage.getItem('scanify_recently_viewed')) || [];
        const updated = [
          { id: doc.name, name: doc.document_name, viewedAt: new Date().toISOString() },
          ...stored.filter(r => r.id !== doc.name)
        ].slice(0, 10);
        localStorage.setItem('scanify_recently_viewed', JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to update scanify_recently_viewed', e);
      }
    }
  }, [doc]);

  // Auto-poll status when processing in background
  useEffect(() => {
    let intervalId;
    if (doc?.ai_status === 'Processing' || doc?.ai_status === 'Pending' || doc?.ai_status === 'Splitting') {
      intervalId = setInterval(() => {
        loadData();
        loadWorkflowContext(); // Also refresh workflow context so approval buttons appear immediately after extraction
      }, 3000);
    } else if (doc?.ai_status === 'Completed' || doc?.matching_status) {
      try { window.dispatchEvent(new CustomEvent('scanify_notifications_updated')); } catch (e) { }
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [doc?.ai_status, doc?.matching_status, loadData, loadWorkflowContext]);


  useEffect(() => {
    // Lock parent main container's scroll while on this page
    const main = document.querySelector('.scanify-content');
    if (main) {
      const originalOverflow = main.style.overflow;
      main.style.overflow = 'hidden';
      return () => { main.style.overflow = originalOverflow; };
    }
  }, []);

  useEffect(() => {
    setIsWorkflowTriggered(false);
  }, [id]);

  const cabinetHasWorkflow = useMemo(() => !!wfContext?.cabinetHasWorkflow, [wfContext]);
  const isUploadedBeforeWorkflow = useMemo(() => {
    if (wfContext?.isUploadedBeforeWorkflow !== undefined) {
      return !!wfContext.isUploadedBeforeWorkflow;
    }
    return true;
  }, [wfContext]);
  const hasRunningWorkflow = useMemo(() => !!wfContext?.activeRun && wfContext?.activeRun?.run_status === 'Running', [wfContext]);
  const hasEverHadWorkflow = useMemo(() => {
    if (isWorkflowTriggered) return true;
    return !!wfContext?.activeRun || !!wfContext?.hasRunForActiveWorkflow || (Array.isArray(wfContext?.allRuns) && wfContext.allRuns.length > 0);
  }, [wfContext, isWorkflowTriggered]);
  const hasWorkflow = cabinetHasWorkflow && hasRunningWorkflow;

  const hasApprovedCurrentStep = useMemo(() => {
    if (!hasWorkflow || (!user?.email && !user?.username) || !wfContext?.activeRun) return false;
    const emailLower = user.email?.toLowerCase() || '';
    const usernameLower = user.username?.toLowerCase() || '';
    const currentStepNum = Number(wfContext.activeRun.current_step);

    if (Array.isArray(wfContext?.tasks) && wfContext.tasks.length > 0) {
      return wfContext.tasks.some(t =>
        t && Number(t.step_number) === currentStepNum &&
        String(t.status).toLowerCase() === 'approved' &&
        (
          (t.approver_email && t.approver_email.toLowerCase() === emailLower) ||
          (t.approver_email && t.approver_email.toLowerCase() === usernameLower)
        )
      );
    }
    return false;
  }, [hasWorkflow, user?.email, user?.username, wfContext]);

  const hasRejectedCurrentStep = useMemo(() => {
    if (!hasWorkflow || (!user?.email && !user?.username) || !wfContext?.activeRun) return false;
    const emailLower = user.email?.toLowerCase() || '';
    const usernameLower = user.username?.toLowerCase() || '';
    const currentStepNum = Number(wfContext.activeRun.current_step);

    if (Array.isArray(wfContext?.tasks) && wfContext.tasks.length > 0) {
      return wfContext.tasks.some(t =>
        t && Number(t.step_number) === currentStepNum &&
        String(t.status).toLowerCase() === 'rejected' &&
        (
          (t.approver_email && t.approver_email.toLowerCase() === emailLower) ||
          (t.approver_email && t.approver_email.toLowerCase() === usernameLower)
        )
      );
    }
    return false;
  }, [hasWorkflow, user?.email, user?.username, wfContext]);

  const isCurrentApprover = useMemo(() => {
    if (!hasWorkflow || (!user?.email && !user?.username) || !wfContext?.activeRun) return false;
    if (hasApprovedCurrentStep || hasRejectedCurrentStep) return false;
    const emailLower = user.email?.toLowerCase() || '';
    const usernameLower = user.username?.toLowerCase() || '';
    const currentStepNum = Number(wfContext.activeRun.current_step);

    // 1. Check generated tasks first
    if (Array.isArray(wfContext?.tasks) && wfContext.tasks.length > 0) {
      const hasStepTasks = wfContext.tasks.some(t => t && Number(t.step_number) === currentStepNum);
      if (hasStepTasks) {
        return wfContext.tasks.some(t =>
          t && Number(t.step_number) === currentStepNum &&
          String(t.status).toLowerCase() === 'pending' &&
          (
            (t.approver_email && t.approver_email.toLowerCase() === emailLower) ||
            (t.approver_email && t.approver_email.toLowerCase() === usernameLower)
          )
        );
      }
    }

    // 2. Check steps_snapshot fallback only if tasks haven't been generated
    if (wfContext?.activeRun?.steps_snapshot) {
      let steps = [];
      try {
        const raw = typeof wfContext.activeRun.steps_snapshot === 'string'
          ? JSON.parse(wfContext.activeRun.steps_snapshot)
          : wfContext.activeRun.steps_snapshot;
        if (Array.isArray(raw)) steps = raw;
        else if (raw && typeof raw === 'object') {
          if (Array.isArray(raw.steps)) steps = raw.steps;
          else steps = Object.values(raw).filter(v => v && typeof v === 'object');
        }
      } catch {
        steps = [];
      }
      if (Array.isArray(steps)) {
        const stepMatch = steps.some(step =>
          step && Number(step.step_number) === currentStepNum &&
          Array.isArray(step.approvers) &&
          step.approvers.some(app =>
            (app.value && app.value.toLowerCase() === emailLower) ||
            (app.value && app.value.toLowerCase() === usernameLower)
          )
        );
        if (stepMatch) return true;
      }
    }

    return false;
  }, [hasWorkflow, user?.email, user?.username, wfContext, hasApprovedCurrentStep, hasRejectedCurrentStep]);

  const isFutureApprover = useMemo(() => {
    if (!hasWorkflow || !user?.email || !wfContext?.activeRun?.steps_snapshot) return false;
    let steps = [];
    try {
      const raw = typeof wfContext.activeRun.steps_snapshot === 'string'
        ? JSON.parse(wfContext.activeRun.steps_snapshot)
        : wfContext.activeRun.steps_snapshot;
      if (Array.isArray(raw)) steps = raw;
      else if (raw && typeof raw === 'object') {
        if (Array.isArray(raw.steps)) steps = raw.steps;
        else steps = Object.values(raw).filter(v => v && typeof v === 'object');
      }
    } catch {
      steps = [];
    }
    if (!Array.isArray(steps)) return false;
    const emailLower = user.email.toLowerCase();
    const usernameLower = user.username?.toLowerCase();
    return steps.some(step =>
      step && step.step_number > wfContext.activeRun.current_step &&
      Array.isArray(step.approvers) && step.approvers.some(app => app.value?.toLowerCase() === emailLower || app.value?.toLowerCase() === usernameLower)
    );
  }, [hasWorkflow, user?.email, user?.username, wfContext]);

  const isPastApprover = useMemo(() => {
    if (!hasWorkflow || !user?.email) return false;
    const emailLower = user.email.toLowerCase();
    const usernameLower = user.username?.toLowerCase();

    // Check tasks first
    if (Array.isArray(wfContext?.tasks)) {
      const inTasks = wfContext.tasks.some(t =>
        t && t.step_number < (wfContext?.activeRun?.current_step || 1) &&
        t.approver_email?.toLowerCase() === emailLower
      );
      if (inTasks) return true;
    }

    // Check snapshot
    if (!wfContext?.activeRun?.steps_snapshot) return false;
    let steps = [];
    try {
      const raw = typeof wfContext.activeRun.steps_snapshot === 'string'
        ? JSON.parse(wfContext.activeRun.steps_snapshot)
        : wfContext.activeRun.steps_snapshot;
      if (Array.isArray(raw)) steps = raw;
      else if (raw && typeof raw === 'object') {
        if (Array.isArray(raw.steps)) steps = raw.steps;
        else steps = Object.values(raw).filter(v => v && typeof v === 'object');
      }
    } catch {
      steps = [];
    }
    if (!Array.isArray(steps)) return false;
    return steps.some(step =>
      step && step.step_number < (wfContext?.activeRun?.current_step || 1) &&
      Array.isArray(step.approvers) && step.approvers.some(app => app.value?.toLowerCase() === emailLower || app.value?.toLowerCase() === usernameLower)
    );
  }, [hasWorkflow, user?.email, user?.username, wfContext]);

  const showWorkflowButtons = hasWorkflow && (isCurrentApprover || isFutureApprover || isPastApprover);
  const wfStatusLower = String(doc?.workflow_status || '').toLowerCase();
  const isRejected = wfStatusLower === 'rejected';
  const isErpPushRejected = wfStatusLower === 'erp push rejected';
  const isFailed = String(doc?.ai_status || doc?.status || '').toLowerCase() === 'failed';
  const isSplitDoc = Boolean(
    doc?.ai_status === 'Split' ||
    doc?.ai_status === 'Splitting' ||
    String(doc?.document_name || doc?.name || '').toLowerCase().includes('split') ||
    String(doc?.cabinet || '').toLowerCase().includes('split')
  );

  const canTriggerWorkflow = useMemo(() => {
    // Support manual-scope workflows (execution_scope === 'manual') as well as trigger_type === 'manual'
    // across any active workflow in the cabinet.
    const activeList = Array.isArray(wfContext?.activeWorkflows) && wfContext.activeWorkflows.length > 0
      ? wfContext.activeWorkflows
      : (wfContext?.activeWorkflow ? [wfContext.activeWorkflow] : []);
    const hasManualWorkflow = Boolean(wfContext?.hasManualWorkflow) ||
      activeList.some((w) => w && (w.execution_scope === 'manual' || w.trigger_type === 'manual'));

    if (!hasManualWorkflow) {
      return false;
    }
    if (isSplitDoc) return false;
    if (isFailed) return false;
    if (isWorkflowTriggered || aiTriggering) return false;
    const status = String(doc?.workflow_status || '').toLowerCase();
    if (['pending approval', 'rejected', 'erp push rejected', 'erp pushed', 'pushed to erp', 'trashed'].includes(status)) {
      return false;
    }
    return cabinetHasWorkflow && !hasRunningWorkflow;
  }, [wfContext?.activeWorkflows, wfContext?.activeWorkflow, wfContext?.hasManualWorkflow, cabinetHasWorkflow, hasRunningWorkflow, isWorkflowTriggered, aiTriggering, doc?.workflow_status, isSplitDoc, isFailed]);

  const isEditable = useMemo(() => {
    if (!doc) return false;
    const status = String(doc.workflow_status || '').toLowerCase();

    if (isQCDone || ['qc completed', 'completed', 'approval completed', 'erp pending', 'erp pushed', 'pushed to erp', 'erp push failed', 'approved', 'rejected', 'erp push rejected'].includes(status)) return false;

    // If document is in an active approval workflow, non-approvers cannot edit or touch fields
    if ((hasWorkflow || status === 'pending approval') && !isCurrentApprover) return false;

    // Normal edit rules apply
    const isAdminUser = user?.role === 'org_admin' || user?.role === 'super_admin';
    if (isAdminUser) return true;
    if (!activeCabinetPermissions) return false;
    if (doc.cabinet && String(activeCabinet || '') !== String(doc.cabinet)) return false;
    return Boolean(activeCabinetPermissions.can_edit) && activeCabinetPermissions.can_edit !== '0';
  }, [doc, activeCabinet, activeCabinetPermissions, user?.role, isQCDone, hasWorkflow, isCurrentApprover]);

  const canDownload = useMemo(() => {
    return !activeCabinetPermissions || activeCabinetPermissions.can_download !== false;
  }, [activeCabinetPermissions]);

  useEffect(() => {
    if (doc?.cabinet && String(doc.cabinet) !== String(activeCabinet || '')) {
      setActiveCabinet?.(doc.cabinet);
    }
  }, [doc?.cabinet, activeCabinet, setActiveCabinet]);

  const canUploadVersion = useMemo(() => {
    if (isQCDone) return false;
    const status = String(doc?.workflow_status || '').toLowerCase();
    if (['pending approval', 'qc completed', 'completed', 'approval completed', 'erp pending', 'erp pushed', 'pushed to erp', 'erp push failed', 'approved', 'rejected', 'erp push rejected'].includes(status)) {
      return false;
    }
    // Normal permission rules apply
    return !activeCabinetPermissions || activeCabinetPermissions.can_version_upload;
  }, [activeCabinetPermissions, isQCDone, doc?.workflow_status]);

  const handleTriggerWorkflow = async () => {
    if (aiTriggering || isWorkflowTriggered) return;
    setIsWorkflowTriggered(true); // Immediately hide button so it cannot be triggered twice
    setAiTriggering(true);
    try {
      const res = await APIbridge.client.post(`/org/workflows/retrigger/${id}`);
      if (res.data && res.data.success) {
        showToast('Workflow triggered successfully!');
        await loadWorkflowContext();
        await loadData();
      } else {
        showToast(res.data?.message || 'No matching workflow definitions found for this cabinet.', 'error');
        if (res.data?.reason !== 'condition_not_matched') {
          setIsWorkflowTriggered(false);
        }
      }
    } catch (e) {
      console.error(e);
      showToast('Failed to trigger workflow. Make sure an active workflow is defined for this cabinet.', 'error');
      setIsWorkflowTriggered(false);
    } finally {
      setAiTriggering(false);
    }
  };

  const handleWorkflowAction = (action) => {
    setWorkflowModal({ isOpen: true, action });
    setWorkflowComment("");
  };

  const executeWorkflowAction = async () => {
    const { action } = workflowModal;
    const comment = workflowComment;

    if (action === 'reject' && (!comment || !comment.trim())) {
      showToast("A comment is required when rejecting a document.", "error");
      return;
    }

    const emailLower = user?.email?.toLowerCase();
    const usernameLower = user?.username?.toLowerCase();
    const currentTask = wfContext?.tasks?.find(t =>
      t.step_number === wfContext.activeRun.current_step &&
      t.status === 'Pending' &&
      (t.approver_email?.toLowerCase() === emailLower || t.approver_email?.toLowerCase() === usernameLower)
    );
    if (!currentTask) {
      showToast("No active task found for you to action.", "error");
      setWorkflowModal({ isOpen: false, action: null });
      return;
    }

    setSaving(true);
    try {
      const decisionRes = await APIbridge.client.post(`/org/workflows/tasks/${currentTask.task_id || currentTask.id}/action`, {
        action,
        comment
      });
      await loadData();
      await loadWorkflowContext();
      setEditMode(false);
      if (decisionRes?.data?.erpError) {
        showToast(`Approval recorded, but ERP Push failed: ${decisionRes.data.erpError}`, 'error');
      } else {
        showToast(`Successfully submitted ${action} decision.`);
      }
    } catch (err) {
      console.error('Failed to submit workflow decision', err);
      showToast(err.response?.data?.message || `Failed to submit ${action} decision.`, 'error');
    } finally {
      setSaving(false);
      setWorkflowModal({ isOpen: false, action: null });
    }
  };

  const activeStep = useMemo(() => {
    if (!doc) return 0;
    if (doc.ai_status === 'Completed' || doc.ai_status === 'Success') return 1;
    return 0;
  }, [doc]);

  const docType = extraction?.document_type || doc?.document_type;
  const displayedDocumentType = useMemo(() => {
    if (previewTab === 'email') {
      return 'Email Body';
    }
    return resolveFileFormat(doc?.document_name);
  }, [doc?.document_name, previewTab]);
  const cabinet = localCabinet || cabinets?.find(c => String(c.name) === String(doc?.cabinet));
  const isTwoWayMatchingEnabled = useMemo(() => {
    const val = localCabinet?.enable_two_way_matching ?? cabinet?.enable_two_way_matching ?? doc?.enable_two_way_matching;
    return val === true || val === 1 || val === '1' || Number(val) === 1;
  }, [localCabinet, cabinet, doc?.enable_two_way_matching]);
  const showVersioningUI = !!(localCabinet?.versioning_enabled ?? cabinet?.versioning_enabled);
  // Fields that are internal validation metadata — never shown in any UI panel
  const HIDDEN_FIELD_KEYS = new Set(['is_valid_invoice', 'validation_message']);

  const activeTemplate = useMemo(() => {
    // Priority: 1) formal service_type enum from linked AI Agent Service (skip 'General' placeholder)
    //           2) document_type from AI extraction result
    //           3) cabinet's ai_agent_service name (keyword fallback)
    const sType = cabinet?.agent_service_type === 'General' ? '' : cabinet?.agent_service_type;
    const rawKey = sType || docType || cabinet?.ai_agent_service || '';
    return getTemplate(rawKey);
  }, [docType, cabinet]);

  const fieldGroups = useMemo(() => {
    const fields = editFields;
    const sections = activeTemplate.sections || [];

    const groups = {};
    const matchedKeys = new Set();

    sections.forEach(sec => {
      groups[sec.id] = fields.filter(f => {
        const isMatch = matchGroup(f.key, sec.keys);
        if (isMatch) matchedKeys.add(f.key);
        return isMatch;
      });
    });

    // 'others' = everything not matched by a section AND not a hidden validation field
    groups.others = fields.filter(f => !matchedKeys.has(f.key) && !HIDDEN_FIELD_KEYS.has(f.key));
    return groups;
  }, [editFields, activeTemplate]);

  const summaryFields = useMemo(() => {
    // Always exclude internal validation fields from the right-panel summary
    const visibleFields = editFields.filter(f => !HIDDEN_FIELD_KEYS.has(f.key));
    const sKeys = activeTemplate.summaryKeys || [];
    if (sKeys.length > 0) {
      const filtered = visibleFields.filter(f => sKeys.some(k => f.key.toLowerCase().includes(k)));
      return filtered.length > 0 ? filtered : visibleFields.slice(0, 10);
    }
    return visibleFields.slice(0, 8);
  }, [editFields, activeTemplate]);

  const handleQCApprove = async (withSave = false) => {
    setQcSaving(true);
    try {
      if (withSave) {
        await saveFields();
      }
      const qcRes = await APIbridge.client.put(`/documents/${id}/qc`);
      if (qcRes?.data?.held) {
        setShowQCPopup(false);
        showToast('QC completion sent for workflow approval!', 'info');
        await loadData();
        await loadWorkflowContext();
        return;
      }
      setIsQCDone(true);
      setShowQCPopup(false);
      showToast('Quality Check completed successfully!');
      await loadData();
    } catch (e) {
      showToast(e?.response?.data?.message || 'Failed to complete QC', 'error');
    } finally {
      setQcSaving(false);
    }
  };

  const handlePostErp = async () => {
    if (isTwoWayMatchingEnabled) {
      showToast('ERP posting is disabled when 2-Way Matching is enabled.', 'info');
      return;
    }

    const matchStatus = String(doc?.matching_status || '').toLowerCase();
    if (matchStatus === 'mismatched' || matchStatus === 'mismatch') {
      setAlertModal({
        isOpen: true,
        title: 'Posting Blocked: Discrepancies Found',
        message: 'This document cannot be posted to ERP due to 3-Way Matching discrepancies. Please resolve the mismatches before posting.'
      });
      return;
    }

    if (erpPostingStatus === 'posting') return;
    setErpPostingStatus('posting');
    try {
      const res = await APIbridge.postToSapApInvoice(id);
      if (res.status === 'POSTED') {
        showToast(`Successfully posted to SAP! DocNum: ${res.docNum}`);
        setErpPostingStatus('posted');
        setDoc(prev => ({ ...prev, erp_posted_status: 'POSTED', erp_doc_num: res.docNum, workflow_status: 'Pushed to ERP' }));
      } else if (res.status === 'ALREADY_POSTED') {
        showToast(`Document was already posted. DocNum: ${res.docNum}`);
        setErpPostingStatus('posted');
        setDoc(prev => ({ ...prev, erp_posted_status: 'POSTED', erp_doc_num: res.docNum, workflow_status: 'Pushed to ERP' }));
      } else if (res.status === 'PENDING_APPROVAL') {
        showToast('Document sent for workflow approval before ERP posting.', 'info');
        setErpPostingStatus('idle');
        setDoc(prev => ({ ...prev, workflow_status: 'Pending Approval' }));
      } else {
        const msg = res.message || 'Failed to post to SAP';
        showToast(msg, 'error');
        setErpPostingStatus('error');
        setAlertModal({ isOpen: true, title: 'SAP ERP Posting Failed', message: msg });
        await loadData();
      }
    } catch (e) {
      console.error(e);
      const errMsg = e.response?.data?.message || 'SAP A/P Invoice posting failed';
      showToast(errMsg, 'error');
      setErpPostingStatus('error');
      setAlertModal({ isOpen: true, title: 'SAP ERP Posting Error', message: errMsg });
    }
  };

  const handleExport = async (format) => {
    try {
      showToast(`Generating ${format.toUpperCase()} report...`);

      const fileName = doc?.document_name ? `${doc.document_name}_export` : `document_export_${id}`;

      // Helper function to extract fields from editFields / lookupField
      const getVal = (keys, defaultVal = '') => {
        const keyList = Array.isArray(keys) ? keys : [keys];
        for (const candidate of keyList) {
          const needle = String(candidate || '').toLowerCase();
          // exact match
          let match = (editFields || []).find(f => String(f.key || '').toLowerCase() === needle);
          if (match && match.value !== null && match.value !== undefined && String(match.value).trim() !== '') {
            return match.value;
          }
          // suffix/includes match excluding arrays
          match = (editFields || []).find(f => {
            const k = String(f.key || '').toLowerCase();
            if (k.includes('lineitems') || k.includes('line_items') || k.includes('assets') || k.match(/(?:^|\.)items\./)) return false;
            return k.endsWith(`.${needle}`) || k.includes(needle);
          });
          if (match && match.value !== null && match.value !== undefined && String(match.value).trim() !== '') {
            return match.value;
          }
        }
        const liveVal = lookupField?.(...keyList);
        if (liveVal !== undefined && liveVal !== null && String(liveVal).trim() !== '') return liveVal;
        return defaultVal;
      };

      const parseNum = (val, defaultVal = 0) => {
        if (val === null || val === undefined || val === '') return defaultVal;
        if (typeof val === 'number') return val;
        const cleaned = String(val).replace(/,/g, '').trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? defaultVal : num;
      };

      // Extract Vendor details
      const vendorTaxId = getVal(['vendor_gstin', 'vendordetails.taxid', 'vendor.gstin', 'gstin', 'shipping_gstin', 'billing_gstin']);
      const vendorName = getVal(['vendor_name', 'vendordetails.name', 'vendor.name', 'supplier_name', 'company_name']);
      const vendorAddress = getVal(['vendor_address', 'vendordetails.address', 'vendor.address', 'company_address', 'shipping_address']);
      const vendorPhone = getVal(['vendor_phone', 'phone', 'telephone', 'mobile']);
      const vendorEmail = getVal(['vendor_email', 'email', 'contact_email']);

      // Extract Customer details
      const customerTaxId = getVal(['billing_gstin', 'customerdetails.taxid', 'customer_gstin', 'customer.gstin', 'shipping_gstin', 'buyer_gstin']);
      const customerName = getVal(['customer_name', 'customerdetails.name', 'customer.details.customer_name', 'bill_to_name', 'buyer_name']);
      const customerAddress = getVal(['billing_address', 'customerdetails.address', 'customer_address', 'buyer_address', 'shipping_address']);

      // Extract Invoice Details
      const invoiceNo = getVal(['invoice_number', 'invoiceno', 'invoice_no', 'invoicenumber', 'bill_no', 'customer_ref_no', 'po_number', 'reference_no']);
      const invoiceDate = getVal(['invoice_date', 'invoicedate', 'date', 'bill_date']);
      const invoiceTotalRaw = getVal(['total_amount', 'totalamount', 'grand_total', 'net_payable_amount', 'total', 'subtotal']);
      const dueDate = getVal(['due_date', 'duedate', 'payment_due_date', 'delivery_date', 'etd']) || null;
      const purchaseOrder = getVal(['po_number', 'purchaseorder', 'po_no', 'customer_ref_no', 'reference_no', 'order_no']) || null;
      const grnNumber = getVal(['grn_number', 'grnnumber', 'grn_no', 'goods_receipt_number', 'tracking_id']) || null;
      const currency = getVal(['currency'], 'INR');
      const remarks = getVal(['remarks']) || null;

      // Extract Tax Type
      let taxType = getVal(['tax_type', 'taxtype']);
      const sgstAmtVal = parseNum(getVal(['sgst_amount', 'sgstamount']));
      const cgstAmtVal = parseNum(getVal(['cgst_amount', 'cgstamount']));
      const igstAmtVal = parseNum(getVal(['igst_amount', 'igstamount']));
      if (!taxType) {
        if (sgstAmtVal > 0 || cgstAmtVal > 0) taxType = 'CGST/SGST';
        else if (igstAmtVal > 0) taxType = 'IGST';
        else taxType = 'CGST/SGST';
      }

      // Extract Financial Summary
      const subTotal = parseNum(getVal(['subtotal', 'subtotal', 'sub_total']));
      const discount = parseNum(getVal(['discount', 'discount_amount']));
      const freight = parseNum(getVal(['freight', 'freight_amount', 'freightAmount']));
      const cgstRate = parseNum(getVal(['cgst_rate', 'cgstrate', 'cgstRate']));
      const cgstAmount = parseNum(getVal(['cgst_amount', 'cgstamount', 'cgstAmount']));
      const sgstRate = parseNum(getVal(['sgst_rate', 'sgstrate', 'sgstRate']));
      const sgstAmount = parseNum(getVal(['sgst_amount', 'sgstamount', 'sgstAmount']));
      const igstRate = parseNum(getVal(['igst_rate', 'igstrate', 'igstRate']));
      const igstAmount = parseNum(getVal(['igst_amount', 'igstamount', 'igstAmount']));
      const totalTax = parseNum(getVal(['tax_amount', 'totaltax', 'total_tax']));
      const roundOff = parseNum(getVal(['round_off', 'roundoff']));
      const invoiceTotal = parseNum(invoiceTotalRaw);

      // Extract Bank Details
      const bankName = getVal(['bank_name', 'bankdetails.name']) || null;
      const bankBranch = getVal(['bank_branch', 'bankdetails.branch']) || null;
      const bankAccountNo = getVal(['bank_account_number', 'bankdetails.accountnumber']) || null;
      const bankIfsc = getVal(['ifsc_code', 'bankdetails.ifsc']) || null;

      // Extract Line Items
      const baseItems = (lineItems && lineItems.length > 0)
        ? lineItems
        : ((responseLineItems && responseLineItems.length > 0) ? responseLineItems : []);

      const editLineItemIndices = (editFields || [])
        .map(f => {
          const m = String(f.key || '').match(/^(?:line_items|items|lineItems)\.(\d+)\./i);
          return m ? parseInt(m[1], 10) : -1;
        })
        .filter(idx => idx >= 0);
      const maxEditIdx = editLineItemIndices.length > 0 ? Math.max(...editLineItemIndices) : -1;
      const targetLen = Math.max(baseItems.length, maxEditIdx + 1);

      const getLineVal = (idx, fieldName) => {
        const synonyms = [
          fieldName,
          fieldName.toLowerCase().includes('quantity') ? ['quantity', 'qty', 'invoicequantity', 'invoice_quantity'] : [],
          fieldName.toLowerCase().includes('price') || (fieldName.toLowerCase().includes('rate') && !fieldName.toLowerCase().includes('gst')) ? ['unit_price', 'unitprice', 'rate', 'price'] : [],
          fieldName.toLowerCase().includes('total') || (fieldName.toLowerCase().includes('amount') && !fieldName.toLowerCase().includes('gst')) ? ['line_total', 'linetotal', 'amount', 'total'] : [],
          fieldName.toLowerCase().includes('number') || fieldName.toLowerCase().includes('code') ? ['item_number', 'itemnumber', 'item_code', 'itemcode', 'hsn', 'product_code', 'productcode'] : [],
        ].flat().map(s => String(s || '').toLowerCase().replace(/_/g, ''));

        const match = (editFields || []).find(f => {
          const k = String(f?.key || '');
          const m = k.match(new RegExp(`(?:^|\\.)(?:line_items|items|lineItems)\\.${idx}\\.([^.]+)$`, 'i'));
          if (!m) return false;
          const sub = m[1].toLowerCase().replace(/_/g, '');
          return synonyms.includes(sub);
        });
        if (match && match.value !== null && match.value !== undefined && String(match.value).trim() !== '') {
          return match.value;
        }
        const item = baseItems[idx];
        return item?.[fieldName] !== undefined ? item[fieldName] : '';
      };

      const extractedLineItems = Array.from({ length: targetLen }).map((_, idx) => {
        const prodCode = getLineVal(idx, 'product_code') || getLineVal(idx, 'item_number') || getLineVal(idx, 'hsn') || '';
        const itemCode = getLineVal(idx, 'item_code') || getLineVal(idx, 'hsn') || getLineVal(idx, 'item_number') || '';
        const desc = getLineVal(idx, 'product_description') || getLineVal(idx, 'description') || '';
        const invQty = parseNum(getLineVal(idx, 'invoice_quantity') || getLineVal(idx, 'quantity'));
        const grnQty = parseNum(getLineVal(idx, 'grn_quantity'), invQty);
        const uom = getLineVal(idx, 'uom') || getLineVal(idx, 'unit') || 'Nos';
        const unitPrice = parseNum(getLineVal(idx, 'unit_price') || getLineVal(idx, 'rate'));
        const lineTot = parseNum(getLineVal(idx, 'line_total') || getLineVal(idx, 'amount'), (invQty * unitPrice) || 0);

        return {
          line_no: idx + 1,
          product_code: String(prodCode),
          item_code: String(itemCode),
          product_description: String(desc),
          invoice_quantity: invQty,
          grn_quantity: grnQty,
          uom: String(uom),
          unit_price: unitPrice,
          line_total: lineTot
        };
      }).filter(item => item.product_description || item.invoice_quantity > 0 || item.unit_price > 0 || item.line_total > 0 || item.product_code);

      // Financial summary - Line item tax breakdown
      const lineItemTaxBreakdown = extractedLineItems.map((li, idx) => {
        const taxPct = parseNum(getLineVal(idx, 'tax_percent') || getLineVal(idx, 'tax_rate') || getLineVal(idx, 'tax_percentage'), (cgstRate + sgstRate + igstRate) || 18);
        const taxAmt = parseNum(getLineVal(idx, 'tax_amount'), (li.line_total * (taxPct / 100)));
        return {
          product_code: li.product_code,
          item_code: li.item_code,
          description: li.product_description,
          quantity: li.invoice_quantity,
          uom: li.uom,
          unit_price: li.unit_price,
          tax_percent: taxPct,
          tax_amount: taxAmt,
          line_total: li.line_total + taxAmt
        };
      });

      if (format === 'json') {
        const jsonExport = {
          vendor_details: {
            tax_id: vendorTaxId || null,
            name: vendorName || null,
            address: vendorAddress || null
          },
          customer_details: {
            tax_id: customerTaxId || null,
            name: customerName || null,
            address: customerAddress || null
          },
          invoice_details: {
            invoice_no: invoiceNo || null,
            invoice_date: invoiceDate || null,
            invoice_total: invoiceTotal,
            due_date: dueDate,
            purchase_order: purchaseOrder,
            grn_number: grnNumber,
            tax_type: taxType,
            currency: currency,
            remarks: remarks
          },
          extracted_line_items: extractedLineItems,
          financial_summary: {
            overall_tax: {
              sub_total: subTotal,
              discount: discount,
              freight: freight,
              ...(igstAmount > 0 || igstRate > 0 ? {
                igst_rate: igstRate,
                igst_amount: igstAmount
              } : {
                cgst_rate: cgstRate,
                cgst_amount: cgstAmount,
                sgst_rate: sgstRate,
                sgst_amount: sgstAmount
              }),
              total_tax: totalTax,
              round_off: roundOff,
              total_amount: invoiceTotal
            },
            line_item_tax: lineItemTaxBreakdown
          },
          bank_details: {
            bank_name: bankName,
            branch: bankBranch,
            account_number: bankAccountNo,
            ifsc_code: bankIfsc
          }
        };

        const jsonString = JSON.stringify(jsonExport, null, 2);
        const blob = new Blob([jsonString], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName}.json`;
        document.body.appendChild(a);
        a.click();
        URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else if (format === 'excel') {
        const workbook = XLSX.utils.book_new();

        // Sheet 1: Summary with VENDOR DETAILS at top (Confidence and Document Type removed)
        const summaryAoa = [
          ["VENDOR DETAILS", ""],
          ["Tax Id", vendorTaxId || ""],
          ["Name", vendorName || ""],
          ["Address", vendorAddress || ""],
          ...(vendorPhone && vendorPhone !== 'N/A' ? [["Phone", vendorPhone]] : []),
          ...(vendorEmail && vendorEmail !== 'N/A' ? [["Email", vendorEmail]] : []),
          [], // gap 1
          [], // gap 2

          ["CUSTOMER DETAILS", ""],
          ["Tax Id", customerTaxId || ""],
          ["Name", customerName || ""],
          ["Address", customerAddress || ""],
          [], // gap 1
          [], // gap 2

          ["INVOICE DETAILS", ""],
          ["Invoice No", invoiceNo || ""],
          ["Invoice Date", invoiceDate || ""],
          ["Invoice Total", invoiceTotal || ""],
          ["Due Date", dueDate || ""],
          ["Purchase Order", purchaseOrder || ""],
          ["GRN Number", grnNumber || ""],
          ["Tax Type", taxType || ""],
          ["Currency", currency || ""],
          ["Remarks", remarks || ""],
          [], // gap 1
          [], // gap 2

          ["FINANCIAL SUMMARY", ""],
          ["Sub Total", subTotal],
          ["Discount", discount],
          ["Freight", freight],
          ...(igstAmount > 0 || igstRate > 0 ? [
            ["IGST Rate %", igstRate],
            ["IGST Amount", igstAmount]
          ] : [
            ["CGST Rate %", cgstRate],
            ["CGST Amount", cgstAmount],
            ["SGST Rate %", sgstRate],
            ["SGST Amount", sgstAmount]
          ]),
          ["Total Tax", totalTax],
          ["Round Off", roundOff],
          ["Total Amount", invoiceTotal],
          [], // gap 1
          [], // gap 2

          ["BANK DETAILS", ""],
          ["Bank Name", bankName || ""],
          ["Branch", bankBranch || ""],
          ["Account Number", bankAccountNo || ""],
          ["IFSC Code", bankIfsc || ""]
        ];

        const summarySheet = XLSX.utils.aoa_to_sheet(summaryAoa);
        summarySheet['!cols'] = [
          { wch: 28 },
          { wch: 60 },
          { wch: 28 },
          { wch: 35 }
        ];

        // Format section headers and column A labels as bold
        const boldStyle = { font: { bold: true } };
        const sectionHeaders = [
          "VENDOR DETAILS", "CUSTOMER DETAILS", "INVOICE DETAILS", "FINANCIAL SUMMARY", "BANK DETAILS"
        ];
        Object.keys(summarySheet).forEach(cellRef => {
          if (cellRef.startsWith('!')) return;
          const cell = summarySheet[cellRef];
          if (!cell || cell.v === undefined) return;
          const col = cellRef.replace(/[0-9]/g, '');
          const val = String(cell.v).trim();
          if (sectionHeaders.includes(val) || col === 'A') {
            cell.s = boldStyle;
          }
        });

        // Use Vendor Name as sheet tab title (sanitized for Excel sheet tab limits: max 31 chars, no invalid chars)
        const rawVendorSheetName = (vendorName || "").trim();
        const safeSheetName = rawVendorSheetName.replace(/[\\/?*:[\]]/g, '').slice(0, 31) || "Summary";
        XLSX.utils.book_append_sheet(workbook, summarySheet, safeSheetName);

        // Sheet 2: Extracted Line Items
        const lineItemsAoa = [
          [
            "#",
            "Product Code",
            "Item Code",
            "Product Description",
            "Invoice Quantity",
            "GRN Quantity",
            "UOM",
            "Unit Price",
            "Line Total"
          ],
          ...extractedLineItems.map(item => [
            item.line_no,
            item.product_code,
            item.item_code,
            item.product_description,
            item.invoice_quantity,
            item.grn_quantity,
            item.uom,
            item.unit_price,
            item.line_total
          ])
        ];

        const lineItemsSheet = XLSX.utils.aoa_to_sheet(lineItemsAoa);
        lineItemsSheet['!cols'] = [
          { wch: 6 },
          { wch: 18 },
          { wch: 18 },
          { wch: 45 },
          { wch: 18 },
          { wch: 16 },
          { wch: 10 },
          { wch: 16 },
          { wch: 18 }
        ];

        // Format line item header row (row 1) as bold
        Object.keys(lineItemsSheet).forEach(cellRef => {
          if (cellRef.startsWith('!')) return;
          if (/^[A-Z]+1$/.test(cellRef)) {
            lineItemsSheet[cellRef].s = boldStyle;
          }
        });

        XLSX.utils.book_append_sheet(workbook, lineItemsSheet, "Extracted Line Items");

        // Assets Sheet (if present)
        if (assets && assets.length > 0) {
          const assetSheet = XLSX.utils.json_to_sheet(assets);
          XLSX.utils.book_append_sheet(workbook, assetSheet, "Assets");
        }

        const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([excelBuffer], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName}.xlsx`;
        document.body.appendChild(a);
        a.click();
        URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }

      showToast(`Exported ${format} successfully!`);
    } catch (e) {
      console.error(e);
      showToast(`Failed to export ${format}`, 'error');
    }
  };

  const handleFieldChange = (key, value, label) => {
    if (!isEditable) return;
    setEditFields(prev => {
      const existingIndex = prev.findIndex(f => f.key === key);
      if (existingIndex >= 0) {
        return prev.map(f => f.key === key ? { ...f, value } : f);
      }
      return [
        ...prev,
        {
          key,
          value,
          label: label || key,
          meta_name: key,
        }
      ];
    });
  };

  const computeChangedFields = (currentFields, baselineFields, deletedIndices = []) => {
    let shiftedBaseline = (baselineFields || []).map(f => ({ ...f }));
    if (deletedIndices.length > 0) {
      const sortedDesc = [...new Set(deletedIndices)].sort((a, b) => b - a);
      for (const delIdx of sortedDesc) {
        shiftedBaseline = removeLineItemFromFields(shiftedBaseline, delIdx).fields;
      }
    }
    const originalMap = new Map(shiftedBaseline.map(field => [field.key, field.value ?? '']));
    const changedFields = (currentFields || []).filter((field) => {
      const originalValue = originalMap.has(field.key) ? originalMap.get(field.key) : undefined;
      return String(originalValue ?? '') !== String(field.value ?? '');
    });
    return { changedFields, originalMap };
  };

  const saveFields = async () => {
    if (!isEditable) {
      setPermissionDialog({
        title: 'Edit Restricted',
        message: 'You do not have permission to edit documents in this cabinet.',
      });
      setEditMode(false);
      return;
    }
    setSaving(true);
    try {
      const { changedFields, originalMap } = computeChangedFields(editFields, originalEditFields, deletedOriginalLineIndices);


      if (extraction?.source === 'extraction_result' && extraction?.result_name) {
        // Expand changedFields to synchronize alias keys (e.g. vendorDetails.name <-> vendor_name, invoice_number <-> invoiceNo)
        const expandedFields = [...changedFields];
        if (deletedOriginalLineIndices.length > 0) {
          expandedFields.unshift({
            key: '__delete_line_indices__',
            value: JSON.stringify(deletedOriginalLineIndices),
            label: 'Deleted Line Items',
          });
        }
        const hasKey = (k) => expandedFields.some(f => String(f.key || '').toLowerCase() === k.toLowerCase());
        const hasEditField = (k) => (editFields || []).some(f => String(f?.key || '').toLowerCase() === k.toLowerCase());

        changedFields.forEach(f => {
          const k = String(f.key || '').toLowerCase();
          const val = f.value;
          // Synchronize Invoice Number across alias keys present in the document
          if (
            k === 'invoice_number' || k === 'invoiceno' || k === 'invoice_no' ||
            k === 'invoicenumber' || k === 'invoice_id' || k === 'bill_no' ||
            k === 'header.invoice_no' || k === 'header.invoice_number' || k === 'header.invoiceno' ||
            k === 'invoicedetails.invoiceno' || k === 'invoicedetails.invoicenumber' || k === 'invoicedetails.invoice_number'
          ) {
            ['invoice_number', 'invoiceNo', 'invoiceNumber', 'invoice_no', 'invoiceno', 'header.invoice_no', 'header.invoice_number'].forEach((aliasKey) => {
              if (!hasKey(aliasKey) && (aliasKey === 'invoice_number' || hasEditField(aliasKey))) {
                expandedFields.push({ key: aliasKey, value: val, label: 'Invoice Number' });
              }
            });
          }
          // Synchronize Vendor Name
          if (k === 'vendordetails.name' || k === 'vendor_details.name' || k === 'vendor_details.vendor_name' || k === 'vendor.name') {
            if (!hasKey('vendor_name')) expandedFields.push({ key: 'vendor_name', value: val, label: 'Vendor Name' });
            if (!hasKey('vendorDetails.name')) expandedFields.push({ key: 'vendorDetails.name', value: val, label: 'Vendor Name' });
          } else if (k === 'vendor_name') {
            if (!hasKey('vendorDetails.name')) expandedFields.push({ key: 'vendorDetails.name', value: val, label: 'Vendor Name' });
          }
          // Synchronize Vendor GSTIN
          if (k === 'vendordetails.taxid' || k === 'vendordetails.gstin' || k === 'vendor_details.gstin' || k === 'vendor.gstin') {
            if (!hasKey('vendor_gstin')) expandedFields.push({ key: 'vendor_gstin', value: val, label: 'Vendor GSTIN' });
            if (!hasKey('vendorDetails.taxId')) expandedFields.push({ key: 'vendorDetails.taxId', value: val, label: 'Vendor GSTIN' });
            if (!hasKey('gstin')) expandedFields.push({ key: 'gstin', value: val, label: 'Vendor GSTIN' });
          } else if (k === 'vendor_gstin' || k === 'gstin') {
            if (!hasKey('vendorDetails.taxId')) expandedFields.push({ key: 'vendorDetails.taxId', value: val, label: 'Vendor GSTIN' });
          }
        });

        await APIbridge.callMethod('documents.saveExtractionFields', {
          result_name: extraction.result_name,
          skip_auto_match: true,
          fields_json: JSON.stringify(expandedFields.map(f => ({
            key: f.key,
            value: f.value,
            label: f.label || f.key,
            old_value: originalMap.has(f.key) ? originalMap.get(f.key) : undefined
          })))
        });

        // Also update local per-document persistence so Validation screen immediately has the updated values
        try {
          const docIdStr = String(id);
          const currentStorage = JSON.parse(localStorage.getItem(`scanify_doc_gst_validation_${docIdStr}`) || '{}');
          expandedFields.forEach(f => {
            const k = String(f.key || '').toLowerCase();
            if (k === 'vendor_name' || k === 'vendordetails.name') {
              currentStorage.vendor_name = f.value;
            }
            if (k === 'vendor_gstin' || k === 'vendordetails.taxid' || k === 'gstin') {
              if (currentStorage.vendor_gstin && currentStorage.vendor_gstin !== f.value) {
                // GSTIN changed: mark for re-verification
                delete currentStorage.status;
                delete currentStorage.portalData;
              }
              currentStorage.vendor_gstin = String(f.value).trim().toUpperCase();
            }
          });
          currentStorage.docId = docIdStr;
          currentStorage.updatedAt = new Date().toISOString();
          localStorage.setItem(`scanify_doc_gst_validation_${docIdStr}`, JSON.stringify(currentStorage));
          localStorage.setItem('scanify_last_doc_update', String(Date.now()));
        } catch { }
      } else {
        // legacy metadata save
        await APIbridge.callMethod('kodivian_scanify.services.documents.update_metadata', {
          document_id: id,
          metadata_json: JSON.stringify(
            changedFields.map(f => ({ name: f.meta_name, extracted_value: f.value }))
          )
        });
      }
      setEditMode(false);
      await loadData();
      // Trigger non-blocking re-match after save and immediately update the 3-Way / 2-Way Match button status
      if (isTwoWayMatchingEnabled) {
        APIbridge.reRunTwoWayMatch(id)
          .then((matchRes) => {
            if (matchRes?.matching_status) {
              setDoc((prev) => (prev ? { ...prev, two_way_matching_status: matchRes.matching_status, two_way_matching_data: matchRes } : prev));
            }
            loadData().catch(() => { });
          })
          .catch(() => { });
      } else if (Boolean(Number(localCabinet?.enable_three_way_matching)) || Boolean(localCabinet?.erp_system)) {
        APIbridge.performThreeWayMatch(id)
          .then((matchRes) => {
            if (matchRes?.matching_status) {
              setDoc((prev) => (prev ? { ...prev, matching_status: matchRes.matching_status, matching_data: matchRes } : prev));
            }
            loadData().catch(() => { });
          })
          .catch(() => { });
      }
    } catch (e) {
      if (e?.response?.status === 403) {
        setEditFields(originalEditFields);
        setEditMode(false);
        loadData().catch(() => { });
        setPermissionDialog({
          title: 'Edit Restricted',
          message: e?.response?.data?.message || 'You do not have permission to edit documents in this cabinet.',
        });
      } else {
        setAlertModal({
          isOpen: true,
          title: 'Save Failed',
          message: e?.response?.data?.message || e?.response?.data?.exception || e.message || 'Unknown error',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Client-side allowed types check
    const allowedTypes = cabinet?.allowed_document_types;
    if (!isFileAllowedInCabinet(file, allowedTypes)) {
      const errMessage = allowedTypes.length === 1
        ? `This cabinet only accepts ${allowedTypes[0].toUpperCase()} documents.`
        : `The file format is not allowed in this cabinet. Allowed formats: ${allowedTypes.map(t => t.toUpperCase()).join(', ')}`;
      showToast(errMessage, 'error');
      return;
    }

    setProcessingState({ active: true, upload: 'running', extraction: 'idle', message: 'Initiating secure file transfer...' });

    try {
      // Step 1: Upload new version directly
      const uploadRes = await APIbridge.uploadNewVersion(id, file);

      setProcessingState(prev => ({ ...prev, upload: 'done', extraction: 'running', message: 'File stored. Syncing server-side processing...' }));

      // Wait a moment for server to sync and background job to pick up 'Pending'
      await new Promise(r => setTimeout(r, 2000));

      // Step 2: Poll for Extraction
      let attempts = 0;
      const maxAttempts = 30; // 60 seconds max wait
      let success = false;
      let failureMessage = '';

      while (attempts < maxAttempts) {
        setProcessingState(prev => ({ ...prev, extraction: 'running', message: `AI Intelligence Analysis... (${Math.min(100, (attempts + 1) * 7)}%)` }));
        const freshDoc = await APIbridge.getDoc('Scanify Document', id);

        // If status moved out of Pending/Processing, we're done
        if (freshDoc.ai_status === 'Completed') {
          success = true;
          break;
        }
        if (freshDoc.ai_status === 'Failed') {
          failureMessage = formatAiFailureReason(freshDoc.ai_response_log);
          break;
        }

        await new Promise(r => setTimeout(r, 2000));
        attempts++;
      }

      setProcessingState(prev => ({
        ...prev,
        extraction: success ? 'done' : 'error',
        message: success
          ? 'All systems synchronized successfully.'
          : (failureMessage || 'Extraction failed or timed out. Please check the AI Log for details.')
      }));

    } catch (err) {
      console.error('Upload process failed', err);
      const errMsg = err.response?.data?.message || err.message || 'System error during processing. Please try again.';
      setProcessingState(prev => ({
        ...prev,
        upload: prev.upload === 'running' ? 'error' : prev.upload,
        extraction: prev.extraction === 'running' ? 'error' : prev.extraction,
        message: errMsg
      }));
      showToast(errMsg, 'error');
    }
  };

  const addTag = async (tagToAdd) => {
    const valToAdd = (typeof tagToAdd === 'string' ? tagToAdd : newTag).trim();
    if (!valToAdd) return;
    const currentTags = Array.isArray(doc?.tags)
      ? doc.tags.map(t => String(t).trim()).filter(Boolean)
      : (doc?.tags ? String(doc.tags).split(',').map(t => t.trim()).filter(Boolean) : []);
    if (currentTags.some(t => t.toLowerCase() === valToAdd.toLowerCase())) {
      setNewTag('');
      return;
    }
    const updatedTags = [...currentTags, valToAdd].join(', ');
    try {
      await APIbridge.callMethod('documents.updateTags', { document_id: id, tags: updatedTags });
      setDoc(prev => ({ ...prev, tags: updatedTags }));
      setNewTag('');
    } catch (e) {
      setAlertModal({ isOpen: true, title: 'Update Failed', message: 'Failed to update tags' });
    }
  };

  const removeTag = (tagName) => {
    const currentTags = Array.isArray(doc?.tags)
      ? doc.tags.map(t => String(t).trim()).filter(Boolean)
      : (doc?.tags ? String(doc.tags).split(',').map(t => t.trim()).filter(Boolean) : []);
    const updatedTags = currentTags.filter(t => t && t !== tagName).join(', ');
    try {
      APIbridge.callMethod('documents.updateTags', { document_id: id, tags: updatedTags });
      setDoc(prev => ({ ...prev, tags: updatedTags }));
    } catch (e) {
      setAlertModal({ isOpen: true, title: 'Update Failed', message: 'Failed to remove tag' });
    }
  };

  const handleTriggerAI = async () => {
    setAiTriggering(true);
    try {
      const res = await APIbridge.callMethod('agent.triggerManualExtraction', {
        document_id: id
      });
      if (!res.ok) {
        setAlertModal({ isOpen: true, title: 'AI Trigger Failed', message: res.message || 'Unknown error' });
        return;
      }
      showToast("AI extraction started in the background.");
      await loadData();
    } catch (e) {
      setAlertModal({ isOpen: true, title: 'AI Trigger Failed', message: 'Failed to trigger AI service' });
    } finally {
      setAiTriggering(false);
    }
  };

  const handleDownloadReport = () => {
    setShowReportModal(true);
  };

  const confidenceValue = extraction?.confidence ?? extraction?.confidence_score ?? doc?.confidence ?? doc?.confidence_score;
  const confidenceReason = extraction?.confidence_reason ?? doc?.confidence_reason;
  const lookupField = useCallback((...keys) => {
    const list = editFields || [];
    for (const searchKey of keys) {
      if (!searchKey) continue;
      const needle = String(searchKey).toLowerCase();
      const found = list.find(f => {
        const key = String(f.key || '').toLowerCase();
        return key === needle || key.endsWith(`.${needle}`) || key.includes(needle);
      });
      if (found && found.value !== undefined && found.value !== null && `${found.value}`.trim() !== '') {
        return found.value;
      }
    }
    return '';
  }, [editFields]);

  const poHeaderFields = useMemo(() => ([
    { label: 'Customer Name', value: lookupField('customer_name', 'customer.details.customer_name') },
    { label: 'Customer Ref No', value: lookupField('customer_ref_no', 'po_number', 'reference_no') },
    { label: 'Tracking ID', value: lookupField('tracking_id') },
    { label: 'Branch', value: lookupField('branch') },
    { label: 'Currency', value: lookupField('currency') },
    { label: 'Delivery Date', value: lookupField('delivery_date') },
    { label: 'ETD', value: lookupField('etd') },
    { label: 'Broker', value: lookupField('broker') },
    { label: 'Remarks', value: lookupField('remarks') },
  ]), [lookupField]);

  const addressFields = useMemo(() => ([
    { label: 'Shipping Address', value: lookupField('shipping_address') },
    { label: 'Shipping GSTIN', value: lookupField('shipping_gstin') },
    { label: 'Billing Address', value: lookupField('billing_address') },
    { label: 'Billing GSTIN', value: lookupField('billing_gstin') },
    { label: 'Warehouse', value: lookupField('warehouse') },
  ]), [lookupField]);

  const financialFields = useMemo(() => ([
    { label: 'Subtotal', value: lookupField('subtotal') },
    { label: 'Tax Amount', value: lookupField('tax_amount') },
    { label: 'Tax %', value: lookupField('tax_percentage') },
    { label: 'Discount', value: lookupField('discount_amount') },
    { label: 'Round Off', value: lookupField('round_off_amount') },
    { label: 'Total Amount', value: lookupField('total_amount') },
    { label: 'Net Payable', value: lookupField('net_payable_amount') },
    { label: 'Validation', value: lookupField('validation_status') },
  ]), [lookupField]);

  const overviewFields = useMemo(() => ([
    { label: 'Customer Name', value: lookupField('customer_name', 'customer.details.customer_name') },
    { label: 'Customer Ref No', value: lookupField('customer_ref_no', 'po_number', 'reference_no') },
    { label: 'Tracking ID', value: lookupField('tracking_id') },
    { label: 'Branch', value: lookupField('branch') },
    { label: 'Delivery Date', value: lookupField('delivery_date') },
    { label: 'Net Payable', value: lookupField('net_payable_amount') },
  ]), [lookupField]);

  const lineItems = useMemo(() => {
    const list = editFields || [];
    const rows = {};

    list.forEach((field) => {
      const key = String(field.key || '');
      const match = key.match(/(?:^|\.)(?:line_items|items)\.(\d+)\.([^.]+)$/i);
      if (!match) return;
      const index = Number(match[1]);
      const subKey = match[2].toLowerCase();
      if (!rows[index]) rows[index] = {};
      rows[index][subKey] = field.value;
    });

    const mapped = Object.entries(rows)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([index, item]) => ({
        index: Number(index) + 1,
        description: item.description || item.desc || '',
        item_number: item.item_number || '',
        quantity: item.quantity || item.qty || '',
        unit_price: item.unit_price || item.rate || item.price || '',
        tax_percentage: item.tax_percentage || item.tax || '',
        tax_code: item.tax_code || '',
        line_total: item.line_total || item.amount || item.total || '',
        warehouse: item.warehouse || '',
        isManual: item.ismanual || item.is_manual || '',
      }))
      .filter(item => item.description || item.quantity || item.unit_price || item.line_total);

    if (mapped.length > 0) return mapped;

    const rawItems = lookupField('line_items', 'items');
    if (!rawItems) return [];

    try {
      const parsed = typeof rawItems === 'string' ? JSON.parse(rawItems) : rawItems;
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item, idx) => ({
        index: idx + 1,
        description: item?.description || item?.desc || '',
        item_number: item?.item_number || '',
        quantity: item?.quantity ?? item?.qty ?? '',
        unit_price: item?.unit_price ?? item?.rate ?? item?.price ?? '',
        tax_percentage: item?.tax_percentage ?? item?.tax ?? '',
        tax_code: item?.tax_code || '',
        line_total: item?.line_total ?? item?.amount ?? item?.total ?? '',
        warehouse: item?.warehouse || '',
      }));
    } catch {
      return [];
    }
  }, [editFields, lookupField]);

  const extractedDoc = extraction?.document || extraction?.raw || null;
  const rawResponseLineItems = Array.isArray(extractedDoc?.line_items)
    ? extractedDoc.line_items
    : Array.isArray(extractedDoc?.items)
      ? extractedDoc.items
      : [];

  const responseLineItems = useMemo(() => {
    if (!deletedOriginalLineIndices.length) return rawResponseLineItems;
    const deletedSet = new Set(deletedOriginalLineIndices);
    return rawResponseLineItems.filter((_, idx) => !deletedSet.has(idx));
  }, [rawResponseLineItems, deletedOriginalLineIndices]);

  const handleDeleteLineItem = (indexToDelete) => {
    if (!isEditable) return null;
    const deletedSet = new Set(deletedOriginalLineIndices);
    const nonDeletedOrig = rawResponseLineItems
      .map((_, i) => i)
      .filter(i => !deletedSet.has(i));

    let removedOrigIdx = null;
    if (indexToDelete < nonDeletedOrig.length) {
      removedOrigIdx = nonDeletedOrig[indexToDelete];
      setDeletedOriginalLineIndices(prev => [...prev, removedOrigIdx]);
    }

    let removedFields = [];
    setEditFields(prev => {
      const { fields: nextFields, removedFields: removed } = removeLineItemFromFields(prev, indexToDelete);
      removedFields = removed;
      return nextFields;
    });

    return { origIdx: removedOrigIdx, fields: removedFields };
  };

  const handleUndoDeleteLineItem = (restoreInfo) => {
    if (!restoreInfo) return;
    const { index: restoreIdx, origIdx, fields: restoreFields = [] } = restoreInfo;

    if (origIdx !== null && origIdx !== undefined) {
      setDeletedOriginalLineIndices(prev => prev.filter(i => i !== origIdx));
    }

    setEditFields(prev => restoreLineItemToFields(prev, restoreIdx, restoreFields));
  };

  const responseAssets = Array.isArray(extractedDoc?.assets)
    ? extractedDoc.assets
    : [];

  const assets = useMemo(() => {
    const list = editFields || [];
    const rows = {};

    list.forEach((field) => {
      const key = String(field.key || '');
      const match = key.match(/(?:^|\.)assets\.(\d+)\.([^.]+)$/i);
      if (!match) return;
      const index = Number(match[1]);
      const subKey = match[2].toLowerCase();
      if (!rows[index]) rows[index] = {};
      rows[index][subKey] = field.value;
    });

    const mapped = Object.entries(rows)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([index, item]) => ({
        index: Number(index) + 1,
        ...item
      }))
      .filter(item => item.description || item.item_name || item.original_cost || item.asset_number);

    if (mapped.length > 0) return mapped;

    const rawAssets = lookupField('assets');
    if (!rawAssets) return [];

    try {
      const parsed = typeof rawAssets === 'string' ? JSON.parse(rawAssets) : rawAssets;
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item, idx) => ({
        index: idx + 1,
        ...item
      }));
    } catch {
      return [];
    }
  }, [editFields, lookupField]);

  const responseValue = (...keys) => {
    const source = extractedDoc || {};
    for (const key of keys) {
      if (!key) continue;
      const parts = String(key).split('.');
      let cur = source;
      let ok = true;
      for (const part of parts) {
        if (cur && typeof cur === 'object' && part in cur) {
          cur = cur[part];
        } else {
          ok = false;
          break;
        }
      }
      if (ok && cur !== null && cur !== undefined && `${cur}`.trim() !== '') return cur;
    }
    return '';
  };
  const [activeLineItemIndex, setActiveLineItemIndex] = useState(0);
  const [activeAssetIndex, setActiveAssetIndex] = useState(0);


  useEffect(() => {
    if (showSignaturePad) {
      const scrollContainer = document.getElementById('pdf-scroll-container');
      const pageElement = document.getElementById(`pdf-page-${currentPage}`);
      if (scrollContainer && pageElement) {
        scrollContainer.scrollTo({ top: pageElement.offsetTop - 20, behavior: 'smooth' });
      }
    }
  }, [showSignaturePad, currentPage]);

  useEffect(() => {
    setActiveLineItemIndex(0);
  }, [lineItems.length, responseLineItems.length]);

  useEffect(() => {
    setActiveAssetIndex(0);
  }, [assets.length, responseAssets.length]);

  if (loading && !doc) return <div className="p-12 text-center text-slate-500 h-screen flex items-center justify-center">Loading Document Workspace…</div>;
  if (error || !doc) return (
    <div className="p-12 text-center text-rose-600 h-screen flex flex-col items-center justify-center">
      <p className="font-bold text-lg">{error || 'Document not found'}</p>
      <Link to="/documents" className="mt-4 btn-primary px-6 py-2">← Back to Documents</Link>
    </div>
  );

  return (
    <div className="flex flex-col overflow-hidden bg-slate-100 absolute" style={{ top: -24, left: 0, right: -24, bottom: -24 }}>

      {/* ── Global Header ── */}
      <div className="bg-white pl-6 pr-8 pt-11 pb-5 flex items-center justify-between border-b border-slate-200 shadow-sm flex-shrink-0">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-500">
          <Link to="/workspaces" className="hover:text-slate-700 transition-colors flex items-center gap-1.5">
            <FolderTree size={14} className="text-primary-600" />
            <span>Workspace</span>
          </Link>
          <ChevronRight size={14} className="text-slate-600" />
          <Link to={`/workspaces/${doc.workspace}`} className="hover:text-slate-700 transition-colors">
            {workspaces?.find(w => w.name === doc.workspace)?.workspace_name || doc.workspace || 'Workspace'}
          </Link>
          <ChevronRight size={14} className="text-slate-600" />
          <Link
            to={location.state?.fromCabinet ? `/dashboard` : (fromWorkspace ? `/documents?workspace=${doc.workspace}&cabinet=${doc.cabinet}` : `/documents?cabinet=${doc.cabinet}`)}
            onClick={() => {
              if (doc.cabinet) {
                try {
                  sessionStorage.setItem('last_active_cabinet_id', doc.cabinet);
                } catch { }
              }
            }}
            className="hover:text-slate-700 transition-colors"
          >
            {cabinets?.find(c => c.name === doc.cabinet)?.cabinet_name || doc.cabinet || 'Cabinet'}
          </Link>
          <ChevronRight size={14} className="text-slate-600" />
          <span className="text-slate-800 font-black">{doc.document_name || doc.name}</span>
        </div>
        <div className="flex items-center gap-2">
          {Boolean(Number(localCabinet?.enable_three_way_matching)) && (() => {
            const threeWayStatus = String(doc?.matching_status || '').toLowerCase();
            const isMatched = threeWayStatus === 'matched';
            const isPartial = threeWayStatus === 'partial match';
            const isMismatch = ['mismatch', 'mismatched', 'po not found', 'grn not found', 'error'].includes(threeWayStatus);
            return (
              <Tooltip content="3-Way Line-Item Matching">
                <Link
                  to={`/documents/${id}/3way-match`}
                  className={`flex items-center justify-center gap-2 px-4 h-9 rounded-lg text-[11px] font-bold uppercase tracking-wide transition-all border shadow-sm group ${isMismatch ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100 hover:border-red-400' :
                    isPartial ? 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100 hover:border-amber-400' :
                      isMatched ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-400' :
                        'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0B132B] hover:border-slate-300'
                    }`}
                  aria-label="3-Way Line-Item Matching"
                >
                  <Layers size={14} className={isMatched ? 'text-emerald-600' : isPartial ? 'text-amber-600' : isMismatch ? 'text-red-600' : 'text-slate-400 group-hover:text-[#0B132B] transition-colors'} />
                  <span>3-Way Match</span>
                </Link>
              </Tooltip>
            );
          })()}
          {isTwoWayMatchingEnabled && (() => {
            const twoWayStatus = String(doc?.two_way_matching_status || '').toLowerCase();
            const isMatched = twoWayStatus === 'matched';
            const isMismatch = ['mismatch', 'mismatched', 'po not found', 'partial match', 'error'].includes(twoWayStatus);
            return (
              <Tooltip content="2-Way Line-Item Matching (Invoice / PO)">
                <Link
                  to={`/documents/${id}/2way-match`}
                  className={`flex items-center justify-center gap-2 px-4 h-9 rounded-lg text-[11px] font-bold uppercase tracking-wide transition-all border shadow-sm group ${isMismatch ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100 hover:border-red-400' :
                    isMatched ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-400' :
                      'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0B132B] hover:border-slate-300'
                    }`}
                  aria-label="2-Way Line-Item Matching"
                >
                  <Layers size={14} className={isMatched ? 'text-emerald-600' : isMismatch ? 'text-red-600' : 'text-slate-400 group-hover:text-[#0B132B] transition-colors'} />
                  <span>2-Way Match</span>
                </Link>
              </Tooltip>
            );
          })()}
          {Boolean(Number(localCabinet?.enable_fraud_detection)) && (
            <Tooltip content="Fraud & Audit Check">
              <Link
                to={`/documents/${id}/fraud`}
                className={`flex items-center justify-center gap-2 px-4 h-9 rounded-lg text-[11px] font-bold uppercase tracking-wide transition-all border shadow-sm group ${doc?.fraud_status === 'High Risk' || doc?.fraud_status === 'Critical' ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 hover:border-rose-300' :
                  doc?.fraud_status === 'Low Risk' || doc?.fraud_status === 'Passed' ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300' :
                    'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0B132B] hover:border-slate-300'
                  }`}
                aria-label="Fraud & Audit Check"
              >
                <ShieldAlert size={14} className="text-slate-400 group-hover:text-[#0B132B] transition-colors" />
                <span>Fraud Check</span>
              </Link>
            </Tooltip>
          )}
          <Tooltip content="Download Document Report">
            <button
              onClick={handleDownloadReport}
              className="flex items-center justify-center gap-2 px-4 h-9 rounded-lg text-[11px] font-bold uppercase tracking-wide transition-all border shadow-sm bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0B132B] hover:border-slate-300 group"
              aria-label="Download Document Report"
            >
              <FileText size={14} className="text-slate-400 group-hover:text-[#0B132B] transition-colors" />
              <span>Report</span>
            </button>
          </Tooltip>
          <Tooltip content="View Audit History">
            <button
              onClick={() => { setHistoryModalMode('audit'); setShowHistoryModal(true); }}
              className="flex items-center justify-center gap-2 px-4 h-9 rounded-lg text-[11px] font-bold uppercase tracking-wide transition-all border shadow-sm bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#0B132B] hover:border-slate-300 group"
              aria-label="View Audit History"
            >
              <History size={14} className="text-slate-400 group-hover:text-[#0B132B] group-hover:-rotate-45 transition-all" />
              <span>History</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {/* ══ SUMMARY VIEW ══ */}
      {!editMode ? (
        <div className="flex flex-1 overflow-hidden relative">

          {/* Stepper sub-header */}
          <div className="absolute top-0 left-0 right-0 bg-white border-b border-slate-200 flex items-center justify-center gap-20" style={{ height: 56, zIndex: 30 }}>
            <div className="relative flex items-center gap-20">
              <div className="absolute inset-y-1/2 left-0 right-0 h-px bg-slate-100" style={{ zIndex: 0 }} />
              {workflowSteps.map((step, i) => (
                <div key={step} className="flex items-center gap-2 relative" style={{ zIndex: 1 }}>
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black flex-shrink-0 ${i <= activeStep ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    {i < activeStep ? <CheckCircle2 size={11} /> : i + 1}
                  </div>
                  <span className={`text-[10px] font-black uppercase tracking-widest whitespace-nowrap ${i <= activeStep ? 'text-slate-900' : 'text-slate-500'}`}>{step}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Content */}
          <div className="flex flex-1 min-h-0 overflow-hidden" style={{ marginTop: 56 }}>

            {/* ── Left: Document Viewer ── */}
            <div className="flex-1 w-1/2 min-h-0 flex flex-col overflow-hidden" style={{ minWidth: 0 }}>
              <div className="flex flex-col flex-1 min-h-0 overflow-hidden group">
                {/* Toolbar */}
                <div className="border-b border-r border-slate-200 bg-white flex items-center justify-between px-3 sm:px-4 z-20 shrink-0 h-[56px] min-w-0">
                  {activeTemplate && activeTemplate.label !== 'Document' && (
                    <div className="flex items-center gap-2 mr-2 shrink-0">
                      <button
                        onClick={() => setShowTemplatePreview(!showTemplatePreview)}
                        className="flex items-center gap-1.5 px-2.5 py-1 text-white rounded text-[10px] font-black uppercase shadow-2xs bg-emerald-500 hover:bg-emerald-600 transition-colors shrink-0"
                      >
                        {showTemplatePreview ? <EyeOff size={12} /> : <Eye size={12} />}
                        {showTemplatePreview ? 'Original' : 'Data'}
                      </button>
                    </div>
                  )}
                  <DocumentToolbar
                    activeTool={activeTool}
                    onToolSelect={handleToolSelect}
                    onRotate={handleRotate}
                    onBookmark={handleBookmarkToggle}
                    onShare={() => setShowShareModal(true)}
                    isBookmarked={bookmarks.includes(doc?.name)}
                    onIndexing={() => { setSaveAttempted(false); setEditMode(true); }}
                    isEditable={isEditable}
                    isAnnotationSupported={previewTab === 'file' && ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'svg'].includes(getCleanExtension(doc?.document_name).toLowerCase())}
                    isRotationSupported={previewTab === 'file' && ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'svg', 'docx'].includes(getCleanExtension(doc?.document_name).toLowerCase())}
                    isSignatureMode={isSignatureMode}
                    setIsSignatureMode={(val) => {
                      setIsSignatureMode(val);
                      if (!val) setActiveTool(null);
                    }}
                    currentPage={currentPage}
                    setCurrentPage={setCurrentPage}
                    totalPages={totalPages}
                    onAddSignature={() => setShowSignaturePad(true)}
                    onSaveSignatures={() => {
                      setAnnotations(prev => {
                        const next = prev.map(a => a.type === 'signature' ? { ...a, permanent: true } : a);
                        if (doc?.name) localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
                        return next;
                      });
                      setIsSignatureMode(false);
                      setActiveTool(null);
                    }}
                    highlightColor={highlightColor}
                    setHighlightColor={setHighlightColor}
                    highlightThickness={highlightThickness}
                    setHighlightThickness={setHighlightThickness}
                    isTextOnlyHighlight={isTextOnlyHighlight}
                    setIsTextOnlyHighlight={setIsTextOnlyHighlight}
                    isEraserActive={isEraserActive}
                    setIsEraserActive={setIsEraserActive}
                    className="shrink-0"
                  />
                  <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0">
                    {previewTab === 'file' && totalPages > 1 && (
                      <div className="flex items-center gap-1 bg-white px-1.5 py-1 rounded-lg border border-slate-200 shadow-2xs shrink-0">
                        <Tooltip content={continuousScroll ? "Continuous Scroll Mode" : "Single Page Mode"}>
                          <button
                            onClick={() => setContinuousScroll(!continuousScroll)}
                            className={`w-6 h-6 rounded flex items-center justify-center transition-all ${continuousScroll ? 'bg-[#0B132B] text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
                            aria-label={continuousScroll ? "Continuous Scroll Mode" : "Single Page Mode"}
                          >
                            {continuousScroll ? <MoveVertical size={13} strokeWidth={2.5} /> : <MoveHorizontal size={13} strokeWidth={2.5} />}
                          </button>
                        </Tooltip>
                        {!continuousScroll && (
                          <>
                            <div className="w-px h-3.5 bg-slate-200 mx-0.5"></div>
                            <button
                              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                              disabled={currentPage <= 1}
                              className={`w-6 h-6 rounded flex items-center justify-center transition-all ${currentPage <= 1 ? 'text-slate-300 cursor-not-allowed opacity-50' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
                            >
                              <ChevronLeft size={13} strokeWidth={2.5} />
                            </button>
                            <span className="text-[11px] font-bold text-slate-700 px-1 whitespace-nowrap">Page {currentPage}/{totalPages}</span>
                            <button
                              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                              disabled={currentPage >= totalPages}
                              className={`w-6 h-6 rounded flex items-center justify-center transition-all ${currentPage >= totalPages ? 'text-slate-300 cursor-not-allowed opacity-50' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
                            >
                              <ChevronRight size={13} strokeWidth={2.5} />
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {/* Zoom Controls */}
                    <div className="flex items-center gap-1 bg-slate-50 px-1.5 py-1 rounded-full border border-slate-200 shadow-inner shrink-0">
                      <Tooltip content="Zoom Out">
                        <button
                          onClick={() => setZoom(z => Math.max(0.3, Number((z - 0.15).toFixed(2))))}
                          disabled={zoom <= 0.3}
                          className={`p-1 rounded-full transition-all flex items-center justify-center w-7 h-7 border ${zoom <= 0.3
                            ? 'text-slate-300 opacity-40 cursor-not-allowed bg-slate-50 border-slate-100 shadow-none'
                            : 'bg-white text-slate-600 border-slate-100 hover:text-[#0B132B] hover:border-slate-300 hover:shadow-md shadow-2xs'
                            }`}
                          aria-label="Zoom Out"
                        >
                          <ZoomOut size={14} strokeWidth={2.5} />
                        </button>
                      </Tooltip>

                      <Tooltip content="Zoom In">
                        <button
                          onClick={() => setZoom(z => Math.min(3.0, Number((z + 0.15).toFixed(2))))}
                          disabled={zoom >= 3.0}
                          className={`p-1 rounded-full transition-all flex items-center justify-center w-7 h-7 border ${zoom >= 3.0
                            ? 'text-slate-300 opacity-40 cursor-not-allowed bg-slate-50 border-slate-100 shadow-none'
                            : 'bg-white text-slate-600 border-slate-100 hover:text-[#0B132B] hover:border-slate-300 hover:shadow-md shadow-2xs'
                            }`}
                          aria-label="Zoom In"
                        >
                          <ZoomIn size={14} strokeWidth={2.5} />
                        </button>
                      </Tooltip>

                      <Tooltip content={Math.abs(zoom - 1) < 0.01 ? "Document at 100% (Default View)" : "Reset View / Fit to Document"}>
                        <button
                          onClick={() => setZoom(1)}
                          disabled={Math.abs(zoom - 1) < 0.01}
                          className={`p-1 rounded-full transition-all flex items-center justify-center w-7 h-7 border ${Math.abs(zoom - 1) < 0.01
                            ? 'text-slate-300 opacity-30 cursor-not-allowed bg-slate-100/60 border-slate-100 shadow-none'
                            : 'bg-white text-indigo-600 border-indigo-200 hover:bg-indigo-50 hover:border-indigo-300 hover:shadow-md shadow-2xs cursor-pointer'
                            }`}
                          aria-label="Fit Document"
                        >
                          <Maximize size={14} strokeWidth={2.5} />
                        </button>
                      </Tooltip>
                    </div>

                    {showVersioningUI && (
                      <span
                        className="h-8 px-2.5 text-primary-900 text-[10px] font-black rounded-lg shadow-2xs bg-white border border-primary-200 hover:bg-primary-50 transition-colors cursor-pointer inline-flex items-center justify-center whitespace-nowrap shrink-0"
                        onClick={() => setShowVersions(true)}
                      >
                        Version {doc.current_version || 1}
                      </span>
                    )}
                    <Tooltip content={!canDownload ? "Download restricted by cabinet permissions" : (downloadSuccess ? "Document Downloaded!" : "Download Document")}>
                      <button
                        type="button"
                        onClick={handleDownloadDocument}
                        disabled={isExportingDownload}
                        className={`w-8 h-8 rounded-lg border transition-all flex items-center justify-center shadow-3xs shrink-0 cursor-pointer ${!canDownload
                          ? 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200/70'
                          : downloadSuccess
                            ? 'bg-emerald-50 text-emerald-600 border-emerald-300'
                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border-slate-200'
                          }`}
                        aria-label="Download Document"
                      >
                        {isExportingDownload ? (
                          <Loader2 size={15} className="animate-spin text-primary-600" />
                        ) : downloadSuccess ? (
                          <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 400, damping: 20 }}>
                            <Check size={15} className="text-emerald-600 stroke-[2.5]" />
                          </motion.div>
                        ) : (
                          <Download size={15} />
                        )}
                      </button>
                    </Tooltip>

                    {(!activeCabinetPermissions || activeCabinetPermissions.can_delete) && (
                      <Tooltip content="Delete Document">
                        <button
                          type="button"
                          onClick={() => setShowDeleteDocConfirm(true)}
                          disabled={deletingDoc}
                          className="w-8 h-8 bg-slate-50 text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg disabled:opacity-50 transition-all flex items-center justify-center cursor-pointer shadow-3xs shrink-0"
                          aria-label="Delete Document"
                        >
                          {deletingDoc ? <Loader2 size={15} className="animate-spin text-rose-500" /> : <Trash2 size={15} />}
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>
                {/* Preview */}
                <div className="flex-1 min-w-0 min-h-0 bg-slate-50 flex items-stretch justify-center overflow-hidden p-2 relative border-r border-slate-200">
                  {showTemplatePreview ? (
                    <TemplatePreview
                      docType={docType}
                      editFields={editFields}
                      title={doc?.document_name || doc?.name}
                      className="w-full h-full max-w-4xl"
                    />
                  ) : (
                    <>
                      <div className="w-full h-full min-w-0 min-h-0 relative self-stretch" style={{ minHeight: '100%' }}>
                        <DocumentPreview
                          fileUrl={`/api/documents/${doc.name}/download?inline=true`}
                          title={doc.document_name}
                          ext={getCleanExtension(doc?.document_name)}
                          emailSubject={doc.email_subject}
                          emailBody={doc.email_body}
                          className="h-full w-full"
                          activeTab={previewTab}
                          onChangeTab={setPreviewTab}
                          page={currentPage}
                          continuousScroll={continuousScroll}
                          rotation={rotation}
                          onLoadSuccess={({ numPages }) => setTotalPages(numPages)}
                          onRenderSuccess={() => setIsDocumentRendered(true)}
                          zoom={zoom}
                          annotationWrapper={(content, extraProps = {}) => (
                            <AnnotationLayer
                              annotations={annotations}
                              activeTool={activeTool}
                              onAddAnnotation={handleAddAnnotation}
                              onUpdateAnnotation={handleUpdateAnnotation}
                              onDeleteAnnotation={handleDeleteAnnotation}
                              onEdit={(id, type) => {
                                if (type === 'signature' || type === 'stamp' || type === 'drawing') {
                                  setEditingSignatureId(id);
                                  setShowSignaturePad(true);
                                } else {
                                  setEditingWatermarkId(id);
                                  setWatermarkBackup(annotations.find(a => a.id === id) || null);
                                  setShowWatermarkModal(true);
                                }
                              }}
                              onReplaceSignature={(id) => {
                                setReplacingSignatureId(id);
                                setShowSignaturePad(true);
                              }}
                              editingWatermarkId={editingWatermarkId}
                              zoom={zoom}
                              rotation={rotation}
                              highlightColor={highlightColor}
                              highlightThickness={highlightThickness}
                              isTextOnlyHighlight={isTextOnlyHighlight}
                              isEraserActive={isEraserActive}
                              currentPage={currentPage}
                              isDocumentRendered={isDocumentRendered}
                              {...extraProps}
                            >
                              {content}
                            </AnnotationLayer>
                          )}
                        />
                      </div>

                    </>
                  )}
                </div>
              </div>
            </div>

            {/* ── Right: Overview + Actions ── */}
            {showWatermarkModal && editingWatermarkId ? (
              <WatermarkSidebar
                key={editingWatermarkId}
                initialData={annotations.find(a => a.id === editingWatermarkId)}
                isOpen={showWatermarkModal}
                onClose={() => {
                  if (editingWatermarkId === 'draft-watermark') {
                    setAnnotations(prev => prev.filter(a => a.id !== 'draft-watermark'));
                    APIbridge.logDocumentAnnotation(id, { actionDescription: 'Cancelled Annotation Changes', annotationType: 'watermark' });
                  } else if (watermarkBackup) {
                    setAnnotations(prev => prev.map(a => a.id === editingWatermarkId ? watermarkBackup : a));
                    APIbridge.logDocumentAnnotation(id, { actionDescription: 'Cancelled Annotation Changes', annotationType: 'watermark' });
                  }
                  setShowWatermarkModal(false);
                  setEditingWatermarkId(null);
                  setWatermarkBackup(null);
                  setActiveTool(null);
                }}
                onAdd={handleAddAnnotation}
                onChange={(data) => {
                  setAnnotations(prev => {
                    const existing = prev.find(a => a.id === editingWatermarkId);
                    const next = existing
                      ? prev.map(a => a.id === editingWatermarkId ? { ...a, ...data } : a)
                      : [...prev, { id: editingWatermarkId, ...data }];
                    if (doc?.name) {
                      localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
                    }
                    return next;
                  });
                }}
                onSave={() => {
                  if (editingWatermarkId === 'draft-watermark') {
                    setAnnotations(prev => {
                      const next = prev.map(a => a.id === 'draft-watermark' ? { ...a, id: Date.now() } : a);
                      if (doc?.name) localStorage.setItem(`scanify_annotations_${doc.name}`, JSON.stringify(next.filter(a => a.id !== 'draft-watermark')));
                      return next;
                    });
                    APIbridge.logDocumentAnnotation(id, { actionDescription: 'Applied Watermark', annotationType: 'watermark' });
                  } else {
                    APIbridge.logDocumentAnnotation(id, {
                      actionDescription: 'Saved Annotation Changes',
                      annotationType: 'watermark',
                      details: JSON.stringify({ action: 'update', type: 'watermark' })
                    });
                  }
                  setShowWatermarkModal(false);
                  setEditingWatermarkId(null);
                  setWatermarkBackup(null);
                  setActiveTool(null);
                }}
              />
            ) : (() => {
              const currentCabinet = localCabinet || (cabinets && doc?.cabinet ? cabinets.find(c => c.name === doc.cabinet) : null);
              const cabinetConfig = getCabinetConfig(currentCabinet, doc, localAgent, cabinetFeatureFlags);
              const SummaryComponent = UIComponentRegistry.SummaryLayouts[cabinetConfig.review_layout] || KpManishDocumentSummary;
              return (
                <ErrorBoundary>
                  <SummaryComponent
                    schema={cabinetSchema}
                    doc={doc} editFields={editFields} showVersioningUI={showVersioningUI} uploading={uploading} fileInputRef={fileInputRef} handleFileUpload={handleFileUpload} setShowVersions={setShowVersions} setShowHistoryModal={(val) => { if (val) setHistoryModalMode('workflow'); setShowHistoryModal(val); }}
                    confidenceValue={confidenceValue} removeTag={removeTag} newTag={newTag} setNewTag={setNewTag} addTag={addTag} displayedDocumentType={displayedDocumentType} cabinets={cabinets} formatDateTime={formatDateTime} setSaveAttempted={() => { }} setEditMode={(val) => setEditMode(val)}
                    activeCabinetPermissions={activeCabinetPermissions}
                    canUploadVersion={canUploadVersion}
                    isCurrentApprover={isCurrentApprover}
                    isFutureApprover={isFutureApprover}
                    isPastApprover={isPastApprover}
                    hasWorkflow={hasWorkflow}
                    hasApprovedCurrentStep={hasApprovedCurrentStep}
                    hasRejectedCurrentStep={hasRejectedCurrentStep}
                    onWorkflowAction={handleWorkflowAction}
                    canTriggerWorkflow={canTriggerWorkflow}
                    onTriggerWorkflow={handleTriggerWorkflow}
                    aiTriggering={aiTriggering}
                    isEditable={isEditable}
                  />
                </ErrorBoundary>
              );
            })()}
          </div>
        </div>
      ) : (
        /* ══ EDIT MODE ══ */
        <div className="flex flex-1 overflow-hidden flex-col">

          {/* Edit sub-header */}
          <div className="bg-slate-100 border-b border-slate-200 px-8 flex items-center justify-between flex-shrink-0 relative" style={{ height: 64 }}>
            <div className="flex items-center gap-3">
              {previewTab === 'file' && totalPages > 1 && (
                <div className="flex items-center gap-2 bg-white px-2 py-1.5 rounded-full border border-slate-200 shadow-sm mr-2">
                  <Tooltip content={continuousScroll ? "Continuous Scroll Mode" : "Single Page Mode"}>
                    <button
                      onClick={() => setContinuousScroll(!continuousScroll)}
                      className={`p-1 rounded-full transition-all flex items-center justify-center w-7 h-7 shadow-sm border border-slate-100 ${continuousScroll ? 'bg-[#0B132B] text-white hover:bg-[#1a2542] hover:border-slate-300' : 'bg-white text-slate-600 hover:text-[#0B132B] hover:border-slate-300'} hover:shadow-md`}
                      aria-label={continuousScroll ? "Continuous Scroll Mode" : "Single Page Mode"}
                    >
                      {continuousScroll ? <MoveVertical size={14} strokeWidth={2.5} /> : <MoveHorizontal size={14} strokeWidth={2.5} />}
                    </button>
                  </Tooltip>
                  {!continuousScroll && (
                    <>
                      <div className="w-px h-4 bg-slate-200 mx-1"></div>
                      <button
                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                        disabled={currentPage <= 1}
                        className={`p-1 rounded-full transition-all flex items-center justify-center w-7 h-7 bg-white shadow-sm border border-slate-100 ${currentPage <= 1 ? 'text-slate-300 cursor-not-allowed opacity-70' : 'text-slate-600 hover:text-[#0B132B] hover:border-slate-300 hover:shadow-md'}`}
                      >
                        <ChevronLeft size={14} strokeWidth={3} />
                      </button>
                      <span className="text-[11px] font-black tracking-widest text-[#0B132B] px-1 whitespace-nowrap">Page {currentPage}/{totalPages}</span>
                      <button
                        onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage >= totalPages}
                        className={`p-1 rounded-full transition-all flex items-center justify-center w-7 h-7 bg-white shadow-sm border border-slate-100 ${currentPage >= totalPages ? 'text-slate-300 cursor-not-allowed opacity-70' : 'text-slate-600 hover:text-[#0B132B] hover:border-slate-300 hover:shadow-md'}`}
                      >
                        <ChevronRight size={14} strokeWidth={3} />
                      </button>
                    </>
                  )}
                </div>
              )}
              {/* Zoom Controls */}
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1 shadow-xs">
                <Tooltip content="Zoom Out">
                  <button
                    onClick={() => setZoom(z => Math.max(0.3, Number((z - 0.15).toFixed(2))))}
                    disabled={zoom <= 0.3}
                    className="w-7 h-7 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                    aria-label="Zoom Out"
                  >
                    <ZoomOut size={14} strokeWidth={2.5} />
                  </button>
                </Tooltip>
                <span className="text-xs font-bold text-slate-700 min-w-[42px] text-center select-none">
                  {Math.round(zoom * 100)}%
                </span>
                <Tooltip content="Zoom In">
                  <button
                    onClick={() => setZoom(z => Math.min(3.0, Number((z + 0.15).toFixed(2))))}
                    disabled={zoom >= 3.0}
                    className="w-7 h-7 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                    aria-label="Zoom In"
                  >
                    <ZoomIn size={14} strokeWidth={2.5} />
                  </button>
                </Tooltip>
                {Math.abs(zoom - 1) >= 0.01 && (
                  <Tooltip content="Reset View / Fit to Document">
                    <button
                      onClick={() => setZoom(1)}
                      className="w-7 h-7 ml-0.5 flex items-center justify-center text-indigo-600 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded transition-all shadow-xs"
                      aria-label="Fit Document"
                    >
                      <Maximize size={13} strokeWidth={2.5} />
                    </button>
                  </Tooltip>
                )}
              </div>

              {/* Rotate Control */}
              {['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'tif', 'svg', 'docx'].includes(getCleanExtension(doc?.document_name).toLowerCase()) && (
                <Tooltip content="Rotate Document">
                  <button
                    onClick={handleRotate}
                    className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 rounded-lg shadow-xs transition-colors ml-1"
                    aria-label="Rotate Document"
                  >
                    <RotateCw size={14} strokeWidth={2.2} />
                  </button>
                </Tooltip>
              )}
            </div>
            <div className="flex items-center gap-2.5 absolute left-[75%] -translate-x-1/2 whitespace-nowrap flex-nowrap">
              <>
                {isErpPushRejected ? (
                  <div className="flex items-center gap-2">
                    <div className="bg-rose-100 px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-rose-800 border border-rose-300 flex items-center gap-1.5 transition-all whitespace-nowrap" title="Unable to push: Rejected by approver">
                      <XCircle size={13} /> PUSH REJECTED (Rejected by approver)
                    </div>
                    <button
                      onClick={() => setEditMode(false)}
                      className="px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <X size={13} className="text-slate-500" />
                      <span>CLOSE</span>
                    </button>
                  </div>
                ) : isRejected ? (
                  <>
                    <div className="bg-red-600 px-5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg text-white shadow-xs flex items-center gap-1.5 transition-all cursor-default whitespace-nowrap">
                      <XCircle size={13} /> DOCUMENT REJECTED
                    </div>
                  </>
                ) : isQCDone ? (
                  <>
                    <div className="bg-emerald-600 px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-white shadow-xs flex items-center gap-1.5 transition-all opacity-80 cursor-default whitespace-nowrap">
                      <CheckCircle2 size={13} /> QC DONE
                    </div>

                    {/* Unified Export Dropdown */}
                    <div
                      className="relative group"
                      onMouseEnter={() => setShowExportMenu(true)}
                      onMouseLeave={() => setShowExportMenu(false)}
                    >
                      <button
                        onClick={() => setShowExportMenu(!showExportMenu)}
                        className="px-3 py-1 h-8 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-lg shadow-xs flex items-center gap-1.5 transition-all whitespace-nowrap"
                        aria-label="Export Document"
                      >
                        <Download size={13} className="text-slate-500" />
                        <span>EXPORT</span>
                        <ChevronDown size={11} className={`text-slate-400 transition-transform duration-200 ${showExportMenu ? 'rotate-180' : ''}`} />
                      </button>

                      {showExportMenu && (
                        <div className="absolute right-0 top-full pt-1.5 w-40 z-50 animate-fadeIn">
                          <div className="bg-white border border-slate-200 rounded-xl shadow-xl py-1 overflow-hidden">
                            <button
                              onClick={() => {
                                handleExport('excel');
                                setShowExportMenu(false);
                              }}
                              className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 flex items-center gap-2 transition-colors"
                            >
                              <FileSpreadsheet size={13} className="text-emerald-600" />
                              <span>Export in Excel</span>
                            </button>
                            <button
                              onClick={() => {
                                handleExport('json');
                                setShowExportMenu(false);
                              }}
                              className="w-full px-3 py-1.5 text-left text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2 transition-colors border-t border-slate-100"
                            >
                              <FileCode size={13} className="text-blue-600" />
                              <span>Export in JSON</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    {!isTwoWayMatchingEnabled && (
                      (doc?.erp_posted_status === 'POSTED' || erpPostingStatus === 'posted' || wfStatusLower === 'pushed to erp' || wfStatusLower === 'erp pushed') ? (
                        <div className="bg-emerald-100 px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-emerald-800 border border-emerald-300 flex items-center gap-1.5 transition-all opacity-90 whitespace-nowrap">
                          <CheckCircle2 size={13} /> POSTED ✓ {doc?.erp_doc_num ? `(SAP DocNum: ${doc.erp_doc_num})` : ''}
                        </div>
                      ) : (doc?.workflow_status === 'Rejected' || doc?.workflow_status === 'ERP Push Rejected') ? (
                        <div className="bg-rose-100 px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-rose-800 border border-rose-300 flex items-center gap-1.5 transition-all whitespace-nowrap" title="Failed to push: Rejected by approver">
                          <XCircle size={13} /> PUSH REJECTED (Rejected by approver)
                        </div>
                      ) : doc?.workflow_status === 'Pending Approval' ? (
                        <div className="bg-amber-100 px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-amber-800 border border-amber-300 flex items-center gap-1.5 transition-all whitespace-nowrap">
                          <Clock size={13} /> PENDING APPROVAL
                        </div>
                      ) : (
                        <button
                          onClick={handlePostErp}
                          disabled={erpPostingStatus === 'posting'}
                          className={`px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-white shadow-xs flex items-center gap-1.5 transition-all whitespace-nowrap ${erpPostingStatus === 'posting' ? 'bg-slate-400 cursor-default' : (erpPostingStatus === 'error' || wfStatusLower === 'erp push failed') ? 'bg-orange-500 hover:bg-orange-600' : 'bg-[#0B132B] hover:bg-[#1a2542]'}`}
                        >
                          {erpPostingStatus === 'posting' ? (
                            <><RotateCw size={13} className="animate-spin" /> POSTING...</>
                          ) : (erpPostingStatus === 'error' || wfStatusLower === 'erp push failed') ? (
                            <><Upload size={13} /> RETRY POST ERP</>
                          ) : (
                            <><Upload size={13} /> POST ERP</>
                          )}
                        </button>
                      )
                    )}
                    <button
                      onClick={() => navigate(-1)}
                      className="px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <ChevronLeft size={13} className="text-slate-500" />
                      <span>BACK</span>
                    </button>
                  </>
                ) : (
                  <>
                    {isEditable ? (
                      <>
                        {!hasRunningWorkflow && (
                          <button
                            onClick={() => {
                              const { changedFields } = computeChangedFields(editFields, originalEditFields, deletedOriginalLineIndices);
                              setQcHasChanges(changedFields.length > 0 || deletedOriginalLineIndices.length > 0);
                              setShowQCPopup(true);
                            }}
                            disabled={saving}
                            className="px-4 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-white shadow-xs flex items-center gap-1.5 transition-all bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-default whitespace-nowrap"
                          >
                            <CheckCircle2 size={13} /> Confirm QC
                          </button>
                        )}
                        <button onClick={() => {
                          setEditFields(originalEditFields.map(f => ({ ...f })));
                          setDeletedOriginalLineIndices([]);
                          setEditMode(false);
                        }}
                          className="px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-xs whitespace-nowrap">
                          Cancel
                        </button>
                        <button onClick={saveFields} disabled={saving}
                          className="px-4 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-white shadow-xs flex items-center gap-1.5 transition-all bg-primary-900 hover:bg-primary-800 disabled:opacity-50 whitespace-nowrap">
                          {saving ? <RotateCw size={13} className="animate-spin" /> : <Save size={13} />} {saving ? 'Saving…' : 'Save'}
                        </button>
                      </>
                    ) : (
                      <div className="mr-8 flex items-center gap-2">
                        {wfStatusLower === 'pending approval' ? (
                          <div className="bg-amber-100 px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg text-amber-800 border border-amber-300 flex items-center gap-1.5 transition-all whitespace-nowrap">
                            <Clock size={13} /> PENDING APPROVAL
                          </div>
                        ) : (
                          <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md bg-amber-50 text-amber-700 border border-amber-200/60">
                            View Only
                          </span>
                        )}
                        <button onClick={() => setEditMode(false)}
                          className="px-3 py-1 h-8 text-[11px] font-bold uppercase tracking-wider rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap">
                          <X size={13} className="text-slate-500" />
                          <span>CLOSE</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            </div>
          </div>

          <div className="flex flex-1 min-h-0 overflow-hidden">

            {/* ── Left: Document Viewer / Template Preview ── */}
            <div className="flex-1 w-1/2 min-w-0 min-h-0 flex flex-col overflow-hidden" style={{ minWidth: 0 }}>
              <div className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden relative">

                <div className="flex-1 min-w-0 min-h-0 flex items-stretch justify-center p-2 overflow-hidden bg-slate-100">
                  <div className="w-full h-full min-w-0 min-h-0 flex items-stretch justify-center">
                    <DocumentPreview
                      fileUrl={`/api/documents/${doc.name}/download?inline=true`}
                      title={doc?.document_name || doc?.name || 'Document'}
                      ext={getCleanExtension(doc?.document_name)}
                      emailSubject={doc.email_subject}
                      emailBody={doc.email_body}
                      className="h-full w-full"
                      activeTab={previewTab}
                      onChangeTab={setPreviewTab}
                      page={currentPage}
                      continuousScroll={continuousScroll}
                      onLoadSuccess={({ numPages }) => setTotalPages(numPages)}
                      onRenderSuccess={() => setIsDocumentRendered(true)}
                      zoom={zoom}
                      rotation={rotation}
                      annotationWrapper={(content, extraProps = {}) => (
                        <AnnotationLayer
                          annotations={annotations}
                          activeTool={activeTool}
                          onAddAnnotation={handleAddAnnotation}
                          onUpdateAnnotation={handleUpdateAnnotation}
                          onDeleteAnnotation={handleDeleteAnnotation}
                          onEdit={(id, type) => {
                            if (type === 'signature' || type === 'stamp' || type === 'drawing') {
                              setEditingSignatureId(id);
                              setShowSignaturePad(true);
                            } else {
                              setEditingWatermarkId(id);
                              setWatermarkBackup(annotations.find(a => a.id === id) || null);
                              setShowWatermarkModal(true);
                            }
                          }}
                          onReplaceSignature={(id) => {
                            setReplacingSignatureId(id);
                            setShowSignaturePad(true);
                          }}
                          editingWatermarkId={editingWatermarkId}
                          zoom={zoom}
                          rotation={rotation}
                          highlightColor={highlightColor}
                          highlightThickness={highlightThickness}
                          isTextOnlyHighlight={isTextOnlyHighlight}
                          isEraserActive={isEraserActive}
                          currentPage={currentPage}
                          isDocumentRendered={isDocumentRendered}
                          {...extraProps}
                        >
                          {content}
                        </AnnotationLayer>
                      )}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ── Right: Edit Form ── */}
            <div className="flex-1 w-1/2 bg-slate-100 overflow-y-auto flex-shrink-0 border-l border-slate-200 pb-6">
              {(() => {
                const currentCabinet = localCabinet || (cabinets && doc?.cabinet ? cabinets.find(c => c.name === doc.cabinet) : null);
                const cabinetConfig = getCabinetConfig(currentCabinet, doc, localAgent, cabinetFeatureFlags);
                const ReviewComponent = UIComponentRegistry.ReviewLayouts[cabinetConfig.review_layout] || KpManishExtractionReview;

                return (
                  <ErrorBoundary>
                    <ReviewComponent
                      schema={cabinetSchema}
                      doc={doc}
                      docType={docType}
                      extraction={extraction}
                      editFields={editFields}
                      setEditFields={setEditFields}
                      onDeleteLineItem={handleDeleteLineItem}
                      onUndoDeleteLineItem={handleUndoDeleteLineItem}
                      confidenceValue={confidenceValue}
                      confidenceReason={confidenceReason}
                      handleFieldChange={handleFieldChange}
                      getFieldMetadata={getFieldMetadata}
                      saveAttempted={false}
                      formatDateTime={formatDateTime}
                      activeLineItemIndex={activeLineItemIndex}
                      setActiveLineItemIndex={setActiveLineItemIndex}
                      lookupField={lookupField}
                      isEditable={isEditable}
                      isQCDone={isQCDone}
                      responseValue={responseValue}
                      lineItems={lineItems}
                      responseLineItems={responseLineItems}
                      assets={assets}
                      responseAssets={responseAssets}
                      activeAssetIndex={activeAssetIndex}
                      setActiveAssetIndex={setActiveAssetIndex}
                    />
                  </ErrorBoundary>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* QC Confirmation Modal */}
      {showQCPopup && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={() => setShowQCPopup(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 size={24} />
              </div>
              <h3 className="text-lg font-black text-slate-800 mb-2">Quality Check</h3>
              {qcHasChanges ? (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800 mb-2 flex items-start gap-2">
                  <span className="text-lg">⚠️</span>
                  <span>Some changes have been made to the invoice fields. You have unsaved changes.</span>
                </div>
              ) : (
                <p className="text-sm text-slate-600">
                  Quality check for this document completed. We cannot edit the document after this.
                </p>
              )}
            </div>
            <div className="bg-slate-50 px-6 py-4 flex flex-col gap-2 border-t border-slate-100">
              {qcHasChanges ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={qcSaving}
                    onClick={() => handleQCApprove(true)}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
                  >
                    {qcSaving ? <RotateCw size={12} className="animate-spin" /> : <Save size={12} />}
                    Save and Complete QC
                  </button>
                  <button
                    disabled={qcSaving}
                    onClick={() => handleQCApprove(false)}
                    className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5"
                  >
                    Complete QC without Saving
                  </button>
                </div>
              ) : (
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setShowQCPopup(false)}
                    className="px-4 py-2 text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={qcSaving}
                    onClick={() => handleQCApprove(false)}
                    className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5"
                  >
                    {qcSaving && <RotateCw size={14} className="animate-spin" />}
                    Confirm QC
                  </button>
                </div>
              )}
              {qcHasChanges && (
                <button
                  onClick={() => setShowQCPopup(false)}
                  className="w-full py-2 mt-1 text-sm font-bold text-slate-500 hover:text-slate-800 transition-colors text-center"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {processingState.active && (
        <ProgressModal
          state={processingState}
          onClose={() => window.location.reload()}
        />
      )}
      {/* History Modal */}
      <DocumentHistoryTimeline
        documentName={doc?.document_name || doc?.name || id}
        documentId={id}
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        mode={historyModalMode}
        isSplitDoc={isSplitDoc}
        isFailedDoc={isFailed}
        canTriggerWorkflow={canTriggerWorkflow}
        onTriggerWorkflow={handleTriggerWorkflow}
        aiTriggering={aiTriggering}
        onDecisionComplete={async () => {
          await loadWorkflowContext();
          await loadData();
        }}
      />

      <ShareDocumentModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        documentId={id}
        documentName={doc?.document_name || doc?.name}
        annotations={annotations}
      />

      {/* Delete Document Confirmation */}
      <ConfirmDialog
        open={showDeleteDocConfirm}
        title="Move document to trash?"
        message={`Are you sure you want to move "${doc?.document_name || doc?.name || 'this document'}" to trash? You can restore it later from the Trash page.`}
        confirmLabel="Move to Trash"
        cancelLabel="Cancel"
        tone="rose"
        onConfirm={handleDeleteDocument}
        onCancel={() => setShowDeleteDocConfirm(false)}
      />

      {/* File Versions Modal */}
      {showVersions && (
        <VersionHistoryModal
          versions={versions}
          onClose={() => setShowVersions(false)}
          documentId={id}
          documentName={doc?.document_name}
          activeCabinetPermissions={activeCabinetPermissions}
          versionControl={localCabinet?.version_control || (cabinets && doc?.cabinet ? cabinets.find(c => c.name === doc.cabinet)?.version_control : null) || 'Based on numbering'}
          onVersionDeleted={async () => {
            await loadData();
          }}
          showToast={showToast}
          onPermissionError={(msg) =>
            setPermissionDialog({ title: 'Download Restricted', message: msg })
          }
          navigate={navigate}
        />
      )}
      <DocumentReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        doc={doc}
        schema={cabinetSchema}
        extraction={extraction}
        editFields={editFields}
        activeTemplate={activeTemplate}
      />
      <ConfirmDialog
        open={Boolean(permissionDialog)}
        title={permissionDialog?.title || 'Permission Restricted'}
        message={permissionDialog?.message || ''}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setPermissionDialog(null)}
        onCancel={() => setPermissionDialog(null)}
      />
      {doc && (
        <SapSalesOrderModal
          isOpen={showSapModal}
          onClose={() => setShowSapModal(false)}
          documentId={id}
          extractedData={Object.fromEntries(editFields.map(f => [f.key, f.value]))}
          onSuccess={() => { setShowSapModal(false); loadData(); }}
          documentType={docType}
          workflowStatus={doc.workflow_status}
          tags={doc.tags}
        />
      )}
      {showSignaturePad && (
        <SignaturePad
          onClose={() => {
            setShowSignaturePad(false);
            setActiveTool(null);
          }}
          onSave={handleSaveSignature}
        />
      )}

      {alertModal.isOpen && (
        <div
          className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          onClick={() => setAlertModal({ isOpen: false, title: '', message: '' })}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b bg-rose-50 border-rose-100">
              <h3 className="text-lg font-black uppercase tracking-tight flex items-center gap-2 text-rose-700">
                <AlertCircle size={18} />
                {alertModal.title}
              </h3>
            </div>
            <div className="p-6 text-sm text-slate-700 whitespace-pre-wrap">
              {alertModal.message}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                onClick={() => setAlertModal({ isOpen: false, title: '', message: '' })}
                className="px-6 py-2 rounded-lg text-xs font-black uppercase tracking-widest text-white shadow-md transition-all bg-rose-600 hover:bg-rose-700"
              >
                Close
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {workflowModal.isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col"
          >
            <div className={`p-4 border-b ${workflowModal.action === 'approve' ? 'bg-emerald-50 border-emerald-100' : 'bg-rose-50 border-rose-100'}`}>
              <h3 className={`text-lg font-black uppercase tracking-tight flex items-center gap-2 ${workflowModal.action === 'approve' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {workflowModal.action === 'approve' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                {workflowModal.action === 'approve' ? 'Approve Document' : 'Reject Document'}
              </h3>
            </div>
            <div className="p-4">
              <label className="block text-xs font-bold text-slate-700 mb-2 uppercase tracking-wider">
                Add Comment {workflowModal.action === 'reject' ? '(Required)' : '(Optional)'}
              </label>
              <textarea
                value={workflowComment}
                onChange={e => setWorkflowComment(e.target.value)}
                className="w-full h-24 p-3 border border-slate-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder={`Type your ${workflowModal.action} comment here...`}
              />
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                onClick={() => setWorkflowModal({ isOpen: false, action: null })}
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={executeWorkflowAction}
                disabled={saving || (workflowModal.action === 'reject' && !workflowComment.trim())}
                className={`px-6 py-2 rounded-lg text-xs font-black uppercase tracking-widest text-white shadow-md transition-all flex items-center gap-2 ${workflowModal.action === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  } disabled:opacity-50 disabled:cursor-default`}
              >
                {saving ? <RotateCw size={14} className="animate-spin" /> : null}
                Confirm {workflowModal.action}
              </button>
            </div>
          </motion.div>
        </div>
      )}

    </div>
  );
}

function ProgressModal({ state, onClose }) {
  const isFinished = state.upload === 'done' && (state.extraction === 'done' || state.extraction === 'error');
  const isError = state.upload === 'error' || (state.extraction === 'error' && state.upload !== 'done');

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-8 pt-8 pb-6 text-center">
          <div className={`w-20 h-20 rounded-3xl mx-auto mb-6 flex items-center justify-center transition-colors shadow-xl ${isFinished ? 'bg-emerald-500 text-white' : 'bg-primary-500 text-white'}`}>
            {isFinished ? <CheckCircle2 size={40} /> : <RotateCw size={40} className="animate-spin" />}
          </div>
          <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight">Process Workspace</h2>
          <p className="text-slate-500 text-xs font-bold mt-1 uppercase tracking-widest">{state.message}</p>
        </div>

        {/* Stages */}
        <div className="px-8 pb-8 space-y-4">
          <StageItem
            label="Securing Document Storage"
            sub="Uploading and encrypting blob"
            status={state.upload}
          />
          <StageItem
            label="AI Intelligence Analysis"
            sub="Extracting structured metadata"
            status={state.extraction}
          />
        </div>

        {/* Footer */}
        {(isFinished || isError) && (
          <div className="px-8 pb-8 flex flex-col gap-3">
            <button
              onClick={onClose}
              className={`w-full py-4 rounded-2xl text-sm font-black uppercase tracking-widest shadow-lg transition-all active:scale-95 ${isError ? 'bg-rose-500 text-white hover:bg-rose-600' : 'bg-emerald-500 text-white hover:bg-emerald-600'}`}
            >
              {isError ? 'Close & Retry' : 'Process Finalized — Sync Data'}
            </button>
            <p className="text-[10px] text-slate-500 font-bold text-center uppercase tracking-widest">User confirmation required to close workspace</p>
          </div>
        )}
      </motion.div>
    </div>
  );
}

function StageItem({ label, sub, status }) {
  const isActive = status === 'running';
  const isDone = status === 'done';
  const isError = status === 'error';

  return (
    <div className={`flex items-center gap-4 p-4 rounded-2xl border transition-all ${isActive ? 'bg-primary-500/10 border-primary-400/20' : isDone ? 'bg-emerald-500/10 border-emerald-400/20' : 'bg-slate-50 border-slate-200'}`}>
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${isActive ? 'bg-primary-500 text-white' : isDone ? 'bg-emerald-500 text-white' : isError ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
        {isActive ? <RotateCw size={14} className="animate-spin" /> : isDone ? <CheckCircle2 size={16} /> : isError ? <AlertCircle size={16} /> : <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-xs font-black uppercase tracking-widest ${isActive ? 'text-slate-800' : isDone ? 'text-emerald-700' : 'text-slate-500'}`}>{label}</p>
        <p className="text-[10px] text-slate-500 font-bold mt-0.5 truncate">{isDone ? 'Success' : isActive ? 'Active...' : isError ? 'Failed' : 'Pending queue'}</p>
      </div>
    </div>
  );
}

function VersionHistoryModal({ versions, onClose, documentId, documentName, activeCabinetPermissions, versionControl, onVersionDeleted, showToast, onPermissionError, navigate }) {
  const [downloadingVer, setDownloadingVer] = useState(null);
  const [downloadSuccessVer, setDownloadSuccessVer] = useState(null);
  const [versionToDelete, setVersionToDelete] = useState(null);
  const [deletingVer, setDeletingVer] = useState(null);

  const isMajorMinorMode = String(versionControl || '').toLowerCase().includes('minor') || String(versionControl || '').toLowerCase().includes('major');
  const isTimestampMode = String(versionControl || '').toLowerCase().includes('timestamp');

  const handleDeleteVersion = async () => {
    if (!versionToDelete) return;
    const v = versionToDelete;
    const vNum = v.version_number || 1;
    setVersionToDelete(null);
    setDeletingVer(vNum);
    try {
      const res = await APIbridge.deleteVersion(documentId, vNum);
      if (res?.isDocumentDeleted) {
        const trashedUndo = savePendingTrashUndo([documentId], '1 document moved to trash.');
        onClose();
        if (navigate) {
          navigate('/documents', { state: { trashedUndo } });
        }
      } else {
        showToast?.(`Version ${vNum} deleted successfully`, 'success');
        if (onVersionDeleted) {
          await onVersionDeleted();
        }
      }
    } catch (err) {
      console.error('Failed to delete version', err);
      showToast?.(err.response?.data?.message || 'Failed to delete version', 'error');
    } finally {
      setDeletingVer(null);
    }
  };

  const handleDownloadVersion = async (e, v) => {
    e.preventDefault();
    e.stopPropagation();
    const vNum = v.version_number || 1;
    setDownloadingVer(vNum);
    try {
      await APIbridge.downloadVersion(
        documentId,
        vNum,
        v.file_name || documentName || `document_${documentId}_v${vNum}`
      );
      setDownloadSuccessVer(vNum);
      setTimeout(() => setDownloadSuccessVer(null), 2000);
    } catch (err) {
      console.error('Failed to download version', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to download document version';
      if (onPermissionError) {
        onPermissionError(msg);
      } else {
        showToast?.(msg, 'error');
      }
    } finally {
      setDownloadingVer(null);
    }
  };

  const formatVersionTag = (v) => {
    const num = Number(v.version_number) || 1;
    if (isMajorMinorMode) {
      // v1 is v1.0, v2 is v1.1, v3 is v1.2, etc.
      const minor = num - 1;
      const tag = `1.${minor}`;
      return {
        badge: `v${tag}`,
        title: `Version ${tag}`
      };
    }
    if (isTimestampMode && v.upload_date) {
      try {
        const d = new Date(v.upload_date);
        if (!isNaN(d.getTime())) {
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          const hh = String(d.getHours()).padStart(2, '0');
          const min = String(d.getMinutes()).padStart(2, '0');
          const ss = String(d.getSeconds()).padStart(2, '0');
          const ts = `${yyyy}${mm}${dd}${hh}${min}${ss}`;
          return {
            badge: `v${ts}`,
            title: `Version ${ts}`
          };
        }
      } catch (e) { }
    }
    return {
      badge: `v${num}`,
      title: `Version ${num}`
    };
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <ConfirmDialog
        open={!!versionToDelete}
        title={`Delete Version ${versionToDelete?.version_number || ''}?`}
        message={
          versions.length <= 1
            ? `Version ${versionToDelete?.version_number} is the only version of this document. Deleting it will move the entire document to Trash. Continue?`
            : `Are you sure you want to delete Version ${versionToDelete?.version_number}? This action cannot be undone.`
        }
        confirmLabel={versions.length <= 1 ? "Move to Trash" : "Delete Version"}
        cancelLabel="Cancel"
        tone="rose"
        onConfirm={handleDeleteVersion}
        onCancel={() => setVersionToDelete(null)}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden"
      >
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200" style={{ background: '#ffffff' }}>
          <div className="flex items-center gap-3 text-slate-800">
            <History size={18} className="text-slate-600" />
            <span className="text-sm font-black uppercase tracking-widest">Document File Versions</span>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-800 transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-2 max-h-[60vh] overflow-y-auto custom-scrollbar">
          {versions.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs font-semibold">No history available.</div>
          ) : (
            <div className="space-y-1">
              {versions.map((v, i) => {
                const { badge, title } = formatVersionTag(v);
                return (
                  <div key={v.version_number || v.id || i} className={`p-4 rounded-xl flex items-center justify-between group transition-colors ${v.is_current ? 'bg-primary-500/10' : 'hover:bg-slate-50'}`}>
                    <div className="flex items-center gap-4">
                      <div className={`min-w-8 h-8 px-2 rounded-lg flex items-center justify-center text-[10px] font-black ${v.is_current ? 'bg-primary-500 text-slate-800 shadow-lg shadow-primary-500/20' : 'bg-slate-100 text-slate-500'}`}>
                        {badge}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-800">{title}</p>
                          {v.is_current && <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[8px] font-black uppercase tracking-widest">Current</span>}
                        </div>
                        <div className="flex items-center gap-3 mt-0.5">
                          <p className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                            <CalendarDays size={10} /> {v.upload_date ? formatDateTime(v.upload_date) : 'Unknown Date'}
                          </p>
                          <p className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                            <User size={10} /> {v.uploaded_by ? v.uploaded_by.split('@')[0] : 'System'}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {(!activeCabinetPermissions || activeCabinetPermissions.can_download) && (
                        <button
                          type="button"
                          disabled={downloadingVer === (v.version_number || 1)}
                          onClick={(e) => handleDownloadVersion(e, v)}
                          className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-3xs ${downloadSuccessVer === (v.version_number || 1)
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 active:scale-95'
                            }`}
                          title="Download this version"
                        >
                          {downloadingVer === (v.version_number || 1) ? (
                            <Loader2 size={16} className="animate-spin text-slate-700" />
                          ) : downloadSuccessVer === (v.version_number || 1) ? (
                            <Check size={16} className="text-emerald-600" />
                          ) : (
                            <Download size={16} className="text-slate-600 group-hover:text-slate-900" />
                          )}
                        </button>
                      )}
                      {(!activeCabinetPermissions || activeCabinetPermissions.can_delete) && (
                        <button
                          type="button"
                          disabled={deletingVer === (v.version_number || 1)}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setVersionToDelete(v);
                          }}
                          className="p-2.5 rounded-xl border border-slate-200 bg-white text-rose-500 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 active:scale-95 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-3xs"
                          title="Delete this version"
                        >
                          {deletingVer === (v.version_number || 1) ? (
                            <Loader2 size={16} className="animate-spin text-rose-500" />
                          ) : (
                            <Trash2 size={16} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 bg-white border-t border-primary-100 flex justify-end">
          <button onClick={onClose} className="px-6 py-2 bg-white border border-primary-200 rounded-lg text-xs font-black uppercase tracking-widest text-primary-900 hover:bg-primary-50 transition-all">
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
}
