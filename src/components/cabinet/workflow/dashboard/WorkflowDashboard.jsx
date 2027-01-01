import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Edit2, Eye, Folder, GitBranch, Layers, Loader2, Plus, Search, Trash2,
  Workflow, X, AlertCircle, AlertTriangle, Zap,
} from 'lucide-react';
import { getWorkflowNameError, WORKFLOW_DESC_MAX_LENGTH, WORKFLOW_NAME_MAX_LENGTH } from '../utils/validation';
import AutoResizeTextarea from '../../../common/AutoResizeTextarea';

const TRIGGER_LABELS = {
  upload: 'On Upload',
  erp_push: 'On ERP Push',
  trash: 'On Move to Trash',
  status_change: 'On QC Completed',
};

const resolveTriggerLabel = (wf) => {
  if (!wf?.trigger_type) return null;
  if (wf.trigger_type === 'status_change' && wf.trigger_status) {
    return `On ${wf.trigger_status}`;
  }
  return TRIGGER_LABELS[wf.trigger_type] || wf.trigger_type;
};

/** Highlight matching search substrings with an amber/yellow marker */
const HighlightText = ({ text, query }) => {
  const str = String(text || '');
  const q = String(query || '').trim();
  if (!q || !str) return str;

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'ig');
  const parts = str.split(regex);
  if (parts.length <= 1) return str;

  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={idx}
        className="bg-amber-200/90 text-slate-900 rounded px-0.5 font-extrabold ring-1 ring-amber-300/80"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
};

