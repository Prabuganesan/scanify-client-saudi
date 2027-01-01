import React, { useEffect, useState, useMemo } from 'react';
import { 
  Activity, AlertCircle, Clock, FileEdit, Loader2, PenTool, PlusCircle, 
  User, X, ChevronDown, ChevronUp, Bookmark, Droplet, Highlighter, Stamp, 
  MessageSquare, Type, Shapes, Shield, CheckCircle2, XCircle, Check, 
  ArrowRight, Edit3, UserCheck, PlayCircle, History, Sparkles, Layers,
  AlertTriangle, CheckCheck, FileText, Ban, Send, UserX, ArrowUpRight,
  Workflow, Database, ShieldCheck, Lock, Trash2, Zap, GitBranch
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import APIbridge from '../../services/APIbridge';
import { formatDateTime } from '../../utils/dateUtils';
import { useApp } from '../../context/AppContext';

const parseSnapshotMeta = (snapshot) => {
  if (!snapshot) return {};
  try {
    const parsed = typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot;
    return Array.isArray(parsed) ? { steps: parsed } : (parsed || {});
  } catch {
    return {};
  }
};

const getAnnotationIcon = (field) => {
  if (!field) return <PenTool size={16} className="text-slate-600" />;
  const lower = field.toLowerCase();
  if (lower.includes('bookmark')) return <Bookmark size={16} className="text-slate-600" />;
  if (lower.includes('watermark')) return <Droplet size={16} className="text-slate-600" />;
  if (lower.includes('highlight')) return <Highlighter size={16} className="text-slate-600" />;
  if (lower.includes('stamp')) return <Stamp size={16} className="text-slate-600" />;
  if (lower.includes('note') || lower.includes('comment')) return <MessageSquare size={16} className="text-slate-600" />;
  if (lower.includes('text')) return <Type size={16} className="text-slate-600" />;
  if (lower.includes('shape')) return <Shapes size={16} className="text-slate-600" />;
  if (lower.includes('redact')) return <Shield size={16} className="text-slate-600" />;
  return <PenTool size={16} className="text-slate-600" />;
};

const getFriendlyFieldName = (field) => {
  if (!field) return '';
  const mappings = {
    invoiceNumber: 'Invoice Number',
    vendorName: 'Vendor Name',
    poNumber: 'PO Number',
    invoiceDate: 'Invoice Date',
    grnNumber: 'GRN Number',
    isTrashed: 'Document Status',
    isDeleted: 'Document Status',
    createdBy: 'Created By',
    updatedBy: 'Updated By'
  };
  if (mappings[field]) return mappings[field];

  return field
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (str) => str.toUpperCase())
    .replace(/_/g, ' ');
};

const getFriendlyValue = (field, value, isBefore) => {
  if (value === null || value === undefined || value === 'None' || value === '' || value === '-') {
    return isBefore ? 'No Previous Value' : 'Not Available';
  }

  if (field === 'isTrashed' || field === 'isDeleted' || field === 'Document Status') {
    if (value === true || value === 'true' || value === 1 || value === '1') {
      return isBefore ? 'In Trash' : 'Moved to Trash';
    } else if (value === false || value === 'false' || value === 0 || value === '0') {
      return isBefore ? 'Active' : 'Restored';
    }
  }

  if (value === true || value === 'true' || value === 1 || value === '1') return 'Yes';
  if (value === false || value === 'false' || value === 0 || value === '0') return 'No';

  return String(value);
};

const resolveUserInfo = (rawInput, orgUsers = []) => {
  if (!rawInput || rawInput === 'System') return { name: 'System', avatar: null, initial: 'S' };
  
  let cleanEmail = String(rawInput).trim();
  const matchParen = cleanEmail.match(/\(([^)]+)\)/);
  if (matchParen && matchParen[1]) {
    cleanEmail = matchParen[1].trim();
  }
  
  const match = (orgUsers || []).find(u => 
    (u.email && (u.email.toLowerCase() === cleanEmail.toLowerCase() || u.email.toLowerCase() === String(rawInput).toLowerCase())) ||
    (u.username && (u.username.toLowerCase() === cleanEmail.toLowerCase() || u.username.toLowerCase() === String(rawInput).toLowerCase())) ||
    String(u.id) === String(rawInput)
  );
  
  let avatar = match?.user_image || null;
  let name = match?.username || cleanEmail;
  if (match && match.username && match.email && match.username !== match.email) {
    name = `${match.username} (${match.email})`;
  } else if (String(rawInput).includes('(')) {
    name = rawInput;
  }

  try {
    const keysToTry = [
      match?.id,
      match?.user_id,
      match?.username,
      match?.email,
      cleanEmail,
      rawInput,
      'default'
    ].filter(Boolean);

    for (const k of keysToTry) {
      const storedAvatar = localStorage.getItem(`scanify_custom_avatar_${k}`);
      if (storedAvatar) {
        avatar = storedAvatar;
        break;
      }
    }
  } catch {
    // ignore
  }

  const initial = (match?.first_name || match?.full_name || match?.username || match?.name || name || 'U').charAt(0).toUpperCase();
  return { name, avatar, initial };
};

