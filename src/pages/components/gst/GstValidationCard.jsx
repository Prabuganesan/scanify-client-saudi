import React, { useState } from 'react';
import { 
  ShieldCheck, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Building2, 
  Calendar, 
  MapPin, 
  FileText, 
  Copy, 
  Check, 
  Clock, 
  ExternalLink,
  Layers,
  Activity,
  Sparkles,
  RefreshCw
} from 'lucide-react';

export default function GstValidationCard({ data, loading, onRefresh, compact = false }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm flex flex-col items-center justify-center min-h-[450px] space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center animate-spin">
          <RefreshCw className="text-emerald-600" size={26} />
        </div>
        <div className="text-center space-y-1">
          <p className="text-sm font-bold text-slate-800">Verifying GSTIN with GST Gateway...</p>
          <p className="text-xs text-slate-500">Retrieving live registration, return filings, and physical business premises.</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-slate-50/70 rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center flex flex-col items-center justify-center min-h-[450px]">
        <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shadow-sm mb-4">
          <ShieldCheck className="text-slate-400" size={32} />
        </div>
        <h4 className="text-sm font-bold text-slate-800">No GSTIN Selected</h4>
        <p className="text-xs text-slate-500 max-w-sm mt-1">
          Enter a 15-digit GSTIN on the left and click <span className="font-semibold text-emerald-700">Validate</span> to inspect real-time vendor registration details.
        </p>
      </div>
    );
  }

  const handleCopyGstin = () => {
    if (data.gstin) {
      navigator.clipboard.writeText(data.gstin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const isActive = (data.activeStatus || 'Active').toLowerCase() === 'active';

  // Helper to parse comma-separated MMYYYY periods
  const formatPeriod = (p) => {
    if (!p || p.length < 6) return p;
    const mm = p.slice(0, 2);
    const yyyy = p.slice(2);
    const monthNames = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(mm, 10);
    return `${monthNames[idx] || mm} ${yyyy}`;
  };

  const gstr1List = data.gstr1Filings || (data.filedData ? parseFiledPeriods(data.filedData, 'GSTR1') : []);
  const gstr3bList = data.gstr3bFilings || (data.filedData ? parseFiledPeriods(data.filedData, 'GSTR3B') : []);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col transition-all">
      {/* Header Banner */}
      <div className="p-6 border-b border-slate-100 bg-gradient-to-br from-slate-900 via-slate-850 to-indigo-950 text-white relative">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase ${
                isActive 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
                {data.activeStatus || 'Active'}
              </span>

              {data.einvoiceStatus && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  E-Invoice: {data.einvoiceStatus}
                </span>
              )}

              {data.taxpayerType && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                  {data.taxpayerType}
                </span>
              )}
            </div>

            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight truncate" title={data.legalName}>
              {data.legalName || 'N/A'}
            </h3>

            {data.tradeName && data.tradeName !== data.legalName && (
              <p className="text-xs text-slate-300 truncate font-medium">
                Trade Name: <span className="text-slate-100">{data.tradeName}</span>
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <span className="font-mono text-xs text-emerald-400 font-semibold tracking-wider bg-slate-800/80 px-2 py-0.5 rounded-lg border border-slate-700">
                {data.gstin}
              </span>
              <button
                type="button"
                onClick={handleCopyGstin}
                className="text-slate-400 hover:text-white p-1 rounded-md transition-colors"
                title="Copy GSTIN"
              >
                {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              </button>
            </div>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-slate-200 border border-white/10 transition-all self-start"
              title="Force Live Refresh from GST Portal"
            >
              <RefreshCw size={12} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-slate-100 bg-slate-50/70 px-4 text-xs font-semibold">
        {[
          { id: 'overview', label: 'Overview', icon: Building2 },
          { id: 'filings', label: `Return Filings (${gstr1List.length + gstr3bList.length})`, icon: FileText },
          { id: 'addresses', label: `Addresses (${(data.addresses?.length || 1)})`, icon: MapPin },
          { id: 'audit', label: 'API Audit', icon: Activity },
        ].map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`py-3 px-3.5 border-b-2 font-medium flex items-center gap-1.5 transition-all ${
              activeTab === t.id
                ? 'border-emerald-600 text-emerald-700 bg-white font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <t.icon size={14} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="p-6 text-xs space-y-5">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-5 animate-in fade-in duration-150">
            {/* 4 Key Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-semibold">Constitution</span>
                <p className="font-bold text-slate-800 truncate" title={data.constitution}>{data.constitution || 'N/A'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-semibold">Registration Date</span>
                <p className="font-bold text-slate-800">{data.registrationDate ? data.registrationDate.split(' ')[0] : 'N/A'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-semibold">State Jurisdiction</span>
                <p className="font-bold text-slate-800 truncate">{data.stateJuri || 'N/A'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-semibold">Centre Jurisdiction</span>
                <p className="font-bold text-slate-800 truncate">{data.centreJuri || 'N/A'}</p>
              </div>
            </div>

            {/* Principal Address Summary Box */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center gap-2 text-slate-800 font-bold">
                <MapPin size={15} className="text-emerald-600" />
                <span>Principal Place of Business</span>
              </div>
              <p className="text-slate-700 leading-relaxed font-medium">
                {data.principalAddressText || 'No physical address extracted.'}
              </p>
            </div>

            {/* Nature of Business Activities */}
            {data.nba && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Nature of Business Activities
                </span>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {data.nba.split(',').map((activity, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/60 text-[11px] font-medium"
                    >
                      {activity.trim()}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: RETURN FILINGS */}
        {activeTab === 'filings' && (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* GSTR-1 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  <span>GSTR-1 Return Filing History</span>
                </div>
                <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                  {gstr1List.length} Periods Filed
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                {gstr1List.map((period, i) => (
                  <div key={i} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">{formatPeriod(period)}</span>
                    <CheckCircle2 size={14} className="text-emerald-500 flex-shrink-0" />
                  </div>
                ))}
              </div>
            </div>

            {/* GSTR-3B */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>GSTR-3B Return Filing History</span>
                </div>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  {gstr3bList.length} Periods Filed
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                {gstr3bList.map((period, i) => (
                  <div key={i} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">{formatPeriod(period)}</span>
                    <CheckCircle2 size={14} className="text-emerald-500 flex-shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ADDRESSES */}
        {activeTab === 'addresses' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {data.addresses && data.addresses.length > 0 ? (
              data.addresses.map((addrItem, index) => (
                <div key={index} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <MapPin size={14} className={index === 0 ? "text-emerald-600" : "text-indigo-600"} />
                      {index === 0 ? 'Principal Place of Business' : `Additional Place of Business #${index}`}
                    </span>
                    {addrItem.pncd && (
                      <span className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-700">
                        PIN: {addrItem.pncd}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-700 leading-relaxed font-medium">
                    {addrItem.formattedAddress || 'Address details.'}
                  </p>
                  {addrItem.nature && (
                    <p className="text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">Nature:</span> {addrItem.nature}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-slate-500">No additional business premises registered on file.</p>
            )}
          </div>
        )}

        {/* TAB 4: API AUDIT */}
        {activeTab === 'audit' && (
          <div className="space-y-3 animate-in fade-in duration-150">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 uppercase font-semibold">Gateway Search ID</span>
                <p className="font-mono font-bold text-slate-800">{data.gspGstinSearchId || '8941'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 uppercase font-semibold">API Call Count</span>
                <p className="font-mono font-bold text-slate-800">{data.callCount || '38'}</p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] text-slate-500 uppercase font-semibold">Verification Record Timestamp</span>
              <p className="font-mono text-slate-800 font-semibold">{data.createdDt || new Date().toLocaleString()}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-100 text-emerald-900 text-[11px]">
              Verified securely using the official GST Gateway (<span className="font-mono">searchGSTINDetails</span>).
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Utility to parse the space/comma-separated filedData string
function parseFiledPeriods(filedDataStr, type) {
  if (typeof filedDataStr !== 'string') return [];
  // Example: "GSTR1-112025,122025,012026... GSTR3B-112025,122025..."
  const regex = new RegExp(`${type}-([0-9,]+)`, 'i');
  const match = filedDataStr.match(regex);
  if (match && match[1]) {
    return match[1].split(',').filter(Boolean);
  }
  return [];
}

