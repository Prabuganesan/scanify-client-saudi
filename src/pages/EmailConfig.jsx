import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AlertCircle, Check, Clock, Edit, Filter, History, KeyRound, Loader2, Mail, Plus, RefreshCw, Save, Settings, ShieldCheck, Trash2, Wifi } from 'lucide-react';
import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';

/* ─────────────────────────────────────────────────────────────────── */
const defaultForm = {
  label: '',
  gmail_api_filter: 'subject:"Order Acknowledgement" has:attachment',
  enable_auto_sync: 0,
  sync_interval: '15',
};

/* ─────────────────────────────────────────────────────────────────── */
/* Small helpers                                                        */
function Tick({ checked }) {
  if (!checked) return <span className="text-slate-200 text-xs">—</span>;
  return (
    <div className="w-4 h-4 rounded bg-primary-600/90 text-white flex items-center justify-center mx-auto">
      <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3" stroke="currentColor" strokeWidth="4"
        strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Add-Account modal (OAuth flow for ONE account)                       */
/* ─────────────────────────────────────────────────────────────────── */
function AddAccountModal({ defaults = {}, onComplete, onClose }) {
  const [form, setForm] = useState({ ...defaultForm, ...defaults });
  const [authorizing, setAuthorizing] = useState(false);
  const [error, setError] = useState('');
  const popupRef = useRef(null);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.data?.type === 'GMAIL_AUTH_SUCCESS') {
        setAuthorizing(false);
        onComplete(event.data.email || 'Gmail Account');
      } else if (event.data?.type === 'GMAIL_AUTH_ERROR') {
        setAuthorizing(false);
        setError(event.data.error || 'Authorization failed.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onComplete]);

  const handleAuthorize = async () => {
    setError('');
    setAuthorizing(true);
    let popup = null;
    try {
      const res = await APIbridge.startGmailAuthFlow(window.location.origin, {
        label: form.label,
        gmail_filter: form.gmail_api_filter,
        sync_interval: parseInt(form.sync_interval, 10) || 15,
        auto_sync: !!form.enable_auto_sync,
      });
      if (!res?.authorization_url) throw new Error('Authorization URL not received.');
      popup = window.open(res.authorization_url, 'gmail_oauth_new', 'width=560,height=680,scrollbars=yes');
      if (!popup) {
        setAuthorizing(false);
        setError('Popup blocked — allow popups for this site.');
      } else {
        popupRef.current = popup;
      }
    } catch (err) {
      if (popup && !popup.closed) popup.close();
      setAuthorizing(false);
      setError(APIbridge.getError(err));
    }
  };

  const handleCancel = () => {
    if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center">
              <Mail size={18} className="text-red-500" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">MAIL CONFIG</p>
              <p className="text-sm font-black text-slate-900">Connect Gmail Account</p>
            </div>
          </div>
          <button onClick={handleCancel} className="text-slate-300 hover:text-slate-500 transition-colors text-lg font-bold">✕</button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* ── FORM ── */}
          {/* Label */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Account Label <span className="text-slate-300 normal-case font-normal">(optional)</span>
            </label>
            <input type="text" value={form.label}
              onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
              placeholder="e.g. Company Invoices"
              className="input-field w-full" />
          </div>

          {/* Sync Filter */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
              Sync Filter <span className="text-slate-300 normal-case font-normal">(Gmail search query)</span>
            </label>
            <input type="text" value={form.gmail_api_filter}
              onChange={(e) => setForm((p) => ({ ...p, gmail_api_filter: e.target.value }))}
              placeholder="e.g. from:invoices@company.com"
              className="input-field w-full" />
            <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">
              Default is <code className="bg-slate-50 px-1 rounded text-primary-600 font-bold">subject:&quot;Order Acknowledgement&quot; has:attachment</code>.
              Use any Gmail search operators (from:, subject:, label:, etc).
            </p>
          </div>

          {/* Auto Sync Settings */}
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wifi size={14} className="text-primary-500" />
                <span className="text-xs font-bold text-slate-700">Enable Auto Sync</span>
              </div>
              <button
                onClick={() => setForm(p => ({ ...p, enable_auto_sync: p.enable_auto_sync ? 0 : 1 }))}
                className={`w-10 h-5 rounded-full transition-colors relative ${form.enable_auto_sync ? 'bg-primary-600' : 'bg-slate-300'}`}
              >
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${form.enable_auto_sync ? 'left-5.5' : 'left-0.5'}`} />
              </button>
            </div>
            {form.enable_auto_sync === 1 && (
              <div className="animate-in slide-in-from-top-2 duration-300">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">Sync Interval</label>
                <select
                  value={form.sync_interval}
                  onChange={(e) => setForm(p => ({ ...p, sync_interval: e.target.value }))}
                  className="w-full h-10 px-4 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary-500/20"
                >
                  <option value="1">Every 1 Minute</option>
                  <option value="2">Every 2 Minutes</option>
                  <option value="5">Every 5 Minutes</option>
                  <option value="15">Every 15 Minutes</option>
                  <option value="30">Every 30 Minutes</option>
                  <option value="60">Every 1 Hour</option>
                  <option value="120">Every 2 Hours</option>
                  <option value="1440">Daily (24 Hours)</option>
                </select>
              </div>
            )}
          </div>

          {authorizing && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              <Loader2 size={13} className="animate-spin" />
              Waiting for Google authorization to complete...
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button onClick={handleAuthorize} disabled={authorizing}
              className="btn-primary flex-1 justify-center py-2.5">
              {authorizing ? <><Loader2 size={14} className="animate-spin" /> Connecting…</> : <><Mail size={14} /> Authorize with Google</>}
            </button>
            <button onClick={handleCancel} className="btn-secondary px-4">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Edit-Account modal (Update Label/Filter without OAuth)              */
/* ─────────────────────────────────────────────────────────────────── */
function EditAccountModal({ account, onComplete, onClose }) {
  const [form, setForm] = useState({
    label: account.label || '',
    gmail_api_filter: account.gmail_filter || 'subject:"Order Acknowledgement" has:attachment',
    enable_auto_sync: account.enable_auto_sync || 0,
    sync_interval: account.sync_interval || '15',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleUpdate = async () => {
    setSaving(true); setError('');
    try {
      await APIbridge.updateGmailAccount(account.id, {
        label: form.label,
        gmail_filter: form.gmail_api_filter,
        auto_sync: !!form.enable_auto_sync,
        sync_interval: parseInt(form.sync_interval, 10) || 15,
      });
      setSaving(false);
      onComplete();
    } catch (err) {
      setSaving(false);
      const msg = err?.response?.data?.exception || err?.response?.data?._server_messages || err.message || 'Update failed.';
      setError(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-50 flex items-center justify-center">
              <Plus size={18} className="text-primary-600 rotate-45 transform" /> 
              {/* or just use a settings icon? let's use Plus rotated as a placeholder or key */}
              <RefreshCw size={16} className="text-primary-600" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">EDIT CONFIG</p>
              <p className="text-sm font-black text-slate-900">Configure Account</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-slate-500 transition-colors text-lg font-bold">✕</button>
        </div>

        <div className="px-6 py-5 space-y-5">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">Account Label</label>
            <input type="text" value={form.label}
              onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
              placeholder="e.g. My Primary Inbox"
              className="input-field w-full" />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">Sync Filter</label>
            <input type="text" value={form.gmail_api_filter}
              onChange={(e) => setForm((p) => ({ ...p, gmail_api_filter: e.target.value }))}
              placeholder="e.g. has:attachment"
              className="input-field w-full" />
            <p className="text-[10px] text-slate-400 mt-1.5">Gmail search query operators apply.</p>
          </div>

          {/* Auto Sync Settings */}
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wifi size={14} className="text-primary-500" />
                <span className="text-xs font-bold text-slate-700">Enable Auto Sync</span>
              </div>
              <button
                onClick={() => setForm(p => ({ ...p, enable_auto_sync: p.enable_auto_sync ? 0 : 1 }))}
                className={`w-10 h-5 rounded-full transition-colors relative ${form.enable_auto_sync ? 'bg-primary-600' : 'bg-slate-300'}`}
              >
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${form.enable_auto_sync ? 'left-5.5' : 'left-0.5'}`} />
              </button>
            </div>
            {form.enable_auto_sync === 1 && (
              <div className="animate-in slide-in-from-top-2 duration-300">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">Sync Interval</label>
                <select
                  value={form.sync_interval}
                  onChange={(e) => setForm(p => ({ ...p, sync_interval: e.target.value }))}
                  className="w-full h-10 px-4 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary-500/20"
                >
                  <option value="1">Every 1 Minute</option>
                  <option value="2">Every 2 Minutes</option>
                  <option value="5">Every 5 Minutes</option>
                  <option value="15">Every 15 Minutes</option>
                  <option value="30">Every 30 Minutes</option>
                  <option value="60">Every 1 Hour</option>
                  <option value="120">Every 2 Hours</option>
                  <option value="1440">Daily (24 Hours)</option>
                </select>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button onClick={handleUpdate} disabled={saving} className="btn-primary flex-1 justify-center py-2.5">
              {saving ? <><Loader2 size={14} className="animate-spin" /> Saving…</> : 'Save Changes'}
            </button>
            <button onClick={onClose} className="btn-secondary px-4">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Sync History Modal                                                    */
/* ─────────────────────────────────────────────────────────────────── */
function SyncHistoryModal({ account, onClose }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await APIbridge.getGmailSyncHistory(account.id, 15);
        setHistory(Array.isArray(res) ? res : []);
      } catch (err) {
        console.error('History fetch failed:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [account.id]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-50 flex items-center justify-center">
              <History size={18} className="text-primary-600" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">SYNC LOGS</p>
              <p className="text-sm font-black text-slate-900">{account.label || account.email_account}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-slate-500 transition-colors text-lg font-bold">✕</button>
        </div>

        <div className="p-0 max-h-[60vh] overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <RefreshCw size={24} className="animate-spin text-primary-400" />
              <p className="text-xs font-bold text-slate-400">Loading history…</p>
            </div>
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center">
                <Activity size={20} className="text-slate-300" />
              </div>
              <p className="text-xs font-bold text-slate-400">No sync attempts recorded yet.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-white border-b border-slate-100 shadow-sm z-10">
                <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Processed</th>
                  <th className="px-6 py-4">Time</th>
                  <th className="px-6 py-4">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {history.map((log) => (
                  <tr key={log.name} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${
                          log.status === 'Success' ? 'bg-emerald-500' :
                          log.status === 'Running' ? 'bg-primary-500 animate-pulse' :
                          log.status === 'Partial' ? 'bg-amber-500' : 'bg-rose-500'
                        }`} />
                        <span className={`text-xs font-bold ${
                          log.status === 'Success' ? 'text-emerald-700' :
                          log.status === 'Running' ? 'text-primary-700' :
                          log.status === 'Partial' ? 'text-amber-700' : 'text-rose-700'
                        }`}>
                          {log.status}
                        </span>
                      </div>
                      {log.error_log && (
                        <p className="text-[10px] text-rose-500 mt-1 max-w-[200px] truncate" title={log.error_log}>
                          {log.error_log}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-0.5">
                        <p className="text-xs font-bold text-slate-700">
                          {log.attachments_extracted || 0} Files
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {log.emails_found || 0} Emails Found
                        </p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-0.5">
                        <p className="text-xs font-semibold text-slate-700">
                          {new Date(log.sync_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(log.sync_start).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Clock size={12} className="text-slate-300" />
                        {log.duration_seconds ? `${Math.round(log.duration_seconds)}s` : '—'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex justify-between items-center text-[10px] text-slate-400">
          <p>Showing last 15 sync attempts</p>
          <button onClick={onClose} className="btn-secondary px-4 py-1.5 h-auto text-[11px]">Close</button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Main page                                                             */
/* ─────────────────────────────────────────────────────────────────── */
export default function EmailConfig() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [historyAccount, setHistoryAccount] = useState(null);
  const [disconnectAccount, setDisconnectAccount] = useState(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const accRes = await APIbridge.getGmailAccounts().catch(() => ({ accounts: [] }));
      setAccounts(accRes?.accounts || []);
    } catch (err) {
      setError('Could not load accounts. Check that the mailbox app is installed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAccounts(); }, [loadAccounts]);

  const handleDisconnect = async (accountName) => {
    setDisconnectAccount(
      accounts.find((acc) => String(acc.name) === String(accountName) || String(acc.id) === String(accountName))
      || { name: accountName, id: accountName }
    );
  };

  const confirmDisconnect = async () => {
    if (!disconnectAccount?.id) return;
    try {
      await APIbridge.deleteGmailAccount(disconnectAccount.id);
      setDisconnectAccount(null);
      loadAccounts();
    } catch (err) {
      setDisconnectAccount(null);
      setError(err?.response?.data?.exception || 'Failed to disconnect account.');
    }
  };

  const handleAdded = (email) => {
    setShowModal(false);
    loadAccounts();
  };

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4 flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">SETTINGS</p>
          <h1 className="text-xl font-black text-slate-900">Mail Configuration</h1>
          <p className="text-sm text-slate-500 mt-1">
            Connect one or more Gmail accounts to automatically pull emails and attachments.
          </p>
        </div>
        {accounts.length === 0 && (
          <button
            id="btn-add-gmail-account"
            onClick={() => setShowModal(true)}
            className="btn-primary flex-shrink-0"
          >
            <Plus size={15} /> Add Gmail Account
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 bg-rose-50 border border-rose-100 rounded-xl px-4 py-3 text-sm text-rose-700">
          <AlertCircle size={15} className="mt-0.5 flex-shrink-0" />
          <p className="flex-1 font-medium">{error}</p>
          <button onClick={() => setError('')} className="text-rose-400 font-bold text-xs">✕</button>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="card flex items-center gap-3 text-slate-400 text-sm">
          <RefreshCw size={15} className="animate-spin text-primary-400" /> Loading accounts…
        </div>
      ) : accounts.length === 0 ? (
        /* Empty state */
        <div className="card flex flex-col items-center gap-4 py-16">
          <div className="w-16 h-16 rounded-2xl bg-slate-50 flex items-center justify-center">
            <Mail size={28} className="text-slate-300" />
          </div>
          <div className="text-center">
            <p className="text-base font-black text-slate-500 mb-1">No Gmail accounts connected</p>
            <p className="text-sm text-slate-400">
              Click <strong className="text-primary-600">Add Gmail Account</strong> to get started.
            </p>
          </div>
          <button onClick={() => setShowModal(true)} className="btn-primary mt-2">
            <Plus size={15} /> Connect your first account
          </button>
        </div>
      ) : (
        /* Accounts grid */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {accounts.map((acc) => {
            const isConnected = acc.is_active || acc.status === 'Connected';
            return (
              <div
                key={acc.id || acc.name}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 hover:shadow-md transition-shadow relative overflow-hidden"
              >
                {/* Status stripe */}
                <div className={`absolute top-0 left-0 w-1 h-full ${isConnected ? 'bg-emerald-500' : 'bg-rose-400'}`} />

                <div className="pl-2 space-y-4">
                  {/* Account header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center flex-shrink-0">
                        <Mail size={18} className="text-red-500" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate" title={acc.label || acc.email_account}>
                          {acc.label || acc.email_account || acc.name}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">{acc.email_account}</p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-widest border flex-shrink-0 ${
                      isConnected
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                        : 'bg-rose-50 text-rose-700 border-rose-100'
                    }`}>
                      {isConnected ? 'Connected' : 'Error'}
                    </span>
                  </div>

                  {/* Filter badge */}
                  {acc.gmail_filter && acc.gmail_filter !== 'subject:"Order Acknowledgement" has:attachment' && (
                    <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-50 border border-slate-100 text-[10px] text-slate-500">
                      <Wifi size={10} className="text-primary-500" />
                      <span className="font-semibold truncate max-w-[150px]">{acc.gmail_filter}</span>
                    </div>
                  )}

                  {/* Meta */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-slate-50 rounded-lg px-3 py-2">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400 mb-0.5">Auth</p>
                      <div className="flex items-center gap-1 text-slate-700 font-semibold text-[10px]">
                        <ShieldCheck size={10} className="text-primary-400" /> OAuth 2.0
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-lg px-3 py-2">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400 mb-0.5">Last Sync</p>
                      <p className="text-slate-700 font-semibold truncate text-[9px]">
                        {acc.last_sync_at
                          ? new Date(acc.last_sync_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
                          : 'Never'}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => setEditingAccount(acc)}
                      className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold bg-slate-50 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
                      title="Edit Label/Filter"
                    >
                      <RefreshCw size={11} className="rotate-90" /> Edit
                    </button>
                    <button
                      onClick={() => setHistoryAccount(acc)}
                      className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold bg-slate-50 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
                      title="View Sync History"
                    >
                      <History size={11} /> History
                    </button>
                    <button
                      onClick={() => setShowModal(true)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold bg-slate-50 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
                    >
                      <KeyRound size={11} /> Re-auth
                    </button>
                    <button
                      onClick={() => handleDisconnect(acc.id || acc.name)}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-rose-50 text-rose-600 border border-rose-100 rounded-xl hover:bg-rose-100 transition-colors"
                      title="Disconnect"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add another (hidden if one exists) */}
          {accounts.length === 0 && (
            <div
              onClick={() => setShowModal(true)}
              className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-5 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-primary-400 hover:bg-primary-50/30 transition-all group min-h-[180px]"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center group-hover:bg-white group-hover:shadow-sm transition-all">
                <Plus size={18} className="text-slate-400 group-hover:text-primary-600 transition-colors" />
              </div>
              <p className="text-sm font-bold text-slate-400 group-hover:text-primary-700 transition-colors">
                Add Gmail Account
              </p>
            </div>
          )}
        </div>
      )}


      {/* Modals */}
      {showModal && (
        <AddAccountModal
          onComplete={handleAdded}
          onClose={() => { setShowModal(false); loadAccounts(); }}
        />
      )}

      {editingAccount && (
        <EditAccountModal
          account={editingAccount}
          onComplete={() => { setEditingAccount(null); loadAccounts(); }}
          onClose={() => setEditingAccount(null)}
        />
      )}

      {historyAccount && (
        <SyncHistoryModal
          account={historyAccount}
          onClose={() => setHistoryAccount(null)}
        />
      )}

      <ConfirmDialog
        open={!!disconnectAccount}
        title="Disconnect Gmail mailbox?"
        message="This will permanently delete un-pushed synced Gmail emails and attachments for this mailbox."
        confirmLabel="Disconnect"
        tone="rose"
        onConfirm={confirmDisconnect}
        onCancel={() => setDisconnectAccount(null)}
      />
    </div>
  );
}
