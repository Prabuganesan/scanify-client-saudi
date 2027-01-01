import React, { useState, useMemo } from 'react';
import {
  Check, XCircle, Workflow, RefreshCw, GitBranch
} from 'lucide-react';

// Helper to extract clean username/initials
const getUserInitials = (nameOrEmail) => {
  if (!nameOrEmail) return 'U';
  const str = String(nameOrEmail).trim();
  if (str.includes('@')) {
    return str.split('@')[0].slice(0, 2).toUpperCase();
  }
  return str.slice(0, 2).toUpperCase();
};

const formatFieldName = (fieldName) => {
  if (!fieldName) return 'Field';
  return fieldName
    .replace(/_/g, ' ')
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, str => str.toUpperCase());
};

export default function WorkflowExecutionPreview({
  mode = 'Always',
  combinator = 'AND',
  conditions = [],
  conditionalLevels = [],
  uiSteps = [],
  approvalMode = 'Sequential',
  rejectionPolicy = 'stop',
  users = []
}) {
  const [activeView, setActiveView] = useState('specs'); // 'diagram' | 'specs'

  // Helper to resolve user names from email
  const getUserDisplayName = (email) => {
    if (!email) return 'Select User';
    const found = users.find(u => u.email === email || u.name === email || u.username === email);
    if (found) {
      return found.username || found.full_name || found.name || email?.split('@')[0] || email;
    }
    return email?.split('@')[0] || email;
  };

  // Helper to extract user list from condition
  const getConditionUsers = (cond) => {
    if (!cond) return [];
    if (Array.isArray(cond.user)) return cond.user.filter(Boolean);
    if (Array.isArray(cond.users)) return cond.users.filter(Boolean);
    if (cond.user) return [cond.user];
    return [];
  };

  // Normalized levels
  const effectiveLevels = useMemo(() => {
    if (conditionalLevels && conditionalLevels.length > 0) return conditionalLevels;
    if (conditions && conditions.length > 0) {
      return [{ id: 1, combinator: combinator || 'AND', rules: conditions }];
    }
    return [{ id: 1, combinator: 'AND', rules: [] }];
  }, [conditionalLevels, conditions, combinator]);

  return (
    <div className="space-y-4 w-full font-sans">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-white shadow-xs">
            <Workflow size={18} className="stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                Generate Workflow Preview
              </h3>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Clear step-by-step review flow & decision rules
            </p>
          </div>
        </div>

        {/* View Switcher */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveView('diagram')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
              activeView === 'diagram'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ⚡ Visual Flowchart
          </button>
          <button
            type="button"
            onClick={() => setActiveView('specs')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
              activeView === 'specs'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📋 SOP Step Specs
          </button>
        </div>
      </div>

      {/* Main Canvas Container */}
      <div className="relative bg-[#f8fafc] border border-slate-200 rounded-2xl shadow-xs overflow-hidden min-h-[460px] p-6 md:p-10 flex flex-col items-center">
        
        {/* VIEW 1: Clean Visual Flowchart */}
        {activeView === 'diagram' && (
          <div className="w-full max-w-2xl flex flex-col items-center">
            
            {/* Top Rejection Rule Banner */}
            <div className="w-full mb-8 flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 bg-white border border-slate-200 rounded-2xl shadow-3xs text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-500">Execution Mode:</span>
                <span className="font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                  {mode === 'Always' ? `Sequence Approval (${approvalMode === 'all' ? 'All Users' : 'Any One User'})` : `Conditional Flow (${effectiveLevels.length} Level${effectiveLevels.length === 1 ? '' : 's'})`}
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-slate-500">Rejection Rule:</span>
                <span className={`px-2.5 py-1 rounded-lg font-black flex items-center gap-1.5 border ${
                  rejectionPolicy === 'continue'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}>
                  {rejectionPolicy === 'continue' ? (
                    <>
                      <RefreshCw size={12} className="stroke-[2.5]" />
                      Continue to subsequent reviewers
                    </>
                  ) : (
                    <>
                      <XCircle size={12} className="stroke-[2.5]" />
                      Stop immediately on rejection
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* FLOW PIPELINE */}
            <div className="w-full flex flex-col items-center space-y-2">
              
              {/* START NODE */}
              <div className="w-72 bg-slate-900 text-white rounded-2xl px-5 py-3.5 shadow-sm text-center border-2 border-slate-900">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-0.5">
                  START
                </span>
                <span className="text-xs font-black tracking-wide block">
                  Document Uploaded & AI Extracted
                </span>
              </div>

              {/* Arrow Connector */}
              <div className="flex flex-col items-center py-1 text-slate-400 select-none">
                <div className="w-0.5 h-6 bg-slate-300" />
                <div className="text-[10px] -mt-1 font-bold">▼</div>
              </div>

              {/* CONDITIONAL MODE ROUTING */}
              {mode === 'Based on Condition' ? (
                <div className="w-full flex flex-col items-center space-y-3">
                  {effectiveLevels.map((lvl, lvlIdx) => {
                    const rules = lvl.rules || [];
                    const isAnd = (lvl.combinator || 'AND').toUpperCase() === 'AND';
                    const hasNextLevel = lvlIdx < effectiveLevels.length - 1;
                    const isAllUsersNeeded = rules.some(r => r.logic === 'all');

                    return (
                      <React.Fragment key={lvl.id || lvlIdx}>
                        {/* Approval Level Box */}
                        <div className="w-full bg-white border-2 border-purple-300 rounded-2xl p-5 shadow-3xs text-left space-y-4">
                          
                          {/* Card Header with Level Badge & Side Gate Logic Message */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-purple-100">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-black uppercase tracking-wider text-purple-900 bg-purple-100 px-3 py-1 rounded-full">
                                APPROVAL {lvlIdx + 1}
                              </span>
                              <span className="text-xs font-black text-slate-900">
                                Level {lvlIdx + 1} ({rules.length} Condition{rules.length === 1 ? '' : 's'})
                              </span>
                            </div>

                            {/* Side Gate Logic & Approval Rule Message */}
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`text-[11px] font-black px-3 py-1 rounded-xl border flex items-center gap-1.5 ${
                                isAnd 
                                  ? 'bg-purple-50 text-purple-900 border-purple-200' 
                                  : 'bg-amber-50 text-amber-900 border-amber-200'
                              }`}>
                                <GitBranch size={12} />
                                {isAnd ? (
                                  <span>AND Gate ({hasNextLevel ? `All conditions must match to go to Approval ${lvlIdx + 2}` : 'All conditions must match to pass'})</span>
                                ) : (
                                  <span>OR Gate ({hasNextLevel ? `Any condition matching goes to Approval ${lvlIdx + 2}` : 'Any condition matching passes'})</span>
                                )}
                              </span>

                              <span className={`text-[11px] font-black px-3 py-1 rounded-xl border flex items-center gap-1.5 ${
                                isAllUsersNeeded
                                  ? 'bg-indigo-50 text-indigo-900 border-indigo-200'
                                  : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              }`}>
                                {isAllUsersNeeded ? (
                                  <>
                                    <span>🔒</span>
                                    <span>All users must sign off</span>
                                  </>
                                ) : (
                                  <>
                                    <span>⚡</span>
                                    <span>Any one user signs off</span>
                                  </>
                                )}
                              </span>
                            </div>
                          </div>

                          {/* Inner Boxes for each Condition Rule inside Approval Level */}
                          <div className="space-y-3">
                            {rules.length === 0 ? (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-400 italic">
                                (No condition rule added yet for Approval {lvlIdx + 1})
                              </div>
                            ) : (
                              rules.map((c, rIdx) => {
                                const userList = getConditionUsers(c);
                                const hasVal1 = c.val1 !== undefined && c.val1 !== '';
                                const isRuleAll = c.logic === 'all';

                                return (
                                  <div 
                                    key={c.id || rIdx}
                                    className="p-3.5 bg-purple-50/40 border border-purple-200/80 rounded-xl space-y-2.5 transition-all shadow-3xs"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-md bg-purple-200 text-purple-900 text-[10px] font-mono font-bold flex items-center justify-center">
                                          {rIdx + 1}
                                        </span>
                                        <span className="text-xs font-bold text-slate-800">
                                          Condition Rule {rIdx + 1}:
                                        </span>
                                        {(() => {
                                          const isBetween = c.operator === 'between' || (hasVal1 && c.operator !== '=' && c.operator !== '!=');
                                          if (isBetween && hasVal1) {
                                            const opSign = c.operator === '<=' || c.operator === '>=' ? '≤' : '<';
                                            return (
                                              <div className="inline-flex items-center gap-1.5 flex-wrap">
                                                <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono text-xs font-bold">
                                                  {c.val1}
                                                </span>
                                                <span className="text-purple-700 font-black text-xs">&lt;</span>
                                                <span className="px-2 py-0.5 bg-white border border-purple-300 rounded-lg text-purple-900 font-bold text-xs">
                                                  {formatFieldName(c.field)}
                                                </span>
                                                <span className="text-purple-700 font-black text-xs">{opSign}</span>
                                                <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono text-xs font-bold">
                                                  {c.value || '?'}
                                                </span>
                                              </div>
                                            );
                                          }

                                          return (
                                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                                              <span className="px-2 py-0.5 bg-white border border-purple-300 rounded-lg text-purple-900 font-bold text-xs">
                                                {formatFieldName(c.field)}
                                              </span>
                                              <span className="px-2 py-0.5 bg-purple-100 text-purple-900 rounded-lg font-black text-xs">
                                                {c.operator || '='}
                                              </span>
                                              <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-slate-800 font-mono text-xs font-bold">
                                                {c.value || c.val1 || '?'}
                                              </span>
                                            </div>
                                          );
                                        })()}
                                      </div>

                                      <span className="text-[10px] font-bold text-slate-500 uppercase">
                                        {isRuleAll ? '🔒 All Users' : '⚡ Any One'}
                                      </span>
                                    </div>

                                    {/* Assigned Reviewers for this condition */}
                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                        Approver(s):
                                      </span>
                                      {userList.length === 0 ? (
                                        <span className="text-xs text-rose-500 font-semibold italic">
                                          (No reviewer assigned)
                                        </span>
                                      ) : (
                                        userList.map((email, uIdx) => (
                                          <div key={uIdx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs font-bold shadow-3xs">
                                            <div className="w-4 h-4 rounded-full bg-purple-700 text-white flex items-center justify-center text-[8px] font-black">
                                              {getUserInitials(email)}
                                            </div>
                                            <span>{getUserDisplayName(email)}</span>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>

                        </div>

                        {/* Arrow Connector to Next Level */}
                        <div className="flex flex-col items-center py-1 text-slate-400 select-none">
                          <div className="w-0.5 h-6 bg-slate-300" />
                          <div className="text-[10px] -mt-1 font-bold">▼</div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              ) : (
                /* ALWAYS EXECUTE MODE */
                <div className="w-full flex flex-col items-center space-y-3">
                  {uiSteps.map((s, idx) => {
                    const userList = s.userEmails && s.userEmails.length > 0 
                      ? s.userEmails 
                      : (s.userEmail ? [s.userEmail] : []);
                    const isAll = (approvalMode === 'all' || s.logic === 'ALL');

                    return (
                      <React.Fragment key={s.id || idx}>
                        {/* Stage / Track Box */}
                        <div className="w-full bg-white border-2 border-slate-300 hover:border-slate-400 transition-colors rounded-2xl p-5 shadow-3xs text-left space-y-3.5">
                          {/* Card Header with Stage & Side Approval Rule Badge */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-full">
                                APPROVAL {idx + 1}
                              </span>
                              <span className="text-xs font-black text-slate-800">
                                {s.name || `Approval Stage ${idx + 1}`}
                              </span>
                            </div>

                            {/* Explicit Side Approval Rule Badge */}
                            <span className={`text-[11px] font-black px-3 py-1 rounded-xl border flex items-center gap-1.5 ${
                              isAll
                                ? 'bg-indigo-50 text-indigo-900 border-indigo-200'
                                : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            }`}>
                              {isAll ? (
                                <>
                                  <span>🔒</span>
                                  <span>All users needed to approve (Must all sign off to pass)</span>
                                </>
                              ) : (
                                <>
                                  <span>⚡</span>
                                  <span>Any one needed to approve (Any one sign-off passes)</span>
                                </>
                              )}
                            </span>
                          </div>

                          {/* Assigned Users List */}
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1.5">
                              Assigned Reviewer(s):
                            </span>
                            {userList.length === 0 ? (
                              <p className="text-xs text-rose-500 font-semibold italic">
                                (No user selected for this step)
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {userList.map((email, uIdx) => (
                                  <div key={uIdx} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold">
                                    <div className="w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center text-[9px] font-black">
                                      {getUserInitials(email)}
                                    </div>
                                    <span>{getUserDisplayName(email)}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Arrow Connector between stages */}
                        <div className="flex flex-col items-center py-1 text-slate-400 select-none">
                          <div className="w-0.5 h-6 bg-slate-300" />
                          <div className="text-[10px] -mt-1 font-bold">▼</div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              {/* WORKFLOW COMPLETED NODE */}
              <div className="w-72 bg-emerald-50 text-emerald-900 border-2 border-emerald-500 rounded-2xl px-5 py-3.5 shadow-sm text-center">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 block mb-0.5 flex items-center justify-center gap-1">
                  <Check size={12} className="stroke-[3]" />
                  FINAL MILESTONE
                </span>
                <span className="text-xs font-black tracking-wide block">
                  Workflow Approved & Completed
                </span>
              </div>
            </div>

            {/* Real-Time Dynamic Rejection Handling Box */}
            <div className={`mt-8 p-4 rounded-2xl border-2 max-w-xl w-full text-center text-xs space-y-1.5 transition-all shadow-3xs ${
              rejectionPolicy === 'continue'
                ? 'bg-amber-50/60 border-amber-300 text-amber-900'
                : 'bg-rose-50/60 border-rose-300 text-rose-900'
            }`}>
              <div className="flex items-center justify-center gap-2 font-black uppercase tracking-wider text-xs">
                <span>{rejectionPolicy === 'continue' ? '🔄' : '🛑'}</span>
                <span>
                  {rejectionPolicy === 'continue'
                    ? 'Rejection Rule: Continue to Next Steps'
                    : 'Rejection Rule: Stop Immediately'}
                </span>
              </div>
              <p className="font-medium leading-relaxed text-[11px] opacity-90">
                {rejectionPolicy === 'continue'
                  ? 'Continues through all remaining stages so all reviewers can inspect and log their comments. Final status is marked Rejected at the end.'
                  : 'Terminates the workflow immediately upon the first rejection. Document is locked and marked as Rejected.'}
              </p>
            </div>

          </div>
        )}

        {/* VIEW 2: Clean SOP Step Specs */}
        {activeView === 'specs' && (
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl p-6 shadow-3xs space-y-4">
            <h4 className="text-sm font-black text-slate-900 uppercase tracking-wide border-b border-slate-100 pb-3">
              Standard Operating Procedure (SOP) Execution Steps
            </h4>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Seq #</th>
                    <th className="py-2.5 px-3">Stage / Milestone</th>
                    <th className="py-2.5 px-3">Assigned Approver(s)</th>
                    <th className="py-2.5 px-3">Pass / Transition Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {mode === 'Always' ? (
                    uiSteps.map((step, idx) => {
                      const userList = step.userEmails && step.userEmails.length > 0 
                        ? step.userEmails 
                        : (step.userEmail ? [step.userEmail] : []);
                      const isAll = (approvalMode === 'all' || step.logic === 'ALL');

                      return (
                        <tr key={idx}>
                          <td className="py-3.5 px-3 font-mono font-bold text-slate-700">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-3 font-black text-slate-800">
                            {step.name || `Approval Stage ${idx + 1}`}
                          </td>
                          <td className="py-3.5 px-3 text-slate-700 font-bold">
                            {userList.length > 0
                              ? userList.map(getUserDisplayName).join(', ')
                              : '(No user selected)'}
                          </td>
                          <td className="py-3.5 px-3">
                            <span className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                              isAll ? 'bg-indigo-50 text-indigo-800' : 'bg-emerald-50 text-emerald-800'
                            }`}>
                              {isAll
                                ? '🔒 All users needed to approve'
                                : '⚡ Any one needed to approve'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    effectiveLevels.map((lvl, idx) => {
                      const rules = lvl.rules || [];
                      const allUsers = rules.flatMap(r => getConditionUsers(r));
                      const uniqueUsers = Array.from(new Set(allUsers));
                      const isAnd = (lvl.combinator || 'AND').toUpperCase() === 'AND';
                      const isAll = rules.some(r => r.logic === 'all');
                      const hasNext = idx < effectiveLevels.length - 1;

                      return (
                        <tr key={idx}>
                          <td className="py-3.5 px-3 font-mono font-bold text-slate-700">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-3 font-black text-slate-800">
                            Approval Level {idx + 1} ({rules.length} Condition{rules.length === 1 ? '' : 's'})
                          </td>
                          <td className="py-3.5 px-3 text-slate-700 font-bold">
                            {uniqueUsers.length > 0
                              ? uniqueUsers.map(getUserDisplayName).join(', ')
                              : '(No user selected)'}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex flex-col gap-1">
                              <span className={`px-2.5 py-0.5 rounded-lg font-bold text-[11px] inline-block w-fit ${
                                isAnd ? 'bg-purple-50 text-purple-800' : 'bg-amber-50 text-amber-800'
                              }`}>
                                {isAnd 
                                  ? (hasNext ? `AND Gate: All conditions must match to go to Approval ${idx + 2}` : 'AND Gate: All conditions must match to complete')
                                  : (hasNext ? `OR Gate: Any condition match goes to Approval ${idx + 2}` : 'OR Gate: Any condition match completes')}
                              </span>
                              <span className={`px-2.5 py-0.5 rounded-bold text-[10px] inline-block w-fit ${
                                isAll ? 'bg-indigo-50 text-indigo-800' : 'bg-emerald-50 text-emerald-800'
                              }`}>
                                {isAll ? '🔒 All users must sign off' : '⚡ Any one user signs off'}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
