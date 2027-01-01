import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  FolderTree,
  RefreshCw,
  AlertCircle,
  Loader2,
  ArrowLeft,
  FolderCog,
  User,
  Clock,
  Layers,
  Bot,
  Calendar,
  ExternalLink,
  X,
  CheckCircle2,
} from 'lucide-react';
import APIbridge from '../services/APIbridge';
import gmailLogo from '../assets/logos/gmail.svg';
import outlookLogo from '../assets/logos/outlook.svg';
import zohomailLogo from '../assets/logos/zohomail.svg';

const PROVIDER_LOGOS = {
  gmail: gmailLogo,
  outlook: outlookLogo,
  zohomail: zohomailLogo,
};

function formatDate(str) {
  if (!str) return '—';
  try {
    return new Date(str).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return str;
  }
}

function formatFetchRule(cfg) {
  if (!cfg || cfg.only_after_connect !== false) {
    return cfg?.after_timestamp
      ? `Only emails after ${formatDate(cfg.after_timestamp)}`
      : 'Only emails received after connection';
  }
  const modeMap = {
    last_7_days: 'Last 7 days',
    last_1_month: 'Last 1 month',
    last_3_months: 'Last 3 months',
    last_6_months: 'Last 6 months',
    last_1_year: 'Last 1 year',
    all: 'All historical emails',
    custom_date: cfg.from_date ? `From ${formatDate(cfg.from_date)}` : 'Custom date',
  };
  return modeMap[cfg.fetch_mode] || 'Historical sync';
}

export default function EmailCabinetTracking() {
  const navigate = useNavigate();

  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedCabinet, setSelectedCabinet] = useState(null); // { cab, acc }
  const refreshTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const fetchAccounts = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setLoadingAccounts(true);
      setIsRefreshing(true);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        setIsRefreshing(false);
        refreshTimerRef.current = null;
      }, 600);
    }
    try {
      const res = await APIbridge.getEmailTrackingAccounts();
      setError('');
      setAccounts(res?.accounts || []);
    } catch (err) {
      setError(APIbridge.getError(err) || 'Failed to load connected email accounts');
    } finally {
      setLoadingAccounts(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    APIbridge.getEmailTrackingAccounts()
      .then((res) => {
        if (!active) return;
        setError('');
        setAccounts(res?.accounts || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(APIbridge.getError(err) || 'Failed to load connected email accounts');
      })
      .finally(() => {
        if (active) setLoadingAccounts(false);
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="absolute inset-0 flex flex-col bg-slate-50 overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/email-processor-dashboard')}
            className="h-9 w-9 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 shadow-sm transition-colors"
            title="Back to Email Processor"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-600">
            <FolderCog size={20} />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 leading-tight">Email Cabinet Configurer</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70">
            <span className="px-3 py-1.5 text-xs font-bold rounded-lg bg-white text-primary-700 shadow-sm">
              All Providers
            </span>
          </div>
          <button
            onClick={() => fetchAccounts(true)}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={14} className={loadingAccounts || isRefreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      <div className="p-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {/* Connected Email Accounts & Multi-Cabinet Mappings */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Mail size={14} className="text-primary-600" />
              Connected Email Accounts & Cabinet Mappings ({accounts.length})
            </h2>
            <span className="text-[11px] font-medium text-slate-400">
              Click any cabinet to view who configured it and its sync details
            </span>
          </div>

          {loadingAccounts ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
              <Loader2 size={15} className="animate-spin" /> Loading connected accounts...
            </div>
          ) : accounts.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">No connected email accounts found.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {accounts.map((acc) => (
                <div
                  key={`${acc.provider}-${acc.id}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition-all hover:border-slate-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {PROVIDER_LOGOS[acc.provider] && (
                        <img src={PROVIDER_LOGOS[acc.provider]} alt={acc.provider_label} className="w-6 h-6 object-contain flex-shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 truncate">{acc.label}</p>
                        <p className="text-[11px] text-slate-500 truncate">{acc.email_address}</p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex-shrink-0 ${
                        acc.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {acc.is_active ? 'Connected' : 'Inactive'}
                    </span>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-200/70">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                      <span className="font-semibold">Mapped Cabinets ({acc.mapped_cabinet_count})</span>
                      <span>Last sync: {acc.last_sync_at ? formatDate(acc.last_sync_at) : 'Never'}</span>
                    </div>
                    {acc.mapped_cabinets.length === 0 ? (
                      <span className="text-[11px] italic text-slate-400">No cabinets assigned</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {acc.mapped_cabinets.map((cab) => {
                          const isSelected =
                            selectedCabinet?.cab?.id === cab.id &&
                            selectedCabinet?.acc?.email_address === acc.email_address;
                          return (
                            <button
                              key={cab.id}
                              type="button"
                              onClick={() => setSelectedCabinet(isSelected ? null : { cab, acc })}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                                  : 'bg-white hover:bg-violet-50 border-slate-200 hover:border-violet-300 text-slate-700 hover:text-violet-800'
                              }`}
                              title={`Click to view configuration details for ${cab.name}`}
                            >
                              <FolderTree size={11} className={isSelected ? 'text-white' : 'text-violet-500'} />
                              {cab.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Selected Cabinet Configuration Details */}
        {selectedCabinet && (
          <div className="bg-white border border-violet-200 rounded-2xl p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-600">
                  <FolderTree size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">{selectedCabinet.cab.name}</h3>
                  <p className="text-xs text-slate-500">
                    Mapped to <span className="font-semibold text-slate-700">{selectedCabinet.acc.email_address}</span> ({selectedCabinet.acc.provider_label})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/cabinets/${selectedCabinet.cab.id}`)}
                  className="h-8 px-3 rounded-lg bg-primary-700 hover:bg-primary-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  Open Cabinet
                  <ExternalLink size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCabinet(null)}
                  className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors"
                  title="Close details"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-4">
              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                  <User size={12} className="text-violet-600" />
                  Configured By
                </div>
                <p className="text-xs font-black text-slate-900 mt-1 truncate" title={selectedCabinet.cab.configured_by || 'System'}>
                  {(() => {
                    const raw = String(selectedCabinet.cab.configured_by || 'System').trim();
                    return raw.includes('@') ? raw.split('@')[0] : raw;
                  })()}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                  <Clock size={12} className="text-violet-600" />
                  Configured At
                </div>
                <p className="text-xs font-black text-slate-900 mt-1">
                  {formatDate(selectedCabinet.cab.configured_at || selectedCabinet.cab.created_at)}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                  <Layers size={12} className="text-violet-600" />
                  Workspace
                </div>
                <p className="text-xs font-black text-slate-900 mt-1 truncate">
                  {selectedCabinet.cab.workspace_name || '—'}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                  <Bot size={12} className="text-violet-600" />
                  AI Agent
                </div>
                <p className="text-xs font-black mt-1 flex items-center gap-1">
                  {selectedCabinet.cab.has_agent ? (
                    <span className="text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 size={13} /> Assigned
                    </span>
                  ) : (
                    <span className="text-amber-700">Not Assigned</span>
                  )}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase">
                  <Calendar size={12} className="text-violet-600" />
                  Mail Fetch Rule
                </div>
                <p className="text-xs font-bold text-slate-800 mt-1">
                  {formatFetchRule(selectedCabinet.cab.mail_fetch_config)}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
