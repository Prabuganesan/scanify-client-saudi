import React, { useState, useEffect } from 'react';
import { Database, CheckCircle, RefreshCcw, Save, AlertCircle } from 'lucide-react';
import APIbridge from '../../../services/APIbridge';

export default function TallyPanel() {
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [testResult, setTestResult] = useState(null);

  const [formData, setFormData] = useState({
    companyName: 'Scanify',
    endpointUrl: 'http://localhost:9000',
    syncMode: 'direct',
    syncInterval: 'manual'
  });

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const config = await APIbridge.getTallyConfig();
        if (config && config.endpointUrl) {
          setFormData({
            companyName: config.companyName || 'Scanify',
            endpointUrl: config.endpointUrl,
            syncMode: config.syncMode || 'direct',
            syncInterval: config.syncInterval || 'manual'
          });
        } else {
          setFormData({
            companyName: 'Scanify',
            endpointUrl: '',
            syncMode: 'direct',
            syncInterval: 'manual'
          });
        }
      } catch (err) {
        console.error('Failed to load Tally config:', err);
      }
    };
    fetchConfig();
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setSaved(false);
  };

  const handleSave = async () => {
    setLoading(true);
    setError(null);
    try {
      await APIbridge.saveTallyConfig(formData);
      setSaved(true);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to save configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await APIbridge.client.post('/org/integrations/tally/test', { endpointUrl: formData.endpointUrl });
      setTestResult({ ok: res.data.ok !== false, message: res.data.message || `Connection to Tally Server on ${formData.endpointUrl} successful.` });
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message || 'Connection failed';
      setTestResult({ ok: false, message: errMsg });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header removed from here, it's redundant when using the box layout */}

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-xl flex items-center gap-2 text-sm border border-red-100">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {testResult && (
        <div className={`p-4 rounded-xl flex items-center gap-2 text-sm border ${testResult.ok ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-red-50 text-red-700 border-red-100'}`}>
          {testResult.ok ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          {testResult.message}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">ODBC Connection Settings</h2>
                <p className="text-[10px] text-slate-500 font-medium">Configure Tally endpoint and sync behavior</p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Company Name (Exact Match)</label>
          <input
            type="text"
            name="companyName"
            value={formData.companyName}
            onChange={handleChange}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
            placeholder="e.g. Scanify Private Limited"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Tally Server Endpoint (ODBC/HTTP)</label>
          <input
            type="text"
            name="endpointUrl"
            value={formData.endpointUrl}
            onChange={handleChange}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
            placeholder="http://localhost:9000"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Sync Mode</label>
          <select
            name="syncMode"
            value={formData.syncMode}
            onChange={handleChange}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
          >
            <option value="direct">Direct HTTP Push (Server Mode)</option>
            <option value="agent">On-Premise Sync Agent</option>
            <option value="manual">Manual XML File Export</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Auto-Sync Interval</label>
          <select
            name="syncInterval"
            value={formData.syncInterval}
            onChange={handleChange}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
          >
            <option value="manual">Manual Only</option>
            <option value="15">Every 15 minutes</option>
            <option value="30">Every 30 minutes</option>
            <option value="60">Every 1 hour</option>
          </select>
        </div>
                </div>
              </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || loading}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 rounded-xl transition-all flex items-center gap-2 border border-slate-200 shadow-sm disabled:opacity-50"
              >
                {testing ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <RefreshCcw className="w-4 h-4" />}
                Test Connection
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={loading}
                className={`px-6 py-2 text-sm font-semibold text-white rounded-xl transition-all flex items-center gap-2 shadow-sm disabled:opacity-50 ${saved ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'}`}
              >
                {loading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : (saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />)}
                {saved ? 'Saved' : 'Save Configuration'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
