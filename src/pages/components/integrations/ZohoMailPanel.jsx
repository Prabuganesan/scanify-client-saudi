import React, { useState, useEffect, useCallback, Component } from 'react';
import { Mail, AlertCircle, ShieldCheck, CheckCircle2, Eye, EyeOff, RefreshCw, Zap, Trash2, History, Settings, Cloud, Loader2, Plus, Save } from 'lucide-react';
import APIbridge from '../../../services/APIbridge';
import ConfirmDialog from '../../../components/common/ConfirmDialog';

class ZohoErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  render() {
    if (this.state.hasError) {
      return <div className="p-4 bg-red-100 text-red-900 border border-red-300 rounded-lg whitespace-pre-wrap font-mono text-xs">{this.state.error?.toString()}{'\n'}{this.state.error?.stack}</div>;
    }
    return this.props.children;
  }
}

function AddZohoMailModal({ onComplete, onClose }) {
  const [form, setForm] = useState({
    label: '',
    zoho_filter: '',
    zoho_folder: 'Inbox',
    sync_interval: 15,
    auto_sync: true,
  });
  const [authorizing, setAuthorizing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.data?.type === 'ZOHO_AUTH_SUCCESS') {
        setAuthorizing(false);
        onComplete(event.data.accountId);
      } else if (event.data?.type === 'ZOHO_AUTH_ERROR') {
        setAuthorizing(false);
        setError(event.data.message || 'Authorization failed.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onComplete]);

  const handleAuthorize = async () => {
    setError('');
    setAuthorizing(true);
    try {
      const redirect_uri = window.location.origin + '/api/org/integrations/zohomail/oauth/callback';
      const res = await APIbridge.startZohoMailAuthFlow(redirect_uri, form);
      if (!res?.authorization_url) throw new Error('Authorization URL not received.');

      const popup = window.open(res.authorization_url, 'zohomail_oauth', 'width=560,height=680,scrollbars=yes');
      if (!popup) {
        setAuthorizing(false);
        setError('Popup blocked — please allow popups.');
      }
    } catch (err) {
      setAuthorizing(false);
      setError(APIbridge.getError(err));
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
              <Mail size={18} className="text-blue-500" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">ZOHO MAIL</p>
              <p className="text-sm font-black text-slate-900">Add & Authorize Mailbox</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-500 transition-colors text-lg font-bold">✕</button>
        </div>
        <div className="px-6 py-6 space-y-5">
          {authorizing ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <div className="relative">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center animate-pulse">
                  <Mail size={24} className="text-blue-500" />
                </div>
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-white animate-ping" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-white" />
              </div>
              <div className="text-center">
                <p className="text-sm font-black text-slate-900 mb-1">Waiting for Zoho Authorization</p>
                <p className="text-xs text-slate-500">Complete the consent in the popup window.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Mailbox Label</label>
                  <input
                    type="text"
                    placeholder="e.g. Sales Inbox"
                    value={form.label}
                    onChange={e => setForm(p => ({ ...p, label: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Zoho Folder</label>
                    <input
                      type="text"
                      placeholder="e.g. Inbox"
                      value={form.zoho_folder}
                      onChange={e => setForm(p => ({ ...p, zoho_folder: e.target.value }))}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Zoho Filter</label>
                    <input
                      type="text"
                      placeholder="e.g. has:attachment"
                      value={form.zoho_filter}
                      onChange={e => setForm(p => ({ ...p, zoho_filter: e.target.value }))}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Sync Interval</label>
                    <select
                      value={form.sync_interval}
                      onChange={e => setForm(p => ({ ...p, sync_interval: parseInt(e.target.value) }))}
                      className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                    >
                      <option value="5">Every 5 min</option>
                      <option value="15">Every 15 min</option>
                      <option value="30">Every 30 min</option>
                      <option value="60">Every 1 hour</option>
                    </select>
                  </div>
                  <div className="flex flex-col justify-end">
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2.5">Auto Sync</label>
                    <div className="flex items-center justify-between h-10 px-3 bg-slate-50 border border-slate-100 rounded-xl">
                      <span className="text-xs font-bold text-slate-600">Active</span>
                      <button
                        type="button"
                        onClick={() => setForm(p => ({ ...p, auto_sync: !p.auto_sync }))}
                        className={`w-9 h-5 rounded-full transition-colors relative ${form.auto_sync ? 'bg-primary-600' : 'bg-slate-300'}`}
                      >
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${form.auto_sync ? 'left-4.5' : 'left-0.5'}`} style={{ left: form.auto_sync ? '18px' : '2px' }} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2.5 text-xs text-rose-700">
                  <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
                  <p>{error}</p>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button onClick={handleAuthorize} disabled={authorizing} className="btn-primary flex-1 justify-center py-2.5">
                  <Mail size={14} /> Authorize with Zoho
                </button>
                <button onClick={onClose} className="btn-secondary px-4">Cancel</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ZohoMailPanel() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [historyAccount, setHistoryAccount] = useState(null);
  const [disconnectAccount, setDisconnectAccount] = useState(null);
  const [syncHistory, setSyncHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [configUpdates, setConfigUpdates] = useState({});
  const [refreshingMap, setRefreshingMap] = useState({});
  const [syncingMap, setSyncingMap] = useState({});
  const [infoDialog, setInfoDialog] = useState(null);

  const handleRefreshToken = async (id) => {
    setRefreshingMap(prev => ({ ...prev, [id]: true }));
    try {
      await APIbridge.refreshZohoMailToken(id);
      setInfoDialog({ title: 'Token Refreshed', message: 'Token refreshed successfully.' });
      await load();
    } catch (err) {
      setInfoDialog({ title: 'Token Refresh Failed', message: 'Token refresh failed: ' + APIbridge.getError(err) });
    } finally {
      setRefreshingMap(prev => ({ ...prev, [id]: false }));
    }
  };

  const handleSyncNow = async (accId) => {
    setSyncingMap(prev => ({ ...prev, [accId]: true }));
    try {
      await APIbridge.triggerZohoMailSync(accId);
      await load();
    } catch (err) {
      alert('Sync failed: ' + APIbridge.getError(err));
    } finally {
      setSyncingMap(prev => ({ ...prev, [accId]: false }));
    }
  };

  const [masterConfig, setMasterConfig] = useState({ configured: false, client_id: '' });
  const [masterForm, setMasterForm] = useState({ client_id: '', client_secret: '' });
  const [isEditingMaster, setIsEditingMaster] = useState(false);
  const [savingMaster, setSavingMaster] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [masterError, setMasterError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await APIbridge.getZohoMailAccounts();
      setAccounts(Array.isArray(res) ? res : (res?.accounts || []));

      const creds = await APIbridge.getZohoMailCredentials();
      const isConfigured = Boolean(creds && creds.client_id && creds.client_id.length > 0);
      setMasterConfig({
        configured: isConfigured,
        client_id: creds?.client_id || '',
        redirect_uri: creds?.redirect_uri || ''
      });
      if (isConfigured) {
        setMasterForm({ client_id: creds.client_id, client_secret: '' });
        setIsEditingMaster(false);
      } else {
        setIsEditingMaster(true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleDisconnect = async (id) => {
    setDisconnectAccount(accounts.find(acc => String(acc.id) === String(id)) || { id });
  };

  const confirmDisconnect = async () => {
    if (!disconnectAccount?.id) return;
    try {
      await APIbridge.deleteZohoMailAccount(disconnectAccount.id);
      setDisconnectAccount(null);
      load();
    } catch (err) {
      setDisconnectAccount(null);
      alert(APIbridge.getError(err));
    }
  };

  const handleUpdate = async (accId, field, value) => {
    try {
      setConfigUpdates(p => ({ ...p, [accId]: { ...p[accId], [field]: value } }));
      await APIbridge.updateZohoMailAccount(accId, { [field]: value });
      setAccounts(accounts.map(a => a.id === accId ? { ...a, [field]: value } : a));
    } catch (e) {
      alert(APIbridge.getError(e));
    }
  };

  const handleSaveAccount = async (acc) => {
    const pending = configUpdates[acc.id];
    if (!pending || Object.keys(pending).length === 0) return;
    try {
      const payload = {
        zoho_filter: pending.zoho_filter ?? acc.zoho_filter,
        zoho_folder: pending.zoho_folder ?? acc.zoho_folder,
        sync_interval: pending.sync_interval !== undefined ? parseInt(pending.sync_interval, 10) : acc.sync_interval,
        auto_sync: pending.auto_sync ?? acc.auto_sync,
      };
      await APIbridge.updateZohoMailAccount(acc.id, payload);
      if (payload.auto_sync !== false) {
        await APIbridge.triggerZohoMailSync(acc.id);
      }
      setConfigUpdates(prev => {
        const next = { ...prev };
        delete next[acc.id];
        return next;
      });
      await load();
    } catch (e) {
      alert(APIbridge.getError(e));
    }
  };

  const openHistory = async (acc) => {
    setHistoryAccount(acc);
    setHistoryLoading(true);
    try {
      const res = await APIbridge.getZohoMailSyncHistory(acc.id, 15);
      setSyncHistory(res || []);
    } catch {
      setSyncHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveMaster = async () => {
    setMasterError('');
    if (!masterForm.client_id?.trim() || (!masterConfig.configured && !masterForm.client_secret?.trim())) {
      setMasterError('Client ID and Client Secret are required.');
      return;
    }
    setSavingMaster(true);
    try {
      const redirect_uri = window.location.origin + '/api/org/integrations/zohomail/oauth/callback';
      await APIbridge.saveZohoMailCredentials(masterForm.client_id, masterForm.client_secret, redirect_uri);
      setIsEditingMaster(false);
      await load();
    } catch (err) {
      setMasterError(APIbridge.getError(err));
    } finally {
      setSavingMaster(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Master Credentials Settings Card */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
              <ShieldCheck size={16} className="text-blue-600" />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Master API Credentials</h4>
              <p className="text-[10px] text-slate-500 font-medium mt-0.5">Configure one set of Zoho OAuth credentials for this entire organization.</p>
            </div>
          </div>
          {masterConfig.configured && !isEditingMaster && (
            <span className="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center gap-1">
              <CheckCircle2 size={10} /> Active
            </span>
          )}
        </div>

        {masterConfig.configured && !isEditingMaster ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-500 text-[10px] uppercase tracking-wider">Client ID:</span>
                <span className="font-mono text-slate-700 font-bold bg-white px-2 py-0.5 rounded border border-slate-100 truncate max-w-md block">{masterConfig.client_id}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-500 text-[10px] uppercase tracking-wider">Client Secret:</span>
                <span className="font-mono text-slate-500 font-bold">••••••••••••••••••••••••</span>
              </div>
            </div>
            <button
              onClick={() => {
                setIsEditingMaster(true);
                setMasterForm({ client_id: masterConfig.client_id || '', client_secret: '' });
              }}
              className="btn-secondary h-8 text-[11px] font-bold px-3 shrink-0 self-start sm:self-center"
            >
              Update Credentials
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Zoho Client ID</label>
                <input
                  type="text"
                  placeholder="Paste your OAuth Client ID..."
                  value={masterForm.client_id}
                  onChange={e => setMasterForm(p => ({ ...p, client_id: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Zoho Client Secret</label>
                <div className="relative">
                  <input
                    type={showSecret ? "text" : "password"}
                    placeholder={masterConfig.configured ? "Leave blank to keep existing..." : "Paste your OAuth Client Secret..."}
                    value={masterForm.client_secret}
                    onChange={e => setMasterForm(p => ({ ...p, client_secret: e.target.value }))}
                    className="w-full pl-4 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret(!showSecret)}
                    className="absolute right-3 top-3 text-slate-500 hover:text-slate-600 transition-colors"
                  >
                    {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            </div>

            {masterError && (
              <div className="flex items-center gap-2 text-rose-600 text-xs font-bold bg-rose-50 px-3 py-2 rounded-xl border border-rose-100">
                <AlertCircle size={14} /> {masterError}
              </div>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={handleSaveMaster}
                disabled={savingMaster}
                className="btn-primary flex items-center justify-center gap-2 w-32 h-9 text-xs"
              >
                {savingMaster ? <Loader2 size={14} className="animate-spin" /> : 'Save Keys'}
              </button>
              {masterConfig.configured && (
                <button onClick={() => setIsEditingMaster(false)} className="btn-secondary h-9 text-xs px-4">
                  Cancel
                </button>
              )}
            </div>
            <div className="bg-white p-3 rounded-lg border border-slate-200 mt-4 text-xs text-slate-600">
              <strong>Note:</strong> Create these credentials in the Zoho Developer Console. Set the <strong>Authorized Redirect URI</strong> to: <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-800">{window.location.origin}/api/org/integrations/zohomail/oauth/callback</code>
            </div>
          </div>
        )}
      </div>

      {/* 2. Connected Mailboxes Section */}
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <RefreshCw size={14} className="animate-spin text-primary-400" /> Loading mailboxes…
        </div>
      ) : accounts.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 border-2 border-dashed border-slate-200 rounded-2xl">
          <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center">
            <Mail size={22} className="text-slate-600" />
          </div>
          <div className="text-center">
            <p className="text-sm font-bold text-slate-500">No Zoho Mail mailboxes connected</p>
            <p className="text-xs text-slate-500 mt-1">Add mailboxes dynamically to start syncing attachment PDFs.</p>
          </div>
          <button
            onClick={() => {
              if (!masterConfig.configured) {
                alert('Please save your Master API Credentials first before connecting mailboxes.');
                return;
              }
              setShowModal(true);
            }}
            disabled={!masterConfig.configured}
            className={`btn-primary mt-2 ${!masterConfig.configured ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <Plus size={14} /> Add Mailbox
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-800">Connected Mailboxes</h3>
            <button
              onClick={() => {
                if (!masterConfig.configured) {
                  alert('Please save your Master API Credentials first.');
                  return;
                }
                setShowModal(true);
              }}
              className="btn-secondary h-8 px-3 text-xs"
            >
              <Plus size={14} /> Add Mailbox
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {accounts.map(acc => {
              const isConnected = acc.status === 'CONNECTED';
              return (
                <div key={acc.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="p-4 flex items-center gap-4 bg-slate-50/50 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0 border border-blue-100">
                      <Mail size={16} className="text-blue-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{acc.label || acc.email_address}</p>
                      <p className="text-[10px] font-medium text-slate-500 truncate">{acc.email_address}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-widest border flex-shrink-0 ${
                      isConnected ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 
                      acc.status === 'ERROR' ? 'bg-rose-50 text-rose-700 border-rose-100' : 
                      'bg-amber-50 text-amber-700 border-amber-100'
                    }`}>
                      {acc.status}
                    </span>
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => handleSyncNow(acc.id)}
                        disabled={syncingMap[acc.id]}
                        className="p-2 rounded-xl bg-white border border-slate-200 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-200 transition-all disabled:opacity-50"
                        title="Sync Now"
                      >
                        {syncingMap[acc.id] ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                      </button>
                      <button
                        onClick={() => handleSaveAccount(acc)}
                        disabled={!configUpdates[acc.id] || Object.keys(configUpdates[acc.id]).length === 0}
                        className="p-2 rounded-xl bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 hover:border-indigo-200 transition-all disabled:opacity-50"
                        title="Save Changes"
                      >
                        <Save size={13} />
                      </button>
                      <button
                        onClick={() => handleRefreshToken(acc.id)}
                        disabled={refreshingMap[acc.id]}
                        className="p-2 rounded-xl bg-white border border-slate-200 text-amber-500 hover:bg-amber-50 hover:border-amber-200 transition-all disabled:opacity-50"
                        title="Refresh OAuth Token"
                      >
                        {refreshingMap[acc.id] ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                      </button>
                      <button onClick={() => openHistory(acc)} className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-primary-600 transition-all" title="Sync History"><History size={13} /></button>
                      <button onClick={() => handleDisconnect(acc.id)} className="p-2 rounded-xl bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 hover:border-rose-200 transition-all" title="Disconnect"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Zoho Search Filter</label>
                      <input type="text" className="input-field w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none"
                        value={configUpdates[acc.id]?.zoho_filter ?? acc.zoho_filter ?? ''}
                        onChange={e => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], zoho_filter: e.target.value } }))}
                        onBlur={e => handleUpdate(acc.id, 'zoho_filter', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Zoho Folder</label>
                      <input type="text" className="input-field w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none"
                        value={configUpdates[acc.id]?.zoho_folder ?? acc.zoho_folder ?? 'Inbox'}
                        onChange={e => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], zoho_folder: e.target.value } }))}
                        onBlur={e => handleUpdate(acc.id, 'zoho_folder', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Sync Interval</label>
                      <select className="input-field w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none"
                        value={configUpdates[acc.id]?.sync_interval ?? acc.sync_interval}
                        onChange={e => {
                          const val = parseInt(e.target.value, 10);
                          setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], sync_interval: val } }));
                          handleUpdate(acc.id, 'sync_interval', val);
                        }}
                      >
                        <option value="1">Every 1 Minute</option>
                        <option value="2">Every 2 Minutes</option>
                        <option value="5">Every 5 Minutes</option>
                        <option value="15">Every 15 Minutes</option>
                        <option value="30">Every 30 Minutes</option>
                        <option value="60">Every 1 Hour</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-end">
                      <div className="flex items-center justify-between py-1.5 h-[34px]">
                        <span className="text-xs font-bold text-slate-700">Auto Sync Active</span>
                        <button
                          onClick={() => {
                            const newVal = !(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync);
                            setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], auto_sync: newVal } }));
                            handleUpdate(acc.id, 'auto_sync', newVal);
                          }}
                          className={`w-10 h-5 rounded-full transition-colors relative ${(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? 'bg-primary-600' : 'bg-slate-300'}`}
                        >
                          <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? 'left-5' : 'left-0.5'}`} style={{ left: (configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? '20px' : '2px' }} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showModal && (
        <AddZohoMailModal 
          onClose={() => setShowModal(false)}
          onComplete={() => {
            setShowModal(false);
            load();
          }}
        />
      )}

      {/* Disconnect Dialog */}
      <ConfirmDialog
        open={!!disconnectAccount}
        title="Disconnect Zoho Mailbox"
        message={`Are you sure you want to disconnect ${disconnectAccount?.label || disconnectAccount?.email_address}? This will stop all future automatic syncing. Past emails will remain in your cabinet.`}
        confirmLabel="Disconnect"
        tone="rose"
        onConfirm={confirmDisconnect}
        onCancel={() => setDisconnectAccount(null)}
      />

      {/* Info / Notice Dialog */}
      <ConfirmDialog
        open={!!infoDialog}
        title={infoDialog?.title || "Notice"}
        message={infoDialog?.message || ""}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setInfoDialog(null)}
        onCancel={() => setInfoDialog(null)}
      />

      {/* Sync History Modal */}
      {historyAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-100 w-full max-w-4xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-800">Sync History</h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">{historyAccount.email_address}</p>
              </div>
              <button onClick={() => setHistoryAccount(null)} className="text-slate-400 hover:text-slate-600 transition-colors">✕</button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 bg-slate-50/50">
              {historyLoading ? (
                <div className="flex justify-center items-center py-12">
                  <Loader2 size={24} className="animate-spin text-slate-300" />
                </div>
              ) : syncHistory.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-sm font-medium">
                  No sync history found for this account.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Emails</th>
                        <th className="px-4 py-3 text-right">Extracted</th>
                        <th className="px-4 py-3 text-right">Duration</th>
                        <th className="px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {syncHistory.map(row => (
                        <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap text-slate-700 font-medium">
                            {new Date(row.sync_start).toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                              row.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700' :
                              row.status === 'ERROR' ? 'bg-rose-50 text-rose-700' :
                              'bg-amber-50 text-amber-700'
                            }`}>
                              {row.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600">{row.emails_found || 0}</td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600">{row.attachments_extracted || 0}</td>
                          <td className="px-4 py-3 text-right text-slate-500">{row.duration_seconds ? `${row.duration_seconds}s` : '-'}</td>
                          <td className="px-4 py-3 max-w-xs truncate text-slate-500" title={row.error_message || ''}>
                            {row.error_message || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ZohoMailPanelWrapper(props) {
  return (
    <ZohoErrorBoundary>
      <ZohoMailPanel {...props} />
    </ZohoErrorBoundary>
  );
}
