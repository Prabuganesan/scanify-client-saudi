import { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, BarChart3, Calendar, CheckCircle2, ChevronRight, Clock, Eye, FileText, Play, RefreshCw, Save, Send, Settings, Shield, ToggleLeft, ToggleRight, X, XCircle } from 'lucide-react';
import APIbridge from '../services/APIbridge';
import { motion, AnimatePresence } from 'framer-motion';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmtDate = (d) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-IN', {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
};

const fmtDateTime = (d) => {
    if (!d) return '—';
    return new Date(d).toLocaleString('en-IN', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
};

const StatusBadge = ({ status }) => {
    const map = {
        sent: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2, label: 'Sent' },
        generated: { cls: 'bg-blue-50 text-blue-700 border-blue-200', icon: FileText, label: 'Generated' },
        error: { cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle, label: 'Error' },
        pending: { cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock, label: 'Pending' },
    };
    const cfg = map[status?.toLowerCase()] || map.pending;
    const Icon = cfg.icon;
    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${cfg.cls}`}>
            <Icon size={10} />
            {cfg.label}
        </span>
    );
};

// ─── Config Modal ─────────────────────────────────────────────────────────────

const ConfigModal = ({ isOpen, onClose, onSaved }) => {
    const [config, setConfig] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState(null);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await APIbridge.client.get('/org/reports/config/settings');
            console.log('[DailyReports] Loaded config from API:', res.data);
            console.log('[DailyReports] selected_outlook_account_id:', res.data.selected_outlook_account_id, '(type:', typeof res.data.selected_outlook_account_id, ')');
            console.log('[DailyReports] outlook_accounts:', res.data.outlook_accounts);

            let data = { ...res.data };
            // Auto-select: if no mailbox selected but accounts available, pick the first one
            if (data.selected_outlook_account_id == null && data.outlook_accounts?.length > 0) {
                const autoId = Number(data.outlook_accounts[0].id);
                console.log('[DailyReports] Auto-selecting first Outlook account id=', autoId);
                data = { ...data, selected_outlook_account_id: autoId };
            }
            setConfig(data);
        } catch (e) {
            console.error('[DailyReports] Failed to load config:', e);
            setError('Failed to load config');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { if (isOpen) { load(); setTestResult(null); setError(''); setSuccess(''); } }, [isOpen, load]);

    const handleSave = async () => {
        setSaving(true); setError(''); setSuccess('');
        try {
            // Send only the fields saveConfig expects — strip DB metadata & outlook_accounts array
            const payload = {
                is_enabled:                  config.is_enabled ?? true,
                send_time:                   config.send_time || '08:00',
                timezone:                    config.timezone || 'Asia/Kolkata',
                selected_outlook_account_id: config.selected_outlook_account_id != null ? Number(config.selected_outlook_account_id) : null,
                to_emails:                   config.to_emails || '',
                cc_emails:                   config.cc_emails || '',
                subject_template:            config.subject_template || '',
            };
            console.log('[DailyReports] Saving config payload:', payload);
            const saveRes = await APIbridge.client.post('/org/reports/config/settings', payload);
            console.log('[DailyReports] Save response from API:', saveRes.data);
            console.log('[DailyReports] selected_outlook_account_id after save:', saveRes.data?.selected_outlook_account_id);
            setSuccess('Configuration saved successfully!');
            // Refresh config to reflect any changes, especially outlook_accounts list
            await load();
            onSaved?.();
        } catch (e) {
            console.error('[DailyReports] Save failed:', e);
            setError(e?.response?.data?.message || e?.message || 'Save failed');
        } finally { setSaving(false); }
    };

    const handleTest = async () => {
        setTesting(true); setTestResult(null); setError('');
        console.log('[DailyReports] Testing Outlook connection, selected_outlook_account_id:', config.selected_outlook_account_id);
        try {
            const res = await APIbridge.client.post('/org/reports/config/test');
            console.log('[DailyReports] Test result:', res.data);
            setTestResult({ ok: true, message: res.data.message });
        } catch (e) {
            console.error('[DailyReports] Test failed:', e);
            setTestResult({ ok: false, message: e?.response?.data?.message || 'Outlook connection test failed' });
        } finally { setTesting(false); }
    };

    const set = (key, val) => {
        console.log(`[DailyReports] Setting config.${key} =`, val);
        setConfig(prev => ({ ...prev, [key]: val }));
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
            >
                {/* Modal Header */}
                <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-900 to-slate-800 rounded-t-3xl">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white/10 rounded-xl">
                            <Settings size={18} className="text-white" />
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-white/60 uppercase tracking-widest">Daily Report</p>
                            <h2 className="text-lg font-black text-white">Schedule Configuration</h2>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition-colors">
                        <X size={18} />
                    </button>
                </div>

                <div className="overflow-y-auto flex-1 p-6 space-y-6">
                    {loading ? (
                        <div className="flex items-center justify-center py-16">
                            <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-600 rounded-full animate-spin" />
                        </div>
                    ) : config ? (
                        <>
                            {/* Enable/Disable */}
                            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200">
                                <div>
                                    <p className="font-bold text-slate-800">Auto-Send Enabled</p>
                                    <p className="text-xs text-slate-500 mt-0.5">Automatically generate and email daily reports on schedule</p>
                                </div>
                                <button onClick={() => set('is_enabled', !config.is_enabled)} className="flex-shrink-0">
                                    {config.is_enabled
                                        ? <ToggleRight size={36} className="text-emerald-500" />
                                        : <ToggleLeft size={36} className="text-slate-300" />}
                                </button>
                            </div>

                            {/* Schedule */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Send Time</label>
                                    <input
                                        type="time"
                                        value={config.send_time || '08:00'}
                                        onChange={e => set('send_time', e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900/20"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Timezone</label>
                                    <select
                                        value={config.timezone || 'Asia/Kolkata'}
                                        onChange={e => set('timezone', e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900/20"
                                    >
                                        <option value="Asia/Kolkata">IST (Asia/Kolkata)</option>
                                        <option value="UTC">UTC</option>
                                        <option value="America/New_York">EST (America/New_York)</option>
                                        <option value="America/Chicago">CST (America/Chicago)</option>
                                        <option value="America/Los_Angeles">PST (America/Los_Angeles)</option>
                                        <option value="Europe/London">GMT (Europe/London)</option>
                                        <option value="Asia/Dubai">GST (Asia/Dubai)</option>
                                        <option value="Asia/Singapore">SGT (Asia/Singapore)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Recipients */}
                            <div className="space-y-3">
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Recipients</p>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-slate-600">To (comma-separated)</label>
                                    <input
                                        type="text"
                                        placeholder="finance@company.com, manager@company.com"
                                        value={config.to_emails || ''}
                                        onChange={e => set('to_emails', e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900/20"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-slate-600">CC (optional, comma-separated)</label>
                                    <input
                                        type="text"
                                        placeholder="cc@company.com"
                                        value={config.cc_emails || ''}
                                        onChange={e => set('cc_emails', e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900/20"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-slate-600">Subject Template</label>
                                    <input
                                        type="text"
                                        placeholder="Daily Processing Report – {date}"
                                        value={config.subject_template || ''}
                                        onChange={e => set('subject_template', e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900/20"
                                    />
                                    <p className="text-[10px] text-slate-400">Use <code className="bg-slate-100 px-1 rounded">{'{date}'}</code> as placeholder</p>
                                </div>
                            </div>

                            {/* Outlook Mailbox */}
                            <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sender Mailbox (Outlook)</p>
                                    <div className="h-px flex-1 bg-slate-100" />
                                </div>

                                {config.outlook_accounts?.length > 0 ? (
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-slate-600">Send From</label>
                                        <select
                                            value={config.selected_outlook_account_id != null ? Number(config.selected_outlook_account_id) : ''}
                                            onChange={e => {
                                                const val = e.target.value ? Number(e.target.value) : null;
                                                console.log('[DailyReports] Mailbox selected:', val);
                                                set('selected_outlook_account_id', val);
                                            }}
                                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-900/20"
                                        >
                                            <option value="">— Select mailbox —</option>
                                            {config.outlook_accounts.map(acc => (
                                                <option key={acc.id} value={Number(acc.id)}>
                                                    {acc.display_name ? `${acc.display_name} (${acc.email_address})` : acc.email_address}
                                                </option>
                                            ))}
                                        </select>
                                        {config.selected_outlook_account_id != null ? (
                                            <div className="flex items-center gap-2 p-2 bg-emerald-50 border border-emerald-200 rounded-xl mt-1">
                                                <CheckCircle2 size={12} className="text-emerald-600 flex-shrink-0" />
                                                <p className="text-[11px] text-emerald-700 font-semibold">
                                                    Mailbox selected: {config.outlook_accounts.find(a => Number(a.id) === Number(config.selected_outlook_account_id))?.email_address || `ID ${config.selected_outlook_account_id}`}
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="flex items-start gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl mt-1">
                                                <AlertCircle size={13} className="text-amber-600 flex-shrink-0 mt-0.5" />
                                                <p className="text-[11px] text-amber-700 font-semibold">No mailbox selected — reports cannot be sent until you select a mailbox and save.</p>
                                            </div>
                                        )}
                                        <p className="text-[10px] text-slate-400">Reports will be sent from the selected Outlook account.</p>
                                    </div>
                                ) : (
                                    <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                                        <AlertCircle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-xs font-bold text-amber-800">No Outlook accounts connected</p>
                                            <p className="text-[11px] text-amber-700 mt-0.5">Go to <span className="font-bold">Integrations → Outlook</span> to connect a mailbox first.</p>
                                        </div>
                                    </div>
                                )}

                                {/* Test Outlook connection */}
                                <button
                                    onClick={handleTest}
                                    disabled={testing || !config.selected_outlook_account_id}
                                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                                >
                                    {testing ? <RefreshCw size={14} className="animate-spin" /> : <Shield size={14} />}
                                    Test Outlook Connection
                                </button>

                                {testResult && (
                                    <div className={`flex items-start gap-2 p-3 rounded-xl text-xs font-medium ${testResult.ok ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}>
                                        {testResult.ok ? <CheckCircle2 size={14} className="mt-0.5 flex-shrink-0" /> : <XCircle size={14} className="mt-0.5 flex-shrink-0" />}
                                        {testResult.message}
                                    </div>
                                )}
                            </div>

                            {/* Alerts */}
                            {error && (
                                <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
                                    <AlertCircle size={14} /> {error}
                                </div>
                            )}
                            {success && (
                                <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 font-medium">
                                    <CheckCircle2 size={14} /> {success}
                                </div>
                            )}
                        </>
                    ) : null}
                </div>

                {/* Footer */}
                <div className="p-5 border-t border-slate-100 flex items-center justify-end gap-3 flex-shrink-0">
                    <button onClick={onClose} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors">
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={saving || loading}
                        className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
                    >
                        {saving ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                        Save Configuration
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

// ─── Preview Panel ────────────────────────────────────────────────────────────

const ReportPreview = ({ report, onClose }) => {
    if (!report) return (
        <div className="flex flex-col items-center justify-center h-full text-center px-12 py-20">
            <div className="w-20 h-20 bg-slate-100 rounded-3xl flex items-center justify-center mb-6">
                <Eye size={32} className="text-slate-300" />
            </div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">No Report Selected</p>
            <p className="text-slate-400 text-sm">Select a report from the list to preview its content</p>
        </div>
    );

    const data = report.report_json || {};

    return (
        <div className="flex flex-col h-full">
            {/* Preview Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
                <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Preview</p>
                    <h3 className="text-base font-black text-slate-900">{fmtDate(report.report_date)}</h3>
                </div>
                <div className="flex items-center gap-2">
                    <StatusBadge status={report.status} />
                </div>
            </div>

            {report.report_html ? (
                <div className="flex-1 overflow-auto">
                    <iframe
                        srcDoc={report.report_html}
                        title="Report Preview"
                        className="w-full h-full border-none"
                        sandbox="allow-same-origin"
                    />
                </div>
            ) : (
                /* Structured data fallback if HTML not yet stored */
                <div className="flex-1 overflow-auto p-6 space-y-5">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 gap-3">
                        {[
                            { label: 'Emails Received', value: data.totalEmails ?? '—', color: 'text-blue-600', bg: 'bg-blue-50' },
                            { label: 'Pushed to Cabinets', value: data.totalPushed ?? '—', color: 'text-emerald-600', bg: 'bg-emerald-50' },
                            { label: 'SAP Pushed', value: data.sapPushed ?? '—', color: 'text-amber-600', bg: 'bg-amber-50' },
                            { label: 'SAP Pending', value: data.sapNotPushed ?? '—', color: 'text-rose-600', bg: 'bg-rose-50' },
                        ].map(stat => (
                            <div key={stat.label} className={`${stat.bg} rounded-2xl p-4 text-center`}>
                                <p className={`text-3xl font-black ${stat.color}`}>{stat.value}</p>
                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">{stat.label}</p>
                            </div>
                        ))}
                    </div>

                    {/* Mailbox Breakdown */}
                    {data.emailsByMailbox?.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Emails by Mailbox</p>
                            </div>
                            {data.emailsByMailbox.map(m => (
                                <div key={m.email} className="flex items-center justify-between px-4 py-3 border-b border-slate-50 last:border-0">
                                    <span className="text-sm text-slate-700">{m.email}</span>
                                    <span className="font-black text-slate-900">{m.count}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Cabinet Breakdown */}
                    {data.cabinetBreakdown?.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Documents by Cabinet</p>
                            </div>
                            {data.cabinetBreakdown.map(c => (
                                <div key={c.cabinet_id} className="flex items-center justify-between px-4 py-3 border-b border-slate-50 last:border-0">
                                    <span className="text-sm text-slate-700">{c.cabinet_name}</span>
                                    <span className="font-black text-slate-900">{c.count}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Extraction Stats */}
                    {data.extractionStats?.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">AI Extraction Status</p>
                            </div>
                            {data.extractionStats.map(s => (
                                <div key={s.status} className="flex items-center justify-between px-4 py-3 border-b border-slate-50 last:border-0">
                                    <StatusBadge status={s.status} />
                                    <span className="font-black text-slate-900">{s.count}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Footer meta */}
            {report.sent_to && (
                <div className="flex-shrink-0 px-6 py-3 bg-slate-50 border-t border-slate-100 text-xs text-slate-500">
                    <span className="font-bold">Sent to:</span> {report.sent_to} · {fmtDateTime(report.sent_at)}
                </div>
            )}
            {report.error_detail && (
                <div className="flex-shrink-0 px-6 py-3 bg-rose-50 border-t border-rose-100 text-xs text-rose-600">
                    <span className="font-bold">Error:</span> {report.error_detail}
                </div>
            )}
        </div>
    );
};

// ─── Main Page ────────────────────────────────────────────────────────────────

const DailyReports = () => {
    const [reports, setReports] = useState([]);
    const [selectedReport, setSelectedReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [showConfig, setShowConfig] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [config, setConfig] = useState(null);
    const [toast, setToast] = useState(null);
    const toastTimer = useRef(null);

    const showToast = (msg, type = 'success') => {
        if (toastTimer.current) clearTimeout(toastTimer.current);
        setToast({ msg, type });
        toastTimer.current = setTimeout(() => setToast(null), 4000);
    };

    const fetchReports = useCallback(async (p = page) => {
        setLoading(true);
        try {
            const res = await APIbridge.client.get(`/org/reports?page=${p}&page_size=25`);
            setReports(res.data.reports || []);
            setTotalPages(res.data.total_pages || 1);
        } catch (e) {
            console.error('Failed to load reports', e);
        } finally {
            setLoading(false);
        }
    }, [page]);

    const fetchConfig = useCallback(async () => {
        try {
            const res = await APIbridge.client.get('/org/reports/config/settings');
            setConfig(res.data);
        } catch { /* ignore */ }
    }, []);

    useEffect(() => { fetchReports(); fetchConfig(); }, [fetchReports, fetchConfig]);

    const handleSelectReport = async (report) => {
        setSelectedReport(null);
        try {
            const res = await APIbridge.client.get(`/org/reports/${report.id}`);
            setSelectedReport(res.data);
        } catch {
            setSelectedReport(report);
        }
    };

    const handleGenerate = async (dateStr) => {
        setGenerating(true);
        try {
            const res = await APIbridge.client.post('/org/reports/generate', {
                date: dateStr || new Date().toISOString().split('T')[0]
            });
            const wasSent = res.data?.sent;
            showToast(
                wasSent ? `Report generated and sent to ${res.data.recipients?.join(', ')}` : 'Report generated successfully',
                'success'
            );
            await fetchReports(page);
            // Auto-select the newly generated report so the preview panel shows immediately
            if (res.data?.id) {
                try {
                    const detail = await APIbridge.client.get(`/org/reports/${res.data.id}`);
                    setSelectedReport(detail.data);
                } catch {
                    // fallback: select by matching date in the refreshed list
                    const todayStr = dateStr || new Date().toISOString().split('T')[0];
                    setSelectedReport(prev => prev); // trigger re-render; list click still works
                }
            }
        } catch (e) {
            showToast(e?.response?.data?.message || 'Failed to generate report', 'error');
        } finally {
            setGenerating(false);
        }
    };

    return (
        <div className="flex flex-col h-[calc(100vh-120px)] w-full">
            {/* ─── Header ─────────────────────────────────────────────────────── */}
            <div className="border-b border-slate-200 pb-6 mb-0 flex-shrink-0 px-0 pt-0">
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-slate-900 rounded-xl text-white shadow-lg">
                            <BarChart3 size={20} />
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Saudi · Exclusive</p>
                            <h1 className="text-2xl font-black text-slate-900 leading-tight">Daily Processing Reports</h1>
                            <p className="text-xs text-slate-500 mt-0.5">Auto-generated reports with email, cabinet & SAP insights</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                        {/* Config indicator */}
                        {config && (
                            <div className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${config.is_enabled ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                                {config.is_enabled ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                                {config.is_enabled ? `Auto-sends at ${config.send_time} IST` : 'Auto-send disabled'}
                            </div>
                        )}
                        <button
                            onClick={() => setShowConfig(true)}
                            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                            <Settings size={15} />
                            Configure
                        </button>
                        <button
                            onClick={() => handleGenerate()}
                            disabled={generating}
                            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-black bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-lg shadow-slate-900/20 disabled:opacity-50"
                        >
                            {generating ? <RefreshCw size={15} className="animate-spin" /> : <Play size={15} />}
                            Generate Today
                        </button>
                    </div>
                </div>
            </div>

            {/* ─── Body: Two-column ────────────────────────────────────────────── */}
            <div className="flex flex-1 overflow-hidden mt-6 gap-4 min-h-0">
                {/* LEFT: Report List */}
                <div className="w-80 flex-shrink-0 flex flex-col bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Report Archive</p>
                        <button onClick={() => fetchReports(page)} className="text-slate-400 hover:text-slate-700 transition-colors">
                            <RefreshCw size={14} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto">
                        {loading ? (
                            <div className="flex items-center justify-center py-16">
                                <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-600 rounded-full animate-spin" />
                            </div>
                        ) : reports.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                                <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mb-4">
                                    <FileText size={22} className="text-slate-300" />
                                </div>
                                <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">No Reports Yet</p>
                                <p className="text-slate-400 text-xs">Generate your first report using the button above</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-50">
                                {reports.map(report => {
                                    const isActive = selectedReport?.id === report.id;
                                    return (
                                        <button
                                            key={report.id}
                                            onClick={() => handleSelectReport(report)}
                                            className={`w-full flex items-center justify-between px-5 py-4 text-left transition-all hover:bg-slate-50 group ${isActive ? 'bg-slate-900 hover:bg-slate-900' : ''}`}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${isActive ? 'bg-white/10' : 'bg-slate-100 group-hover:bg-white'} transition-colors`}>
                                                    <Calendar size={14} className={isActive ? 'text-white' : 'text-slate-500'} />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className={`text-[11px] font-black truncate ${isActive ? 'text-white' : 'text-slate-800'}`}>
                                                        {fmtDate(report.report_date)}
                                                    </p>
                                                    <div className="mt-1">
                                                        <StatusBadge status={report.status} />
                                                    </div>
                                                </div>
                                            </div>
                                            <ChevronRight size={14} className={`flex-shrink-0 ${isActive ? 'text-white/60' : 'text-slate-300 group-hover:text-slate-500'}`} />
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="flex-shrink-0 flex items-center justify-center gap-3 px-4 py-3 border-t border-slate-100">
                            <button
                                disabled={page <= 1}
                                onClick={() => { const p = page - 1; setPage(p); fetchReports(p); }}
                                className="px-3 py-1.5 text-xs font-bold text-slate-600 border border-slate-200 rounded-lg disabled:opacity-40 hover:bg-slate-50 transition-colors"
                            >
                                ← Prev
                            </button>
                            <span className="text-[10px] font-black text-slate-400">{page} / {totalPages}</span>
                            <button
                                disabled={page >= totalPages}
                                onClick={() => { const p = page + 1; setPage(p); fetchReports(p); }}
                                className="px-3 py-1.5 text-xs font-bold text-slate-600 border border-slate-200 rounded-lg disabled:opacity-40 hover:bg-slate-50 transition-colors"
                            >
                                Next →
                            </button>
                        </div>
                    )}
                </div>

                {/* RIGHT: Preview panel */}
                <div className="flex-1 bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm flex flex-col min-w-0">
                    <ReportPreview report={selectedReport} onClose={() => setSelectedReport(null)} />
                </div>
            </div>

            {/* ─── Config Modal ─────────────────────────────────────────────────── */}
            <AnimatePresence>
                {showConfig && (
                    <ConfigModal
                        isOpen={showConfig}
                        onClose={() => { setShowConfig(false); fetchConfig(); }}
                        onSaved={() => { fetchConfig(); showToast('Configuration saved!'); }}
                    />
                )}
            </AnimatePresence>

            {/* ─── Toast ────────────────────────────────────────────────────────── */}
            <AnimatePresence>
                {toast && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 20 }}
                        className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl text-sm font-bold ${toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'}`}
                    >
                        {toast.type === 'error' ? <XCircle size={16} /> : <CheckCircle2 size={16} />}
                        {toast.msg}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default DailyReports;
