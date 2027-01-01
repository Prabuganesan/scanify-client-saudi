import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';

const CONDITION_OPERATORS = [
  { value: '=', label: 'Equal To (=)' },
  { value: '!=', label: 'Not Equal To (!=)' },
  { value: '>', label: 'Greater Than (>)' },
  { value: '>=', label: 'Greater Than or Equal To (>=)' },
  { value: '<', label: 'Less Than (<)' },
  { value: '<=', label: 'Less Than or Equal To (<=)' },
  { value: 'between', label: 'Between Range' }
];

function ConditionValueInput({
  value = '',
  onChange,
  disabled = false,
  placeholder = 'Value (e.g. 10000)',
  hasError = false,
  className = ''
}) {
  const [isFocused, setIsFocused] = useState(false);
  const isMultiLine = String(value).includes('\n') || String(value).length > 35;

  return (
    <div className={`relative h-11 ${className}`}>
      {isFocused && isMultiLine ? (
        <textarea
          autoFocus
          value={value}
          onChange={e => onChange(e.target.value)}
          onBlur={() => setIsFocused(false)}
          placeholder={placeholder}
          disabled={disabled}
          rows={Math.min(6, Math.max(3, String(value).split('\n').length))}
          className={`absolute top-0 left-0 w-full z-30 min-h-[44px] max-h-[180px] border-2 border-slate-800 rounded-lg p-2.5 text-xs font-semibold text-slate-800 bg-white shadow-xl outline-none resize-y custom-scrollbar ${
            hasError ? 'border-red-500' : ''
          }`}
        />
      ) : (
        <input
          type="text"
          value={value}
          onFocus={() => setIsFocused(true)}
          onChange={e => onChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onChange(value + '\n');
              setIsFocused(true);
            }
          }}
          placeholder={placeholder}
          disabled={disabled}
          title={value ? String(value) : undefined}
          className={`w-full h-11 rounded-lg border px-3 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-slate-800 transition-all ${
            hasError ? 'border-red-500' : 'border-slate-300'
          }`}
        />
      )}
    </div>
  );
}

