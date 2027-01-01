import { ChevronRight, CheckCircle2, GitBranch, Plus, User } from 'lucide-react';

export function FlowNode({ title, subtitle, variant = 'default', children }) {
  const bgClasses = {
    default: 'bg-white border-slate-205 text-slate-800',
    primary: 'bg-primary-50/50 border-primary-200 text-primary-900',
    dark: 'bg-slate-800 border-slate-700 text-slate-200',
    success: 'bg-emerald-50 border-emerald-250 text-emerald-800',
    error: 'bg-rose-50 border-rose-250 text-rose-850'
  };

  return (
    <div className={`p-3.5 rounded-xl border text-center w-full max-w-[240px] shadow-xs hover:shadow-sm transition-all ${bgClasses[variant]}`}>
      {title && <span className="text-[9px] font-black uppercase tracking-widest block mb-0.5 opacity-60">{title}</span>}
      {subtitle && <span className="text-xs font-bold block">{subtitle}</span>}
      {children}
    </div>
  );
}

export function FlowConnector({ direction = 'down', size = 'md' }) {
  const sizeClasses = {
    sm: 'h-3 my-0.5',
    md: 'h-5 my-1',
    lg: 'h-8 my-2'
  };
  return (
    <div className="flex flex-col items-center">
      <div className={`w-0.5 bg-slate-300 ${sizeClasses[size]}`}></div>
      {direction === 'down' && <ChevronRight size={12} className="text-slate-400 rotate-90 -mt-1.5" />}
    </div>
  );
}

export function ParallelBranch({ stepNumber, logic, purpose, approvers, isSimulation, matched }) {
  const isAll = logic === 'all';
  return (
    <div className="flex flex-col items-center w-full max-w-md my-1 font-sans">
      <div className="flex justify-between items-center w-full mb-2">
        <span className="text-[10px] font-black tracking-widest uppercase text-slate-400 bg-white border border-slate-200/50 px-2.5 py-0.5 rounded-full shadow-2xs">
          Step {stepNumber} — Parallel ({isAll ? 'All Required' : 'Any One'})
        </span>
        {purpose && <span className="text-[9.5px] text-primary-600 font-bold bg-primary-50 px-2 py-0.5 rounded truncate max-w-[150px]">{purpose}</span>}
      </div>

      <div className="flex flex-col items-center mt-2 relative w-full">
        <div className="w-full flex items-center justify-center">
          <div className="h-2 w-0.5 bg-slate-350"></div>
        </div>
        <div className="w-3/4 border-t-2 border-slate-300 h-2"></div>

        <div className="flex justify-center items-stretch gap-4 w-full px-2">
          {approvers.map((app, aIdx) => (
            <div 
              key={aIdx} 
              className={`flex-1 bg-white border rounded-xl p-3 shadow-2xs flex items-center gap-2 min-w-0 transition-colors ${
                isSimulation 
                  ? matched 
                    ? 'border-emerald-450 bg-emerald-50/20' 
                    : 'border-slate-200 opacity-60'
                  : 'border-slate-200'
              }`}
            >
              <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0">
                <User size={12} />
              </div>
              <div className="min-w-0 text-left">
                <span className="text-[11px] font-bold text-slate-800 block truncate" title={app.value}>
                  {app.value.split('@')[0]}
                </span>
                <span className="text-[9px] text-slate-400 block truncate">{app.value}</span>
              </div>
            </div>
          ))}
        </div>
        
        <div className="w-3/4 border-b-2 border-slate-300 h-2 mt-2"></div>
        <div className="w-full flex items-center justify-center">
          <div className="h-2 w-0.5 bg-slate-350"></div>
        </div>
      </div>
    </div>
  );
}

export function StatusBadge({ mode }) {
  const isAlways = mode === 'Always';
  return (
    <span className={`inline-flex px-2.5 py-0.5 text-[9px] font-black rounded-full uppercase border shadow-2xs ${
      isAlways 
        ? 'bg-emerald-50 border-emerald-250 text-emerald-700' 
        : 'bg-indigo-50 border-indigo-255 text-indigo-700'
    }`}>
      {isAlways ? 'Always Active' : 'Routing Conditions'}
    </span>
  );
}

export function EmptyState({ onCreate }) {
  return (
    <div className="border-2 border-dashed border-slate-200 py-16 text-center rounded-2xl bg-slate-55 max-w-lg mx-auto my-6 px-4 shadow-sm">
      <div className="w-14 h-14 bg-slate-100 text-slate-455 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-200">
        <GitBranch size={26} />
      </div>
      <h4 className="text-sm font-black text-slate-750">No Workflows Configured Yet</h4>
      <p className="text-xs text-slate-500 mt-2.5 leading-relaxed font-medium">
        Currently, documents uploaded to this cabinet will route to the general QC queue directly. Create a routing workflow to assign multi-stage approvals automatically.
      </p>
      <button
        type="button"
        onClick={onCreate}
        className="mt-5 px-5 py-2.5 bg-primary-850 hover:bg-primary-900 text-white rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition-all"
      >
        <Plus size={14} /> Create Workflow
      </button>
    </div>
  );
}

export function ProgressHeader({ viewState }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-3 shadow-2xs">
      <span className="text-[10px] font-black uppercase text-slate-450 tracking-wider">
        Workflow Designer Stages
      </span>
      <div className="flex items-center gap-4 sm:gap-6">
        {[
          { key: 'config', label: 'Configuration', done: true },
          { key: 'preview', label: 'Preview', done: true },
          { key: 'test', label: 'Test Workflow', done: viewState === 'dry-run' || viewState === 'final-review' },
          { key: 'publish', label: 'Review & Publish', done: viewState === 'final-review' }
        ].map((stage, idx) => (
          <div key={stage.key} className="flex items-center gap-1.5 sm:gap-2">
            {idx > 0 && <ChevronRight size={10} className="text-slate-355" />}
            <span className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
              stage.done ? 'text-primary-850' : 'text-slate-400 font-semibold'
            }`}>
              {stage.done ? <CheckCircle2 size={10} className="text-emerald-500" /> : <div className="w-1.5 h-1.5 rounded-full bg-slate-300"></div>}
              {stage.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
