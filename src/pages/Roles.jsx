import { useState } from 'react';
import { Check, Edit2, Plus, Search, Shield, Trash2, User, Users, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ConfirmDialog from '../components/common/ConfirmDialog';
const DEFAULT_ROLES = [
  { id: 'ROLE-001', name: 'Administrator', users: 2, permissions: { upload: true, view: true, edit: true, delete: true, approve: true, qc: true, export: true, admin: true } },
  { id: 'ROLE-002', name: 'Standard User', users: 5, permissions: { upload: true, view: true, edit: true, delete: false, approve: false, qc: false, export: true, admin: false } }
];

const PERMISSIONS = ['upload', 'view', 'edit', 'delete', 'approve', 'qc', 'export', 'admin'];

export default function Roles() {
  const [roles, setRoles] = useState(DEFAULT_ROLES);
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState('');
  const [newRole, setNewRole] = useState({ name: '', permissions: {} });
  const [deletingRole, setDeletingRole] = useState(null);

  const filtered = roles.filter(r => r.name.toLowerCase().includes(search.toLowerCase()));

  const handleCreate = (e) => {
    e.preventDefault();
    if (!newRole.name.trim()) return;
    setRoles(prev => [...prev, { id: `ROLE-00${prev.length + 1}`, name: newRole.name, users: 0, permissions: newRole.permissions }]);
    setNewRole({ name: '', permissions: {} });
    setShowCreate(false);
  };

  const handleDeleteRole = () => {
    if (!deletingRole) return;
    setRoles(prev => prev.filter(r => r.id !== deletingRole.id));
    setDeletingRole(null);
  };

  return (
    <div className="space-y-8 w-full">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Role Management</h1>
          <p className="text-slate-500 mt-1">Define roles and control access permissions across Scanify.</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus size={16} /> Create Role
        </button>
      </div>

      {/* Search */}
      <div className="relative w-72">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search roles..." className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary-500/20" />
      </div>

      {/* Role Cards */}
      <div className="space-y-4">
        {filtered.map(role => (
          <div key={role.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <div className="flex flex-col md:flex-row justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-primary-50 rounded-xl flex items-center justify-center">
                  <Shield size={22} className="text-primary-600" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">{role.name}</h3>
                  <p className="text-sm text-slate-400 flex items-center gap-1 mt-0.5">
                    <Users size={13} /> {role.users} assigned users
                  </p>
                </div>
              </div>
              <div className="flex gap-2 items-start">
                <button className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"><Edit2 size={15} /></button>
                <button onClick={() => setDeletingRole(role)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"><Trash2 size={15} /></button>
              </div>
            </div>

            {/* Permission Grid */}
            <div className="mt-5 grid grid-cols-4 md:grid-cols-8 gap-2">
              {PERMISSIONS.map(perm => {
                const granted = role.permissions[perm];
                return (
                  <div key={perm} className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border text-center ${granted ? 'bg-emerald-50 border-emerald-100' : 'bg-slate-50 border-slate-100'}`}>
                    {granted
                      ? <Check size={14} className="text-emerald-600" />
                      : <X size={14} className="text-slate-300" />}
                    <span className={`text-[9px] font-bold uppercase tracking-wide ${granted ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {perm}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Create Modal */}
      <AnimatePresence>
        {showCreate && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowCreate(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-white rounded-3xl w-full max-w-md p-8 shadow-2xl relative z-10">
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Create Role</h2>
              <p className="text-slate-500 text-sm mb-6">Define a new access role for Scanify users.</p>
              <form onSubmit={handleCreate} className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Role Name</label>
                  <input value={newRole.name} onChange={e => setNewRole(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Scanify Reviewer" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 focus:bg-white transition-all" autoFocus />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 block">Permissions</label>
                  <div className="grid grid-cols-4 gap-2 w-full">
                    {PERMISSIONS.map(perm => (
                      <button type="button" key={perm} onClick={() => setNewRole(p => ({ ...p, permissions: { ...p.permissions, [perm]: !p.permissions[perm] } }))} className={`p-2 rounded-xl border text-[10px] font-bold uppercase transition-all ${newRole.permissions[perm] ? 'bg-primary-600 text-white border-primary-600' : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-primary-300'}`}>
                        {perm}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowCreate(false)} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-200 transition-colors">Cancel</button>
                  <button type="submit" className="flex-1 py-3 bg-primary-600 text-white rounded-xl font-bold text-sm hover:bg-primary-700 transition-colors">Create Role</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={!!deletingRole}
        title="Delete Role?"
        message={`Are you sure you want to delete the role "${deletingRole?.name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setDeletingRole(null)}
        onConfirm={handleDeleteRole}
      />
    </div>
  );
}
