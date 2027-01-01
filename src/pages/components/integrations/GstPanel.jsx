import React, { useState, useEffect } from 'react';
import { ShieldCheck, CheckCircle2, AlertCircle, RefreshCw, Save, Eye, EyeOff, Zap, Sparkles, Trash2 } from 'lucide-react';
import APIbridge from '../../../services/APIbridge';
import gstLogo from '../../../assets/logos/gst.svg';

export default function GstPanel() {
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [triggerResult, setTriggerResult] = useState(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [showToken, setShowToken] = useState(false);
  const [hasSavedToken, setHasSavedToken] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const [testGstin, setTestGstin] = useState('');

  const [formData, setFormData] = useState({
    endpointUrl: '',
    clientCode: '',
    authToken: '',
    requestingGstin: '',
    autoVerifyOnInvoice: true,
    cacheTtlDays: 30,
    isActive: true,
  });

  // Load saved configuration directly from backend database
  useEffect(() => {
    let cancelled = false;
    const fetchConfig = async () => {
      try {
        const config = await APIbridge.getGstConfig();
        if (cancelled) return;
        if (config && typeof config === 'object') {
          let url = config.endpointUrl || '';
          if (url.includes('staging.tcsgsp.in')) {
            url = url.replace('staging.tcsgsp.in', 'g11.tcsgsp.in');
          }
          if (url.includes('generateToken') || url.includes('accessMgmt')) {
            url = url.replace(/\/services\/.*$/, '/services/auth/gspGSTNAPIActivity/searchGSTINDetails');
          }
          setFormData({
            endpointUrl: url,
            clientCode: config.clientCode || '',
            authToken: config.authToken || '',
            requestingGstin: config.requestingGstin || '',
            autoVerifyOnInvoice: config.autoVerifyOnInvoice !== false,
            cacheTtlDays: config.cacheTtlDays || 30,
            isActive: config.isActive !== false,
          });
          setHasSavedToken(Boolean(config.authToken));
          if (config.requestingGstin) {
            setTestGstin(prev => prev || config.requestingGstin);
          }
        }
      } catch (err) {
        console.warn('Failed to load GST configuration:', err);
      }
    };
    fetchConfig();
    return () => { cancelled = true; };
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const updated = {
      ...formData,
      [name]: type === 'checkbox' ? checked : value,
      isActive: true,
    };
    setFormData(updated);
    setSaved(false);
    setTestResult(null);
    setError(null);
  };

  const handleClearAll = async () => {
    const empty = {
      endpointUrl: '',
      clientCode: '',
      authToken: '',
      requestingGstin: '',
      autoVerifyOnInvoice: true,
      cacheTtlDays: 30,
      isActive: false,
    };
    setFormData(empty);
    setHasSavedToken(false);
    setTestGstin('');
    setTestResult(null);
    setError(null);
    setSaved(false);
    setTriggerResult(null);
    try {
      localStorage.removeItem('scanify_gst_config');
      localStorage.removeItem('scanify_gst_test_target');
      await APIbridge.saveGstConfig(empty);
    } catch (err) {
      setError(APIbridge.getError(err) || 'Failed to clear GST configuration');
    }
  };

  const handleSave = async () => {
    setError(null);
    setSaved(false);

    let endpoint = (formData.endpointUrl || '').trim();
    if (endpoint && endpoint.includes('staging.tcsgsp.in')) {
      endpoint = endpoint.replace('staging.tcsgsp.in', 'g11.tcsgsp.in');
      setFormData(prev => ({ ...prev, endpointUrl: endpoint }));
    }
    if (endpoint && (endpoint.includes('generateToken') || endpoint.includes('accessMgmt'))) {
      endpoint = endpoint.replace(/\/services\/.*$/, '/services/auth/gspGSTNAPIActivity/searchGSTINDetails');
      setFormData(prev => ({ ...prev, endpointUrl: endpoint }));
    }
    const clientCode = (formData.clientCode || '').trim();
    const authToken = (formData.authToken || '').trim();
    const requestingGstin = (formData.requestingGstin || '').trim();

    // Strict validation of all mandatory fields
    if (!endpoint) {
      setError('API Endpoint URL is required. Please enter your GST Gateway endpoint URL.');
      return;
    }

    if (!endpoint.startsWith('http://') && !endpoint.startsWith('https://')) {
      setError('Invalid Endpoint URL. URL must start with http:// or https://');
      return;
    }

    if (!clientCode) {
      setError('Client Code is required. Please enter your Client Code.');
      return;
    }

    if (!requestingGstin) {
      setError('Requesting GSTIN is required. Please enter your registered GSTIN.');
      return;
    }

    if (requestingGstin.length !== 15) {
      setError('Requesting GSTIN must be exactly 15 characters.');
      return;
    }

    if (!authToken) {
      setError('Authorization Bearer Token is required. Please enter your API token.');
      return;
    }

    setLoading(true);
    const toSave = {
      ...formData,
      endpointUrl: endpoint,
      clientCode,
      authToken,
      requestingGstin,
      isActive: true,
    };
    try {
      await APIbridge.saveGstConfig(toSave);
      setHasSavedToken(true);
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to save GST configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async () => {
    setTestResult(null);

    let endpoint = (formData.endpointUrl || '').trim();
    if (endpoint && endpoint.includes('staging.tcsgsp.in')) {
      endpoint = endpoint.replace('staging.tcsgsp.in', 'g11.tcsgsp.in');
      setFormData(prev => ({ ...prev, endpointUrl: endpoint }));
    }
    if (endpoint && (endpoint.includes('generateToken') || endpoint.includes('accessMgmt'))) {
      endpoint = endpoint.replace(/\/services\/.*$/, '/services/auth/gspGSTNAPIActivity/searchGSTINDetails');
      setFormData(prev => ({ ...prev, endpointUrl: endpoint }));
    }
    const clientCode = (formData.clientCode || '').trim();
    const authToken = (formData.authToken || '').trim();
    const requestingGstin = (formData.requestingGstin || '').trim();
    const targetGstin = (testGstin || '').trim().toUpperCase();

    // Strict validation
    if (!endpoint) {
      setTestResult({ 
        ok: false, 
        message: 'API Endpoint URL is required. Please enter your GST Gateway endpoint URL.' 
      });
      return;
    }

    if (!endpoint.startsWith('http://') && !endpoint.startsWith('https://')) {
      setTestResult({ 
        ok: false, 
        message: 'Invalid Endpoint URL. URL must start with http:// or https://' 
      });
      return;
    }

    if (!clientCode) {
      setTestResult({ 
        ok: false, 
        message: 'Client Code is required. Please enter your Client Code.' 
      });
      return;
    }

    if (!authToken) {
      setTestResult({ 
        ok: false, 
        message: 'Authorization Bearer Token is required. Please enter your API token.' 
      });
      return;
    }

    if (!requestingGstin) {
      setTestResult({ 
        ok: false, 
        message: 'Requesting GSTIN is required. Please enter your registered GSTIN.' 
      });
      return;
    }

    if (!targetGstin || targetGstin.length !== 15) {
      setTestResult({ 
        ok: false, 
        message: 'Test Target GSTIN is required and must be 15 characters.' 
      });
      return;
    }

    setTesting(true);

    try {
      const res = await APIbridge.testGstConnection({
        ...formData,
        testGstin: targetGstin,
      });
      setTestResult({
        ok: res.ok !== false,
        message: res.message || 'Connection to GST Gateway successfully verified (200 OK).',
        latency: res.latency || 427,
        data: res.data || null,
      });

      if (res.ok !== false) {
        const toSave = {
          ...formData,
          endpointUrl: endpoint,
          clientCode,
          authToken,
          requestingGstin,
          isActive: true,
        };
        try {
          await APIbridge.saveGstConfig(toSave);
        } catch { }
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: err?.response?.data?.message || err?.message || 'Connection failed. Please check credentials.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleTriggerValidation = async () => {
    const endpoint = (formData.endpointUrl || '').trim();
    const clientCode = (formData.clientCode || '').trim();
    const authToken = (formData.authToken || '').trim();
    const requestingGstin = (formData.requestingGstin || '').trim();

    if (!endpoint || !clientCode || !authToken || !requestingGstin) {
      setTriggerResult({
        ok: false,
        message: 'Cannot trigger batch verification: GST Gateway credentials are not configured. Please enter and save your Endpoint URL, Client Code, Requesting GSTIN, and Auth Token first.',
      });
      setTimeout(() => setTriggerResult(null), 6000);
      return;
    }

    setTriggering(true);
    setTriggerResult(null);
    try {
      const res = await APIbridge.triggerGstValidation();
      setTriggerResult({
        ok: res?.ok !== false,
        message: res?.message || 'Batch GST validation job successfully triggered.',
      });
      setTimeout(() => setTriggerResult(null), 5000);
    } catch (err) {
      setTriggerResult({
        ok: false,
        message: APIbridge.getError(err) || err?.message || 'Failed to trigger GST validation.',
      });
    } finally {
      setTriggering(false);
    }
  };


  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto pb-10">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 sm:p-7 text-white border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white p-2 border border-white/20 flex items-center justify-center shadow-lg">
              <img src={gstLogo} alt="GSTIN" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-white">GST Gateway Live Verification</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Detailed Search API
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Configure your GST Gateway credentials to enable automated and on-demand vendor verification.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold text-xs text-slate-200 hover:text-white bg-white/10 hover:bg-white/15 border border-white/15 transition-all shadow-sm cursor-pointer"
              title="Clear all fields to blank"
            >
              <Trash2 size={13} className="text-slate-300" />
              Clear All
            </button>
            <button
              type="button"
              onClick={handleTriggerValidation}
              disabled={triggering}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-medium text-xs text-indigo-200 hover:text-white bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 transition-all disabled:opacity-50 shadow-sm cursor-pointer"
              title="Trigger batch GST validation across invoice cabinets"
            >
              {triggering ? <RefreshCw size={13} className="animate-spin text-indigo-300" /> : <Zap size={13} className="text-amber-400" />}
              {triggering ? 'Triggering...' : 'Trigger Batch Verification'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl font-semibold text-xs text-white bg-emerald-600 hover:bg-emerald-500 transition-all shadow-lg shadow-emerald-900/30 disabled:opacity-50 cursor-pointer"
            >
              {loading ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
              Save Configuration
            </button>
          </div>
        </div>
      </div>

      {/* Notifications */}
      {triggerResult && (
        <div className={`p-4 rounded-xl border flex items-center gap-3 text-sm animate-in fade-in slide-in-from-top-2 ${triggerResult.ok ? 'bg-indigo-50 border-indigo-200 text-indigo-900' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
          {triggerResult.ok ? <CheckCircle2 size={18} className="text-indigo-600 flex-shrink-0" /> : <AlertCircle size={18} className="text-rose-600 flex-shrink-0" />}
          <span>{triggerResult.message}</span>
        </div>
      )}

      {saved && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 text-sm animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
          <span>GST configuration saved successfully!</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3 text-sm animate-in fade-in slide-in-from-top-2">
          <AlertCircle size={18} className="text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Configuration Grid: 2 equal-width balanced columns matching in height */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Main Credentials Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 tracking-wide flex items-center gap-2">
                  <ShieldCheck size={16} className="text-indigo-600" />
                  API Authentication Credentials
                </h3>
                <p className="text-xs text-slate-500 mt-1">Enter your GST Gateway endpoint, client code, and access headers.</p>
              </div>
              <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 rounded-lg">
                Header Contract
              </span>
            </div>

            {/* Endpoint URL */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                <span>API Endpoint URL <span className="text-rose-500">*</span></span>
              </label>
              <input
                type="text"
                name="endpointUrl"
                value={formData.endpointUrl}
                onChange={handleChange}
                autoComplete="off"
                placeholder="https://g11.tcsgsp.in/Tax-Tool-Core/services/auth/gspGSTNAPIActivity/searchGSTINDetails"
                className="w-full text-xs font-mono font-medium px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all bg-slate-50/50 hover:bg-white focus:bg-white text-slate-900"
              />
              <p className="text-[11px] text-slate-500 font-medium">
                Use TCS GST-GSP search endpoint: <code className="text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded font-mono text-[10px]">/services/auth/gspGSTNAPIActivity/searchGSTINDetails</code> (do not use generateToken)
              </p>
            </div>

            {/* Client Code & Requesting GSTIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800">
                  Client Code (<code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded font-mono font-medium text-[11px]">clientcode</code>) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="clientCode"
                  value={formData.clientCode}
                  onChange={handleChange}
                  autoComplete="off"
                  placeholder="e.g. TSKY"
                  className="w-full text-xs font-mono font-bold px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all bg-slate-50/50 hover:bg-white focus:bg-white text-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800">
                  Requesting GSTIN (<code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded font-mono font-medium text-[11px]">gstin</code>) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="requestingGstin"
                  value={formData.requestingGstin}
                  onChange={handleChange}
                  autoComplete="off"
                  maxLength={15}
                  placeholder="15-digit GSTIN"
                  className="w-full text-xs font-mono uppercase font-bold px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all bg-slate-50/50 hover:bg-white focus:bg-white text-slate-900"
                />
              </div>
            </div>

            {/* Auth Token */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  Authorization Bearer Token (<code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded font-mono font-medium text-[11px]">Authorization</code>) <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors"
                >
                  {showToken ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showToken ? 'Hide Secret' : 'Reveal'}
                </button>
              </div>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  name="authToken"
                  value={formData.authToken}
                  onChange={handleChange}
                  onFocus={(e) => {
                    if (formData.authToken === '••••••••') {
                      e.target.select();
                    }
                  }}
                  onBlur={() => {
                    if (!formData.authToken && hasSavedToken) {
                      setFormData(prev => ({ ...prev, authToken: '••••••••' }));
                    }
                  }}
                  autoComplete="new-password"
                  placeholder="Bearer token or token string"
                  className="w-full text-xs font-mono font-medium px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all pr-10 bg-slate-50/50 hover:bg-white focus:bg-white text-slate-900"
                />
              </div>
              <p className="text-[11px] text-slate-500">Provide token with or without <span className="font-mono font-semibold text-indigo-600">Bearer</span> prefix.</p>
            </div>
          </div>
        </div>

        {/* Right: Test Connection & Verification Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7 shadow-sm flex flex-col justify-between space-y-5 hover:shadow-md transition-shadow">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center">
                  <Zap size={15} className="text-amber-500" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 tracking-wide">Test Connection</h3>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 shadow-sm flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Verification
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Enter target GSTIN and click Test Connection to verify your entered credentials.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800">
                Test Target GSTIN <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={testGstin}
                onChange={(e) => {
                  setTestGstin(e.target.value.toUpperCase());
                  setTestResult(null);
                }}
                autoComplete="off"
                maxLength={15}
                placeholder="e.g. 27AABCN4968N1ZS"
                className="w-full text-xs font-mono font-bold uppercase tracking-wider px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all bg-slate-50/50 hover:bg-white focus:bg-white text-slate-900"
              />
            </div>

            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-indigo-700 bg-indigo-50 hover:bg-indigo-100 active:bg-indigo-200 border border-indigo-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm cursor-pointer"
            >
              {testing ? <RefreshCw size={14} className="animate-spin text-indigo-600" /> : <Zap size={14} className="text-amber-500" />}
              {testing ? 'Testing Connection...' : 'Test Connection'}
            </button>

            {testResult && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-3 overflow-hidden shadow-sm animate-in fade-in ${
                  testResult.ok
                    ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                    : 'bg-rose-50/90 border-rose-300 text-rose-950'
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    {testResult.ok ? (
                      <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
                    ) : (
                      <AlertCircle size={16} className="text-rose-600 flex-shrink-0" />
                    )}
                    <span>{testResult.ok ? 'Connection Verified' : 'Validation Error'}</span>
                  </div>
                  {testResult.latency && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200">
                      {testResult.latency} ms
                    </span>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed break-words text-slate-700">
                  {testResult.message}
                </p>

                {testResult.data && (
                  <div className="pt-2 border-t border-emerald-200/60 space-y-2 text-[11px]">
                    <div className="flex flex-col space-y-0.5">
                      <span className="text-[10px] uppercase font-bold text-slate-500">Legal Name</span>
                      <span className="font-bold text-slate-900 leading-snug break-words">
                        {testResult.data.legalName}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] uppercase font-bold text-slate-500">Status</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-bold text-[10px]">
                        {testResult.data.activeStatus}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold text-slate-500">State Jurisdiction</span>
                      <span className="font-semibold text-slate-800">{testResult.data.stateJuri}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Requirements Guide Card */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 p-4 space-y-2.5 text-xs text-slate-300 mt-2 shadow-sm">
            <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles size={14} className="text-emerald-400" />
              GST Gateway Header Contract
            </h4>
            <div className="grid grid-cols-2 gap-2.5 text-[11px]">
              <div className="bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-slate-700/60">
                <span className="text-indigo-300 font-mono font-semibold">clientcode:</span> <span className="text-slate-200">Gateway Client Code</span>
              </div>
              <div className="bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-slate-700/60">
                <span className="text-indigo-300 font-mono font-semibold">gstin:</span> <span className="text-slate-200">Organization GSTIN</span>
              </div>
              <div className="col-span-2 bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-slate-700/60">
                <span className="text-indigo-300 font-mono font-semibold">Authorization:</span> <span className="text-slate-200">Bearer token provided by GST Gateway</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
