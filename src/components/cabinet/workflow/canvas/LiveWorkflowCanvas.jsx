import { GitBranch, User } from 'lucide-react';
import { FlowConnector } from '../common/shared';

export default function LiveWorkflowCanvas({
  mode,
  combinator,
  conditions,
  steps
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
                  <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4 shadow-sm relative">
                    <div className="flex justify-between items-center mb-3">
                      <span className="text-[10px] font-black tracking-widest uppercase text-slate-400 bg-slate-700 border border-slate-600/50 px-2.5 py-0.5 rounded-full">
                        Step {s.step_number} — Parallel ({s.logic === 'any' ? 'Any One' : 'All Required'})
                      </span>
                      {s.purpose && <span className="text-[9.5px] text-primary-400 font-bold bg-slate-700/55 px-2 py-0.5 rounded truncate max-w-[120px]">{s.purpose}</span>}
                    </div>

                    <div className="flex flex-col items-center mt-2 relative w-full font-sans">
                      <div className="w-full flex items-center justify-center">
                        <div className="h-2 w-0.5 bg-slate-600"></div>
                      </div>
                      <div className="w-3/4 border-t-2 border-slate-700 h-2"></div>

                      <div className="flex justify-center items-stretch gap-4 w-full px-2">
                        {s.approvers.map((app, aIdx) => (
                          <div key={aIdx} className="flex-1 bg-slate-900 border border-slate-700 rounded-xl p-3 shadow-xs flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 rounded-full bg-slate-800 flex items-center justify-center text-slate-404 flex-shrink-0">
                              <User size={12} />
                            </div>
                            <div className="min-w-0 text-left">
                              <span className="text-[11px] font-bold text-slate-200 block truncate" title={app.value}>
                                {app.value.split('@')[0]}
                              </span>
                              <span className="text-[9px] text-slate-505 block truncate">{app.value}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      
                      <div className="w-3/4 border-b-2 border-slate-700 h-2 mt-2"></div>
                      <div className="w-full flex items-center justify-center">
                        <div className="h-2 w-0.5 bg-slate-600"></div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-800 border border-slate-700 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-4 font-sans">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-black text-slate-355 flex-shrink-0">
                        {s.step_number}
                      </span>
                      <div className="text-left">
                        {s.approvers && s.approvers[0] ? (
                          <>
                            <span className="text-xs font-black text-slate-205 block">{s.approvers[0].value.split('@')[0]}</span>
                            <span className="text-[10px] text-slate-455 block">{s.approvers[0].value}</span>
                          </>
                        ) : (
                          <span className="text-xs italic text-rose-455 font-bold block">No Approver Selected</span>
                        )}
                      </div>
                    </div>
                    {s.purpose && (
                      <span className="text-[10px] text-primary-400 font-bold bg-slate-700/50 px-2 py-0.5 rounded max-w-[120px] truncate" title={s.purpose}>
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
    <div className="hidden lg:block w-5/12 sticky top-28 self-start bg-slate-900 text-slate-100 rounded-3xl p-5 border border-slate-800 shadow-xl overflow-y-auto max-h-[80vh]">
      <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-404 border-b border-slate-808 pb-3 mb-4 font-sans">
        <GitBranch size={14} className="text-primary-400" />
        Live Workflow Canvas
      </div>

      <div className="flex flex-col items-center py-4 w-full">
        <div className="px-3 py-1 rounded bg-slate-808 text-slate-300 text-[10px] font-black uppercase tracking-wider border border-slate-700 shadow-sm font-sans">
          START
        </div>
        <div className="h-5 w-0.5 bg-slate-800"></div>

        <div className="px-4 py-2.5 rounded-xl bg-slate-808 border border-slate-700 text-center w-full max-w-[220px] shadow-sm font-sans">
          <span className="text-[9px] font-black text-slate-450 uppercase tracking-widest block mb-0.5">Trigger Mode</span>
          <span className="text-xs font-bold text-slate-200">{mode === 'Always' ? 'Always execute' : 'Routing Conditions'}</span>
        </div>
        <div className="h-5 w-0.5 bg-slate-800"></div>

        {mode === 'Based on Condition' && (
          <div className="flex flex-col items-center w-full max-w-[280px] font-sans">
            <div className="bg-slate-800/80 border border-slate-750 p-3.5 rounded-2xl w-full text-center space-y-2 shadow-xs">
              <span className="text-[9px] font-black text-primary-400 uppercase tracking-widest block pb-1 border-b border-slate-755">Routing Conditions ({combinator})</span>
              <div className="space-y-1.5">
                {conditions.length === 0 ? (
                  <span className="text-[10px] text-slate-500 italic block font-medium">No conditions configured.</span>
                ) : (
                  conditions.map((c, i) => (
                    <div key={i} className="text-[10px] text-slate-305 font-semibold block text-left truncate leading-relaxed">
                      • {getFieldLabel(c.field)} {getOperatorLabel(c.operator)} "{c.value || ''}"
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="h-5 w-0.5 bg-slate-800"></div>
          </div>
        )}

        {renderFlowchartSteps(steps)}

        <div className="h-2 w-0.5 bg-slate-800"></div>
        <div className="px-3 py-1 rounded bg-slate-805 text-slate-300 text-[10px] font-black uppercase tracking-wider border border-slate-700 mt-1 shadow-sm font-sans">
          END
        </div>
      </div>
    </div>
  );
}
