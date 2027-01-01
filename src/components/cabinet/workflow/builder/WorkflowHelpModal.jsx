import { useEffect, useState } from 'react';
import {
  BookOpen, X, Play, Pause, ChevronLeft, ChevronRight,
  RotateCcw, Check, CheckCircle2, FileText, Layers, GitBranch,
  Lightbulb, AlertTriangle, MousePointer2
} from 'lucide-react';

/* ============================================================
   WorkflowHelpModal (Centered Full-Screen Interactive Guide)
   - Covers both File-based and Rule-based workflow builders
   - Matches current 3-step builder UI including Test Run gate
   ============================================================ */

const buildSteps = (fileBased) => [
  {
    id: 'configure',
    title: 'Configure Fields',
    sub: fileBased
      ? 'Workflow Name, Cabinet & Description'
      : 'Workflow Name, Cabinet & Field Rules',
    moments: [
      {
        focus: 'name',
        text: 'Enter a unique Workflow Name (5–25 characters, must include letters) and optional Description (up to 200 characters; expands automatically on wrap).',
      },
      {
        focus: 'cabinet',
        text: fileBased
          ? 'Select the target Cabinet (e.g., “Invoice”). Each cabinet allows 1 published File-based flow and 1 published Rule-based flow.'
          : 'Select the target Cabinet (e.g., “Invoice”). Extracted cabinet fields and Confidence score load automatically in the left panel.',
      },
      ...(fileBased
        ? []
        : [
            {
              focus: 'rule',
              text: 'Click or drag fields from the left Cabinet Fields panel into the drop zone to configure routing rules (e.g., Total Amount > 10,000).',
            },
          ]),
      {
        focus: 'next',
        text: fileBased
          ? 'Click “Next: Design Workflow” to place your trigger, approval stages, and end nodes.'
          : 'Click “Go to next step” to design your stages, branches, and connections on the canvas.',
      },
    ],
  },
  {
    id: 'design',
    title: 'Design Workflow',
    sub: fileBased
      ? 'Trigger Event, Stages & Connections'
      : 'Trigger, Stages, Decision Branches & Wires',
    moments: [
      {
        focus: 'trigger',
        text: fileBased
          ? 'Click Trigger Event ⚙ to pick the file event (Upload, QC Completed, ERP Push, Move to Trash, or Manual Trigger), Execution Scope (Future Flow Alone, Trigger All Documents, or Manual Trigger Only), and Send Notification Alert.'
          : 'Click Trigger Event ⚙ to verify Upload / Manual trigger, choose Execution Scope (Future Flow Alone, Trigger All Documents, or Manual Trigger Only), and toggle Send Notification Alert.',
      },
      {
        focus: 'stage',
        text: 'Click or drag “Approval Stage” from the left toolbar to add one or more approval stages on the canvas.',
      },
      {
        focus: 'drawer',
        text: fileBased
          ? 'Click stage ⚙ to open Configure Approval Stage: search & select approvers, pick Any/All transition logic, rejection policy, or optional Stage-Specific Conditions.'
          : 'Click stage ⚙ to search & select approvers, pick Any/All transition logic, and set rejection policy — or drop configured Workflow Fields onto stage cards.',
      },
      ...(fileBased
        ? []
        : [
            {
              focus: 'decision',
              text: 'Add a “Decision Branch” diamond from the left toolbar when you need parallel or conditional routing (connect at least 2 outgoing branches).',
            },
          ]),
      {
        focus: 'wire',
        text: 'Connect node ports so Trigger ➔ Stage(s) ➔ Stop / End Flow forms a complete path. Click any wire to switch between Approved (Green), Rejected (Red), or Neutral.',
      },
    ],
  },
  {
    id: 'publish',
    title: 'Configure',
    sub: 'Test Run Gate & Publish',
    moments: [
      {
        focus: 'review',
        text: 'Click “Test Run” on Step 3 (“Run Test Before Publishing”). The “Publish Workflow” button stays hidden until every verification check passes.',
      },
      {
        focus: 'publish',
        text: 'Once Test Run shows “Test passed” (Identity, Trigger & Scope, Graph Connectivity, Approvers & Rejection Policy, Simulation), click “Publish Workflow”.',
      },
      {
        focus: 'done',
        text: fileBased
          ? 'Your File-based workflow is now Published & active! Incoming or action-triggered cabinet files will route automatically.'
          : 'Your Rule-based workflow is now Published & active! Matching cabinet documents will evaluate your rules and route automatically.',
      },
    ],
  },
];