export default function WorkflowDashboard({
  workflows = [],
  cabinetId = '',
  cabinetName = '',
  cabinetsList = [],
  onCabinetChange,
  onOpenCreate,
  onEdit,
  onDelete,
  onBulkDelete,
  onToggleActive,
  isAdmin = false
}) {
  const safeWorkflows = useMemo(() => (Array.isArray(workflows) ? workflows : []), [workflows]);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'published' | 'draft'
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [cabinetMenuOpen, setCabinetMenuOpen] = useState(false);
  const [cabinetSearch, setCabinetSearch] = useState('');
  const cabinetMenuRef = useRef(null);
  const PAGE_SIZE = 10;

  useEffect(() => {
    if (!cabinetMenuOpen) return;
    const handleOutside = (e) => {
      if (cabinetMenuRef.current && !cabinetMenuRef.current.contains(e.target)) {
        setCabinetMenuOpen(false);
        setCabinetSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [cabinetMenuOpen]);

  const counts = useMemo(() => {
    const total = safeWorkflows.length;
    const published = safeWorkflows.filter((w) => w && w.is_active).length;
    const draft = total - published;
    return { total, published, draft };
  }, [safeWorkflows]);

  const currentCabinetOptionVal = useMemo(() => {
    if (cabinetId === 'all') return 'all';
    const matched = cabinetsList.find(
      (c) => String(c.id) === String(cabinetId) || c.name === String(cabinetId)
    );
    return matched?.name || String(cabinetId || '');
  }, [cabinetId, cabinetsList]);

  const currentCabinetDisplayLabel = useMemo(() => {
    if (cabinetId === 'all') return 'All Cabinets';
    const matched = cabinetsList.find(
      (c) => String(c.id) === String(cabinetId) || c.name === String(cabinetId)
    );
    return matched?.cabinet_name || matched?.name || cabinetName || 'Select Cabinet';
  }, [cabinetId, cabinetsList, cabinetName]);

  const cabinetDropdownOptions = useMemo(() => {
    const opts = [];
    if (cabinetsList.length > 1) {
      opts.push({ value: 'all', label: 'All Cabinets' });
    }
    cabinetsList.forEach((c) => {
      const optVal = c.name || String(c.id);
      opts.push({ value: optVal, label: c.cabinet_name || c.name });
    });
    return opts;
  }, [cabinetsList]);

  // Filter workflows by search and status tab
  const filteredWorkflows = useMemo(() => {
    return safeWorkflows.filter((w) => {
      if (!w) return false;
      if (statusFilter === 'published' && !w.is_active) return false;
      if (statusFilter === 'draft' && w.is_active) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch =
          (w.name && String(w.name).toLowerCase().includes(q)) ||
          (w.description && String(w.description).toLowerCase().includes(q)) ||
          (w.execution_mode && String(w.execution_mode).toLowerCase().includes(q)) ||
          (w.cabinet_name && String(w.cabinet_name).toLowerCase().includes(q));
        if (!matchesSearch) return false;
      }
      return true;
    });
  }, [safeWorkflows, searchQuery, statusFilter]);

  const totalCount = filteredWorkflows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalCount);
  const pagedWorkflows = filteredWorkflows.slice(startIndex, endIndex);

  useEffect(() => {
    const t = setTimeout(() => {
      const validSet = new Set(safeWorkflows.map((w) => String(w.id)));
      setSelectedIds((prev) => prev.filter((id) => validSet.has(String(id))));
    }, 0);
    return () => clearTimeout(t);
  }, [safeWorkflows]);

  // Selection helpers
  const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const allPageSelected = pagedWorkflows.length > 0 && pagedWorkflows.every((w) => selectedSet.has(String(w.id)));
  const somePageSelected = pagedWorkflows.some((w) => selectedSet.has(String(w.id))) && !allPageSelected;
  const allFilteredSelected = filteredWorkflows.length > 0 && filteredWorkflows.every((w) => selectedSet.has(String(w.id)));

  const toggleSelectRow = (id) => {
    const key = String(id);
    setSelectedIds((prev) =>
      prev.some((item) => String(item) === key)
        ? prev.filter((item) => String(item) !== key)
        : [...prev, id]
    );
  };

  const toggleSelectPage = () => {
    if (allPageSelected) {
      const pageSet = new Set(pagedWorkflows.map((w) => String(w.id)));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(String(id))));
    } else {
      const merged = new Map(selectedIds.map((id) => [String(id), id]));
      pagedWorkflows.forEach((w) => merged.set(String(w.id), w.id));
      setSelectedIds(Array.from(merged.values()));
    }
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const selectedWorkflowObjects = useMemo(
    () => safeWorkflows.filter((w) => selectedSet.has(String(w.id))),
    [safeWorkflows, selectedSet]
  );

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.length === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    try {
      if (onBulkDelete) {
        await onBulkDelete(selectedIds);
      } else if (onDelete) {
        for (const id of selectedIds) {
          await onDelete(id);
        }
      }
      setSelectedIds([]);
      setBulkConfirmOpen(false);
    } finally {
      setBulkDeleting(false);
    }
  };

  // Create Workflow Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [modalName, setModalName] = useState('');
  const [modalDesc, setModalDesc] = useState('');
  const [modalType, setModalType] = useState('file'); // 'file' | 'rule'
  const [modalNameTouched, setModalNameTouched] = useState(false);
  const [modalCreateAttempted, setModalCreateAttempted] = useState(false);

  const modalNameLength = useMemo(
    () => (modalName || '').trim().length,
    [modalName]
  );
  const isModalNameTooLong = modalNameLength > 25;
  const modalNameRuleError = useMemo(
    () => getWorkflowNameError(modalName),
    [modalName]
  );
  const showModalNameRuleError = Boolean(
    modalNameRuleError && (modalCreateAttempted || modalNameTouched || isModalNameTooLong)
  );

  const modalDescLength = useMemo(
    () => (modalDesc || '').trim().length,
    [modalDesc]
  );
  const isModalDescTooLong = modalDescLength > 200;

  const isDuplicateModalName = useMemo(() => {
    if (!modalName || !modalName.trim()) return false;
    const cleanName = modalName.trim().toLowerCase();
    const targetCab = cabinetId !== 'all' ? cabinetId : null;
    const cabObj = cabinetsList?.find(
      (c) => String(c.id) === String(targetCab) || c.name === targetCab || c.cabinet_name === targetCab
    );
    const targetIdStr = cabObj ? String(cabObj.id) : (targetCab ? String(targetCab) : null);
    const targetNameStr = cabObj ? String(cabObj.name || '').toLowerCase() : null;

    return safeWorkflows.some((w) => {
      if (String(w.name || '').trim().toLowerCase() !== cleanName) return false;
      if (targetIdStr) {
        const wCabId = String(w.cabinet_id || w.cabinetId || '');
        const wCabName = String(w.cabinet_name || w.cabinetName || '').toLowerCase();
        return wCabId === targetIdStr || (targetNameStr && wCabName === targetNameStr);
      }
      return true;
    });
  }, [modalName, safeWorkflows, cabinetId, cabinetsList]);

  const handleStartCreate = () => {
    setModalName('');
    setModalDesc('');
    setModalType('file');
    setModalNameTouched(false);
    setModalCreateAttempted(false);
    setCreateModalOpen(true);
  };

  const handleConfirmCreate = () => {
    setModalCreateAttempted(true);
    if (modalNameRuleError || isModalDescTooLong || isDuplicateModalName) return;
    if (onOpenCreate) {
      onOpenCreate({
        name: modalName.trim(),
        description: modalDesc.trim(),
        mode: modalType === 'rule' ? 'Based on Condition' : 'Always',
      });
    }
    setCreateModalOpen(false);
  };

  return (
    <div className="w-full font-sans p-0 bg-white min-h-full flex-1 flex flex-col">
      {/* Page Header Bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#0B132B] text-white flex items-center justify-center shadow-xs shrink-0">
            <Workflow size={19} />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-base md:text-lg font-black text-slate-900 tracking-tight">
                Workflow Management
              </h1>
              {cabinetId !== 'all' && cabinetName && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200/80">
                  <Folder size={11} />
                  {cabinetName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {cabinetId === 'all'
                ? 'Manage document routing rules and multi-stage approval pipelines across all enabled cabinets.'
                : `Configure file-based and rule-based approval pipelines for ${cabinetName || 'this cabinet'}.`}
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          {/* Polished Cabinet Selector Dropdown */}
          {cabinetsList && cabinetsList.length > 0 && (
            <div className="relative" ref={cabinetMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setCabinetMenuOpen((prev) => {
                    if (prev) setCabinetSearch('');
                    return !prev;
                  });
                }}
                className={`h-[38px] min-w-[215px] inline-flex items-center justify-between gap-3 px-3.5 rounded-xl border text-xs transition-all cursor-pointer shadow-2xs ${cabinetMenuOpen
                    ? 'bg-white border-blue-500 ring-2 ring-blue-500/15 text-slate-900'
                    : 'bg-white hover:bg-slate-50/70 border-slate-200 hover:border-slate-300 text-slate-800'
                  }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${cabinetMenuOpen ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'
                    }`}>
                    {currentCabinetOptionVal === 'all' ? <Layers size={13} /> : <Folder size={13} />}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">Cabinet</span>
                  <span className="text-xs font-semibold text-slate-900 max-w-[140px] truncate">{currentCabinetDisplayLabel}</span>
                </span>
                <ChevronDown
                  size={14}
                  className={`text-slate-400 shrink-0 transition-transform duration-150 ${cabinetMenuOpen ? 'rotate-180 text-blue-600' : ''}`}
                />
              </button>

              {cabinetMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200/90 rounded-2xl shadow-xl ring-1 ring-slate-900/5 z-40 overflow-hidden animate-fadeIn">
                  <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Select Cabinet
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">
                      {cabinetsList.length} enabled
                    </span>
                  </div>
                  {cabinetDropdownOptions.length > 5 && (
                    <div className="p-2 border-b border-slate-100">
                      <div className="relative">
                        <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          value={cabinetSearch}
                          onChange={(e) => setCabinetSearch(e.target.value)}
                          placeholder="Filter cabinets..."
                          className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 placeholder:text-slate-400 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  )}
                  <div className="p-1.5 max-h-64 overflow-y-auto custom-scrollbar space-y-0.5">
                    {cabinetDropdownOptions
                      .filter((opt) => !cabinetSearch.trim() || opt.label.toLowerCase().includes(cabinetSearch.trim().toLowerCase()))
                      .map((opt) => {
                        const isSelected = String(opt.value) === String(currentCabinetOptionVal);
                        const isAllOption = opt.value === 'all';
                        return (
                          <React.Fragment key={opt.value}>
                            <button
                              type="button"
                              onClick={() => {
                                setCabinetMenuOpen(false);
                                setCabinetSearch('');
                                if (String(opt.value) !== String(currentCabinetOptionVal)) {
                                  clearSelection();
                                  onCabinetChange && onCabinetChange(opt.value);
                                }
                              }}
                              className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${isSelected
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${isSelected
                                    ? 'bg-blue-600 text-white'
                                    : isAllOption
                                      ? 'bg-slate-100 text-slate-600'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}>
                                  {isAllOption ? <Layers size={12} /> : <Folder size={12} />}
                                </span>
                                <span className="truncate">{opt.label}</span>
                              </span>
                              {isSelected && <Check size={14} className="text-blue-600 shrink-0" strokeWidth={2.5} />}
                            </button>
                            {isAllOption && cabinetDropdownOptions.length > 1 && (
                              <div className="my-1 border-b border-slate-100" />
                            )}
                          </React.Fragment>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={handleStartCreate}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B132B] hover:bg-[#15234d] active:scale-[0.98] text-white text-xs font-bold rounded-xl transition-all shadow-xs shrink-0 cursor-pointer"
            >
              <Plus size={14} /> Create Workflow
            </button>
          )}
        </div>
      </div>

      {/* Main Workflows Container */}
      <div className="bg-white flex-1 flex flex-col">
        {/* Toolbar: Filter Pills, Search (with highlight indicator), & Bulk Selection Bar */}
        <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center flex-wrap gap-2">
            {/* Status segmented tabs */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/60 border border-slate-200/80">
              {[
                { key: 'all', label: `All (${counts.total})` },
                { key: 'published', label: `Published (${counts.published})` },
                { key: 'draft', label: `Draft (${counts.draft})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${statusFilter === tab.key
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right Toolbar: Single Delete Button + Search Input */}
          <div className="flex items-center flex-wrap gap-2.5">
            {isAdmin && selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setBulkConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-all shadow-xs cursor-pointer animate-fadeIn"
              >
                <Trash2 size={13} />
                {allFilteredSelected
                  ? `Delete All (${selectedIds.length})`
                  : `Delete Selected (${selectedIds.length})`}
              </button>
            )}

            {/* Properly padded Search input with match count indicator */}
            <div className="relative flex items-center">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search workflow name..."
                className={`w-56 md:w-64 pl-9 pr-8 py-2 text-xs font-semibold rounded-xl border outline-none transition-all placeholder:text-slate-400 ${searchQuery.trim()
                    ? 'bg-amber-50/40 border-amber-400 text-slate-900 ring-2 ring-amber-400/20'
                    : 'bg-white border-slate-200 text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10'
                  }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  title="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            {searchQuery.trim() && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-100/90 border border-amber-300 text-amber-900 text-[11px] font-bold whitespace-nowrap">
                {totalCount} {totalCount === 1 ? 'match' : 'matches'}
              </span>
            )}
          </div>
        </div>

        {/* Table Content */}
        {safeWorkflows.length === 0 ? (
          <div className="py-20 text-center space-y-3 px-6 flex-1 flex flex-col items-center justify-center">
            <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto text-slate-400 border border-slate-200/70">
              <Workflow size={26} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800">No Workflows Configured</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {cabinetId === 'all'
                  ? 'No workflows have been created across your enabled cabinets yet.'
                  : 'Documents in this cabinet route straight to the QC Queue until a workflow is published.'}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={handleStartCreate}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B132B] hover:bg-[#15234d] text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs"
              >
                <Plus size={14} /> Create First Workflow
              </button>
            )}
          </div>
        ) : filteredWorkflows.length === 0 ? (
          <div className="py-16 text-center space-y-2.5 px-6 flex-1 flex flex-col items-center justify-center">
            <Search size={24} className="mx-auto text-slate-300" />
            <h3 className="text-xs font-bold text-slate-700">No matching workflows</h3>
            <p className="text-[11px] text-slate-400">
              No workflows matched &quot;{searchQuery.trim()}&quot;. Try clearing your search or switching filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setPage(1);
              }}
              className="mt-1 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                  {isAdmin && (
                    <th className="py-3.5 pl-6 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = somePageSelected;
                        }}
                        onChange={toggleSelectPage}
                        aria-label="Select all workflows on page"
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                      />
                    </th>
                  )}
                  <th className={`py-3.5 ${isAdmin ? 'px-4' : 'px-6 md:px-8'}`}>Cabinet</th>
                  <th className="py-3.5 px-5">Workflow Name</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-6 md:px-8 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium bg-white">
                {pagedWorkflows.map((wf) => {
                  const isAlways = wf.execution_mode === 'Always';
                  const isSelected = selectedSet.has(String(wf.id));
                  const triggerLabel = resolveTriggerLabel(wf);
                  const stageCount = Array.isArray(wf.steps) ? wf.steps.length : 0;
                  const activeSearch = searchQuery.trim();
                  const isNameHighlighted = Boolean(
                    activeSearch && String(wf.name || '').toLowerCase().includes(activeSearch.toLowerCase())
                  );

                  return (
                    <tr
                      key={wf.id}
                      className={`transition-colors group ${isSelected
                          ? 'bg-blue-50/50 hover:bg-blue-50/70'
                          : isNameHighlighted
                            ? 'bg-amber-50/35 hover:bg-amber-50/60'
                            : 'hover:bg-slate-50/80'
                        }`}
                    >
                      {isAdmin && (
                        <td className="py-4 pl-6 pr-2 w-10">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(wf.id)}
                            aria-label={`Select ${wf.name}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                          />
                        </td>
                      )}

                      {/* Cabinet */}
                      <td className={`py-4 ${isAdmin ? 'px-4' : 'px-6 md:px-8'}`}>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/90 text-slate-700 font-bold text-[11px] border border-slate-200/60 group-hover:border-slate-300 transition-colors">
                          <Folder size={12} className="text-slate-500" />
                          <HighlightText text={wf.cabinet_name || cabinetName || 'Cabinet'} query={activeSearch} />
                        </span>
                      </td>

                      {/* Workflow Name & Meta */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isAlways
                                ? 'bg-blue-50 text-blue-600 border border-blue-200/60'
                                : 'bg-purple-50 text-purple-600 border border-purple-200/60'
                              }`}
                          >
                            {isAlways ? <Layers size={15} /> : <GitBranch size={15} />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 text-xs">
                                <HighlightText text={wf.name} query={activeSearch} />
                              </span>
                              {stageCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  {stageCount} {stageCount === 1 ? 'stage' : 'stages'}
                                </span>
                              )}
                              {triggerLabel && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/60 text-[10px] font-bold">
                                  <Zap size={9} />
                                  {triggerLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 font-normal truncate max-w-sm mt-0.5">
                              <HighlightText
                                text={wf.description || (isAlways ? 'Sequence approval pipeline' : 'Conditional routing rules')}
                                query={activeSearch}
                              />
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Type */}
                      <td className="py-4 px-4 text-xs font-semibold text-slate-600">
                        {isAlways ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200/70">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            File-based
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200/70">
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                            Rule-based
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4 text-center">
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => onToggleActive(wf)}
                            title={wf.is_active ? 'Published: Click to move to Draft' : 'Draft: Click to Publish'}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${wf.is_active
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80'
                                : 'text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200/80'
                              }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${wf.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {wf.is_active ? 'Published' : 'Draft'}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${wf.is_active
                                ? 'text-emerald-700 bg-emerald-50 border border-emerald-200/80'
                                : 'text-slate-600 bg-slate-100 border border-slate-200/80'
                              }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${wf.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {wf.is_active ? 'Published' : 'Draft'}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-6 md:px-8 text-right">
                        <div className="inline-flex items-center gap-1 justify-end">
                          {isAdmin ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onEdit(wf)}
                                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all cursor-pointer border border-transparent hover:border-blue-200/60"
                                title="Edit Workflow"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDelete(wf.id)}
                                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer border border-transparent hover:border-rose-200/60"
                                title="Delete Workflow"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEdit(wf)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer border border-slate-200/60"
                              title="View Workflow"
                            >
                              <Eye size={13} /> View
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Table Pagination Footer */}
        {filteredWorkflows.length > 0 && (
          <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 w-full">
            <div className="text-xs font-bold text-slate-600">
              Showing {totalCount === 0 ? 0 : startIndex + 1}–{endIndex} of {totalCount} Results
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage(1)}
                disabled={currentPage <= 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white cursor-pointer transition-all"
                title="First Page"
              >
                <ChevronsLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white cursor-pointer transition-all"
                title="Previous Page"
              >
                <ChevronLeft size={14} />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === totalPages || (p >= currentPage - 2 && p <= currentPage + 2))
                .map((p, idx, arr) => {
                  const isGap = idx > 0 && p - arr[idx - 1] > 1;
                  return (
                    <React.Fragment key={p}>
                      {isGap && <span className="px-1 text-slate-400 text-xs">...</span>}
                      <button
                        type="button"
                        onClick={() => setPage(p)}
                        className={`min-w-[28px] h-7 px-2 flex items-center justify-center rounded-lg text-xs font-bold transition-all cursor-pointer ${currentPage === p
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                          }`}
                      >
                        {p}
                      </button>
                    </React.Fragment>
                  );
                })}

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white cursor-pointer transition-all"
                title="Next Page"
              >
                <ChevronRight size={14} />
              </button>
              <button
                type="button"
                onClick={() => setPage(totalPages)}
                disabled={currentPage >= totalPages}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-white cursor-pointer transition-all"
                title="Last Page"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          CREATE WORKFLOW MODAL
          ======================================================== */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 font-sans animate-fadeIn">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-scaleUp">
            {/* Navy Header */}
            <div className="bg-[#0B132B] px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white">
                  <Workflow size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold tracking-wide">Create New Workflow</h3>
                  <p className="text-xs font-normal text-slate-300">
                    Choose a name and flow model to launch the visual designer
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              {/* Name */}
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-1.5">
                  Workflow Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={modalName}
                  maxLength={WORKFLOW_NAME_MAX_LENGTH}
                  onChange={(e) => setModalName(e.target.value.slice(0, WORKFLOW_NAME_MAX_LENGTH))}
                  onBlur={() => setModalNameTouched(true)}
                  placeholder="e.g. Invoice Approval"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 outline-none transition-all ${isDuplicateModalName || showModalNameRuleError
                      ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                      : 'border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10'
                    }`}
                />
                {isDuplicateModalName && (
                  <p className="text-[11px] text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle size={12} className="shrink-0" />
                    A workflow named &quot;{modalName.trim()}&quot; already exists in this cabinet.
                  </p>
                )}
                {!isDuplicateModalName && showModalNameRuleError && (
                  <p className="text-[11px] text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle size={12} className="shrink-0" />
                    {modalNameRuleError}
                  </p>
                )}
              </div>

              {/* Description */}
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-1.5">
                  Description <span className="font-normal text-slate-400 lowercase">(optional)</span>
                </label>
                <AutoResizeTextarea
                  value={modalDesc}
                  onChange={(e) => setModalDesc(e.target.value.slice(0, WORKFLOW_DESC_MAX_LENGTH))}
                  maxLength={WORKFLOW_DESC_MAX_LENGTH}
                  minRows={1}
                  minHeight={38}
                  maxHeight={140}
                  placeholder="e.g. Route high-value vendor invoices for finance approval"
                  className={`w-full px-3.5 py-2 rounded-xl border text-xs font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 outline-none leading-relaxed break-words ${isModalDescTooLong
                      ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500'
                      : 'border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10'
                    }`}
                />
                {isModalDescTooLong && (
                  <p className="text-[11px] text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle size={12} className="shrink-0" />
                    Description cannot exceed 200 characters (currently {modalDescLength}).
                  </p>
                )}
              </div>

              {/* Execution Type Cards */}
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 block mb-2">
                  Workflow Model
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setModalType('file')}
                    className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${modalType === 'file'
                        ? 'border-blue-600 bg-blue-50/50 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${modalType === 'file' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'}`}>
                          <Layers size={15} />
                        </span>
                        <span className="text-xs font-semibold text-slate-900 leading-tight">File-based</span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-all ${modalType === 'file'
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                          }`}
                      >
                        {modalType === 'file' && <Check size={11} strokeWidth={3} />}
                      </span>
                    </div>
                    <p className="text-[11px] font-normal text-slate-500 leading-relaxed">
                      Triggers on every file event (Upload, QC Completed, ERP Push, or Move to Trash).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalType('rule')}
                    className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${modalType === 'rule'
                        ? 'border-purple-600 bg-purple-50/50 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${modalType === 'rule' ? 'bg-purple-600 text-white' : 'bg-purple-50 text-purple-600'}`}>
                          <GitBranch size={15} />
                        </span>
                        <span className="text-xs font-semibold text-slate-900 leading-tight">Rule-based</span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-all ${modalType === 'rule'
                            ? 'bg-purple-600 border-purple-600 text-white'
                            : 'border-slate-300 bg-white'
                          }`}
                      >
                        {modalType === 'rule' && <Check size={11} strokeWidth={3} />}
                      </span>
                    </div>
                    <p className="text-[11px] font-normal text-slate-500 leading-relaxed">
                      Routes documents dynamically using extracted field rules (e.g., Total Amount &gt; 10,000).
                    </p>
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCreate}
                disabled={!modalName.trim() || isModalDescTooLong || isDuplicateModalName}
                className="px-5 py-2 rounded-xl bg-[#0B132B] hover:bg-[#15234d] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Continue to Designer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          BULK DELETE CONFIRMATION MODAL
          ======================================================== */}
      {bulkConfirmOpen && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-scaleUp">
            <div className="bg-[#0B132B] px-5 py-3.5 flex items-center justify-between text-white">
              <div className="flex items-center gap-2.5">
                <AlertTriangle size={18} className="text-rose-400" />
                <h3 className="text-sm font-black tracking-wide">
                  Delete {selectedIds.length} Workflow{selectedIds.length === 1 ? '' : 's'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !bulkDeleting && setBulkConfirmOpen(false)}
                className="p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                disabled={bulkDeleting}
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs leading-relaxed text-slate-600">
                Are you sure you want to permanently delete <strong>{selectedIds.length}</strong> selected workflow{selectedIds.length === 1 ? '' : 's'}? Any active runs linked to these workflows will be stopped. This action cannot be undone.
              </p>

              <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200/70">
                {selectedWorkflowObjects.slice(0, 6).map((wf) => (
                  <div key={wf.id} className="px-3 py-2 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-800 truncate">{wf.name}</span>
                    <span className="text-slate-400 font-semibold shrink-0 ml-2">
                      {wf.cabinet_name || 'Cabinet'}
                    </span>
                  </div>
                ))}
                {selectedWorkflowObjects.length > 6 && (
                  <div className="px-3 py-1.5 text-[11px] font-bold text-slate-500 text-center">
                    +{selectedWorkflowObjects.length - 6} more selected
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBulkConfirmOpen(false)}
                disabled={bulkDeleting}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                disabled={bulkDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-60"
              >
                {bulkDeleting ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    Delete Selected ({selectedIds.length})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
