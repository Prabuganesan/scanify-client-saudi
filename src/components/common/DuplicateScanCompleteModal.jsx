import { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const DuplicateScanCompleteModal = ({ open, onClose, scanned = 0, matches = 0, onViewDuplicates }) => {
    // Handle ESC to close
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && open) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                    {/* Backdrop */}
                    <motion.button
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        type="button"
                        aria-label="Close dialog"
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm cursor-default"
                        onClick={onClose}
                    />
                    
                    {/* Modal Content */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2 }}
                        className="relative z-10 w-full max-w-sm rounded-[16px] border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col"
                    >
                        <div className="p-6 text-center">
                            {/* Success Icon */}
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 mb-4">
                                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                            </div>
                            
                            {/* Header */}
                            <h3 className="text-xl font-bold text-slate-900 mb-2">Duplicate Scan Completed</h3>
                            <p className="text-sm text-slate-500 mb-6">
                                The duplicate scan has finished successfully.
                            </p>
                            
                            {/* Stats Body */}
                            <div className="bg-slate-50 rounded-xl p-4 text-left space-y-2 mb-6 border border-slate-100">
                                <div className="flex justify-between items-center">
                                    <span className="text-sm font-semibold text-slate-600">Documents Scanned</span>
                                    <span className="text-sm font-bold text-violet-600">{scanned}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-sm font-semibold text-slate-600">Duplicate Matches Found</span>
                                    <span className="text-sm font-bold text-violet-600">{matches}</span>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-3 w-full">
                                <button
                                    onClick={onClose}
                                    className="flex-1 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition-colors"
                                >
                                    Close
                                </button>
                                <button
                                    onClick={() => {
                                        onClose();
                                        if (onViewDuplicates) onViewDuplicates();
                                    }}
                                    className="flex-1 rounded-xl px-4 py-2.5 text-sm font-bold text-white bg-violet-600 hover:bg-violet-700 transition-colors shadow-sm"
                                >
                                    View Duplicates
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default DuplicateScanCompleteModal;
