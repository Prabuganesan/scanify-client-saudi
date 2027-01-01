import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronRight, Edit, FolderTree, Save } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import APIbridge from '../services/APIbridge';
import Cabinets from './Cabinets';

const formatMb = (mb) => {
  const value = Number(mb || 0);
  if (value >= 1024) return `${(value / 1024).toFixed(2)} GB`;
  return `${value.toFixed(2)} MB`;
};

export default function WorkspaceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [stats, setStats] = useState({ count: 0, storage: 0 });

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    workspace_name: '',
    description: '',
    access_type: 'Private',
    status: 'Active',
    storage_limit: 1000,
  });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const ws = await APIbridge.getDoc('Scanify Workspace', id);
        const hierarchy = await APIbridge.callMethod('dashboard.getHierarchyMetrics', { workspace: id });
        const wsMetric = (Array.isArray(hierarchy?.workspaces) ? hierarchy.workspaces : []).find((w) => w.workspace === id);
        
        if (cancelled) return;
        setWorkspace({
          ...ws,
          storage_used: wsMetric ? Number(wsMetric.doc_size_mb || 0) : Number(ws.storage_used || 0),
          cabinet_count: wsMetric ? Number(wsMetric.cabinet_count || 0) : 0,
        });
        setEditForm({
          workspace_name: ws.workspace_name || '',
          description: ws.description || '',
        });
      } catch (e) {
        if (cancelled) return;
        console.error('Failed to load workspace detail', e);
        setError('Failed to load workspace. Please check your permissions and try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (id) load();
    return () => { cancelled = true; };
  }, [id]);

  const saveWorkspace = async (e) => {
    e?.preventDefault?.();
    if (!workspace) return;
    try {
      const updated = await APIbridge.updateDoc('Scanify Workspace', workspace.name, {
        workspace_name: editForm.workspace_name,
        description: editForm.description,
        access_type: editForm.access_type,
        status: editForm.status,
        storage_limit: Number(editForm.storage_limit || 0),
      });
      setWorkspace(updated);
      setIsEditOpen(false);
    } catch (err) {
      console.error('Failed to update workspace', err);
      alert('Failed to save workspace. Please check permissions and try again.');
    }
  };

  const deleteWorkspace = async () => {
    setIsDeleting(true);
  };

  const confirmDelete = async () => {
    if (!workspace) return;
    setIsDeleting(false);
    try {
      await APIbridge.callMethod('dashboard.deleteCascade', {
        doctype: 'Scanify Workspace',
        name: workspace.name
      });
      navigate('/workspaces');
    } catch (e) {
      console.error('Delete workspace failed', e);
      alert(APIbridge.getError(e));
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-106px)] w-full gap-5">
      <div className="border-b border-slate-200 pb-4 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-black text-slate-900 mt-1 flex items-center gap-2">
              <FolderTree size={26} className="text-primary-600" />
              {workspace?.workspace_name || id}
            </h1>
            <div className="flex items-center gap-2 text-sm text-slate-500 mt-1">
              <button onClick={() => navigate('/workspaces')} className="hover:text-primary-600 flex items-center gap-1.5">
                <FolderTree size={14} className="text-primary-600" />
                <span>Workspace</span>
              </button>
              <ChevronRight size={14} />
              <span className="font-semibold text-slate-700">{workspace?.workspace_name || id}</span>
            </div>
          </div>
        </div>
      </div>

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">
          Loading workspace...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          {error}
        </div>
      )}

      {!loading && !error && workspace && (
        <div className="flex flex-col flex-1 min-h-0 gap-4 w-full">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full flex-shrink-0">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Cabinets</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{stats.count || workspace?.cabinet_count || 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Storage Used</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{formatMb(stats.storage || workspace?.storage_used)}</p>
            </div>
          </div>

          <div className="flex-1 min-h-0 w-full flex flex-col">
            <Cabinets hideHeader={true} onCabinetsUpdate={setStats} workspaceId={id} />
          </div>
        </div>
      )}

      <AnimatePresence>
        {isEditOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditOpen(false)}
             className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
             className="bg-white rounded-3xl w-full max-w-lg p-8 shadow-2xl relative z-10"
            >
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Edit Workspace</h2>
              <p className="text-slate-500 text-sm mb-6">Update basic workspace configuration.</p>

              <form onSubmit={saveWorkspace} className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Workspace Name</label>
                  <input
                    type="text"
                    value={editForm.workspace_name}
                    onChange={(e) => setEditForm((s) => ({ ...s, workspace_name: e.target.value }))}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Description</label>
                  <textarea
                    value={editForm.description}
                    onChange={(e) => setEditForm((s) => ({ ...s, description: e.target.value }))}
                    rows={3}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditOpen(false)}
                   className="flex-1 px-4 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                   className="flex-3 px-8 py-3 bg-primary-600 text-white rounded-xl font-bold"
                  >
                    Save
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isDeleting && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-8 shadow-2xl relative">
            <h2 className="text-xl font-bold text-slate-900 mb-2">Confirm Delete</h2>
            <p className="text-slate-500 text-sm mb-6">Are you sure you want to delete this workspace and ALL its cabinets and documents? This cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => setIsDeleting(false)} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold">Cancel</button>
              <button onClick={confirmDelete} className="flex-1 py-3 bg-rose-600 text-white rounded-xl font-bold">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
