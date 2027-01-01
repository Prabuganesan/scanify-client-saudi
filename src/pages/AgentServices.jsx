import { useEffect, useState, useCallback } from 'react';
import { Activity, AlertCircle, Bot, CheckCircle2, Edit, Pencil, Plus, RefreshCw, Save, Trash2, Wifi, WifiOff, X, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';

// ─── Form modal ───────────────────────────────────────────────────────────────
function ServiceModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState({
    serviceName: initial?.service_name || '',
    agentId: initial?.agent_id || '',
    description: initial?.description || '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [agents, setAgents] = useState([]);
  const [loadingAgents, setLoadingAgents] = useState(true);

  useEffect(() => {
    APIbridge.client.get('/org/ai-agents')
      .then(res => setAgents(Array.isArray(res.data) ? res.data : []))
      .catch(() => setAgents([]))
      .finally(() => setLoadingAgents(false));
  }, []);

  const field = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.serviceName.trim()) { setErr('Service name is required'); return; }
    if (!form.agentId.trim()) { setErr('Scanify Agent ID is required'); return; }
    setSaving(true);
    setErr('');
    try {
      await onSave(form);
      onClose();
    } catch (ex) {
      setErr(APIbridge.getError ? APIbridge.getError(ex) : (ex?.response?.data?.message || 'Save failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ duration: 0.2 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 bg-slate-50/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-200">
              <Zap size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800 tracking-tight">{initial ? 'Edit AI Service' : 'Add AI Service'}</h2>
              <p className="text-xs text-slate-600">Configure a Scanify agent for your org</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/50 text-slate-500 hover:text-slate-600 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-black text-slate-600 uppercase tracking-widest">Service Name *</label>
            <input
              value={form.serviceName}
              onChange={e => field('serviceName')(e.target.value)}
              placeholder="e.g. Invoice Processor"
            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 outline-none focus:border-primary-400 focus:ring-4 focus:ring-primary-400/20 transition-all font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-black text-slate-600 uppercase tracking-widest">Scanify Agent *</label>
            {loadingAgents ? (
              <div className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-600 flex items-center gap-2">
                <RefreshCw size={16} className="animate-spin" /> Loading agents...
              </div>
            ) : (
              <select
                value={form.agentId}
                onChange={e => field('agentId')(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-mono text-slate-800 outline-none focus:border-primary-400 focus:ring-4 focus:ring-primary-400/20 transition-all appearance-none"
              >
                <option value="">-- Select an AI Agent --</option>
                {agents.map(a => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-black text-slate-600 uppercase tracking-widest">Description</label>
            <textarea
              value={form.description}
              onChange={e => field('description')(e.target.value)}
              placeholder="Optional: describe what this agent does"
              rows={2}
            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 outline-none focus:border-primary-400 focus:ring-4 focus:ring-primary-400/20 transition-all resize-none font-medium"
            />
          </div>

          {err && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-rose-500/10 border border-rose-400/20 rounded-xl px-4 py-3 flex items-center gap-3">
              <AlertCircle size={16} className="text-rose-600 flex-shrink-0" />
              <p className="text-sm font-medium text-rose-800">{err}</p>
            </motion.div>
          )}

          <div className="flex gap-3 pt-2 mt-6">
            <button type="button" onClick={onClose}
              className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-primary-400 text-slate-800 text-sm font-bold shadow-lg shadow-primary-500/20 hover:bg-primary-300 transition-all hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0">
              {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
              {saving ? 'Saving…' : 'Save Service'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ─── Connectivity panel ───────────────────────────────────────────────────────
function ConnectivityPanel({ engineConfig }) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);

  const runTest = async () => {
    setTesting(true);
    setResult(null);
    try {
      const res = await APIbridge.client.post('/org/ai-connectivity-test', {});
      setResult(res.data);
    } catch (ex) {
      setResult({ success: false, message: APIbridge.getError ? APIbridge.getError(ex) : 'Test failed' });
    } finally {
      setTesting(false);
    }
  };

  const hasUrl = engineConfig?.has_url;
  const hasKey = engineConfig?.has_key;

  return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 relative overflow-hidden group">
      {/* Decorative gradient blur */}
      <div className="absolute -right-20 -top-20 w-40 h-40 bg-primary-400/10 rounded-full blur-3xl group-hover:bg-primary-400/20 transition-all"></div>
      
      <div className="flex items-center gap-4 relative z-10">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary-400 to-accent-app flex items-center justify-center shadow-lg shadow-primary-500/20">
          <Activity size={20} className="text-white" />
        </div>
        <div>
          <h3 className="text-base font-black text-slate-800 tracking-tight">AI Engine Connection</h3>
          <div className="flex items-center gap-3 mt-1">
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${hasUrl ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]' : 'bg-slate-500'}`} />
              <span className="text-xs font-semibold text-slate-600">{hasUrl ? 'URL Configured' : 'No URL'}</span>
            </div>
            <div className="w-1 h-1 rounded-full bg-slate-500"></div>
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${hasKey ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]' : 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]'}`} />
              <span className="text-xs font-semibold text-slate-600">{hasKey ? 'API Key Active' : 'Missing Key'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 relative z-10 w-full md:w-auto">
        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${result.success ? 'bg-emerald-500/10 border-emerald-400/20 text-emerald-900' : 'bg-rose-500/10 border-rose-400/20 text-rose-800'}`}
            >
              {result.success ? <CheckCircle2 size={14} /> : <WifiOff size={14} />}
              <span className="text-xs font-bold">{result.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          onClick={runTest}
          disabled={testing || !hasUrl}
          className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${!hasUrl
            ? 'bg-slate-50 text-slate-500 cursor-not-allowed'
            : 'bg-slate-50 border border-slate-200 text-slate-700 hover:border-primary-400/40 hover:text-slate-800 hover:bg-primary-400/10 hover:shadow-lg hover:shadow-primary-500/10'
            }`}
        >
          {testing ? <><RefreshCw size={14} className="animate-spin" /> Ping...</> : <><Wifi size={14} /> Ping Engine</>}
        </button>
      </div>
    </div>
  );
}

// ─── Service card ─────────────────────────────────────────────────────────────
function ServiceCard({ svc, idx, onEdit, onDelete }) {
  const [deleting, setDeleting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleDelete = async () => {
    setShowConfirm(false);
    setDeleting(true);
    try { await onDelete(svc.id); }
    catch (ex) { alert(APIbridge.getError ? APIbridge.getError(ex) : 'Delete failed'); }
    finally { setDeleting(false); }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: idx * 0.05, duration: 0.3 }}
      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-xl hover:shadow-black/20 hover:-translate-y-1 hover:border-primary-400/40 transition-all duration-300 group relative flex flex-col h-full"
    >
      <div className="flex items-start justify-between mb-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-600 flex items-center justify-center border border-slate-200 group-hover:bg-primary-400/10 group-hover:text-slate-700 group-hover:border-primary-400/30 transition-colors">
          <Bot size={22} />
        </div>
        <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={() => onEdit(svc)} className="p-2 rounded-lg bg-slate-50 text-slate-600 hover:bg-primary-400/10 hover:text-slate-700 transition-colors">
            <Pencil size={14} />
          </button>
          <button onClick={() => setShowConfirm(true)} disabled={deleting} className="p-2 rounded-lg bg-slate-50 text-slate-600 hover:bg-rose-500/10 hover:text-rose-600 transition-colors disabled:opacity-50">
            {deleting ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
          </button>
        </div>
      </div>

      <div className="flex-grow space-y-2 mb-6">
        <h3 className="text-lg font-black text-slate-800 tracking-tight group-hover:text-slate-800 transition-colors line-clamp-1">{svc.service_name}</h3>
        {svc.description ? (
          <p className="text-sm text-slate-600 font-medium leading-relaxed line-clamp-2">{svc.description}</p>
        ) : (
          <p className="text-sm text-slate-500 italic">No description provided</p>
        )}
      </div>

      <div className="mt-auto pt-4 border-t border-slate-200">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-primary-400/10 flex items-center justify-center flex-shrink-0">
            <Zap size={10} className="text-slate-700" />
          </div>
          <div className="overflow-hidden">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-0.5">Scanify Agent</p>
            <p className="text-xs font-mono text-slate-800 truncate font-semibold bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200 inline-block max-w-full" title={svc.agent_id}>
              {svc.agent_id || '—'}
            </p>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={showConfirm}
        title="Delete AI Service?"
        message={`Are you sure you want to delete the AI Service "${svc.service_name}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setShowConfirm(false)}
        onConfirm={handleDelete}
      />
    </motion.div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function AgentServices() {
  const [services, setServices] = useState([]);
  const [engineConfig, setEngineConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | { mode: 'create' | 'edit', data? }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [svcRes, cfgRes] = await Promise.all([
        APIbridge.client.get('/org/ai-services'),
        APIbridge.client.get('/org/ai-engine-config'),
      ]);
      setServices(svcRes.data?.services || []);
      setEngineConfig(cfgRes.data);
    } catch (e) {
      console.error('Failed to load AI services', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (form) => {
    const res = await APIbridge.client.post('/org/ai-services', form);
    setServices(p => [res.data, ...p]);
  };

  const handleEdit = async (form) => {
    const id = modal.data.id;
    const res = await APIbridge.client.put(`/org/ai-services/${id}`, form);
    setServices(p => p.map(s => s.id === id ? res.data : s));
  };

  const handleDelete = async (id) => {
    await APIbridge.client.delete(`/org/ai-services/${id}`);
    setServices(p => p.filter(s => s.id !== id));
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="relative">
          <div className="w-12 h-12 rounded-full border-4 border-slate-200"></div>
          <div className="w-12 h-12 rounded-full border-4 border-slate-800 border-t-transparent animate-spin absolute inset-0"></div>
        </div>
        <span className="text-sm text-slate-600 font-bold uppercase tracking-widest">Loading AI services...</span>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 w-full pb-12">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 bg-gradient-to-r from-slate-50 to-slate-100 border border-slate-200 shadow-sm text-slate-800 p-8 rounded-3xl text-slate-800 shadow-xl shadow-black/20 relative overflow-hidden">
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary-400/20 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-whiteccent-app/20 rounded-full blur-3xl translate-y-1/3 -translate-x-1/4"></div>
        
        <div className="relative z-10 max-w-xl">
          <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-slate-100 backdrop-blur-sm border border-slate-200">
              <Bot size={24} className="text-slate-800" />
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-slate-700">Administration</span>
          </div>
          <h1 className="text-3xl font-black mb-2 tracking-tight">AI Agent Services</h1>
          <p className="text-slate-700/80 text-sm font-medium leading-relaxed">
            Manage your fleet of AI agents. Each service acts as a specialized assistant powered by a native Scanify Agent flow.
          </p>
        </div>
        
        <div className="flex items-center gap-3 relative z-10 shrink-0">
          <button
            onClick={load}
            className="p-3 rounded-xl bg-slate-50 hover:bg-primary-400/10 border border-slate-200 text-slate-800 transition-all backdrop-blur-sm"
            title="Refresh"
          >
            <RefreshCw size={18} />
          </button>
          <button
            onClick={() => setModal({ mode: 'create' })}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-primary-400 text-slate-800 text-sm font-black uppercase tracking-widest hover:bg-primary-300 hover:scale-105 transition-all shadow-lg shadow-primary-500/20"
          >
            <Plus size={16} /> Add Service
          </button>
        </div>
      </div>

      {/* ── Connectivity Bar ── */}
      <ConnectivityPanel engineConfig={engineConfig} />

      {/* ── Services Grid ── */}
      <div>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-black text-slate-800 tracking-tight">Active Services</h2>
          <span className="bg-slate-50 text-slate-600 text-xs font-bold px-3 py-1 rounded-full border border-slate-200">{services.length} Total</span>
        </div>
        
        {services.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 border-dashed p-16 text-center shadow-sm">
            <div className="w-20 h-20 rounded-3xl bg-primary-400/10 flex items-center justify-center mx-auto mb-6">
              <Bot size={36} className="text-slate-700" />
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-2">No AI services configured</h3>
            <p className="text-slate-600 font-medium mb-8 max-w-sm mx-auto">Get started by adding your first specialized agent service to handle automated tasks.</p>
            <button
              onClick={() => setModal({ mode: 'create' })}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary-400 text-slate-800 text-sm font-black uppercase tracking-widest shadow-lg shadow-primary-500/20 transition-all hover:bg-primary-300 hover:-translate-y-0.5"
            >
              <Plus size={16} /> Add First Service
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            <AnimatePresence mode="popLayout">
              {services.map((svc, i) => (
                <ServiceCard
                  key={svc.id}
                  svc={svc}
                  idx={i}
                  onEdit={(s) => setModal({ mode: 'edit', data: s })}
                  onDelete={handleDelete}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* ── Modal ── */}
      <AnimatePresence>
        {modal && (
          <ServiceModal
            initial={modal.mode === 'edit' ? modal.data : null}
            onSave={modal.mode === 'create' ? handleCreate : handleEdit}
            onClose={() => setModal(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
