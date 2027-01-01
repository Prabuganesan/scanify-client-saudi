import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2, Eye, History, FileText, RefreshCw, Search, Mail, FolderPlus, Send, X, Download, Info, Paperclip, AlertTriangle, CheckSquare, Filter, XCircle, MoreVertical, Trash2, Calendar, ChevronDown, Check, Lock, Unlock, EyeOff, ShieldCheck, LayoutDashboard, Key, List, FolderCog } from 'lucide-react';
import APIbridge from '../services/APIbridge';
import { useApp } from '../context/AppContext';
import DocumentPreview from '../components/documents/DocumentPreview';
import ConfirmDialog from '../components/common/ConfirmDialog';
import gmailLogo from '../assets/logos/gmail.svg';
import outlookLogo from '../assets/logos/outlook.svg';
import zohomailLogo from '../assets/logos/zohomail.svg';
import * as XLSX from 'xlsx';

// ─── helpers ───────────────────────────────────────────────────────────────

const ALLOWED_EXTS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'txt', 'csv']);

function formatBytes(bytes) {
  if (!bytes) return '—';
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatDate(str) {
  if (!str) return '—';
  try {
    const d = new Date(str);
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return str; }
}

function senderName(raw) {
  if (!raw) return '—';
  const m = raw.match(/^(.+?)\s*</);
  return m ? m[1].trim().replace(/^"|"$/g, '') : raw.split('@')[0];
}

function extractEmail(raw) {
  if (!raw) return '—';
  const m = raw.match(/<([^>]+)>/);
  if (m) return m[1].trim();
  // If it's already just an email
  if (raw.includes('@')) {
    const parts = raw.split(' ');
    for (const p of parts) {
      if (p.includes('@')) return p.replace(/^"|"$/g, '');
    }
  }
  return raw;
}

// ─── Attachment/Body Preview Modal ─────────────────────────────────────────

function PreviewModal({ isOpen, onClose, item, bodyText, bodyHtml, fileUrl, mailProvider, onUnlockSuccess }) {
  const [password, setPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  // Reset state when opened with a new item
  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setUnlockError('');
      setDownloaded(false);
    }
  }, [isOpen, item]);

  if (!isOpen || !item) return null;
  const isBody = item.item_type === 'body';
  const ext = item.file_type?.toLowerCase();
  const isUnsupported = !isBody && ext && !ALLOWED_EXTS.has(ext);
  const isLocked = item.security_status === 'PASSWORD_PROTECTED' || item.security_status === 'INVALID_PASSWORD';

  const handleUnlock = async () => {
    if (!password) return;
    setUnlocking(true);
    setUnlockError('');
    try {
      await APIbridge.client.post(`/org/integrations/${mailProvider}/items/${item.id}/unlock`, { password });
      if (onUnlockSuccess) onUnlockSuccess(item.id);
    } catch (err) {
      setUnlockError(APIbridge.getError(err) || 'Incorrect password or failed to unlock');
    } finally {
      setUnlocking(false);
    }
  };

  const handleDownloadClick = (e) => {
    if (downloaded) {
      e.preventDefault();
      return;
    }
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  const hasBlockHtml = /<\s*(p|div|br|table|ul|ol|li|blockquote|h[1-6]|section|article)\b/i.test(bodyHtml || '');
  const styledBodyHtml = bodyHtml
    ? `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body {
        margin: 0;
        padding: 20px 24px;
        font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 14px;
        line-height: 1.65;
        color: #1e293b;
        background: #ffffff;
        word-break: break-word;
        overflow-wrap: anywhere;
        ${hasBlockHtml ? '' : 'white-space: pre-wrap;'}
      }
      img { max-width: 100%; height: auto; }
      table { max-width: 100%; border-collapse: collapse; }
      p { margin: 0 0 12px 0; }
      blockquote {
        margin: 12px 0;
        padding: 10px 14px;
        border-left: 3px solid #cbd5e1;
        background: #f8fafc;
        color: #475569;
        border-radius: 0 8px 8px 0;
      }
      pre { white-space: pre-wrap; font-family: inherit; }
      a { color: #2563eb; text-decoration: underline; }
    </style>
  </head>
  <body>${bodyHtml}</body>
</html>`
    : '';

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 md:p-8" style={{ background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-5xl h-[86vh] rounded-2xl overflow-hidden flex flex-col shadow-2xl border border-slate-200 bg-white animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between flex-shrink-0 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-100 border border-slate-200 flex-shrink-0">
              {isBody ? <Mail className="text-slate-600" size={20} /> : <FileText className="text-slate-600" size={20} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black leading-tight truncate max-w-[480px]" style={{ color: '#0f172a' }}>
                {isBody ? 'Email Body' : item.file_name}
              </h3>
              <p className="text-[10px] font-black uppercase tracking-widest mt-0.5 text-slate-500">
                {isBody ? (bodyHtml ? 'Email Content Preview' : 'Plain Text Preview') : 'Attachment Preview'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isBody && fileUrl && (
              <a href={fileUrl} download={item.file_name} target="_blank" rel="noreferrer"
                onClick={handleDownloadClick}
                className={`p-2.5 rounded-xl transition-all ${downloaded ? 'text-emerald-500 bg-emerald-50 cursor-default' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'}`}
                title={downloaded ? 'Downloaded' : 'Download'}>
                {downloaded ? <Check size={18} /> : <Download size={18} />}
              </a>
            )}
            <button onClick={onClose}
              className="p-2.5 rounded-xl transition-all text-slate-500 hover:text-rose-600 hover:bg-rose-50">
              <X size={18} />
            </button>
          </div>
        </div>
        {isUnsupported && (
          <div className="mx-7 mt-4 rounded-xl p-3.5 flex items-start gap-3 flex-shrink-0 bg-amber-50 border border-amber-200 text-amber-800">
            <AlertTriangle className="flex-shrink-0 mt-0.5 text-amber-500" size={16} />
            <div>
              <p className="text-xs font-black uppercase tracking-wider leading-tight text-amber-900">Unsupported File Format for AI Processing</p>
              <p className="text-[11px] font-semibold mt-0.5 leading-snug text-amber-700">
                This file format (<strong>.{ext}</strong>) is not fully supported for automated AI data extraction.
              </p>
            </div>
          </div>
        )}
        {/* Body */}
        <div className="flex-1 min-h-0 p-5 overflow-auto bg-slate-50">
          {isBody ? (
            bodyHtml ? (
              <iframe
                srcDoc={styledBodyHtml}
                className="w-full h-full rounded-xl bg-white border border-slate-200 shadow-sm"
                sandbox="allow-same-origin"
                title="Email body"
              />
            ) : (
              <div className="h-full overflow-auto p-6 rounded-xl bg-white text-slate-700 border border-slate-200 shadow-sm text-sm leading-relaxed whitespace-pre-wrap font-sans">
                {bodyText || '(No body content)'}
              </div>
            )
          ) : isLocked ? (
            <div className="h-full flex flex-col items-center justify-center p-8 bg-white rounded-2xl border border-slate-200 shadow-sm text-center">
              <div className="w-16 h-16 rounded-2xl bg-rose-50 flex items-center justify-center mb-4">
                <Lock className="text-rose-500" size={32} />
              </div>
              <h4 className="text-lg font-black text-slate-800 mb-1">Document is Locked</h4>
              <p className="text-sm font-semibold text-slate-500 max-w-sm mb-6">
                This document is password protected. Please enter the password to unlock it for preview and AI processing.
              </p>
              <div className="w-full max-w-xs space-y-3">
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter password..."
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleUnlock()}
                    className="w-full h-11 px-4 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-center outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {unlockError && <div className="text-xs font-bold text-rose-500">{unlockError}</div>}
                <button
                  onClick={handleUnlock}
                  disabled={unlocking || !password}
                  className="w-full h-11 rounded-xl text-sm font-bold text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                >
                  {unlocking ? <Loader2 size={16} className="animate-spin" /> : <Unlock size={16} />}
                  {unlocking ? 'Unlocking...' : 'Unlock Document'}
                </button>
              </div>
            </div>
          ) : (
            <DocumentPreview fileUrl={fileUrl} ext={(item.file_type || item.file_name?.split('.').pop())?.toLowerCase()} title={item.file_name} className="h-full shadow-inner rounded-2xl" />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── Push History Modal ──────────────────────────────────────────────────
function formatOrdinalPush(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th Push`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st Push`;
  if (mod10 === 2) return `${n}nd Push`;
  if (mod10 === 3) return `${n}rd Push`;
  return `${n}th Push`;
}

function formatOrdinalReplacement(n) {
  if (!n || n <= 0) return 'Replaced Existing';
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th Replacement`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st Replacement`;
  if (mod10 === 2) return `${n}nd Replacement`;
  if (mod10 === 3) return `${n}rd Replacement`;
  return `${n}th Replacement`;
}

function getPushRecordBarClass({ isDeleted, isNotPushed, isPending, hasReplacement, isAuto }) {
  if (isDeleted) return 'bg-rose-500';
  if (isNotPushed) return 'bg-rose-400';
  if (isPending) return 'bg-slate-300';
  if (hasReplacement) return 'bg-amber-400';
  if (isAuto) return 'bg-sky-400';
  return 'bg-emerald-400';
}

function renderPushStatusBadge({ isSuccess, isPending, isDeleted, isDuplicate, successPushSeq }) {
  if (isDeleted) {
    return (
      <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black uppercase tracking-wider">
        Deleted in Cabinet
      </span>
    );
  }
  if (isSuccess) {
    return (
      <>
        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-black uppercase tracking-wider">
          {formatOrdinalPush(successPushSeq)}
        </span>
        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase tracking-wider">
          Pushed
        </span>
      </>
    );
  }
  if (isPending) {
    return (
      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-black uppercase tracking-wider">
        Pending Sync
      </span>
    );
  }
  if (isDuplicate) {
    return (
      <>
        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase tracking-wider">
          Duplicate
        </span>
        <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black uppercase tracking-wider">
          Not Pushed
        </span>
      </>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black uppercase tracking-wider">
      Not Pushed
    </span>
  );
}

function PushHistoryModal({ isOpen, onClose, history, loading, emailSubject, itemName }) {
  if (!isOpen) return null;
  const isSingleItem = Boolean(itemName);

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center flex-shrink-0">
              <History className="text-primary-600" size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-slate-900">Push History</h3>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mt-0.5 truncate">
                {emailSubject || 'Email'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-all"><X size={18} /></button>
        </div>

        {isSingleItem && (
          <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center gap-2 flex-shrink-0">
            <FileText size={14} className="text-primary-600 flex-shrink-0" />
            <span className="text-xs font-black text-slate-800 truncate" title={itemName}>{itemName}</span>
          </div>
        )}

        <div className="p-6 overflow-y-auto min-h-0 flex-1 bg-slate-50/30 custom-scrollbar">
          {loading ? (
            <div className="flex items-center justify-center h-32 gap-3 text-slate-500">
              <Loader2 className="animate-spin" size={20} />
              <span className="text-sm font-semibold">Loading history...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 gap-3 text-slate-500">
              <Info size={24} className="text-slate-600" />
              <span className="text-sm font-bold text-slate-600">No push history found.</span>
            </div>
          ) : (
            <div className="relative space-y-4">
              {(() => {
                let successPushSeq = 0;
                return history.map((record, idx) => {
                  const status = record.status || 'SUCCESS';
                  const isSuccess = status === 'SUCCESS';
                  const isPending = status === 'PENDING';
                  const isDeleted = status === 'DELETED';
                  const isNotPushed = status === 'SKIPPED' || status === 'FAILED';
                  const isDuplicate = status === 'SKIPPED' && String(record.failure_reason || '').toLowerCase().includes('duplicate');
                  if (isSuccess) successPushSeq += 1;

                  const isAuto = !isDeleted && (record.push_type === 'auto' || record.pushed_by === 'System (Auto)');
                  const isManual = !isDeleted && record.push_type === 'manual';
                  const hasReplacement = isSuccess && Boolean(
                    record.is_replaced ||
                    (record.replaced_document_names && record.replaced_document_names.length > 0) ||
                    (record.replaced_document_ids && record.replaced_document_ids.length > 0)
                  );
                  const replacedList = (record.replaced_document_names && record.replaced_document_names.length > 0)
                    ? record.replaced_document_names
                    : (record.replaced_document_ids || []).filter(Boolean);

                  const leftBarClass = getPushRecordBarClass({ isDeleted, isNotPushed, isPending, hasReplacement, isAuto });

                  return (
                    <div key={record.id || idx} className={`bg-white border rounded-xl p-4 shadow-sm relative overflow-hidden ${isNotPushed || isDeleted ? 'border-rose-200' : 'border-slate-200'}`}>
                      <div className={`absolute top-0 left-0 w-1 h-full ${leftBarClass}`} />
                      <div className="flex flex-wrap justify-between items-start gap-2 mb-3 ml-2">
                        <div className="space-y-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            {renderPushStatusBadge({ isSuccess, isPending, isDeleted, isDuplicate, successPushSeq })}
                            {isAuto && (
                              <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-black uppercase tracking-wider">
                                Automatic Push
                              </span>
                            )}
                            {!isAuto && isManual && (
                              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black uppercase tracking-wider">
                                Manual Push
                              </span>
                            )}
                            {!isAuto && !isManual && !isDeleted && !isPending && isSuccess && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-black uppercase tracking-wider">
                                Legacy Push
                              </span>
                            )}
                            {hasReplacement && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase tracking-wider">
                                {formatOrdinalReplacement(record.replacement_seq)}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs">
                            {record.workspace_name && (
                              <span className="text-slate-500 font-semibold">
                                Workspace Name: <strong className="text-slate-800 font-black">{record.workspace_name}</strong>
                              </span>
                            )}
                            <span className="text-slate-500 font-semibold">
                              Cabinet Name: <strong className="text-slate-800 font-black">{record.cabinet_name || record.cabinet_id}</strong>
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-semibold text-slate-500">
                            {record.pushed_at ? formatDate(record.pushed_at) : (isPending ? 'Enabled Cabinet' : '—')}
                          </p>
                          {record.pushed_by && (
                            <p className="text-[10px] font-bold text-slate-400 mt-0.5">By: {record.pushed_by}</p>
                          )}
                        </div>
                      </div>

                      {(isNotPushed || isPending || isDeleted) && record.failure_reason && (
                        <div className={`ml-2 mb-3 px-3 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                          isNotPushed || isDeleted
                            ? 'bg-rose-50/70 border-rose-200 text-rose-800'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}>
                          <AlertCircle size={14} className={`flex-shrink-0 mt-0.5 ${isNotPushed || isDeleted ? 'text-rose-500' : 'text-slate-400'}`} />
                          <div>
                            <span className="font-black uppercase text-[10px] tracking-wider mr-1.5">Reason:</span>
                            <span className="font-semibold">{record.failure_reason}</span>
                          </div>
                        </div>
                      )}

                      {hasReplacement && (
                        <div className="ml-2 mb-3 px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                          <span className="font-black uppercase text-[10px] tracking-wider mr-1.5">Replaced:</span>
                          <span className="font-semibold">
                            {replacedList.length > 0 ? replacedList.join(', ') : 'Existing document in cabinet'}
                          </span>
                        </div>
                      )}

                      {!isSingleItem && (
                        <div className="ml-2 bg-slate-50 rounded-lg p-3 border border-slate-100">
                          <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">
                            {isDeleted ? 'Deleted Item' : (isNotPushed || isPending ? 'Target Item' : 'Items Pushed')}
                          </p>
                          <ul className="space-y-1.5">
                            {record.item_details?.map(item => (
                              <li key={item.id} className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                                {item.type === 'body' ? <Mail size={12} className="text-indigo-500" /> : <Paperclip size={12} className="text-slate-500" />}
                                <span className="truncate">{item.type === 'body' ? 'Email Body (.txt)' : item.name}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}


// ─── Push to Cabinet Modal ──────────────────────────────────────────────────

function PushModal({ isOpen, items, emailSubject, selectedEmail, onClose, onPush, onCabinetNoAgent, loading }) {
  const { workspaces, fetchWorkspaces } = useApp();
  const [modalWorkspaces, setModalWorkspaces] = useState([]);
  const [workspace, setWorkspace] = useState('');
  const [cabinets, setCabinets] = useState([]);
  const [cabinet, setCabinet] = useState('');
  const [error, setError] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState(false);
  const [duplicateMessage, setDuplicateMessage] = useState('');

  const displayedWorkspaces = modalWorkspaces.length > 0 ? modalWorkspaces : workspaces;
  const displayedCabinets = cabinets;

  // Reset internal state when modal opens, refresh current workspaces, and auto-detect default mailbox cabinet
  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setDuplicateWarning(false);
    setDuplicateMessage('');

    let cancelled = false;
    const init = async () => {
      let currentWorkspaces = workspaces;
      try {
        const freshWs = await APIbridge.getList('Scanify Workspace', {
          fields: '["name", "workspace_name", "status"]',
          filters: { status: 'Active' },
        });
        if (Array.isArray(freshWs) && freshWs.length > 0) {
          currentWorkspaces = freshWs;
        }
        if (typeof fetchWorkspaces === 'function') {
          fetchWorkspaces().catch(() => {});
        }
      } catch (e) {
        console.warn('Failed to refresh workspaces in PushModal', e);
      }

      if (cancelled) return;
      setModalWorkspaces(currentWorkspaces || []);

      let allActiveCabinets = [];
      try {
        allActiveCabinets = await APIbridge.getList('Scanify Cabinet', {
          includeAll: true,
          fields: '["name","cabinet_name","workspace","status","assigned_mailbox","ai_agent_service","ai_agent_id"]',
          filters: { status: 'Active' },
        });
      } catch (e) {
        console.warn('Failed to fetch cabinets in PushModal', e);
      }

      if (cancelled) return;

      let targetWorkspace = currentWorkspaces.length > 0 ? String(currentWorkspaces[0].name) : '';
      let targetCabinet = '';

      if (selectedEmail && allActiveCabinets.length > 0) {
        const assignedMatch = allActiveCabinets.find(
          c => String(c.assigned_mailbox || '').trim().toLowerCase() === String(selectedEmail).trim().toLowerCase()
        );
        if (assignedMatch && assignedMatch.workspace) {
          targetWorkspace = String(assignedMatch.workspace);
          targetCabinet = String(assignedMatch.name);
        }
      }

      if (targetWorkspace) {
        setWorkspace(targetWorkspace);
        const wsCabs = allActiveCabinets.filter(c => String(c.workspace) === String(targetWorkspace));
        setCabinets(wsCabs);

        if (targetCabinet && wsCabs.some(c => String(c.name) === String(targetCabinet))) {
          setCabinet(targetCabinet);
        } else if (wsCabs.length > 0) {
          setCabinet(String(wsCabs[0].name));
        } else {
          setCabinet('');
        }
      } else {
        setWorkspace('');
        setCabinets([]);
        setCabinet('');
      }
    };

    init();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedEmail]);

  // When workspace changes manually, show all active cabinets in that workspace
  const handleWorkspaceChange = async (newWs) => {
    setWorkspace(newWs);
    setDuplicateWarning(false);
    setDuplicateMessage('');
    if (!newWs) {
      setCabinets([]);
      setCabinet('');
      return;
    }
    try {
      const cabs = await APIbridge.getList('Scanify Cabinet', {
        includeAll: true,
        fields: '["name","cabinet_name","status","ai_agent_service","ai_agent_id"]',
        filters: { workspace: newWs, status: 'Active' },
      });
      const validCabs = Array.isArray(cabs) ? cabs : [];
      setCabinets(validCabs);
      if (validCabs.length > 0) setCabinet(String(validCabs[0].name));
      else setCabinet('');
    } catch {
      setCabinets([]);
      setCabinet('');
    }
  };

  const checkCabinetHasAgent = (cab) => {
    if (!cab) return false;
    const agentVal = cab.ai_agent_service || cab.ai_agent_id;
    if (agentVal === undefined || agentVal === null) return false;
    const safe = String(agentVal).trim();
    if (!safe) return false;
    const lower = safe.toLowerCase();
    return lower !== '0' && lower !== 'null' && lower !== 'undefined' && lower !== 'none' && lower !== 'no service assigned' && lower !== 'no agent assigned';
  };

  const handlePushClick = async () => {
    if (!cabinet) { setError('Please select a cabinet.'); return; }
    setError('');

    // Check if cabinet has an agent assigned
    let targetCabObj = cabinets.find(c => String(c.id) === String(cabinet) || String(c.name) === String(cabinet));
    if (!targetCabObj || !checkCabinetHasAgent(targetCabObj)) {
      try {
        const freshCabs = await APIbridge.getList('Scanify Cabinet', {
          includeAll: true,
          fields: '["name","cabinet_name","status","ai_agent_service","ai_agent_id"]',
          filters: { status: 'Active' },
        });
        targetCabObj = (freshCabs || []).find(c => String(c.id) === String(cabinet) || String(c.name) === String(cabinet) || String(c.cabinet_name || '').toLowerCase() === String(cabinet).toLowerCase());
      } catch (err) {
        console.warn('Failed to refresh cabinet for agent validation', err);
      }
    }

    if (!checkCabinetHasAgent(targetCabObj)) {
      if (typeof onCabinetNoAgent === 'function') {
        onCabinetNoAgent();
      } else {
        setError('Agent not assigned to this cabinet. Please assign an agent to the cabinet.');
      }
      return;
    }

    // onPush returns response directly for us to check duplicate status
    const result = await onPush(cabinet, duplicateWarning);

    if (result && result.duplicate) {
      setDuplicateWarning(true);
      setDuplicateMessage(result.message);
    }
  };

  if (!isOpen) return null;

  const targetItem = items[0];
  const unsupportedItems = items.filter(i => i.item_type !== 'body' && i.file_type && !ALLOWED_EXTS.has(i.file_type.toLowerCase()));
  const hasUnsupported = unsupportedItems.length > 0;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center">
              <FolderPlus className="text-primary-600" size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">Push to Cabinet</h3>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-0.5">{items.length} item{items.length !== 1 ? 's' : ''} selected</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-600 hover:text-slate-500 rounded-lg transition-all"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-4">
          {/* Item summary */}
          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100 space-y-2">
            <div>
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">Subject</span>
              <p className="text-xs font-bold text-slate-800 truncate">{emailSubject || '(No Subject)'}</p>
            </div>
            {items && items.length > 0 && (
              <div>
                <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">Items to Push</span>
                <ul className="mt-1.5 space-y-1.5">
                  {items.map(i => (
                    <li key={i.id} className="flex items-center gap-2">
                      {i.item_type === 'body'
                        ? <Mail size={12} className="text-indigo-500 flex-shrink-0" />
                        : <Paperclip size={12} className="text-slate-500 flex-shrink-0" />}
                      <span className="text-xs font-semibold text-slate-700 truncate">
                        {i.item_type === 'body' ? 'Email Body (.txt)' : i.file_name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {duplicateWarning && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-amber-800">
              <AlertTriangle className="flex-shrink-0 text-amber-600 mt-0.5" size={16} />
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-900 leading-tight">Duplicate Push Detected</p>
                <p className="text-xs text-amber-800 font-medium mt-1 leading-snug">
                  {duplicateMessage || 'This exact combination of items has already been pushed to this cabinet.'}
                </p>
                <p className="text-xs text-amber-900 font-bold mt-1.5">Click "Push Anyway" to proceed.</p>
              </div>
            </div>
          )}

          {hasUnsupported && !duplicateWarning && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-amber-800">
              <AlertTriangle className="flex-shrink-0 text-amber-500 mt-0.5" size={15} />
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-900 leading-tight">AI Extraction Warning</p>
                <p className="text-[10px] text-amber-700 font-semibold mt-0.5 leading-snug">
                  This file format is not fully supported for automated AI data extraction. It will still be stored, but AI OCR extraction may fail or be skipped.
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Target Workspace</label>
            <select value={workspace} onChange={e => handleWorkspaceChange(e.target.value)}
              className="w-full h-11 px-4 bg-white border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400 transition-all">
              <option value="">Select Workspace</option>
              {displayedWorkspaces.map(ws => <option key={ws.name} value={ws.name}>{ws.workspace_name || ws.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Target Cabinet</label>
            <select value={cabinet} onChange={e => setCabinet(e.target.value)}
              disabled={!workspace || displayedCabinets.length === 0}
              className="w-full h-11 px-4 bg-white border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400 transition-all disabled:opacity-50">
              {displayedCabinets.length === 0
                ? <option value="">No cabinets found</option>
                : (
                  <>
                    <option value="">Select Cabinet</option>
                    {displayedCabinets.map(c => <option key={c.name} value={String(c.name)}>{c.cabinet_name || c.name}</option>)}
                  </>
                )}
            </select>
          </div>
          {error && <div className="text-xs font-bold text-rose-500 bg-rose-50 p-3 rounded-lg border border-rose-100">{error}</div>}
        </div>
        <div className="p-6 pt-0 flex gap-3">
          <button onClick={onClose} className="flex-1 h-11 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all">Cancel</button>
          <button onClick={handlePushClick} disabled={loading || !cabinet}
            className="flex-[2] h-11 rounded-xl text-sm font-bold text-white bg-primary-800 hover:bg-primary-900 shadow-md shadow-primary-900/10 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
            {loading ? <Loader2 size={16} className="animate-spin" /> : (duplicateWarning ? <AlertTriangle size={16} /> : <Send size={16} />)}
            {loading ? 'Pushing…' : (duplicateWarning ? 'Push Anyway' : 'Push Email')}
          </button>
        </div>
      </div>
    </div>
  );
}


// ─── Main Page ──────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;
const SYNC_IDLE = 'idle';
const SYNC_RUNNING = 'running';
const SYNC_DONE = 'done';
const SYNC_ERROR = 'error';

// ─── Custom Dropdown ────────────────────────────────────────────────────────
const CustomDropdown = ({ options, value, onChange, placeholder }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find(opt => String(opt.value) === String(value));

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-[135px] h-9 px-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 shadow-sm transition-all"
      >
        <span className="truncate mr-1.5">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="max-h-[240px] overflow-y-auto p-1">
            {options.map(opt => (
              <button
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${String(value) === String(opt.value) ? 'bg-primary-50 text-primary-700' : 'hover:bg-slate-50 text-slate-700'
                  }`}
              >
                <span className="truncate">{opt.label}</span>
                {String(value) === String(opt.value) && <Check size={14} className="flex-shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default function EmailProcessor() {
  const navigate = useNavigate();
  const location = useLocation();
  const [mailProvider, setMailProvider] = useState(() => localStorage.getItem('email_processor_provider') || 'gmail');
  const [syncState, setSyncState] = useState(SYNC_IDLE);
  const [syncResult, setSyncResult] = useState(null);
  const [syncError, setSyncError] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(() => localStorage.getItem('email_processor_account') || '');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [alertDialog, setAlertDialog] = useState({ open: false, title: '', message: '', tone: 'amber' });

  const handleDeleteConfirm = async () => {
    if (!deleteConfirmId) return;
    try {
      await APIbridge.client.delete(`/org/integrations/${mailProvider}/messages/${deleteConfirmId}`);
      setDeleteConfirmId(null);
      loadMessages(page, search, selectedAccount, mailProvider, startDate, endDate);
    } catch (err) {
      setAlertDialog({ open: true, title: 'Error', message: APIbridge.getError(err), tone: 'rose' });
    }
  };

  // Data fetching
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [tempStartDate, setTempStartDate] = useState('');
  const [tempEndDate, setTempEndDate] = useState('');
  const [includeTime, setIncludeTime] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');

  // Master/Detail State
  const [selectedEmailId, setSelectedEmailId] = useState(() => location.state?.selectedEmailId || null);
  const [selectedItems, setSelectedItems] = useState(new Set());
  const [selectedRowIds, setSelectedRowIds] = useState(new Set());

  useEffect(() => {
    if (location.state?.selectedEmailId) {
      setSelectedEmailId(location.state.selectedEmailId);
    }
  }, [location.state]);

  // Preview scroll lock
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      const originalOverflow = main.style.overflow;
      main.style.overflow = 'hidden';
      return () => { main.style.overflow = originalOverflow; };
    }
  }, []);

  // Preview
  const [previewModal, setPreviewModal] = useState(null); // { item, bodyText, bodyHtml, fileUrl }
  const [previewLoading, setPreviewLoading] = useState(false);

  // Push modal
  const [pushModal, setPushModal] = useState(null); // { items, subject }
  const [pushLoading, setPushLoading] = useState(false);

  // History modal
  const [historyModal, setHistoryModal] = useState(null); // { emailId, subject, history, loading }

  const loadMessages = useCallback(async (p = 1, q = '', accountId = '', provider = 'gmail', start = '', end = '', silent = false) => {
    if (!accountId) {
      if (!silent) {
        setRows([]);
        setTotal(0);
        setTotalPages(1);
        setLoading(false);
      }
      return;
    }
    if (!silent) {
      setLoading(true);
      setErrorMsg('');
    }
    try {
      let res;
      if (provider === 'gmail') res = await APIbridge.getGmailMessages(p, PAGE_SIZE, q, accountId, '', start, end);
      else if (provider === 'outlook') res = await APIbridge.getOutlookMessages(p, PAGE_SIZE, q, accountId, '', start, end);
      else if (provider === 'zohomail') res = await APIbridge.getZohoMailMessages(p, PAGE_SIZE, q, accountId, '', start, end);

      setRows(res?.messages || []);
      setTotal(res?.total || 0);
      setTotalPages(res?.total_pages || 1);

      if (!silent) {
        setPage(res?.page || 1);
        setSelectedRowIds(new Set()); // Clear row selection on page change
      }
    } catch {
      if (!silent) {
        setErrorMsg(`Failed to load emails. Make sure ${provider === 'gmail' ? 'Gmail' : 'Outlook'} is connected.`);
        setRows([]);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  const loadAccounts = useCallback(async (provider = 'gmail') => {
    try {
      let res;
      if (provider === 'gmail') res = await APIbridge.getGmailAccounts();
      else if (provider === 'outlook') res = await APIbridge.getOutlookAccounts();
      else if (provider === 'zohomail') res = await APIbridge.getZohoMailAccounts();
      const list = Array.isArray(res) ? res : (res?.accounts || []);
      setAccounts(list);
      setSelectedAccount(prev => {
        if (list.length === 0) return '';
        if (!prev || !list.some(acc => String(acc.id) === String(prev))) {
          return list[0].id;
        }
        return prev;
      });
    } catch { /* ignore */ }
  }, []);

  // Clear selection if the selected email is no longer in rows
  useEffect(() => {
    if (rows.length > 0) {
      if (selectedEmailId !== null) {
        const exists = rows.some(m => String(m.id) === String(selectedEmailId));
        if (!exists) {
          setSelectedEmailId(null);
          setSelectedItems(new Set());
        }
      }
    } else {
      if (selectedEmailId !== null) {
        setSelectedEmailId(null);
        setSelectedItems(new Set());
      }
    }
  }, [rows, selectedEmailId]);

  useEffect(() => {
    loadAccounts(mailProvider);
  }, [loadAccounts, mailProvider]);

  useEffect(() => {
    localStorage.setItem('email_processor_provider', mailProvider);
  }, [mailProvider]);

  useEffect(() => {
    localStorage.setItem('email_processor_account', selectedAccount);
  }, [selectedAccount]);

  useEffect(() => {
    loadMessages(1, '', selectedAccount, mailProvider, startDate, endDate);
  }, [loadMessages, selectedAccount, mailProvider]); // intentional omit startDate/endDate here to prevent auto-fetch on type

  // Silent live polling
  useEffect(() => {
    const interval = setInterval(() => {
      loadMessages(page, search, selectedAccount, mailProvider, startDate, endDate, true);
    }, 5000);
    return () => clearInterval(interval);
  }, [loadMessages, page, search, selectedAccount, mailProvider, startDate, endDate]);

  // Auto-dismiss sync banners after 5 seconds
  useEffect(() => {
    let timer;
    if (syncState === SYNC_DONE || syncState === SYNC_ERROR) {
      timer = setTimeout(() => {
        setSyncState(SYNC_IDLE);
      }, 5000);
    }
    return () => clearTimeout(timer);
  }, [syncState]);

  const handleApplyFilter = () => {
    let processedStart = tempStartDate;
    let processedEnd = tempEndDate;
    if (!includeTime) {
      processedStart = tempStartDate ? `${tempStartDate.split('T')[0]}T00:00:00` : '';
      processedEnd = tempEndDate ? `${tempEndDate.split('T')[0]}T23:59:59` : '';
    }
    setStartDate(processedStart);
    setEndDate(processedEnd);
    setIsFilterModalOpen(false);
    loadMessages(1, search, selectedAccount, mailProvider, processedStart, processedEnd);
  };

  const handleDownloadReport = () => {
    const recordsToDownload = selectedRowIds.size > 0
      ? rows.filter(r => selectedRowIds.has(r.id))
      : rows;

    if (!recordsToDownload || recordsToDownload.length === 0) {
      setAlertDialog({ open: true, title: 'Notice', message: 'No records to download.', tone: 'amber' });
      return;
    }
    const data = recordsToDownload.map(email => {
      const pushCount = email.push_count || 0;
      const isProcessed = pushCount > 0;
      const accObj = accounts.find(a => String(a.id) === String(selectedAccount));
      const receiverEmail = email.email_address || (accObj ? accObj.email_address : 'Unknown');
      return {
        'Receiver': receiverEmail,
        'Sender': senderName(email.sender),
        'Document Type': 'Email',
        'Subject': email.subject || '(No Subject)',
        'Attachment': email.has_attachments ? 'Yes' : 'No',
        'Attachment Count': email.attachment_count || 0,
        'Status': email.status === 'Skipped' ? 'SKIPPED' : isProcessed ? 'PROCESSED' : 'PENDING',
        'Received At': formatDate(email.email_date)
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Email_Records');
    XLSX.writeFile(workbook, `Email_Records_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleSearch = (e) => {
    const q = e.target.value;
    setSearch(q);
    loadMessages(1, q, selectedAccount, mailProvider, startDate, endDate);
  };

  const handlePage = (p) => loadMessages(p, search, selectedAccount, mailProvider, startDate, endDate);

  const handleSync = async () => {
    if (!selectedAccount) return;
    setSyncState(SYNC_RUNNING);
    setSyncResult(null);
    setSyncError('');
    try {
      let res;
      if (mailProvider === 'gmail') res = await APIbridge.triggerGmailSync(selectedAccount);
      else if (mailProvider === 'outlook') res = await APIbridge.triggerOutlookSync(selectedAccount);
      else if (mailProvider === 'zohomail') res = await APIbridge.triggerZohoMailSync(selectedAccount);
      setSyncResult({
        emails_found: res?.total_emails ?? res?.emails_found ?? 0,
        attachments_extracted: res?.total_attachments ?? res?.attachments_extracted ?? 0,
        errors: res?.errors || 0
      });
      setSyncState(res?.errors > 0 ? SYNC_ERROR : SYNC_DONE);
      await loadMessages(1, search, selectedAccount, mailProvider, startDate, endDate);
      await loadAccounts(mailProvider);
    } catch (err) {
      setSyncError(APIbridge.getError(err));
      setSyncState(SYNC_ERROR);
    }
  };

  // Preview
  const handlePreviewItem = async (item, emailId) => {
    if (item.item_type === 'body') {
      setPreviewLoading(true);
      try {
        let detail;
        if (mailProvider === 'gmail') detail = await APIbridge.getGmailMessageDetail(emailId);
        else if (mailProvider === 'outlook') detail = await APIbridge.getOutlookMessageDetail(emailId);
        else if (mailProvider === 'zohomail') detail = await APIbridge.getZohoMailMessageDetail(emailId);
        setPreviewModal({ item, bodyText: detail.body_text, bodyHtml: detail.body_html, fileUrl: null });
      } catch {
        setPreviewModal({ item, bodyText: '(Could not load body)', bodyHtml: null, fileUrl: null });
      } finally {
        setPreviewLoading(false);
      }
    } else {
      // Attachment preview using the new backend endpoint or static fallback
      setPreviewModal({
        item,
        bodyText: null,
        bodyHtml: null,
        fileUrl: `/api/org/integrations/${mailProvider}/items/${item.id}/file`
      });
    }
  };

  // Select Email
  const handleSelectEmail = (id) => {
    if (String(selectedEmailId) !== String(id)) {
      setSelectedEmailId(id);
      setSelectedItems(new Set()); // Clear items selection when switching emails
      setPreviewModal(null); // Clear preview when switching emails
    } else {
      setSelectedEmailId(null);
    }
  };

  const handleSelectAllRows = (e) => {
    if (e.target.checked) {
      setSelectedRowIds(new Set(rows.map(r => r.id)));
    } else {
      setSelectedRowIds(new Set());
    }
  };

  const handleSelectRow = (e, id) => {
    e.stopPropagation();
    const next = new Set(selectedRowIds);
    if (e.target.checked) next.add(id);
    else next.delete(id);
    setSelectedRowIds(next);
  };

  // Toggle item selection
  const handleToggleItemSelect = (itemId) => {
    setSelectedItems(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const handleSelectAllItems = (items) => {
    if (selectedItems.size === items.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(items.map(i => i.id)));
    }
  };

  // Push
  const handleOpenPushModal = (items, subject) => {
    if (items.length === 0) return;
    setPushModal({ items, subject });
  };

  const handlePush = async (cabinetId, force = false) => {
    if (!pushModal) return null;
    setPushLoading(true);
    let result = null;
    try {
      const ids = pushModal.items.map(i => i.id);
      let pushRes;
      if (mailProvider === 'gmail') pushRes = await APIbridge.pushGmailItemsBulk(ids, cabinetId, force);
      else if (mailProvider === 'outlook') pushRes = await APIbridge.pushOutlookItemsBulk(ids, cabinetId, force);
      else if (mailProvider === 'zohomail') pushRes = await APIbridge.pushZohoMailItemsBulk(ids, cabinetId, force);
      result = pushRes;

      if (result.duplicate) {
        return result; // return back to modal for warning
      }

      if (result.failed > 0) {
        const errors = result.results?.filter(r => !r.ok && r.message).map(r => r.message) || [];
        const uniqueErrors = [...new Set(errors)];
        setAlertDialog({ open: true, title: 'Push Failed', message: `Failed to push some items:\n${uniqueErrors.join('\n') || 'Unknown error occurred.'}`, tone: 'rose' });
      }

      setPushModal(null);
      setSelectedItems(new Set());
      loadMessages(page, search, selectedAccount, mailProvider, startDate, endDate);
    } catch (err) {
      setAlertDialog({ open: true, title: 'Error', message: APIbridge.getError(err), tone: 'rose' });
    } finally {
      setPushLoading(false);
    }
    return result;
  };

  // Push History
  const handleOpenHistory = async (emailId, subject, e, item = null) => {
    if (e) e.stopPropagation(); // prevent row click
    const itemName = item ? (item.item_type === 'body' ? 'Email Body (.txt)' : item.file_name) : null;
    setHistoryModal({ emailId, subject, itemName, history: [], loading: true });
    try {
      const itemId = item?.id || null;
      let history;
      if (mailProvider === 'gmail') history = await APIbridge.getGmailMessagePushHistory(emailId, itemId);
      else if (mailProvider === 'outlook') history = await APIbridge.getOutlookMessagePushHistory(emailId, itemId);
      else if (mailProvider === 'zohomail') history = await APIbridge.getZohoMailMessagePushHistory(emailId, itemId);
      const list = Array.isArray(history) ? history : (history?.history || []);
      setHistoryModal(prev => ({ ...prev, history: list, loading: false }));
    } catch (err) {
      setHistoryModal(prev => ({ ...prev, history: [], loading: false }));
      console.error(err);
    }
  };

  const selectedEmail = rows.find(m => String(m.id) === String(selectedEmailId));
  const isRunning = syncState === SYNC_RUNNING;

  return (
    <>
      <div className="absolute inset-0 flex flex-col bg-slate-50 overflow-hidden">
        {/* ── Header ── */}
        <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 flex-shrink-0 relative z-30 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="hidden md:block flex-shrink-0">
              {mailProvider === 'gmail' && <img src={gmailLogo} alt="Gmail" className="h-8 w-auto object-contain" />}
              {mailProvider === 'outlook' && <img src={outlookLogo} alt="Outlook" className="h-8 w-auto object-contain" />}
              {mailProvider === 'zohomail' && <img src={zohomailLogo} alt="Zoho Mail" className="h-8 w-auto object-contain" />}
            </div>
            <div className="w-px h-8 bg-slate-200 hidden md:block flex-shrink-0"></div>
            <div className="min-w-0">
              <h1 className="text-lg font-black text-slate-900 whitespace-nowrap leading-tight">Email Processor</h1>
              <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[265px]">Review emails and push extractable content to any cabinet.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {/* View Switcher Toggle: List & Dash */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl h-9 border border-slate-200/50 shadow-sm">
              <button
                className="px-2.5 h-7 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 bg-white shadow-sm text-primary-700"
                title="List View"
              >
                <List size={13} className="text-primary-700" />
                <span>List</span>
              </button>
              <button
                onClick={() => navigate('/email-processor-dashboard')}
                className="px-2.5 h-7 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 text-slate-500 hover:text-slate-800"
                title="Dashboard View"
              >
                <LayoutDashboard size={13} className="text-slate-500" />
                <span>Dash</span>
              </button>
            </div>

            {/* Mail Provider Tabs */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl h-9 border border-slate-200/50">
              {['gmail', 'outlook', 'zohomail'].map(prov => (
                <button
                  key={prov}
                  onClick={() => { setMailProvider(prov); setSelectedAccount(''); }}
                  className={`px-2.5 h-7 text-xs font-bold rounded-lg transition-all flex items-center whitespace-nowrap ${mailProvider === prov ? 'bg-white shadow-sm text-primary-700' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  {prov === 'gmail' ? 'Gmail' : prov === 'outlook' ? 'Outlook' : 'Zoho Mail'}
                </button>
              ))}
            </div>

            {accounts.length > 0 && (
              <CustomDropdown
                value={selectedAccount}
                onChange={setSelectedAccount}
                placeholder="Select Mailbox..."
                options={accounts.map(acc => ({ value: acc.id, label: acc.label || acc.email_address }))}
              />
            )}

            <div className="relative group flex-shrink-0">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-500 transition-colors" />
              <input
                type="search"
                name="email-processor-search"
                autoComplete="off"
                placeholder="Search..."
                value={search}
                onChange={handleSearch}
                className="w-[125px] h-9 pl-8 pr-2.5 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-semibold placeholder:font-medium placeholder:text-slate-400"
              />
            </div>

            {/* Filter Button: White background with black/dark icon, placed before File Passwords */}
            <button
              onClick={() => {
                setTempStartDate(startDate && !includeTime ? startDate.split('T')[0] : startDate);
                setTempEndDate(endDate && !includeTime ? endDate.split('T')[0] : endDate);
                setIsFilterModalOpen(true);
              }}
              className="h-9 w-9 flex-shrink-0 bg-white hover:bg-slate-50 text-slate-800 hover:text-slate-950 border border-slate-200 rounded-xl transition-colors flex items-center justify-center shadow-sm"
              title="Filter By Date"
            >
              <Filter size={16} />
            </button>

            {/* File Passwords Button */}
            <button
              onClick={() => navigate('/file-passwords')}
              className="h-9 w-9 flex-shrink-0 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-xl flex items-center justify-center shadow-sm transition-colors"
              title="File Passwords"
            >
              <Key size={16} />
            </button>

            {/* Email Cabinet Configurer Icon Button */}
            <button
              onClick={() => navigate('/email-cabinet-tracking')}
              className="h-9 w-9 flex-shrink-0 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-xl flex items-center justify-center shadow-sm transition-colors"
              title="Email Cabinet Configurer"
            >
              <FolderCog size={16} />
            </button>

            {accounts.length > 0 && (
              <button
                onClick={handleSync}
                disabled={isRunning || !selectedAccount}
                className={`flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-bold shadow-sm transition-all flex-shrink-0 ${isRunning || !selectedAccount ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-primary-800 text-white hover:bg-opacity-90 hover:shadow-md'
                  }`}>
                {isRunning ? <><Loader2 size={14} className="animate-spin" /> Syncing…</> : <><RefreshCw size={14} /> Sync</>}
              </button>
            )}
          </div>
        </div>

        {/* ── Warning & Toasts ── */}
        <div className="px-6 pt-4 space-y-4 flex-shrink-0">
          {!loading && accounts.length === 0 && (
            <div className="bg-amber-50 border border-amber-100 rounded-xl px-5 py-4 flex items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-600"><AlertCircle size={20} /></div>
                <div>
                  <p className="text-sm font-black text-amber-900">No mailboxes connected</p>
                  <p className="text-xs text-amber-700 mt-0.5">You need to authorize at least one {mailProvider === 'gmail' ? 'Gmail' : mailProvider === 'zohomail' ? 'Zoho Mail' : 'Outlook'} account.</p>
                </div>
              </div>
              <a href={`#/integrations?tab=${mailProvider}`} className="btn-secondary px-4 h-9 bg-white whitespace-nowrap">Go to Integrations</a>
            </div>
          )}
          {syncState !== SYNC_IDLE && syncState !== SYNC_RUNNING && (
            <div className={`rounded-xl p-4 border flex items-start gap-3 shadow-sm ${syncState === SYNC_DONE ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-rose-50 border-rose-100 text-rose-800'
              }`}>
              {syncState === SYNC_DONE ? <CheckCircle2 className="mt-0.5 flex-shrink-0" size={18} /> : <AlertCircle className="mt-0.5 flex-shrink-0" size={18} />}
              <div className="flex-1">
                <h4 className="text-sm font-black">{syncState === SYNC_DONE ? 'Sync Complete' : 'Sync Error'}</h4>
                <p className="text-xs mt-1 opacity-80">
                  {syncState === SYNC_DONE
                    ? `Found ${syncResult?.emails_found} emails with ${syncResult?.attachments_extracted} attachments.`
                    : syncError}
                </p>
              </div>
              <button onClick={() => setSyncState(SYNC_IDLE)} className="p-1 rounded-md hover:bg-black/5 opacity-50 hover:opacity-100 transition-all"><X size={16} /></button>
            </div>
          )}
        </div>

        {/* ── Main Content Table ── */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">


          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
                <tr>
                  <th className="w-10 px-3 py-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={rows.length > 0 && selectedRowIds.size === rows.length}
                      onChange={handleSelectAllRows}
                      className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 shadow-sm cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Receiver</th>
                  <th className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Sender</th>
                  <th className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Subject</th>
                  <th className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Attachments</th>
                  <th className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-3 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Received At</th>
                  <th className="w-16 px-2 py-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && rows.length === 0 ? (
                  <tr><td colSpan={8} className="p-12 text-center"><Loader2 className="animate-spin text-primary-600 mx-auto mb-3" size={28} /><p className="text-sm font-bold text-slate-500">Loading records...</p></td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={8} className="p-12 text-center"><Mail className="text-slate-300 mx-auto mb-3" size={36} /><p className="text-sm font-bold text-slate-500">No emails found</p></td></tr>
                ) : rows.map(email => {
                  const isExpanded = String(selectedEmailId) === String(email.id);
                  const pushCount = email.push_count || 0;
                  const isProcessed = pushCount > 0;
                  const accObj = accounts.find(a => String(a.id) === String(selectedAccount));
                  const receiverEmail = email.email_address || (accObj ? accObj.email_address : 'Unknown');
                  return (
                    <React.Fragment key={email.id}>
                      <tr onClick={() => handleSelectEmail(email.id)} className={`hover:bg-slate-50/70 cursor-pointer transition-colors group ${isExpanded ? 'bg-primary-50/20' : ''}`}>
                        <td className="px-3 py-1.5 text-center border-r border-slate-50">
                          <input
                            type="checkbox"
                            checked={selectedRowIds.has(email.id)}
                            onChange={(e) => handleSelectRow(e, email.id)}
                            onClick={e => e.stopPropagation()}
                            className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 shadow-sm cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-sm font-medium text-slate-700 truncate max-w-[140px]" title={receiverEmail}>{receiverEmail}</td>
                        <td className="px-3 py-1.5 text-sm font-medium text-slate-700 truncate max-w-[130px]" title={senderName(email.sender)}>{senderName(email.sender)}</td>
                        <td className="px-3 py-1.5 text-sm font-semibold text-slate-900 truncate max-w-[220px]" title={email.subject || '(No Subject)'}>{email.subject || '(No Subject)'}</td>
                        <td className="px-3 py-1.5 text-center whitespace-nowrap">
                          {email.has_attachments && email.attachment_count > 0 ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <Paperclip size={14} className="text-slate-400" />
                              <span className="text-sm font-semibold text-slate-700">{email.attachment_count}</span>
                            </div>
                          ) : <span className="text-slate-300">-</span>}
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {email.status === 'Skipped' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 text-rose-700 rounded-md text-[11px] font-bold tracking-wide"><XCircle size={12} /> SKIPPED</span>
                          ) : isProcessed ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-md text-[11px] font-bold tracking-wide"><CheckCircle2 size={12} /> PROCESSED</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-700 rounded-md text-[11px] font-bold tracking-wide"><RefreshCw size={12} /> PENDING</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-600 whitespace-nowrap">{formatDate(email.email_date)}</td>
                        <td className="px-2 py-1.5 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(email.id); }} className="p-1.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors" title="Delete">
                              <Trash2 size={16} />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); handleSelectEmail(email.id); }} className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors" title="View Details">
                              <MoreVertical size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="p-0 border-b border-slate-200">
                            <div className="bg-[#f8fafc] p-6 shadow-inner border-y border-slate-200">
                              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-5">
                                <div className="flex-1">
                                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-2">
                                    Message Detail
                                    <span className="text-xs font-medium text-slate-500 normal-case bg-slate-200/50 px-2 py-0.5 rounded-full inline-flex items-center gap-1.5">
                                      <Mail size={10} className="text-slate-400" />
                                      {extractEmail(email.sender)}
                                    </span>
                                    {email.items?.length > 0 && (
                                      <span className="text-xs font-medium text-slate-500 normal-case bg-slate-200/50 px-2 py-0.5 rounded-full inline-flex items-center gap-1.5">
                                        <Paperclip size={10} className="text-slate-400" />
                                        {email.items.length} {email.items.length === 1 ? 'item' : 'items'}
                                      </span>
                                    )}
                                  </h3>
                                  <p className="text-sm font-medium text-slate-600 max-w-4xl leading-relaxed mt-2">{email.snippet}</p>
                                </div>
                                {email.items?.length > 0 && (
                                  <div className="flex items-center gap-2 flex-shrink-0 bg-white p-1 rounded-lg border border-slate-200 shadow-sm">
                                    {(email.push_count > 0 || email.items?.some(i => i.push_history_count > 0 || i.failed_push_count > 0 || i.pending_push_count > 0)) && (
                                      <button
                                        type="button"
                                        onClick={(e) => handleOpenHistory(email.id, email.subject, e)}
                                        className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-primary-50 hover:text-primary-700 rounded-md border border-slate-200 flex items-center gap-1.5 transition-colors"
                                        title="View Email Push History"
                                      >
                                        <History size={12} /> History {email.push_count > 0 ? `(${email.push_count})` : ''}
                                      </button>
                                    )}
                                    {selectedItems.size > 0 && <span className="text-xs font-bold text-primary-600 px-2">{selectedItems.size} selected</span>}
                                    <button onClick={() => handleSelectAllItems(email.items)} className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 rounded-md transition-colors">
                                      {selectedItems.size === email.items.length ? 'Deselect All' : 'Select All'}
                                    </button>
                                    <button disabled={selectedItems.size === 0} onClick={() => handleOpenPushModal(email.items.filter(i => selectedItems.has(i.id)), email.subject)} className="px-4 py-1.5 text-xs font-bold text-white bg-[#2563eb] rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5 shadow-sm transition-colors">
                                      <Send size={12} /> Push Selected
                                    </button>
                                  </div>
                                )}
                              </div>
                              <div className={`p-0.5 ${email.items?.length > 6 ? 'max-h-[195px] overflow-y-auto custom-scrollbar pr-2' : ''}`}>
                                <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">
                                {email.items?.map(item => {
                                  const isBody = item.item_type === 'body';
                                  const isSelected = selectedItems.has(item.id);
                                  const isLocked = item.security_status === 'PASSWORD_PROTECTED' || item.security_status === 'INVALID_PASSWORD';
                                  const isCabinetDeleted = !!item.is_cabinet_deleted;
                                  const isDisabled = isLocked;
                                  const hasHistoryBtn = Boolean(
                                    item.push_history_count > 0 ||
                                    item.pushed_count > 0 ||
                                    (item.pushed_cabinets && item.pushed_cabinets.length > 0) ||
                                    item.latest_push ||
                                    item.failed_push_count > 0 ||
                                    item.pending_push_count > 0
                                  );
                                  const activePushRecords = (!isCabinetDeleted && (item.pushed_count > 0 || item.replacement_status === 'COMPLETED'))
                                    ? ((Array.isArray(item.pushed_cabinets) && item.pushed_cabinets.length > 0)
                                        ? item.pushed_cabinets
                                        : (item.latest_push ? [item.latest_push] : []))
                                    : [];
                                  const autoCabs = activePushRecords.filter(pc => pc.push_type === 'auto' || pc.pushed_by === 'System (Auto)');
                                  const manualCabs = activePushRecords.filter(pc => pc.push_type === 'manual');
                                  const hasReplacementBadge = Boolean(
                                    item.replacement_status === 'COMPLETED' ||
                                    item.replacement_status === 'REPLACING' ||
                                    item.replacement_status === 'FAILED' ||
                                    activePushRecords.some(pc => pc.is_replaced)
                                  );
                                  return (
                                    <div key={item.id} className={`flex items-center justify-between p-3 rounded-lg bg-white transition-all shadow-sm border ${isSelected ? 'border-primary-400 ring-1 ring-primary-400' : 'border-slate-200 hover:border-slate-300'} ${isDisabled ? 'opacity-80 bg-slate-50' : ''}`}>
                                      <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <button disabled={isDisabled} onClick={() => handleToggleItemSelect(item.id)} className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border transition-colors ${isDisabled ? 'bg-slate-100 border-slate-200 cursor-not-allowed opacity-50' : isSelected ? 'bg-primary-600 border-primary-600 text-white' : 'border-slate-300 hover:border-primary-400 bg-white'}`}>
                                          {isSelected && <CheckSquare size={12} />}
                                        </button>
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${isBody ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-600'}`}>
                                          {isBody ? <FileText size={18} /> : <Paperclip size={18} />}
                                        </div>
                                        <div className="min-w-0 pr-2 flex-1">
                                          <p className="text-sm font-bold text-slate-800 truncate" title={item.file_name}>{isBody ? 'Email Body Content' : item.file_name}</p>
                                          <p className="text-[10px] text-slate-500 font-bold uppercase truncate mt-0.5">
                                            {isBody ? '.TXT' : (item.file_type ? item.file_type : 'FILE')} • {formatBytes(item.file_size)}
                                          </p>
                                          {(autoCabs.length > 0 || manualCabs.length > 0 || hasReplacementBadge) && (
                                            <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                                              {autoCabs.length > 0 && (() => {
                                                const cabName = autoCabs[0].cabinet_name || autoCabs[0].cabinet_id || '';
                                                const extra = autoCabs.length > 1 ? ` +${autoCabs.length - 1}` : '';
                                                const allNames = autoCabs.map(c => c.cabinet_name || c.cabinet_id).filter(Boolean).join(', ');
                                                return (
                                                  <span
                                                    className="px-1.5 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 text-[9px] font-bold rounded whitespace-nowrap max-w-[175px] truncate flex-shrink-0"
                                                    title={allNames ? `Automatically pushed: ${allNames}` : 'Automatic Push'}
                                                  >
                                                    {cabName ? `Automatic • ${cabName}${extra}` : 'Automatic'}
                                                  </span>
                                                );
                                              })()}
                                              {manualCabs.length > 0 && (() => {
                                                const cabName = manualCabs[0].cabinet_name || manualCabs[0].cabinet_id || '';
                                                const extra = manualCabs.length > 1 ? ` +${manualCabs.length - 1}` : '';
                                                const allNames = manualCabs.map(c => c.cabinet_name || c.cabinet_id).filter(Boolean).join(', ');
                                                return (
                                                  <span
                                                    className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold rounded whitespace-nowrap max-w-[175px] truncate flex-shrink-0"
                                                    title={allNames ? `Manually pushed: ${allNames}` : 'Manual Push'}
                                                  >
                                                    {cabName ? `Manual • ${cabName}${extra}` : 'Manual'}
                                                  </span>
                                                );
                                              })()}
                                              {item.replacement_status === 'REPLACING' ? (
                                                <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 text-[8px] font-black uppercase tracking-wider rounded border border-amber-200 whitespace-nowrap flex-shrink-0 animate-pulse">
                                                  Replacing
                                                </span>
                                              ) : item.replacement_status === 'FAILED' ? (
                                                <span className="px-1.5 py-0.5 bg-rose-50 text-rose-700 text-[8px] font-black uppercase tracking-wider rounded border border-rose-200 whitespace-nowrap flex-shrink-0">
                                                  Replacement Failed
                                                </span>
                                              ) : (item.replacement_status === 'COMPLETED' || activePushRecords.some(pc => pc.is_replaced)) ? (
                                                <span
                                                  className="px-1.5 py-0.5 bg-amber-50 text-amber-800 text-[8px] font-black uppercase tracking-wider rounded border border-amber-200 whitespace-nowrap flex-shrink-0"
                                                  title={item.replaced_document_name ? `Replaced existing: ${item.replaced_document_name}` : 'Replaced existing document'}
                                                >
                                                  Replaced
                                                </span>
                                              ) : null}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 flex-shrink-0">
                                        {hasHistoryBtn && (
                                          <button
                                            type="button"
                                            onClick={(e) => handleOpenHistory(email.id, email.subject, e, item)}
                                            className="h-8 w-8 bg-slate-50 hover:bg-primary-50 text-slate-600 hover:text-primary-700 border border-slate-200 hover:border-primary-300 rounded-md flex items-center justify-center transition-colors"
                                            title="View Push History & Cabinet Status"
                                          >
                                            <History size={14} />
                                          </button>
                                        )}
                                        <button onClick={() => handlePreviewItem(item, email.id)} className="h-8 px-2.5 bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"><Eye size={12} /> Preview</button>
                                        <button disabled={isDisabled} onClick={() => handleOpenPushModal([item], email.subject)} className={`h-8 px-2.5 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${isDisabled ? 'bg-slate-100 text-slate-400 cursor-not-allowed opacity-70' : 'bg-[#e0e7ff] text-[#4338ca] hover:bg-indigo-200'}`}><FolderPlus size={12} /> Push</button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="p-3 border-t border-slate-200 flex items-center justify-between bg-slate-50 text-xs font-bold text-slate-500 flex-shrink-0">
            <div className="pl-2">
              {rows.length > 0
                ? (() => {
                    const startRecord = (page - 1) * PAGE_SIZE + 1;
                    const endRecord = (page - 1) * PAGE_SIZE + rows.length;
                    const totalRecords = Math.max(total, endRecord);
                    return `Showing ${startRecord} to ${endRecord} of ${totalRecords} records`;
                  })()
                : 'Showing 0 records'}
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-1 pr-2">
                <button disabled={page <= 1} onClick={() => handlePage(page - 1)} className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors">Prev</button>
                <span className="px-3 text-slate-600">Page {page} of {totalPages}</span>
                <button disabled={page >= totalPages} onClick={() => handlePage(page + 1)} className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors">Next</button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Preview loading overlay */}
      {previewLoading && (
        <div className="fixed inset-0 z-[1010] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl p-6 flex items-center gap-3 shadow-xl">
            <Loader2 className="animate-spin text-primary-600" size={20} />
            <span className="text-sm font-bold text-slate-700">Loading preview…</span>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      <PreviewModal
        isOpen={!!previewModal}
        onClose={() => {
          setPreviewModal(null);
          loadMessages(page, search, selectedAccount, mailProvider, startDate, endDate);
        }}
        item={previewModal?.item}
        bodyText={previewModal?.bodyText}
        bodyHtml={previewModal?.bodyHtml}
        fileUrl={previewModal?.fileUrl}
        mailProvider={mailProvider}
        onUnlockSuccess={() => {
          loadMessages(page, search, selectedAccount, mailProvider, startDate, endDate, true);
          setPreviewModal(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              item: {
                ...prev.item,
                security_status: 'DECRYPTED'
              },
              fileUrl: `/api/org/integrations/${mailProvider}/items/${prev.item.id}/file`
            };
          });
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={!!deleteConfirmId}
        title="Delete Email Record"
        message="Are you sure you want to delete this email record? This action cannot be undone."
        confirmLabel="Delete"
        tone="rose"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteConfirmId(null)}
      />

      {/* Push Modal */}
      <PushModal
        isOpen={!!pushModal}
        items={pushModal?.items || []}
        emailSubject={pushModal?.subject}
        selectedEmail={accounts.find(acc => String(acc.id) === String(selectedAccount))?.email_address || ''}
        onClose={() => setPushModal(null)}
        onPush={handlePush}
        onCabinetNoAgent={() => {
          setAlertDialog({
            open: true,
            title: 'Notice',
            message: 'Agent not assigned to this cabinet. Please assign an agent to the cabinet.',
            tone: 'amber'
          });
        }}
        loading={pushLoading}
      />

      {/* Push History Modal */}
      <PushHistoryModal
        isOpen={!!historyModal}
        onClose={() => setHistoryModal(null)}
        history={historyModal?.history || []}
        loading={historyModal?.loading}
        emailSubject={historyModal?.subject}
        itemName={historyModal?.itemName}
      />

      {/* Date Filter Modal */}
      {isFilterModalOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl w-[400px] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 bg-primary-800 text-white">
              <h3 className="text-sm font-bold">Show Email Records by Date Range</h3>
              <button onClick={() => setIsFilterModalOpen(false)} className="text-white/70 hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 pt-4">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer w-max">
                <input type="checkbox" checked={includeTime} onChange={(e) => setIncludeTime(e.target.checked)} className="rounded border-slate-300 text-primary-800 focus:ring-primary-800" />
                Filter by specific time
              </label>
            </div>
            <div className="p-6 pt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Start Date {includeTime && '& Time'}</label>
                <input
                  type={includeTime ? "datetime-local" : "date"}
                  value={tempStartDate}
                  onChange={e => setTempStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold outline-none focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">End Date {includeTime && '& Time'}</label>
                <input
                  type={includeTime ? "datetime-local" : "date"}
                  value={tempEndDate}
                  onChange={e => setTempEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold outline-none focus:ring-2 focus:ring-primary-800/20 focus:border-primary-800 uppercase"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button onClick={() => setIsFilterModalOpen(false)} className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors">
                Cancel
              </button>
              <button onClick={handleApplyFilter} className="px-4 py-2 text-sm font-bold text-white bg-primary-800 hover:bg-primary-900 rounded-lg transition-colors shadow-sm">
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={alertDialog.open}
        title={alertDialog.title}
        message={alertDialog.message}
        tone={alertDialog.tone}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setAlertDialog(prev => ({ ...prev, open: false }))}
        onCancel={() => setAlertDialog(prev => ({ ...prev, open: false }))}
      />
    </>
  );
}
