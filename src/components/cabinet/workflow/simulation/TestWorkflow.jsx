import { Play, Check, X } from 'lucide-react';

export default function TestWorkflow({
  simVendor,
  setSimVendor,
  simAmount,
  setSimAmount,
  simDepartment,
  setSimDepartment,
  simResult,
  simEvaluations,
  onRunSimulation
}) {
  return (
    <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-205 space-y-4 shadow-3xs w-full font-sans">
      <h3 className="text-xs font-black uppercase text-slate-400 tracking-wider">Run Test Simulation</h3>
      
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Vendor */}
        <div>
          <label className="block text-[10px] font-black text-slate-550 uppercase tracking-widest mb-1.5 font-sans">Vendor Name</label>
          <input
            type="text"
            value={simVendor}
            onChange={e => setSimVendor(e.target.value)}
            placeholder="e.g., TVS"
            className="w-full h-8.5 border border-slate-200 rounded-lg px-2 text-xs font-semibold focus:outline-none"
          />
        </div>

        {/* Amount */}
        <div>
          <label className="block text-[10px] font-black text-slate-550 uppercase tracking-widest mb-1.5 font-sans">Invoice Amount</label>
          <input
            type="number"
            value={simAmount}
            onChange={e => setSimAmount(e.target.value)}
            placeholder="e.g., 2500"
            className="w-full h-8.5 border border-slate-200 rounded-lg px-2 text-xs font-semibold focus:outline-none"
          />
        </div>

        {/* Department */}
        <div>
          <label className="block text-[10px] font-black text-slate-550 uppercase tracking-widest mb-1.5 font-sans">Department</label>
          <input
            type="text"
            value={simDepartment}
            onChange={e => setSimDepartment(e.target.value)}
            placeholder="e.g., Finance"
            className="w-full h-8.5 border border-slate-200 rounded-lg px-2 text-xs font-semibold focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onRunSimulation}
          className="px-4 py-2 bg-primary-850 hover:bg-primary-900 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all"
        >
          <Play size={12} fill="white" /> Run Test
        </button>

        {simResult && (
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Outcome:</span>
            <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase tracking-widest border shadow-3xs ${
              simResult === 'Passed'
                ? 'bg-emerald-50 border-emerald-250 text-emerald-700'
                : 'bg-rose-50 border-rose-250 text-rose-700'
            }`}>
              {simResult === 'Passed' ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}
              {simResult}
            </span>
          </div>
        )}
      </div>

      {/* Matching Condition Cards Highlights */}
      {simEvaluations.length > 0 && (
        <div className="space-y-2 mt-4">
          <label className="block text-[9px] font-black text-slate-450 uppercase tracking-wider">Evaluation Highlights</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {simEvaluations.map((ev, idx) => (
              <div 
                key={idx} 
                className={`p-3 rounded-xl border text-xs font-semibold transition-all shadow-3xs flex items-center justify-between ${
                  ev.passed 
                    ? 'bg-emerald-50/30 border-emerald-250 text-emerald-900' 
                    : 'bg-rose-50/20 border-rose-250 text-rose-900'
                }`}
              >
                <div>
                  <span className="font-bold uppercase text-[9px] tracking-wider text-slate-400 block">Condition {idx + 1}</span>
                  <span>{ev.field.replace(/_/g, ' ')} {ev.operator} "{ev.value}"</span>
                </div>
                <div className={`w-5 h-5 rounded-full flex items-center justify-center ${
                  ev.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {ev.passed ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
