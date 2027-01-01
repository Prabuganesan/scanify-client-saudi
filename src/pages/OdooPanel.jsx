import React, { useEffect, useState } from 'react';
import APIbridge from '../services/APIbridge';

const MASKED_SENTINEL = '••••••••••••••••••••••••';

export default function OdooPanel({ orgId }) {
  const [url, setUrl] = useState('');
  const [database, setDatabase] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let mounted = true;
    async function loadConfig() {
      try {
        const query = orgId ? `?orgId=${encodeURIComponent(orgId)}` : '';
        const res = await APIbridge.client.get(`/org/integrations/odoo/config${query}`);
        const data = res?.data;
        if (mounted && data) {
          if (data.url) setUrl(data.url);
          if (data.database) setDatabase(data.database);
          if (data.hasApiKey) {
            setHasApiKey(true);
            setApiKey(MASKED_SENTINEL);
          }
        }
      } catch {
        // Not configured yet
      }
    }
    loadConfig();
    return () => {
      mounted = false;
    };
  }, [orgId]);

  const getEffectiveApiKey = () => {
    if (!apiKey || apiKey === MASKED_SENTINEL) return undefined;
    return apiKey.trim() || undefined;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!apiKey.trim()) {
      setErrorMsg('Please enter Odoo API Key.');
      setStatusMsg('');
      return;
    }
    setLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const effectiveKey = getEffectiveApiKey();
      const res = await APIbridge.client.post('/org/integrations/odoo/config', {
        ...(orgId ? { orgId } : {}),
        url: url.trim(),
        database: database.trim(),
        ...(effectiveKey ? { apiKey: effectiveKey } : {}),
        isEnabled: true,
      });
      if (res?.data?.config?.hasApiKey) {
        setHasApiKey(true);
        setApiKey(MASKED_SENTINEL);
      }
      setStatusMsg('Odoo configuration saved successfully.');
    } catch (err) {
      setErrorMsg(APIbridge.getError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async () => {
    if (!url.trim() || !database.trim()) {
      setErrorMsg('Please enter Odoo URL and Database.');
      setStatusMsg('');
      return;
    }
    if (!apiKey.trim()) {
      setErrorMsg('Please enter Odoo API Key.');
      setStatusMsg('');
      return;
    }
    setLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const effectiveKey = getEffectiveApiKey();
      const res = await APIbridge.client.post('/org/integrations/odoo/test', {
        ...(orgId ? { orgId } : {}),
        url: url.trim(),
        database: database.trim(),
        ...(effectiveKey ? { apiKey: effectiveKey } : {}),
      });
      const data = res?.data;
      const user = data?.connectedUser?.name || data?.connectedUser?.login || 'Odoo User';
      setStatusMsg(`Connected to Odoo successfully as ${user}.`);
    } catch (err) {
      setErrorMsg(APIbridge.getError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Odoo URL</label>
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-company.odoo.com"
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Database</label>
          <input
            type="text"
            value={database}
            onChange={(e) => setDatabase(e.target.value)}
            placeholder="Odoo Database Name"
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">API Key</label>
          <input
            type="password"
            autoComplete="new-password"
            value={apiKey}
            onFocus={() => {
              if (apiKey === MASKED_SENTINEL) setApiKey('');
            }}
            onBlur={() => {
              if (!apiKey && hasApiKey) setApiKey(MASKED_SENTINEL);
            }}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Enter Odoo API Key"
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            required
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="rounded bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save Configuration'}
          </button>
          <button
            type="button"
            onClick={handleTest}
            disabled={loading}
            className="rounded border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Test Connection
          </button>
        </div>
      </form>

      {statusMsg && <div className="rounded bg-green-50 p-2 text-xs text-green-700">{statusMsg}</div>}
      {errorMsg && <div className="rounded bg-red-50 p-2 text-xs text-red-700">{errorMsg}</div>}
    </div>
  );
}
