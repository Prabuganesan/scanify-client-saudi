import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  Shield,
  Pencil,
  Trash2,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Folder,
  X,
  Plus,
  Save,
  Loader2,
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { formatDateTime } from '../utils/dateUtils';

const PAGE_SIZE = 10;

const PERM_COLUMNS = [
  { key: 'can_view', label: 'View' },
  { key: 'can_upload', label: 'Upload' },
  { key: 'can_download', label: 'Download' },
  { key: 'can_edit', label: 'Edit' },
  { key: 'can_delete', label: 'Delete' },
  { key: 'can_version_upload', label: 'Version Upload' },
  { key: 'can_bulk_download', label: 'Bulk Download' },
  { key: 'can_manage_settings', label: 'Settings' },
];

const CabinetsList = () => {
  const navigate = useNavigate();
  const [cabinets, setCabinets] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [workspaceFilter, setWorkspaceFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [page, setPage] = useState(1);

  const [deletingCabinet, setDeletingCabinet] = useState(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [securityCabinet, setSecurityCabinet] = useState(null);
  const [orgUsers, setOrgUsers] = useState([]);
  const [securityPermissions, setSecurityPermissions] = useState([]);
  const [selectedUserToAdd, setSelectedUserToAdd] = useState('');
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cabList, wsList] = await Promise.all([
        APIbridge.getList('Scanify Cabinet'),
        APIbridge.getList('Scanify Workspace'),
      ]);
      setCabinets(Array.isArray(cabList) ? cabList : []);
      setWorkspaces(Array.isArray(wsList) ? wsList : []);
    } catch (err) {
      console.error('Failed to load cabinets list:', err);
      setCabinets([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const workspaceMap = useMemo(() => {
    const map = {};
    workspaces.forEach((ws) => {
      const id = ws.id ?? ws.name;
      if (id !== undefined && id !== null) {
        map[String(id)] = ws.workspace_name || ws.name || String(id);
      }
    });
    return map;
  }, [workspaces]);

  const enrichedCabinets = useMemo(() => {
    return cabinets.map((cab) => ({
      ...cab,
      resolvedWorkspace:
        cab.workspace_name ||
        workspaceMap[String(cab.workspace_id || cab.workspace || '')] ||
        String(cab.workspace || '-'),
    }));
  }, [cabinets, workspaceMap]);

  const filteredCabinets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedCabinets.filter((cab) => {
      if (workspaceFilter && cab.resolvedWorkspace !== workspaceFilter) return false;
      if (!q) return true;
      return (
        String(cab.cabinet_name || '').toLowerCase().includes(q) ||
        String(cab.resolvedWorkspace || '').toLowerCase().includes(q) ||
        String(cab.owner || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedCabinets, search, workspaceFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, workspaceFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCabinets.length / PAGE_SIZE));
  const pagedCabinets = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredCabinets.slice(start, start + PAGE_SIZE);
  }, [filteredCabinets, page]);

  const allSelected =
    pagedCabinets.length > 0 && pagedCabinets.every((c) => selectedIds.includes(c.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      const pagedIds = new Set(pagedCabinets.map((c) => c.id));
      setSelectedIds((prev) => prev.filter((id) => !pagedIds.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...pagedCabinets.map((c) => c.id)]);
      setSelectedIds([...merged]);
    }
  };

  const toggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const confirmDelete = async () => {
    if (deleting) return;
    if (confirmBulkDelete && selectedIds.length > 0) {
      setDeleting(true);
      try {
        await Promise.all(selectedIds.map((id) => APIbridge.deleteDoc('Scanify Cabinet', id)));
        const deletedSet = new Set(selectedIds);
        setCabinets((prev) => prev.filter((c) => !deletedSet.has(c.id)));
        setSelectedIds([]);
        setConfirmBulkDelete(false);
      } catch (err) {
        alert(APIbridge.getError(err) || 'Failed to delete selected cabinets');
      } finally {
        setDeleting(false);
      }
      return;
    }
    if (!deletingCabinet) return;
    setDeleting(true);
    try {
      await APIbridge.deleteDoc('Scanify Cabinet', deletingCabinet.id);
      setCabinets((prev) => prev.filter((c) => c.id !== deletingCabinet.id));
      setSelectedIds((prev) => prev.filter((id) => id !== deletingCabinet.id));
      setDeletingCabinet(null);
    } catch (err) {
      alert(APIbridge.getError(err) || 'Failed to delete cabinet');
    } finally {
      setDeleting(false);
    }
  };

  const openSecurity = async (cab) => {
    setSecurityCabinet(cab);
    setLoadingSecurity(true);
    setSelectedUserToAdd('');
    try {
      const [users, perms] = await Promise.all([
        APIbridge.getOrgUsers().catch(() => []),
        APIbridge.getCabinetPermissions(cab.id).catch(() => []),
      ]);
      setOrgUsers(Array.isArray(users) ? users : []);
      setSecurityPermissions(Array.isArray(perms) ? perms : []);
    } catch (err) {
      console.error('Failed to load cabinet security:', err);
    } finally {
      setLoadingSecurity(false);
    }
  };

  const handleAddUserPermission = () => {
    if (!selectedUserToAdd || !securityCabinet) return;
    if (securityPermissions.some((p) => p.username === selectedUserToAdd)) return;
    setSecurityPermissions((prev) => [
      ...prev,
      {
        cabinet_id: securityCabinet.id,
        username: selectedUserToAdd,
        can_view: true,
        can_upload: true,
        can_download: true,
        can_edit: true,
        can_delete: true,
        can_version_upload: true,
        can_bulk_download: true,
        can_manage_settings: true,
      },
    ]);
    setSelectedUserToAdd('');
  };

  const handleSaveSecurity = async () => {
    if (!securityCabinet || savingSecurity) return;
    setSavingSecurity(true);
    try {
      await APIbridge.saveCabinetPermissions(securityCabinet.id, securityPermissions);
      const anyVersionUpload = securityPermissions.some((p) => Boolean(p.can_version_upload));
      if (anyVersionUpload !== Boolean(securityCabinet.versioning_enabled)) {
        await APIbridge.updateDoc('Scanify Cabinet', securityCabinet.id, {
          versioning_enabled: anyVersionUpload,
        });
        setCabinets((prev) =>
          prev.map((c) =>
            c.id === securityCabinet.id ? { ...c, versioning_enabled: anyVersionUpload ? 1 : 0 } : c
          )
        );
      }
      setSecurityCabinet(null);
    } catch (err) {
      alert(APIbridge.getError(err) || 'Failed to save security settings');
    } finally {
      setSavingSecurity(false);
    }
  };

  const workspaceOptions = useMemo(() => {
    return [...new Set(enrichedCabinets.map((c) => c.resolvedWorkspace).filter(Boolean))];
  }, [enrichedCabinets]);

  const startResult = filteredCabinets.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endResult = Math.min(page * PAGE_SIZE, filteredCabinets.length);

  return (
    <div className="flex flex-col w-full gap-3 h-[calc(100vh-92px)]">
      {/* Fixed Header & Breadcrumb */}
      <div className="border-b border-slate-200/80 pb-2.5 flex-shrink-0 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">Cabinets</h1>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
            <button
              type="button"
              onClick={() => navigate('/admin-console')}
              className="hover:text-indigo-600 font-medium transition-colors"
            >
              Admin Console
            </button>
            <ChevronRight size={13} className="text-slate-400" />
            <span className="font-semibold text-slate-700">Cabinets</span>
          </div>
        </div>
      </div>

      {/* Fixed Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 w-full flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
            {filteredCabinets.length} {filteredCabinets.length === 1 ? 'Cabinet' : 'Cabinets'}
          </span>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmBulkDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
            >
              <Trash2 size={13} />
              <span>Delete Selected ({selectedIds.length})</span>
            </button>
          )}
          {workspaceFilter && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-700">
              <span>Workspace: {workspaceFilter}</span>
              <button
                type="button"
                onClick={() => setWorkspaceFilter('')}
                className="hover:text-indigo-900"
              >
                <X size={13} />
              </button>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cabinets..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                showFilters || workspaceFilter
                  ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal size={14} />
              <span>Filters</span>
            </button>

            {showFilters && (
              <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-3.5 z-20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Filter by Workspace
                  </span>
                  {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmBulkDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
            >
              <Trash2 size={13} />
              <span>Delete Selected ({selectedIds.length})</span>
            </button>
          )}
          {workspaceFilter && (
                    <button
                      type="button"
                      onClick={() => setWorkspaceFilter('')}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <select
                  value={workspaceFilter}
                  onChange={(e) => {
                    setWorkspaceFilter(e.target.value);
                    setShowFilters(false);
                  }}
                  className="w-full text-sm border border-slate-200 rounded-lg px-2.5 py-2 bg-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">All Workspaces</option>
                  {workspaceOptions.map((ws) => (
                    <option key={ws} value={ws}>
                      {ws}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Table Card with Sticky Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col flex-1 min-h-0 w-full">
        <div className="overflow-auto flex-1 min-h-0 w-full">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
              <tr className="bg-slate-50 text-xs font-bold text-slate-600 uppercase tracking-wider">
                <th className="py-3.5 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </th>
                <th className="py-3.5 px-4">Workspace</th>
                <th className="py-3.5 px-4">Cabinet</th>
                <th className="py-3.5 px-4">Documents Count</th>
                <th className="py-3.5 px-4">Created At</th>
                <th className="py-3.5 px-4">Created By</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 size={16} className="animate-spin" />
                      <span>Loading cabinets...</span>
                    </div>
                  </td>
                </tr>
              ) : pagedCabinets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No cabinets found.
                  </td>
                </tr>
              ) : (
                pagedCabinets.map((cab) => (
                  <tr key={cab.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(cab.id)}
                        onChange={() => toggleRow(cab.id)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                        {cab.resolvedWorkspace}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() => navigate(`/cabinets/${cab.id}`)}
                        className="inline-flex items-center gap-2.5 hover:text-indigo-600 transition-colors text-left"
                      >
                        <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                          <Folder size={14} />
                        </span>
                        <span>{cab.cabinet_name}</span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700">{cab.file_count ?? 0}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 text-xs">
                      {cab.creation ? formatDateTime(cab.creation) : '-'}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{cab.owner || '-'}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5 text-slate-500">
                        <button
                          type="button"
                          title="Security & Permissions"
                          onClick={() => openSecurity(cab)}
                          className="p-1.5 rounded-lg hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                        >
                          <Shield size={15} />
                        </button>
                        <button
                          type="button"
                          title="Edit Cabinet"
                          onClick={() => navigate(`/cabinets/${cab.id}`)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 hover:text-blue-600 transition-colors"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          title="Delete Cabinet"
                          onClick={() => setDeletingCabinet(cab)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fixed Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 flex-shrink-0 pt-1">
        <span>
          Showing {startResult}-{endResult} of {filteredCabinets.length} Results
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(1)}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronsLeft size={14} />
          </button>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="px-2 font-medium text-slate-700">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage(totalPages)}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronsRight size={14} />
          </button>
        </div>
      </div>

      {/* Security & Permissions Modal */}
      {securityCabinet && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] min-h-[420px]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Shield size={18} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {securityCabinet.cabinet_name} — Security
                  </h2>
                  <p className="text-xs text-slate-500">
                    Manage user access and permissions for this cabinet
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSecurityCabinet(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedUserToAdd}
                  onChange={(e) => setSelectedUserToAdd(e.target.value)}
                  className="flex-1 min-w-[200px] text-sm border border-slate-200 rounded-xl px-3 py-2 bg-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Select user to grant access...</option>
                  {orgUsers
                    .filter((u) => !securityPermissions.some((p) => p.username === u.email))
                    .map((u) => (
                      <option key={u.id || u.email} value={u.email}>
                        {u.full_name ? `${u.full_name} (${u.email})` : u.email}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddUserPermission}
                  disabled={!selectedUserToAdd}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-40"
                >
                  <Plus size={15} />
                  <span>Add User</span>
                </button>
              </div>

              {loadingSecurity ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 size={16} className="animate-spin" />
                  <span>Loading permissions...</span>
                </div>
              ) : securityPermissions.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No user-specific permissions configured for this cabinet.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase">
                        <th className="py-2.5 px-3">User</th>
                        {PERM_COLUMNS.map((col) => (
                          <th key={col.key} className="py-2.5 px-2 text-center">
                            {col.label}
                          </th>
                        ))}
                        <th className="py-2.5 px-2 text-center">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {securityPermissions.map((row, idx) => (
                        <tr key={row.username} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-medium text-slate-800">
                            {row.username}
                          </td>
                          {PERM_COLUMNS.map((col) => (
                            <td key={col.key} className="py-2.5 px-2 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(row[col.key])}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setSecurityPermissions((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, [col.key]: checked } : item
                                    )
                                  );
                                }}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                            </td>
                          ))}
                          <td className="py-2.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setSecurityPermissions((prev) =>
                                  prev.filter((p) => p.username !== row.username)
                                )
                              }
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSecurityCabinet(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSecurity}
                disabled={savingSecurity}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                <Save size={15} />
                <span>{savingSecurity ? 'Saving...' : 'Save Permissions'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingCabinet) || confirmBulkDelete}
        title={confirmBulkDelete ? 'Delete Selected Cabinets' : 'Delete Cabinet'}
        message={
          confirmBulkDelete
            ? `Are you sure you want to delete ${selectedIds.length} selected cabinet(s)? This action cannot be undone.`
            : `Are you sure you want to delete "${deletingCabinet?.cabinet_name}"? This action cannot be undone.`
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        tone="danger"
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) {
            setDeletingCabinet(null);
            setConfirmBulkDelete(false);
          }
        }}
      />
    </div>
  );
};

export default CabinetsList;