function MultiUserSelect({ options, selectedValues = [], onChange, placeholder = 'Select Users', disabled }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef(null);
  const dropdownRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });

  const updateCoords = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCoords({ top: rect.bottom, left: rect.left, width: Math.max(rect.width, 320) });
    }
  };

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target) && dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      window.addEventListener('resize', updateCoords);
      window.addEventListener('scroll', updateCoords, true);
    }
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
    };
  }, [isOpen]);

  const toggleOption = (val) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter(v => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const handleSelectAll = () => {
    onChange(options.map(o => o.value));
  };

  const handleClearAll = () => {
    onChange([]);
  };

  // Only usernames shown on top
  const selectedUsernames = options
    .filter(opt => selectedValues.includes(opt.value))
    .map(opt => opt.username || opt.label || opt.value);

  const getDisplayText = () => {
    if (selectedUsernames.length === 0) return placeholder;
    if (selectedUsernames.length <= 2) return selectedUsernames.join(", ");
    return `${selectedUsernames.slice(0, 2).join(", ")} (+${selectedUsernames.length - 2} more)`;
  };

  const filteredOptions = options.filter(opt => {
    const term = searchTerm.toLowerCase();
    const name = (opt.username || opt.label || '').toLowerCase();
    const email = (opt.email || opt.value || '').toLowerCase();
    return name.includes(term) || email.includes(term);
  });

  return (
    <div className="relative w-full font-sans" ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (isOpen) setSearchTerm('');
          setIsOpen(!isOpen);
        }}
        className={`w-full h-11 rounded-lg border px-3 text-xs text-left bg-white focus:outline-none focus:border-slate-800 font-semibold disabled:bg-slate-50 disabled:cursor-not-allowed flex items-center justify-between transition-all shadow-3xs ${
          selectedValues.length > 0 ? 'border-slate-300 text-slate-900' : 'border-slate-300 text-slate-400'
        }`}
        title={selectedUsernames.join(', ')}
      >
        <div className="flex items-center gap-1.5 flex-1 min-w-0 pr-2">
          <span className="truncate text-xs font-bold text-slate-800">
            {getDisplayText()}
          </span>
          {selectedValues.length > 2 && (
            <span className="shrink-0 text-[10px] font-black bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-md border border-slate-200">
              {selectedValues.length} total
            </span>
          )}
        </div>
        <ChevronDown size={14} className="text-slate-400 flex-shrink-0 ml-1" />
      </button>

      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          style={{ position: 'fixed', top: `${coords.top + 4}px`, left: `${coords.left}px`, width: `${coords.width}px`, zIndex: 99999 }}
          className="bg-white border border-slate-200 rounded-xl shadow-2xl max-h-72 overflow-hidden py-1 flex flex-col font-sans"
        >
          {/* Search & Actions Header */}
          <div className="p-2 border-b border-slate-100 bg-white sticky top-0 z-10 space-y-2">
            <div className="relative flex items-center">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search username or email..."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 font-semibold text-slate-800 placeholder:text-slate-400"
                onClick={(e) => e.stopPropagation()}
                autoFocus
              />
            </div>
            {/* Quick Actions Header */}
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
              <span>{selectedValues.length} of {options.length} selected</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-slate-300">•</span>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-slate-500 hover:text-slate-700 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-y-auto max-h-52 py-1 divide-y divide-slate-50">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-xs font-semibold text-slate-400 text-center">No users found</div>
            ) : (
              filteredOptions.map(opt => {
                const isSelected = selectedValues.includes(opt.value);
                const uname = opt.username || opt.label || opt.value;
                const email = opt.email || opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer select-none transition-colors ${
                      isSelected ? 'bg-indigo-50/50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleOption(opt.value)}
                        className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-800 cursor-pointer shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {uname}
                        </span>
                        {email && email !== uname && (
                          <span className="text-[10px] font-medium text-slate-500 truncate">
                            {email}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="text-[9px] font-black text-indigo-700 bg-indigo-100/70 border border-indigo-200 px-1.5 py-0.5 rounded shrink-0">
                        Selected
                      </span>
                    )}
                  </label>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default function RoutingConditionsBuilder({
  conditionalLevels = [],
  users = [],
  cabinetFields = [],
  onAddApprovalLevel,
  onRemoveApprovalLevel,
  onUpdateApprovalLevelCombinator,
  onAddConditionRule,
  onRemoveConditionRule,
  onUpdateConditionRule,
  validationErrors = {},
  isReadOnly = false
}) {
  const hasFields = cabinetFields && cabinetFields.length > 0;
  const userOptions = users.map(u => ({
    value: u.email,
    label: u.username || u.name || u.email?.split('@')[0] || u.email,
    username: u.username || u.name || u.email?.split('@')[0] || u.email,
    email: u.email
  }));

  return (
    <div className="space-y-6 w-full font-sans">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
          APPROVAL CONFIGURATION (CONDITIONAL FLOW)
        </h3>
        <span className="text-xs text-slate-500 font-medium">
          {conditionalLevels.length} Approval Level{conditionalLevels.length === 1 ? '' : 's'} Configured
        </span>
      </div>

      {/* List of Approval Level Containers */}
      <div className="space-y-6">
        {conditionalLevels.map((level, lvlIdx) => {
          const rules = level.rules || [];

          return (
            <div 
              key={level.id || lvlIdx} 
              className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-5 md:p-6 space-y-4 shadow-3xs transition-all"
            >
              {/* Level Header with Gate Logic & Level Delete */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/70">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-black text-slate-900 bg-white border border-slate-300 px-3 py-1 rounded-xl shadow-3xs uppercase tracking-wider">
                    Approval {lvlIdx + 1}
                  </span>
                  <span className="text-xs text-slate-500 font-semibold">
                    ({rules.length} condition rule{rules.length === 1 ? '' : 's'})
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">GATE LOGIC:</span>
                    <select
                      value={level.combinator || 'AND'}
                      onChange={e => onUpdateApprovalLevelCombinator(lvlIdx, e.target.value)}
                      disabled={isReadOnly}
                      className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-slate-800 cursor-pointer"
                    >
                      <option value="AND">AND Gate (All Rules in Approval {lvlIdx + 1} Must Match)</option>
                      <option value="OR">OR Gate (Any Rule in Approval {lvlIdx + 1} Can Match)</option>
                    </select>
                  </div>

                  {conditionalLevels.length > 1 && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => onRemoveApprovalLevel(lvlIdx)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200 hover:border-rose-600 rounded-lg transition-all cursor-pointer"
                      title="Delete this Approval Level"
                    >
                      <Trash2 size={13} />
                      <span>Delete Level</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Rules List inside this Approval Level */}
              <div className="space-y-3">
                {rules.map((cond, ruleIdx) => {
                  const selectedUsers = Array.isArray(cond.user) ? cond.user : (cond.user ? [cond.user] : []);
                  const prefix = `cond_${lvlIdx}_${ruleIdx}`;
                  const hasFieldErr = !!validationErrors[`${prefix}_field`];
                  const hasValErr = !!validationErrors[`${prefix}_val`];

                  return (
                    <div key={cond.id || ruleIdx} className="space-y-1">
                      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-3xs flex flex-wrap items-center gap-2.5">
                        
                        {/* Rule Number indicator */}
                        <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                          {ruleIdx + 1}
                        </div>

                        {/* Field Name Selector (Reduced Size) */}
                        <div className="w-44 shrink-0">
                          <select
                            value={cond.field || ''}
                            onChange={e => onUpdateConditionRule(lvlIdx, ruleIdx, { field: e.target.value })}
                            disabled={!hasFields || isReadOnly}
                            className={`w-full h-11 rounded-lg border px-3 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-slate-800 transition-all ${
                              hasFieldErr ? 'border-red-500' : 'border-slate-300'
                            }`}
                          >
                            <option value="">▼ Select Field Name</option>
                            {cabinetFields.map(f => (
                              <option key={f.key} value={f.key}>{f.label}</option>
                            ))}
                          </select>
                        </div>

                        {/* Operator Selector (Increased Size) */}
                        <div className="w-56 shrink-0">
                          <select
                            value={cond.operator || '='}
                            onChange={e => {
                              const newOp = e.target.value;
                              if (newOp !== 'between') {
                                onUpdateConditionRule(lvlIdx, ruleIdx, { 
                                  operator: newOp, 
                                  value: cond.value || cond.val1 || '',
                                  val1: '' 
                                });
                              } else {
                                onUpdateConditionRule(lvlIdx, ruleIdx, { operator: newOp });
                              }
                            }}
                            disabled={isReadOnly}
                            className="w-full h-11 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-slate-800 cursor-pointer"
                          >
                            {CONDITION_OPERATORS.map(o => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>

                        {/* If 'between', show Min and Max Value inputs */}
                        {cond.operator === 'between' ? (
                          <div className="flex-1 min-w-[240px] flex items-center gap-2">
                            <div className="flex-1 min-w-[100px]">
                              <ConditionValueInput
                                value={cond.val1 || ''}
                                onChange={val => onUpdateConditionRule(lvlIdx, ruleIdx, { val1: val })}
                                disabled={isReadOnly}
                                placeholder="Min (e.g. 500)"
                                className="w-full"
                              />
                            </div>
                            <span className="text-xs font-bold text-slate-400 shrink-0 px-1">to</span>
                            <div className="flex-1 min-w-[100px]">
                              <ConditionValueInput
                                value={cond.value || ''}
                                onChange={val => onUpdateConditionRule(lvlIdx, ruleIdx, { value: val })}
                                disabled={isReadOnly}
                                placeholder="Max (e.g. 10000)"
                                hasError={hasValErr}
                                className="w-full"
                              />
                            </div>
                          </div>
                        ) : (
                          /* Standard single value input (Centered placeholder, exact h-11 matching height, expands on focus) */
                          <div className="flex-1 min-w-[200px]">
                            <ConditionValueInput
                              value={cond.value || cond.val1 || ''}
                              onChange={val => onUpdateConditionRule(lvlIdx, ruleIdx, { value: val, val1: '' })}
                              disabled={isReadOnly}
                              placeholder="Value (e.g. 10000)"
                              hasError={hasValErr}
                              className="w-full"
                            />
                          </div>
                        )}

                        {/* Multi-User Selector (Somewhat Reduced Size) */}
                        <div className="w-48 shrink-0">
                          <MultiUserSelect
                            options={userOptions}
                            selectedValues={selectedUsers}
                            onChange={vals => onUpdateConditionRule(lvlIdx, ruleIdx, { user: vals })}
                            disabled={isReadOnly}
                            placeholder="Select Users"
                          />
                        </div>

                        {/* Anyone / All Radio Selector */}
                        <div className="flex items-center gap-3 border border-slate-200 rounded-lg px-2.5 h-11 bg-slate-50/60 shrink-0">
                          <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                            <input
                              type="radio"
                              name={`logic_${lvlIdx}_${ruleIdx}`}
                              checked={cond.logic !== 'all'}
                              onChange={() => onUpdateConditionRule(lvlIdx, ruleIdx, { logic: 'any' })}
                              disabled={isReadOnly}
                              className="w-3.5 h-3.5 accent-slate-900 cursor-pointer"
                            />
                            Any One
                          </label>
                          <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                            <input
                              type="radio"
                              name={`logic_${lvlIdx}_${ruleIdx}`}
                              checked={cond.logic === 'all'}
                              onChange={() => onUpdateConditionRule(lvlIdx, ruleIdx, { logic: 'all' })}
                              disabled={isReadOnly}
                              className="w-3.5 h-3.5 accent-slate-900 cursor-pointer"
                            />
                            All
                          </label>
                        </div>

                        {/* Delete Rule button (only if > 1 rule in this level) */}
                        {rules.length > 1 && !isReadOnly && (
                          <button
                            type="button"
                            onClick={() => onRemoveConditionRule(lvlIdx, ruleIdx)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Delete this condition rule"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* + Add Condition Rule Button inside this Approval Level */}
              {!isReadOnly && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onAddConditionRule(lvlIdx)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl border border-slate-300 shadow-3xs transition-all cursor-pointer"
                  >
                    <Plus size={14} /> Add Condition Rule to Approval {lvlIdx + 1}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Button at bottom: Add Approval Level */}
      {!isReadOnly && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onAddApprovalLevel}
            className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
          >
            <Plus size={16} /> Add Approval Level (Approval {conditionalLevels.length + 1})
          </button>
        </div>
      )}

      {validationErrors.conditions && (
        <span className="text-xs font-bold text-red-500 block">{validationErrors.conditions}</span>
      )}
    </div>
  );
}
