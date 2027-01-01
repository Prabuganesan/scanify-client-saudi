/* eslint-disable react/prop-types */
/* eslint-disable no-unused-vars */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Eye,
  Clock,
  RefreshCw,
  Search,
  FileText,
  Check,
  ChevronLeft,
  FileSpreadsheet,
  FileImage,
  FileCode
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import APIbridge from '../services/APIbridge';
import AutoResizeTextarea from '../components/common/AutoResizeTextarea';
import { getCurrentTime } from '../utils/dateUtils';

const getFileIcon = (fileName) => {
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  if (ext === 'pdf') return { icon: FileText, color: 'text-red-500 bg-red-50 border border-red-100' };
  if (['xls', 'xlsx', 'csv'].includes(ext)) return { icon: FileSpreadsheet, color: 'text-emerald-500 bg-emerald-50 border border-emerald-100' };
  if (['png', 'jpg', 'jpeg', 'gif', 'svg'].includes(ext)) return { icon: FileImage, color: 'text-blue-500 bg-blue-50 border border-blue-100' };
  if (['txt', 'md', 'json', 'xml'].includes(ext)) return { icon: FileCode, color: 'text-slate-500 bg-slate-50 border border-slate-100' };
  return { icon: FileText, color: 'text-blue-500 bg-blue-50 border border-blue-100' };
};

