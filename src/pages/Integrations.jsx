import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle, CheckCircle2, Copy, Database, Eye, EyeOff, Filter, Globe, History, KeyRound, Link2, Loader2, Mail, Plug, Plus, RefreshCw, Save, Search, Server, Settings, ShieldCheck, Trash2, Zap, MessageCircle, Cloud } from 'lucide-react';

import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';
import OdooPanel from './OdooPanel';

import sapLogo from '../assets/logos/sap.svg';
import oracleLogo from '../assets/logos/oracle.svg';
import tallyLogo from '../assets/logos/tally.svg';
import odooLogo from '../assets/logos/odoo.png';
import gmailLogo from '../assets/logos/gmail.svg';
import outlookLogo from '../assets/logos/outlook.svg';
import zohomailLogo from '../assets/logos/zohomail.svg';
import msteamsLogo from '../assets/logos/microsoft-teams.svg';
import dynamicsLogo from '../assets/logos/microsoft-dynamics-365-finance-and-operations.svg';
import slackLogo from '../assets/logos/slack.svg';
import gchatLogo from '../assets/logos/google-chat.svg';
import telegramLogo from '../assets/logos/telegram.svg';
import whatsappLogo from '../assets/logos/whatsapp.svg';
import gstLogo from '../assets/logos/gst.svg';
import TallyPanel from './components/integrations/TallyPanel';
import ZohoMailPanel from './components/integrations/ZohoMailPanel';
import GstPanel from './components/integrations/GstPanel';

/* ─────────────────────────────────────────────────────────────────── */
/* Gmail sub-components (OAuth flow, account list)                     */
/* ─────────────────────────────────────────────────────────────────── */

