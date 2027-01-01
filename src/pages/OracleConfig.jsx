import { useState } from 'react';
import { AlertCircle, CheckCircle, Database, Info, Link2, Save, Settings, ShieldCheck, Zap } from 'lucide-react';

const OracleConfig = () => {
  const [config, setConfig] = useState({
    instance_url: '',
    api_key: '',
    environment: 'development'
  });

  const [status, setStatus] = useState('Pending Client Auth');

  const handleSave = () => {
    // Placeholder for save logic
    console.log('Saving Oracle Config:', config);
  };

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4 flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl shadow-sm">
                <Database size={24} />
            </div>
            <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">INTEGRATION</p>
                <h1 className="text-xl font-black text-slate-900">Oracle ERP configuration</h1>
                <p className="text-sm text-slate-500 mt-1">Configure your connection to Oracle ERP Cloud for automated data export.</p>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Main Config Card */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-8 py-6 border-b border-slate-50 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Connection Settings</h2>
                <p className="text-[11px] text-slate-400 font-medium">Verify instance details and authentication</p>
              </div>
              <div className="flex items-center gap-2 px-3 py-1 bg-indigo-50 rounded-lg">
                <ShieldCheck size={14} className="text-indigo-600" />
                <span className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">Enforced Secuity</span>
              </div>
            </div>
            
            <div className="p-8 space-y-6">
              <div className="grid grid-cols-1 gap-6">
                <div className="group">
                  <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">Instance URL</label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                        <Link2 size={16} />
                    </div>
                    <input 
                      type="text" 
                      className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                      placeholder="https://xxxx.oraclecloud.com"
                      value={config.instance_url}
                      onChange={(e) => setConfig({...config, instance_url: e.target.value})}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="group">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">API Key / Access Token</label>
                         <div className="relative">
                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                                <Zap size={16} />
                            </div>
                            <input 
                            type="password" 
                            className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                            placeholder="••••••••••••••••"
                            value={config.api_key}
                            onChange={(e) => setConfig({...config, api_key: e.target.value})}
                            />
                        </div>
                    </div>

                    <div className="group">
                        <label className="block text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-2 group-focus-within:text-indigo-600 transition-colors">Environment</label>
                        <select 
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-sm font-semibold text-slate-700 appearance-none cursor-pointer"
                        value={config.environment}
                        onChange={(e) => setConfig({...config, environment: e.target.value})}
                        >
                        <option value="development">Development / Sandbox</option>
                        <option value="production">Production</option>
                        </select>
                    </div>
                </div>
              </div>
            </div>

            <div className="px-8 py-5 bg-slate-50/50 border-t border-slate-50 flex items-center justify-between">
                <p className="text-[11px] text-slate-400 font-medium max-w-xs leading-relaxed">Ensure your Oracle user has the <span className="font-bold text-slate-600 italic">"Integration Specialist"</span> role enabled.</p>
                <button 
                    onClick={handleSave}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-widest rounded-xl shadow-lg shadow-indigo-200 transition-all flex items-center gap-2 group active:scale-95"
                >
                    <Save size={14} className="group-hover:scale-110 transition-transform" />
                    Save Settings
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
            
            <div className="flex items-center gap-4 p-4 bg-orange-50/50 rounded-2xl border border-orange-100 mb-6 group-hover:bg-orange-50 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600">
                <AlertCircle size={20} />
              </div>
              <span className="text-xs font-black text-orange-700 uppercase tracking-widest">{status}</span>
            </div>

            <p className="text-[12px] text-slate-500 leading-[1.6] font-medium">
              Your Oracle integration is currently waiting for valid credentials. Once configured, document extraction results can be pushed directly to your Oracle ERP.
            </p>
          </div>

          {/* Quick Setup Card - REDESIGNED Without Black BG */}
          <div className="bg-indigo-600 rounded-3xl shadow-xl shadow-indigo-200 p-8 text-white relative overflow-hidden group">
            <div className="absolute -bottom-8 -right-8 w-32 h-32 bg-white/10 rounded-full blur-2xl group-hover:bg-white/20 transition-all" />
            
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-white/20 rounded-lg">
                <Zap size={16} className="text-indigo-100" />
              </div>
              <h3 className="text-xs font-black uppercase tracking-[0.2em]">Quick Setup</h3>
            </div>

            <ul className="space-y-4">
              {[
                  "Obtain API credentials from your Oracle Cloud Console.",
                  "Ensure the user has 'Integration Specialist' permissions.",
                  "Test the connection before enabling production exports."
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
                Need help? Contact support
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OracleConfig;
