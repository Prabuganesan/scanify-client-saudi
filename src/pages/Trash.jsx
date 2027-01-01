import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, ChevronDown, ChevronRight, FileText, Folder, FolderTree, RefreshCw, RotateCcw, Search, Trash2, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import APIbridge from '../services/APIbridge';
import ConfirmDialog from '../components/common/ConfirmDialog';
import DuplicateRestoreDialog from '../components/common/DuplicateRestoreDialog';

const formatBytes = (bytes, decimals = 2) => {
    if (!+bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
};

const HeaderCheckbox = ({ checked, indeterminate, onChange, title }) => {
    const ref = useRef(null);
    useEffect(() => {
        if (ref.current) {
            ref.current.indeterminate = indeterminate;
        }
    }, [indeterminate]);

    return (
        <input
            type="checkbox"
            ref={ref}
            checked={checked}
            onChange={onChange}
            title={title}
            className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-slate-300 cursor-pointer accent-primary-600"
        />
    );
};

// ─── Custom Dropdown (matching Image 2 & EmailProcessor UI) ─────────────────
const CustomDropdown = ({ options, value, onChange, placeholder = 'Select Folder' }) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const selectedOption = options.find(opt => String(opt.value) === String(value)) || options[0];

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center justify-between min-w-[190px] h-10 px-4 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 shadow-sm transition-all cursor-pointer"
            >
                <div className="flex items-center gap-2 truncate mr-2">
                    <Folder size={16} className="text-amber-500 shrink-0" />
                    <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
                </div>
                <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {isOpen && (
                <div className="absolute top-full left-0 mt-1.5 w-full min-w-[210px] max-w-[280px] bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="max-h-[240px] overflow-y-auto p-1 space-y-0.5">
                        {options.map(opt => {
                            const isSelected = String(value) === String(opt.value);
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                        onChange(opt.value);
                                        setIsOpen(false);
                                    }}
                                    className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between cursor-pointer ${
                                        isSelected ? 'bg-primary-50 text-primary-700 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                                    }`}
                                >
                                    <div className="flex items-center gap-2 truncate mr-2">
                                        <Folder size={14} className={isSelected ? 'text-primary-600 shrink-0' : 'text-amber-500 shrink-0'} />
                                        <span className="truncate">{opt.label}</span>
                                    </div>
                                    {isSelected && <Check size={14} className="text-primary-600 flex-shrink-0 ml-1.5" />}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

const Trash = () => {
    const { activeWorkspace, activeCabinet, workspaces, cabinets } = useApp();
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [selectedFolder, setSelectedFolder] = useState('');
    const [busyId, setBusyId] = useState(null);
    const [deleteConfirmRow, setDeleteConfirmRow] = useState(null);
    const [deleteAllConfirm, setDeleteAllConfirm] = useState(false);
    const [deletingAll, setDeletingAll] = useState(false);
    const [restoreAllConfirm, setRestoreAllConfirm] = useState(false);
    const [restoringAll, setRestoringAll] = useState(false);
    const [deleteSelectedConfirm, setDeleteSelectedConfirm] = useState(false);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [selectedIds, setSelectedIds] = useState([]);
    const [duplicateError, setDuplicateError] = useState(null);
    
    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 20;

    // Refresh animation state (smooth rotating circle animation on click)
    const [refreshRotation, setRefreshRotation] = useState(0);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const [toast, setToast] = useState(null);
    const showToast = (msg, type = 'success') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 4000);
    };

    const loadTrash = useCallback(async () => {
        setLoading(true);
        try {
            const list = await APIbridge.callMethod('dashboard.getTrashedDocuments', {
                workspace: activeWorkspace || null,
                cabinet: activeCabinet || null,
                limit: 500,
            });
            setRows(Array.isArray(list) ? list : []);
        } catch (e) {
            console.error('Failed to fetch trash', e);
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, [activeWorkspace, activeCabinet]);

    useEffect(() => {
        loadTrash();
    }, [loadTrash]);

    // Handle smooth rotating circle animation on refresh
    const handleRefresh = async () => {
        setRefreshRotation(prev => prev + 360);
        setIsRefreshing(true);
        try {
            await Promise.all([
                loadTrash(),
                new Promise(resolve => setTimeout(resolve, 750)) // guarantee smooth 360deg rotation completes
            ]);
        } finally {
            setIsRefreshing(false);
        }
    };

    // Available folder/cabinet options from trashed items
    const folderOptions = useMemo(() => {
        const counts = {};
        rows.forEach(r => {
            const cabKey = r.cabinet || 'uncategorized';
            counts[cabKey] = (counts[cabKey] || 0) + 1;
        });

        const list = [
            { value: '', label: `All Folders (${rows.length})` }
        ];

        Object.keys(counts).forEach(cabKey => {
            const foundCab = cabinets?.find(c => String(c.name) === String(cabKey) || String(c.id) === String(cabKey));
            const rowWithName = rows.find(r => String(r.cabinet || 'uncategorized') === String(cabKey));
            const name = foundCab?.cabinet_name || foundCab?.name || rowWithName?.cabinet_name || (cabKey === 'uncategorized' ? 'Uncategorized' : cabKey);
            const suffix = rowWithName?.is_cabinet_deleted ? ' [Deleted]' : '';
            list.push({
                value: cabKey,
                label: `${name}${suffix} (${counts[cabKey]})`
            });
        });

        return list;
    }, [rows, cabinets]);

    // Single Document Restore
    const restoreDoc = async (name) => {
        setBusyId(name);
        try {
            await APIbridge.callMethod('dashboard.restoreDocumentFromTrash', { name });
            await loadTrash();
            setSelectedIds(prev => prev.filter(id => id !== name));
            showToast('Document restored successfully.', 'success');
        } catch (e) {
            console.error('Restore failed', e);
            if (e?.response?.status === 409) {
                const data = e.response.data || {};
                if (data.error === 'DUPLICATE_DOCUMENT') {
                    setDuplicateError({
                        documentName: data.documentName,
                        cabinetName: cabinets?.find(c => c.name === data.cabinetId)?.cabinet_name || data.cabinetId,
                        existingDocumentId: data.existingDocumentId,
                        cabinetId: data.cabinetId
                    });
                    return;
                }
            }
            if (e?.response?.data?.error === 'CABINET_DELETED') {
                showToast(e.response.data.message || 'Cannot restore document because its parent cabinet has been deleted.', 'error');
                return;
            }
            showToast('Failed to restore document.', 'error');
        } finally {
            setBusyId(null);
        }
    };

    // Single Document Delete Forever
    const deleteForever = async (row) => {
        setBusyId(row.name);
        try {
            await APIbridge.callMethod('dashboard.deleteDocumentPermanently', { name: row.name });
            await loadTrash();
            setSelectedIds(prev => prev.filter(id => id !== row.name));
            showToast('Document permanently deleted.', 'success');
        } catch (e) {
            console.error('Permanent delete failed', e);
            showToast('Failed to permanently delete document.', 'error');
        } finally {
            setBusyId(null);
        }
    };

    // Restore All Trash
    const restoreAllTrash = async () => {
        setRestoringAll(true);
        try {
            const res = await APIbridge.callMethod('dashboard.restoreAllTrash');
            await loadTrash();
            setSelectedIds([]);
            if (res?.skippedCount > 0 || res?.skippedDeletedCabinetCount > 0) {
                const parts = [];
                if (res?.skippedCount > 0) parts.push(`${res.skippedCount} duplicate(s)`);
                if (res?.skippedDeletedCabinetCount > 0) parts.push(`${res.skippedDeletedCabinetCount} with deleted cabinet`);
                showToast(`✓ Restored ${res.restoredCount} document(s). (Skipped: ${parts.join(', ')})`, 'success');
            } else {
                showToast(`✓ Successfully restored all ${res?.restoredCount ?? rows.length} documents from trash.`, 'success');
            }
        } catch (e) {
            console.error('Restore all trash failed, trying fallback', e);
            try {
                let successCount = 0;
                let skipCount = 0;
                for (const row of rows) {
                    try {
                        await APIbridge.callMethod('dashboard.restoreDocumentFromTrash', { name: row.name });
                        successCount++;
                    } catch (err) {
                        if (err?.response?.status === 409) skipCount++;
                    }
                }
                await loadTrash();
                setSelectedIds([]);
                showToast(`✓ Restored ${successCount} document(s)${skipCount > 0 ? ` (${skipCount} duplicates skipped)` : ''}.`, 'success');
            } catch (fallbackErr) {
                showToast('Failed to restore all trash documents.', 'error');
            }
        } finally {
            setRestoringAll(false);
            setRestoreAllConfirm(false);
        }
    };

    // Delete All Trash
    const deleteAllTrash = async () => {
        setDeletingAll(true);
        try {
            await APIbridge.callMethod('dashboard.deleteAllTrash');
            await loadTrash();
            setSelectedIds([]);
            showToast('✓ All trash documents have been permanently deleted.', 'success');
        } catch (e) {
            console.error('Delete all trash failed', e);
            showToast('Failed to delete all trash documents.', 'error');
        } finally {
            setDeletingAll(false);
            setDeleteAllConfirm(false);
        }
    };

    const restorableSelectedIds = useMemo(() => {
        const rowMap = new Map(rows.map(r => [r.name, r]));
        return selectedIds.filter(id => !rowMap.get(id)?.is_cabinet_deleted);
    }, [selectedIds, rows]);

    const hasRestorableRows = useMemo(() => rows.some(r => !r.is_cabinet_deleted), [rows]);

    // Bulk Restore Selected
    const restoreSelected = async () => {
        if (restorableSelectedIds.length === 0) {
            showToast('Selected documents belong to deleted cabinets and cannot be restored.', 'error');
            return;
        }
        setBulkBusy(true);
        try {
            const res = await APIbridge.callMethod('dashboard.bulkRestoreTrash', { ids: restorableSelectedIds });
            await loadTrash();
            const count = restorableSelectedIds.length;
            setSelectedIds([]);
            if (res?.skippedCount > 0 || res?.skippedDeletedCabinetCount > 0) {
                const parts = [];
                if (res?.skippedCount > 0) parts.push(`${res.skippedCount} duplicate(s)`);
                if (res?.skippedDeletedCabinetCount > 0) parts.push(`${res.skippedDeletedCabinetCount} with deleted cabinet`);
                showToast(`✓ Restored ${res.restoredCount} document(s). (Skipped: ${parts.join(', ')})`, 'success');
            } else {
                showToast(`✓ Restored ${res?.restoredCount ?? count} document(s) successfully.`, 'success');
            }
        } catch (e) {
            console.error('Bulk restore failed, trying fallback', e);
            try {
                let successCount = 0;
                let skipCount = 0;
                for (const id of selectedIds) {
                    try {
                        await APIbridge.callMethod('dashboard.restoreDocumentFromTrash', { name: id });
                        successCount++;
                    } catch (err) {
                        if (err?.response?.status === 409) skipCount++;
                    }
                }
                await loadTrash();
                setSelectedIds([]);
                showToast(`✓ Restored ${successCount} document(s)${skipCount > 0 ? ` (${skipCount} duplicates skipped)` : ''}.`, 'success');
            } catch (fallbackErr) {
                showToast('Failed to restore selected documents.', 'error');
            }
        } finally {
            setBulkBusy(false);
        }
    };

    // Bulk Delete Selected
    const deleteSelected = async () => {
        if (selectedIds.length === 0) return;
        setBulkBusy(true);
        try {
            await APIbridge.callMethod('dashboard.bulkDeleteTrash', { ids: selectedIds });
            await loadTrash();
            const count = selectedIds.length;
            setSelectedIds([]);
            showToast(`✓ Permanently deleted ${count} selected document(s).`, 'success');
        } catch (e) {
            console.error('Bulk delete failed, trying fallback', e);
            try {
                for (const id of selectedIds) {
                    await APIbridge.callMethod('dashboard.deleteDocumentPermanently', { name: id });
                }
                await loadTrash();
                const count = selectedIds.length;
                setSelectedIds([]);
                showToast(`✓ Permanently deleted ${count} selected document(s).`, 'success');
            } catch (fallbackErr) {
                showToast('Failed to permanently delete selected documents.', 'error');
            }
        } finally {
            setBulkBusy(false);
            setDeleteSelectedConfirm(false);
        }
    };

    // Filter by query and folder/cabinet
    const filtered = useMemo(() => {
        let list = rows;
        if (selectedFolder) {
            list = list.filter(r => String(r.cabinet || 'uncategorized') === String(selectedFolder));
        }
        const q = query.trim().toLowerCase();
        if (q) {
            list = list.filter((r) =>
                String(r.document_name || '').toLowerCase().includes(q) ||
                String(r.name || '').toLowerCase().includes(q) ||
                String(r.cabinet || '').toLowerCase().includes(q)
            );
        }
        return list;
    }, [rows, query, selectedFolder]);

    // Reset pagination when search query or folder filter changes
    useEffect(() => {
        setCurrentPage(1);
    }, [query, selectedFolder]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    const paginatedRows = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filtered.slice(start, start + pageSize);
    }, [filtered, currentPage, pageSize]);

    // Checkbox selection helpers
    const isAllCurrentPageSelected = paginatedRows.length > 0 && paginatedRows.every(r => selectedIds.includes(r.name));
    const isSomeCurrentPageSelected = paginatedRows.some(r => selectedIds.includes(r.name)) && !isAllCurrentPageSelected;

    const toggleSelect = (id) => {
        setSelectedIds(prev => 
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const toggleSelectAllCurrentPage = () => {
        if (isAllCurrentPageSelected) {
            const pageIds = new Set(paginatedRows.map(r => r.name));
            setSelectedIds(prev => prev.filter(id => !pageIds.has(id)));
        } else {
            const newSelected = new Set([...selectedIds, ...paginatedRows.map(r => r.name)]);
            setSelectedIds(Array.from(newSelected));
        }
    };

    const selectAllFiltered = () => {
        setSelectedIds(filtered.map(r => r.name));
    };

    const clearSelection = () => {
        setSelectedIds([]);
    };

    return (
        <div className="space-y-6 w-full">
            {/* Delete single confirm */}
            <ConfirmDialog
                open={!!deleteConfirmRow}
                title="Delete document forever?"
                message={deleteConfirmRow ? `Permanently delete "${deleteConfirmRow.document_name || deleteConfirmRow.name}" and all dependent records? This cannot be undone.` : ''}
                confirmLabel="Delete Forever"
                cancelLabel="Cancel"
                tone="rose"
                onCancel={() => setDeleteConfirmRow(null)}
                onConfirm={async () => {
                    const row = deleteConfirmRow;
                    if (!row) return;
                    setDeleteConfirmRow(null);
                    await deleteForever(row);
                }}
            />

            {/* Empty Trash confirm */}
            <ConfirmDialog
                open={deleteAllConfirm}
                title="Empty Trash"
                message="Are you sure you want to permanently delete ALL documents in the trash? This action cannot be undone."
                confirmLabel="Empty Trash"
                cancelLabel="Cancel"
                tone="rose"
                onCancel={() => setDeleteAllConfirm(false)}
                onConfirm={deleteAllTrash}
            />

            {/* Restore All confirm */}
            <ConfirmDialog
                open={restoreAllConfirm}
                title="Restore All Documents"
                message="Are you sure you want to restore all documents from trash? Any documents with duplicates in active cabinets will be safely skipped."
                confirmLabel="Restore All"
                cancelLabel="Cancel"
                tone="navy"
                onCancel={() => setRestoreAllConfirm(false)}
                onConfirm={restoreAllTrash}
            />

            {/* Delete Selected confirm */}
            <ConfirmDialog
                open={deleteSelectedConfirm}
                title="Delete Selected Documents?"
                message={`Permanently delete ${selectedIds.length} selected document(s) and all dependent records? This cannot be undone.`}
                confirmLabel="Delete Forever"
                cancelLabel="Cancel"
                tone="rose"
                onCancel={() => setDeleteSelectedConfirm(false)}
                onConfirm={deleteSelected}
            />

            {/* Duplicate restore conflict modal */}
            <DuplicateRestoreDialog
                open={!!duplicateError}
                onClose={() => setDuplicateError(null)}
                documentName={duplicateError?.documentName}
                cabinetName={duplicateError?.cabinetName}
                existingDocumentId={duplicateError?.existingDocumentId}
                activeWorkspace={activeWorkspace}
                activeCabinet={duplicateError?.cabinetId || activeCabinet}
            />

            {/* Top Header Bar */}
            <div>
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">Trash</h1>
                        <p className="text-base font-medium text-slate-500 mt-1">
                            {rows.length} document{rows.length === 1 ? '' : 's'} in trash
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* Restore All Button */}
                        <button
                            type="button"
                            onClick={() => setRestoreAllConfirm(true)}
                            disabled={restoringAll || deletingAll || bulkBusy || !hasRestorableRows}
                            className="px-3.5 py-2 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl transition-all flex items-center gap-2 text-sm font-bold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:scale-95"
                            title={!hasRestorableRows ? "No restorable documents available in Trash." : "Restore All Trash"}
                        >
                            {restoringAll ? <RefreshCw size={16} className="animate-spin" /> : <RotateCcw size={16} />}
                            Restore All
                        </button>

                        {/* Delete All Trash Button */}
                        <button
                            type="button"
                            onClick={() => setDeleteAllConfirm(true)}
                            disabled={deletingAll || restoringAll || bulkBusy || rows.length === 0}
                            className="px-3.5 py-2 bg-rose-600 text-white hover:bg-rose-700 rounded-xl transition-all flex items-center gap-2 text-sm font-bold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:scale-95"
                            title={rows.length === 0 ? "No documents available in Trash." : "Delete All Trash"}
                        >
                            {deletingAll ? <RefreshCw size={16} className="animate-spin" /> : <Trash2 size={16} />}
                            Delete All Trash
                        </button>

                        {/* Refresh Button with 360-degree rotating circle animation */}
                        <button
                            type="button"
                            onClick={handleRefresh}
                            disabled={isRefreshing}
                            className="p-2 text-slate-500 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-all cursor-pointer active:scale-95 disabled:opacity-60"
                            title="Refresh"
                        >
                            <RefreshCw
                                size={20}
                                style={{
                                    transform: `rotate(${refreshRotation}deg)`,
                                    transition: 'transform 0.75s cubic-bezier(0.4, 0, 0.2, 1)'
                                }}
                                className={`shrink-0 ${loading && !isRefreshing ? 'animate-spin' : ''}`}
                            />
                        </button>

                        {/* Folder / Cabinet Custom Dropdown (matching Image 2) */}
                        <CustomDropdown
                            options={folderOptions}
                            value={selectedFolder}
                            onChange={setSelectedFolder}
                            placeholder="All Folders"
                        />

                        {/* Search input */}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                            <input
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search trashed docs..."
                                className="bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-primary-500/20 w-56 lg:w-64"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Selection Action Bar (shows when documents are selected) */}
            {selectedIds.length > 0 && (
                <div className="bg-primary-50/90 border border-primary-200/80 rounded-2xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs animate-in fade-in duration-150">
                    <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-primary-900">
                            {selectedIds.length} document{selectedIds.length > 1 ? 's' : ''} selected
                        </span>
                        {filtered.length > paginatedRows.length && selectedIds.length < filtered.length && (
                            <button
                                type="button"
                                onClick={selectAllFiltered}
                                className="text-xs font-semibold text-primary-700 hover:text-primary-900 underline cursor-pointer"
                            >
                                Select all {filtered.length} trashed documents
                            </button>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={restoreSelected}
                            disabled={bulkBusy || restorableSelectedIds.length === 0}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                            title={restorableSelectedIds.length === 0 ? "Selected documents belong to deleted cabinets and cannot be restored." : "Restore selected documents"}
                        >
                            {bulkBusy ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                            Restore Selected ({restorableSelectedIds.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setDeleteSelectedConfirm(true)}
                            disabled={bulkBusy}
                            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 active:scale-95"
                        >
                            <Trash2 size={14} />
                            Delete Forever ({selectedIds.length})
                        </button>
                        <button
                            type="button"
                            onClick={clearSelection}
                            className="px-2.5 py-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                            title="Clear selection"
                        >
                            <X size={14} />
                            Clear
                        </button>
                    </div>
                </div>
            )}

            {/* Document Table Card */}
            <div className="card p-0 overflow-hidden border-none shadow-xl shadow-slate-200/50 glass">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-slate-50/50 border-b border-slate-100">
                            <th className="w-12 px-4 py-4 text-center">
                                <HeaderCheckbox
                                    checked={isAllCurrentPageSelected}
                                    indeterminate={isSomeCurrentPageSelected}
                                    onChange={toggleSelectAllCurrentPage}
                                    title="Select all on this page"
                                />
                            </th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Document</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Folder / Cabinet</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Size</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Trashed At</th>
                            <th className="px-6 py-4 text-right pr-8 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {loading && rows.length === 0 ? (
                            <tr><td colSpan={6} className="text-center py-20 text-slate-400 font-medium">Loading trash...</td></tr>
                        ) : filtered.length === 0 ? (
                            <tr><td colSpan={6} className="text-center py-20 text-slate-400 font-medium">Trash is empty.</td></tr>
                        ) : paginatedRows.map((row) => {
                            const isSelected = selectedIds.includes(row.name);
                            const cabName = cabinets?.find(c => String(c.name) === String(row.cabinet) || String(c.id) === String(row.cabinet))?.cabinet_name || row.cabinet_name || row.cabinet || '-';

                            return (
                                <tr
                                    key={row.name}
                                    className={`transition-colors group ${isSelected ? 'bg-primary-50/50 hover:bg-primary-50/70' : 'hover:bg-primary-50/30'}`}
                                >
                                    <td className="w-12 px-4 py-5 text-center">
                                        <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => toggleSelect(row.name)}
                                            className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-slate-300 cursor-pointer accent-primary-600"
                                            aria-label={`Select ${row.document_name || row.name}`}
                                        />
                                    </td>
                                    <td className="px-6 py-5">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2.5 bg-slate-100 text-slate-500 rounded-xl shrink-0">
                                                <FileText size={20} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="text-sm font-bold text-slate-800 truncate max-w-md" title={row.document_name || row.name}>
                                                    {row.document_name || row.name}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 text-sm text-slate-600">
                                        <div className="flex items-center gap-1.5">
                                            <Folder size={14} className={row.is_cabinet_deleted ? "text-rose-400 shrink-0" : "text-amber-500 shrink-0"} />
                                            <span className="font-medium text-slate-700">{cabName}</span>
                                            {row.is_cabinet_deleted && (
                                                <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-rose-50 text-rose-600 border border-rose-200 rounded-md">
                                                    Cabinet Deleted
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 text-sm text-slate-600 font-mono">{formatBytes(row.file_size || 0)}</td>
                                    <td className="px-6 py-5 text-sm text-slate-600">{row.trashed_at ? new Date(row.trashed_at).toLocaleString() : '-'}</td>
                                    <td className="px-6 py-5 text-right pr-8">
                                        <div className="flex justify-end gap-2">
                                            {!row.is_cabinet_deleted && (
                                                <button
                                                    type="button"
                                                    onClick={() => restoreDoc(row.name)}
                                                    disabled={busyId === row.name || bulkBusy}
                                                    className="px-3 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                                                    title="Restore document"
                                                >
                                                    {busyId === row.name ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                                                    Restore
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setDeleteConfirmRow(row)}
                                                disabled={busyId === row.name || bulkBusy}
                                                className="px-3 py-2 text-rose-700 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                                                title="Permanently delete"
                                            >
                                                <Trash2 size={14} />
                                                Delete Forever
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {/* Bottom Pagination Footer Bar matching Image 2 */}
                <div className="p-3 border-t border-slate-200 flex items-center justify-between bg-slate-50 text-xs font-bold text-slate-500 flex-shrink-0 rounded-b-2xl">
                    <div className="pl-2">
                        {filtered.length > pageSize ? (
                            `Showing ${(currentPage - 1) * pageSize + 1} to ${Math.min(currentPage * pageSize, filtered.length)} of ${filtered.length} records`
                        ) : (
                            `Showing ${filtered.length} records`
                        )}
                    </div>
                    {totalPages > 1 && (
                        <div className="flex items-center gap-1 pr-2">
                            <button
                                type="button"
                                disabled={currentPage <= 1}
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer text-slate-700 font-bold"
                            >
                                Prev
                            </button>
                            <span className="px-3 text-slate-600 font-bold">
                                Page {currentPage} of {totalPages}
                            </span>
                            <button
                                type="button"
                                disabled={currentPage >= totalPages}
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                className="px-3 py-1.5 border border-slate-200 bg-white rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer text-slate-700 font-bold"
                            >
                                Next
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {toast && (
                <div
                    className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl text-sm font-bold ${toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'}`}
                >
                    {toast.type === 'error' ? <XCircle size={16} /> : <CheckCircle2 size={16} />}
                    {toast.msg}
                </div>
            )}
        </div>
    );
};

export default Trash;
