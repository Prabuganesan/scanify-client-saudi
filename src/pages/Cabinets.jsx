import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Archive, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Download, Edit, FileText, Filter, Folder, LayoutGrid, List as ListIcon, MoreHorizontal, Pencil, Plus, RefreshCw, Save, Search, Settings, Shield, ShieldAlert, Trash2, Upload, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import APIbridge from '../services/APIbridge';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CustomDropdown from '../components/common/CustomDropdown';
import { formatDateTime } from '../utils/dateUtils';

const formatMb = (mb) => {
  const value = Number(mb || 0);
  if (value >= 1024) return `${(value / 1024).toFixed(2)} GB`;
  return `${value.toFixed(2)} MB`;
};

const PAGE_SIZE = 10;

const normalizeCabinet = (cabinet) => ({
  name: cabinet.name || cabinet.id,
  cabinet_name: cabinet.cabinet_name || cabinet.name || cabinet.id,
  description: cabinet.description || '',
  file_count: Number(cabinet.file_count ?? cabinet.docs ?? 0),
  page_count: Number(cabinet.page_count || 0),
  storage_used: Number(cabinet.storage_used || 0),
  workspace: cabinet.workspace,
  assigned_mailbox: cabinet.assigned_mailbox || '',
  creation: cabinet.creation,
  owner: cabinet.owner,
  three_way_match_config: cabinet.three_way_match_config,
  enable_workflow: cabinet.enable_workflow
});

