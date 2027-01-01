import { useEffect, useState } from 'react';
import { AlertCircle, Bot, CheckCircle2, Edit, Info, MessageSquare, Plus, RefreshCw, Save, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';

export default function ChatbotConfig() {
  const [chatbots, setChatbots]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [selectedId, setSelectedId] = useState(null); // 'new' or chatbot.id
  const [form, setForm]             = useState({});
  const [saving, setSaving]         = useState(false);
  const [savedKey, setSavedKey]     = useState(null);
  const [newPrompt, setNewPrompt]   = useState('');
  const [agents, setAgents]         = useState([]);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [deletingBotId, setDeletingBotId] = useState(null);

  const load = async () => {
    setLoading(true);
    setLoadingAgents(true);
    try {
      const [configRes, agentsRes] = await Promise.all([
        APIbridge.client.get('/org/chatbot-config'),
        APIbridge.client.get('/org/ai-agents').catch(() => ({ data: [] }))
      ]);
      const data = Array.isArray(configRes.data) ? configRes.data : [];
      setChatbots(data);
      if (data.length > 0 && !selectedId) {
        openEditor(data[0]);
      } else if (data.length === 0) {
        openNewEditor();
      }
      
      const agentsData = Array.isArray(agentsRes.data) ? agentsRes.data : [];
      setAgents(agentsData);
    } catch (e) {
      console.error('Failed to load chatbot config', e);
    } finally {
      setLoading(false);
      setLoadingAgents(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line

  const openEditor = (bot) => {
    setSelectedId(bot.id);
    setForm({
      id:                  bot.id,
      name:                bot.name || '',
      chatbot_enabled:     bot.chatbot_enabled || false,
      chatbot_title:       bot.chatbot_title || '',
      chatbot_description: bot.chatbot_description || '',
      chatbot_logo:        bot.chatbot_logo || '',
      chatbot_agent_id:    bot.chatbot_agent_id || '',
      starter_prompts:     Array.isArray(bot.starter_prompts) ? bot.starter_prompts : [],
    });
  };

  const openNewEditor = () => {
    setSelectedId('new');
    setForm({
      id:                  null,
      name:                '',
      chatbot_enabled:     true,
      chatbot_title:       '',
      chatbot_description: '',
      chatbot_logo:        '',
      chatbot_agent_id:    '',
      starter_prompts:     [],
    });
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      alert("Chatbot Identifier Name is required.");
      return;
    }

    let finalPrompts = [...(form.starter_prompts || [])];
    if (newPrompt.trim()) {
      if (finalPrompts.length >= 4) {
        alert("Only a maximum of 4 starter prompts are allowed. Please remove one or clear the text box before saving.");
        return;
      }
      finalPrompts.push(newPrompt.trim());
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        starter_prompts: finalPrompts
      };
      const res = await APIbridge.client.post('/org/chatbot-config', payload);
      const savedBot = res.data;
      
      // Update local state
      setChatbots(prev => {
        const exists = prev.find(b => b.id === savedBot.id);
        if (exists) return prev.map(b => b.id === savedBot.id ? savedBot : b);
        return [...prev, savedBot];
      });
      
      window.dispatchEvent(new CustomEvent('scanify_chatbot_updated'));
      
      setSelectedId(savedBot.id);
      setForm({
        ...savedBot,
        starter_prompts: Array.isArray(savedBot.starter_prompts) ? savedBot.starter_prompts : []
      });
      setNewPrompt('');
      setSavedKey(savedBot.id);
      setTimeout(() => setSavedKey(null), 2000);
    } catch (e) {
      alert(APIbridge.getError(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const id = deletingBotId;
    if (!id) return;
    setDeletingBotId(null);
    try {
      await APIbridge.client.delete(`/org/chatbot-config/${id}`);
      setChatbots(prev => prev.filter(b => b.id !== id));
      window.dispatchEvent(new CustomEvent('scanify_chatbot_updated'));
      if (selectedId === id) {
        openNewEditor();
      }
    } catch (e) {
      alert(APIbridge.getError(e));
    }
  };

  const addPrompt = () => {
    if (!newPrompt.trim()) return;
    if ((form.starter_prompts || []).length >= 4) {
      alert("Only a maximum of 4 starter prompts are allowed.");
      return;
    }
    setForm(f => ({ ...f, starter_prompts: [...(f.starter_prompts || []), newPrompt.trim()] }));
    setNewPrompt('');
  };

  const removePrompt = (idx) => {
    setForm(f => ({ ...f, starter_prompts: f.starter_prompts.filter((_, i) => i !== idx) }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] gap-3">
        <RefreshCw size={18} className="animate-spin text-primary-500" />
        <span className="text-sm text-slate-500 font-medium">Loading chatbot config...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900 mb-1 flex items-center gap-2">
            <MessageSquare size={22} className="text-primary-600" />
            Chatbot Configuration
          </h1>
          <p className="text-slate-500 text-sm">
            Create and configure Data Assistants. Enable them to show up in the Chat sidebar.
          </p>
        </div>
        <button onClick={load} className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:border-primary-300 hover:text-primary-600 transition-all" title="Refresh">
          <RefreshCw size={16} />
        </button>
      </div>

      <ConfirmDialog
        open={!!deletingBotId}
        title="Delete Chatbot?"
        message="Are you sure you want to delete this Chatbot? This action cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        tone="rose"
        onCancel={() => setDeletingBotId(null)}
        onConfirm={handleDelete}
      />

      <div className="flex gap-6">
        {/* Chatbots List sidebar */}
        <div className="w-56 flex-shrink-0">
          <div className="flex items-center justify-between mb-2 px-1">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Chatbots</p>
            <button onClick={openNewEditor} className="p-1 rounded-md text-primary-600 hover:bg-primary-50 transition-colors" title="Add Chatbot">
              <Plus size={14} />
            </button>
          </div>
          <div className="space-y-1">
            {chatbots.map(bot => (
              <div key={bot.id} className="relative group">
                <button
                  onClick={() => openEditor(bot)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition-all flex items-center justify-between ${
                    selectedId === bot.id
                      ? 'bg-gradient-to-br from-primary-600 to-indigo-600 text-white font-bold shadow-md'
                      : 'text-slate-600 hover:bg-slate-50 font-medium'
                  }`}
                >
                  <span className="truncate pr-4">{bot.name || 'Unnamed Bot'}</span>
                  {bot.chatbot_enabled && (
                    <span className={`ml-1.5 w-2 h-2 rounded-full flex-shrink-0 ${
                      selectedId === bot.id ? 'bg-emerald-300' : 'bg-emerald-400'
                    }`} />
                  )}
                </button>
                {selectedId !== bot.id && (
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleDelete(bot.id); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
            {chatbots.length === 0 && selectedId !== 'new' && (
              <p className="text-xs text-slate-400 italic px-2 py-3 text-center">No chatbots configured.</p>
            )}
            {selectedId === 'new' && (
              <button className="w-full text-left px-3 py-2.5 rounded-xl text-sm transition-all flex items-center justify-between bg-gradient-to-br from-primary-600 to-indigo-600 text-white font-bold shadow-md">
                <span className="truncate italic">New Chatbot...</span>
              </button>
            )}
          </div>
        </div>

        {/* Editor Panel */}
        <AnimatePresence mode="wait">
          {selectedId && (
            <motion.div
              key={selectedId}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="flex-1 bg-white rounded-2xl border border-slate-100 p-5 shadow-sm flex flex-col gap-4"
            >
              {/* Header + Enable Toggle */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-black text-slate-800">
                    {selectedId === 'new' ? 'Create Chatbot' : 'Edit Chatbot'}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-slate-500">Enable Chatbot</span>
                  <button
                    onClick={() => setForm(f => ({ ...f, chatbot_enabled: !f.chatbot_enabled }))}
                    className={`relative inline-flex h-5.5 w-10 items-center rounded-full transition-all ${
                      form.chatbot_enabled ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  >
                    <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      form.chatbot_enabled ? 'translate-x-5.5' : 'translate-x-1'
                    }`} />
                  </button>
                </div>
              </div>

              {!form.chatbot_enabled && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-2.5">
                  <AlertCircle size={14} className="text-slate-400" />
                  <p className="text-xs text-slate-500 leading-normal">
                    Chatbot is disabled. Enable it above to show it in the <strong>Data Assistant</strong> sidebar menu.
                  </p>
                </div>
              )}

              {/* TWO COLUMN GRID FOR COMPACT LAYOUT */}
              <div className={`grid grid-cols-2 gap-5 transition-opacity ${!form.chatbot_enabled ? 'opacity-50 pointer-events-none' : ''}`}>
                
                {/* LEFT COLUMN: Identity & Info */}
                <div className="space-y-3.5">
                  {/* Identifier Name */}
                  <div>
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                      Chatbot Identifier Name *
                    </label>
                    <input
                      type="text"
                      value={form.name || ''}
                      onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. InvoiceBot_V1"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 transition-all"
                    />
                    <p className="text-xs text-slate-400 mt-1">A unique internal name for this chatbot.</p>
                  </div>

                  {/* Agent ID */}
                  <div>
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                      Scanify Agent ID
                    </label>
                    {loadingAgents ? (
                      <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
                        <RefreshCw size={12} className="animate-spin" /> Loading agents...
                      </div>
                    ) : (
                      <select
                        value={form.chatbot_agent_id || ''}
                        onChange={e => setForm(f => ({ ...f, chatbot_agent_id: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 transition-all"
                      >
                        <option value="">-- Select a Scanify Agent --</option>
                        {agents.map(a => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Display Name */}
                  <div>
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                      UI Display Name
                    </label>
                    <input
                      type="text"
                      value={form.chatbot_title || ''}
                      onChange={e => setForm(f => ({ ...f, chatbot_title: e.target.value }))}
                      placeholder="e.g. Invoice Assistant"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 transition-all"
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                      Chatbot Description
                    </label>
                    <textarea
                      value={form.chatbot_description || ''}
                      onChange={e => setForm(f => ({ ...f, chatbot_description: e.target.value }))}
                      placeholder="Describe what this chatbot can help users with..."
                      rows={2.5}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 transition-all resize-none"
                    />
                  </div>
                </div>

                {/* RIGHT COLUMN: Logo & Prompts */}
                <div className="space-y-3.5">
                  {/* Logo Upload */}
                  <div>
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                      Bot Logo (optional)
                    </label>
                    <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      {form.chatbot_logo ? (
                        <img src={form.chatbot_logo} alt="Bot logo preview" className="w-12 h-12 rounded-xl object-cover border border-slate-200 shadow-sm" />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center flex-shrink-0 shadow-sm">
                          <Bot size={20} className="text-white" />
                        </div>
                      )}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <label className="cursor-pointer bg-white border border-slate-200 hover:border-primary-300 hover:text-primary-600 text-xs font-bold text-slate-700 px-3 py-1.5 rounded-lg transition-all shadow-sm">
                            Upload Image
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={e => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const reader = new FileReader();
                                  reader.onloadend = () => {
                                    setForm(f => ({ ...f, chatbot_logo: reader.result }));
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                          </label>
                          {form.chatbot_logo && (
                            <button
                              type="button"
                              onClick={() => setForm(f => ({ ...f, chatbot_logo: '' }))}
                              className="bg-white border border-slate-200 hover:border-rose-200 hover:text-rose-600 text-xs font-bold text-slate-500 px-3 py-1.5 rounded-lg transition-all shadow-sm"
                            >
                              Remove Logo
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">Supports PNG, JPG, or GIF (max size 2MB).</p>
                      </div>
                    </div>
                  </div>

                  {/* Starter Prompts */}
                  <div>
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5 block flex items-center gap-1">
                      <Sparkles size={9} />
                      Starter Prompts (Max 4)
                    </label>
                    <div className="space-y-1 mb-2 max-h-[85px] overflow-y-auto custom-scrollbar">
                      {(form.starter_prompts || []).map((p, idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-slate-50 rounded-lg px-2.5 py-1 border border-slate-200">
                          <span className="flex-1 text-xs text-slate-700 font-medium truncate">{p}</span>
                          <button onClick={() => removePrompt(idx)} className="p-0.5 text-slate-300 hover:text-rose-500 transition-colors">
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                      {(form.starter_prompts || []).length === 0 && (
                        <p className="text-xs text-slate-400 italic px-1">No starter prompts yet.</p>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newPrompt}
                        onChange={e => setNewPrompt(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && addPrompt()}
                        placeholder={(form.starter_prompts || []).length >= 4 ? "Max limit reached (4)" : "Type a starter prompt..."}
                        disabled={(form.starter_prompts || []).length >= 4}
                        className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-100 transition-all disabled:opacity-60"
                      />
                      <button
                        onClick={addPrompt}
                        disabled={(form.starter_prompts || []).length >= 4}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-600 transition-colors disabled:opacity-40 flex items-center justify-center flex-shrink-0"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                </div>

              </div>

              {selectedId !== 'new' && (
                <div className="pt-6 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setDeletingBotId(selectedId)}
                    className="flex items-center gap-2 text-rose-500 hover:text-rose-600 font-bold text-sm px-4 py-2 hover:bg-rose-50 rounded-xl transition-colors"
                  >
                    <Trash2 size={16} /> Delete this Chatbot
                  </button>
                </div>
              )}

              {/* Action Buttons */}
              <div className="mt-2 pt-3 border-t border-slate-100 flex justify-end items-center">
                <button
                  onClick={handleSave}
                  disabled={saving || !form.name?.trim()}
                  className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-black uppercase tracking-wider transition-all ${
                    savedKey === form.id && form.id
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-gradient-to-r from-primary-600 to-indigo-600 text-white shadow-md shadow-primary-200 hover:shadow-lg hover:shadow-primary-300'
                  } disabled:opacity-50`}
                >
                  {saving ? (
                    <><RefreshCw size={11} className="animate-spin" /> Saving...</>
                  ) : savedKey === form.id && form.id ? (
                    <><CheckCircle2 size={11} /> Saved!</>
                  ) : (
                    <><Save size={11} /> Save Config</>
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
