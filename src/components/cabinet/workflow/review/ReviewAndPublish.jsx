import { AlertTriangle, CheckCircle2, Save } from 'lucide-react';
import { FlowConnector, ParallelBranch } from '../common/shared';

export default function ReviewAndPublish({
  name,
  mode,
  combinator,
  conditions,
  steps,
  permissionWarnings,
  autoGrantPermissions,
  setAutoGrantPermissions,
  onSave,
  onGoBack
}) {
  const getFieldLabel = (key) => {
    const labels = {
      vendor_name: 'Vendor Name',
      invoice_amount: 'Invoice Amount',
      department: 'Department',
      gstin: 'GSTIN',
      invoice_date: 'Invoice Date',
      due_date: 'Due Date',
      currency: 'Currency'
    };
    return labels[key] || key;
  };

  const getOperatorLabel = (val) => {
    const labels = {
      '=': 'contains exact',
      '!=': 'does not equal',
      'contains': 'contains',
      'not_contains': 'does not contain',
      'starts_with': 'starts with',
      'ends_with': 'ends with',
      'is_empty': 'is empty',
      'is_not_empty': 'is not empty',
      'in': 'is in list',
      '>': 'is greater than',
      '<': 'is less than',
      '>=': 'is greater or equal to',
      '<=': 'is less or equal to',
      'between': 'is between'
    };
    return labels[val] || val;
  };

  const renderFlowchartSteps = (stepsList) => {
    return (
      <div className="flex flex-col items-center w-full my-4">
        {stepsList.map((s, idx) => {
          const isMulti = s.approvers?.length > 1;
          return (
            <div key={idx} className="flex flex-col items-center w-full relative">
              {idx > 0 && <FlowConnector direction="down" size="sm" />}
              
              <div className="w-full max-w-md">
                {isMulti ? (
                  <ParallelBranch
                    stepNumber={s.step_number}
                    logic={s.logic}
                    purpose={s.purpose}
                    approvers={s.approvers}
                  />
                ) : (
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-4 font-sans">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-black text-slate-655 flex-shrink-0">
                        {s.step_number}
                      </span>
                      <div className="text-left">
                        {s.approvers && s.approvers[0] ? (
                          <>
                            <span className="text-xs font-black text-slate-800 block">{s.approvers[0].value.split('@')[0]}</span>
                            <span className="text-[10px] text-slate-404 block">{s.approvers[0].value}</span>
                          </>
                        ) : (
                          <span className="text-xs italic text-rose-505 font-bold block">No Approver Selected</span>
                        )}
                      </div>
                    </div>
                    {s.purpose && (
                      <span className="text-[10px] text-primary-605 font-bold bg-primary-50 px-2 py-0.5 rounded max-w-[120px] truncate" title={s.purpose}>
                        {s.purpose}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto bg-white border border-slate-205 rounded-3xl p-6 shadow-md animate-fadeIn">
      <div className="border-b border-slate-100 pb-4 mb-6">
        <h3 className="text-base font-black text-slate-850">Final Verification Review</h3>
        <p className="text-xs text-slate-505 mt-0.5 font-medium">Please review the workflow configuration summary before saving and executing rules.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Left Column: flowchart overview map */}
        <div className="space-y-4">
          <span className="text-[10px] font-black text-slate-455 uppercase tracking-widest block font-sans">Workflow Execution Diagram</span>
          
          <div className="bg-slate-55 p-5 rounded-2xl border border-slate-200/85 shadow-3xs">
            <div className="flex flex-col items-center py-2">
              <div className="px-2.5 py-0.5 rounded bg-slate-805 text-white text-[9px] font-black uppercase shadow-xs">START</div>
              <div className="h-4 w-0.5 bg-slate-300"></div>

              <div className="p-3 rounded-xl border border-slate-250 bg-white text-center w-full max-w-[200px] shadow-2xs font-sans">
                <span className="text-[8px] font-black uppercase tracking-wider block text-slate-450 mb-0.5">Routing Conditions</span>
                <span className="text-xs font-bold block">{mode === 'Always' ? 'Trigger Always' : `${conditions.length} Rules`}</span>
              </div>
              <div className="h-4 w-0.5 bg-slate-305"></div>

              <div className="w-full">
                {renderFlowchartSteps(steps)}
              </div>

              <div className="h-4 w-0.5 bg-slate-300"></div>
              <div className="px-2.5 py-0.5 rounded bg-slate-805 text-white text-[9px] font-black uppercase shadow-xs">END</div>
            </div>
          </div>
        </div>

        {/* Right Column: summary checklist */}
        <div className="space-y-5">
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4 shadow-3xs">
            <span className="text-[10px] font-black text-slate-455 uppercase tracking-widest block font-sans">Business Summary</span>
            
            <div className="space-y-3.5 text-xs font-bold text-slate-850 font-sans">
              <div>
                <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider block mb-0.5">Workflow Title</span>
                <span className="text-sm font-black text-slate-800">{name}</span>
              </div>

              <div>
                <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider block mb-0.5">Execution Rule</span>
                <p className="text-slate-655 leading-relaxed font-semibold">
                  {mode === 'Always' 
                    ? 'This workflow will automatically execute for every uploaded document.' 
                    : `This workflow will automatically execute when ${combinator === 'AND' ? 'all' : 'any'} of the following criteria match:`
                  }
                </p>
                {mode === 'Based on Condition' && (
                  <ul className="list-disc pl-4 text-[11px] text-slate-605 mt-1.5 space-y-1 font-bold">
                    {conditions.map((c, i) => (
                      <li key={i}>{getFieldLabel(c.field)} {getOperatorLabel(c.operator)} "{c.value || ''}"</li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider block mb-0.5">Approval Path</span>
                <div className="space-y-1.5 mt-1.5">
                  {steps.map((s, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-[10.5px] font-bold text-slate-700 bg-white px-3 py-1.5 rounded-lg border border-slate-100 shadow-2xs">
                      <span className="w-4 h-4 rounded bg-slate-800 text-white text-[9px] font-black flex items-center justify-center flex-shrink-0 shadow-xs">{idx + 1}</span>
                      <span className="truncate">
                        {s.approvers.map(a => a.value.split('@')[0]).join(s.logic === 'any' ? ' or ' : ' & ')}
                        {s.purpose && <span className="ml-1.5 text-[9px] font-bold text-primary-605 bg-primary-50 px-1.5 py-0.5 rounded">Purpose: {s.purpose}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* cabinet access validation */}
          {permissionWarnings.length > 0 ? (
            <div className="p-4 rounded-2xl border border-amber-250 bg-amber-55 text-amber-905 space-y-3 shadow-xs font-sans">
              <span className="text-xs font-black flex items-center gap-1.5">
                <AlertTriangle size={15} className="text-amber-550 flex-shrink-0" />
                Cabinet Access Validation:
              </span>
              <p className="text-[10px] text-amber-800 font-semibold leading-relaxed">
                The following assigned approver(s) do not currently have view permissions inside this Cabinet:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {permissionWarnings.map(email => (
                  <span key={email} className="px-2 py-0.5 rounded bg-white text-[9px] font-bold border border-amber-250 text-amber-808 shadow-2xs">{email}</span>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-amber-200/50">
                <input
                  type="checkbox"
                  id="chk-auto-grant"
                  checked={autoGrantPermissions}
                  onChange={e => setAutoGrantPermissions(e.target.checked)}
                  className="w-3.5 h-3.5 border-amber-350 rounded accent-amber-600 animate-fadeIn"
                />
                <label htmlFor="chk-auto-grant" className="text-[10px] font-black text-amber-800 cursor-pointer">
                  Grant required cabinet permissions automatically upon saving. (Recommended)
                </label>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 flex items-start gap-2.5 shadow-xs font-sans">
              <CheckCircle2 size={16} className="text-emerald-500 mt-0.5 flex-shrink-0" />
              <div>
                <span className="text-xs font-black block">Permissions Check Success</span>
                <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5">All assigned approvers have the necessary permissions for this cabinet.</span>
              </div>
            </div>
          )}

        </div>
      </div>

      <div className="mt-8 pt-5 border-t border-slate-100 flex justify-between">
        <button
          type="button"
          onClick={onGoBack}
          className="px-4 py-2 border border-slate-205 text-slate-655 hover:bg-slate-50 rounded-xl text-xs font-black uppercase tracking-wider font-sans"
        >
          Back to Test
        </button>

        <button
          type="button"
          onClick={onSave}
          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md transition-all active:scale-[0.98] font-sans"
        >
          <Save size={14} /> Save & Publish Workflow
        </button>
      </div>
    </div>
  );
}