const AuditCard = ({ group, documentName, orgUsers }) => {
  if (!group) return null;

  const changes = Array.isArray(group.changes) ? group.changes : (group.item ? [group.item] : []);
  const isSingle = group.type === 'single' || changes.length <= 1;
  const rawMain = (isSingle ? group.item : changes[0]) || group.item || group || {};

  const parseItem = (item) => {
    if (!item) return {};
    let fName = item.field || item.field_name || item.fieldName || item.action_type || 'Field';
    let oldVal = item.old_value ?? item.oldValue;
    let newVal = item.new_value ?? item.newValue;
    let user = item.user || item.user_name || item.userName || 'System';
    let time = item.timestamp || item.created_at || item.createdAt;

    // Check if new_value is JSON audit string
    if (typeof newVal === 'string' && newVal.startsWith('{') && newVal.includes('"field"')) {
      try {
        const parsed = JSON.parse(newVal);
        if (parsed.field) {
          fName = parsed.field;
          oldVal = parsed.old_value;
          newVal = parsed.new_value;
          if (parsed.user) user = parsed.user;
        }
      } catch {}
    }

    if (typeof fName === 'string') {
      fName = fName
        .replace(/^Field\s+['"]?/i, '')
        .replace(/['"]?\s+modified.*$/i, '')
        .replace(/['"]/g, '')
        .trim();
    }

    return {
      ...item,
      type: item.type || item.action_type,
      field: fName,
      old_value: oldVal,
      new_value: newVal,
      user,
      timestamp: time
    };
  };

  const mainItem = parseItem(rawMain);
  const [expanded, setExpanded] = useState(true);

  const fieldName = mainItem?.field ? getFriendlyFieldName(mainItem.field) : 'File Access';
  
  const isDataEdit = mainItem?.type === 'Data Edited' || mainItem?.type === 'field_edit' || !mainItem?.type;

  // Helper to parse comment json
  const parseCommentDetails = (val) => {
    if (!val) return null;
    if (typeof val === 'object' && val !== null) return val;
    if (typeof val === 'string' && val.trim().startsWith('{')) {
      try {
        return JSON.parse(val);
      } catch {
        return null;
      }
    }
    return null;
  };

  const mainCommentDetails = parseCommentDetails(mainItem?.new_value);
  const isMainDeleted = mainCommentDetails?.action === 'deleted' || String(mainItem?.field || '').toLowerCase().includes('deleted');
  const isMainEdited = !isMainDeleted && (mainCommentDetails?.action === 'edited' || String(mainItem?.field || '').toLowerCase().includes('edited') || Boolean(mainCommentDetails?.editedAt || mainCommentDetails?.editedBy));
  const isMainComment = (
    fieldName.toLowerCase().includes('comment') ||
    String(mainItem?.old_value || '').toLowerCase().includes('comment') ||
    String(mainItem?.field || '').toLowerCase().includes('comment') ||
    String(mainItem?.type || '').toLowerCase().includes('comment') ||
    Boolean(mainCommentDetails?.text !== undefined) ||
    Boolean(mainCommentDetails?.deletedText !== undefined)
  );

  const title = isSingle 
    ? (isMainComment
        ? (isMainDeleted ? 'Comment Deleted' : isMainEdited ? 'Comment Edited' : 'Comment Added')
        : (mainItem?.type?.toLowerCase() === 'annotation' ? 'Annotation Event' : 
           isDataEdit ? `${fieldName} Updated` : 
           mainItem?.type))
    : `${changes.length} Fields Updated`;

  const rawUserVal = (isMainComment && (mainCommentDetails?.deletedBy || mainCommentDetails?.editedBy || mainCommentDetails?.author))
    ? (mainCommentDetails.deletedBy || mainCommentDetails.editedBy || mainCommentDetails.author)
    : (mainItem?.user || group.user);
  const userInfo = resolveUserInfo(rawUserVal, orgUsers);
  if (isMainComment && mainCommentDetails?.avatar && !userInfo.avatar) {
    userInfo.avatar = mainCommentDetails.avatar;
  }
  const displayUser = userInfo.name;

  return (
    <div className="w-full">
      {/* Header */}
      <div 
        onClick={() => !isSingle && setExpanded(!expanded)}
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white border border-slate-200 rounded-xl transition-all shadow-2xs group
          ${!isSingle ? 'cursor-pointer hover:border-slate-300 hover:shadow-sm' : ''}
          ${expanded && !isSingle ? 'rounded-b-none border-b-0' : ''}
        `}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center border shadow-3xs ${
            isMainComment
              ? (isMainDeleted 
                  ? 'bg-rose-50 border-rose-100 text-rose-600' 
                  : isMainEdited 
                    ? 'bg-amber-50 border-amber-100 text-amber-600' 
                    : 'bg-emerald-50 border-emerald-100 text-emerald-600')
              : (mainItem?.type?.toLowerCase() === 'annotation' ? 'bg-amber-50 border-amber-100 text-amber-600' : isDataEdit ? 'bg-indigo-50 border-indigo-100 text-indigo-600' : 'bg-slate-50 border-slate-200 text-slate-600')
          }`}>
            {isMainComment ? (isMainDeleted ? <Trash2 size={16} /> : <MessageSquare size={16} />) : (mainItem?.type?.toLowerCase() === 'annotation' ? getAnnotationIcon(fieldName) : <FileEdit size={16} />)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
               <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                 isMainComment 
                   ? (isMainDeleted 
                       ? 'bg-rose-50 border-rose-200 text-rose-700' 
                       : isMainEdited 
                         ? 'bg-amber-50 border-amber-200 text-amber-700' 
                         : 'bg-emerald-50 border-emerald-200 text-emerald-700')
                   : (mainItem?.type?.toLowerCase() === 'annotation' ? 'bg-amber-50 border-amber-200 text-amber-700' : isDataEdit ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-slate-100 border-slate-200 text-slate-600')
               }`}>
                 {isSingle ? (isMainComment ? (isMainDeleted ? 'Comment Deleted' : isMainEdited ? 'Comment Edited' : 'Comment Added') : (mainItem?.type?.toLowerCase() === 'annotation' ? 'Annotation' : isDataEdit ? 'Field Edit' : 'Lifecycle Event')) : 'Batch Update'}
               </span>
               <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1">
                 <Clock size={10} /> {formatDateTime(mainItem?.timestamp || group.timestamp)}
               </span>
            </div>
            <p className="text-sm font-black text-slate-800 flex items-center gap-1.5 truncate">
              {title}
              {!isSingle && (
                expanded ? <ChevronUp size={14} className="text-slate-400 shrink-0" /> : <ChevronDown size={14} className="text-slate-400 shrink-0" />
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {(mainItem?.file_version || group.file_version || mainItem?.version) && (
            <span className="px-2 py-1 text-slate-500 text-[9px] font-bold rounded-md bg-slate-50 border border-slate-100">
              V{mainItem?.file_version || group.file_version || mainItem?.version || 1}
            </span>
          )}
          <div className="flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded-md border border-slate-100 max-w-[150px] sm:max-w-none truncate" title={displayUser}>
            <div className="w-4 h-4 rounded-full bg-teal-600 flex items-center justify-center text-white overflow-hidden shadow-2xs shrink-0 font-bold text-[8px] select-none">
              {userInfo.avatar ? (
                <img src={userInfo.avatar} alt="User" className="w-full h-full object-cover" />
              ) : (
                <span>{userInfo.initial}</span>
              )}
            </div>
            <span className="text-[10px] font-bold text-slate-600 truncate">{displayUser}</span>
          </div>
        </div>
      </div>

      {/* Content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="flex flex-col"
          >
            {changes.map((rawChange, idx) => {
              if (!rawChange) return null;
              const change = parseItem(rawChange);
              const fieldName = change?.field ? getFriendlyFieldName(change.field) : 'File Access';
              const beforeVal = getFriendlyValue(fieldName, change?.old_value, true);
              const afterVal = getFriendlyValue(fieldName, change?.new_value, false);

              const commentObj = parseCommentDetails(change?.new_value);
              const changeIsDeleted = commentObj?.action === 'deleted' || String(change?.field || '').toLowerCase().includes('deleted');
              const changeIsEdited = !changeIsDeleted && (commentObj?.action === 'edited' || String(change?.field || '').toLowerCase().includes('edited') || Boolean(commentObj?.editedAt || commentObj?.editedBy));
              const changeIsComment = (
                fieldName.toLowerCase().includes('comment') ||
                String(change?.old_value || '').toLowerCase().includes('comment') ||
                String(change?.field || '').toLowerCase().includes('comment') ||
                String(change?.type || '').toLowerCase().includes('comment') ||
                Boolean(commentObj?.text !== undefined) ||
                Boolean(commentObj?.deletedText !== undefined)
              );

              if (changeIsComment) {
                const commentText = commentObj?.text || commentObj?.newText || (typeof change?.new_value === 'string' && !change.new_value.startsWith('{') ? change.new_value : '');
                const deletedText = commentObj?.deletedText || change?.old_value || '';
                const isPrivate = commentObj?.isPrivate ?? (String(change?.old_value || '').toLowerCase() === 'private_comment');

                if (changeIsDeleted) {
                  return (
                    <div key={change.id || idx} className="p-4 bg-white border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-rose-700 flex items-center gap-1.5">
                            <Trash2 size={13} /> Comment Deleted
                          </span>
                          {isPrivate && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                              <Lock size={9} /> Private
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">
                          Deleted by <span className="font-semibold text-slate-600">{commentObj?.deletedBy || change?.user || 'User'}</span>
                        </span>
                      </div>

                      {deletedText ? (
                        <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200/80 text-xs text-rose-900 whitespace-pre-wrap break-words font-medium leading-relaxed">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-500 block mb-0.5">Deleted Comment:</span>
                          "{deletedText}"
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">Comment was removed.</p>
                      )}
                    </div>
                  );
                }

                if (changeIsEdited) {
                  return (
                    <div key={change.id || idx} className="p-4 bg-white border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-amber-700 flex items-center gap-1.5">
                            <MessageSquare size={13} /> Comment Edited
                          </span>
                          {isPrivate ? (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                              <Lock size={9} /> Private
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              Public
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">
                          Edited by <span className="font-semibold text-slate-600">{commentObj?.editedBy || change?.user || 'User'}</span>
                        </span>
                      </div>

                      {commentObj?.oldText && (
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500 whitespace-pre-wrap break-words italic">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 not-italic block mb-0.5">Previous Text:</span>
                          "{commentObj.oldText}"
                        </div>
                      )}

                      {commentText && (
                        <div className="p-3 rounded-xl bg-amber-50/40 border border-amber-200 text-xs text-slate-800 whitespace-pre-wrap break-words font-medium leading-relaxed">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block mb-0.5">Updated Text:</span>
                          "{commentText}"
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={change.id || idx} className="p-4 bg-white border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-emerald-700 flex items-center gap-1.5">
                          <MessageSquare size={13} /> Comment Added
                        </span>
                        {isPrivate ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            <Lock size={9} /> Private
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                            Public
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">
                        Added by <span className="font-semibold text-slate-600">{commentObj?.author || change?.user || 'User'}</span>
                      </span>
                    </div>

                    {commentText ? (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap break-words font-medium leading-relaxed">
                        "{commentText}"
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">No comment text recorded.</p>
                    )}
                  </div>
                );
              }

              if (change?.type?.toLowerCase() === 'annotation') {
                return (
                  <div key={change.id || idx} className="p-4 bg-white border-t border-slate-50">
                    <p className="text-xs font-black text-slate-800">{fieldName}</p>
                    <p className="text-[10px] text-slate-500 font-medium mt-0.5">Annotation changes were recorded.</p>
                  </div>
                );
              }

              const changeIsDataEdit = change?.type === 'Data Edited' || change?.type === 'field_edit' || !change?.type;
              
              if (!changeIsDataEdit) {
                return (
                  <div key={change.id || idx} className="p-4 bg-white border-t border-slate-50">
                     <div className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 font-mono text-[11px] font-bold text-slate-600 inline-block">
                        {change?.type}
                     </div>
                  </div>
                );
              }

              return (
                <div key={change.id || idx} className="p-4 bg-white border-t border-slate-50">
                  {!isSingle && (
                    <div className="mb-3">
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Field</p>
                      <p className="text-xs font-black text-slate-800">{fieldName}</p>
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
                    {/* Before */}
                    <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden flex flex-col min-w-0">
                      <div className="px-3 py-1.5 bg-slate-100/50 border-b border-slate-200">
                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Before</span>
                      </div>
                      <div className="p-3 font-mono text-[11px] text-slate-500 break-words whitespace-pre-wrap leading-relaxed opacity-80 min-h-[44px]">
                        {beforeVal || '-'}
                      </div>
                    </div>
                    
                    {/* Arrow */}
                    <div className="flex items-center justify-center sm:px-1 py-1 sm:py-0">
                      <div className="w-6 h-6 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 shrink-0 shadow-3xs">
                         <ArrowRight size={12} className="rotate-90 sm:rotate-0" />
                      </div>
                    </div>

                    {/* After */}
                    <div className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50/30 overflow-hidden flex flex-col min-w-0">
                      <div className="px-3 py-1.5 bg-emerald-100/30 border-b border-emerald-200">
                        <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">After</span>
                      </div>
                      <div className="p-3 font-mono text-[11px] text-emerald-800 font-bold break-words whitespace-pre-wrap leading-relaxed min-h-[44px]">
                        {afterVal || '-'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const parseSteps = (snapshot) => {
  if (!snapshot) return [];
  try {
    const raw = typeof snapshot === 'string' ? JSON.parse(snapshot) : snapshot;
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.steps)) return raw.steps;
      return Object.values(raw).filter(v => v && typeof v === 'object');
    }
    return [];
  } catch {
    return [];
  }
};

// --- Left Panel: Structured Workflow Review Activity Feed ---
const WorkflowActivityFeed = ({ run, editsHistory }) => {
  const snapshotMeta = useMemo(() => parseSnapshotMeta(run?.steps_snapshot), [run?.steps_snapshot]);
  const steps = useMemo(() => parseSteps(run?.steps_snapshot), [run?.steps_snapshot]);

  const tasks = Array.isArray(run?.tasks) ? run.tasks : [];
  const auditLogs = Array.isArray(run?.audit_logs) ? run.audit_logs : [];
  const conditionEvals = Array.isArray(snapshotMeta?.condition_evaluations) ? snapshotMeta.condition_evaluations : [];
  const currentStep = run?.current_step || 1;
  const runStatus = (run?.run_status || 'Running').toUpperCase();
  const isCompleted = runStatus === 'APPROVED' || runStatus === 'COMPLETED';
  const isRejected = runStatus === 'REJECTED';
  const isStopped = runStatus === 'CANCELLED' || runStatus === 'STOPPED';

  const meaningfulEdits = useMemo(() => {
    const rawList = Array.isArray(editsHistory) ? editsHistory : [];
    const filtered = [];
    const seen = new Set();

    for (const e of rawList) {
      if (!e) continue;
      const f = String(e.field_name || '').trim().toLowerCase();
      const actionType = String(e.action_type || '').toLowerCase();
      const oldVal = String(e.old_value || '');
      const newVal = String(e.new_value || '');

      // 1. Ignore file access, system triggers, and extraction logs
      const isFieldAuditJson = typeof newVal === 'string' && newVal.startsWith('{') && newVal.includes('"field"');

      // 1. Ignore file access, system triggers, and extraction logs
      if (
        !isFieldAuditJson && (
          f.includes('file access') ||
          f.includes('document viewed') ||
          f.includes('a i extraction') ||
          f.includes('ai extraction') ||
          f.includes('extraction') ||
          f.includes('document uploaded') ||
          f.includes('workflow status') ||
          f.includes('approval stage') ||
          f === 'document' ||
          f.includes('status') ||
          f.includes('bookmark') ||
          f.includes('watermark') ||
          f.includes('highlight') ||
          actionType === 'access' ||
          actionType === 'view' ||
          actionType === 'download' ||
          e.is_system
        )
      ) {
        continue;
      }

      // 2. Handle nested JSON audit logs if present
      let finalFieldName = e.field_name;
      let finalOldVal = e.old_value;
      let finalNewVal = e.new_value;
      let finalUser = e.user_name || 'Reviewer';

      if (isFieldAuditJson) {
        try {
          const parsed = JSON.parse(newVal);
          if (parsed.field) {
            finalFieldName = parsed.field;
            finalOldVal = parsed.old_value;
            finalNewVal = parsed.new_value;
            if (parsed.user) finalUser = parsed.user;
          }
        } catch {}
      }

      if (typeof finalFieldName === 'string') {
        finalFieldName = finalFieldName
          .replace(/^Field\s+['"]?/i, '')
          .replace(/['"]?\s+modified.*$/i, '')
          .replace(/['"]/g, '')
          .replace(/Line Items\.\d+\./i, '') // Merge Line Items with Header fields
          .trim();
      }

      // If still looks like raw json or unparsed field_edit, skip
      if (typeof finalNewVal === 'string' && finalNewVal.startsWith('{') && finalNewVal.endsWith('}')) {
        continue;
      }
      if (finalOldVal === 'field_edit') {
        finalOldVal = '—';
      }

      if (!finalFieldName) continue;

      const normField = finalFieldName.toLowerCase();
      const normVal = String(finalNewVal).trim();
      const dedupeKey = `${normField}_${normVal}`;

      const existingIdx = filtered.findIndex(item => item.dedupeKey === dedupeKey);
      if (existingIdx !== -1) {
        const existing = filtered[existingIdx];
        const isCurrentOldValMeaningful = finalOldVal && finalOldVal !== 'None' && finalOldVal !== '—' && finalOldVal !== 'field_edit';
        const isExistingOldValEmpty = !existing.oldValue || existing.oldValue === '—' || existing.oldValue === 'None';
        if (isCurrentOldValMeaningful && isExistingOldValEmpty) {
          existing.oldValue = finalOldVal;
        }
        continue;
      }

      const cleanOldVal = finalOldVal === 'None' || !finalOldVal || finalOldVal === 'field_edit' ? '—' : finalOldVal;
      filtered.push({
        id: e.id,
        dedupeKey,
        fieldName: finalFieldName,
        oldValue: cleanOldVal,
        newValue: finalNewVal || '—',
        userName: finalUser,
        createdAt: e.created_at
      });
    }

    return filtered;
  }, [editsHistory]);

  const timelineEvents = [];

  // 1. Initial Trigger Event
  const trigTypeLabel = snapshotMeta?.trigger_type ? ` (${String(snapshotMeta.trigger_type).replace(/_/g, ' ')})` : '';
  timelineEvents.push({
    id: 'trigger',
    title: 'Workflow Triggered',
    type: 'trigger',
    desc: `Workflow started on document under template "${run?.workflow_name || 'Cabinet Workflow'}"${trigTypeLabel}.`,
    timestamp: run?.created_at,
    icon: <PlayCircle size={15} className="text-slate-600 shrink-0" />,
    badgeColor: 'bg-slate-100 text-slate-700 border-slate-200'
  });

  // 1b. Condition Evaluation Results & Branch Splits
  conditionEvals.forEach((ev, eIdx) => {
    timelineEvents.push({
      id: `cond-${eIdx}`,
      title: `Condition: ${ev.label || ev.node_id || 'Branch Check'}`,
      type: 'condition',
      desc: `${ev.matched ? 'Matched' : 'Not Matched'} — ${ev.action || (ev.matched ? 'Proceeded' : 'Skipped')}`,
      timestamp: run?.created_at,
      icon: ev.matched ? <CheckCircle2 size={15} className="text-emerald-600 shrink-0" /> : <AlertTriangle size={15} className="text-amber-600 shrink-0" />,
      badgeColor: ev.matched ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
    });
  });

  // 2. Add Review Tasks & Decisions
  tasks.forEach((t, idx) => {
    const isApproved = t.status === 'Approved';
    const isTaskRejected = t.status === 'Rejected';
    const isPending = t.status === 'Pending';

    if (isApproved || isTaskRejected) {
      timelineEvents.push({
        id: `decision-${t.task_id || t.id || idx}`,
        title: isApproved ? `Stage ${t.step_number} Approved` : `Stage ${t.step_number} Rejected`,
        type: isApproved ? 'approval' : 'rejection',
        user: t.approver_email,
        comment: t.comment,
        desc: isApproved 
          ? `Approved by ${t.approver_email}`
          : `Rejected by ${t.approver_email}`,
        timestamp: t.actioned_at || t.created_at,
        icon: isApproved ? <CheckCircle2 size={15} className="text-emerald-600 shrink-0" /> : <XCircle size={15} className="text-rose-600 shrink-0" />,
        badgeColor: isApproved ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
      });
    }
  });

  // 2b. Workflow Transitions from auditLogs
  auditLogs.forEach((al, aIdx) => {
    if (al.action === 'Workflow Triggered') return;
    timelineEvents.push({
      id: `audit-${al.id || aIdx}`,
      title: al.action || 'Stage Transition',
      type: 'transition',
      user: al.performed_by,
      comment: al.comment,
      desc: `${al.from_node || 'stage'} → ${al.to_node || 'next'}${al.performed_by ? ` (${al.performed_by})` : ''}`,
      timestamp: al.created_at,
      icon: <GitBranch size={15} className="text-blue-600 shrink-0" />,
      badgeColor: 'bg-blue-50 text-blue-800 border-blue-200'
    });
  });

  // 3. Add Document Field Edits
  meaningfulEdits.forEach((e) => {
    timelineEvents.push({
      id: `edit-${e.id}`,
      title: `Field '${getFriendlyFieldName(e.fieldName)}' Corrected`,
      type: 'field_edit',
      user: e.userName,
      desc: `${e.userName} updated value from "${e.oldValue || '—'}" to "${e.newValue || '—'}".`,
      timestamp: e.createdAt,
      icon: <Edit3 size={15} className="text-indigo-600 shrink-0" />,
      badgeColor: 'bg-indigo-50 text-indigo-800 border-indigo-200'
    });
  });

  // 4. Pending Stage Reviewers (if currently running)
  if (!isCompleted && !isRejected && !isStopped) {
    const activeStepConfig = steps.find(s => s && s.step_number === currentStep);
    const activeApprovers = (activeStepConfig?.approvers || []).map(a => a?.value || a).filter(Boolean);
    
    if (activeApprovers.length > 0) {
      timelineEvents.push({
        id: 'pending-next',
        title: `Stage ${currentStep} Pending Review`,
        type: 'pending',
        desc: `Awaiting decision from ${activeApprovers.join(', ')}.`,
        timestamp: null,
        icon: <Clock size={15} className="text-amber-600 shrink-0" />,
        badgeColor: 'bg-amber-50 text-amber-800 border-amber-200'
      });
    }
  }

  // 5. Final Status
  if (isCompleted) {
    timelineEvents.push({
      id: 'final-success',
      title: 'Workflow Completed & Approved',
      type: 'final',
      desc: 'All approval stages have been passed. Document is fully approved.',
      timestamp: run?.updated_at || run?.created_at,
      icon: <CheckCheck size={15} className="text-emerald-600 shrink-0" />,
      badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold'
    });
  } else if (isRejected) {
    timelineEvents.push({
      id: 'final-rejected',
      title: 'Workflow Rejected',
      type: 'final',
      desc: 'Document was rejected during the approval process.',
      timestamp: run?.updated_at || run?.created_at,
      icon: <XCircle size={15} className="text-rose-600 shrink-0" />,
      badgeColor: 'bg-rose-100 text-rose-900 border-rose-300 font-bold'
    });
  }

  // Sort: newest first
  timelineEvents.sort((a, b) => {
    if (!a.timestamp) return -1;
    if (!b.timestamp) return 1;
    return new Date(b.timestamp) - new Date(a.timestamp);
  });

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-3xs p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <Activity size={15} className="text-slate-600" />
          <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
            Review Activity & Audit Ledger
          </h4>
        </div>
        <span className="text-[10px] font-bold text-slate-400">
          {timelineEvents.length} Event{timelineEvents.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="space-y-3">
        {timelineEvents.map((evt) => (
          <div key={evt.id} className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl space-y-2 text-xs overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 truncate">
                {evt.icon}
                <span className="truncate">{evt.title}</span>
              </div>
              <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border shrink-0 ${evt.badgeColor}`}>
                {evt.type}
              </span>
            </div>

            <p className="text-xs text-slate-600 font-medium pl-6 leading-relaxed break-words break-all">
              {evt.desc}
            </p>

            {evt.comment && (
              <div className="ml-6 p-2.5 bg-white border border-slate-200 rounded-lg text-xs italic text-slate-700 break-words break-all">
                "{evt.comment}"
              </div>
            )}

            {evt.timestamp && (
              <div className="text-[10px] text-slate-400 font-medium text-right pt-1">
                {new Date(evt.timestamp).toLocaleString()}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// --- Full Screen Split-View Layout for Workflow Execution and History ---
const WorkflowSplitView = ({ run, editsHistory, orgUsers = [], currentUser, onDecisionDone }) => {
  if (!run) return null;

  const [decisionComment, setDecisionComment] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  const snapshotMeta = useMemo(() => parseSnapshotMeta(run?.steps_snapshot), [run?.steps_snapshot]);
  const steps = useMemo(() => parseSteps(run?.steps_snapshot), [run?.steps_snapshot]);

  const tasks = Array.isArray(run?.tasks) ? run.tasks : [];
  const currentStep = run?.current_step || 1;
  const rawStatus = (run?.run_status || 'Running').toUpperCase();
  const isRunCompleted = rawStatus === 'APPROVED' || rawStatus === 'COMPLETED';
  const isRunRejected = rawStatus === 'REJECTED';
  const isRunCancelled = rawStatus === 'CANCELLED' || rawStatus === 'STOPPED';

  const activeBranches = Array.isArray(snapshotMeta?.active_branches) ? snapshotMeta.active_branches : [];

  const pendingMyTask = useMemo(() => {
    if (isRunCompleted || isRunRejected || isRunCancelled || !currentUser) return null;
    const ids = new Set(
      [currentUser.email, currentUser.username, currentUser.name]
        .filter(Boolean)
        .map(v => String(v).trim().toLowerCase())
    );
    return tasks.find(t =>
      t && String(t.status || '').toUpperCase() === 'PENDING' &&
      ids.has(String(t.approver_email || '').trim().toLowerCase())
    ) || null;
  }, [tasks, currentUser, isRunCompleted, isRunRejected, isRunCancelled]);

  const handleInlineDecision = async (action) => {
    if (!pendingMyTask || submittingDecision) return;
    setSubmittingDecision(true);
    setDecisionError('');
    try {
      const taskId = pendingMyTask.task_id || pendingMyTask.id;
      await APIbridge.client.post(`/org/workflows/tasks/${taskId}/action`, {
        action,
        comment: decisionComment || undefined
      });
      setDecisionComment('');
      if (onDecisionDone) await onDecisionDone();
    } catch (e) {
      setDecisionError(e?.response?.data?.message || e.message || 'Failed to submit decision.');
    } finally {
      setSubmittingDecision(false);
    }
  };

  // KPI 1: Clean 3-State System (RUNNING | COMPLETED | CLOSED)
  const displayStatus = isRunCompleted ? 'COMPLETED' : (isRunRejected || isRunCancelled) ? 'CLOSED' : 'RUNNING';

  // KPI 2: Approval Level Ratio (Approved Levels / Total Levels)
  const totalStages = steps.length || 1;
  const approvedStages = isRunCompleted ? totalStages : Math.max(0, currentStep - 1);
  const stageRatioDisplay = `${approvedStages} / ${totalStages}`;
  const stageSubtitle = `${totalStages} Total Level${totalStages === 1 ? '' : 's'}`;

  // KPI 3: Current Pending Approver (Resolves user name/email)
  const pendingApprover = useMemo(() => {
    if (isRunCompleted) return 'None (All Cleared)';
    if (isRunRejected || isRunCancelled) return 'None (Closed)';

    // 1. Look for pending task in active step
    const currentStepTasks = tasks.filter(t => t && t.step_number === currentStep);
    const pendingTask = currentStepTasks.find(t => (t.status || '').toLowerCase() === 'pending');
    if (pendingTask) {
      const email = pendingTask.approver_email;
      const matchedOrgUser = orgUsers.find(u => u.email?.toLowerCase() === email?.toLowerCase());
      return matchedOrgUser?.name || matchedOrgUser?.full_name || pendingTask.approver_name || email || 'Assigned Reviewer';
    }

    // 2. Look for approver in step configuration
    const activeStepDef = steps.find((s, idx) => (s.step_number || idx + 1) === currentStep);
    if (activeStepDef && Array.isArray(activeStepDef.approvers) && activeStepDef.approvers.length > 0) {
      const firstApp = activeStepDef.approvers[0];
      const val = typeof firstApp === 'object' ? (firstApp.label || firstApp.value || firstApp.email) : firstApp;
      const matchedOrgUser = orgUsers.find(u => u.email?.toLowerCase() === (typeof val === 'string' ? val.toLowerCase() : ''));
      return matchedOrgUser?.name || matchedOrgUser?.full_name || val || 'Assigned Reviewer';
    }

    return 'Pending Review';
  }, [isRunCompleted, isRunRejected, isRunCancelled, tasks, currentStep, steps, orgUsers]);

  // KPI 4: Turnaround Time / Cycle Duration
  const turnaroundTime = useMemo(() => {
    const start = run?.created_at || run?.triggered_at;
    if (!start) return '—';
    const startDate = new Date(start);
    if (isNaN(startDate.getTime())) return '—';

    const isDone = isRunCompleted || isRunRejected || isRunCancelled;
    const endDate = isDone && run?.updated_at ? new Date(run.updated_at) : new Date();
    const diffMs = Math.max(0, endDate.getTime() - startDate.getTime());

    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    let timeStr = '';
    if (diffDays > 0) {
      timeStr = `${diffDays}d ${diffHours % 24}h`;
    } else if (diffHours > 0) {
      timeStr = `${diffHours}h ${diffMins % 60}m`;
    } else if (diffMins > 0) {
      timeStr = `${diffMins}m`;
    } else {
      timeStr = '< 1m';
    }

    return isDone ? `${timeStr} (Total)` : (timeStr === '< 1m' ? 'Just now' : `${timeStr} ago`);
  }, [run, isRunCompleted, isRunRejected, isRunCancelled]);

  return (
    <div className="space-y-6 w-full">
      {/* Top ERP Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Status */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-3xs flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
              Workflow Status
            </span>
            <span className={`text-base font-black uppercase tracking-wide flex items-center gap-1.5 ${
              isRunCompleted ? 'text-emerald-700' : (isRunRejected || isRunCancelled) ? 'text-rose-700' : 'text-amber-700'
            }`}>
              <span className={`w-2 h-2 rounded-full shrink-0 ${
                isRunCompleted ? 'bg-emerald-500' : (isRunRejected || isRunCancelled) ? 'bg-rose-500' : 'bg-amber-500 animate-pulse'
              }`} />
              <span className="truncate">{displayStatus}</span>
            </span>
            <span className="text-[11px] font-semibold text-slate-500 mt-1 block truncate" title={run.workflow_name || 'Cabinet Workflow'}>
              {run.workflow_name || 'Cabinet Workflow'}
              {snapshotMeta?.trigger_type ? ` • ${String(snapshotMeta.trigger_type).replace(/_/g, ' ')}` : ''}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
            <Workflow size={20} />
          </div>
        </div>

        {/* KPI 2: Approval Level Ratio */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-3xs flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
              Approval Level
            </span>
            <span className="text-base font-black text-slate-900 block truncate">
              {stageRatioDisplay}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 mt-1 block truncate">
              {stageSubtitle}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
            <Layers size={20} />
          </div>
        </div>

        {/* KPI 3: Current Pending User */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-3xs flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
              Current Pending
            </span>
            <span className="text-sm font-black text-slate-900 block truncate" title={pendingApprover}>
              {pendingApprover}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 mt-1 block truncate">
              {isRunCompleted ? 'Review completed' : (isRunRejected || isRunCancelled) ? 'Review closed' : `Awaiting Stage ${currentStep} Action`}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white overflow-hidden shadow-2xs shrink-0 font-bold text-sm select-none">
            {(() => {
              const info = resolveUserInfo(pendingApprover, orgUsers);
              return info.avatar ? (
                <img src={info.avatar} alt="User" className="w-full h-full object-cover" />
              ) : (
                <span>{info.initial}</span>
              );
            })()}
          </div>
        </div>

        {/* KPI 4: Turnaround Duration */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-3xs flex items-center justify-between">
          <div className="min-w-0 flex-1 pr-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
              Turnaround Time
            </span>
            <span className="text-base font-black text-slate-900 block truncate">
              {turnaroundTime}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 mt-1 block truncate">
              {isRunCompleted || isRunRejected || isRunCancelled ? 'Total review duration' : 'In review duration'}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
            <Clock size={20} />
          </div>
        </div>
      </div>

      {/* ERP Completion Banner */}
      {isRunCompleted && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-3 text-emerald-900">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <p className="text-xs font-bold">Workflow Completed Successfully</p>
              <p className="text-[11px] text-emerald-700">All approval stages cleared • Document ready for ERP sync</p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase px-2.5 py-1 bg-emerald-600 text-white rounded-lg tracking-wider shrink-0">
            Ready for ERP
          </span>
        </div>
      )}

      {/* Inline Approver Decision Bar for Authorized Approver */}
      {pendingMyTask && (
        <div className="p-4 bg-white border-2 border-indigo-200 rounded-2xl shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck size={16} className="text-indigo-600" />
              <span className="text-xs font-black uppercase tracking-wider text-indigo-950">
                Action Required • Stage {pendingMyTask.step_number} Pending Your Approval
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={decisionComment}
              onChange={(e) => setDecisionComment(e.target.value)}
              placeholder="Optional comment before approving or rejecting..."
              className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none focus:border-indigo-500"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={submittingDecision}
                onClick={() => handleInlineDecision('approve')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <Check size={14} /> Approve
              </button>
              <button
                type="button"
                disabled={submittingDecision}
                onClick={() => handleInlineDecision('reject')}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <XCircle size={14} /> Reject
              </button>
            </div>
          </div>
          {decisionError && (
            <p className="text-xs font-bold text-rose-600">{decisionError}</p>
          )}
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Activity Feed (5 cols) */}
        <div className="lg:col-span-5">
          <WorkflowActivityFeed run={run} editsHistory={editsHistory} />
        </div>

        {/* Right Column: Step Flow Pipeline (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-3xs space-y-6">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                Approval Stages Pipeline
              </h4>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Sequential progression and approver review status
              </p>
            </div>
            <span className="text-xs font-bold text-slate-500">
              {steps.length} Stage{steps.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="space-y-4">
            {steps.map((step, sIdx) => {
              if (!step) return null;
              const stepNum = step.step_number || (sIdx + 1);
              const stepTasks = tasks.filter(t => t && (
                (t.node_id && step.node_id) ? t.node_id === step.node_id : t.step_number === stepNum
              ));

              const branchEntry = activeBranches.find(b =>
                (step.node_id && b.node_id === step.node_id) || b.step_number === stepNum
              );

              let stepStatus = 'upcoming';
              if (isRunCompleted) {
                stepStatus = 'completed';
              } else if (branchEntry) {
                if (branchEntry.status === 'Running') stepStatus = 'active';
                else if (branchEntry.status === 'Completed') stepStatus = 'completed';
                else if (branchEntry.status === 'Rejected') stepStatus = 'rejected';
                else stepStatus = 'stopped';
              } else if (stepNum < currentStep) {
                stepStatus = 'completed';
              } else if (stepNum === currentStep) {
                stepStatus = isRunRejected ? 'rejected' : isRunCancelled ? 'stopped' : 'active';
              }

              const approverList = (Array.isArray(step.approvers) ? step.approvers : []).map(app => {
                if (!app) return null;
                const taskMatch = stepTasks.find(t => 
                  t?.approver_email?.toLowerCase() === (app.value || app)?.toLowerCase()
                );
                let status = taskMatch ? taskMatch.status : (stepStatus === 'completed' ? 'APPROVED' : (isRunCancelled || isRunRejected) ? (isRunCancelled ? 'CANCELLED' : 'STOPPED') : 'PENDING');
                if ((isRunCancelled || isRunRejected) && (String(status).toUpperCase() === 'PENDING')) {
                  status = isRunCancelled ? 'CANCELLED' : 'STOPPED';
                }
                return {
                  ...(typeof app === 'object' ? app : { value: app }),
                  task: taskMatch,
                  status: status,
                  comment: taskMatch?.comment,
                  actioned_at: taskMatch?.actioned_at
                };
              }).filter(Boolean);

              const isGenericName = !step.name || step.name === `Approval Stage ${stepNum}` || step.name === `Stage ${stepNum}`;

              return (
                <div 
                  key={stepNum} 
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    stepStatus === 'active'
                      ? 'bg-slate-50/80 border-slate-400 shadow-xs'
                      : stepStatus === 'completed'
                      ? 'bg-emerald-50/20 border-emerald-200'
                      : stepStatus === 'rejected'
                      ? 'bg-rose-50/20 border-rose-200'
                      : 'bg-white border-slate-200 opacity-80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-900 text-white">
                        STAGE {stepNum}
                      </span>
                      {!isGenericName && (
                        <span className="text-xs font-bold text-slate-800">
                          {step.name}
                        </span>
                      )}
                    </div>

                    <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border ${
                      stepStatus === 'completed'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : stepStatus === 'active'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : stepStatus === 'rejected'
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}>
                      {stepStatus === 'active' ? 'In Review' : stepStatus}
                    </span>
                  </div>

                  {/* Reviewers List in Stage */}
                  <div className="space-y-2">
                    {approverList.map((app, aIdx) => {
                      const appStatus = (app.status || 'PENDING').toUpperCase();
                      const isAppApproved = appStatus === 'APPROVED';
                      const isAppRejected = appStatus === 'REJECTED';
                      const appUserInfo = resolveUserInfo(app.value, orgUsers);

                      return (
                        <div key={aIdx} className="p-3 bg-white border border-slate-200 rounded-xl text-xs space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-7 h-7 rounded-lg bg-teal-600 flex items-center justify-center text-white overflow-hidden shadow-2xs shrink-0 font-bold text-[10px] select-none">
                                {appUserInfo.avatar ? (
                                  <img src={appUserInfo.avatar} alt="Approver" className="w-full h-full object-cover" />
                                ) : (
                                  <span>{appUserInfo.initial}</span>
                                )}
                              </div>
                              <span className="font-bold text-slate-800 truncate" title={appUserInfo.name}>{appUserInfo.name}</span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {app.actioned_at && (
                                <span className="text-[10px] font-mono text-slate-400">
                                  {new Date(app.actioned_at).toLocaleString()}
                                </span>
                              )}
                              <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md shrink-0 ${
                                isAppApproved 
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                  : isAppRejected 
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200' 
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}>
                                {appStatus}
                              </span>
                            </div>
                          </div>

                          {/* Approval / Rejection comment displayed underneath */}
                          {app.comment && (
                            <div className={`p-2.5 rounded-lg text-xs break-words border ${
                              isAppApproved 
                                ? 'bg-emerald-50/50 border-emerald-100 text-emerald-950' 
                                : isAppRejected 
                                ? 'bg-rose-50/50 border-rose-100 text-rose-950' 
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}>
                              <span className="text-[10px] font-bold uppercase tracking-wider block mb-0.5 opacity-70">
                                {isAppApproved ? 'Approval Comment' : isAppRejected ? 'Rejection Reason' : 'Review Note'}:
                              </span>
                              "{app.comment}"
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default function DocumentHistoryTimeline({
  documentName,
  documentId,
  auditId,
  isOpen,
  onClose,
  refreshTrigger,
  mode,
  isSplitDoc,
  isFailedDoc,
  canTriggerWorkflow: canTriggerProp,
  onTriggerWorkflow: onTriggerProp,
  aiTriggering: aiTriggeringProp,
  onDecisionComplete
}) {
  const { user: currentUser } = useApp();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wfContext, setWfContext] = useState(null);
  const [activeTab, setActiveTab] = useState('current');
  const [internalRefresh, setInternalRefresh] = useState(0);
  const [orgUsers, setOrgUsers] = useState([]);
  const [localTriggering, setLocalTriggering] = useState(false);
  const [triggerFeedback, setTriggerFeedback] = useState(null);

  const isSplitDocument = Boolean(
    isSplitDoc ||
    (documentName && documentName.toLowerCase().includes('split')) ||
    (wfContext?.doc?.ai_status === 'Split' || wfContext?.doc?.ai_status === 'Splitting') ||
    String(wfContext?.doc?.document_name || '').toLowerCase().includes('split') ||
    String(wfContext?.doc?.cabinet || '').toLowerCase().includes('split')
  );

  const isFailedDocument = Boolean(
    isFailedDoc ||
    String(wfContext?.doc?.ai_status || '').toLowerCase() === 'failed' ||
    String(wfContext?.doc?.status || '').toLowerCase() === 'failed'
  );

  useEffect(() => {
    if (isOpen) {
      APIbridge.getOrgUsers().then(users => setOrgUsers(users)).catch(() => {});
    }
  }, [isOpen]);

  const docIdentifier = documentId || documentName;

  const fetchWfContext = async () => {
    if (!isOpen || mode !== 'workflow' || !docIdentifier) return;
    setLoading(true);
    try {
      const res = await APIbridge.client.get(`/org/workflows/doc/${docIdentifier}`);
      if (res.data) {
        setWfContext(res.data);
        setActiveTab('current');
      }
    } catch (e) {
      console.error('Failed to fetch workflow context in timeline', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWfContext();
  }, [docIdentifier, isOpen, mode, refreshTrigger, internalRefresh]);

  useEffect(() => {
    const fetchHistory = async () => {
      if (!isOpen || mode === 'workflow' || !docIdentifier) return;
      setLoading(true);
      setError('');
      try {
        let res;
        if (auditId) {
          res = await APIbridge.getAuditRecord(auditId);
        } else {
          res = await APIbridge.getDocumentEditHistory(docIdentifier);
        }

        const sortedRes = (res || []).sort((a, b) => new Date(b.timestamp || b.created_at) - new Date(a.timestamp || a.created_at));
        setHistory(sortedRes);
      } catch (err) {
        setError('Failed to load history.');
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
  }, [documentName, auditId, isOpen, refreshTrigger, internalRefresh, mode]);

  const groupedHistory = useMemo(() => {
    const grouped = [];
    history.forEach(item => {
      grouped.push({
        id: item.id || Math.random().toString(),
        type: 'single',
        item: item
      });
    });

    return grouped;
  }, [history]);

  const allRuns = useMemo(() => {
    if (!wfContext) return [];
    const runs = wfContext.allRuns || (wfContext.activeRun ? [wfContext.activeRun] : []);
    const topTasks = wfContext.tasks || [];
    return runs.map(r => ({
      ...r,
      tasks: Array.isArray(r.tasks) && r.tasks.length > 0 ? r.tasks : topTasks.filter(t => t.workflow_run_id === r.run_id)
    }));
  }, [wfContext]);

  const runningRun = useMemo(() => {
    if (!wfContext) return null;
    const active = allRuns.find(r => r.run_status === 'Running') || (wfContext.activeRun?.run_status === 'Running' ? wfContext.activeRun : null);
    if (!active) return null;
    return {
      ...active,
      tasks: Array.isArray(active.tasks) && active.tasks.length > 0 ? active.tasks : (wfContext.tasks || [])
    };
  }, [allRuns, wfContext]);

  const pastRuns = useMemo(() => {
    if (runningRun) {
      return allRuns.filter(r => r && String(r.run_id) !== String(runningRun.run_id));
    }
    // If no run is actively running, allRuns[0] is displayed under 'current' (Current Execution)
    // So pastRuns must only contain earlier runs (index 1 onwards) to prevent duplicate tabs!
    return allRuns.slice(1);
  }, [allRuns, runningRun]);

  const selectedRun = useMemo(() => {
    if (activeTab === 'current') {
      return runningRun || allRuns[0] || null;
    }
    return pastRuns.find(r => String(r?.run_id) === String(activeTab)) || allRuns.find(r => String(r?.run_id) === String(activeTab)) || null;
  }, [activeTab, runningRun, pastRuns, allRuns]);

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        mode === 'workflow' ? (
          /* ══ WORKFLOW HISTORY: FULL-SCREEN SLIDE PANEL ══ */
          <div 
            className="fixed inset-y-0 right-0 z-[120] flex flex-col bg-slate-50 overflow-hidden shadow-2xl border-l border-slate-200 transition-[left] duration-300 ease-out font-sans"
            style={{ left: 'var(--sidebar-width, 72px)' }}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full h-full flex flex-col overflow-hidden bg-slate-50"
            >
              {/* Modal Header */}
              <div className="px-6 md:px-10 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0 shadow-3xs">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <History size={20} />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900 uppercase tracking-tight">
                      Workflow History
                    </h2>
                    <p className="text-xs text-slate-500 font-medium">
                      {documentName} • Step Decisions & Approver Trail
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={onClose}
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Switcher: Current Execution vs Previous Runs */}
              <div className="px-6 md:px-10 py-3 bg-white border-b border-slate-200 flex items-center gap-2 overflow-x-auto shrink-0">
                <button
                  onClick={() => setActiveTab('current')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-2 border cursor-pointer ${
                    activeTab === 'current'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{runningRun ? 'Current Execution' : allRuns.length > 0 ? `Latest Run (#${allRuns.length})` : 'Current Execution'}</span>
                  <span className={`text-[9px] uppercase font-black px-2 py-0.5 rounded-full ${
                    isSplitDocument
                      ? 'bg-purple-500 text-white'
                      : isFailedDocument
                      ? 'bg-rose-500 text-white'
                      : runningRun 
                      ? 'bg-amber-500 text-white' 
                      : allRuns.length > 0 
                      ? (((allRuns[0]?.run_status || '').toUpperCase() === 'APPROVED' || (allRuns[0]?.run_status || '').toUpperCase() === 'COMPLETED') 
                          ? 'bg-emerald-500 text-white' 
                          : 'bg-rose-500 text-white')
                      : 'bg-slate-200 text-slate-700'
                  }`}>
                    {isSplitDocument
                      ? 'SPLIT DOCUMENT'
                      : isFailedDocument
                      ? 'FAILED'
                      : runningRun 
                      ? 'RUNNING' 
                      : allRuns.length > 0 
                      ? (((allRuns[0]?.run_status || '').toUpperCase() === 'APPROVED' || (allRuns[0]?.run_status || '').toUpperCase() === 'COMPLETED') 
                          ? 'COMPLETED' 
                          : 'CLOSED') 
                      : 'NOT ENABLED'}
                  </span>
                </button>

                {pastRuns.map((r, pIdx) => {
                  const isSelected = String(activeTab) === String(r.run_id);
                  const rawStatus = (r.run_status || 'Stopped').toUpperCase();
                  const status = (rawStatus === 'APPROVED' || rawStatus === 'COMPLETED') ? 'COMPLETED' : (rawStatus === 'REJECTED' || rawStatus === 'CANCELLED' || rawStatus === 'STOPPED') ? 'CLOSED' : rawStatus;
                  return (
                    <button
                      key={r.run_id}
                      onClick={() => setActiveTab(String(r.run_id))}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-2 border cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>Previous Run #{pastRuns.length - pIdx}</span>
                      <span className={`text-[9px] uppercase font-black px-2 py-0.5 rounded-full ${
                        status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-700' : status === 'CLOSED' ? 'bg-rose-500/20 text-rose-700' : 'bg-slate-200 text-slate-700'
                      }`}>
                        {status}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-6 md:p-8 custom-scrollbar bg-slate-50">
                {loading ? (
                  <div className="flex flex-col items-center justify-center py-24 text-slate-500">
                    <Loader2 className="animate-spin mb-3 text-slate-700" size={32} />
                    <p className="text-xs font-bold uppercase tracking-widest">Retrieving workflow lifecycle...</p>
                  </div>
                ) : activeTab === 'current' && (isSplitDocument || isFailedDocument || (!runningRun && allRuns.length === 0)) ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-3xs max-w-lg mx-auto my-12 space-y-4">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                      isSplitDocument ? 'bg-purple-50 text-purple-600 border border-purple-100' :
                      isFailedDocument ? 'bg-rose-50 text-rose-600 border border-rose-100' :
                      'bg-slate-100 text-slate-400'
                    }`}>
                      {isFailedDocument ? <AlertCircle size={24} /> : <Layers size={24} />}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                        {isSplitDocument ? 'Split Document' : isFailedDocument ? 'Document Processing Failed' : 'Workflow Not Enabled'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        {isSplitDocument 
                          ? 'This is a split document, so no workflows are attached to this file. Each split child document is processed and routed through workflows individually.'
                          : isFailedDocument
                          ? 'Document extraction or processing failed. No workflow was triggered because no data could be extracted. When the file is re-processed or uploaded again, workflow rules will automatically evaluate and execute.'
                          : 'This document does not have an active workflow execution, or workflows are not configured for this cabinet.'}
                      </p>
                    </div>
                  </div>
                ) : selectedRun ? (
                  <WorkflowSplitView 
                    run={selectedRun} 
                    editsHistory={wfContext?.editsHistory || []} 
                    orgUsers={orgUsers}
                    currentUser={currentUser}
                    onDecisionDone={async () => {
                      setInternalRefresh(r => r + 1);
                      if (onDecisionComplete) await onDecisionComplete();
                    }}
                  />
                ) : (
                  <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-3xs max-w-lg mx-auto my-12 space-y-4">
                    <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto text-slate-400">
                      <Layers size={24} />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">No Workflow Execution Found</h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        This document has not been triggered through any approval workflow yet.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Manual Trigger Bar inside Workflow History Section */}
              {!loading && !isSplitDocument && !isFailedDocument && (
                Boolean(canTriggerProp) || (Boolean(wfContext?.hasManualWorkflow) && !runningRun && !wfContext?.hasRunForActiveWorkflow)
              ) && (
                <div className="px-6 md:px-8 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="text-xs text-slate-600 font-medium">
                    {triggerFeedback ? (
                      <span className={triggerFeedback.type === 'error' ? 'text-rose-600 font-bold' : 'text-emerald-700 font-bold'}>
                        {triggerFeedback.message}
                      </span>
                    ) : (
                      <span>A manual-trigger workflow is available for this document.</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(aiTriggeringProp || localTriggering)}
                    onClick={async () => {
                      setTriggerFeedback(null);
                      if (onTriggerProp) {
                        await onTriggerProp();
                        setInternalRefresh(r => r + 1);
                        return;
                      }
                      if (!docIdentifier) return;
                      setLocalTriggering(true);
                      try {
                        const res = await APIbridge.client.post(`/org/workflows/retrigger/${docIdentifier}`);
                        if (res.data?.success) {
                          setTriggerFeedback({ type: 'success', message: res.data.message || 'Workflow triggered successfully.' });
                          setInternalRefresh(r => r + 1);
                          if (onDecisionComplete) await onDecisionComplete();
                        } else {
                          setTriggerFeedback({ type: 'error', message: res.data?.message || 'Document did not match workflow conditions.' });
                        }
                      } catch (err) {
                        setTriggerFeedback({ type: 'error', message: err?.response?.data?.message || 'Failed to trigger workflow.' });
                      } finally {
                        setLocalTriggering(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                  >
                    {(aiTriggeringProp || localTriggering) ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                    {(aiTriggeringProp || localTriggering) ? 'Triggering...' : 'Trigger Workflow'}
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        ) : (
          /* ══ AUDIT HISTORY: CENTERED BLURRED MODAL POPUP (EXACT MATCH FOR USER ATTACHED IMAGE) ══ */
          <div 
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 md:p-8 bg-slate-950/60 backdrop-blur-md"
            style={{ backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-slate-50 rounded-[2.5rem] shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-200"
            >
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-white/80 backdrop-blur-sm sticky top-0 z-20">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center text-primary-600 bg-primary-50 border border-primary-100 shadow-3xs">
                    <Clock size={20} />
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-800 leading-tight tracking-tight">
                      Audit History
                    </h2>
                    <p className="text-[10px] font-bold text-slate-500 mt-0.5 uppercase tracking-widest">
                      {groupedHistory.length} • ACTIVITY LOGS
                    </p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-all shadow-3xs cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Content Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-slate-50/50">
                {loading ? (
                  <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                    <Loader2 className="animate-spin mb-4" size={32} />
                    <p className="text-xs font-black uppercase tracking-widest">Retrieving audit trail...</p>
                  </div>
                ) : error ? (
                  <div className="bg-rose-50 border border-rose-200 rounded-3xl p-8 flex items-center gap-4 text-rose-700">
                    <AlertCircle size={32} />
                    <p className="font-bold text-lg">{error}</p>
                  </div>
                ) : groupedHistory.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-[2rem] p-12 text-center shadow-sm">
                    <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-6 border border-slate-100">
                      <Clock className="text-slate-400" size={40} />
                    </div>
                    <h3 className="text-2xl font-black text-slate-800">No activity logged</h3>
                    <p className="text-slate-500 mt-2 max-w-xs mx-auto text-sm font-medium">
                      Changes made to this document will be tracked here in detail.
                    </p>
                  </div>
                ) : (
                  <div className="relative pb-4">
                    {/* Vertical Line */}
                    <div className="absolute left-[1.5rem] top-4 bottom-0 w-[2px] bg-slate-200 rounded-full" />

                    <div className="space-y-6">
                      {groupedHistory.map((group, idx) => (
                        <motion.div
                          key={group.id || idx}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.03 }}
                          className="relative pl-14"
                        >
                          {/* Dot Icon */}
                          <div className="absolute left-[1.5rem] top-4 -translate-x-1/2 w-4 h-4 bg-white border-[3px] border-primary-100 rounded-full z-10 flex items-center justify-center shadow-3xs">
                            <div className={`w-1.5 h-1.5 rounded-full ${group.is_system || group.item?.is_system ? 'bg-slate-400' : 'bg-primary-500'}`} />
                          </div>

                          <AuditCard group={group} documentName={documentName} orgUsers={orgUsers} />
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-between shrink-0">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Activity size={12} />
                  SHOWING {groupedHistory.length} LIFECYCLE EVENTS
                </p>
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-slate-800 rounded-xl text-[11px] font-black uppercase tracking-widest text-white hover:bg-slate-700 transition-all shadow-sm active:scale-95 cursor-pointer"
                >
                  CLOSE HISTORY
                </button>
              </div>
            </motion.div>
          </div>
        )
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