/* ---------- Helper Components ---------- */

const focusHelper = (moments, m) => {
  const idx = (key) => moments.findIndex((x) => x.focus === key);
  return {
    on: (key) => moments[m]?.focus === key,
    has: (key) => idx(key) !== -1 && m >= idx(key),
  };
};

const Hot = ({ on, children, className = '' }) => (
  <div className={`relative rounded-xl transition-all duration-200 ${on ? 'ring-2 ring-blue-500 ring-offset-2' : ''} ${className}`}>
    {children}
    {on && (
      <div className="absolute -bottom-3 right-4 z-20 flex items-center gap-1 bg-slate-900 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-md animate-bounce">
        <MousePointer2 size={11} className="text-amber-400 fill-amber-400" />
        <span>Click</span>
      </div>
    )}
  </div>
);

const MiniStepper = ({ active }) => (
  <div className="flex items-center gap-1.5 text-[11px] font-bold flex-wrap">
    {['1 Configure Fields', '2 Design Workflow', '3 Configure'].map((label, i) => (
      <span
        key={label}
        className={`px-3 py-1 rounded-full border transition-all ${
          i === active
            ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
            : i < active
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
            : 'bg-white border-slate-200 text-slate-500'
        }`}
      >
        {label}
      </span>
    ))}
  </div>
);

/* ---------- Step 1 Mockup: Configure Fields ---------- */

