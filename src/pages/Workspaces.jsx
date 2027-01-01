import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Edit2, FolderKanban, FolderOpen, LayoutGrid, List as ListIcon, Lock, Mail, MoreVertical, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import APIbridge from '../services/APIbridge';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CustomDropdown from '../components/common/CustomDropdown';
import {
  WORKSPACE_DUPLICATE_ERROR,
  isDuplicateName,
  normalizeEntityName,
} from '../utils/nameValidation';

const PAGE_SIZE = 10;

const formatMb = (mb) => {
  const value = Number(mb || 0);
  if (value >= 1024) return (value / 1024).toFixed(2) + ' GB';
  return value.toFixed(2) + ' MB';
};

const Workspaces = () => {
  const { workspaces, fetchWorkspaces, setActiveWorkspace, maxWorkspaces: contextMaxWorkspaces } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const isCreatePage = location.pathname === '/workspaces/new';

  const [limitInfo, setLimitInfo] = useState({
    currentCount: 0,
    maxWorkspaces: Math.max(1, Number(contextMaxWorkspaces || 1)),
    remainingSlots: Math.max(0, Number(contextMaxWorkspaces || 1)),
    canCreate: true,
  });
  const [showLimitModal, setShowLimitModal] = useState(false);

  const fetchLimitInfo = async () => {
    try {
      const res = await APIbridge.client.get('/workspaces/limit');
      const data = res?.data;
      if (data && typeof data.maxWorkspaces === 'number') {
        setLimitInfo({
          currentCount: Number(data.currentCount ?? workspaces.length),
          maxWorkspaces: Math.max(1, Number(data.maxWorkspaces || 1)),
          remainingSlots: Math.max(0, Number(data.remainingSlots ?? 0)),
          canCreate: Boolean(data.canCreate),
        });
        return;
      }
    } catch {
      // fallback
    }
    const max = Math.max(1, Number(contextMaxWorkspaces || 1));
    const current = workspaces.length;
    setLimitInfo({
      currentCount: current,
      maxWorkspaces: max,
      remainingSlots: Math.max(0, max - current),
      canCreate: current < max,
    });
  };

  useEffect(() => {
    fetchLimitInfo();
  }, [workspaces.length, contextMaxWorkspaces]);

  const effectiveCount = Math.max(workspaces.length, limitInfo.currentCount);
  const effectiveMax = Math.max(1, limitInfo.maxWorkspaces);
  const effectiveRemaining = Math.max(0, effectiveMax - effectiveCount);
  const isLimitReached = effectiveCount >= effectiveMax;

  useEffect(() => {
    if (isCreatePage && isLimitReached) {
      navigate('/workspaces', { replace: true });
      setShowLimitModal(true);
    }
  }, [isCreatePage, isLimitReached, navigate]);

  const [viewMode, setViewMode] = useState('grid');
  const [openMenuFor, setOpenMenuFor] = useState(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [newWorkspaceDescription, setNewWorkspaceDescription] = useState('');
  const [workspaceNameError, setWorkspaceNameError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [workspaceMetrics, setWorkspaceMetrics] = useState({});
  const [deletingWorkspace, setDeletingWorkspace] = useState(null);

  const [editingWorkspace, setEditingWorkspace] = useState(null);
  const [editForm, setEditForm] = useState({ workspace_name: '', description: '' });
  const [editWorkspaceError, setEditWorkspaceError] = useState('');
  const [popupNotice, setPopupNotice] = useState({ open: false, title: '', message: '' });
  const showPopup = (title, message) => setPopupNotice({ open: true, title, message });

  useEffect(() => {
    if (fetchWorkspaces) fetchWorkspaces();

    const onDocClick = () => setOpenMenuFor(null);
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [fetchWorkspaces]);

  useEffect(() => {
    let cancelled = false;
    const loadWorkspaceMetrics = async () => {
      try {
        const hierarchy = await APIbridge.callMethod('dashboard.getHierarchyMetrics');
        if (cancelled) return;
        const metrics = {};
        (Array.isArray(hierarchy?.workspaces) ? hierarchy.workspaces : []).forEach((ws) => {
          if (!ws.workspace) return;
          metrics[ws.workspace] = {
            cabinetCount: Number(ws.cabinet_count || 0),
            documentCount: Number(ws.document_count || 0),
            docSizeMb: Number(ws.doc_size_mb || 0),
          };
        });
        setWorkspaceMetrics(metrics);
      } catch {
        if (!cancelled) setWorkspaceMetrics({});
      }
    };
    loadWorkspaceMetrics();
    return () => {
      cancelled = true;
    };
  }, [workspaces.length]);

  const workspaceRows = useMemo(() => {
    const merged = (workspaces || []).map((ws) => ({
      ...ws,
      _metrics: workspaceMetrics[ws.name] || { cabinetCount: 0, documentCount: 0, docSizeMb: Number(ws.storage_used || 0) },
    }));

    const q = query.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter((ws) =>
      String(ws.workspace_name || '').toLowerCase().includes(q) ||
      String(ws.description || '').toLowerCase().includes(q)
    );
  }, [workspaces, workspaceMetrics, query]);

  const total = workspaceRows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, total);
  const pagedWorkspaceRows = workspaceRows.slice(startIndex, endIndex);

  const createWorkspace = async (e) => {
    e.preventDefault();
    const trimmedName = normalizeEntityName(newWorkspaceName);
    if (!trimmedName) {
      setWorkspaceNameError('Workspace name is required.');
      showPopup('Validation Error', 'Workspace name is required.');
      return;
    }

    const existingNames = (workspaces || []).map((ws) => ws.workspace_name || ws.name);
    if (isDuplicateName(trimmedName, existingNames)) {
      setWorkspaceNameError(WORKSPACE_DUPLICATE_ERROR);
      showPopup('Duplicate Workspace Name', WORKSPACE_DUPLICATE_ERROR);
      return;
    }

    setWorkspaceNameError('');
    setIsSubmitting(true);
    try {
      await APIbridge.createDoc('Scanify Workspace', {
        workspace_name: trimmedName,
        description: newWorkspaceDescription,
      });
      setNewWorkspaceName('');
      setNewWorkspaceDescription('');
      setWorkspaceNameError('');
      navigate('/workspaces');
      await fetchWorkspaces();
    } catch (error) {
      const msg = error.response?.data?.message || error.message || 'Unknown error';
      if (msg === WORKSPACE_DUPLICATE_ERROR || error.response?.status === 409) {
        setWorkspaceNameError(WORKSPACE_DUPLICATE_ERROR);
        showPopup('Duplicate Workspace Name', WORKSPACE_DUPLICATE_ERROR);
      } else {
        setWorkspaceNameError(msg);
        showPopup('Workspace Creation Failed', msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEditWorkspace = (ws) => {
    setEditingWorkspace(ws);
    setEditWorkspaceError('');
    setEditForm({
      workspace_name: ws.workspace_name || '',
      description: ws.description || '',
    });
  };

  const saveEditWorkspace = async (e) => {
    e.preventDefault();
    if (!editingWorkspace?.name) return;
    const trimmedName = normalizeEntityName(editForm.workspace_name);
    if (!trimmedName) {
      setEditWorkspaceError('Workspace name is required.');
      showPopup('Validation Error', 'Workspace name is required.');
      return;
    }
    const otherNames = (workspaces || [])
      .filter((ws) => String(ws.name) !== String(editingWorkspace.name))
      .map((ws) => ws.workspace_name || ws.name);
    if (isDuplicateName(trimmedName, otherNames)) {
      setEditWorkspaceError(WORKSPACE_DUPLICATE_ERROR);
      showPopup('Duplicate Workspace Name', WORKSPACE_DUPLICATE_ERROR);
      return;
    }
    setEditWorkspaceError('');
    try {
      await APIbridge.updateDoc('Scanify Workspace', editingWorkspace.name, {
        workspace_name: trimmedName,
        description: editForm.description,
      });
      setEditingWorkspace(null);
      await fetchWorkspaces();
    } catch (err) {
      console.error('Update workspace failed', err);
      const msg = APIbridge.getError(err);
      if (msg === WORKSPACE_DUPLICATE_ERROR || err?.response?.status === 409) {
        setEditWorkspaceError(WORKSPACE_DUPLICATE_ERROR);
        showPopup('Duplicate Workspace Name', WORKSPACE_DUPLICATE_ERROR);
      } else {
        setEditWorkspaceError(msg);
        showPopup('Workspace Update Failed', msg);
      }
    }
  };

  const confirmDeleteWorkspace = async () => {
    if (!deletingWorkspace) return;
    const name = deletingWorkspace;
    setDeletingWorkspace(null);
    try {
      await APIbridge.callMethod('dashboard.deleteCascade', {
        doctype: 'Scanify Workspace',
        name,
      });
      if (fetchWorkspaces) await fetchWorkspaces();
    } catch (e) {
      console.error('Delete workspace failed', e);
      showPopup('Workspace Delete Failed', APIbridge.getError(e));
    }
  };

  const openWorkspace = (workspaceName) => {
    if (!workspaceName) return;
    setActiveWorkspace(workspaceName);
    navigate(`/workspaces/${workspaceName}`);
  };

  return (
    <div className={`flex flex-col w-full gap-3 ${isCreatePage ? '' : 'h-[calc(100vh-92px)]'}`}>
      <div className="border-b border-slate-200/80 pb-2.5 flex-shrink-0 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">
            {isCreatePage ? 'Add Workspace' : 'Workspace'}
          </h1>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
            <button onClick={() => navigate('/workspaces')} className="hover:text-primary-600 font-medium">Workspace</button>
            {isCreatePage && (
              <>
                <ChevronRight size={13} />
                <span className="font-semibold text-slate-700">Add Workspace</span>
              </>
            )}
          </div>
        </div>
      </div>

      {!isCreatePage && (
      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 w-full flex-shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (isLimitReached) {
                setShowLimitModal(true);
              } else {
                navigate('/workspaces/new');
              }
            }}
            className={
              isLimitReached
                ? 'btn-primary h-9 px-3.5 text-xs opacity-55 blur-[0.6px] hover:opacity-65 cursor-not-allowed select-none'
                : 'btn-primary h-9 px-3.5 text-xs'
            }
            title={isLimitReached ? 'Workspace limit reached — click for details' : 'Add Workspace'}
          >
            {isLimitReached ? <Lock size={14} /> : <Plus size={15} />} Add Workspace
          </button>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <span
              className={`h-9 inline-flex items-center px-3 rounded-lg border ${
                isLimitReached
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {effectiveCount} / {effectiveMax} {effectiveMax === 1 ? 'Workspace' : 'Workspaces'} Used
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <div className="h-9 flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={'h-8 w-8 flex items-center justify-center rounded-md transition-colors ' + (viewMode === 'grid' ? 'bg-primary-400 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800')}
              title="Grid View"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={'h-8 w-8 flex items-center justify-center rounded-md transition-colors ' + (viewMode === 'list' ? 'bg-primary-400 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800')}
              title="List View"
            >
              <ListIcon size={14} />
            </button>
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search workspaces..."
              className="h-9 w-52 sm:w-60 bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 text-xs outline-none focus:ring-2 focus:ring-primary-500/20 focus:bg-white text-slate-800 placeholder:text-slate-400 transition-colors"
            />
          </div>
        </div>
      </div>
      )}

      {isCreatePage && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="bg-white border border-slate-200 rounded-2xl p-6"
          >
            <form onSubmit={createWorkspace} className="space-y-4">
              <div>
                <label className="text-sm font-bold text-slate-700">Workspace Name</label>
                <input
                  type="text"
                  value={newWorkspaceName}
                  onChange={(e) => {
                    setNewWorkspaceName(e.target.value);
                    if (workspaceNameError) setWorkspaceNameError('');
                  }}
                  placeholder="Enter workspace name"
                  className={`mt-2 w-full bg-slate-50 border rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 text-slate-800 placeholder:text-slate-500 ${
                    workspaceNameError
                      ? 'border-rose-400 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:ring-primary-500/20'
                  }`}
                />
                {workspaceNameError && (
                  <p className="mt-1.5 text-sm font-medium text-rose-600" role="alert">
                    {workspaceNameError}
                  </p>
                )}
              </div>
              <div>
                <label className="text-sm font-bold text-slate-700">Workspace Description</label>
                <textarea
                  rows={3}
                  value={newWorkspaceDescription}
                  onChange={(e) => setNewWorkspaceDescription(e.target.value)}
                  placeholder="Enter workspace description"
                  className="mt-2 w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 text-slate-800 placeholder:text-slate-500"
                />
              </div>
              <div className="flex gap-3">
                <button type="submit" disabled={isSubmitting} className="btn-primary">
                  <Save size={14} /> {isSubmitting ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/workspaces');
                    setNewWorkspaceName('');
                    setNewWorkspaceDescription('');
                  }}
                  className="px-4 py-2 bg-slate-50 text-slate-700 rounded-lg font-bold inline-flex items-center gap-2 border border-slate-200"
                >
                  <X size={14} /> Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </AnimatePresence>
      )}

      {!isCreatePage && (total === 0 ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200 p-14 text-center">
          <FolderOpen size={36} className="text-slate-500 mx-auto mb-3" />
          <p className="text-slate-600 font-bold">No workspaces found.</p>
        </div>
      ) : (
        <>
          {viewMode === 'grid' ? (
            <div className="flex-1 overflow-y-auto min-h-0 pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 pb-2">
                {pagedWorkspaceRows.map((ws) => (
                  <div
                    key={ws.name}
                    className="bg-white border border-slate-200/90 rounded-xl p-3.5 cursor-pointer hover:border-indigo-400/60 hover:shadow-md transition-all flex flex-col justify-between h-full group"
                    onClick={() => openWorkspace(ws.name)}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-indigo-50 flex items-center justify-center text-slate-600 group-hover:text-indigo-600 shrink-0 transition-colors">
                            <FolderKanban size={16} />
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 truncate" title={ws.workspace_name || ws.name}>
                            {ws.workspace_name || ws.name}
                          </h3>
                        </div>
                        <p className="text-xs text-slate-500 mt-2 line-clamp-2 min-h-[2rem] leading-relaxed">
                          {ws.description || 'No description provided'}
                        </p>
                      </div>
                      <div className="relative shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuFor((cur) => (cur === ws.name ? null : ws.name));
                          }}
                          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <MoreVertical size={15} />
                        </button>
                        {openMenuFor === ws.name && (
                          <div className="absolute right-0 mt-2 w-44 bg-white border border-slate-200 rounded-xl shadow-lg z-20 overflow-hidden" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => {
                                setOpenMenuFor(null);
                                startEditWorkspace(ws);
                              }}
                              className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50 inline-flex items-center gap-2 text-slate-700"
                            >
                              <Edit2 size={14} /> Edit
                            </button>
                            <button
                              onClick={() => {
                                setOpenMenuFor(null);
                                setDeletingWorkspace(ws.name);
                              }}
                              className="w-full px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-2"
                            >
                              <Trash2 size={14} /> Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
                      <span>{ws._metrics.cabinetCount} Cabinets</span>
                      <span>{formatMb(ws._metrics.docSizeMb)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col flex-1 min-h-0 w-full">
              <div className="overflow-auto flex-1 min-h-0 w-full">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr className="bg-slate-50">
                      <th className="px-4 py-3 text-sm font-black text-slate-600 whitespace-nowrap">Name</th>
                      <th className="px-4 py-3 text-sm font-black text-slate-600 whitespace-nowrap">Cabinets Count</th>
                      <th className="px-4 py-3 text-sm font-black text-slate-600 whitespace-nowrap">Space Occupied</th>
                      <th className="px-4 py-3 text-sm font-black text-slate-600 whitespace-nowrap">Created At</th>
                      <th className="px-4 py-3 text-sm font-black text-slate-600 whitespace-nowrap">Created By</th>
                      <th className="px-4 py-3 text-sm font-black text-slate-600 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedWorkspaceRows.map((ws) => (
                      <tr key={ws.name} className="border-b border-slate-200 hover:bg-slate-50 cursor-pointer" onClick={() => openWorkspace(ws.name)}>
                        <td className="px-4 py-3 font-semibold text-slate-800">{ws.workspace_name || ws.name}</td>
                        <td className="px-4 py-3 text-slate-600">{ws._metrics.cabinetCount}</td>
                        <td className="px-4 py-3 text-slate-600">{formatMb(ws._metrics.docSizeMb)}</td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{ws.creation ? new Date(ws.creation).toLocaleString() : '-'}</td>
                        <td className="px-4 py-3 text-slate-600">{ws.owner || '-'}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => startEditWorkspace(ws)} className="p-1.5 text-slate-500 hover:text-slate-700 rounded" title="Edit">
                              <Edit2 size={14} />
                            </button>
                            <button onClick={() => setDeletingWorkspace(ws.name)} className="p-1.5 text-slate-500 hover:text-rose-600 rounded" title="Delete">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="py-2 flex-shrink-0 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 w-full max-w-full">
            <div className="text-slate-600 text-sm">
              Showing {total === 0 ? 0 : startIndex + 1}-{endIndex} of {total} Results
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(1)}
                disabled={safePage <= 1}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                <ChevronsLeft size={16} />
              </button>
              <button
                onClick={() => setPage(Math.max(1, safePage - 1))}
                disabled={safePage <= 1}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                <ChevronLeft size={16} />
              </button>

              <div className="flex items-center gap-2 text-sm text-slate-700 font-semibold">
                <span>Page</span>
                <CustomDropdown
                  value={safePage}
                  onChange={(val) => setPage(Number(val))}
                  options={Array.from({ length: totalPages }, (_, index) => ({
                    value: index + 1,
                    label: String(index + 1),
                  }))}
                  menuPlacement="top"
                  className="min-w-[72px] w-auto"
                  buttonClassName="!h-8 !px-2.5 !py-1 !rounded-lg !bg-slate-50 !border-slate-200 !text-slate-800 !shadow-none"
                  menuClassName="min-w-full w-max"
                  optionClassName="!px-2.5 !py-1.5"
                />
                <span>of {totalPages}</span>
              </div>

              <button
                onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                disabled={safePage >= totalPages}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => setPage(totalPages)}
                disabled={safePage >= totalPages}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
              >
                <ChevronsRight size={16} />
              </button>
            </div>
          </div>
        </>
      ))}

      <AnimatePresence>
        {editingWorkspace && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingWorkspace(null)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 10 }} className="bg-white rounded-3xl w-full max-w-lg p-8 shadow-2xl relative z-10 border border-slate-200">
              <h2 className="text-2xl font-bold text-slate-800 mb-2">Edit Workspace</h2>
              <p className="text-slate-600 text-sm mb-6">Update workspace details.</p>
              <form onSubmit={saveEditWorkspace} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 block">Workspace Name</label>
                  <input
                    type="text"
                    value={editForm.workspace_name}
                    onChange={(e) => {
                      setEditForm((s) => ({ ...s, workspace_name: e.target.value }));
                      if (editWorkspaceError) setEditWorkspaceError('');
                    }}
                    className={`w-full bg-slate-50 border rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 text-slate-800 ${
                      editWorkspaceError
                        ? 'border-rose-400 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:ring-primary-500/20'
                    }`}
                  />
                  {editWorkspaceError && (
                    <p className="mt-1.5 text-sm font-medium text-rose-600" role="alert">
                      {editWorkspaceError}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 block">Description</label>
                  <textarea rows={3} value={editForm.description} onChange={(e) => setEditForm((s) => ({ ...s, description: e.target.value }))} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 text-slate-800" />
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setEditingWorkspace(null)} className="flex-1 px-4 py-3 bg-slate-50 text-slate-700 rounded-xl font-bold border border-slate-200">Cancel</button>
                  <button type="submit" className="flex-1 px-4 py-3 bg-primary-400 text-white rounded-xl font-bold">Save</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showLimitModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLimitModal(false)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="bg-white rounded-3xl w-full max-w-md p-7 shadow-2xl relative z-10 border border-slate-200"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                    <AlertTriangle size={22} />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900">Workspace Limit Reached</h2>
                    <p className="text-xs font-semibold text-amber-700 mt-0.5">Additional workspaces are restricted</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLimitModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                You have reached your current workspace limit. Your account currently allows only {effectiveMax}{' '}
                {effectiveMax === 1 ? 'workspace' : 'workspaces'}. Please contact the support team to enable additional workspaces.
              </p>

              <div className="grid grid-cols-3 gap-3 mb-6">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Current</p>
                  <p className="text-xl font-black text-slate-900 mt-1">{effectiveCount}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Allowed</p>
                  <p className="text-xl font-black text-indigo-600 mt-1">{effectiveMax}</p>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Remaining</p>
                  <p className="text-xl font-black text-amber-700 mt-1">{effectiveRemaining}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <a
                  href={`mailto:support@scanify.ai?subject=${encodeURIComponent('Workspace Limit Upgrade Request')}&body=${encodeURIComponent(`Hello Support Team,\n\nWe have reached our current workspace limit (${effectiveCount}/${effectiveMax}). Please help us increase our workspace limit.\n`)}`}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 bg-primary-400 hover:bg-primary-500 text-white rounded-xl font-bold text-sm transition-colors"
                >
                  <Mail size={16} /> Contact Support
                </a>
                <button
                  type="button"
                  onClick={() => setShowLimitModal(false)}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-sm transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={!!deletingWorkspace}
        title="Delete Workspace?"
        message={`Are you sure you want to delete the workspace "${workspaces.find((w) => w.name === deletingWorkspace)?.workspace_name || deletingWorkspace}" and all its cabinets/documents? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setDeletingWorkspace(null)}
        onConfirm={confirmDeleteWorkspace}
      />

      <ConfirmDialog
        open={popupNotice.open}
        title={popupNotice.title}
        message={popupNotice.message}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setPopupNotice({ open: false, title: '', message: '' })}
        onCancel={() => setPopupNotice({ open: false, title: '', message: '' })}
      />
    </div>
  );
};

export default Workspaces;
