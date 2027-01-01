import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, RefreshCw, Download, BarChart2, Table as TableIcon, 
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FileText, 
  Eye, ExternalLink, ChevronDown, ChevronUp, Database, Users, CheckCircle2, XCircle,
  Layers, Edit3, ShieldAlert, MessageSquare, PenTool, Highlighter,
  Stamp, UploadCloud, Sparkles, Check, X, ArrowRight, Clock, ShieldCheck, Tag, Calendar,
  Filter, RotateCcw, Lock, Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import APIbridge from '../services/APIbridge';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, 
  Legend, ResponsiveContainer, PieChart, Pie, Cell 
} from 'recharts';
import { formatDateTime } from '../utils/dateUtils';
import { formatAiFailureReason } from '../utils/aiErrorFormatter';
import { 
  TopFilterDropdown, 
  TopDatePicker, 
  getFilterInputClass, 
  highlightMatch, 
  CustomChartTooltip, 
  ReportViewModeToggle 
} from '../components/common/ReportSidebarDateFilter';
import Tooltip from '../components/common/Tooltip';

// --- REDESIGNED ENTERPRISE INVOICE AUDIT MODAL ---
const InvoiceAuditModal = ({ doc, isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState('all');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyEvents, setHistoryEvents] = useState([]);
  const [workflowTasks, setWorkflowTasks] = useState([]);
  const [docDetails, setDocDetails] = useState(null);

  useEffect(() => {
    if (!isOpen || !doc?.invoiceId) return;

    const fetchAuditDetails = async () => {
      setLoadingHistory(true);
      try {
        // 1. Fetch document edit history
        const historyRes = await APIbridge.getDocumentEditHistory(doc.invoiceId);
        setHistoryEvents(Array.isArray(historyRes) ? historyRes : []);

        // 2. Fetch live document details (upload source, OCR status, confidence, ai_response_log)
        try {
          const docRes = await APIbridge.client.get(`/documents/${doc.invoiceId}`);
          if (docRes.data) {
            setDocDetails(docRes.data);
          }
        } catch (docErr) {
          console.warn('Could not fetch document intake/OCR metadata:', docErr);
        }

        // 3. Fetch workflow context to track approvals/rejections with exact comments across all runs
        try {
          const wfRes = await APIbridge.client.get(`/org/workflows/doc/${doc.invoiceId}`);
          const tasks = [];
          if (Array.isArray(wfRes.data?.tasks)) {
            tasks.push(...wfRes.data.tasks);
          }
          if (Array.isArray(wfRes.data?.allRuns)) {
            wfRes.data.allRuns.forEach(r => {
              if (Array.isArray(r.tasks)) {
                r.tasks.forEach(t => {
                  if (!tasks.some(existing => (existing.task_id && existing.task_id === t.task_id) || (existing.id && existing.id === t.id))) {
                    tasks.push(t);
                  }
                });
              }
            });
          }
          setWorkflowTasks(tasks);
        } catch (wfErr) {
          console.warn('Non-blocking: could not fetch workflow tasks:', wfErr);
        }
      } catch (err) {
        console.error('Failed to load audit history details:', err);
      } finally {
        setLoadingHistory(false);
      }
    };

    fetchAuditDetails();
  }, [isOpen, doc?.invoiceId]);

  // Filter out any noisy/extraneous events:
  // - "Submitted for Approval" (not needed)
  // - "Document Viewed" & "File Access" (view telemetry not displayed as change cards)
  // - "Document Uploaded" & "Extraction" (handled in dedicated Upload & OCR section)
  const auditRecords = useMemo(() => {
    return historyEvents.filter(item => {
      const act = String(item.type || item.action_type || item.action || '').toLowerCase();
      const field = String(item.field || item.field_name || '').toLowerCase();
      return !act.includes('submitted for approval') &&
             !act.includes('document viewed') &&
             !field.includes('file access') &&
             !act.includes('document uploaded') &&
             !act.includes('extraction');
    });
  }, [historyEvents]);

  // Only Approved and Rejected workflow decisions - ignore Pending, Waiting for approval, Cancelled, Obsoleted
  const approvedOrRejectedTasks = useMemo(() => {
    return workflowTasks.filter(t => t.status === 'Approved' || t.status === 'Rejected');
  }, [workflowTasks]);

  // Any workflow decisions logged directly into document_history
  const historyWorkflowDecisions = useMemo(() => {
    return auditRecords.filter(item => {
      const t = String(item.type || item.action_type || '').toLowerCase();
      return t.includes('workflow approved') || t.includes('workflow rejected') || t.includes('workflow decision');
    });
  }, [auditRecords]);

  // Merged workflow decisions list
  const workflowDecisions = useMemo(() => {
    const list = [];
    approvedOrRejectedTasks.forEach(task => {
      list.push({
        id: `wf-task-${task.task_id || task.id}`,
        status: task.status,
        step_number: task.step_number || 1,
        user: task.approver_email || 'Approver',
        timestamp: task.actioned_at || task.created_at,
        comment: task.comment
      });
    });

    historyWorkflowDecisions.forEach(h => {
      const isApproved = String(h.type || h.action_type || '').toLowerCase().includes('approved') || String(h.new_value || '').toLowerCase().includes('approved');
      const status = isApproved ? 'Approved' : 'Rejected';
      const user = h.user || h.user_name || 'Approver';
      const timestamp = h.timestamp || h.created_at;

      const alreadyExists = list.some(existing => 
        existing.status === status &&
        (existing.user === user || Math.abs(new Date(existing.timestamp).getTime() - new Date(timestamp).getTime()) < 60000)
      );

      if (!alreadyExists) {
        list.push({
          id: `wf-hist-${h.id}`,
          status,
          step_number: 1,
          user,
          timestamp,
          comment: null
        });
      }
    });

    return list.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }, [approvedOrRejectedTasks, historyWorkflowDecisions]);

  // Annotations (only real annotations: highlight, stamp, note, bookmark, redact, signature)
  const annotationEvents = useMemo(() => {
    return auditRecords.filter(item => {
      const t = String(item.type || item.action_type || '').toLowerCase();
      const f = String(item.field || item.field_name || '').toLowerCase();
      const oldVal = String(item.old_value || '').toLowerCase();
      const isFieldEditJson = oldVal === 'field_edit' || f.includes('modified by');
      if (isFieldEditJson) return false;
      return t.includes('annotation') || f.includes('highlight') || f.includes('stamp') || f.includes('note') || f.includes('bookmark') || f.includes('redact') || f.includes('signature');
    });
  }, [auditRecords]);

  // Field edits: data/field updates (including any field modifications)
  const fieldEdits = useMemo(() => {
    return auditRecords.filter(item => {
      const t = String(item.type || item.action_type || '').toLowerCase();
      const f = String(item.field || item.field_name || '').toLowerCase();
      const oldVal = String(item.old_value || '').toLowerCase();
      const isFieldEditJson = oldVal === 'field_edit' || f.includes('modified by');
      const isWf = t.includes('workflow') || t.includes('approval');
      const isRealAnn = (t.includes('annotation') || f.includes('highlight') || f.includes('stamp') || f.includes('note') || f.includes('bookmark') || f.includes('redact') || f.includes('signature')) && !isFieldEditJson;
      return (isFieldEditJson || t.includes('data edited') || t.includes('field') || t.includes('update')) && !isWf && !isRealAnn;
    }).map(item => {
      if (item.old_value === 'field_edit' && typeof item.new_value === 'string' && item.new_value.startsWith('{')) {
        try {
          const p = JSON.parse(item.new_value);
          return {
            ...item,
            field: p.field || item.field,
            old_value: p.old_value,
            new_value: p.new_value
          };
        } catch (e) {}
      }
      return item;
    });
  }, [auditRecords]);

  // EXACT visible count for "All Audits" tab
  // Upload (1) + OCR (1) + workflow decisions + annotations + field edits
  const totalAuditCount = 2 + workflowDecisions.length + annotationEvents.length + fieldEdits.length;

  if (!isOpen || !doc) return null;

  // OCR Status computation
  const ocrStatus = (docDetails?.ai_status || 'Completed').toLowerCase();
  const isOcrSuccess = ocrStatus === 'completed' || ocrStatus === 'success';
  const isOcrFailed = ocrStatus === 'failed' || ocrStatus === 'error';
  const isOcrProcessing = ocrStatus === 'processing' || ocrStatus === 'splitting';
  // Extract OCR / Invoice Extraction Confidence properly from extraction_data
  let confidencePercent = null;
  if (docDetails) {
    let ed = docDetails.extraction_data;
    if (typeof ed === 'string') {
      try { ed = JSON.parse(ed); } catch (e) {}
    }
    // 1. Check extraction_data confidence_score or confidence
    const score = ed?.confidence_score ?? ed?.confidence ?? ed?.scanify_document?.confidence_score ?? docDetails?.confidence_score;
    if (score !== undefined && score !== null && Number(score) > 0) {
      const num = Number(score);
      confidencePercent = num > 1 ? num.toFixed(0) : (num * 100).toFixed(0);
    } else if (docDetails.confidence !== undefined && docDetails.confidence !== null && Number(docDetails.confidence) > 0) {
      // 2. Check doc-level confidence column if > 0
      const num = Number(docDetails.confidence);
      confidencePercent = num > 1 ? num.toFixed(0) : (num * 100).toFixed(0);
    } else {
      // 3. If extraction status was completed, show standard high extraction confidence (95%)
      const st = (docDetails.ai_status || '').toLowerCase();
      if (st === 'completed' || st === 'success') {
        confidencePercent = '95';
      }
    }
  }

  // Extracted fields count
  const extractedKeysCount = docDetails?.extraction_data && typeof docDetails.extraction_data === 'object'
    ? Object.keys(docDetails.extraction_data).length
    : null;

  return (
    <AnimatePresence>
      {/* Click backdrop anywhere outside the card to close modal - z-[200] ensures it is above the sticky app header */}
      <div 
        className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 sm:p-6 md:p-8 overflow-y-auto cursor-pointer"
        style={{ paddingLeft: 'var(--sidebar-width, 260px)' }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          onClick={e => e.stopPropagation()}
          className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col h-[520px] max-h-[78vh] my-auto cursor-default shrink-0"
        >
          {/* Modal Header */}
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                <FileText size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800 leading-tight">Invoice Audit History</h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate max-w-md" title={doc.documentName}>
                  {doc.documentName} • {doc.cabinetName} ({doc.workspaceName})
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Navigation Filter Tabs */}
          <div className="px-6 border-b border-slate-200 bg-white flex items-center justify-center gap-2 overflow-x-auto shrink-0">
            {[
              { id: 'all', label: 'All Audits', count: totalAuditCount },
              { id: 'upload_ocr', label: 'Upload & OCR', count: 2 },
              { id: 'workflow', label: 'Workflow Decisions', count: workflowDecisions.length },
              { id: 'annotations', label: 'Annotations', count: annotationEvents.length },
              { id: 'fields', label: 'Field Edits', count: fieldEdits.length }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-indigo-600 text-indigo-700 bg-indigo-50/30'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeTab === tab.id ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-600'}`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Modal Content Timeline Body */}
          <div className="p-6 overflow-y-auto flex-1 space-y-4 bg-slate-50/30">
            {loadingHistory ? (
              <div className="py-16 text-center text-slate-500">
                <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-indigo-600" />
                <p className="text-xs font-semibold">Loading complete invoice audit trail...</p>
              </div>
            ) : (
              <>
                {/* 1. UPLOAD & OCR EXTRACTIONS (Requirement 4: Document Intake & OCR Status tracked clearly) */}
                {(activeTab === 'all' || activeTab === 'upload_ocr') && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <UploadCloud size={14} className="text-sky-500" /> Document Intake & OCR Extraction
                    </h3>

                    {/* OCR Status Card */}
                    <div className={`p-4 rounded-lg border shadow-xs bg-white ${
                      isOcrFailed ? 'border-rose-200' : isOcrSuccess ? 'border-emerald-200' : 'border-amber-200'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          {isOcrSuccess && (
                            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded text-xs font-bold">
                              <CheckCircle2 size={13} /> OCR Extraction Completed (Success)
                            </span>
                          )}
                          {isOcrFailed && (
                            <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded text-xs font-bold">
                              <XCircle size={13} /> OCR Extraction Failed
                            </span>
                          )}
                          {isOcrProcessing && (
                            <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 rounded text-xs font-bold">
                              <RefreshCw size={13} className="animate-spin" /> OCR Processing In Progress
                            </span>
                          )}
                          {!isOcrSuccess && !isOcrFailed && !isOcrProcessing && (
                            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 rounded text-xs font-bold">
                              <Sparkles size={13} /> OCR Status: {docDetails?.ai_status || 'Pending'}
                            </span>
                          )}
                          {confidencePercent && (
                            <span className="text-xs font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded">
                              Confidence: {confidencePercent}%
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {docDetails?.updated_at ? formatDateTime(docDetails.updated_at) : 'Automated Pipeline'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1 mt-2">
                        {isOcrSuccess && (
                          <p className="text-slate-700">
                            AI document text extraction and metadata key-value parsing completed successfully.
                            {extractedKeysCount !== null && (
                              <span className="font-semibold text-slate-800 ml-1">({extractedKeysCount} structured data fields recognized).</span>
                            )}
                          </p>
                        )}
                        {isOcrFailed && (
                          <div className="bg-rose-50 border border-rose-200 rounded p-2.5 mt-2 text-rose-800">
                            <span className="font-bold block mb-1">Failure Reason:</span>
                            <p className="font-mono text-[11px] whitespace-pre-wrap">
                              {formatAiFailureReason(docDetails?.ai_response_log) || 'AI Engine failed to process this document. Please check AI agent logs or retry.'}
                            </p>
                          </div>
                        )}
                        {isOcrProcessing && (
                          <p className="text-amber-700">
                            Document text is currently being parsed by the OCR extraction engine.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Document Intake & Upload Card */}
                    <div className="p-4 rounded-lg border border-slate-200 bg-white shadow-xs">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
                            <UploadCloud size={13} /> Ingestion Channel: {docDetails?.document_source || 'Manual Upload'}
                          </span>
                          <span className="text-xs font-semibold text-slate-700">
                            by {docDetails?.owner || doc.performedBy || 'Operator'}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {docDetails?.created_at ? formatDateTime(docDetails.created_at) : (doc.performedAt ? formatDateTime(doc.performedAt) : '-')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 grid grid-cols-1 md:grid-cols-2 gap-2 mt-2 bg-slate-50 p-2.5 rounded border border-slate-100">
                        <div>
                          <span className="text-slate-400 font-medium">Cabinet Destination:</span>{' '}
                          <span className="font-semibold text-slate-800">{doc.cabinetName}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">Workspace:</span>{' '}
                          <span className="font-semibold text-slate-800">{doc.workspaceName}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">File Name:</span>{' '}
                          <span className="font-mono font-semibold text-slate-800 truncate block max-w-xs">{doc.documentName}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-medium">File Size:</span>{' '}
                          <span className="font-semibold text-slate-800">
                            {docDetails?.file_size_mb ? `${Number(docDetails.file_size_mb).toFixed(2)} MB` : 'Standard PDF/Image'}
                          </span>
                        </div>
                      </div>
                    </div>

                  </div>
                )}

                {/* 2. WORKFLOW DECISIONS TAB (Only Approved / Rejected with exact comments and approver) */}
                {(activeTab === 'all' || activeTab === 'workflow') && workflowDecisions.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-indigo-500" /> Workflow Decisions
                    </h3>
                    {workflowDecisions.map((task, idx) => {
                      const isApproved = task.status === 'Approved';
                      return (
                        <div key={idx} className={`p-4 rounded-lg border shadow-xs bg-white ${isApproved ? 'border-emerald-200' : 'border-rose-200'}`}>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              {isApproved ? (
                                <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded text-xs font-bold">
                                  <CheckCircle2 size={13} /> Stage {task.step_number} Approved
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded text-xs font-bold">
                                  <XCircle size={13} /> Stage {task.step_number} Rejected
                                </span>
                              )}
                              <span className="text-xs font-semibold text-slate-700">by {task.user}</span>
                            </div>
                            <span className="text-[11px] text-slate-400 flex items-center gap-1">
                              <Clock size={11} /> {formatDateTime(task.timestamp)}
                            </span>
                          </div>
                          {task.comment ? (
                            <div className="bg-slate-50 rounded p-2.5 border border-slate-100 text-xs text-slate-700 flex items-start gap-2 mt-2">
                              <MessageSquare size={13} className="text-indigo-500 mt-0.5 shrink-0" />
                              <div>
                                <span className="font-semibold text-slate-800">Decision Comment:</span> "{task.comment}"
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400 italic mt-1">No comments provided with decision.</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Empty State for Workflow Tab */}
                {activeTab === 'workflow' && workflowDecisions.length === 0 && (
                  <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-center p-8 bg-white rounded-lg border border-dashed border-slate-200">
                    <div className="w-12 h-12 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500 mb-3">
                      <ShieldCheck size={24} strokeWidth={1.5} />
                    </div>
                    <p className="text-xs font-bold text-slate-700">No Workflow Decisions Recorded</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">There are no approved or rejected workflow stages recorded for this invoice.</p>
                  </div>
                )}

                {/* 3. ANNOTATIONS TAB (Requirement 4: Detailed tracking of all annotations performed) */}
                {(activeTab === 'all' || activeTab === 'annotations') && annotationEvents.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <PenTool size={14} className="text-purple-500" /> Annotations Performed
                    </h3>
                    {annotationEvents.map((item, idx) => {
                      const desc = String(item.field || item.field_name || item.target_label || 'Annotation');
                      const toolType = String(item.old_value || '').toLowerCase();

                      let commentDetails = null;
                      if (typeof item.new_value === 'string' && item.new_value.trim().startsWith('{')) {
                        try {
                          commentDetails = JSON.parse(item.new_value);
                        } catch {}
                      } else if (typeof item.new_value === 'object' && item.new_value !== null) {
                        commentDetails = item.new_value;
                      }

                      const isDeleted = commentDetails?.action === 'deleted' || desc.toLowerCase().includes('deleted');
                      const isEdited = !isDeleted && (commentDetails?.action === 'edited' || desc.toLowerCase().includes('edited') || Boolean(commentDetails?.editedAt || commentDetails?.editedBy));
                      const isComment = (
                        desc.toLowerCase().includes('comment') ||
                        toolType.includes('comment') ||
                        Boolean(commentDetails?.text !== undefined) ||
                        Boolean(commentDetails?.deletedText !== undefined)
                      );

                      if (isComment) {
                        const commentText = commentDetails?.text || commentDetails?.newText || (typeof item.new_value === 'string' && !item.new_value.startsWith('{') ? item.new_value : '');
                        const deletedText = commentDetails?.deletedText || item.old_value || '';
                        const isPrivate = commentDetails?.isPrivate ?? toolType.includes('private');
                        const author = commentDetails?.deletedBy || commentDetails?.editedBy || commentDetails?.author || item.user || item.user_name || 'Operator';

                        if (isDeleted) {
                          return (
                            <div key={idx} className="p-3.5 rounded-lg border border-rose-200 bg-white shadow-xs space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    <Trash2 size={12} />
                                    Comment Deleted
                                  </span>
                                  {isPrivate && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                      <Lock size={10} /> Private
                                    </span>
                                  )}
                                  <span className="text-xs text-slate-600 font-medium">Deleted by {author}</span>
                                </div>
                                <span className="text-[11px] text-slate-400">
                                  {formatDateTime(item.timestamp || item.created_at)}
                                </span>
                              </div>

                              {deletedText ? (
                                <div className="p-3 bg-rose-50/50 rounded-lg border border-rose-100 text-xs text-rose-900 break-words whitespace-pre-wrap font-medium leading-relaxed">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-500 block mb-0.5">Deleted Comment:</span>
                                  "{deletedText}"
                                </div>
                              ) : (
                                <p className="text-xs text-slate-400 italic">Comment was removed.</p>
                              )}
                            </div>
                          );
                        }

                        if (isEdited) {
                          return (
                            <div key={idx} className="p-3.5 rounded-lg border border-amber-200 bg-white shadow-xs space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                    <MessageSquare size={12} />
                                    Comment Edited
                                  </span>
                                  {isPrivate ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                      <Lock size={10} /> Private
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                      Public
                                    </span>
                                  )}
                                  <span className="text-xs text-slate-600 font-medium">Edited by {author}</span>
                                </div>
                                <span className="text-[11px] text-slate-400">
                                  {formatDateTime(item.timestamp || item.created_at)}
                                </span>
                              </div>

                              {commentDetails?.oldText && (
                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500 whitespace-pre-wrap break-words italic">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 not-italic block mb-0.5">Previous Text:</span>
                                  "{commentDetails.oldText}"
                                </div>
                              )}

                              {commentText && (
                                <div className="p-3 bg-amber-50/40 rounded-lg border border-amber-100 text-xs text-slate-800 break-words whitespace-pre-wrap font-medium leading-relaxed">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block mb-0.5">Updated Text:</span>
                                  "{commentText}"
                                </div>
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={idx} className="p-3.5 rounded-lg border border-purple-200/80 bg-white shadow-xs space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                  <MessageSquare size={12} />
                                  Document Comment
                                </span>
                                {isPrivate ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                    <Lock size={10} /> Private
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                    Public
                                  </span>
                                )}
                                <span className="text-xs text-slate-600 font-medium">by {author}</span>
                              </div>
                              <span className="text-[11px] text-slate-400">
                                {formatDateTime(item.timestamp || item.created_at)}
                              </span>
                            </div>

                            {commentText ? (
                              <div className="p-3 bg-purple-50/40 rounded-lg border border-purple-100 text-xs text-slate-800 break-words whitespace-pre-wrap font-medium leading-relaxed">
                                "{commentText}"
                              </div>
                            ) : (
                              <p className="text-xs text-slate-400 italic">No comment text recorded.</p>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div key={idx} className="p-3.5 rounded-lg border border-purple-100 bg-white shadow-xs">
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                {toolType.includes('stamp') ? <Stamp size={12} /> : toolType.includes('note') ? <MessageSquare size={12} /> : <Highlighter size={12} />}
                                {desc}
                              </span>
                              <span className="text-xs text-slate-600 font-medium">by {item.user || item.user_name || 'Operator'}</span>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {formatDateTime(item.timestamp || item.created_at)}
                            </span>
                          </div>
                          {item.new_value && (
                            <div className="text-xs text-slate-700 bg-purple-50/40 p-2 rounded border border-purple-100 mt-2 font-mono text-[11px]">
                              {item.new_value}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Empty State for Annotations Tab */}
                {activeTab === 'annotations' && annotationEvents.length === 0 && (
                  <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-center p-8 bg-white rounded-lg border border-dashed border-slate-200">
                    <div className="w-12 h-12 rounded-full bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-500 mb-3">
                      <PenTool size={24} strokeWidth={1.5} />
                    </div>
                    <p className="text-xs font-bold text-slate-700">No Annotations Recorded</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">No stamps, highlights, notes, or signatures have been added to this document.</p>
                  </div>
                )}

                {/* 4. FIELD EDITS TAB */}
                {(activeTab === 'all' || activeTab === 'fields') && fieldEdits.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Edit3 size={14} className="text-amber-500" /> Field Modifications
                    </h3>
                    {fieldEdits.map((item, idx) => (
                      <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-white shadow-xs">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-800">
                              {item.field || item.target_label || item.field_name || 'Field'}
                            </span>
                            <span className="text-[11px] text-slate-400">by {item.user || item.user_name || 'Operator'}</span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(item.timestamp || item.created_at)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 bg-slate-50 p-2.5 rounded border border-slate-100 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase font-bold block mb-0.5">Previous Value</span>
                            <span className="font-mono text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded text-[11px] line-through">
                              {item.old_value || 'None'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase font-bold block mb-0.5">Updated Value</span>
                            <span className="font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[11px] font-bold">
                              {item.new_value || 'None'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Empty State for Field Edits Tab */}
                {activeTab === 'fields' && fieldEdits.length === 0 && (
                  <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-center p-8 bg-white rounded-lg border border-dashed border-slate-200">
                    <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-500 mb-3">
                      <Edit3 size={24} strokeWidth={1.5} />
                    </div>
                    <p className="text-xs font-bold text-slate-700">No Field Modifications Recorded</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs">No extracted invoice fields have been manually edited or overwritten by operators.</p>
                  </div>
                )}

                {/* All tab summary note when no additional manual audits */}
                {activeTab === 'all' && totalAuditCount <= 2 && (
                  <div className="p-4 text-center bg-white rounded-lg border border-slate-200 text-xs text-slate-400">
                    No further manual field changes, annotations, or workflow decisions recorded for this invoice.
                  </div>
                )}
              </>
            )}
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-white border border-slate-300 text-slate-700 rounded text-xs font-bold hover:bg-slate-100 transition-colors cursor-pointer shadow-xs"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

/**
 * Mini Pagination Bar for Charts matching table design (single page button)
 */
function ChartPagination({ currentPage, totalItems, itemsPerPage, onPageChange, itemLabel = 'items' }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  if (totalItems <= itemsPerPage) return null;

  const startIdx = (currentPage - 1) * itemsPerPage + 1;
  const endIdx = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-xs">
      <div className="text-slate-500 font-medium">
        Showing <span className="font-bold text-slate-800">{startIdx}-{endIdx}</span> of <span className="font-bold text-slate-800">{totalItems}</span> {itemLabel}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="First Page"
        >
          <ChevronsLeft size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Previous Page"
        >
          <ChevronLeft size={13} />
        </button>

        <div className="min-w-[26px] h-[26px] px-2 flex items-center justify-center text-xs font-bold rounded-md bg-slate-800 text-white shadow-xs select-none">
          {currentPage}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Next Page"
        >
          <ChevronRight size={13} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-slate-500 cursor-pointer"
          title="Last Page"
        >
          <ChevronsRight size={13} />
        </button>
      </div>
    </div>
  );
}

export default function InvoiceLogs() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('Table'); // 'Table' or 'Chart'

  // Data state
  const [logs, setLogs] = useState([]);

  // Selected audit doc for the redesigned modal
  const [auditModalDoc, setAuditModalDoc] = useState(null);

  // Filter Collapse State (Default open)
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  // Primary Applied Filters
  const [actionFilter, setActionFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cabinetFilter, setCabinetFilter] = useState('all');

  const handleResetFilters = () => {
    setActionFilter('All');
    setCabinetFilter('all');
    setFromDate('');
    setToDate('');
    setColumnFilters({
      workspace: '',
      cabinet: '',
      invoiceId: '',
      documentName: '',
      action: '',
      fieldName: '',
      performedBy: '',
      performedAt: ''
    });
    setCurrentPage(1);
    setInvoicePage(1);
    setTrendPage(1);
  };

  const hasActiveFilters = Boolean(
    actionFilter !== 'All' || 
    cabinetFilter !== 'all' || 
    fromDate || 
    toDate
  );

  // Column-Level Search Filters
  const [columnFilters, setColumnFilters] = useState({
    workspace: '',
    cabinet: '',
    invoiceId: '',
    documentName: '',
    action: '',
    fieldName: '',
    performedBy: '',
    performedAt: ''
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [invoicePage, setInvoicePage] = useState(1);
  const [trendPage, setTrendPage] = useState(1);
  const itemsPerPage = 15;

  useEffect(() => {
    fetchLogs();
  }, []);

  useEffect(() => {
    setInvoicePage(1);
    setTrendPage(1);
    setCurrentPage(1);
  }, [cabinetFilter, actionFilter, fromDate, toDate]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await APIbridge.getInvoiceLogs({
        page: 1,
        limit: 1000
      });
      let data = res.data || [];

      // Filter out "Submitted for Approval" noise and normalize fields
      data = data.filter(log => {
        const act = String(log.action || '').toLowerCase();
        return !act.includes('submitted for approval');
      }).map(log => {
        let action = log.action || 'OTHER';
        let fieldName = log.fieldName || '';
        let oldValue = log.oldValue;
        let newValue = log.newValue;
        let subtext = '';

        // Check if an Annotation is actually a misclassified field_edit JSON
        if (log.oldValue === 'field_edit' || (String(action).toLowerCase().includes('annotation') && String(fieldName).toLowerCase().includes('modified by'))) {
          action = 'Data Edited';
          try {
            if (newValue && typeof newValue === 'string' && newValue.startsWith('{')) {
              const parsed = JSON.parse(newValue);
              fieldName = parsed.field || fieldName;
              oldValue = parsed.old_value !== undefined ? String(parsed.old_value) : oldValue;
              newValue = parsed.new_value !== undefined ? String(parsed.new_value) : newValue;
            }
          } catch (e) {}
        }

        // Format fieldName nicely (e.g. Items.0.invoiceQuantity -> Quantity (Item #1))
        let displayField = fieldName;
        if (displayField.includes('.')) {
          const parts = displayField.split('.');
          if (parts[0].toLowerCase() === 'items' && !isNaN(parts[1])) {
            const itemNum = parseInt(parts[1], 10) + 1;
            let prop = parts.slice(2).join(' ').replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim();
            prop = prop.replace(/^invoice\s+/i, '');
            const titleProp = prop ? prop.charAt(0).toUpperCase() + prop.slice(1) : 'Item';
            displayField = `${titleProp} (Item #${itemNum})`;
          } else {
            displayField = parts.map(p => p.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim()).filter(Boolean).join(' - ');
          }
        } else if (displayField.toLowerCase().startsWith('items_')) {
          displayField = displayField.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        } else if (displayField.includes('_')) {
          displayField = displayField.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        } else if (/^[A-Z][a-z]+[A-Z]/.test(displayField)) {
          displayField = displayField.replace(/([A-Z])/g, ' $1').trim();
        }

        const actLower = String(action).toLowerCase();
        // 1. Workflow Approved / Rejected:
        // "Workflow Approved: "Approved" } in thsi fieldname cloumn show as username under approved /rejcted based on that show"
        if (actLower.includes('workflow approved') || actLower.includes('workflow rejected') || actLower.includes('approved') || actLower.includes('rejected')) {
          const isApp = actLower.includes('approved');
          displayField = isApp ? 'Approved' : 'Rejected';
          const userStr = log.performedBy || 'Approver';
          const commentStr = (newValue && newValue !== 'Approved' && newValue !== 'Rejected' && newValue !== 'Pending Approval' && !newValue.includes('{"')) ? ` ("${newValue}")` : '';
          subtext = `${userStr}${commentStr}`;
        }
        // 2. Lifecycle Status / Trash / Permanent Delete:
        // "Lifecycle Status: false → true } the false to true not required"
        else if (fieldName.toLowerCase().includes('lifecycle') || actLower.includes('trash') || actLower.includes('delete') || actLower.includes('permanent')) {
          const isPerm = actLower.includes('permanent') || String(log.action).toLowerCase().includes('permanent');
          action = isPerm ? 'Permanently Deleted' : 'Moved to Trash';
          displayField = isPerm ? 'Permanently Deleted' : 'Moved to Trash';
          subtext = ''; // Do NOT show false -> true!
        }
        // 3. Data Edited:
        else if (actLower.includes('edit') || actLower.includes('update')) {
          if (oldValue || newValue) {
            subtext = `${oldValue || 'None'} → ${newValue || 'None'}`;
          }
        }
        // 4. Document Viewed / File Access:
        else if (actLower.includes('view') || fieldName.toLowerCase().includes('file access')) {
          displayField = 'Document Viewed';
          subtext = '';
        }
        // 5. Document Uploaded:
        else if (actLower.includes('upload')) {
          displayField = 'Document Ingested';
          subtext = '';
        }
        // 6. Real Annotation:
        else if (actLower.includes('annotation')) {
          displayField = fieldName.replace(/([A-Z])/g, ' $1').trim();
          subtext = '';
          if (fieldName.toLowerCase().includes('comment') || String(oldValue || '').toLowerCase().includes('comment')) {
            try {
              if (newValue && typeof newValue === 'string' && newValue.startsWith('{')) {
                const parsed = JSON.parse(newValue);
                if (parsed.action === 'deleted' || fieldName.toLowerCase().includes('deleted')) {
                  displayField = 'Comment Deleted';
                  subtext = `"${parsed.deletedText || ''}" (Deleted by ${parsed.deletedBy || log.performedBy || 'User'})`;
                } else if (parsed.action === 'edited' || fieldName.toLowerCase().includes('edited') || parsed.editedAt) {
                  displayField = 'Comment Edited';
                  subtext = `"${parsed.text || parsed.newText || ''}" (Edited by ${parsed.editedBy || log.performedBy || 'User'})`;
                } else if (parsed.text) {
                  displayField = 'Comment Added';
                  subtext = `"${parsed.text}"${parsed.isPrivate ? ' (Private)' : ''}`;
                }
              } else if (newValue) {
                subtext = `"${newValue}"`;
              }
            } catch {}
          }
        }

        const resolvedDocName = (log.documentName && log.documentName !== 'Deleted Document') 
          ? log.documentName 
          : (oldValue || log.documentName || 'Deleted Document');

        return {
          ...log,
          action,
          fieldName,
          documentName: resolvedDocName,
          oldValue,
          newValue,
          displayPerformed: displayField,
          subtext
        };
      });

      setLogs(data);
    } catch (err) {
      console.error('Failed to fetch invoice logs:', err);
    } finally {
      setTimeout(() => setLoading(false), 200);
    }
  };

  const handleRefresh = () => {
    fetchLogs();
  };

  const handleColumnFilterChange = (key, value) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  // Extract unique cabinets from logs
  const cabinetOptions = useMemo(() => {
    const set = new Set();
    logs.forEach(log => {
      const name = log.cabinetName;
      if (name) set.add(name);
    });
    return [
      { value: 'all', label: 'All Cabinets' },
      ...Array.from(set).sort().map(c => ({ value: c, label: c }))
    ];
  }, [logs]);

  // Requirement 1: Extract unique actions for Dropdown selection
  const uniqueActions = useMemo(() => {
    const set = new Set([
      'Workflow Approved',
      'Workflow Rejected',
      'Data Edited',
      'Annotation',
      'Document Uploaded',
      'Document Viewed',
      'Document Downloaded',
      'Moved to Trash',
      'Permanently Deleted'
    ]);
    logs.forEach(log => {
      const act = log.action;
      if (act && !act.toLowerCase().includes('submitted for approval')) {
        set.add(act);
      }
    });
    return Array.from(set).sort();
  }, [logs]);

  const actionOptions = useMemo(() => [
    { value: 'All', label: 'All Actions' },
    ...uniqueActions.map(a => ({ value: a, label: a }))
  ], [uniqueActions]);

  // Local filtering based on all criteria
  const filteredLogs = useMemo(() => {
    let data = logs;

    if (actionFilter !== 'All') {
      const af = actionFilter.toLowerCase();
      data = data.filter(log => (log.action || '').toLowerCase() === af);
    }

    if (cabinetFilter !== 'all') {
      data = data.filter(log => (log.cabinetName || '').toLowerCase() === cabinetFilter.toLowerCase());
    }

    if (fromDate) {
      const from = new Date(fromDate).getTime();
      data = data.filter(log => new Date(log.created_at || log.performedAt).getTime() >= from);
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      data = data.filter(log => new Date(log.created_at || log.performedAt).getTime() <= to.getTime());
    }

    return data.filter(log => {
      if (columnFilters.workspace && !(log.workspaceName || '').toLowerCase().includes(columnFilters.workspace.toLowerCase())) return false;
      if (columnFilters.cabinet && !(log.cabinetName || '').toLowerCase().includes(columnFilters.cabinet.toLowerCase())) return false;
      if (columnFilters.documentName && !(log.documentName || '').toLowerCase().includes(columnFilters.documentName.toLowerCase())) return false;
      if (columnFilters.action && !(log.action || '').toLowerCase().includes(columnFilters.action.toLowerCase())) return false;
      if (columnFilters.fieldName && !(log.displayPerformed || log.fieldName || '').toLowerCase().includes(columnFilters.fieldName.toLowerCase())) return false;
      if (columnFilters.performedBy && !(log.performedBy || '').toLowerCase().includes(columnFilters.performedBy.toLowerCase())) return false;
      if (columnFilters.performedAt) {
        const dateStr = log.performedAt ? formatDateTime(log.performedAt).toLowerCase() : '';
        if (!dateStr.includes(columnFilters.performedAt.toLowerCase())) return false;
      }
      return true;
    });
  }, [logs, actionFilter, cabinetFilter, fromDate, toDate, columnFilters]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const paginatedLogs = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredLogs.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredLogs, currentPage]);

  // KPI Calculations & Visual Chart Datasets
  const { kpis, chartData } = useMemo(() => {
    const actionCounts = {};
    const invoiceEditCounts = {};
    const dailyCounts = {};
    const uniqueUsers = new Set();
    let updatesCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;

    filteredLogs.forEach(log => {
      const act = log.action || 'OTHER';
      actionCounts[act] = (actionCounts[act] || 0) + 1;

      const actLower = act.toLowerCase();
      if (actLower.includes('update') || actLower.includes('edit')) updatesCount++;
      if (actLower.includes('approved')) approvedCount++;
      if (actLower.includes('rejected')) rejectedCount++;

      if (log.performedBy) {
        uniqueUsers.add(log.performedBy);
      }

      const invKey = log.documentName || `Invoice #${log.invoiceId}`;
      invoiceEditCounts[invKey] = (invoiceEditCounts[invKey] || 0) + 1;

      if (log.performedAt) {
        const d = new Date(log.performedAt);
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dailyCounts[dateKey] = (dailyCounts[dateKey] || 0) + 1;
      }
    });

    const actionPieData = Object.entries(actionCounts).map(([act, value]) => ({
      name: act.replace('_', ' ').toUpperCase(),
      value
    }));

    const topInvoicesData = Object.entries(invoiceEditCounts)
      .map(([invoice, count]) => ({
        fullName: invoice,
        invoice: invoice,
        count
      }))
      .sort((a, b) => b.count - a.count)
      ;

    const trendData = Object.entries(dailyCounts)
      .sort((a, b) => new Date(a[0]) - new Date(b[0]))
      
      .map(([dateKey, audits]) => {
        const d = new Date(dateKey);
        return {
          date: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
          audits
        };
      });

    return {
      kpis: {
        totalAudits: filteredLogs.length,
        fieldUpdates: updatesCount,
        approvedDecisions: approvedCount,
        rejectedDecisions: rejectedCount,
        activeOperators: uniqueUsers.size,
        operatorList: Array.from(uniqueUsers).filter(Boolean)
      },
      chartData: {
        actionPieData,
        topInvoicesData,
        trendData
      }
    };
  }, [filteredLogs]);

  // Slices for Invoice Charts (5 invoices per page, 7 days per page)
  const invoicesPerPage = 5;
  const paginatedInvoices = useMemo(() => {
    return (chartData.topInvoicesData || []).slice((invoicePage - 1) * invoicesPerPage, invoicePage * invoicesPerPage);
  }, [chartData.topInvoicesData, invoicePage]);

  const daysPerPage = 7;
  const paginatedTrend = useMemo(() => {
    return (chartData.trendData || []).slice((trendPage - 1) * daysPerPage, trendPage * daysPerPage);
  }, [chartData.trendData, trendPage]);

  const { trendMaxVal, trendTicks } = useMemo(() => {
    let max = 0;
    paginatedTrend.forEach(t => {
      if (t.audits > max) max = t.audits;
    });
    const ceiling = Math.max(6, Math.ceil(max / 3) * 3);
    const ticks = [];
    const step = ceiling <= 12 ? 3 : Math.ceil(ceiling / 4 / 3) * 3;
    for (let i = 0; i <= ceiling; i += step) {
      ticks.push(i);
    }
    return { trendMaxVal: ceiling, trendTicks: ticks };
  }, [paginatedTrend]);

  // Export to Excel handler
  const exportToExcel = () => {
    const exportRows = filteredLogs.map(log => ({
      'Workspace': log.workspaceName || '-',
      'Cabinet': log.cabinetName || '-',
      'Document Name': log.documentName || '-',
      'Action': log.action || '-',
      'Performed': log.displayPerformed || log.fieldName || '-',
      'Details': log.subtext || '-',
      'Performed By': log.performedBy || '-',
      'Performed At': log.performedAt ? formatDateTime(log.performedAt) : '-'
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Invoice_Logs');
    XLSX.writeFile(wb, `Invoice_Logs_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const PIE_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#64748b'];

  const getActionBadge = (action) => {
    const act = String(action || '').toUpperCase();
    if (act.includes('APPROVED')) {
      return (
        <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-bold">
          <CheckCircle2 size={11} /> Workflow Approved
        </span>
      );
    }
    if (act.includes('REJECTED')) {
      return (
        <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded text-[11px] font-bold">
          <XCircle size={11} /> Workflow Rejected
        </span>
      );
    }
    if (act.includes('PERMANENT') || (act.includes('DELETE') && !act.includes('TRASH'))) {
      return <span className="bg-rose-100 text-rose-800 border border-rose-300 px-2 py-0.5 rounded text-[11px] font-semibold">Permanently Deleted</span>;
    }
    if (act.includes('TRASH')) {
      return <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded text-[11px] font-semibold">Moved to Trash</span>;
    }
    if (act.includes('UPDATE') || act.includes('EDIT')) {
      return <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded text-[11px] font-semibold">Data Edited</span>;
    }
    if (act.includes('ANNOTATION')) {
      return <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded text-[11px] font-semibold">{action}</span>;
    }
    if (act.includes('VIEW') || act.includes('PREVIEW')) {
      return <span className="bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 rounded text-[11px] font-semibold">{action}</span>;
    }
    if (act.includes('SHARE') || act.includes('SEND')) {
      return <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded text-[11px] font-semibold">{action}</span>;
    }
    if (act.includes('CREATE') || act.includes('UPLOAD')) {
      return <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-semibold">{action}</span>;
    }
    return <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-semibold">{action}</span>;
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-slate-50 flex flex-col font-sans text-sm overflow-hidden z-20">
      
      {/* Fixed Header matching WorkflowReport */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shrink-0 shadow-sm z-30">
        <div className="flex items-center gap-3">
          <Tooltip content="Back to Reports">
            <button 
              onClick={() => navigate('/reports')} 
              className="p-1.5 hover:bg-slate-100 rounded text-slate-500 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={18} strokeWidth={2} /> 
            </button>
          </Tooltip>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <h1 className="text-lg font-bold text-slate-800 tracking-tight flex items-center gap-2">
              <FileText size={18} className="text-slate-700 shrink-0" />
              Invoice Logs
            </h1>
          </div>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto pl-4">
          {/* Toggle View Mode (List vs Dash) */}
          <ReportViewModeToggle viewMode={viewMode} onChange={setViewMode} />

          <Tooltip content="Export Report to Excel">
            <button 
              onClick={exportToExcel}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded-lg text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Download size={14} strokeWidth={2} />
              <span>Export Report</span>
            </button>
          </Tooltip>

          <Tooltip content="Refresh Report Data">
            <button 
              onClick={handleRefresh}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors cursor-pointer"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin text-primary-600' : ''} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* 2. Top Collapsible Filter Bar */}
      {isFilterOpen ? (
        <div className="bg-white border-b border-slate-200 px-6 py-3.5 shrink-0 z-20 shadow-2xs transition-all duration-200">
          <div className="flex flex-wrap items-end gap-3 w-full">
            {/* 1. Cabinet */}
            <TopFilterDropdown
              label="Cabinet"
              value={cabinetFilter}
              options={cabinetOptions}
              onChange={(val) => {
                setCabinetFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[180px]"
            />

            {/* 2. Action Category */}
            <TopFilterDropdown
              label="Action Category"
              value={actionFilter}
              options={actionOptions}
              onChange={(val) => {
                setActionFilter(val);
                setCurrentPage(1);
              }}
              minWidth="min-w-[180px]"
            />

            {/* 3. From Date */}
            <TopDatePicker
              label="From Date"
              value={fromDate}
              onChange={(val) => {
                setFromDate(val);
                setCurrentPage(1);
              }}
              placeholder="DD-MM-YYYY"
              maxDate={toDate || undefined}
            />

            {/* 4. To Date */}
            <TopDatePicker
              label="To Date"
              value={toDate}
              onChange={(val) => {
                setToDate(val);
                setCurrentPage(1);
              }}
              placeholder="DD-MM-YYYY"
              minDate={fromDate || undefined}
            />

            {/* Collapse & Reset Buttons with chevron directly above Reset */}
            <div className="flex flex-col items-end shrink-0 self-end">
              <div className="h-[21px] flex items-center justify-end w-full mb-1.5">
                <Tooltip content="Close Filters">
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5 bg-transparent border-none"
                  >
                    <ChevronUp size={18} />
                  </button>
                </Tooltip>
              </div>
              <div className="h-[42px] flex items-center justify-end">
                {hasActiveFilters && (
                  <Tooltip content="Reset Filters">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="h-[42px] w-[42px] bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg shadow-2xs flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RotateCcw size={16} strokeWidth={2} className="text-slate-500 hover:text-slate-800" />
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border-b border-slate-200 px-6 py-1 flex justify-end items-center shrink-0 z-20">
          <Tooltip content="Open Filters">
            <button
              type="button"
              onClick={() => setIsFilterOpen(true)}
              className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer p-0.5 bg-transparent border-none"
            >
              <ChevronDown size={18} />
            </button>
          </Tooltip>
        </div>
      )}

      {/* Main Content Area (Full width) */}
      <div className="flex-1 flex flex-col relative overflow-hidden bg-white min-h-0">
          
          {/* REPORT VIEW (CHARTS) */}
          {viewMode === 'Chart' ? (
            <div className="flex-1 overflow-auto p-6 bg-slate-50/50">
              
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Database size={14} className="text-indigo-500" /> Total Audits
                  </span>
                  <span className="text-2xl font-bold text-slate-800">{kpis.totalAudits}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Edit3 size={14} className="text-amber-500" /> Field Updates
                  </span>
                  <span className="text-2xl font-bold text-amber-600">{kpis.fieldUpdates}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <CheckCircle2 size={14} className="text-emerald-500" /> Workflow Approvals
                  </span>
                  <span className="text-2xl font-bold text-emerald-600">{kpis.approvedDecisions}</span>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col">
                  <span className="text-slate-500 text-xs font-semibold uppercase flex items-center gap-1.5 mb-1">
                    <Users size={14} className="text-sky-500" /> Active Operators
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-sky-600">{kpis.activeOperators}</span>
                    <span className="text-xs text-slate-400 font-medium">{kpis.activeOperators === 1 ? 'user' : 'users'}</span>
                  </div>
                </div>
              </div>

              {/* Row 1: Action Type Breakdown + Most Active Invoices */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                {/* 1. Audit Actions Breakdown (Total count badge + formatted percentage slices and legend) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-slate-800 font-bold">Audit Actions Breakdown</h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {kpis.totalAudits} Total Events
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-2">Distribution of audit events by action type</p>
                    <div className="h-64 flex items-center justify-center">
                      {chartData.actionPieData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie 
                              data={chartData.actionPieData} 
                              cx="50%"
                              cy="45%"
                              innerRadius={50} 
                              outerRadius={75} 
                              paddingAngle={3} 
                              dataKey="value"
                              label={({ percent, value }) => {
                                if (!value || value === 0) return '';
                                const pct = (percent * 100);
                                return pct < 1 && pct > 0 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`;
                              }}
                              labelLine={true}
                              isAnimationActive={false}
                            >
                              {chartData.actionPieData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <RechartsTooltip content={<CustomChartTooltip />} />
                            <Legend 
                              verticalAlign="bottom" 
                              height={36} 
                              iconType="circle" 
                              wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                              formatter={(value, entry) => {
                                  const list = chartData?.actionPieData || [];
                                  const item = (entry && entry.payload) || list.find(d => d.name === value) || {};
                                  const total = list.reduce((acc, curr) => acc + (curr.value || 0), 0);
                                  const val = item.value || 0;
                                  const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0';
                                  return (
                                    <span className="text-slate-700 font-medium">
                                      {value}: <span className="font-bold text-slate-900">{pct}%</span> ({val})
                                    </span>
                                  );
                                }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                          No audit action data available
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Most Frequently Modified Invoices (5 invoices per page with pagination) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                  <div>
                    <h3 className="text-slate-800 font-bold mb-1">Most Frequently Modified Invoices</h3>
                    <p className="text-xs text-slate-400 mb-4">Invoices with highest audit activity count (5 per page)</p>
                    <div className="h-64">
                      {paginatedInvoices.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={paginatedInvoices} layout="vertical" margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                            <XAxis type="number" tick={{ fontSize: 11 }} stroke="#64748b" allowDecimals={false} />
                            <YAxis 
                              dataKey="invoice" 
                              type="category" 
                              width={190}
                              stroke="#cbd5e1" 
                              tick={({ x, y, payload }) => {
                                const text = String(payload.value || '');
                                if (text.length > 20 && text.includes(' ')) {
                                  const words = text.split(' ');
                                  const mid = Math.ceil(words.length / 2);
                                  const line1 = words.slice(0, mid).join(' ');
                                  const line2 = words.slice(mid).join(' ');
                                  return (
                                    <g transform={`translate(${x},${y})`}>
                                      <text x={-6} y={-4} textAnchor="end" fill="#334155" fontSize={10} className="font-medium">
                                        <title>{text}</title>
                                        <tspan x={-6} dy="0">{line1}</tspan>
                                        <tspan x={-6} dy="12">{line2}</tspan>
                                      </text>
                                    </g>
                                  );
                                }
                                return (
                                  <g transform={`translate(${x},${y})`}>
                                    <text x={-6} y={3} textAnchor="end" fill="#334155" fontSize={10} className="font-medium">
                                      <title>{text}</title>
                                      {text}
                                    </text>
                                  </g>
                                );
                              }}
                            />
                            <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                            <Bar dataKey="count" fill="#4f46e5" radius={[0, 4, 4, 0]} barSize={18} name="Audit Events" />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                          No modified invoices found
                        </div>
                      )}
                    </div>
                  </div>
                  <ChartPagination
                    currentPage={invoicePage}
                    totalItems={chartData.topInvoicesData.length}
                    itemsPerPage={invoicesPerPage}
                    onPageChange={setInvoicePage}
                    itemLabel="invoices"
                  />
                </div>
              </div>

              {/* Row 2: Invoice Audit History Trend (7 days per page with pagination, non-decimal Y-axis) */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="text-slate-800 font-bold mb-1">Invoice Audit History Trend</h3>
                  <p className="text-xs text-slate-400 mb-4">Daily volume of invoice changes and view events (7 days per page)</p>
                  <div className="h-64">
                    {paginatedTrend.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={paginatedTrend}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748b" interval={0} />
                          <YAxis 
                            allowDecimals={false} 
                            domain={[0, trendMaxVal]} 
                            ticks={trendTicks} 
                            stroke="#64748b" 
                            tick={{ fontSize: 11 }} 
                          />
                          <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                          <Bar dataKey="audits" fill="#10b981" radius={[4, 4, 0, 0]} name="Audits" />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                        No audit history data available for selected period
                      </div>
                    )}
                  </div>
                </div>
                <ChartPagination
                  currentPage={trendPage}
                  totalItems={chartData.trendData.length}
                  itemsPerPage={daysPerPage}
                  onPageChange={setTrendPage}
                  itemLabel="days"
                />
              </div>

            </div>
          ) : (
            // DATA TABLE VIEW
            <div className="flex-1 flex flex-col bg-white px-3 sm:px-4 overflow-hidden min-h-0">
              <div className="flex-1 overflow-auto border-x border-slate-200">
                <table className="w-full text-left border-collapse min-w-max">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-300">
                    <tr>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Workspace</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Cabinet</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Document Name</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Action</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Performed</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Performed By</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100">Performed At</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-r border-b border-slate-200 bg-slate-100 text-center">Audit</th>
                      <th className="px-3 py-3.5 text-xs uppercase tracking-wider font-bold text-slate-700 border-b border-slate-200 bg-slate-100 text-center">Invoice</th>
                    </tr>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {/* Workspace Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.workspace} 
                          onChange={e => handleColumnFilterChange('workspace', e.target.value)} 
                          className={getFilterInputClass(columnFilters.workspace)}
                          placeholder="Filter workspace..." 
                        />
                      </td>

                      {/* Cabinet Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.cabinet} 
                          onChange={e => handleColumnFilterChange('cabinet', e.target.value)} 
                          className={getFilterInputClass(columnFilters.cabinet)}
                          placeholder="Filter cabinet..." 
                        />
                      </td>

                      {/* Document Name Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.documentName} 
                          onChange={e => handleColumnFilterChange('documentName', e.target.value)} 
                          className={getFilterInputClass(columnFilters.documentName)}
                          placeholder="Filter document..." 
                        />
                      </td>

                      {/* Action Search with Suggestions */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          list="action-filter-suggestions"
                          value={columnFilters.action} 
                          onChange={e => handleColumnFilterChange('action', e.target.value)} 
                          className={getFilterInputClass(columnFilters.action)}
                          placeholder="Filter action..." 
                        />
                        <datalist id="action-filter-suggestions">
                          {uniqueActions.map((act, i) => (
                            <option key={i} value={act} />
                          ))}
                        </datalist>
                      </td>

                      {/* Performed Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.fieldName} 
                          onChange={e => handleColumnFilterChange('fieldName', e.target.value)} 
                          className={getFilterInputClass(columnFilters.fieldName)}
                          placeholder="Filter performed..." 
                        />
                      </td>

                      {/* Performed By Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.performedBy} 
                          onChange={e => handleColumnFilterChange('performedBy', e.target.value)} 
                          className={getFilterInputClass(columnFilters.performedBy)}
                          placeholder="Filter user..." 
                        />
                      </td>

                      {/* Performed At Search */}
                      <td className="p-1 border-r border-slate-200">
                        <input 
                          type="text" 
                          value={columnFilters.performedAt} 
                          onChange={e => handleColumnFilterChange('performedAt', e.target.value)} 
                          className={getFilterInputClass(columnFilters.performedAt)}
                          placeholder="Filter date..." 
                        />
                      </td>

                      {/* Audit button spacer */}
                      <td className="p-1 border-r border-slate-200 bg-slate-100/50"></td>

                      {/* Invoice button spacer */}
                      <td className="p-1 bg-slate-100/50"></td>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 text-xs">
                    {loading && paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="px-4 py-16 text-center text-slate-500">
                          <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-primary-600" />
                          <p className="font-semibold">Loading invoice logs...</p>
                        </td>
                      </tr>
                    ) : paginatedLogs.length === 0 ? (
                      <tr>
                        <td colSpan="9" className="px-4 py-16 text-center text-slate-400">
                          <FileText size={32} className="mx-auto mb-2 text-slate-300 stroke-[1.5]" />
                          <p className="text-slate-600 font-medium">No invoice logs match your filter criteria.</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-3 py-2 text-slate-700 font-medium border-r border-slate-200 max-w-[140px] truncate">
                            {highlightMatch(log.workspaceName || '-', columnFilters.workspace)}
                          </td>
                          <td className="px-3 py-2 text-slate-700 font-medium border-r border-slate-200 max-w-[140px] truncate">
                            {highlightMatch(log.cabinetName || '-', columnFilters.cabinet)}
                          </td>
                          <td className="px-3 py-2 text-slate-900 font-semibold border-r border-slate-200 max-w-[200px] truncate">
                            {highlightMatch(log.documentName, columnFilters.documentName)}
                          </td>
                          <td className="px-3 py-2 border-r border-slate-200">
                            {getActionBadge(log.action)}
                          </td>
                          <td className="px-3 py-2 text-slate-700 border-r border-slate-200 max-w-[190px] truncate">
                            <div className="font-semibold text-slate-800">
                              {highlightMatch(log.displayPerformed || '-', columnFilters.fieldName)}
                            </div>
                            {log.subtext && (
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5 truncate max-w-[180px]">
                                {log.subtext}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-800 font-medium border-r border-slate-200 max-w-[140px] truncate">
                            {highlightMatch(log.performedBy || '-', columnFilters.performedBy)}
                          </td>
                          <td className="px-3 py-2 text-slate-600 whitespace-nowrap border-r border-slate-200">
                            {highlightMatch(log.performedAt ? formatDateTime(log.performedAt) : '-', columnFilters.performedAt)}
                          </td>
                          {/* Requirement 3: Redesigned Audit modal trigger */}
                          <td className="px-3 py-2 text-center border-r border-slate-200">
                            <Tooltip content="View Complete Audit History">
                              <button 
                                onClick={() => setAuditModalDoc(log)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 transition-colors cursor-pointer"
                              >
                                <Eye size={12} />
                                Audit
                              </button>
                            </Tooltip>
                          </td>
                          <td className="px-3 py-2 text-center">
                            {log.invoiceId && log.action !== 'Moved to Trash' && log.displayPerformed !== 'Moved to Trash' ? (
                              <Tooltip content="Open Invoice">
                                <button 
                                  onClick={() => navigate(`/documents/${log.invoiceId}`)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-primary-700 bg-primary-50 hover:bg-primary-100 rounded border border-primary-200 transition-colors cursor-pointer"
                                >
                                  <ExternalLink size={12} />
                                  View
                                </button>
                              </Tooltip>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Pagination Bar matching WorkflowReport */}
              <div className="bg-white border-t border-x border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0 shadow-inner z-20">
                <div className="text-xs text-slate-500 font-medium">
                  Showing {filteredLogs.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {Math.min(currentPage * itemsPerPage, filteredLogs.length)} of {filteredLogs.length} entries
                </div>

                <div className="flex items-center gap-1">
                  <Tooltip content="First Page">
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronsLeft size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Previous Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </Tooltip>

                  <span className="text-xs font-semibold text-slate-700 px-2">
                    Page {currentPage} of {totalPages}
                  </span>

                  <Tooltip content="Next Page">
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </Tooltip>
                  <Tooltip content="Last Page">
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                      className="p-1 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronsRight size={16} />
                    </button>
                  </Tooltip>
                </div>
              </div>

            </div>
          )}

        </div>

      {/* Requirement 3 & 4: New Modern Invoice Audit Modal */}
      {auditModalDoc && (
        <InvoiceAuditModal
          doc={auditModalDoc}
          isOpen={!!auditModalDoc}
          onClose={() => setAuditModalDoc(null)}
        />
      )}

    </div>
  );
}