const Cabinets = ({ hideHeader, onCabinetsUpdate, workspaceId }) => {
  const { user, workspaces, activeWorkspace, setActiveWorkspace, setActiveCabinet } = useApp();
  const isAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';
  const navigate = useNavigate();
  const location = useLocation();
  const fromWorkspace = location.state?.fromWorkspace;
  const highlightCabinet = location.state?.highlightCabinet;
  const handledHighlightRef = useRef(null);

  const [cabinets, setCabinets] = useState([]);
  const [cabinetMetrics, setCabinetMetrics] = useState({});
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(null);
  const [deletingCabinet, setDeletingCabinet] = useState(null);
  const [toast, setToast] = useState(null);
  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 5000);
  }, []);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [openMenuFor, setOpenMenuFor] = useState(null);
  const [viewMode, setViewMode] = useState('grid');

  const [securityCabinet, setSecurityCabinet] = useState(null);
  const [orgUsers, setOrgUsers] = useState([]);
  const [securityPermissions, setSecurityPermissions] = useState([]);
  const [selectedUserToAdd, setSelectedUserToAdd] = useState('');
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [securityRoleFilter, setSecurityRoleFilter] = useState('all');
  const [noticeDialog, setNoticeDialog] = useState(null);

  const openSecurity = async (cab) => {
    setSecurityCabinet(cab);
    setLoadingSecurity(true);
    try {
      const [users, perms] = await Promise.all([
        APIbridge.getOrgUsers().catch(() => []),
        APIbridge.getCabinetPermissions(cab.name).catch(() => []),
      ]);
      setOrgUsers(users);
      setSecurityPermissions(perms);
      const userEmail = (user?.email || '').toLowerCase();
      const userName = (user?.username || '').toLowerCase();
      const matched = Array.isArray(perms) && perms.length > 0
        ? perms.find((p) => {
            const pu = (p.username || '').toLowerCase();
            return pu === userName || (userEmail && pu === userEmail);
          }) || perms[0]
        : {
            can_view: true,
            can_upload: true,
            can_download: true,
            can_edit: true,
            can_delete: true,
            can_version_upload: true,
            can_bulk_download: true,
            can_manage_settings: isAdmin,
          };
      setSecurityCabinet((prev) => (prev ? { ...prev, permissions: matched } : prev));
    } catch (e) {
      console.error('Failed to load security details', e);
      alert('Failed to load security details.');
    } finally {
      setLoadingSecurity(false);
    }
  };

  const handleSaveSecurity = async () => {
    if (!securityCabinet) return;
    setSavingSecurity(true);
    try {
      await APIbridge.saveCabinetPermissions(securityCabinet.name, securityPermissions);
      alert('Cabinet security settings updated successfully.');
      setSecurityCabinet(null);
    } catch (e) {
      console.error('Failed to save security settings', e);
      alert(`Failed to save security settings: ${APIbridge.getError(e)}`);
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleAddUserPermission = () => {
    if (!selectedUserToAdd) return;
    if (securityPermissions.some((p) => p.username === selectedUserToAdd)) {
      alert('User already exists in the configuration.');
      return;
    }
    const newPerm = {
      cabinet_id: securityCabinet.name,
      username: selectedUserToAdd,
      can_view: true,
      can_upload: true,
      can_download: true,
      can_edit: true,
      can_delete: true,
      can_version_upload: true,
      can_bulk_download: true,
      can_manage_settings: true,
    };
    setSecurityPermissions([...securityPermissions, newPerm]);
    setSelectedUserToAdd('');
  };

  const handleRemoveUserPermission = (username) => {
    setSecurityPermissions(securityPermissions.filter((p) => p.username !== username));
  };

  const handleToggleWorkflow = async (cab) => {
    if (!isAdmin) return;
    const matchConfig = typeof cab.three_way_match_config === 'string'
      ? (() => { try { return JSON.parse(cab.three_way_match_config); } catch { return {}; } })()
      : (cab.three_way_match_config || {});

    const isWf = !!(
      cab.enable_workflow === 1 ||
      cab.enable_workflow === true ||
      matchConfig.enable_workflow === 1 ||
      matchConfig.enable_workflow === true
    );
    const nextVal = isWf ? 0 : 1;

    // Optimistically update state
    setCabinets((prev) =>
      prev.map((c) => {
        if (c.name === cab.name || String(c.id) === String(cab.id)) {
          const cMatchConfig = typeof c.three_way_match_config === 'string'
            ? (() => { try { return JSON.parse(c.three_way_match_config); } catch { return {}; } })()
            : (c.three_way_match_config || {});
          return {
            ...c,
            enable_workflow: nextVal,
            three_way_match_config: { ...cMatchConfig, enable_workflow: nextVal },
          };
        }
        return c;
      })
    );

    try {
      const calls = [
        APIbridge.updateDoc('Scanify Cabinet', cab.id || cab.name, {
          enable_workflow: nextVal,
          three_way_match_config: {
            ...matchConfig,
            enable_workflow: nextVal,
          },
        }).catch(() => null),
        APIbridge.client.put(`/schemas/cabinet/${cab.id || cab.name}`, {
          org_id: 1,
          document_type: 'Invoice',
          feature_flags: { enable_workflow: Boolean(nextVal) },
        }).catch(() => null),
      ];

      // If disabling, revert all workflows for this cabinet to draft in the database
      if (!nextVal) {
        calls.push(
          APIbridge.client.post(`/org/workflows/cabinet/${encodeURIComponent(cab.id || cab.name)}/disable-all`).catch(() => null)
        );
      }

      await Promise.all(calls);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('scanify_cabinet_workflow_toggled', {
          detail: { cabinet: cab.id || cab.name, cabinetName: cab.cabinet_name, enabled: Boolean(nextVal) }
        }));
      }
    } catch (err) {
      console.error('Failed to toggle workflow for cabinet', err);
    }
  };

  const fetchCabinets = useCallback(async () => {
    setLoading(true);
    try {
      const filters = {};
      const targetWorkspace = workspaceId || (fromWorkspace ? activeWorkspace : null);
      if (targetWorkspace) {
        filters.workspace = targetWorkspace;
      }
      const list = await APIbridge.getList('Scanify Cabinet', {
        fields: '["name", "cabinet_name", "description", "file_count", "page_count", "storage_used", "workspace", "status", "creation", "owner", "three_way_match_config", "enable_workflow"]',
        filters,
        order_by: 'modified desc',
        limit_page_length: 500,
      });
      const normalized = Array.isArray(list) ? list.map(normalizeCabinet) : [];
      setCabinets(normalized);

      const hierarchy = await APIbridge.callMethod('dashboard.getHierarchyMetrics');
      const metricsMap = {};
      (Array.isArray(hierarchy?.cabinets) ? hierarchy.cabinets : []).forEach((row) => {
        metricsMap[row.cabinet] = {
          document_count: Number(row.document_count || 0),
          doc_size_mb: Number(row.doc_size_mb || 0),
        };
      });
      setCabinetMetrics(metricsMap);

      if (onCabinetsUpdate) {
        let totalStorage = 0;
        normalized.forEach(cab => {
          const m = metricsMap[cab.name];
          totalStorage += m ? m.doc_size_mb : Number(cab.storage_used || 0);
        });
        onCabinetsUpdate({ count: normalized.length, storage: totalStorage });
      }
    } catch (error) {
      console.error('Fetch Cabinets Error:', error);
      setCabinets([]);
      setCabinetMetrics({});
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, fromWorkspace, workspaceId]);

  useEffect(() => {
    fetchCabinets();
  }, [fetchCabinets, activeWorkspace]);

  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      main.style.removeProperty('padding');
      main.style.padding = '';
    }
  }, []);

  useEffect(() => {
    const onDocClick = () => setOpenMenuFor(null);
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  useEffect(() => {
    if (securityCabinet) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [securityCabinet]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cabinets;
    return cabinets.filter((cab) =>
      String(cab.cabinet_name || '').toLowerCase().includes(q) ||
      String(cab.description || '').toLowerCase().includes(q)
    );
  }, [cabinets, query]);

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, total);
  const pagedRows = rows.slice(startIndex, endIndex);

  useEffect(() => {
    if (!highlightCabinet || loading || rows.length === 0) return;
    if (handledHighlightRef.current === highlightCabinet) return;
    const idx = rows.findIndex(
      (c) => String(c.name) === String(highlightCabinet) || String(c.cabinet_name) === String(highlightCabinet)
    );
    if (idx !== -1) {
      handledHighlightRef.current = highlightCabinet;
      setPage(Math.floor(idx / PAGE_SIZE) + 1);
    }
  }, [highlightCabinet, loading, rows]);

  useEffect(() => {
    if (safePage !== page) setPage(safePage);
  }, [safePage, page]);

  const openCabinetDetail = (cab) => {
    setActiveWorkspace(cab.workspace);
    setActiveCabinet(cab.name);
    navigate('/documents', { state: { fromWorkspace } });
  };

  const openEdit = (cab) => {
    navigate(`/cabinets/${cab.name}`);
  };


  const [downloadingCabinetId, setDownloadingCabinetId] = useState(null);

  const handleBulkDownload = async (cab) => {
    if (!cab || downloadingCabinetId) return;
    setDownloadingCabinetId(cab.name);
    try {
      await APIbridge.downloadCabinetZip(cab.name, cab.cabinet_name);
    } catch (e) {
      console.error('Bulk download failed', e);
      const msg = await APIbridge.getBlobError(e);
      setNoticeDialog({
        title: 'Bulk Download Restricted',
        message: msg || 'You do not have permission to bulk download documents from this cabinet.',
      });
    } finally {
      setDownloadingCabinetId(null);
    }
  };

  const deleteCabinet = async (cabName) => {
    const cabObj = cabinets.find(c => String(c.name) === String(cabName));
    const fallbackName = cabObj?.cabinet_name || cabName;
    try {
      const summary = await APIbridge.callMethod('dashboard.getCabinetDeleteSummary', { name: cabName });
      setDeletingCabinet({
        name: cabName,
        cabinet_name: summary?.name || fallbackName,
        activeCount: Number(summary?.activeCount || 0),
        trashedCount: Number(summary?.trashedCount || 0),
      });
    } catch (error) {
      console.error('Failed to fetch cabinet delete summary', error);
      setDeletingCabinet({
        name: cabName,
        cabinet_name: fallbackName,
        activeCount: Number(cabObj?.file_count || 0),
        trashedCount: 0,
      });
    }
  };

  const confirmDeleteCabinet = async () => {
    if (!deletingCabinet) return;
    const { name, cabinet_name } = deletingCabinet;
    setDeletingCabinet(null);
    setDeleting(name);
    try {
      const res = await APIbridge.callMethod('dashboard.deleteCascade', {
        doctype: 'Scanify Cabinet',
        name,
      });
      await fetchCabinets();
      const moved = Number(res?.activeMovedToTrash || 0);
      const inTrash = Number(res?.alreadyInTrash || 0);
      showToast(
        `Cabinet "${cabinet_name}" deleted. ${moved} active document(s) moved to Trash${inTrash > 0 ? `, ${inTrash} already in Trash` : ''}.`,
        'success'
      );
    } catch (error) {
      console.error('Delete cabinet failed', error);
      showToast(APIbridge.getError(error) || 'Failed to delete cabinet.', 'error');
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className={`flex flex-col w-full gap-4 ${hideHeader ? 'flex-1 min-h-0 h-full' : 'h-[calc(100vh-106px)]'}`}>
      {!hideHeader && (
        <div className="border-b border-slate-200 pb-2 flex-shrink-0">
          <h1 className="text-3xl font-black text-slate-800 mt-1">Cabinets</h1>
          <div className="flex items-center gap-2 text-sm text-slate-600 mt-1">
            {fromWorkspace && (
              <>
                <Link to="/workspaces" className="hover:text-primary-600 transition-colors">Workspace</Link>
                <ChevronRight size={14} />
                <span className="text-slate-600">
                  {workspaces?.find(w => w.name === activeWorkspace)?.workspace_name || activeWorkspace}
                </span>
                <ChevronRight size={14} />
              </>
            )}
            <span className="font-semibold text-slate-700">Cabinets</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 py-2 w-full max-w-full flex-shrink-0">
        <button
          onClick={() => {
            const targetWorkspace = workspaceId || (fromWorkspace ? activeWorkspace : null);
            navigate(targetWorkspace ? `/cabinets/new?source=cabinets&workspace=${encodeURIComponent(targetWorkspace)}` : '/cabinets/new?source=cabinets');
          }}
          className="btn-primary"
        >
          <Plus size={16} /> Add Cabinet
        </button>

        <div className="flex items-center gap-2">

          <div className="flex bg-slate-50 border border-slate-200 rounded-lg p-1">
            <button
              onClick={() => setViewMode('grid')}
              className={'p-2 rounded ' + (viewMode === 'grid' ? 'bg-primary-400 text-white' : 'text-slate-500 hover:text-white')}
              title="Grid"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={'p-2 rounded ' + (viewMode === 'list' ? 'bg-primary-400 text-white' : 'text-slate-500 hover:text-white')}
              title="List"
            >
              <ListIcon size={14} />
            </button>
          </div>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search..."
              className="w-72 bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 text-slate-800 placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 min-h-0 flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
        </div>
      ) : total === 0 ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center py-20 bg-white border border-slate-200 rounded-2xl">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center text-slate-600 mb-4">
            <Folder size={32} />
          </div>
          <h3 className="text-lg font-semibold text-slate-800">No Cabinets Found</h3>
          <button
            onClick={() => {
              const targetWorkspace = workspaceId || (fromWorkspace ? activeWorkspace : null);
              navigate(targetWorkspace ? `/cabinets/new?source=cabinets&workspace=${encodeURIComponent(targetWorkspace)}` : '/cabinets/new?source=cabinets');
            }}
            className="mt-6 text-slate-700 font-bold hover:underline"
          >
            Create your first cabinet →
          </button>
        </div>
      ) : (
        <>
          {viewMode === 'grid' ? (
            <div className="flex-1 overflow-y-auto min-h-0 pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-5 gap-4 w-full pb-2">
                {pagedRows.map((cab) => {
                  const live = cabinetMetrics[cab.name] || null;
                  const docCount = live ? live.document_count : Number(cab.file_count || 0);
                  const pageCount = Number(cab.page_count || 0);
                  const storageUsed = live ? live.doc_size_mb : Number(cab.storage_used || 0);

                  return (
                    <div
                      key={cab.name}
                      className="bg-white border border-slate-200 rounded-xl p-4 cursor-pointer hover:border-primary-400/40 transition-colors relative"
                      onClick={() => openCabinetDetail(cab)}
                    >
                      <div className="flex justify-between items-start mb-1 h-6">
                        {cab.status === 'Archived' ? (
                          <span className="text-[10px] font-black tracking-widest px-2 py-0.5 rounded uppercase bg-slate-50 text-slate-600 border border-slate-200">
                            Archived
                          </span>
                        ) : <div />}
                        <div className="relative">
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpenMenuFor((current) => (current === cab.name ? null : cab.name));
                            }}
                            className="w-8 h-8 rounded-lg bg-slate-50 text-slate-700 inline-flex items-center justify-center border border-slate-200"
                          >
                            <MoreHorizontal size={16} />
                          </button>

                          {openMenuFor === cab.name && (
                            <div
                              className="absolute right-0 top-11 w-56 bg-white border border-slate-200 rounded-xl shadow-xl z-20 overflow-hidden"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <button
                                onClick={() => {
                                  setOpenMenuFor(null);
                                  openEdit(cab);
                                }}
                                className="w-full text-left px-4 py-3 text-sm hover:bg-slate-50 inline-flex items-center gap-2 text-slate-700"
                              >
                                <Pencil size={16} /> Edit
                              </button>
                              <button
                                onClick={() => {
                                  setOpenMenuFor(null);
                                  openSecurity(cab);
                                }}
                                className="w-full text-left px-4 py-3 text-sm hover:bg-slate-50 inline-flex items-center gap-2 text-slate-700"
                              >
                                <Shield size={16} /> Security
                              </button>
                              {(!cab.permissions || cab.permissions.can_bulk_download) && (
                                <button
                                  onClick={() => {
                                    setOpenMenuFor(null);
                                    handleBulkDownload(cab);
                                  }}
                                  disabled={downloadingCabinetId === cab.name}
                                  className="w-full text-left px-4 py-3 text-sm hover:bg-slate-50 inline-flex items-center gap-2 text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {downloadingCabinetId === cab.name ? (
                                    <>
                                      <RefreshCw size={16} className="animate-spin text-primary-600" /> Generating ZIP...
                                    </>
                                  ) : (
                                    <>
                                      <Download size={16} /> Bulk Download
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setOpenMenuFor(null);
                                  navigate(`/fraud-dashboard?cabinet=${cab.name}`);
                                }}
                                className="w-full text-left px-4 py-3 text-sm hover:bg-violet-50 text-violet-700 inline-flex items-center gap-2"
                              >
                                <ShieldAlert size={16} /> Fraud Detection
                              </button>
                              {isAdmin && (
                                <button
                                  onClick={() => {
                                    setOpenMenuFor(null);
                                    deleteCabinet(cab.name);
                                  }}
                                  className="w-full text-left px-4 py-3 text-sm hover:bg-rose-500/10 text-rose-600 inline-flex items-center gap-2"
                                  disabled={deleting === cab.name}
                                >
                                  <Trash2 size={16} /> Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-center mt-1">
                        <Folder size={40} className="text-amber-400 fill-amber-400/20" />
                      </div>

                      <h3
                        className="text-xl font-bold text-slate-800 text-center mt-3 truncate px-1"
                        title={cab.cabinet_name}
                      >
                        {cab.cabinet_name}
                      </h3>

                      <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-center gap-4 text-slate-600">
                        <div className="inline-flex items-center gap-2 text-sm">
                          <FileText size={14} />
                          <span>{docCount} File</span>
                        </div>
                        <div className="inline-flex items-center gap-2 text-sm">
                          <Archive size={14} />
                          <span>{formatMb(storageUsed)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col flex-1 min-h-0 w-full">
              <div className="overflow-auto flex-1 min-h-0 w-full">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                    <tr className="bg-slate-50">
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Workspace</th>
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Cabinet</th>
                      {isAdmin && (
                        <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Workflow</th>
                      )}
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider leading-tight">Documents Count</th>
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider leading-tight">Pages Count</th>
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider leading-tight">Storage Used</th>
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Created At</th>
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Created By</th>
                      <th className="px-3 py-3.5 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {pagedRows.map((cab) => {
                      const live = cabinetMetrics[cab.name] || null;
                      const docCount = live ? live.document_count : Number(cab.file_count || 0);
                      const pageCount = Number(cab.page_count || 0);
                      const storageUsed = live ? live.doc_size_mb : Number(cab.storage_used || 0);
                      const workspaceObj = workspaces?.find(w => w.name === cab.workspace);
                      const workspaceName = workspaceObj ? workspaceObj.workspace_name : cab.workspace;
                      const isWf = !!(
                        cab.enable_workflow === 1 ||
                        cab.enable_workflow === true ||
                        cab.three_way_match_config?.enable_workflow === 1 ||
                        cab.three_way_match_config?.enable_workflow === true
                      );
                      return (
                        <tr
                          key={cab.name}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                          onClick={() => openCabinetDetail(cab)}
                        >
                          <td className="px-3 py-3.5 text-sm text-slate-600 font-medium">
                            <div className="max-w-[110px] truncate" title={workspaceName || ''}>
                              {workspaceName || "--"}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-sm font-semibold text-slate-800">
                            <div className="max-w-[150px] truncate" title={cab.cabinet_name || ''}>
                              {cab.cabinet_name || "--"}
                            </div>
                          </td>
                          {isAdmin && (
                            <td className="px-3 py-3.5 text-center whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleToggleWorkflow(cab)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${isWf
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100 shadow-3xs'
                                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                                  }`}
                                title={isWf ? "Workflow Enabled (Click to Disable)" : "Workflow Disabled (Click to Enable)"}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${isWf ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                {isWf ? 'Enabled' : 'Disabled'}
                              </button>
                            </td>
                          )}
                          <td className="px-3 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap">{docCount}</td>
                          <td className="px-3 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap">{pageCount}</td>
                          <td className="px-3 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap">{formatMb(storageUsed)}</td>
                          <td className="px-3 py-3.5 text-sm text-slate-600 font-medium whitespace-nowrap">
                            {cab.creation ? formatDateTime(cab.creation) : '--'}
                          </td>
                          <td className="px-3 py-3.5 text-sm text-slate-600 font-medium">
                            <div className="max-w-[110px] truncate" title={cab.owner || "System"}>
                              {cab.owner || "System"}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                              <button onClick={() => openEdit(cab)} className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-primary-600 rounded transition-colors" title="Edit"><Pencil size={14} /></button>
                              {(!cab.permissions || cab.permissions.can_bulk_download) && (
                                <button onClick={() => handleBulkDownload(cab)} disabled={downloadingCabinetId === cab.name} className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-primary-600 rounded transition-colors disabled:opacity-50" title="Bulk Download">
                                  {downloadingCabinetId === cab.name ? <RefreshCw size={14} className="animate-spin text-primary-600" /> : <Download size={14} />}
                                </button>
                              )}
                              <button onClick={() => navigate(`/fraud-dashboard?cabinet=${cab.name}`)} className="p-1.5 hover:bg-violet-50 text-slate-500 hover:text-violet-600 rounded transition-colors" title="Fraud Detection"><ShieldAlert size={14} /></button>
                              {isAdmin && (
                                <button onClick={() => openSecurity(cab)} className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-primary-600 rounded transition-colors" title="Security"><Shield size={14} /></button>
                              )}
                              {isAdmin && (
                                <button onClick={() => deleteCabinet(cab.name)} className="p-1.5 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded transition-colors" title="Delete"><Trash2 size={14} /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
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
                onClick={() => setPage((current) => Math.max(1, current - 1))}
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
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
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
      )}

      <ConfirmDialog
        open={!!deletingCabinet}
        title="Delete Cabinet?"
        message={
          deletingCabinet
            ? `Are you sure you want to delete the cabinet "${deletingCabinet.cabinet_name}"?\n\nAssociated documents: ${deletingCabinet.activeCount} active, ${deletingCabinet.trashedCount} already in Trash.\n\nDeleting this cabinet will automatically move all ${deletingCabinet.activeCount} active document(s) to Trash and keep all ${deletingCabinet.trashedCount} trashed document(s) in Trash. Documents belonging to a deleted cabinet cannot be restored later (only permanently deleted).`
            : ''
        }
        confirmLabel="Delete Cabinet"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setDeletingCabinet(null)}
        onConfirm={confirmDeleteCabinet}
      />

      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl text-sm font-bold ${toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
            }`}
        >
          <span>{toast.msg}</span>
        </div>
      )}

      {securityCabinet && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 sm:p-6 overflow-hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
            onClick={() => setSecurityCabinet(null)}
          />

          {/* Modal Card */}
          <div
            className="bg-white rounded-3xl w-full max-w-7xl shadow-2xl relative z-10 border border-slate-200 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >

            {/* Modal Header */}
            <div className="p-6 border-b border-slate-200 flex justify-between items-center bg-slate-50 rounded-t-3xl flex-shrink-0">
              <div>
                <h2 className="text-lg font-bold text-slate-800 inline-flex items-center gap-2">
                  <Shield className="text-primary-800" size={20} /> Cabinet Security Settings
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Configure user-level permissions for cabinet <strong className="text-slate-700">{securityCabinet.cabinet_name}</strong>. Default is Open Access (no restrictions).
                </p>
              </div>
              <button
                onClick={() => setSecurityCabinet(null)}
                className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg transition-colors border border-transparent"
              >
                <X size={18} />
              </button>
            </div>

            {loadingSecurity ? (
              <div className="flex flex-col items-center justify-center py-20 flex-1">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-800 mb-3" />
                <span className="text-xs text-slate-500 font-semibold">Loading cabinet security metadata...</span>
              </div>
            ) : !isAdmin ? (
              <div className="p-8 flex-1 overflow-auto max-w-2xl mx-auto w-full space-y-6">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-sm">
                  <h3 className="text-sm font-black text-slate-800 mb-6 uppercase tracking-wider flex items-center gap-2">
                    <Shield size={18} className="text-primary-800" /> My Cabinet Permissions
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      { label: 'View Documents', value: securityCabinet?.permissions?.can_view },
                      { label: 'Upload Documents', value: securityCabinet?.permissions?.can_upload },
                      { label: 'Download Documents', value: securityCabinet?.permissions?.can_download },
                      { label: 'Edit Details', value: securityCabinet?.permissions?.can_edit },
                      { label: 'Delete Documents', value: securityCabinet?.permissions?.can_delete },
                      { label: 'Upload Versions', value: securityCabinet?.permissions?.can_version_upload },
                      { label: 'Bulk Download', value: securityCabinet?.permissions?.can_bulk_download },
                      { label: 'Manage Settings', value: securityCabinet?.permissions?.can_manage_settings },
                    ].map((perm) => (
                      <div key={perm.label} className="flex items-center justify-between p-3.5 bg-white border border-slate-100 rounded-xl shadow-xs">
                        <span className="text-xs font-bold text-slate-600">{perm.label}</span>
                        <span className={`text-sm font-black ${perm.value ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {perm.value ? '✔' : '✖'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Form Controls - Add User with Role Filter */}
                <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex-shrink-0">
                  <div className="flex flex-col md:flex-row items-end gap-4 w-full max-w-4xl">
                    <div className="w-full md:w-48 shrink-0">
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-2">Role Filter</label>
                      <div className="flex rounded-lg border border-slate-300 p-0.5 bg-white h-11">
                        {['all', 'admin', 'user'].map((filterVal) => {
                          const isActive = securityRoleFilter === filterVal;
                          const labelMap = { all: 'All', admin: 'Admins', user: 'Users' };
                          return (
                            <button
                              key={filterVal}
                              type="button"
                              onClick={() => setSecurityRoleFilter(filterVal)}
                              className={`flex-1 text-center text-[11px] font-bold rounded-md transition-colors ${isActive ? 'bg-primary-800 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                              {labelMap[filterVal]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex-1 w-full">
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-2">Add Member to Matrix</label>
                      <select
                        value={selectedUserToAdd}
                        onChange={(e) => setSelectedUserToAdd(e.target.value)}
                        className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-all"
                      >
                        <option value="">Select user to add...</option>
                        <optgroup label="Admin Users">
                          {orgUsers
                            .filter((u) => !securityPermissions.some((p) => p.username === u.email))
                            .filter((u) => u.role === 'super_admin' || u.role === 'org_admin')
                            .filter((u) => securityRoleFilter === 'all' || securityRoleFilter === 'admin')
                            .map((u) => (
                              <option key={u.email} value={u.email}>{u.username || u.email} ({u.role})</option>
                            ))
                          }
                        </optgroup>
                        <optgroup label="Normal Users">
                          {orgUsers
                            .filter((u) => !securityPermissions.some((p) => p.username === u.email))
                            .filter((u) => u.role !== 'super_admin' && u.role !== 'org_admin')
                            .filter((u) => securityRoleFilter === 'all' || securityRoleFilter === 'user')
                            .map((u) => (
                              <option key={u.email} value={u.email}>{u.username || u.email} ({u.role || 'User'})</option>
                            ))
                          }
                        </optgroup>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddUserPermission}
                      className="h-11 px-6 rounded-lg bg-primary-800 text-white text-sm font-semibold hover:bg-primary-700 transition-colors shrink-0"
                    >
                      Add User
                    </button>
                  </div>
                </div>

                {/* Matrix Table / Empty State */}
                {securityPermissions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 md:py-16 flex-1 text-center px-6 overflow-y-auto">
                    <div className="w-14 h-14 bg-slate-50 border border-slate-200 rounded-full flex items-center justify-center text-slate-400 mb-4 shadow-sm">
                      <Shield size={24} />
                    </div>
                    <h4 className="text-sm font-bold text-slate-800">No Explicit Restrictions Configured</h4>
                    <p className="text-xs text-slate-500 max-w-md mt-1 leading-relaxed font-medium">
                      This cabinet is currently operating in <strong>Open Access Mode</strong>. Any user in your organization can view, upload, and edit documents. Add users to restrict authorization.
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 overflow-auto p-6">
                    <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[1200px]">
                          <thead className="bg-slate-50 border-b border-slate-200">
                            <tr>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider min-w-[280px] whitespace-nowrap">User Email</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[80px] whitespace-nowrap">View</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[80px] whitespace-nowrap">Upload</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[100px] whitespace-nowrap">Download</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[80px] whitespace-nowrap">Edit</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[80px] whitespace-nowrap">Delete</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[140px] whitespace-nowrap">Version Upload</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[140px] whitespace-nowrap">Bulk Download</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[100px] whitespace-nowrap">Settings</th>
                              <th className="px-5 py-4 text-xs font-bold text-slate-600 uppercase tracking-wider text-center min-w-[80px] whitespace-nowrap">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {securityPermissions.map((row, idx) => {
                              const userDetails = orgUsers.find((u) => u.email === row.username) || {};
                              return (
                                <tr key={row.username} className="hover:bg-slate-50/50">
                                  <td className="px-4 py-4">
                                    <div className="flex flex-col">
                                      <span className="font-semibold text-slate-800 text-xs">{row.username}</span>
                                      <span className="text-[9px] font-black text-slate-400 mt-0.5 uppercase tracking-wider">
                                        {userDetails.role || 'User'}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_view}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_view: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_upload}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_upload: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_download}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_download: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_edit}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_edit: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_delete}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_delete: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_version_upload}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_version_upload: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_bulk_download}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_bulk_download: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <input
                                      type="checkbox"
                                      checked={!!row.can_manage_settings}
                                      onChange={(e) => {
                                        const updated = [...securityPermissions];
                                        updated[idx] = { ...updated[idx], can_manage_settings: e.target.checked };
                                        setSecurityPermissions(updated);
                                      }}
                                      className="w-4 h-4 rounded text-primary-600 border-slate-300 focus:ring-primary-500 cursor-pointer"
                                    />
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveUserPermission(row.username)}
                                      className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors border border-rose-200/50"
                                      title="Remove user mapping"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Modal Footer */}
            <div className="p-6 border-t border-slate-200 flex justify-end gap-3 bg-slate-50 rounded-b-3xl flex-shrink-0">
              <button
                type="button"
                onClick={() => setSecurityCabinet(null)}
                disabled={savingSecurity}
                className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSecurity}
                disabled={savingSecurity || loadingSecurity}
                className="px-5 py-2.5 rounded-lg bg-primary-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
              >
                {savingSecurity ? 'Saving Changes...' : 'Save Permissions'}
              </button>
            </div>

          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(noticeDialog)}
        title={noticeDialog?.title || 'Notice'}
        message={noticeDialog?.message || ''}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setNoticeDialog(null)}
        onCancel={() => setNoticeDialog(null)}
      />
    </div>
  );
};

export default Cabinets;