function ConfigureMock({ f, fileBased }) {
  const fieldClass = 'mt-1 h-9 px-3 rounded-xl border border-slate-300 bg-white flex items-center text-xs font-medium';
  return (
    <div className="p-4 space-y-3 animate-fadeIn">
      <MiniStepper active={0} />

      <div className={fileBased ? 'space-y-3' : 'grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-3'}>
        {!fileBased && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
            <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-500 block">
              Cabinet Fields
            </span>
            {['Confidence score', 'Total Amount', 'Vendor Name', 'Invoice Number'].map((fieldLabel, i) => (
              <div
                key={fieldLabel}
                className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-semibold flex items-center justify-between ${
                  f.has('cabinet') && i === 1 && f.on('rule')
                    ? 'bg-purple-50 border-purple-300 text-purple-900'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <span className="truncate">{fieldLabel}</span>
                <span className="text-[9px] text-slate-400">+</span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2.5 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 block">
                Workflow Name <span className="text-rose-500">*</span>
              </span>
              <Hot on={f.on('name')}>
                <div className={fieldClass}>
                  {f.has('name') ? (
                    <span className="text-slate-900 font-semibold truncate">
                      {fileBased ? 'Invoice Upload Flow' : 'High Value Invoice'}
                    </span>
                  ) : (
                    <span className="text-slate-400">e.g. Invoice Approval</span>
                  )}
                </div>
              </Hot>
            </div>

            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 block">
                Cabinet <span className="text-rose-500">*</span>
              </span>
              <Hot on={f.on('cabinet')}>
                <div className={`${fieldClass} justify-between cursor-pointer`}>
                  {f.has('cabinet') ? (
                    <span className="text-slate-900 font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-600" /> Invoice
                    </span>
                  ) : (
                    <span className="text-slate-400">-- Select Cabinet --</span>
                  )}
                  <span className="text-slate-400 text-xs">▾</span>
                </div>
              </Hot>
            </div>
          </div>

          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 block">
              Description <span className="font-normal text-slate-400 lowercase">(optional)</span>
            </span>
            <div className="mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-[11px] text-slate-600">
              {f.has('name')
                ? (fileBased
                    ? 'Route uploaded invoice files through finance review.'
                    : 'Route invoices over 10,000 through dual approval.')
                : <span className="text-slate-400">Single line by default; expands automatically when wrapped...</span>}
            </div>
          </div>

          {!fileBased && (
            <Hot on={f.on('rule')}>
              <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-500 block">
                  Configured Workflow Fields ({f.has('rule') ? 1 : 0})
                </span>
                {f.has('rule') ? (
                  <div className="px-2.5 py-1.5 rounded-lg border border-purple-200 bg-white flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-800">Total Amount</span>
                    <span className="font-mono font-bold text-purple-700">&gt; 10000</span>
                  </div>
                ) : (
                  <p className="text-[10.5px] text-slate-400 italic py-1">
                    Click or drag a Cabinet Field from the left panel to add a rule...
                  </p>
                )}
              </div>
            </Hot>
          )}
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-slate-100">
        <Hot on={f.on('next')}>
          <div className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-xs flex items-center gap-1.5">
            <span>{fileBased ? 'Next: Design Workflow' : 'Go to next step'}</span>
            <span>➔</span>
          </div>
        </Hot>
      </div>
    </div>
  );
}

/* ---------- Step 2 Mockup: Design Workflow (Canvas & Drawers) ---------- */

function DesignMock({ f, fileBased }) {
  const cursorAt = {
    trigger: [195, 125],
    stage: [55, 52],
    drawer: [350, 75],
    decision: [412, 125],
    wire: [255, 133],
  };
  const key = ['trigger', 'stage', 'drawer', 'decision', 'wire'].find((k) => f.on(k));
  const [cx, cy] = cursorAt[key] || [195, 125];
  const pulse = 'animate-pulse';
  const showStage = f.has('stage');
  const showDrawer = f.on('drawer');
  const showDecision = !fileBased && f.has('decision');
  const showWires = f.has('wire');

  const toolbarNodes = [
    { label: 'Approval Stage', icon: '👥', y: 32 },
    ...(!fileBased ? [{ label: 'Decision Branch', icon: '🔀', y: 74 }] : []),
    { label: 'Stop / End Flow', icon: '🛑', y: fileBased ? 74 : 116 },
  ];

  return (
    <svg viewBox="0 0 580 270" className="w-full h-auto select-none" role="img" aria-label="Workflow canvas preview">
      <defs>
        <marker id="help-arr-blue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#3b82f6" />
        </marker>
        <marker id="help-arr-green" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#10b981" />
        </marker>
        <marker id="help-arr-red" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#f43f5e" />
        </marker>
      </defs>

      <rect width="580" height="270" fill="#f8fafc" />

      {/* Left Toolbar */}
      <rect width="134" height="270" fill="#f1f5f9" />
      <text x="12" y="21" fontSize="9" fontWeight="800" fill="#64748b" letterSpacing="0.05em">WORKFLOW NODES</text>

      {toolbarNodes.map((item) => (
        <g key={item.label}>
          <rect x="10" y={item.y} width="114" height="34" rx="8" fill="#fff" stroke="#cbd5e1" />
          <text x="18" y={item.y + 21} fontSize="12">{item.icon}</text>
          <text x="36" y={item.y + 21} fontSize="10" fill="#334155" fontWeight="700">{item.label}</text>
        </g>
      ))}
      {!fileBased && (
        <g>
          <text x="12" y="172" fontSize="8.5" fontWeight="800" fill="#64748b">WORKFLOW FIELDS</text>
          <rect x="10" y="180" width="114" height="26" rx="7" fill="#faf5ff" stroke="#d8b4fe" />
          <text x="18" y="196" fontSize="9" fill="#6b21a8" fontWeight="700">Total Amount &gt; 10k</text>
        </g>
      )}
      {f.on('stage') && (
        <rect x="8" y="30" width="118" height="38" rx="10" fill="none" stroke="#6366f1" strokeWidth="2.5" className={pulse} />
      )}

      {/* Trigger Event Node */}
      <rect
        x="150"
        y="105"
        width="98"
        height="56"
        rx="12"
        fill="#fff"
        stroke={f.on('trigger') ? '#f59e0b' : '#cbd5e1'}
        strokeWidth={f.on('trigger') ? 2.5 : 1.5}
        className={f.on('trigger') ? pulse : ''}
      />
      <text x="199" y="126" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0f172a">⚡ Trigger Event</text>
      <text x="199" y="142" textAnchor="middle" fontSize="8.5" fill="#64748b">
        {fileBased ? 'Upload / QC / ERP' : 'On Upload · Invoice'}
      </text>
      <circle cx="248" cy="133" r="5" fill="#3b82f6" />

      {/* Approval Stage 1 */}
      <rect
        x="276"
        y="105"
        width="102"
        height="56"
        rx="12"
        fill={showStage ? '#eef2ff' : '#f8fafc'}
        stroke={showStage ? '#6366f1' : '#cbd5e1'}
        strokeWidth="1.5"
        strokeDasharray={showStage ? '0' : '4 3'}
      />
      <text x="327" y="129" textAnchor="middle" fontSize="10.5" fontWeight="800" fill={showStage ? '#312e81' : '#94a3b8'}>
        {showStage ? 'Stage 1 - Approval' : '+ Approval Stage'}
      </text>
      <text x="327" y="145" textAnchor="middle" fontSize="8.5" fill={showStage ? '#4338ca' : '#94a3b8'}>
        {showStage ? 'kodivian · Any' : 'Click to add'}
      </text>
      {showStage && <circle cx="276" cy="133" r="5" fill="#3b82f6" />}
      {showStage && <circle cx="378" cy="133" r="5" fill="#3b82f6" />}

      {/* Decision Branch Node (Rule-based only) */}
      {showDecision && (
        <g transform="translate(418, 133)">
          <polygon points="0,-18 18,0 0,18 -18,0" fill="#172554" stroke="#3b82f6" strokeWidth="2" />
          <text y="3" textAnchor="middle" fill="#93c5fd" fontSize="7.5" fontWeight="bold">RULE</text>
          <circle cx="0" cy="-18" r="4" fill="#10b981" />
          <circle cx="0" cy="18" r="4" fill="#f43f5e" />
        </g>
      )}

      {/* Stop / End Flow Node */}
      <rect x="475" y="105" width="95" height="56" rx="12" fill="#fff1f2" stroke="#fb7185" strokeWidth="1.5" />
      <text x="522" y="129" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#881337">🛑 Stop / End</text>
      <text x="522" y="145" textAnchor="middle" fontSize="8.5" fill="#9f1239">Halt on Rejection</text>
      <circle cx="475" cy="133" r="5" fill="#3b82f6" />

      {/* Connecting Wires */}
      {showWires && (
        <g className={pulse}>
          <path d="M 248 133 L 271 133" stroke="#3b82f6" strokeWidth="2.5" fill="none" markerEnd="url(#help-arr-blue)" />
          {showDecision ? (
            <>
              <path d="M 378 133 L 398 133" stroke="#3b82f6" strokeWidth="2.5" fill="none" markerEnd="url(#help-arr-blue)" />
              <path d="M 418 115 C 442 92, 456 120, 475 120" stroke="#10b981" strokeWidth="2.5" fill="none" markerEnd="url(#help-arr-green)" />
              <path d="M 418 151 C 442 170, 456 145, 475 145" stroke="#f43f5e" strokeWidth="2.5" fill="none" markerEnd="url(#help-arr-red)" />
            </>
          ) : (
            <>
              <path d="M 378 127 C 415 110, 445 118, 470 124" stroke="#10b981" strokeWidth="2.3" fill="none" markerEnd="url(#help-arr-green)" />
              <path d="M 378 139 C 415 156, 445 148, 470 142" stroke="#f43f5e" strokeWidth="2.3" fill="none" markerEnd="url(#help-arr-red)" />
            </>
          )}
        </g>
      )}

      {/* Stage Settings Drawer (When editing stage) */}
      {showDrawer && (
        <g className="animate-fadeIn">
          <rect x="296" y="0" width="284" height="270" fill="#fff" stroke="#cbd5e1" filter="drop-shadow(-4px 0 8px rgba(0,0,0,0.08))" />
          <text x="312" y="22" fontSize="12" fontWeight="800" fill="#0f172a">Configure Approval Stage</text>

          <text x="312" y="42" fontSize="9" fontWeight="700" fill="#64748b">STAGE NAME *</text>
          <rect x="312" y="47" width="252" height="22" rx="6" fill="#f8fafc" stroke="#cbd5e1" />
          <text x="320" y="61" fontSize="10" fill="#0f172a" fontWeight="bold">Stage 1 - Approval</text>

          <text x="312" y="85" fontSize="9" fontWeight="700" fill="#64748b">ASSIGN APPROVERS * (SCROLLS AT 5+)</text>
          <rect x="312" y="90" width="252" height="62" rx="6" fill="#f8fafc" stroke="#cbd5e1" />
          {[['demo', true], ['demouser', false], ['kodivian', true]].map(([uName, checked], i) => (
            <g key={uName}>
              <rect x="320" y={96 + i * 18} width="11" height="11" rx="2.5" fill={checked ? '#2563eb' : '#fff'} stroke="#94a3b8" />
              {checked && <path d={`M 322 ${101.5 + i * 18} l 2.2 2.2 l 4 -4.2`} stroke="#fff" strokeWidth="1.6" fill="none" />}
              <text x="337" y={105 + i * 18} fontSize="9.5" fill="#334155" fontWeight="600">{uName}</text>
            </g>
          ))}
          <rect x="557" y="94" width="3.5" height="26" rx="2" fill="#94a3b8" />

          <text x="312" y="168" fontSize="9" fontWeight="700" fill="#64748b">TRANSITION CONDITION</text>
          <rect x="312" y="174" width="122" height="21" rx="6" fill="#dbeafe" stroke="#3b82f6" />
          <text x="373" y="188" textAnchor="middle" fontSize="9" fill="#1e40af" fontWeight="bold">At least one (Any)</text>
          <rect x="441" y="174" width="122" height="21" rx="6" fill="#fff" stroke="#cbd5e1" />
          <text x="502" y="188" textAnchor="middle" fontSize="9" fill="#64748b">Everyone (All)</text>

          <text x="312" y="210" fontSize="9" fontWeight="700" fill="#64748b">IF REJECTED BY REVIEWER</text>
          <rect x="312" y="215" width="252" height="20" rx="6" fill="#fff1f2" stroke="#fda4af" />
          <text x="322" y="228" fontSize="9" fill="#9f1239" fontWeight="bold">Stop Immediately</text>

          <rect x="312" y="242" width="252" height="21" rx="6" fill="#2563eb" />
          <text x="438" y="256" textAnchor="middle" fontSize="10" fill="#fff" fontWeight="bold">Save Stage</text>
        </g>
      )}

      {/* Animated cursor */}
      <g style={{ transform: `translate(${cx}px, ${cy}px)`, transition: 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)' }}>
        <path d="M0 0 L0 18 L5 13 L8 20 L11 19 L8 12 L14 12 Z" fill="#fff" stroke="#0f172a" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

/* ---------- Step 3 Mockup: Test Run Gate & Publish ---------- */

function PublishMock({ f, fileBased }) {
  const isDone = f.has('done');
  const isTestPassed = f.has('publish') && !isDone;

  if (isDone) {
    return (
      <div className="p-6 flex flex-col items-center text-center gap-3 animate-fadeIn">
        <MiniStepper active={2} />
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 border border-emerald-200 flex items-center justify-center mt-2 shadow-md animate-scaleUp">
          <Check size={36} strokeWidth={3} />
        </div>
        <div>
          <p className="font-black text-slate-900 text-sm">
            {fileBased ? 'File-based workflow published!' : 'Rule-based workflow published!'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm">
            Saved as <strong>Published</strong> on Workflow Management. Matching documents in the selected cabinet now route automatically.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
          <CheckCircle2 size={14} className="text-emerald-600" />
          <span>Cabinet slot active (max 1 File-based + 1 Rule-based)</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3 animate-fadeIn">
      <MiniStepper active={2} />

      <div className="p-4 rounded-2xl border border-slate-200 bg-white text-center space-y-3 shadow-3xs">
        <div className="flex flex-col items-center">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center mb-2 ${
              isTestPassed
                ? 'bg-[#b4e69b] border-2 border-[#52a447] text-white'
                : 'bg-slate-50 border-2 border-dashed border-slate-300 text-slate-500'
            }`}
          >
            {isTestPassed ? <Check size={22} strokeWidth={3} /> : <Play size={19} className="ml-0.5" />}
          </div>
          <h4 className="text-sm font-bold text-slate-900">
            {isTestPassed ? 'Test Run Passed — Ready to Publish' : 'Run Test Before Publishing'}
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5 max-w-md">
            {isTestPassed
              ? 'All background checks passed. Click “Publish Workflow” below to make it live.'
              : 'Verify trigger, connectivity, approvers, and rules first to unlock Publish Workflow.'}
          </p>
        </div>

        {isTestPassed && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-left space-y-1.5">
            <div className="flex items-center justify-between text-[11px] pb-1.5 border-b border-emerald-200/70">
              <span className="font-black text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-emerald-600" />
                Test passed
              </span>
              <span className="font-mono font-bold text-emerald-700">200 OK · 142 ms</span>
            </div>
            {[
              'Workflow Identity & Cabinet Limit',
              'Trigger & Execution Scope',
              'Pipeline Graph & Connectivity',
              'Approvers & Rejection Policy',
              fileBased ? 'File Flow Simulation' : 'Rule Condition Simulation',
            ].map((chk) => (
              <div key={chk} className="flex items-center gap-2 text-[11px] text-slate-700 font-medium">
                <Check size={12} className="text-emerald-600 shrink-0" strokeWidth={2.8} />
                <span>{chk}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 justify-end pt-2 border-t border-slate-100">
        <span className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold inline-flex items-center gap-1.5">
          <FileText size={13} className="text-slate-400" />
          Save as Draft
        </span>
        <Hot on={f.on('review')}>
          <div
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
              isTestPassed
                ? 'border border-slate-200 bg-white text-slate-700'
                : 'bg-[#0B132B] text-white shadow-xs'
            }`}
          >
            <Play size={13} />
            <span>{isTestPassed ? 'Re-run Test' : 'Test Run'}</span>
          </div>
        </Hot>
        {isTestPassed && (
          <Hot on={f.on('publish')}>
            <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer">
              <Check size={14} strokeWidth={2.5} />
              <span>Publish Workflow</span>
            </div>
          </Hot>
        )}
      </div>
    </div>
  );
}

/* ---------- Main Component: WorkflowHelpModal ---------- */

export default function WorkflowHelpModal({ open, onClose, isFileBased = false }) {
  const [viewFileBased, setViewFileBased] = useState(Boolean(isFileBased));
  const [step, setStep] = useState(0);
  const [m, setM] = useState(0);
  const [playing, setPlaying] = useState(true);

  const steps = buildSteps(viewFileBased);

  // Sync guide mode and reset to step 0 when opened
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      setViewFileBased(Boolean(isFileBased));
      setStep(0);
      setM(0);
      setPlaying(true);
    }, 0);
    return () => clearTimeout(t);
  }, [open, isFileBased]);

  // Escape key closes guide
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSwitchGuideType = (nextFileBased) => {
    setViewFileBased(nextFileBased);
    setStep(0);
    setM(0);
    setPlaying(true);
  };

  const current = steps[step] || steps[0];
  const f = focusHelper(current.moments, m);
  const isLast = step === steps.length - 1 && m === current.moments.length - 1;

  const go = (dir) => {
    if (dir > 0) {
      if (m < current.moments.length - 1) {
        setM(m + 1);
      } else if (step < steps.length - 1) {
        setStep(step + 1);
        setM(0);
      } else {
        setPlaying(false);
      }
    } else if (m > 0) {
      setM(m - 1);
    } else if (step > 0) {
      setStep(step - 1);
      setM(steps[step - 1].moments.length - 1);
    }
  };

  // Auto-play timer (2.4s per moment)
  useEffect(() => {
    if (!playing || !open) return undefined;
    const timer = setTimeout(() => {
      if (m < current.moments.length - 1) {
        setM(m + 1);
      } else if (step < steps.length - 1) {
        setStep(step + 1);
        setM(0);
      } else {
        setPlaying(false);
      }
    }, 2400);
    return () => clearTimeout(timer);
  }, [playing, open, m, step, current.moments.length, steps.length]);

  const replay = () => {
    setStep(0);
    setM(0);
    setPlaying(true);
  };

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-50 bg-white flex flex-col overflow-hidden animate-fadeIn">
      {/* Header Bar */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0 shadow-2xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl border border-blue-100 shrink-0">
            <BookOpen size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                {viewFileBased ? 'File-Based Workflow Guide' : 'Rule-Based Workflow Guide'}
              </h2>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                  viewFileBased
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-purple-50 text-purple-700 border-purple-200'
                }`}
              >
                Interactive Quick Start
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {viewFileBased
                ? '1. Configure Fields ➔ 2. Design Workflow ➔ 3. Test Run & Publish (File Events)'
                : '1. Configure Fields & Rules ➔ 2. Design Workflow ➔ 3. Test Run & Publish (Field Rules)'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* File-based / Rule-based Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl border border-slate-200 bg-slate-100/80">
            <button
              type="button"
              onClick={() => handleSwitchGuideType(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewFileBased
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers size={13} />
              <span>File-based</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchGuideType(false)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                !viewFileBased
                  ? 'bg-white text-purple-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitBranch size={13} />
              <span>Rule-based</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer shadow-3xs shrink-0 hover:border-slate-300"
            title="Close Help"
          >
            <X size={16} />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Main Tour Workspace (Left 3 Steps + Right Live Preview) */}
      <div className="p-6 md:p-8 overflow-y-auto flex-1 bg-slate-50/40 text-slate-700 custom-scrollbar">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-6">
          {/* Left Column: The 3 Steps Accordion & Pre-publish Checklist */}
          <div className="space-y-3.5">
            {steps.map((s, i) => {
              const active = i === step;
              return (
                <div
                  key={s.id}
                  className={`rounded-2xl border transition-all ${
                    active ? 'border-blue-400 bg-white shadow-xs ring-1 ring-blue-100' : 'border-slate-200 bg-white/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStep(i);
                      setM(0);
                    }}
                    className="w-full flex items-center gap-3 p-4 text-left cursor-pointer select-none"
                    aria-expanded={active}
                  >
                    <span
                      className={`w-7 h-7 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                        i < step
                          ? 'bg-emerald-500 text-white'
                          : active
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {i < step ? <Check size={14} /> : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-black text-slate-900 uppercase tracking-wider">
                        Step {i + 1}: {s.title}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">{s.sub}</span>
                    </div>
                  </button>

                  {active && (
                    <ol className="px-4 pb-4 pl-[3.75rem] space-y-2 border-t border-slate-100 pt-2.5 animate-fadeIn">
                      {s.moments.map((mo, j) => (
                        <li key={j}>
                          <button
                            type="button"
                            onClick={() => setM(j)}
                            className={`text-left text-xs leading-relaxed cursor-pointer transition-colors block w-full ${
                              j === m
                                ? 'text-blue-700 font-bold'
                                : j < m
                                ? 'text-slate-400'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <span className="mr-1.5 font-mono text-[10px] text-slate-400">{i + 1}.{j + 1}</span>
                            {mo.text}
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}

            {/* Pre-Publish Verification Checklist */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 space-y-2 shadow-3xs">
              <p className="font-bold flex items-center gap-2 text-slate-900">
                <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                <span>Pre-Publish Verification Checklist:</span>
              </p>
              <ul className="space-y-1.5 list-disc pl-5 text-amber-900 text-[11px]">
                <li><strong>Name &amp; Cabinet:</strong> Unique name (5–25 characters with letters) and Cabinet selected.</li>
                <li><strong>Trigger connection:</strong> Trigger Event must connect to Stage 1{viewFileBased ? '' : ' or Decision Branch'}.</li>
                <li><strong>Approvers assigned:</strong> Every Approval Stage must have reviewers assigned.</li>
                {!viewFileBased && (
                  <li><strong>Rule &amp; Decision wiring:</strong> At least 1 field rule required; Decision Branches need 2+ outgoing paths.</li>
                )}
                <li><strong>Terminal sink &amp; Test Run:</strong> All paths must reach Stop / End Flow, and <strong>Test Run</strong> must pass before publishing.</li>
                <li><strong>Cabinet limit:</strong> Maximum 2 active published workflows per cabinet (1 File-based + 1 Rule-based).</li>
              </ul>
            </div>
          </div>

          {/* Right Column: Live Interactive Mockup + Captions */}
          <div className="space-y-3.5 lg:sticky lg:top-0 self-start">
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-[11px] font-bold text-slate-600">
                    Live Preview: {current.title} ({viewFileBased ? 'File-based' : 'Rule-based'})
                  </span>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                  Step {step + 1} of 3
                </span>
              </div>

              {current.id === 'configure' && <ConfigureMock f={f} fileBased={viewFileBased} />}
              {current.id === 'design' && <DesignMock f={f} fileBased={viewFileBased} />}
              {current.id === 'publish' && <PublishMock f={f} fileBased={viewFileBased} />}
            </div>

            {/* Synchronized Subtitle Bubble */}
            <div className="rounded-2xl bg-slate-900 text-white p-4 flex items-start gap-3 shadow-md" aria-live="polite">
              <span className="mt-0.5 w-6 h-6 rounded-full bg-blue-500/25 text-blue-300 flex items-center justify-center shrink-0">
                <MousePointer2 size={13} />
              </span>
              <p className="text-xs leading-relaxed flex-1 text-slate-200">
                {current.moments[m]?.text}
              </p>
            </div>

            {/* Playback Controls & Timeline Dots */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex gap-1.5">
                {steps.flatMap((s, i) =>
                  s.moments.map((_, j) => (
                    <span
                      key={`${i}-${j}`}
                      className={`h-1.5 rounded-full transition-all ${
                        i === step && j === m ? 'w-6 bg-blue-600' : 'w-1.5 bg-slate-300'
                      }`}
                    />
                  ))
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer text-slate-700"
                  title="Previous moment"
                >
                  <ChevronLeft size={15} />
                </button>

                {isLast && !playing ? (
                  <button
                    type="button"
                    onClick={replay}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <RotateCcw size={13} /> Replay
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlaying(!playing)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {playing ? (
                      <>
                        <Pause size={13} /> Pause
                      </>
                    ) : (
                      <>
                        <Play size={13} /> Play
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => go(1)}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 cursor-pointer text-slate-700"
                  title="Next moment"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Bar */}
      <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3 bg-white shrink-0">
        <span className="text-xs text-slate-500 flex items-center gap-1.5">
          <Lightbulb size={14} className="text-amber-500 shrink-0" />
          <span>Tip: Switch between <strong>File-based</strong> and <strong>Rule-based</strong> at the top anytime to view either guide.</span>
        </span>

        <button
          type="button"
          onClick={onClose}
          className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
        >
          Got it, Close Help
        </button>
      </div>
    </div>
  );
}
