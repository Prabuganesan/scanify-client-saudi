import { AlertTriangle, Info, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

const DuplicateDocumentDialog = ({
    open,
    onClose,
    duplicates = [],
    activeWorkspace,
    activeCabinet
}) => {
    const navigate = useNavigate();

    if (!open || duplicates.length === 0) return null;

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
                                    <div>
                                    <h3 className="text-xl font-black text-slate-800">File Hash Duplicate Detected</h3>
                                    <p className="text-xs text-slate-500 font-medium mt-0.5">Upload Hash Key (SHA-256) Verification</p>
                                </div>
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
                                This exact file has already been uploaded with an identical Hash Key (SHA-256) to this cabinet. <br />
                                To prevent duplicate binary uploads, the upload has been skipped automatically.
                            </p>

                            <div className="space-y-4">
                                {duplicates.map((doc, idx) => (
                                    <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-3">
                                        
                                        {/* Document Info */}
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">Document</p>
                                            <p className="text-sm font-bold text-slate-800 break-all">{doc.fileName}</p>
                                        </div>

                                        {/* Optional details if provided by backend */}
                                        {(doc.existingDocumentId || doc.uploadDate || doc.cabinetName) && (
                                            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200/60 mt-1">
                                                {doc.existingDocumentId && (
                                                    <div>
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Existing ID</p>
                                                        <p className="text-xs font-semibold text-slate-700 font-mono mt-0.5">{doc.existingDocumentId}</p>
                                                    </div>
                                                )}
                                                {doc.cabinetName && (
                                                    <div>
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Cabinet</p>
                                                        <p className="text-xs font-semibold text-slate-700 mt-0.5">{doc.cabinetName}</p>
                                                    </div>
                                                )}
                                                {doc.uploadDate && (
                                                    <div className="col-span-2">
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Uploaded On</p>
                                                        <p className="text-xs font-semibold text-slate-700 mt-0.5">
                                                            {new Date(doc.uploadDate).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Actions */}
                                        {doc.existingDocumentId && activeWorkspace && activeCabinet && (
                                            <div className="mt-2 flex justify-end">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onClose();
                                                        navigate(`/documents/${doc.existingDocumentId}`);
                                                    }}
                                                    className="px-4 py-2 text-xs font-bold text-blue-600 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors"
                                                >
                                                    View Existing Document
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-4">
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

export default DuplicateDocumentDialog;