function HighlightMatch({ text, query }) {
  if (!text) return null;
  const str = String(text);
  const q = (query || '').trim();
  if (!q) return <>{str}</>;

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = str.split(regex);

  return (
    <>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="bg-amber-300 text-slate-900 font-black px-1 py-0.5 rounded shadow-3xs">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

export default function Approvals() {
  const { activeWorkspace, activeCabinet, user } = useApp();
  const navigate = useNavigate();
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Search & Selection states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTasks, setSelectedTasks] = useState([]);

  // Single action modal state
  const [actionModal, setActionModal] = useState({ open: false, task: null, action: null });
  const [actionComment, setActionComment] = useState('');

  // Sync / Refresh rotation & time
  const [isSpinning, setIsSpinning] = useState(false);
  const [syncRotation, setSyncRotation] = useState(0);
  const [currentTime, setCurrentTime] = useState(() => getCurrentTime());

  useEffect(() => {
    const updateTime = () => setCurrentTime(getCurrentTime());
    updateTime();
    const interval = setInterval(updateTime, 1000);
    window.addEventListener('scanify_timezone_changed', updateTime);
    return () => {
      clearInterval(interval);
      window.removeEventListener('scanify_timezone_changed', updateTime);
    };
  }, []);

  // Remove padding from main.scanify-content on this page so container padding is strictly uniform
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      const originalPadding = main.style.padding;
      main.style.padding = '0';
      return () => {
        main.style.padding = originalPadding;
      };
    }
  }, []);

  const fetchApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await APIbridge.client.get('/org/workflows/my-tasks');
      const tasks = res.data || [];

      const filtered = tasks;

      const mapped = filtered.map(t => ({
        task_id: t.task_id,
        name: String(t.document_id),
        document_name: t.document_name,
        cabinet: t.cabinet_name || 'Cabinet',
        cabinet_id: t.cabinet_id,
        workspace: t.workspace_id,
        upload_date: t.assigned_at,
        confidence: t.confidence,
        file: `/api/documents/${t.document_id}/download`,
        workflow_name: t.workflow_name,
        step_number: t.step_number,
        priority: t.priority
      }));
      setApprovals(mapped);
      setSelectedTasks([]);
    } catch (e) {
      console.error('Approvals fetch failed', e);
      setApprovals([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  const filteredApprovals = useMemo(() => {
    return approvals.filter(apr => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchesName = apr.document_name?.toLowerCase().includes(q);
        const matchesId = apr.name?.toLowerCase().includes(q);
        const matchesCab = apr.cabinet?.toLowerCase().includes(q);
        const matchesWf = apr.workflow_name?.toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesCab && !matchesWf) return false;
      }
      return true;
    });
  }, [approvals, searchQuery]);

  const isAllSelected = filteredApprovals.length > 0 && selectedTasks.length === filteredApprovals.length;

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedTasks([]);
    } else {
      setSelectedTasks(filteredApprovals.map(apr => apr.task_id));
    }
  };

  const toggleSelection = (taskId) => {
    setSelectedTasks(prev =>
      prev.includes(taskId) ? prev.filter(id => id !== taskId) : [...prev, taskId]
    );
  };

  const handleBulkApprove = async () => {
    if (selectedTasks.length === 0) return;
    setSaving(true);
    try {
      await Promise.all(
        selectedTasks.map(taskId =>
          APIbridge.client.post(`/org/workflows/tasks/${taskId}/action`, { action: 'approve' })
        )
      );
      setSelectedTasks([]);
      await fetchApprovals();
    } catch (e) {
      console.error('Bulk approve failed', e);
      alert('Failed to submit bulk decision: ' + (e.response?.data?.message || e.message));
    } finally {
      setSaving(false);
    }
  };

  const handleBulkReject = async () => {
    if (selectedTasks.length === 0) return;
    setSaving(true);
    try {
      await Promise.all(
        selectedTasks.map(taskId =>
          APIbridge.client.post(`/org/workflows/tasks/${taskId}/action`, { action: 'reject' })
        )
      );
      setSelectedTasks([]);
      await fetchApprovals();
    } catch (e) {
      console.error('Bulk reject failed', e);
      alert('Failed to submit bulk decision: ' + (e.response?.data?.message || e.message));
    } finally {
      setSaving(false);
    }
  };

  const openActionModal = (task, action) => {
    setActionModal({ open: true, task, action });
    setActionComment('');
  };

  const confirmSingleAction = async () => {
    if (!actionModal.task) return;
    setSaving(true);
    try {
      await APIbridge.client.post(`/org/workflows/tasks/${actionModal.task.task_id}/action`, {
        action: actionModal.action,
        comment: actionComment.trim() || undefined
      });
      setActionModal({ open: false, task: null, action: null });
      setActionComment('');
      await fetchApprovals();
    } catch (e) {
      console.error(`${actionModal.action} failed`, e);
      alert(`Failed to ${actionModal.action} document: ` + (e.response?.data?.message || e.message));
    } finally {
      setSaving(false);
    }
  };

  const handleRefresh = async () => {
    setIsSpinning(true);
    setSyncRotation(prev => prev + 360);
    try {
      await fetchApprovals();
    } finally {
      setTimeout(() => setIsSpinning(false), 700);
    }
  };

  const pendingCount = approvals.length;
  const emptyState = !loading && pendingCount === 0;

  return (
    <div className="px-5 sm:px-6 py-5 space-y-6 max-w-full font-sans">
      {/* Top Header Section matching Dashboard header styling */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-1">
        <div>
          {/* Back to Dashboard navigation */}
          <div className="mb-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} />
              Back to Dashboard
            </button>
          </div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="bg-blue-600 text-white text-[10px] font-black tracking-wider uppercase px-2.5 py-0.5 rounded-full shadow-2xs">
              APPROVALS
            </span>
            <span className="text-xs font-semibold text-slate-400">
              {currentTime}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight uppercase">
            APPROVAL WORKFLOW QUEUE
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Review and take action on documents awaiting your sign-off.
          </p>
        </div>

        {/* Right Controls: Search, Pending Count Badge, Sync Button */}
        <div className="flex flex-wrap items-end gap-3 shrink-0">
          {/* Search Queue */}
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider mb-1 block">
              Search Queue
            </label>
            <div className="relative w-64 sm:w-72">
              <Search size={14} className="absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Search by document, ID, cabinet..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl py-2 pl-9 pr-3 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 transition-colors shadow-xs h-[42px]"
              />
            </div>
          </div>

          {/* Pending Count Badge */}
          <div>
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider mb-1 block">
              Status
            </label>
            <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 border border-amber-200/80 rounded-xl shadow-xs h-[42px]">
              <Clock size={15} className="text-amber-600 shrink-0" />
              <span className="text-xs font-black text-amber-800 whitespace-nowrap">
                {pendingCount} Pending Approval
              </span>
            </div>
          </div>

          {/* Sync Button (360-degree rotation matching Dashboard) */}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isSpinning || loading}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-md transition-all cursor-pointer h-[42px]"
            title="Refresh Queue"
          >
            <RefreshCw
              size={13}
              style={{
                transform: `rotate(${syncRotation}deg)`,
                transition: 'transform 0.85s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
              className="text-white shrink-0"
            />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Bulk Action Bar (if not empty & not loading) */}
      {!emptyState && !loading && (
        <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div
              onClick={toggleSelectAll}
              className={`w-5 h-5 rounded-md border-2 flex items-center justify-center cursor-pointer transition-colors ${
                isAllSelected ? 'bg-blue-600 border-blue-600' : 'border-slate-300 hover:border-slate-400 bg-white'
              }`}
            >
              {isAllSelected && <Check size={13} className="text-white" strokeWidth={3} />}
            </div>
            <div>
              <span className="font-bold text-xs text-slate-800">
                {selectedTasks.length > 0 ? `${selectedTasks.length} document(s) selected` : 'Select All'}
              </span>
              <span className="text-slate-400 text-[11px] font-semibold ml-2 hidden sm:inline">
                Select documents for bulk approval or rejection
              </span>
            </div>
          </div>

          {selectedTasks.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBulkReject}
                disabled={saving}
                className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <RefreshCw size={13} className="animate-spin" /> : <XCircle size={14} className="text-rose-500" />}
                <span>{saving ? 'Processing...' : 'Bulk Reject'}</span>
              </button>
              <button
                type="button"
                onClick={handleBulkApprove}
                disabled={saving}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle2 size={14} className="text-white" />}
                <span>{saving ? 'Approving...' : 'Bulk Approve'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content Card matching Dashboard card styling */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 bg-slate-50/50 rounded-xl">
            <RefreshCw size={26} className="text-blue-600 animate-spin mb-3" />
            <p className="text-slate-500 font-bold uppercase tracking-wider text-xs">Loading Approval Queue...</p>
          </div>
        ) : emptyState ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 border border-emerald-100 shadow-2xs">
              <CheckCircle2 size={30} strokeWidth={2.2} />
            </div>
            <h3 className="text-base font-black text-slate-800">All Approved!</h3>
            <p className="text-xs text-slate-400 font-semibold mt-1 max-w-sm">
              No documents are currently awaiting your sign-off.
            </p>
          </div>
        ) : filteredApprovals.length === 0 ? (
          <div className="text-center py-14 text-slate-400 font-bold text-xs">
            No documents match your search query.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredApprovals.map(apr => {
              const isSelected = selectedTasks.includes(apr.task_id);
              const fileMeta = getFileIcon(apr.document_name || apr.name);
              return (
                <div
                  key={apr.task_id}
                  className={`p-3.5 rounded-xl border transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-blue-50/40 border-blue-400 shadow-xs'
                      : 'bg-slate-50/70 hover:bg-slate-100/70 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {/* Checkbox */}
                    <div
                      onClick={() => toggleSelection(apr.task_id)}
                      className={`w-5 h-5 flex-shrink-0 rounded-md border-2 flex items-center justify-center cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-600 border-blue-600' : 'border-slate-300 hover:border-slate-400 bg-white'
                      }`}
                    >
                      {isSelected && <Check size={13} className="text-white" strokeWidth={3} />}
                    </div>

                    {/* File Icon */}
                    <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${fileMeta.color}`}>
                      <fileMeta.icon size={18} />
                    </div>

                    {/* Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <p className="text-xs sm:text-sm font-bold text-slate-800 truncate" title={apr.document_name || apr.name}>
                          <HighlightMatch text={apr.document_name || apr.name} query={searchQuery} />
                        </p>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
                          Stage {apr.step_number || 1} Pending
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-medium">
                        <span>
                          Workflow: <span className="font-bold text-slate-700"><HighlightMatch text={apr.workflow_name || 'approval'} query={searchQuery} /> {apr.step_number}</span>
                        </span>
                        <span>·</span>
                        <span>
                          Cabinet: <span className="font-bold text-slate-700"><HighlightMatch text={apr.cabinet} query={searchQuery} /></span>
                        </span>
                        <span>·</span>
                        <span>Assigned {apr.upload_date ? new Date(apr.upload_date).toLocaleString() : 'Recent'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 ml-8 md:ml-0 self-end md:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/documents/${apr.name}`, { state: { fromApprovals: true } })}
                      className="px-3.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-200 shadow-2xs text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye size={13} />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openActionModal(apr, 'reject')}
                      disabled={saving}
                      className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 shadow-2xs text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle size={14} className="text-rose-500" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openActionModal(apr, 'approve')}
                      disabled={saving}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-2xs text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} className="text-white" />
                      <span>Approve</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Action Modal */}
      {actionModal.open && actionModal.task && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => !saving && setActionModal({ open: false, task: null, action: null })}
          />
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl relative z-10 p-6 border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-lg font-black text-slate-900 capitalize tracking-tight">
              {actionModal.action} Document
            </h2>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              Are you sure you want to {actionModal.action}{' '}
              <span className="font-bold text-slate-800">
                {actionModal.task.document_name || actionModal.task.name}
              </span>?
            </p>

            <div className="mt-4">
              <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider mb-1.5 block">
                Comment (Optional)
              </label>
              <AutoResizeTextarea
                value={actionComment}
                onChange={e => setActionComment(e.target.value)}
                minRows={2}
                placeholder="Add a note for your decision..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition-all shadow-2xs"
              />
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setActionModal({ open: false, task: null, action: null })}
                className="flex-1 py-2.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmSingleAction}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-white rounded-xl font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer shadow-xs ${
                  actionModal.action === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {saving ? (
                  <RefreshCw size={13} className="animate-spin" />
                ) : actionModal.action === 'approve' ? (
                  <CheckCircle2 size={14} />
                ) : (
                  <XCircle size={14} />
                )}
                <span>{saving ? 'Processing...' : 'Confirm'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
