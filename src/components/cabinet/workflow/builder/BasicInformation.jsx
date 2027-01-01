
import { useState } from 'react';
import AutoResizeTextarea from '../../../common/AutoResizeTextarea';
import { getWorkflowNameError, WORKFLOW_DESC_MAX_LENGTH, WORKFLOW_NAME_MAX_LENGTH } from '../utils/validation';

export default function BasicInformation({
  name,
  setName,
  description,
  setDescription,
  mode,
  setMode,
  validationError,
  onClearError,
  isReadOnly = false,
  cabinetsList = [],
  cabinetId = '',
  cabinetName = '',
  onCabinetChange,
  wfId = null
}) {
  const [nameTouched, setNameTouched] = useState(false);

  return (
    <div className="space-y-5 w-full font-sans">
      <div className="space-y-4 w-full">
        {/* Cabinet selection */}
        <div className="space-y-1 w-full max-w-xl">
          <label className="block text-xs font-black uppercase tracking-wider text-slate-800 mb-1.5">
            Cabinet*
          </label>
          {cabinetsList && cabinetsList.length > 0 ? (
            <select
              value={
                (cabinetsList.find(c => String(c.id) === String(cabinetId) || c.name === String(cabinetId))?.name) ||
                cabinetId || ''
              }
              onChange={(e) => onCabinetChange && onCabinetChange(e.target.value)}
              disabled={isReadOnly || !!wfId}
              className={`w-full h-11 rounded-xl border px-3.5 text-sm text-slate-800 font-semibold focus:outline-none transition-all shadow-2xs ${
                isReadOnly || !!wfId
                  ? 'bg-slate-50 border-slate-200 cursor-not-allowed text-slate-600'
                  : 'bg-white border-slate-300 focus:border-primary-500 focus:ring-2 focus:ring-primary-50'
              }`}
            >
              {cabinetsList.map((c) => {
                const optVal = c.name || String(c.id);
                return (
                  <option key={optVal} value={optVal}>
                    {c.cabinet_name || c.name}
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="w-full h-11 rounded-xl border border-slate-200 px-3.5 flex items-center bg-slate-50 text-sm font-semibold text-slate-700">
              {cabinetName || 'Current Cabinet'}
            </div>
          )}
        </div>

        {/* Workflow Name */}
        <div className="space-y-1 w-full">
          {(() => {
            const nameLen = (name || '').trim().length;
            const nameRuleError = getWorkflowNameError(name, { requiredMessage: 'Workflow name is required' });
            const showNameError = Boolean(
              nameRuleError && (validationError || nameTouched || nameLen > 25)
            );
            return (
              <>
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Workflow name*
                </label>
                <input
                  type="text"
                  value={name}
                  maxLength={WORKFLOW_NAME_MAX_LENGTH}
                  onChange={e => {
                    setName(e.target.value.slice(0, WORKFLOW_NAME_MAX_LENGTH));
                    if (validationError) onClearError();
                  }}
                  onBlur={() => setNameTouched(true)}
                  disabled={isReadOnly}
                  placeholder="e.g. Invoice Approval Pipeline"
                  className={`w-full h-11 rounded-xl border px-3.5 text-sm text-slate-800 font-medium placeholder:font-normal placeholder:text-slate-400 focus:outline-none transition-all shadow-2xs ${
                    isReadOnly ? 'bg-slate-50 border-slate-200 cursor-not-allowed' : 'bg-white border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50'
                  } ${showNameError ? 'border-red-400 focus:ring-1 focus:ring-red-100' : ''}`}
                />
                {showNameError && (
                  <span className="text-xs font-semibold text-red-500 mt-1 block validation-error-text">{nameRuleError}</span>
                )}
              </>
            );
          })()}
        </div>

        {/* Description (optional) */}
        <div className="w-full">
          {(() => {
            const descLen = (description || '').trim().length;
            const isDescTooLong = descLen > WORKFLOW_DESC_MAX_LENGTH;
            return (
              <>
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Description (optional)
                </label>
                <AutoResizeTextarea
                  value={description}
                  onChange={e => setDescription(e.target.value.slice(0, WORKFLOW_DESC_MAX_LENGTH))}
                  maxLength={WORKFLOW_DESC_MAX_LENGTH}
                  disabled={isReadOnly}
                  minRows={1}
                  minHeight={42}
                  maxHeight={140}
                  placeholder="Describe the purpose of this workflow"
                  className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-slate-800 font-medium placeholder:font-normal placeholder:text-slate-400 focus:outline-none shadow-2xs leading-relaxed break-words ${
                    isReadOnly ? 'bg-slate-50 border-slate-200 cursor-not-allowed' : 'bg-white border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50'
                  } ${isDescTooLong ? 'border-red-400 focus:ring-1 focus:ring-red-100' : ''}`}
                />
                {isDescTooLong && (
                  <span className="text-xs font-semibold text-red-500 mt-1 block">Description cannot exceed 200 characters (currently {descLen}).</span>
                )}
              </>
            );
          })()}
        </div>

        {/* Approval method */}
        <div className="space-y-2 pt-2">
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Approval method
          </label>
          <div className="space-y-3">
            {/* Standard approval */}
            <label
              onClick={() => !isReadOnly && setMode('Always')}
              className={`p-4 rounded-xl border flex items-start gap-3.5 cursor-pointer transition-all ${
                mode === 'Always'
                  ? 'border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600/30 shadow-2xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="pt-0.5">
                <input
                  type="radio"
                  name="approvalMethod"
                  checked={mode === 'Always'}
                  onChange={() => setMode('Always')}
                  disabled={isReadOnly}
                  className="w-4 h-4 accent-indigo-600 cursor-pointer"
                />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-slate-900 block">Standard approval</span>
                <span className="text-xs text-slate-500 block">Every invoice goes to the same approvers.</span>
              </div>
            </label>

            {/* Rule-based approval */}
            <label
              onClick={() => !isReadOnly && setMode('Based on Condition')}
              className={`p-4 rounded-xl border flex items-start gap-3.5 cursor-pointer transition-all ${
                mode === 'Based on Condition'
                  ? 'border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600/30 shadow-2xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="pt-0.5">
                <input
                  type="radio"
                  name="approvalMethod"
                  checked={mode === 'Based on Condition'}
                  onChange={() => setMode('Based on Condition')}
                  disabled={isReadOnly}
                  className="w-4 h-4 accent-indigo-600 cursor-pointer"
                />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-slate-900 block">Rule-based approval</span>
                <span className="text-xs text-slate-500 block">Invoices are routed to approvers based on their extracted fields & conditions.</span>
              </div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
