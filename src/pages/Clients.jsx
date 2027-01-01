import { useState } from 'react';
import { Plus, Users, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
const DEFAULT_CLIENTS = [
  { id: 'CLT-001', name: 'J.K. Fenner (India) Limited', status: 'Active', users: 12, workspaces: 4, storage_used: 3, storage_limit: 15, created: '2026-01-15' },
  { id: 'CLT-002', name: 'Acme Corp', status: 'Active', users: 5, workspaces: 2, storage_used: 1, storage_limit: 10, created: '2026-03-22' }
];

export default function Clients() {
  const [clients, setClients] = useState(DEFAULT_CLIENTS);
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ name: '', storage_limit: 10 });

  const handleCreate = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setClients(prev => [...prev, {
      id: `CLT-00${prev.length + 1}`,
      name: form.name,
      status: 'Active',
      users: 0,
      workspaces: 0,
      storage_used: 0,
      storage_limit: Number(form.storage_limit),
      created: new Date().toISOString().slice(0, 10),
    }]);
    setForm({ name: '', storage_limit: 10 });
    setShowCreate(false);
  };

  const filtered = clients.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-8 w-full">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Client Environments</h1>
          <p className="text-slate-500 mt-1">Manage multi-tenant client environments with isolated data.</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus size={16} /> Add Client
        </button>
      </div>

      {/* Search */}
      <div className="relative w-72">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search clients..." className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary-500/20" />
      </div>

      {/* Client Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 w-full">
        {filtered.map(client => {
          const storagePct = Math.round((client.storage_used / client.storage_limit) * 100);
          return (
            <div key={client.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-shadow">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gradient-to-br from-primary-500 to-indigo-600 rounded-xl flex items-center justify-center text-white font-bold text-lg">
                    {(client.name || '??').substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">{client.name}</h3>
                    <p className="text-xs text-slate-400 font-mono">{client.id}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${client.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  <span className="text-[10px] font-bold uppercase text-slate-400">{client.status}</span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="text-center p-2 bg-slate-50 rounded-xl">
                  <p className="text-lg font-bold text-slate-800">{client.users}</p>
                  <p className="text-[10px] text-slate-400 font-medium">Users</p>
                </div>
                <div className="text-center p-2 bg-slate-50 rounded-xl">
                  <p className="text-lg font-bold text-slate-800">{client.workspaces}</p>
                  <p className="text-[10px] text-slate-400 font-medium">Workspaces</p>
                </div>
                <div className="text-center p-2 bg-slate-50 rounded-xl">
                  <p className="text-lg font-bold text-slate-800">{client.storage_used}GB</p>
                  <p className="text-[10px] text-slate-400 font-medium">Used</p>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Storage</span>
                  <span className="font-bold text-slate-700">{storagePct}%</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${storagePct > 80 ? 'bg-rose-500' : 'bg-primary-500'}`} style={{ width: `${storagePct}%` }} />
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-50 flex justify-between items-center">
                <span className="text-xs text-slate-400">Since {client.created}</span>
                <button className="text-primary-600 text-xs font-bold hover:underline">Manage →</button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Modal */}
      <AnimatePresence>
        {showCreate && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowCreate(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-white rounded-3xl w-full max-w-md p-8 shadow-2xl relative z-10">
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Add Client</h2>
              <p className="text-slate-500 text-sm mb-6">Create a new isolated client environment.</p>
              <form onSubmit={handleCreate} className="space-y-5">
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Client Name</label>
                  <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Acme Corporation" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 transition-all" autoFocus />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Storage Limit (GB)</label>
                  <input type="number" value={form.storage_limit} onChange={e => setForm(p => ({ ...p, storage_limit: e.target.value }))} min={1} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 transition-all" />
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowCreate(false)} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-200 transition-colors">Cancel</button>
                  <button type="submit" className="flex-1 py-3 bg-primary-600 text-white rounded-xl font-bold text-sm hover:bg-primary-700 transition-colors">Create Client</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