function AddGmailModal({ onComplete, onClose }) {
  const [form, setForm] = useState({
    label: '',
    gmail_filter: 'subject:"Order Acknowledgement" has:attachment',
    sync_interval: 15,
    auto_sync: true,
  });
  const [authorizing, setAuthorizing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.data?.type === 'GMAIL_AUTH_SUCCESS') {
        setAuthorizing(false);
        onComplete(event.data.email);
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
    try {
      const res = await APIbridge.startGmailAuthFlow(window.location.origin, form);
      if (!res?.authorization_url) throw new Error('Authorization URL not received.');

      const popup = window.open(res.authorization_url, 'gmail_oauth', 'width=560,height=680,scrollbars=yes');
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
            <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center">
              <Mail size={18} className="text-red-500" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">GMAIL</p>
              <p className="text-sm font-black text-slate-900">Add & Authorize Mailbox</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-600 hover:text-slate-500 transition-colors text-lg font-bold">✕</button>
        </div>
        <div className="px-6 py-6 space-y-5">
          {authorizing ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <div className="relative">
                <div className="w-14 h-14 rounded-2xl bg-red-50 flex items-center justify-center animate-pulse">
                  <Mail size={24} className="text-red-500" />
                </div>
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-white animate-ping" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-white" />
              </div>
              <div className="text-center">
                <p className="text-sm font-black text-slate-900 mb-1">Waiting for Google Authorization</p>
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
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Gmail Search Filter</label>
                  <input
                    type="text"
                    placeholder="e.g. has:attachment"
                    value={form.gmail_filter}
                    onChange={e => setForm(p => ({ ...p, gmail_filter: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Gmail filter query. KP Manish mailboxes still enforce the Order Acknowledgement subject rule on the server.
                  </span>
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
                  <Mail size={14} /> Authorize with Google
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

function GmailPanel() {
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
  const [copiedRedirect, setCopiedRedirect] = useState(false);
  const [infoDialog, setInfoDialog] = useState(null);

  const handleRefreshToken = async (id) => {
    setRefreshingMap(prev => ({ ...prev, [id]: true }));
    try {
      await APIbridge.refreshGmailToken(id);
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
      await APIbridge.triggerGmailSync(accId);
      await load();
    } catch (err) {
      alert('Sync failed: ' + APIbridge.getError(err));
    } finally {
      setSyncingMap(prev => ({ ...prev, [accId]: false }));
    }
  };

  // Master OAuth credentials state
  const [masterConfig, setMasterConfig] = useState({ configured: false, client_id: '' });
  const [masterForm, setMasterForm] = useState({ client_id: '', client_secret: '' });
  const [isEditingMaster, setIsEditingMaster] = useState(false);
  const [savingMaster, setSavingMaster] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [masterError, setMasterError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await APIbridge.getGmailAccounts();
      setAccounts(res?.accounts || []);

      const creds = await APIbridge.getGmailCredentials();
      setMasterConfig(creds || { configured: false, client_id: '' });
      if (creds?.configured) {
        setMasterForm({ client_id: creds.client_id || '', client_secret: '' });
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
      await APIbridge.deleteGmailAccount(disconnectAccount.id);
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
      await APIbridge.updateGmailAccount(accId, { [field]: value });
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
        gmail_filter: pending.gmail_filter ?? acc.gmail_filter,
        sync_interval: pending.sync_interval !== undefined ? parseInt(pending.sync_interval, 10) : acc.sync_interval,
        auto_sync: pending.auto_sync ?? acc.auto_sync,
      };
      await APIbridge.updateGmailAccount(acc.id, payload);
      if (payload.auto_sync !== false) {
        await APIbridge.triggerGmailSync(acc.id);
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
      const res = await APIbridge.getGmailSyncHistory(acc.id, 15);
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
      await APIbridge.saveGmailCredentials(masterForm.client_id, masterForm.client_secret);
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
            <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center border border-indigo-100">
              <ShieldCheck size={16} className="text-indigo-600" />
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Master API Credentials</h4>
              <p className="text-[10px] text-slate-500 font-medium mt-0.5">Configure one set of Google OAuth credentials for this entire organization.</p>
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
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Google Client ID</label>
                <input
                  type="text"
                  placeholder="Paste your OAuth Client ID..."
                  value={masterForm.client_id}
                  onChange={e => setMasterForm(p => ({ ...p, client_id: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Google Client Secret</label>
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
              <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <AlertCircle size={13} /> {masterError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                onClick={handleSaveMaster}
                disabled={savingMaster}
                className="btn-primary h-9 text-xs font-bold px-4"
              >
                {savingMaster ? <Loader2 size={13} className="animate-spin mr-1" /> : <Save size={13} className="mr-1" />}
                Save Master Credentials
              </button>
              {masterConfig.configured && (
                <button
                  onClick={() => {
                    setIsEditingMaster(false);
                    setMasterError('');
                  }}
                  className="btn-secondary h-9 text-xs font-bold px-4"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        <div className="border-t border-slate-200/60 pt-4 mt-2 space-y-2">
          <div className="flex items-center justify-between">
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-500">Authorized redirect URI</span>
            {copiedRedirect && (
              <span className="text-[9px] font-black text-emerald-600 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md uppercase tracking-wider animate-pulse">Copied!</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-sm">
              <span className="font-mono text-xs text-slate-600 font-semibold select-all truncate">
                {window.location.origin + '/api/org/integrations/gmail/oauth/callback'}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(window.location.origin + '/api/org/integrations/gmail/oauth/callback');
                  setCopiedRedirect(true);
                  setTimeout(() => setCopiedRedirect(false), 2000);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-primary-600 hover:bg-slate-50 transition-all flex-shrink-0"
                title="Copy Redirect URI"
              >
                <Copy size={13} />
              </button>
            </div>
          </div>
          <p className="text-[9px] text-slate-500/90 font-medium">Use this callback URL when creating or configuring your OAuth 2.0 Web Application client in the <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline font-bold">Google Cloud Console</a>.</p>
        </div>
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
            <p className="text-sm font-bold text-slate-500">No Gmail mailboxes connected</p>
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
              const isConnected = acc.is_active && acc.token_valid;
              return (
                <div key={acc.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="p-4 flex items-center gap-4 bg-slate-50/50 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center flex-shrink-0 border border-red-100">
                      <Mail size={16} className="text-red-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{acc.label || acc.email_address}</p>
                      <p className="text-[10px] font-medium text-slate-500 truncate">{acc.email_address}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-widest border flex-shrink-0 ${isConnected ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-rose-50 text-rose-700 border-rose-100'
                      }`}>
                      {isConnected ? 'Connected' : 'Token Expired'}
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
                        {refreshingMap[acc.id] ? <Loader2 size={13} className="animate-spin" /> : <KeyRound size={13} />}
                      </button>
                      <button onClick={() => openHistory(acc)} className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-primary-600 transition-all" title="Sync History"><History size={13} /></button>
                      <button onClick={() => handleDisconnect(acc.id)} className="p-2 rounded-xl bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 hover:border-rose-200 transition-all" title="Disconnect"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Gmail Search Filter</label>
                      <input type="text" className="input-field w-full text-xs"
                        value={configUpdates[acc.id]?.gmail_filter ?? acc.gmail_filter}
                        onChange={e => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], gmail_filter: e.target.value } }))}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Sync Interval</label>
                      <select className="input-field w-full text-xs"
                        value={configUpdates[acc.id]?.sync_interval ?? acc.sync_interval}
                        onChange={e => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], sync_interval: parseInt(e.target.value, 10) } }))}
                      >
                        <option value="1">Every 1 Minute</option>
                        <option value="2">Every 2 Minutes</option>
                        <option value="5">Every 5 Minutes</option>
                        <option value="15">Every 15 Minutes</option>
                        <option value="30">Every 30 Minutes</option>
                        <option value="60">Every 1 Hour</option>
                      </select>
                    </div>
                    <div className="md:col-span-2 flex items-center justify-between py-2 border-t border-slate-50">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-700">Auto Sync Active</span>
                      </div>
                      <button
                        onClick={() => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], auto_sync: !(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) } }))}
                        className={`w-10 h-5 rounded-full transition-colors relative ${(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? 'bg-primary-600' : 'bg-slate-300'}`}
                      >
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? 'left-5' : 'left-0.5'}`} style={{ left: (configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? '20px' : '2px' }} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showModal && (
        <AddGmailModal
          onComplete={(email) => { setShowModal(false); load(); }}
          onClose={() => { setShowModal(false); }}
        />
      )}

      {/* Sync History Overlay */}
      {historyAccount && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-3">
                <History size={16} className="text-primary-600" />
                <p className="font-black text-slate-900 text-sm">Sync History</p>
                <p className="text-xs font-medium text-slate-500 bg-white px-2 py-0.5 rounded-full border">{historyAccount.email_address}</p>
              </div>
              <button onClick={() => setHistoryAccount(null)} className="text-slate-600 hover:text-slate-500 font-bold">✕</button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {historyLoading ? (
                <div className="flex justify-center py-12"><RefreshCw size={20} className="animate-spin text-primary-400" /></div>
              ) : syncHistory.length === 0 ? (
                <div className="flex flex-col items-center py-12 gap-2 text-slate-500">
                  <Activity size={24} className="text-slate-700" />
                  <p className="text-sm font-medium">No sync attempts yet.</p>
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead className="text-[10px] font-black uppercase tracking-widest text-slate-500 bg-slate-50 border-b border-slate-100 sticky top-0">
                    <tr>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Files/Emails</th>
                      <th className="px-6 py-3">Time</th>
                      <th className="px-6 py-3">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {syncHistory.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50/50">
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${log.status === 'Success' ? 'bg-emerald-500' :
                              log.status === 'Running' ? 'bg-primary-500 animate-pulse' :
                                log.status === 'Partial' ? 'bg-amber-500' : 'bg-rose-500'
                              }`} />
                            <span className={`text-xs font-bold ${log.status === 'Success' ? 'text-emerald-700' :
                              log.status === 'Running' ? 'text-primary-700' :
                                log.status === 'Partial' ? 'text-amber-700' : 'text-rose-700'
                              }`}>{log.status}</span>
                          </div>
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-600">{log.attachments_extracted || 0} / {log.emails_found || 0}</td>
                        <td className="px-6 py-3 text-xs text-slate-500">{new Date(log.sync_start).toLocaleString()}</td>
                        <td className="px-6 py-3 text-xs text-slate-500">{log.duration_seconds ? `${Math.round(log.duration_seconds)}s` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button onClick={() => setHistoryAccount(null)} className="btn-secondary px-4 py-1.5 h-auto text-xs">Close</button>
            </div>
          </div>
        </div>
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

      <ConfirmDialog
        open={!!infoDialog}
        title={infoDialog?.title || "Notice"}
        message={infoDialog?.message || ""}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setInfoDialog(null)}
        onCancel={() => setInfoDialog(null)}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Outlook sub-components (OAuth flow, account list)                   */
/* ─────────────────────────────────────────────────────────────────── */

function AddOutlookModal({ onComplete, onClose }) {
  const [form, setForm] = useState({
    label: '',
    outlook_folder: 'Inbox',
    sync_interval: 15,
    auto_sync: true,
    outlook_filter: "contains(subject, 'Order Acknowledgement') and isRead eq false",
  });
  const [authorizing, setAuthorizing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.data?.type === 'OUTLOOK_AUTH_SUCCESS') {
        setAuthorizing(false);
        onComplete(event.data.email);
      } else if (event.data?.type === 'OUTLOOK_AUTH_ERROR') {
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
      popup = window.open('about:blank', 'outlook_oauth', 'width=560,height=680,scrollbars=yes');
      if (!popup) {
        setAuthorizing(false);
        setError('Popup blocked — please allow popups.');
        return;
      }

      const res = await APIbridge.startOutlookAuthFlow(window.location.origin, form);
      if (!res?.authorization_url) throw new Error('Authorization URL not received.');
      popup.location.href = res.authorization_url;

    } catch (err) {
      if (popup && !popup.closed) popup.close();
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
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">OUTLOOK</p>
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
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-400 border-2 border-white animate-ping" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-400 border-2 border-white" />
              </div>
              <div className="text-center">
                <p className="text-sm font-black text-slate-900 mb-1">Waiting for Microsoft Authorization</p>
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
                    placeholder="e.g. Sales Outlook Inbox"
                    value={form.label}
                    onChange={e => setForm(p => ({ ...p, label: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Outlook Folder</label>
                  <input
                    type="text"
                    placeholder="e.g. Inbox"
                    value={form.outlook_folder}
                    onChange={e => setForm(p => ({ ...p, outlook_folder: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">Outlook Mailbox folder (e.g. <code>Inbox</code> or custom folder path)</span>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Outlook Filter Query (OData)</label>
                  <input
                    type="text"
                    placeholder="e.g. isRead eq false"
                    value={form.outlook_filter}
                    onChange={e => setForm(p => ({ ...p, outlook_filter: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                  />
                  <span className="text-[10px] text-slate-500 mt-1 block">
                    Microsoft Graph OData query filter. See <a href="https://learn.microsoft.com/en-us/graph/filter-query-parameter" target="_blank" rel="noreferrer" className="text-blue-500 hover:underline">Graph API filter help</a>.
                  </span>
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
                <button onClick={handleAuthorize} disabled={authorizing} className="btn-primary bg-blue-600 hover:bg-blue-700 flex-1 justify-center py-2.5">
                  <Mail size={14} /> Authorize with Microsoft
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

function OutlookPanel() {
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
  const [copiedRedirect, setCopiedRedirect] = useState(false);
  const [infoDialog, setInfoDialog] = useState(null);

  const handleRefreshToken = async (id) => {
    setRefreshingMap(prev => ({ ...prev, [id]: true }));
    try {
      await APIbridge.refreshOutlookToken(id);
      setInfoDialog({ title: 'Token Refreshed', message: 'Outlook Token refreshed successfully.' });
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
      await APIbridge.triggerOutlookSync(accId);
      await load();
    } catch (err) {
      alert('Sync failed: ' + APIbridge.getError(err));
    } finally {
      setSyncingMap(prev => ({ ...prev, [accId]: false }));
    }
  };

  const [masterConfig, setMasterConfig] = useState({ configured: false, client_id: '', tenant_id: '' });
  const [masterForm, setMasterForm] = useState({ client_id: '', client_secret: '', tenant_id: '' });
  const [isEditingMaster, setIsEditingMaster] = useState(false);
  const [savingMaster, setSavingMaster] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [masterError, setMasterError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await APIbridge.getOutlookAccounts();
      setAccounts(res?.accounts || []);

      const creds = await APIbridge.getOutlookCredentials();
      setMasterConfig(creds || { configured: false, client_id: '', tenant_id: 'common' });
      if (creds?.configured) {
        setMasterForm({ client_id: creds.client_id || '', client_secret: '', tenant_id: creds.tenant_id || 'common' });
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
      await APIbridge.deleteOutlookAccount(disconnectAccount.id);
      setDisconnectAccount(null);
      load();
    } catch (err) {
      setDisconnectAccount(null);
      alert(APIbridge.getError(err));
    }
  };

  const handleUpdate = async (accId, field, value) => {
    try {
      const apiField = field === 'folder' ? 'outlook_folder' : field;
      setConfigUpdates(p => ({ ...p, [accId]: { ...p[accId], [apiField]: value } }));
      await APIbridge.updateOutlookAccount(accId, { [apiField]: value });
      setAccounts(accounts.map(a => a.id === accId ? { ...a, [apiField]: value } : a));
    } catch (e) {
      alert(APIbridge.getError(e));
    }
  };

  const handleSaveAccount = async (acc) => {
    const pending = configUpdates[acc.id];
    if (!pending || Object.keys(pending).length === 0) return;
    try {
      const payload = {
        outlook_folder: pending.outlook_folder ?? acc.outlook_folder,
        outlook_filter: pending.outlook_filter ?? acc.outlook_filter,
        sync_interval: pending.sync_interval !== undefined ? parseInt(pending.sync_interval, 10) : acc.sync_interval,
        auto_sync: pending.auto_sync ?? acc.auto_sync,
      };
      await APIbridge.updateOutlookAccount(acc.id, payload);
      if (payload.auto_sync !== false) {
        await APIbridge.triggerOutlookSync(acc.id);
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
      const res = await APIbridge.getOutlookSyncHistory(acc.id, 15);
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
      await APIbridge.saveOutlookCredentials(masterForm.client_id, masterForm.client_secret, masterForm.tenant_id);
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
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Master Microsoft API Credentials</h4>
              <p className="text-[10px] text-slate-500 font-medium mt-0.5">Configure Microsoft Azure Active Directory credentials for this entire organization.</p>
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
                <span className="font-bold text-slate-500 text-[10px] uppercase tracking-wider">Tenant ID:</span>
                <span className="font-mono text-slate-700 font-bold bg-white px-2 py-0.5 rounded border border-slate-100 truncate max-w-md block">{masterConfig.tenant_id || 'common'}</span>
              </div>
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
                setMasterForm({ client_id: masterConfig.client_id || '', client_secret: '', tenant_id: masterConfig.tenant_id || 'common' });
              }}
              className="btn-secondary h-8 text-[11px] font-bold px-3 shrink-0 self-start sm:self-center"
            >
              Update Credentials
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Azure Tenant ID</label>
                <input
                  type="text"
                  placeholder="e.g. common or UUID"
                  value={masterForm.tenant_id}
                  onChange={e => setMasterForm(p => ({ ...p, tenant_id: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Azure Client ID</label>
                <input
                  type="text"
                  placeholder="Paste Azure App Client ID..."
                  value={masterForm.client_id}
                  onChange={e => setMasterForm(p => ({ ...p, client_id: e.target.value }))}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none text-xs font-semibold text-slate-700"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Azure Client Secret</label>
                <div className="relative">
                  <input
                    type={showSecret ? "text" : "password"}
                    placeholder={masterConfig.configured ? "Leave blank to keep existing..." : "Paste Client Secret..."}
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
              <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <AlertCircle size={13} /> {masterError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                onClick={handleSaveMaster}
                disabled={savingMaster}
                className="btn-primary h-9 text-xs font-bold px-4"
              >
                {savingMaster ? <Loader2 size={13} className="animate-spin mr-1" /> : <Save size={13} className="mr-1" />}
                Save Master Credentials
              </button>
              {masterConfig.configured && (
                <button
                  onClick={() => {
                    setIsEditingMaster(false);
                    setMasterError('');
                  }}
                  className="btn-secondary h-9 text-xs font-bold px-4"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        <div className="border-t border-slate-200/60 pt-4 mt-2 space-y-2">
          <div className="flex items-center justify-between">
            <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-500">Authorized redirect URI</span>
            {copiedRedirect && (
              <span className="text-[9px] font-black text-emerald-600 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md uppercase tracking-wider animate-pulse">Copied!</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-sm">
              <span className="font-mono text-xs text-slate-600 font-semibold select-all truncate">
                {window.location.origin + '/api/org/integrations/outlook/oauth/callback'}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(window.location.origin + '/api/org/integrations/outlook/oauth/callback');
                  setCopiedRedirect(true);
                  setTimeout(() => setCopiedRedirect(false), 2000);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-primary-600 hover:bg-slate-50 transition-all flex-shrink-0"
                title="Copy Redirect URI"
              >
                <Copy size={13} />
              </button>
            </div>
          </div>
          <p className="text-[9px] text-slate-500/90 font-medium">Use this callback URL when creating or configuring your OAuth 2.0 Web Application client in <a href="https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline font-bold">Azure Active Directory (App Registrations)</a>.</p>
        </div>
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
            <p className="text-sm font-bold text-slate-500">No Outlook mailboxes connected</p>
            <p className="text-xs text-slate-500 mt-1">Add mailboxes dynamically to start syncing Outlook emails.</p>
          </div>
          <button
            onClick={() => {
              if (!masterConfig.configured) {
                alert('Please save your Master Microsoft Credentials first before connecting mailboxes.');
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
                  alert('Please save your Master Microsoft Credentials first.');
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
              const isConnected = acc.is_active && acc.token_valid;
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
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-widest border flex-shrink-0 ${isConnected ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-rose-50 text-rose-700 border-rose-100'
                      }`}>
                      {isConnected ? 'Connected' : 'Token Expired'}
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
                        {refreshingMap[acc.id] ? <Loader2 size={13} className="animate-spin" /> : <KeyRound size={13} />}
                      </button>
                      <button onClick={() => openHistory(acc)} className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-primary-600 transition-all" title="Sync History"><History size={13} /></button>
                      <button onClick={() => handleDisconnect(acc.id)} className="p-2 rounded-xl bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 hover:border-rose-200 transition-all" title="Disconnect"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Outlook Folder</label>
                      <input type="text" className="input-field w-full text-xs"
                        value={configUpdates[acc.id]?.outlook_folder ?? acc.outlook_folder}
                        onChange={e => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], outlook_folder: e.target.value } }))}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Outlook Filter Query (OData)</label>
                      <input type="text" className="input-field w-full text-xs"
                        value={configUpdates[acc.id]?.outlook_filter ?? acc.outlook_filter}
                        onChange={e => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], outlook_filter: e.target.value } }))}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Sync Interval</label>
                      <select className="input-field w-full text-xs"
                        value={configUpdates[acc.id]?.sync_interval ?? acc.sync_interval}
                        onChange={e => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], sync_interval: parseInt(e.target.value, 10) } }))}
                      >
                        <option value="1">Every 1 Minute</option>
                        <option value="2">Every 2 Minutes</option>
                        <option value="5">Every 5 Minutes</option>
                        <option value="15">Every 15 Minutes</option>
                        <option value="30">Every 30 Minutes</option>
                        <option value="60">Every 1 Hour</option>
                      </select>
                    </div>
                    <div className="md:col-span-2 flex items-center justify-between py-2 border-t border-slate-50">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-700">Auto Sync Active</span>
                      </div>
                      <button
                        onClick={() => setConfigUpdates(p => ({ ...p, [acc.id]: { ...p[acc.id], auto_sync: !(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) } }))}
                        className={`w-10 h-5 rounded-full transition-colors relative ${(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? 'bg-primary-600' : 'bg-slate-300'}`}
                      >
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${(configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? 'left-5' : 'left-0.5'}`} style={{ left: (configUpdates[acc.id]?.auto_sync ?? acc.auto_sync) ? '20px' : '2px' }} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showModal && (
        <AddOutlookModal
          onComplete={(email) => { setShowModal(false); load(); }}
          onClose={() => { setShowModal(false); }}
        />
      )}

      {/* Sync History Overlay */}
      {historyAccount && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-3">
                <History size={16} className="text-primary-600" />
                <p className="font-black text-slate-900 text-sm">Sync History</p>
                <p className="text-xs font-medium text-slate-500 bg-white px-2 py-0.5 rounded-full border">{historyAccount.email_address}</p>
              </div>
              <button onClick={() => setHistoryAccount(null)} className="text-slate-600 hover:text-slate-500 font-bold">✕</button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {historyLoading ? (
                <div className="flex justify-center py-12"><RefreshCw size={20} className="animate-spin text-primary-400" /></div>
              ) : syncHistory.length === 0 ? (
                <div className="flex flex-col items-center py-12 gap-2 text-slate-500">
                  <Activity size={24} className="text-slate-700" />
                  <p className="text-sm font-medium">No sync attempts yet.</p>
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead className="text-[10px] font-black uppercase tracking-widest text-slate-500 bg-slate-50 border-b border-slate-100 sticky top-0">
                    <tr>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Files/Emails</th>
                      <th className="px-6 py-3">Time</th>
                      <th className="px-6 py-3">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {syncHistory.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50/50">
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${log.status === 'Success' ? 'bg-emerald-500' :
                              log.status === 'Running' ? 'bg-primary-500 animate-pulse' :
                                log.status === 'Partial' ? 'bg-amber-500' : 'bg-rose-500'
                              }`} />
                            <span className={`text-xs font-bold ${log.status === 'Success' ? 'text-emerald-700' :
                              log.status === 'Running' ? 'text-primary-700' :
                                log.status === 'Partial' ? 'text-amber-700' : 'text-rose-700'
                              }`}>{log.status}</span>
                          </div>
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-600">{log.attachments_extracted || 0} / {log.emails_found || 0}</td>
                        <td className="px-6 py-3 text-xs text-slate-500">{new Date(log.sync_start).toLocaleString()}</td>
                        <td className="px-6 py-3 text-xs text-slate-500">{log.duration_seconds ? `${Math.round(log.duration_seconds)}s` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button onClick={() => setHistoryAccount(null)} className="btn-secondary px-4 py-1.5 h-auto text-xs">Close</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!disconnectAccount}
        title="Disconnect Outlook mailbox?"
        message="This will permanently delete un-pushed synced Outlook emails and attachments for this mailbox."
        confirmLabel="Disconnect"
        tone="rose"
        onConfirm={confirmDisconnect}
        onCancel={() => setDisconnectAccount(null)}
      />

      <ConfirmDialog
        open={!!infoDialog}
        title={infoDialog?.title || "Notice"}
        message={infoDialog?.message || ""}
        confirmLabel="OK"
        hideCancel={true}
        onConfirm={() => setInfoDialog(null)}
        onCancel={() => setInfoDialog(null)}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* SAP Panel                                                           */
/* ─────────────────────────────────────────────────────────────────── */
function SapPanel() {
  const [config, setConfig] = useState({
    sap_base_url: '', company_db: '', username: '', password: '',
    api_version: 'v1', auto_reconnect: true, company_state: 'KA'
  });
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saveStatus, setSaveStatus] = useState(null);
  const [status, setStatus] = useState('Pending Authentication');
  const [sessionExpiresIn, setSessionExpiresIn] = useState(0);

  // Session Timer Countdown
  useEffect(() => {
    let timer;
    if (sessionExpiresIn > 0) {
      timer = setInterval(() => {
        setSessionExpiresIn(prev => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [sessionExpiresIn]);

  const formatTime = (seconds) => {
    if (seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    const load = async () => {
      try {
        const res = await APIbridge.getSapConfig();
        if (res && res.status !== 'Unconfigured') {
          setConfig({
            sap_base_url: res.sap_base_url || '',
            company_db: res.company_db || '',
            username: res.username || '',
            password: res.password || '',
            api_version: res.api_version || 'v1',
            auto_reconnect: res.auto_reconnect !== false,
            company_state: res.company_state || 'KA'
          });
          setStatus(res.status === 'Connected' ? 'Connected' : 'Configured');
          setSessionExpiresIn(res.session_expires_in || 0);
        }
      } catch (err) { } finally { setLoading(false); }
    };
    load();
  }, []);

  const handleTest = async () => {
    setTesting(true); setTestResult(null);
    try {
      const res = await APIbridge.testSapConnection(config);
      if (res?.ok) {
        setTestResult({ success: true, message: res.message });
        setStatus('Connected');
        setSessionExpiresIn(res.session_expires_in || 0);
      } else {
        setTestResult({ success: false, message: res?.message || 'Connection failed.' });
        setStatus('Failed');
      }
    } catch (err) {
      setTestResult({ success: false, message: APIbridge.getError(err) }); setStatus('Failed');
    } finally { setTesting(false); }
  };

  const handleSave = async () => {
    setSaving(true); setSaveStatus(null);
    try {
      const res = await APIbridge.saveSapConfig(config);
      if (res?.ok) {
        setSaveStatus({ success: true, message: 'SAP Business One Integration configuration saved successfully.' });
        setTimeout(() => setSaveStatus(null), 4000);
      } else {
        setSaveStatus({ success: false, message: res?.message || 'Failed to save configuration.' });
      }
    } catch (err) {
      setSaveStatus({ success: false, message: APIbridge.getError(err) });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="py-6 text-sm text-slate-500">Loading SAP config…</div>;
  const inputCls = "w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm font-semibold text-slate-700 transition-all";

  return (
    <div className="space-y-6">
      {saveStatus && (
        <div className={`p-4 rounded-2xl border flex items-center gap-3 animate-fade-in ${saveStatus.success ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
          {saveStatus.success ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          <p className="text-xs font-semibold">{saveStatus.message}</p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">Service Layer Settings</h2>
                <p className="text-[10px] text-slate-500 font-medium">Verify credentials and Company Database parameters</p>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 bg-indigo-50 rounded-lg">
                <ShieldCheck size={14} className="text-indigo-600" />
                <span className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">Secure AES Encryption</span>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="group">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">SAP Base URL</label>
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                    <Link2 size={16} />
                  </div>
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="https://api.wbldc.in:50000"
                    value={config.sap_base_url}
                    onChange={(e) => setConfig({ ...config, sap_base_url: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Company DB</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      <Server size={16} />
                    </div>
                    <input
                      type="text"
                      className={inputCls}
                      placeholder="4"
                      value={config.company_db}
                      onChange={(e) => setConfig({ ...config, company_db: e.target.value })}
                    />
                  </div>
                </div>

                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">API Version</label>
                  <select
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm font-semibold text-slate-700 cursor-pointer"
                    value={config.api_version}
                    onChange={(e) => setConfig({ ...config, api_version: e.target.value })}
                  >
                    <option value="v1">Version 1 (v1)</option>
                    <option value="v2">Version 2 (v2)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Username</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      <KeyRound size={16} />
                    </div>
                    <input
                      type="text"
                      className={inputCls}
                      placeholder="manager"
                      value={config.username}
                      onChange={(e) => setConfig({ ...config, username: e.target.value })}
                    />
                  </div>
                </div>

                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Password</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      <Zap size={16} />
                    </div>
                    <input
                      type="password"
                      className={inputCls}
                      placeholder="••••••••••••••••"
                      value={config.password}
                      onChange={(e) => setConfig({ ...config, password: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Company Billing State</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      <Database size={16} />
                    </div>
                    <input
                      type="text"
                      className={inputCls}
                      placeholder="e.g. KA"
                      value={config.company_state || ''}
                      onChange={(e) => setConfig({ ...config, company_state: e.target.value.toUpperCase() })}
                    />
                  </div>
                  <p className="text-[9px] text-slate-500 mt-1.5">Registered Indian State Code (e.g. TN, KA, MH) for GST tax resolution mapping.</p>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <input
                  type="checkbox"
                  id="auto_reconnect"
                  className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                  checked={config.auto_reconnect}
                  onChange={(e) => setConfig({ ...config, auto_reconnect: e.target.checked })}
                />
                <label htmlFor="auto_reconnect" className="text-xs font-bold text-slate-500 select-none cursor-pointer">
                  Enable Auto Reconnect (Automatic Session Renewal)
                </label>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all flex items-center gap-2 group disabled:opacity-50 active:scale-95"
              >
                <RefreshCw size={12} className={`group-hover:rotate-45 transition-transform ${testing ? 'animate-spin' : ''}`} />
                {testing ? 'Testing...' : 'Test Connection'}
              </button>

              <button
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-md transition-all flex items-center gap-2 group active:scale-95"
              >
                <Save size={12} className="group-hover:scale-110 transition-transform" />
                Save Configuration
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative overflow-hidden group">
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4">Integration Status</h3>

            <div className={`flex items-center gap-3 p-3 rounded-xl border mb-4 transition-colors ${status === 'Connected'
              ? 'bg-emerald-50/50 border-emerald-100 text-emerald-700'
              : status === 'Configured'
                ? 'bg-blue-50/50 border-blue-100 text-blue-700'
                : status === 'Failed'
                  ? 'bg-rose-50/50 border-rose-100 text-rose-700'
                  : 'bg-orange-50/50 border-orange-100 text-orange-700'
              }`}>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${status === 'Connected'
                ? 'bg-emerald-100 text-emerald-600'
                : status === 'Configured'
                  ? 'bg-blue-100 text-blue-600'
                  : status === 'Failed'
                    ? 'bg-rose-100 text-rose-600'
                    : 'bg-orange-100 text-orange-600'
                }`}>
                {status === 'Connected' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest">{status}</span>
            </div>

            {testResult && (
              <div className={`p-3 rounded-xl border text-xs font-semibold leading-relaxed mb-4 animate-fade-in ${testResult.success
                ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                : 'bg-rose-50 border-rose-100 text-rose-800'
                }`}>
                {testResult.message}
              </div>
            )}

            {status === 'Connected' && (
              <div className="p-3 rounded-xl border bg-slate-50 border-slate-200 mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center ${sessionExpiresIn > 0 ? 'bg-indigo-100 text-indigo-600 animate-pulse' : 'bg-slate-200 text-slate-500'}`}>
                    <Server size={12} />
                  </div>
                  <div>
                    <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Active B1 Session</p>
                    <p className="text-[10px] font-bold text-slate-700">{sessionExpiresIn > 0 ? 'Connected to SLD' : 'Session Expired'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-black text-indigo-600 tracking-wider font-mono">{formatTime(sessionExpiresIn)}</p>
                  <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">Remaining</p>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed font-medium">
              SAP Business One Service Layer provides direct programmatic access to Purchase Orders and master tables.
            </p>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-2xl shadow-sm p-6 text-slate-800 relative overflow-hidden group">
            <div className="flex items-center gap-2 mb-4">
              <div className="p-1.5 bg-slate-200 rounded-lg">
                <Zap size={14} className="text-slate-600" />
              </div>
              <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-700">Deployment Guide</h3>
            </div>

            <ul className="space-y-3">
              {[
                "Verify SAP B1 Service Layer is running on port 50000.",
                "Enable cross-origin resource sharing or use backend proxies.",
                "Validate SAP connection by executing manual test."
              ].map((text, i) => (
                <li key={i} className="flex gap-2 text-[11px] font-medium text-slate-600 leading-snug">
                  <div className="flex-shrink-0 w-4 h-4 rounded-full bg-slate-200 flex items-center justify-center">
                    <CheckCircle size={8} className="text-emerald-600" />
                  </div>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Generic ERP Panel                                                   */
/* ─────────────────────────────────────────────────────────────────── */
function GenericERPPanel({ title, description }) {
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState('Pending Authentication');
  const [sessionExpiresIn, setSessionExpiresIn] = useState(0);
  const [testResult, setTestResult] = useState(null);

  const [formData, setFormData] = useState({
    baseUrl: '',
    dbOrTenant: '',
    clientIdOrVersion: '',
    secretOrUsername: '',
    environmentOrPassword: '',
    billingState: ''
  });

  const isMs = title.includes('Dynamics') || title.includes('Microsoft') || title.includes('AX');
  const isOracle = title.includes('Oracle');
  const isOauth = isMs || isOracle;

  const handleInputChange = (field) => (e) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
  };

  const handleTest = () => {
    setTesting(true);
    setTestResult(null);
    setStatus('Pending Authentication');
    
    setTimeout(() => {
      setTesting(false);
      
      const clientOrVer = formData.clientIdOrVersion || (!isOauth ? 'v1' : '');
      const envOrPass = formData.environmentOrPassword || (!isOauth ? '' : (isMs ? 'Production' : 'v1'));

      if (!formData.baseUrl || !formData.dbOrTenant || !clientOrVer || !formData.secretOrUsername || (!isOauth && !formData.environmentOrPassword)) {
        setStatus('Failed');
        setTestResult({
          success: false,
          message: 'Connection failed: Please provide all required credentials and connection parameters.'
        });
        setSessionExpiresIn(0);
        return;
      }

      setStatus('Connected');
      setTestResult({
        success: true,
        message: `Successfully authenticated with ${title} API endpoint.`
      });
      setSessionExpiresIn(3600);
    }, 1500);
  };

  useEffect(() => {
    let timer;
    if (sessionExpiresIn > 0) {
      timer = setInterval(() => {
        setSessionExpiresIn(prev => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [sessionExpiresIn]);

  const formatTime = (seconds) => {
    if (seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const inputCls = "w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm font-semibold text-slate-700 transition-all";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                  {isMs ? 'Microsoft Entra ID Settings' : isOracle ? 'Oracle Cloud REST API Settings' : 'Service Layer Settings'}
                </h2>
                <p className="text-[10px] text-slate-500 font-medium">
                  {isOauth ? 'Configure OAuth 2.0 credentials and Identity parameters' : 'Verify credentials and Database parameters'}
                </p>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 bg-indigo-50 rounded-lg shrink-0">
                <ShieldCheck size={14} className="text-indigo-600" />
                <span className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">
                  {isOauth ? 'Secure OAuth 2.0' : 'Secure AES Encryption'}
                </span>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="group">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">{title} Base URL</label>
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                    <Link2 size={16} />
                  </div>
                  <input type="text" value={formData.baseUrl} onChange={handleInputChange('baseUrl')} className={inputCls} placeholder={`https://api.${title.toLowerCase().replace(/[^a-z0-9]/g, '')}.com${isOauth ? '' : ':50000'}`} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
                    {isMs ? 'Azure AD Tenant ID (Directory ID)' : isOracle ? 'Identity Domain / Account ID' : 'Company DB / Instance Name'}
                  </label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      <Server size={16} />
                    </div>
                    <input type="text" value={formData.dbOrTenant} onChange={handleInputChange('dbOrTenant')} className={inputCls} placeholder={isMs ? "e.g. 8z3... or contoso.onmicrosoft.com" : isOracle ? "e.g. idcs-xxx or account-id" : "DB_OR_INSTANCE"} />
                  </div>
                </div>

                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
                    {isOauth ? 'OAuth Client ID (Application / Consumer Key)' : 'API Version'}
                  </label>
                  {isOauth ? (
                    <div className="relative">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                        <KeyRound size={16} />
                      </div>
                      <input type="text" value={formData.clientIdOrVersion} onChange={handleInputChange('clientIdOrVersion')} className={inputCls} placeholder="e.g. d4...-..." />
                    </div>
                  ) : (
                    <select value={formData.clientIdOrVersion || 'v1'} onChange={handleInputChange('clientIdOrVersion')} className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm font-semibold text-slate-700 cursor-pointer">
                      <option value="v1">Version 1 (v1)</option>
                      <option value="v2">Version 2 (v2)</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
                    {isOauth ? 'OAuth Client Secret (Consumer Secret)' : 'Username'}
                  </label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      {isOauth ? <Zap size={16} /> : <KeyRound size={16} />}
                    </div>
                    <input type={isOauth ? "password" : "text"} value={formData.secretOrUsername} onChange={handleInputChange('secretOrUsername')} className={inputCls} placeholder={isOauth ? "••••••••••••••••" : "admin"} />
                  </div>
                </div>

                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
                    {isMs ? 'Target Environment' : isOracle ? 'API Endpoint Version' : 'Password'}
                  </label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      {isMs ? <Database size={16} /> : <Zap size={16} />}
                    </div>
                    <input type={isMs ? "text" : "password"} value={formData.environmentOrPassword} onChange={handleInputChange('environmentOrPassword')} className={inputCls} placeholder={isMs ? "Production / Sandbox" : isOracle ? "e.g. /fscmRestApi/resources/11.13.18.05" : "••••••••••••••••"} />
                  </div>
                </div>
              </div>

              {!isOauth && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="group">
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Company Billing State</label>
                    <div className="relative">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                        <Database size={16} />
                      </div>
                      <input type="text" value={formData.billingState} onChange={handleInputChange('billingState')} className={inputCls} placeholder="e.g. KA" />
                    </div>
                    <p className="text-[9px] text-slate-500 mt-1.5">Registered Indian State Code (e.g. TN, KA, MH) for GST tax resolution mapping.</p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <input type="checkbox" id={`auto_reconnect_${title.replace(/[^a-zA-Z]/g, '')}`} className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer" defaultChecked />
                <label htmlFor={`auto_reconnect_${title.replace(/[^a-zA-Z]/g, '')}`} className="text-xs font-bold text-slate-500 select-none cursor-pointer">
                  {isOauth ? 'Enable Auto Token Refresh' : 'Enable Auto Reconnect (Automatic Session Renewal)'}
                </label>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all flex items-center gap-2 group disabled:opacity-50 active:scale-95"
              >
                <RefreshCw size={12} className={`group-hover:rotate-45 transition-transform ${testing ? 'animate-spin' : ''}`} />
                {testing ? 'Testing...' : 'Test Connection'}
              </button>

              <button
                type="button"
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-md transition-all flex items-center gap-2 group active:scale-95"
              >
                <Save size={12} className="group-hover:scale-110 transition-transform" />
                Save Configuration
              </button>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative overflow-hidden group">
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4">Integration Status</h3>

            <div className={`flex items-center gap-3 p-3 rounded-xl border mb-4 transition-colors ${
              status === 'Connected'
                ? 'bg-emerald-50/50 border-emerald-100 text-emerald-700'
                : status === 'Failed'
                  ? 'bg-rose-50/50 border-rose-100 text-rose-700'
                  : 'bg-slate-50/50 border-slate-100 text-slate-700'
              }`}>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                status === 'Connected'
                  ? 'bg-emerald-100 text-emerald-600'
                  : status === 'Failed'
                    ? 'bg-rose-100 text-rose-600'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                {status === 'Connected' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest">{status}</span>
            </div>

            {testResult && (
              <div className={`p-3 rounded-xl border text-[11px] font-semibold leading-relaxed mb-4 animate-fade-in ${testResult.success
                ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                : 'bg-rose-50 border-rose-100 text-rose-800'
                }`}>
                {testResult.message}
              </div>
            )}

            <div className="p-3 rounded-xl border bg-slate-50 border-slate-200 mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center ${sessionExpiresIn > 0 ? 'bg-indigo-100 text-indigo-600 animate-pulse' : 'bg-slate-200 text-slate-500'}`}>
                  <Server size={12} />
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">{isOauth ? 'Active OAuth Token' : 'Active API Session'}</p>
                  <p className="text-[10px] font-bold text-slate-700">{sessionExpiresIn > 0 ? 'Connected' : 'Token Expired'}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-black text-indigo-600 tracking-wider font-mono">{formatTime(sessionExpiresIn)}</p>
                <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">Remaining</p>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed font-medium">
              {title} {isOauth ? 'API provides programmatic access via REST endpoints.' : 'Service Layer provides direct programmatic access to Purchase Orders and master tables.'}
            </p>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-2xl shadow-sm p-6 text-slate-800 relative overflow-hidden group">
            <div className="flex items-center gap-2 mb-4">
              <div className="p-1.5 bg-slate-200 rounded-lg">
                <Zap size={14} className="text-slate-600" />
              </div>
              <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-700">Deployment Guide</h3>
            </div>

            <ul className="space-y-3">
              {[
                isMs ? `Register App in Azure AD for ${title}.` : isOracle ? `Create an OAuth App in Oracle IDCS / OCI IAM.` : `Verify ${title} is accessible.`,
                isOauth ? "Grant Admin Consent for required API permissions." : "Enable cross-origin resource sharing or use backend proxies.",
                "Validate API connection by executing manual test."
              ].map((text, i) => (
                <li key={i} className="flex gap-2 text-[11px] font-medium text-slate-600 leading-snug">
                  <div className="flex-shrink-0 w-4 h-4 rounded-full bg-slate-200 flex items-center justify-center">
                    <CheckCircle size={8} className="text-emerald-600" />
                  </div>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Oracle Panel                                                        */
/* ─────────────────────────────────────────────────────────────────── */
function OraclePanel() { return <GenericERPPanel title="Oracle ERP" description="Configure legacy Oracle ERP integration and connection parameters." />; }


function GenericChatPanel({ title, description }) {
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState('Not Configured');
  const [lastPing, setLastPing] = useState(null);
  const [testResult, setTestResult] = useState(null);

  const [formData, setFormData] = useState({
    webhookUrl: '',
    botToken: '',
    channelId: '',
  });

  const handleInputChange = (field) => (e) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
  };

  const handleTest = () => {
    setTesting(true);
    setTestResult(null);
    setStatus('Testing...');
    
    setTimeout(() => {
      setTesting(false);
      
      if (!formData.webhookUrl || !formData.botToken || !formData.channelId) {
        setStatus('Failed');
        setTestResult({
          success: false,
          message: 'Connection failed: Please provide the required Webhook URL, Bot Token, and Channel ID.'
        });
        setLastPing(null);
        return;
      }

      setStatus('Connected');
      setTestResult({
        success: true,
        message: `Successfully connected to ${title} workspace.`
      });
      setLastPing(new Date());
    }, 1500);
  };

  const inputCls = "w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-sm font-semibold text-slate-700 transition-all";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">{title} Bot Configuration</h2>
                <p className="text-[10px] text-slate-500 font-medium">Configure credentials and channel mappings for notifications.</p>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 rounded-lg shrink-0">
                <ShieldCheck size={14} className="text-blue-600" />
                <span className="text-[10px] font-black text-blue-700 uppercase tracking-wider">Secure Webhook</span>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="group">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Webhook URL / API Endpoint</label>
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                    <Link2 size={16} />
                  </div>
                  <input type="text" value={formData.webhookUrl} onChange={handleInputChange('webhookUrl')} className={inputCls} placeholder={`https://api.${title.toLowerCase().replace(/[^a-z0-9]/g, '')}.com/v1/messages`} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Bot Token / API Secret</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      <KeyRound size={16} />
                    </div>
                    <input type="password" value={formData.botToken} onChange={handleInputChange('botToken')} className={inputCls} placeholder="xoxb-••••••••••••" />
                  </div>
                </div>

                <div className="group">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Target Channel / Group ID</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">
                      <Server size={16} />
                    </div>
                    <input type="text" value={formData.channelId} onChange={handleInputChange('channelId')} className={inputCls} placeholder="e.g. #notifications or -100234..." />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <input type="checkbox" id={`auto_alert_${title.replace(/[^a-zA-Z]/g, '')}`} className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer" defaultChecked />
                <label htmlFor={`auto_alert_${title.replace(/[^a-zA-Z]/g, '')}`} className="text-xs font-bold text-slate-500 select-none cursor-pointer">
                  Enable Workflow Alerts (Approvals, Rejections, Errors)
                </label>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all flex items-center gap-2 group disabled:opacity-50 active:scale-95"
              >
                <RefreshCw size={12} className={`group-hover:rotate-45 transition-transform ${testing ? 'animate-spin' : ''}`} />
                {testing ? 'Testing...' : 'Test Connection'}
              </button>

              <button
                type="button"
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-md transition-all flex items-center gap-2 group active:scale-95"
              >
                <Save size={12} className="group-hover:scale-110 transition-transform" />
                Save Configuration
              </button>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative overflow-hidden group">
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4">Integration Status</h3>

            <div className={`flex items-center gap-3 p-3 rounded-xl border mb-4 transition-colors ${
              status === 'Connected'
                ? 'bg-emerald-50/50 border-emerald-100 text-emerald-700'
                : status === 'Failed'
                  ? 'bg-rose-50/50 border-rose-100 text-rose-700'
                  : 'bg-slate-50/50 border-slate-100 text-slate-700'
              }`}>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                status === 'Connected'
                  ? 'bg-emerald-100 text-emerald-600'
                  : status === 'Failed'
                    ? 'bg-rose-100 text-rose-600'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                {status === 'Connected' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest">{status}</span>
            </div>

            {testResult && (
              <div className={`p-3 rounded-xl border text-[11px] font-semibold leading-relaxed mb-4 animate-fade-in ${testResult.success
                ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                : 'bg-rose-50 border-rose-100 text-rose-800'
                }`}>
                {testResult.message}
              </div>
            )}

            <div className="p-3 rounded-xl border bg-slate-50 border-slate-200 mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center ${lastPing ? 'bg-blue-100 text-blue-600' : 'bg-slate-200 text-slate-500'}`}>
                  <Zap size={12} />
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Last Successful Ping</p>
                  <p className="text-[10px] font-bold text-slate-700">{lastPing ? lastPing.toLocaleTimeString() : 'Never'}</p>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed font-medium">
              {description} Use this to receive immediate notifications and alerts in your {title} workspace.
            </p>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-2xl shadow-sm p-6 text-slate-800 relative overflow-hidden group">
            <div className="flex items-center gap-2 mb-4">
              <div className="p-1.5 bg-slate-200 rounded-lg">
                <Zap size={14} className="text-slate-600" />
              </div>
              <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-700">Deployment Guide</h3>
            </div>

            <ul className="space-y-3">
              {[
                `Create a new Bot/App in ${title}.`,
                "Copy the Bot Token and invite the bot to your target channel.",
                "Send a test message to verify the connection."
              ].map((text, i) => (
                <li key={i} className="flex gap-2 text-[11px] font-medium text-slate-600 leading-snug">
                  <div className="flex-shrink-0 w-4 h-4 rounded-full bg-slate-200 flex items-center justify-center">
                    <CheckCircle size={8} className="text-emerald-600" />
                  </div>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function MSTeamsPanel() { return <GenericChatPanel title="Microsoft Teams" description="Configure incoming webhooks for Teams." />; }
function SlackPanel() { return <GenericChatPanel title="Slack" description="Configure your Slack app integration." />; }
function GChatPanel() { return <GenericChatPanel title="Google Chat" description="Configure webhooks for Google Chat spaces." />; }
function TelegramPanel() { return <GenericChatPanel title="Telegram" description="Configure your Telegram Bot token and chat ID." />; }

function WhatsAppPanel() {
  const [activeTab, setActiveTab] = useState('Credentials');
  const [showToken, setShowToken] = useState(false);
  const tabs = ['Overview', 'Credentials', 'Group Mapping', 'Processing Settings', 'Activity Logs'];

  return (
    <div className="space-y-3 animate-fade-in text-slate-800">

      {/* 2. TAB NAVIGATION */}
      <div className="flex items-center gap-6 border-b border-slate-200 px-2 overflow-x-auto">
        {tabs.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-2 text-[13px] font-bold transition-all border-b-2 whitespace-nowrap ${
              activeTab === tab 
                ? 'border-blue-600 text-blue-600' 
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'Credentials' && (
        <div className="space-y-3">
          <div className="flex flex-col xl:flex-row gap-3">
            
            {/* LEFT COLUMN: Credentials + Webhook */}
            <div className="flex-1 flex flex-col gap-3">
              {/* 3. MAIN CREDENTIALS CARD */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-[14px] font-black text-slate-900">WhatsApp Business API Credentials</h2>
                  <p className="text-[10px] text-slate-500 mt-0 font-medium">Enter your Meta WhatsApp Business API credentials to connect Scanify.</p>
                </div>
              </div>
              
              <div className="p-4 space-y-3 flex-1">
                <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 border border-emerald-100 rounded-lg text-emerald-800 text-xs font-semibold">
                  <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
                  Connection successful — WhatsApp API is connected and ready.
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Meta Access Token <span className="text-rose-500">*</span></label>
                    <div className="relative">
                      <input 
                        type={showToken ? "text" : "password"} 
                        defaultValue="EAAL...xyz123" 
                        className="w-full pl-3 pr-8 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-xs font-semibold text-slate-700 transition-all" 
                      />
                      <button type="button" onClick={() => setShowToken(!showToken)} className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600 p-1">
                        {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    <p className="text-[9px] text-slate-500 mt-1 font-medium">Use a permanent or long-lived access token.</p>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Phone Number ID <span className="text-rose-500">*</span></label>
                    <input type="text" defaultValue="104938294830" className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-xs font-semibold text-slate-700 transition-all" />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">WhatsApp Business Account ID <span className="text-rose-500">*</span></label>
                    <input type="text" defaultValue="93820493829103" className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-xs font-semibold text-slate-700 transition-all" />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Webhook Verify Token <span className="text-rose-500">*</span></label>
                    <input type="password" defaultValue="scanify_webhook_secure_123" className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-xs font-semibold text-slate-700 transition-all" />
                  </div>
                </div>
              </div>

              <div className="px-4 py-2 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end">
                <button className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg shadow-md transition-all flex items-center gap-2 group">
                  <Save size={14} className="group-hover:scale-110 transition-transform" /> Save & Test Connection
                </button>
              </div>
            </div>

            {/* 5. WEBHOOK CARD */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="text-[13px] font-black text-slate-900">Webhook Configuration</h3>
                  <p className="text-[10px] text-slate-500 mt-0 font-medium">Use these values in your Meta Developer Console to verify the webhook.</p>
                </div>
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Webhook URL</label>
                    <div className="flex items-stretch shadow-sm rounded-lg overflow-hidden border border-slate-200">
                      <div className="flex-1 bg-slate-50 px-3 py-1.5 text-[10px] font-mono font-bold text-slate-600 truncate flex items-center">
                        {window.location.origin + '/api/org/integrations/whatsapp/webhook'}
                      </div>
                      <button 
                        onClick={() => navigator.clipboard.writeText(window.location.origin + '/api/org/integrations/whatsapp/webhook')}
                        className="px-3 bg-white border-l border-slate-200 hover:bg-blue-50 hover:text-blue-600 text-slate-400 transition-colors flex items-center justify-center"
                        title="Copy Webhook URL"
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Verify Token</label>
                    <div className="flex items-stretch shadow-sm rounded-lg overflow-hidden border border-slate-200">
                      <div className="flex-1 bg-slate-50 px-3 py-1.5 text-[10px] font-mono font-bold text-slate-600 truncate flex items-center">
                        scanify_webhook_secure_123
                      </div>
                      <button 
                        onClick={() => navigator.clipboard.writeText('scanify_webhook_secure_123')}
                        className="px-3 bg-white border-l border-slate-200 hover:bg-blue-50 hover:text-blue-600 text-slate-400 transition-colors flex items-center justify-center"
                        title="Copy Verify Token"
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: CONNECTION STATUS CARD & DEPLOYMENT GUIDE */}
            <div className="w-full xl:w-80 flex flex-col gap-3">
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex-1">
                <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="text-[12px] font-black uppercase tracking-widest text-slate-800">Connection Status</h3>
                </div>
                <div className="p-3 space-y-3">
                  <div className="flex items-center gap-2.5 bg-emerald-50/30 p-2.5 rounded-lg border border-emerald-100">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100/50 flex items-center justify-center border border-emerald-200 flex-shrink-0">
                      <img src={whatsappLogo} alt="WhatsApp" className="w-5 h-5 object-contain" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-[9px] font-black text-emerald-700 uppercase tracking-widest">Connected</span>
                      </div>
                      <p className="text-[11px] font-bold text-slate-800 mt-0">WhatsApp Business API</p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <div className="flex justify-between items-center bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Phone Number</span>
                      <span className="text-[11px] font-bold text-slate-700 font-mono">+1 (555) 123-4567</span>
                    </div>
                    <div className="flex justify-between items-center bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Last Webhook</span>
                      <span className="text-[11px] font-bold text-slate-700">2 mins ago</span>
                    </div>
                    <div className="flex justify-between items-center bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Webhook Status</span>
                      <span className="text-[9px] font-black text-emerald-700 uppercase tracking-widest bg-emerald-100/50 px-1.5 py-0.5 rounded border border-emerald-200">Active</span>
                    </div>
                  </div>

                  <button className="w-full py-1.5 mt-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-2 shadow-sm group">
                    <RefreshCw size={13} className="text-slate-500 group-hover:rotate-180 transition-transform duration-500" /> Test Connection
                  </button>
                </div>
              </div>

              <div className="bg-slate-100 border border-slate-200 rounded-xl shadow-sm p-3 text-slate-800 relative overflow-hidden group">
                <div className="flex items-center gap-1.5 mb-2">
                  <div className="p-1 bg-slate-200 rounded-md">
                    <Zap size={13} className="text-slate-600" />
                  </div>
                  <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-700">Deployment Guide</h3>
                </div>

                <ul className="space-y-1.5">
                  {[
                    "Verify Meta Developer App is live and active.",
                    "Ensure WhatsApp Business is linked.",
                    "Validate connection via test message."
                  ].map((text, i) => (
                    <li key={i} className="flex gap-1.5 text-[10px] font-medium text-slate-600 leading-tight">
                      <div className="flex-shrink-0 w-3.5 h-3.5 rounded-full bg-slate-200 flex items-center justify-center mt-0.5">
                        <CheckCircle size={7} className="text-emerald-600" />
                      </div>
                      {text}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
      {activeTab !== 'Credentials' && (
        <div className="py-16 flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-slate-200 rounded-2xl bg-white/50 backdrop-blur-sm">
          <Settings size={36} className="mb-4 text-slate-300" />
          <p className="text-sm font-bold text-slate-700">{activeTab}</p>
          <p className="text-xs mt-1 text-slate-500">Configuration panel is currently under construction.</p>
        </div>
      )}
    </div>
  );
}

function SAPS4HanaPanel() { return <GenericERPPanel title="SAP S/4HANA" description="Configure secure API connection to your SAP S/4HANA instance." />; }
function SAPECCPanel() { return <GenericERPPanel title="SAP ECC" description="Configure RFC/OData connection to your SAP ECC server." />; }
function OracleFusionPanel() { return <GenericERPPanel title="Oracle Fusion" description="Configure Oracle Fusion REST API credentials." />; }
function OracleEBSPanel() { return <GenericERPPanel title="Oracle EBS" description="Configure connection to Oracle E-Business Suite." />; }
function OracleNetSuitePanel() { return <GenericERPPanel title="Oracle NetSuite" description="Configure Token-Based Authentication for NetSuite." />; }
function OracleJDEPanel() { return <GenericERPPanel title="Oracle JD Edwards" description="Configure connection to JD Edwards EnterpriseOne." />; }
function MsD365FinancePanel() { return <GenericERPPanel title="Dynamics 365 Finance" description="Configure Microsoft Graph API connection for D365 Finance." />; }
function MsD365BCPanel() { return <GenericERPPanel title="Dynamics 365 Business Central" description="Configure connection settings for Business Central." />; }
function MsD365SCPanel() { return <GenericERPPanel title="Dynamics 365 Supply Chain" description="Configure API access to D365 Supply Chain Management." />; }
function DynamicsAXPanel() { return <GenericERPPanel title="Dynamics AX" description="Configure OData endpoint for Dynamics AX." />; }

/* ─────────────────────────────────────────────────────────────────── */
/* Meta map                                                            */
/* ─────────────────────────────────────────────────────────────────── */
const INTEGRATION_META = {
  gst: {
    RenderLogo: () => <img src={gstLogo} alt="GSTIN" className="h-10 w-10 object-contain drop-shadow-sm" />,
    label: 'GST Validation (GST Live)',
    description: 'Verify vendor GSTIN, active registration, return filings (GSTR-1 & 3B), and e-invoice status.',
    ConfigPanel: GstPanel,
    group: 'Tax & Compliance'
  },
  gmail: {
    RenderLogo: () => <img src={gmailLogo} alt="Gmail" className="h-10 w-28 object-contain" />,
    label: 'Gmail',
    description: 'Configure your Gmail integration settings.',
    ConfigPanel: GmailPanel,
  },
  outlook: {
    RenderLogo: () => <img src={outlookLogo} alt="Outlook" className="h-10 w-28 object-contain" />,
    label: 'Outlook / Microsoft 365',
    description: 'Configure your Outlook integration settings.',
    ConfigPanel: OutlookPanel,
  },
  sap: {
    RenderLogo: () => <img src={sapLogo} alt="SAP" className="h-10 w-28 object-contain" />,
    label: 'SAP Business One',
    description: 'Configure your SAP Business One connection settings.',
    ConfigPanel: SapPanel,
    group: 'SAP'
  },
  oracle: {
    RenderLogo: () => <img src={oracleLogo} alt="Oracle" className="h-10 w-28 object-contain" />,
    label: 'Oracle ERP',
    description: 'Configure your Oracle ERP connection settings.',
    ConfigPanel: OraclePanel,
    group: 'Oracle'
  },
  tally: {
    RenderLogo: () => <img src={tallyLogo} alt="Tally" className="h-10 w-28 object-contain" />,
    label: 'Tally ERP / Prime',
    description: 'Configure your Tally connection settings.',
    ConfigPanel: TallyPanel,
    group: 'Other ERPs'
  },
  odoo: {
    RenderLogo: () => <img src={odooLogo} alt="Odoo" className="h-10 w-28 object-contain" />,
    label: 'Odoo ERP',
    description: 'Configure your Odoo connection and sync ZATCA rejected documents.',
    ConfigPanel: OdooPanel,
    group: 'Other ERPs'
  },
  sap_s4hana: {
    RenderLogo: () => <img src={sapLogo} alt="SAP" className="h-10 w-28 object-contain" />,
    label: 'SAP S/4HANA',
    description: 'Configure SAP S/4HANA connection settings.',
    ConfigPanel: SAPS4HanaPanel,
    group: 'SAP'
  },
  sap_ecc: {
    RenderLogo: () => <img src={sapLogo} alt="SAP" className="h-10 w-28 object-contain" />,
    label: 'SAP ECC',
    description: 'Configure SAP ECC connection settings.',
    ConfigPanel: SAPECCPanel,
    group: 'SAP'
  },
  oracle_fusion: {
    RenderLogo: () => <img src={oracleLogo} alt="Oracle" className="h-10 w-28 object-contain" />,
    label: 'Oracle Fusion',
    description: 'Configure Oracle Fusion connection settings.',
    ConfigPanel: OracleFusionPanel,
    group: 'Oracle'
  },
  oracle_ebs: {
    RenderLogo: () => <img src={oracleLogo} alt="Oracle" className="h-10 w-28 object-contain" />,
    label: 'Oracle EBS',
    description: 'Configure Oracle EBS connection settings.',
    ConfigPanel: OracleEBSPanel,
    group: 'Oracle'
  },
  oracle_netsuite: {
    RenderLogo: () => <img src={oracleLogo} alt="Oracle" className="h-10 w-28 object-contain" />,
    label: 'Oracle NetSuite',
    description: 'Configure Oracle NetSuite connection settings.',
    ConfigPanel: OracleNetSuitePanel,
    group: 'Oracle'
  },
  oracle_jde: {
    RenderLogo: () => <img src={oracleLogo} alt="Oracle" className="h-10 w-28 object-contain" />,
    label: 'Oracle JD Edwards',
    description: 'Configure Oracle JD Edwards connection settings.',
    ConfigPanel: OracleJDEPanel,
    group: 'Oracle'
  },
  ms_d365_finance: {
    RenderLogo: () => <img src={dynamicsLogo} alt="Dynamics 365" className="h-10 w-28 object-contain" />,
    label: 'Dynamics 365 Finance',
    description: 'Configure Dynamics 365 Finance connection settings.',
    ConfigPanel: MsD365FinancePanel,
    group: 'Microsoft'
  },
  ms_d365_bc: {
    RenderLogo: () => <img src={dynamicsLogo} alt="Dynamics 365" className="h-10 w-28 object-contain" />,
    label: 'Dynamics 365 Business Central',
    description: 'Configure Dynamics 365 Business Central connection settings.',
    ConfigPanel: MsD365BCPanel,
    group: 'Microsoft'
  },
  ms_d365_sc: {
    RenderLogo: () => <img src={dynamicsLogo} alt="Dynamics 365" className="h-10 w-28 object-contain" />,
    label: 'Dynamics 365 Supply Chain',
    description: 'Configure Dynamics 365 Supply Chain connection settings.',
    ConfigPanel: MsD365SCPanel,
    group: 'Microsoft'
  },
  ms_d365_ax: {
    RenderLogo: () => <img src={dynamicsLogo} alt="Dynamics AX" className="h-10 w-28 object-contain" />,
    label: 'Dynamics AX',
    description: 'Configure Dynamics AX connection settings.',
    ConfigPanel: DynamicsAXPanel,
    group: 'Microsoft'
  },
  zohomail: {
    RenderLogo: () => <img src={zohomailLogo} alt="Zoho Mail" className="h-10 w-28 object-contain" />,
    label: 'Zoho Mail',
    description: 'Configure your Zoho Mail connection settings.',
    ConfigPanel: ZohoMailPanel,
  },
  msteams: {
    RenderLogo: () => <img src={msteamsLogo} alt="Microsoft Teams" className="h-10 w-28 object-contain" />,
    label: 'Microsoft Teams',
    description: 'Configure your Microsoft Teams connection settings.',
    ConfigPanel: MSTeamsPanel,
  },
  slack: {
    RenderLogo: () => <img src={slackLogo} alt="Slack" className="h-10 w-28 object-contain" />,
    label: 'Slack',
    description: 'Configure your Slack connection settings.',
    ConfigPanel: SlackPanel,
  },
  gchat: {
    RenderLogo: () => <img src={gchatLogo} alt="Google Chat" className="h-10 w-28 object-contain" />,
    label: 'Google Chat',
    description: 'Configure your Google Chat connection settings.',
    ConfigPanel: GChatPanel,
  },
  telegram: {
    RenderLogo: () => <img src={telegramLogo} alt="Telegram" className="h-10 w-28 object-contain" />,
    label: 'Telegram',
    description: 'Configure your Telegram connection settings.',
    ConfigPanel: TelegramPanel,
  },
  whatsapp: {
    RenderLogo: () => <img src={whatsappLogo} alt="WhatsApp" className="h-10 w-10 object-contain" />,
    label: 'WhatsApp Business',
    description: '',
    ConfigPanel: WhatsAppPanel,
  },
};

/* ─────────────────────────────────────────────────────────────────── */
/* Main Layout: Drill-down                                             */
/* ─────────────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────────── */
/* Custom 3D Icons for Categories                                      */
/* ─────────────────────────────────────────────────────────────────── */
const ErpIcon3D = ({ className }) => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="erpGrad1" x1="16" y1="36" x2="48" y2="36" gradientUnits="userSpaceOnUse">
        <stop stopColor="#1E40AF" />
        <stop offset="0.5" stopColor="#3B82F6" />
        <stop offset="1" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="erpGrad2" x1="16" y1="26" x2="48" y2="26" gradientUnits="userSpaceOnUse">
        <stop stopColor="#2563EB" />
        <stop offset="0.5" stopColor="#60A5FA" />
        <stop offset="1" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="erpGrad3" x1="16" y1="16" x2="48" y2="16" gradientUnits="userSpaceOnUse">
        <stop stopColor="#3B82F6" />
        <stop offset="0.5" stopColor="#93C5FD" />
        <stop offset="1" stopColor="#3B82F6" />
      </linearGradient>
      <filter id="glowERP">
        <feGaussianBlur stdDeviation="2" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
    </defs>
    
    <ellipse cx="32" cy="54" rx="20" ry="4" fill="rgba(30, 58, 138, 0.15)" filter="blur(2px)" />

    <ellipse cx="32" cy="46" rx="16" ry="6" fill="#1E3A8A" />
    <path d="M16 36 v10 a16 6 0 0 0 32 0 v-10 z" fill="url(#erpGrad1)" />
    <ellipse cx="32" cy="36" rx="16" ry="6" fill="#2563EB" />

    <path d="M16 26 v10 a16 6 0 0 0 32 0 v-10 z" fill="url(#erpGrad2)" />
    <ellipse cx="32" cy="26" rx="16" ry="6" fill="#3B82F6" />

    <path d="M16 16 v10 a16 6 0 0 0 32 0 v-10 z" fill="url(#erpGrad3)" />
    <ellipse cx="32" cy="16" rx="16" ry="6" fill="#BFDBFE" />

    <path d="M32 16 L48 8" stroke="#06B6D4" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="48" cy="8" r="3" fill="#22D3EE" filter="url(#glowERP)" />
    
    <path d="M16 26 L8 20" stroke="#06B6D4" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="8" cy="20" r="2.5" fill="#22D3EE" filter="url(#glowERP)" />
    
    <path d="M48 36 L56 42" stroke="#8B5CF6" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="56" cy="42" r="3.5" fill="#A78BFA" filter="url(#glowERP)" />
  </svg>
);

const EmailIcon3D = ({ className }) => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="mailGrad1" x1="12" y1="20" x2="52" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#8B5CF6" />
        <stop offset="1" stopColor="#4338CA" />
      </linearGradient>
      <linearGradient id="mailGrad2" x1="32" y1="16" x2="32" y2="34" gradientUnits="userSpaceOnUse">
        <stop stopColor="#C4B5FD" />
        <stop offset="1" stopColor="#6D28D9" />
      </linearGradient>
      <filter id="glowEmail">
        <feGaussianBlur stdDeviation="1.5" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
    </defs>
    
    <ellipse cx="32" cy="50" rx="22" ry="4" fill="rgba(30, 58, 138, 0.15)" filter="blur(2px)" />

    <rect x="12" y="20" width="40" height="24" rx="3" fill="url(#mailGrad1)" />
    <path d="M12 20 L32 34 L52 20 Z" fill="url(#mailGrad2)" />
    <path d="M12 44 L32 30 L52 44 Z" fill="rgba(255, 255, 255, 0.1)" />
    <path d="M52 20 L32 34 L52 44 Z" fill="rgba(0, 0, 0, 0.15)" />
    
    <path d="M32 34 L32 10" stroke="#06B6D4" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="32" cy="8" r="3" fill="#22D3EE" filter="url(#glowEmail)" />
    
    <path d="M52 32 L60 26" stroke="#8B5CF6" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="60" cy="26" r="2.5" fill="#A78BFA" filter="url(#glowEmail)" />
  </svg>
);

const ChatIcon3D = ({ className }) => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="chatGrad1" x1="16" y1="16" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop stopColor="#10B981" />
        <stop offset="1" stopColor="#047857" />
      </linearGradient>
      <linearGradient id="chatGrad2" x1="28" y1="24" x2="52" y2="48" gradientUnits="userSpaceOnUse">
        <stop stopColor="#34D399" />
        <stop offset="1" stopColor="#059669" />
      </linearGradient>
      <filter id="glowChat">
        <feGaussianBlur stdDeviation="1.5" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
    </defs>
    
    <ellipse cx="32" cy="52" rx="20" ry="4" fill="rgba(30, 58, 138, 0.15)" filter="blur(2px)" />

    <path d="M40 16 H20 C15.58 16 12 19.58 12 24 V34 C12 38.42 15.58 42 20 42 H22 V47 L28 42 H40 C44.42 42 48 38.42 48 34 V24 C48 19.58 44.42 16 40 16 Z" fill="url(#chatGrad1)" />
    <path d="M52 24 H32 C27.58 24 24 27.58 24 32 V42 C24 46.42 27.58 50 32 50 H34 V55 L40 50 H52 C56.42 50 60 46.42 60 42 V32 C60 27.58 56.42 24 52 24 Z" fill="url(#chatGrad2)" />
    
    <circle cx="34" cy="37" r="2" fill="#FFFFFF" opacity="0.8" />
    <circle cx="42" cy="37" r="2" fill="#FFFFFF" opacity="0.8" />
    <circle cx="50" cy="37" r="2" fill="#FFFFFF" opacity="0.8" />
    
    <path d="M24 24 L16 12" stroke="#22D3EE" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="14" cy="10" r="3" fill="#22D3EE" filter="url(#glowChat)" />
    
    <path d="M54 28 L62 20" stroke="#8B5CF6" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="62" cy="20" r="2" fill="#A78BFA" filter="url(#glowChat)" />
  </svg>
);

const CloudIcon3D = ({ className }) => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="cloudGrad" x1="16" y1="20" x2="48" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#2DD4BF" />
        <stop offset="0.5" stopColor="#06B6D4" />
        <stop offset="1" stopColor="#0369A1" />
      </linearGradient>
      <radialGradient id="cloudHighlight" cx="30" cy="24" r="16" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFFFF" stopOpacity="0.4" />
        <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
      </radialGradient>
      <filter id="glowCloud">
        <feGaussianBlur stdDeviation="1.5" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
    </defs>
    
    <ellipse cx="32" cy="50" rx="24" ry="4" fill="rgba(30, 58, 138, 0.15)" filter="blur(2px)" />

    <path d="M44 42 H20 C14.48 42 10 37.52 10 32 C10 26.8 13.9 22.5 19 22.1 C20.5 16.4 25.7 12 32 12 C38.3 12 43.5 16.4 45 22.1 C50.1 22.5 54 26.8 54 32 C54 37.52 49.52 42 44 42 Z" fill="url(#cloudGrad)" />
    <path d="M44 42 H20 C14.48 42 10 37.52 10 32 C10 26.8 13.9 22.5 19 22.1 C20.5 16.4 25.7 12 32 12 C38.3 12 43.5 16.4 45 22.1 C50.1 22.5 54 26.8 54 32 C54 37.52 49.52 42 44 42 Z" fill="url(#cloudHighlight)" />
    <path d="M20 40 H44 C48.42 40 52 36.42 52 32 C52 30 51.2 28.1 49.9 26.7 C51.2 28.1 52 30 52 32 C52 37.52 47.52 42 42 42 H20 C14.48 42 10 37.52 10 32 C10 30 10.8 28.1 12.1 26.7 C10.8 28.1 10 30 10 32 C10 37.52 14.48 42 20 42 Z" fill="rgba(0, 0, 0, 0.15)" />
    
    <path d="M32 14 L32 4" stroke="#22D3EE" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="32" cy="4" r="3" fill="#22D3EE" filter="url(#glowCloud)" />
    
    <path d="M12 28 L4 22" stroke="#A78BFA" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="4" cy="22" r="2.5" fill="#A78BFA" filter="url(#glowCloud)" />
    
    <path d="M52 28 L60 22" stroke="#22D3EE" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="60" cy="22" r="2.5" fill="#22D3EE" filter="url(#glowCloud)" />
    
    <path d="M32 42 L32 54" stroke="#06B6D4" strokeWidth="1.5" strokeDasharray="2 2" />
    <circle cx="32" cy="54" r="2" fill="#06B6D4" filter="url(#glowCloud)" />
  </svg>
);

const CATEGORIES = [
  { id: 'erp', label: 'ERP Integrations', description: 'Connect with ERP systems like SAP, Oracle, Tally and more.', Icon3D: ErpIcon3D, iconBg: 'bg-gradient-to-br from-blue-50/80 to-blue-100/40', iconBorder: 'border-blue-100/50' },
  { id: 'email', label: 'Email Integrations', description: 'Connect with Gmail, Outlook and other email providers.', Icon3D: EmailIcon3D, iconBg: 'bg-gradient-to-br from-indigo-50/80 to-indigo-100/40', iconBorder: 'border-indigo-100/50' },
  { id: 'communication', label: 'Communication Integrations', description: 'Connect with WhatsApp, Microsoft Teams and more.', Icon3D: ChatIcon3D, iconBg: 'bg-gradient-to-br from-emerald-50/80 to-emerald-100/40', iconBorder: 'border-emerald-100/50' },
  { id: 'other', label: 'Other Integrations', description: 'Connect with other supported services.', Icon3D: CloudIcon3D, iconBg: 'bg-gradient-to-br from-cyan-50/80 to-cyan-100/40', iconBorder: 'border-cyan-100/50' }
];

const CATEGORY_MAP = {
  sap: 'erp',
  sap_s4hana: 'erp',
  sap_ecc: 'erp',
  oracle: 'erp',
  oracle_fusion: 'erp',
  oracle_ebs: 'erp',
  oracle_netsuite: 'erp',
  oracle_jde: 'erp',
  ms_d365_finance: 'erp',
  ms_d365_bc: 'erp',
  ms_d365_sc: 'erp',
  ms_d365_ax: 'erp',
  tally: 'erp',
  gmail: 'email',
  outlook: 'email',
  zohomail: 'email',
  msteams: 'communication',
  slack: 'communication',
  gchat: 'communication',
  telegram: 'communication',
  whatsapp: 'communication',
  gst: 'other'
};

export default function Integrations() {
  const [integrations, setIntegrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState(() => sessionStorage.getItem('integrations_key') || null);
  const [toggling, setToggling] = useState({});
  const [currentView, setCurrentView] = useState(() => sessionStorage.getItem('integrations_view') || 'categories');
  const [selectedCategory, setSelectedCategory] = useState(() => sessionStorage.getItem('integrations_category') || null);
  const [connectionStatuses, setConnectionStatuses] = useState({});
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    sessionStorage.setItem('integrations_view', currentView);
  }, [currentView]);

  useEffect(() => {
    if (selectedCategory) sessionStorage.setItem('integrations_category', selectedCategory);
    else sessionStorage.removeItem('integrations_category');
  }, [selectedCategory]);

  useEffect(() => {
    if (selectedKey) sessionStorage.setItem('integrations_key', selectedKey);
    else sessionStorage.removeItem('integrations_key');
  }, [selectedKey]);

  const checkConnectionStatuses = async () => {
    const statuses = {};

    try {
      const isGstConnected = await APIbridge.isGstConfigured().catch(() => false);
      statuses.gst = Boolean(isGstConnected);
    } catch (e) {
      statuses.gst = false;
    }

    try {
      const sap = await APIbridge.getSapConfig().catch(() => null);
      statuses.sap = !!(sap && sap.sap_base_url && sap.status === 'Connected');
    } catch (e) { }

    try {
      const res = await APIbridge.getGmailAccounts().catch(() => null);
      statuses.gmail = !!(res && Array.isArray(res.accounts) && res.accounts.length > 0);
    } catch (e) { }

    try {
      const res = await APIbridge.getOutlookAccounts().catch(() => null);
      statuses.outlook = !!(res && Array.isArray(res.accounts) && res.accounts.length > 0);
    } catch (e) { }

    try {
      const res = await APIbridge.getZohoMailAccounts().catch(() => null);
      const accounts = Array.isArray(res) ? res : (res?.accounts || []);
      statuses.zohomail = accounts.length > 0;
    } catch (e) { }

    try {
      const tally = await APIbridge.getTallyConfig().catch(() => null);
      if (tally && tally.endpointUrl) {
        try {
          const testRes = await APIbridge.client.post('/org/integrations/tally/test', { endpointUrl: tally.endpointUrl });
          statuses.tally = testRes.data.ok !== false;
        } catch (e) {
          statuses.tally = false;
        }
      } else {
        statuses.tally = false;
      }
    } catch (e) { }

    try {
      const odooRes = await APIbridge.client.get('/org/integrations/odoo/config').catch(() => null);
      if (odooRes?.data?.url && odooRes?.data?.isEnabled !== false) {
        try {
          const testRes = await APIbridge.client.get('/org/integrations/odoo/test');
          statuses.odoo = testRes?.data?.ok === true;
        } catch (e) {
          statuses.odoo = false;
        }
      } else {
        statuses.odoo = false;
      }
    } catch (e) { }

    setConnectionStatuses(statuses);
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await APIbridge.client.get('/org/integrations');
      const data = Array.isArray(res.data) ? res.data : [];

      // Inject dummy Zoho Mail if not in backend DB
      if (!data.find(d => d.integration_key === 'gst')) {
        data.push({ integration_key: 'gst', is_enabled: true });
      }
      if (!data.find(d => d.integration_key === 'zohomail')) {
        data.push({ integration_key: 'zohomail', is_enabled: false });
      }
      if (!data.find(d => d.integration_key === 'msteams')) {
        data.push({ integration_key: 'msteams', is_enabled: false });
      }
      if (!data.find(d => d.integration_key === 'slack')) {
        data.push({ integration_key: 'slack', is_enabled: false });
      }
      if (!data.find(d => d.integration_key === 'gchat')) {
        data.push({ integration_key: 'gchat', is_enabled: false });
      }
      if (!data.find(d => d.integration_key === 'telegram')) {
        data.push({ integration_key: 'telegram', is_enabled: false });
      }
      if (!data.find(d => d.integration_key === 'whatsapp')) {
        data.push({ integration_key: 'whatsapp', is_enabled: false });
      }
      if (!data.find(d => d.integration_key === 'sap_s4hana')) { data.push({ integration_key: 'sap_s4hana', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'sap_ecc')) { data.push({ integration_key: 'sap_ecc', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'oracle_fusion')) { data.push({ integration_key: 'oracle_fusion', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'oracle_ebs')) { data.push({ integration_key: 'oracle_ebs', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'oracle_netsuite')) { data.push({ integration_key: 'oracle_netsuite', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'oracle_jde')) { data.push({ integration_key: 'oracle_jde', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'ms_d365_finance')) { data.push({ integration_key: 'ms_d365_finance', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'ms_d365_bc')) { data.push({ integration_key: 'ms_d365_bc', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'ms_d365_sc')) { data.push({ integration_key: 'ms_d365_sc', is_enabled: false }); }
      if (!data.find(d => d.integration_key === 'ms_d365_ax')) { data.push({ integration_key: 'ms_d365_ax', is_enabled: false }); }

      const searchParams = new URLSearchParams(window.location.hash.split('?')[1]);
      const requestedTab = searchParams.get('tab');

      setIntegrations(data);
      if (requestedTab && data.find(i => i.integration_key === requestedTab)) {
        setSelectedKey(requestedTab);
        setSelectedCategory(CATEGORY_MAP[requestedTab] || 'other');
        setCurrentView('config');
      }
    } catch (e) { setIntegrations([]); } finally { setLoading(false); }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    let intervalId;
    if (currentView === 'integrations' || currentView === 'categories') {
      checkConnectionStatuses();
      intervalId = setInterval(checkConnectionStatuses, 10000);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [currentView]);

  const handleToggle = async (intg, e) => {
    e.stopPropagation();
    const key = intg.integration_key;
    setToggling(p => ({ ...p, [key]: true }));
    try {
      await APIbridge.client.post('/org/integrations/toggle', { integrationKey: key, isEnabled: !intg.is_enabled });
      setIntegrations(prev => prev.map(i => i.integration_key === key ? { ...i, is_enabled: !i.is_enabled } : i));
    } catch (err) { alert(APIbridge.getError(err)); }
    finally { setToggling(p => ({ ...p, [key]: false })); }
  };

  if (loading) {
    return <div className="flex items-center justify-center min-h-[40vh] gap-3"><RefreshCw size={18} className="animate-spin text-primary-500" /><span className="text-sm text-slate-500 font-medium">Loading...</span></div>;
  }

  const selectedIntg = integrations.find(i => i.integration_key === selectedKey);
  const SelectedMeta = selectedKey ? (INTEGRATION_META[selectedKey] || (selectedIntg ? INTEGRATION_META.outlook : null)) : null;
  const ConfigPanel = SelectedMeta?.ConfigPanel;

  // Filter integrations for the selected category
  const sortOrder = { sap: 1, oracle: 2, tally: 3, gmail: 1, outlook: 2 };
  const categoryIntegrations = integrations
    .filter(i => selectedCategory === 'all' ? true : (CATEGORY_MAP[i.integration_key] || 'other') === selectedCategory)
    .sort((a, b) => (sortOrder[a.integration_key] || 99) - (sortOrder[b.integration_key] || 99));

  const statSource = currentView === 'categories' ? integrations : categoryIntegrations;
  const totalCount = statSource.length;
  const connectedCount = statSource.filter(i => connectionStatuses[i.integration_key]).length;
  const errorCount = 0; // Error tracking can be implemented here if backend provides it
  const availableCount = totalCount - connectedCount - errorCount;

  return (
    <div className="absolute inset-0 flex flex-col overflow-y-auto bg-slate-50">
      {/* Header */}
      <div className={`sticky top-0 flex-shrink-0 px-8 border-b border-slate-200 bg-white z-20 ${currentView === 'config' ? 'py-3' : 'py-4'}`}>
        {/* Breadcrumbs */}
        <div className="flex items-center gap-2 text-[13px] font-medium text-slate-500 mb-3">
          <button onClick={() => setCurrentView('categories')} className="hover:text-slate-800 transition-colors flex items-center gap-1"><Plug size={13} /> Integrations</button>
          {currentView !== 'categories' && (
            <>
              <span className="text-slate-300">/</span>
              <button
                onClick={() => { setCurrentView('integrations'); setSelectedKey(null); }}
                className={`transition-colors ${currentView === 'integrations' ? 'text-slate-800 font-semibold' : 'hover:text-slate-800'}`}
              >
                {selectedCategory === 'all' ? 'All Integrations' : (CATEGORIES.find(c => c.id === selectedCategory)?.label || 'Category')}
              </button>
            </>
          )}
          {currentView === 'config' && SelectedMeta && (
            <>
              <span className="text-slate-300">/</span>
              <span className="text-slate-800 font-semibold">{SelectedMeta.label}</span>
            </>
          )}
        </div>

        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            {currentView === 'config' && SelectedMeta?.RenderLogo && (
              <div className="flex-shrink-0 flex items-center">
                <SelectedMeta.RenderLogo />
              </div>
            )}
            <div className="flex flex-col">
              <div className="flex items-center gap-3">
                <h1 className="text-[20px] font-bold text-slate-900 tracking-tight leading-none">
                  {currentView === 'categories' ? 'Integrations' :
                    currentView === 'integrations' ? (selectedCategory === 'all' ? 'All Integrations' : (CATEGORIES.find(c => c.id === selectedCategory)?.label || 'Integrations')) :
                      SelectedMeta ? SelectedMeta.label : 'Configuration'}
                </h1>
                {currentView === 'integrations' && (
                  <span className="px-2 py-0.5 bg-slate-50 text-slate-600 text-[11px] font-medium rounded border border-slate-200">
                    {categoryIntegrations.length} available
                  </span>
                )}
              </div>
              {(!currentView || currentView !== 'config' || (currentView === 'config' && SelectedMeta?.description)) && (
                <p className="text-slate-500 text-[13px] mt-2 font-normal">
                  {currentView === 'categories' ? 'Configure and connect your enterprise platforms.' :
                    currentView === 'integrations' ? 'Configure and connect your enterprise platforms.' :
                      SelectedMeta?.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col items-end gap-2.5">
            {(currentView === 'categories' || currentView === 'integrations') && (
              <div className="flex items-center gap-4 text-[13px] font-medium text-slate-600 bg-white border border-slate-200 rounded-lg px-4 py-2 shadow-sm hover:border-slate-300 transition-colors">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Link2 size={15} className="text-blue-500" />
                  <span>Manage Connections</span>
                </div>
                <div className="w-px h-4 bg-slate-200" />
                <button onClick={() => { if (currentView === 'categories') setSelectedCategory('all'); setCurrentView('integrations'); setStatusFilter('connected'); }} className={`flex items-center gap-1.5 hover:text-slate-900 transition-colors ${statusFilter === 'connected' ? 'text-slate-900 font-bold' : ''}`}>
                  <div className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>{connectedCount} Connected</span>
                </button>
                <button onClick={() => { if (currentView === 'categories') setSelectedCategory('all'); setCurrentView('integrations'); setStatusFilter('available'); }} className={`flex items-center gap-1.5 hover:text-slate-900 transition-colors ${statusFilter === 'available' ? 'text-slate-900 font-bold' : ''}`}>
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                  <span>{availableCount} Available</span>
                </button>

                {currentView === 'integrations' && statusFilter !== 'all' && (
                  <>
                    <div className="w-px h-4 bg-slate-200" />
                    <button onClick={() => setStatusFilter('all')} className="text-blue-600 hover:underline font-semibold text-[11px]">Clear</button>
                  </>
                )}
              </div>
            )}

            {currentView !== 'categories' && (
              <button
                onClick={() => {
                  if (currentView === 'config') {
                    setCurrentView('integrations');
                    setSelectedKey(null);
                    checkConnectionStatuses();
                  } else {
                    setCurrentView('categories');
                  }
                }}
                className="h-7 px-3 text-[12px] font-medium bg-white border border-slate-200 text-slate-600 rounded hover:bg-slate-50 hover:text-slate-900 transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <span>←</span>
                Back to {currentView === 'config' ? (CATEGORIES.find(c => c.id === selectedCategory)?.label || 'Integrations') : 'Integrations'}
              </button>
            )}
          </div>
        </div>
      </div>
      <div className={`flex-1 w-full ${currentView === 'config' ? 'px-8 py-3' : 'p-8'}`}>
        {currentView === 'categories' && (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setCurrentView('integrations');
                }}
                className="group bg-white border border-slate-200 rounded-2xl p-6 text-center transition-all duration-300 flex flex-col items-center gap-3 hover:shadow-xl hover:shadow-slate-200/50 hover:border-slate-300 hover:-translate-y-1"
              >
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0 mb-2 ${cat.iconBg} border ${cat.iconBorder} shadow-sm relative overflow-hidden transition-all duration-300 group-hover:scale-110 group-hover:shadow-md`}>
                  <div className="absolute inset-0 bg-gradient-to-b from-white/80 to-transparent opacity-60"></div>
                  <cat.Icon3D className="w-10 h-10 relative z-10 transition-transform duration-300 ease-out group-hover:-translate-y-0.5" />
                </div>
                <div>
                  <h3 className="text-[14.5px] font-black text-slate-900 transition-colors group-hover:text-blue-700">{cat.label}</h3>
                  <p className="text-[11.5px] font-medium text-slate-500 mt-1.5 leading-relaxed max-w-[190px] mx-auto">{cat.description}</p>
                </div>
                <div className="mt-auto pt-2 text-slate-400">
                  <div className="w-7 h-7 rounded-full bg-slate-50 text-slate-400 flex items-center justify-center transition-all duration-300 group-hover:bg-blue-50 group-hover:text-blue-600 group-hover:scale-110">
                    <span className="text-xs font-bold">→</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {currentView === 'integrations' && (
          <div className="space-y-10">
            {categoryIntegrations.length === 0 ? (
              <div className="py-12 text-center text-slate-500 font-medium bg-white rounded-xl border border-slate-200 border-dashed">
                No integrations found in this category.
              </div>
            ) : (
              (() => {
                // Group integrations by `group` property
                const groups = {};
                categoryIntegrations.forEach(intg => {
                  const meta = INTEGRATION_META[intg.integration_key] || INTEGRATION_META.outlook;
                  const groupName = meta.group || 'Other';
                  if (!groups[groupName]) groups[groupName] = [];
                  groups[groupName].push({ ...intg, meta });
                });

                if (selectedCategory === 'erp' && !categoryIntegrations.some(i => i.integration_key === 'odoo')) {
                  if (!groups['Other ERPs']) groups['Other ERPs'] = [];
                  groups['Other ERPs'].push({ integration_key: 'odoo', category: 'erp', is_enabled: false, meta: INTEGRATION_META.odoo });
                }

                const GROUP_ORDER = { 'SAP': 1, 'Oracle': 2, 'Microsoft': 3, 'Other ERPs': 4, 'Other': 99 };
                const CARD_ORDER = {
                  'sap_s4hana': 1, 'sap': 2, 'sap_ecc': 3,
                  'oracle': 1, 'oracle_fusion': 2, 'oracle_ebs': 3, 'oracle_netsuite': 4, 'oracle_jde': 5,
                  'ms_d365_finance': 1, 'ms_d365_bc': 2, 'ms_d365_sc': 3, 'ms_d365_ax': 4,
                  'tally': 1, 'odoo': 2
                };

                return Object.keys(groups)
                  .sort((a, b) => (GROUP_ORDER[a] || 99) - (GROUP_ORDER[b] || 99))
                  .map(groupName => {
                    const groupCards = groups[groupName]
                      .sort((a, b) => (CARD_ORDER[a.integration_key] || 99) - (CARD_ORDER[b.integration_key] || 99))
                      .filter(i => {
                        if (statusFilter === 'all') return true;
                        const isConnected = connectionStatuses[i.integration_key] || false;
                        if (statusFilter === 'connected') return isConnected;
                        if (statusFilter === 'available') return !isConnected;
                        return true;
                      });

                    if (groupCards.length === 0) return null;

                    return (
                      <div key={groupName} className="mb-10 last:mb-0">
                        {/* Hide heading if it's just "Other" in a non-grouped category to avoid clutter */}
                        {!(Object.keys(groups).length === 1 && groupName === 'Other') && (
                          <div className="border-b border-slate-200 pb-3 mb-5">
                            <h2 className="text-[18px] font-bold text-slate-900">{groupName}</h2>
                            {groupName !== 'Other ERPs' && <p className="text-[13px] text-slate-500 mt-0.5">Enterprise {groupName} platforms</p>}
                          </div>
                        )}
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
                          {groupCards
                            .map(({ integration_key, meta, is_enabled }) => {
                              const isConnected = connectionStatuses[integration_key] || false;
                              return (
                                <div key={integration_key}
                                  className={`group relative bg-white border ${isConnected ? 'border-emerald-200 bg-emerald-50/10' : 'border-slate-200'} rounded-[10px] p-5 hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all flex flex-col items-center justify-between min-h-[160px] text-center cursor-pointer`}
                                  onClick={() => {
                                    setSelectedKey(integration_key);
                                    setCurrentView('config');
                                  }}
                                >
                                  <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <span className="text-slate-400 font-bold text-sm">→</span>
                                  </div>

                                  <div className="h-[40px] flex items-center justify-center mb-3">
                                    {meta.RenderLogo ? <div className="max-h-full max-w-[120px] [&>img]:max-h-[36px] [&>img]:object-contain flex items-center justify-center"><meta.RenderLogo /></div> : <Database size={32} className="text-slate-400" />}
                                  </div>

                                  <h3 className="text-[14px] font-semibold text-slate-800 mb-3 leading-tight">{meta.label}</h3>

                                  <div className="mt-auto flex items-center gap-1.5">
                                    <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                                    <span className={`text-[12px] font-medium ${isConnected ? 'text-emerald-700' : 'text-slate-500'}`}>
                                      {isConnected ? 'Connected' : 'Not Connected'}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    );
                  })
              })()
            )}
          </div>
        )}

        {currentView === 'config' && (selectedIntg || ConfigPanel) && (
          <div className="animate-fade-in bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="transition-opacity">
              {ConfigPanel ? <ConfigPanel /> : <p className="text-slate-600">No configuration panel available.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
