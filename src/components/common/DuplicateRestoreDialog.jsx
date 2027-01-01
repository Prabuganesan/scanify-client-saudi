import { AlertTriangle, Info, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

const DuplicateRestoreDialog = ({
    open,
    onClose,
    documentName,
    cabinetName,
    existingDocumentId,
    activeWorkspace,
    activeCabinet
}) => {
    const navigate = useNavigate();

    if (!open) return null;

    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                    <motion.button
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        type="button"
                        aria-label="Close dialog"
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm cursor-default"
                        onClick={onClose}
                    />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-black/40 overflow-hidden flex flex-col max-h-[90vh]"
                    >
                        {/* Header */}
                        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-amber-50 rounded-xl text-amber-500">
                                    <AlertTriangle size={24} strokeWidth={2.5} />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-slate-800">Duplicate Document Found</h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-full border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-800 shrink-0"
                                aria-label="Dismiss dialog"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="px-6 py-6 overflow-y-auto">
                            <p className="text-[15px] leading-relaxed text-slate-700 font-medium mb-6">
                                This document cannot be restored because an identical document already exists in the destination cabinet. <br />
                                The existing document has been retained to prevent duplicate records.
                            </p>

                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-3">
                                
                                {/* Document Info */}
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">Document</p>
                                    <p className="text-sm font-bold text-slate-800 break-all">{documentName || 'Unknown Document'}</p>
                                </div>

                                {cabinetName && (
                                    <div className="pt-3 border-t border-slate-200/60 mt-1">
                                        <div>
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Cabinet</p>
                                            <p className="text-xs font-semibold text-slate-700 mt-0.5">{cabinetName}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                            {existingDocumentId && activeWorkspace && activeCabinet && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        navigate(`/documents/${existingDocumentId}`);
                                    }}
                                    className="px-4 py-2 text-sm font-bold text-blue-600 bg-white border border-blue-200 rounded-xl hover:bg-blue-50 transition-colors"
                                >
                                    View Existing Document
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700 shadow-sm"
                            >
                                OK
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default DuplicateRestoreDialog;
