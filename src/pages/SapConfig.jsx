import { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, Database, Info, KeyRound, Link2, RefreshCw, Save, Server, Settings, ShieldCheck, Zap } from 'lucide-react';
import APIbridge from '../services/APIbridge';

const SapConfig = () => {
  const [config, setConfig] = useState({
    sap_base_url: '',
    company_db: '',
    username: '',
    password: '',
    api_version: 'v1',
    auto_reconnect: true,
    company_state: 'KA'
  });

  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saveStatus, setSaveStatus] = useState(null);
  const [status, setStatus] = useState('Pending Authentication');
  const [sessionExpiresIn, setSessionExpiresIn] = useState(0);
  const [renewFailures, setRenewFailures] = useState(0);
  const [isAutoRenewing, setIsAutoRenewing] = useState(false);

  // Session Timer Countdown
  useEffect(() => {
    let timer;
    if (sessionExpiresIn > 0) {
      timer = setInterval(() => {
        setSessionExpiresIn(prev => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    } else if (sessionExpiresIn === 0 && status === 'Connected' && !isAutoRenewing) {
      setStatus('Not Connected');
    }
    return () => clearInterval(timer);
  }, [sessionExpiresIn, status, isAutoRenewing]);

  // Automatic Session Renewal Logic
  useEffect(() => {
    const autoRenew = async () => {
      if (
        status === 'Connected' &&
        config.auto_reconnect &&
        sessionExpiresIn > 0 &&
        sessionExpiresIn <= 10 &&
        !isAutoRenewing &&
        renewFailures < 2
      ) {
        setIsAutoRenewing(true);
        try {
          console.log(`Auto-renewing SAP session... Attempt ${renewFailures + 1}`);
          const res = await APIbridge.testSapConnection(config);
          if (res && res.ok) {
            setSessionExpiresIn(res.session_expires_in || 0);
            setStatus('Connected');
            setRenewFailures(0);
          } else {
            console.warn('Auto renewal response failed:', res);
            const nextFailures = renewFailures + 1;
            setRenewFailures(nextFailures);
            if (nextFailures >= 2) {
              setStatus('Not Connected');
              setSessionExpiresIn(0);
            }
          }
        } catch (err) {
          console.error('Auto renewal error:', err);
          const nextFailures = renewFailures + 1;
          setRenewFailures(nextFailures);
          if (nextFailures >= 2) {
            setStatus('Not Connected');
            setSessionExpiresIn(0);
          }
        } finally {
          setIsAutoRenewing(false);
        }
      }
    };
    autoRenew();
  }, [sessionExpiresIn, status, isAutoRenewing, renewFailures, config]);

  const formatTime = (seconds) => {
    if (seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Load config on mount
  useEffect(() => {
    const loadConfig = async () => {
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
          const initialStatus = res.status === 'Connected' 
            ? (res.session_expires_in > 0 ? 'Connected' : 'Not Connected')
            : 'Configured';
          setStatus(initialStatus);
          setSessionExpiresIn(res.session_expires_in || 0);
        }
      } catch (err) {
        console.error('Failed to load SAP configuration:', err);
      } finally {
        setLoading(false);
      }
    };
    loadConfig();
  }, []);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await APIbridge.testSapConnection(config);
      if (res && res.ok) {
        setTestResult({ success: true, message: res.message });
        setStatus('Connected');
        setSessionExpiresIn(res.session_expires_in || 0);
        setRenewFailures(0);
      } else {
        setTestResult({ success: false, message: res?.message || 'Connection failed. Please verify credentials.' });
        setStatus('Failed');
      }
    } catch (err) {
      setTestResult({ success: false, message: APIbridge.getError(err) });
      setStatus('Failed');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaveStatus(null);
    try {
      const res = await APIbridge.saveSapConfig(config);
      if (res && res.ok) {
        setSaveStatus({ success: true, message: res.message });
        setRenewFailures(0);
        setTimeout(() => setSaveStatus(null), 4000);
      } else {
        setSaveStatus({ success: false, message: res?.message || 'Failed to save configuration.' });
      }
    } catch (err) {
      setSaveStatus({ success: false, message: APIbridge.getError(err) });
    }
  };


  if (loading) {
    return (
      <div className="w-full h-[60vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
        <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Loading SAP Environment</p>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4 flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
            <div className="p-3 bg-indigo-600 text-white rounded-2xl shadow-lg shadow-indigo-100">
                <Database size={24} />
            </div>
            <div>
                <p className="text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] mb-1">INTEGRATION</p>
                <h1 className="text-xl font-black text-slate-900">SAP Business One Config</h1>
                <p className="text-sm text-slate-500 mt-1">Configure your connection to the SAP Business One Service Layer.</p>
            </div>
        </div>
      </div>

      {saveStatus && (
        <div className={`p-4 rounded-2xl border flex items-center gap-3 animate-fade-in ${saveStatus.success ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
          {saveStatus.success ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          <p className="text-xs font-semibold">{saveStatus.message}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Main Config Card */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-8 py-6 border-b border-slate-50 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Service Layer Settings</h2>
                <p className="text-[11px] text-slate-400 font-medium">Verify credentials and Company Database parameters</p>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 bg-indigo-50 rounded-lg">
                <ShieldCheck size={14} className="text-indigo-600" />
                <span className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">Secure AES Encryption</span>
              </div>
            </div>
            
            <div className="p-8 space-y-6">
              <div className="grid grid-cols-1 gap-6">
                <div className="group">
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">SAP Base URL</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                        <Link2 size={16} />
                    </div>
                    <input 
                      type="text" 
                      className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                      placeholder="https://api.wbldc.in:50000"
                      value={config.sap_base_url}
                      onChange={(e) => setConfig({...config, sap_base_url: e.target.value})}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="group">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">Company DB</label>
                         <div className="relative">
                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                                <Server size={16} />
                            </div>
                            <input 
                            type="text" 
                            className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                            placeholder="4"
                            value={config.company_db}
                            onChange={(e) => setConfig({...config, company_db: e.target.value})}
                            />
                        </div>
                    </div>

                    <div className="group">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">API Version</label>
                        <select 
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 appearance-none cursor-pointer"
                        value={config.api_version}
                        onChange={(e) => setConfig({...config, api_version: e.target.value})}
                        >
                        <option value="v1">Version 1 (v1)</option>
                        <option value="v2">Version 2 (v2)</option>
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="group">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">Username</label>
                         <div className="relative">
                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                                <KeyRound size={16} />
                            </div>
                            <input 
                            type="text" 
                            className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                            placeholder="manager"
                            value={config.username}
                            onChange={(e) => setConfig({...config, username: e.target.value})}
                            />
                        </div>
                    </div>

                    <div className="group">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">Password</label>
                         <div className="relative">
                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                                <Zap size={16} />
                            </div>
                            <input 
                            type="password" 
                            className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                            placeholder="••••••••••••••••"
                            value={config.password}
                            onChange={(e) => setConfig({...config, password: e.target.value})}
                            />
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                    <div className="group">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">Company Billing State</label>
                         <div className="relative">
                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                                <Database size={16} />
                            </div>
                            <input 
                            type="text" 
                            className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                            placeholder="e.g. KA"
                            value={config.company_state || ''}
                            onChange={(e) => setConfig({...config, company_state: e.target.value.toUpperCase()})}
                            />
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1.5">Registered Indian State Code (e.g. TN, KA, MH) for GST tax resolution mapping.</p>
                    </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="checkbox"
                    id="auto_reconnect"
                    className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                    checked={config.auto_reconnect}
                    onChange={(e) => setConfig({...config, auto_reconnect: e.target.checked})}
                  />
                  <label htmlFor="auto_reconnect" className="text-xs font-bold text-slate-500 select-none cursor-pointer">
                    Enable Auto Reconnect (Automatic Session Renewal)
                  </label>
                </div>
              </div>
            </div>

            <div className="px-8 py-5 bg-slate-50/50 border-t border-slate-50 flex items-center justify-between gap-4">
                <button
                    type="button"
                    disabled={testing}
                    onClick={handleTestConnection}
                    className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-widest rounded-xl transition-all flex items-center gap-2 group disabled:opacity-50 active:scale-95"
                >
                    <RefreshCw size={14} className={`group-hover:rotate-45 transition-transform ${testing ? 'animate-spin' : ''}`} />
                    {testing ? 'Testing...' : 'Test Connection'}
                </button>

                <button 
                    onClick={handleSave}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-widest rounded-xl shadow-lg shadow-indigo-100 transition-all flex items-center gap-2 group active:scale-95"
                >
                    <Save size={14} className="group-hover:scale-110 transition-transform" />
                    Save Configuration
                </button>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {/* Integration Status Card */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-8 group overflow-hidden relative">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:scale-110 transition-transform">
                <ShieldCheck size={80} className="text-indigo-600" />
            </div>
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-6">Integration Status</h3>
            
            <div className={`flex items-center gap-4 p-4 rounded-2xl border mb-6 transition-colors ${
              status === 'Connected' 
                ? 'bg-emerald-50/50 border-emerald-100 text-emerald-700 group-hover:bg-emerald-50' 
                : status === 'Configured'
                  ? 'bg-blue-50/50 border-blue-100 text-blue-700 group-hover:bg-blue-50'
                  : status === 'Failed' || status === 'Not Connected'
                    ? 'bg-rose-50/50 border-rose-100 text-rose-700 group-hover:bg-rose-50'
                    : 'bg-orange-50/50 border-orange-100 text-orange-700 group-hover:bg-orange-50'
            }`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                status === 'Connected' 
                  ? 'bg-emerald-100 text-emerald-600' 
                  : status === 'Configured'
                    ? 'bg-blue-100 text-blue-600'
                    : status === 'Failed' || status === 'Not Connected'
                      ? 'bg-rose-100 text-rose-600'
                      : 'bg-orange-100 text-orange-600'
              }`}>
                {status === 'Connected' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
              </div>
              <span className="text-xs font-black uppercase tracking-widest">{status}</span>
            </div>

            {testResult && (
              <div className={`p-4 rounded-2xl border text-xs font-semibold leading-relaxed mb-6 animate-fade-in ${
                testResult.success 
                  ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                  : 'bg-rose-50 border-rose-100 text-rose-800'
              }`}>
                {testResult.message}
              </div>
            )}

            {/* Session Timer Widget */}
            {(status === 'Connected' || status === 'Not Connected') && (
              <div className="p-4 rounded-2xl border bg-slate-50 border-slate-200 mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${sessionExpiresIn > 0 ? 'bg-indigo-100 text-indigo-600 animate-pulse' : 'bg-slate-200 text-slate-500'}`}>
                    <Server size={14} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Active B1 Session</p>
                    <p className="text-xs font-bold text-slate-700">{sessionExpiresIn > 0 ? 'Connected to SLD' : 'Session Expired'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-black text-indigo-600 tracking-wider font-mono">{formatTime(sessionExpiresIn)}</p>
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Remaining</p>
                </div>
              </div>
            )}

            <p className="text-[12px] text-slate-500 leading-[1.6] font-medium">
              SAP Business One Service Layer provides direct programmatic access to Purchase Orders and master tables. Ensure the server address is fully accessible and username contains adequate query permissions.
            </p>
          </div>

          {/* Quick Setup Card */}
          <div className="bg-indigo-600 rounded-3xl shadow-xl shadow-indigo-150 p-8 text-white relative overflow-hidden group">
            <div className="absolute -bottom-8 -right-8 w-32 h-32 bg-white/10 rounded-full blur-2xl group-hover:bg-white/20 transition-all" />
            
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-white/20 rounded-lg">
                <Zap size={16} className="text-indigo-100" />
              </div>
              <h3 className="text-xs font-black uppercase tracking-[0.2em]">Deployment Guide</h3>
            </div>

            <ul className="space-y-4">
              {[
                  "Verify SAP B1 Service Layer is running on port 50000.",
                  "Enable cross-origin resource sharing or use backend proxies.",
                  "Create standard API limits for continuous background workers.",
                  "Validate SAP connection by executing manual test."
              ].map((text, i) => (
                <li key={i} className="flex gap-3 text-[12px] font-medium text-indigo-50 leading-snug">
                  <div className="flex-shrink-0 w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
                    <CheckCircle size={10} className="text-indigo-200" />
                  </div>
                  {text}
                </li>
              ))}
            </ul>

            <div className="mt-8 pt-6 border-t border-white/10 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-200">
                <Info size={12} />
                Dynamic Enterprise Platform 2.0
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SapConfig;
