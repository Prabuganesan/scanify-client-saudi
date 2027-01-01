import { motion } from 'framer-motion';
import { Sparkles, X, Lock } from 'lucide-react';

export default function ProFeatureModal({ isOpen, onClose, featureName }) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                onClick={onClose}
            />
            
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 cursor-default"
            >
                {/* Subtle Header Gradient */}
                <div className="absolute top-0 left-0 right-0 h-28 bg-gradient-to-br from-amber-400/15 via-indigo-500/10 to-purple-500/15" />
                
                <button 
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors z-50 cursor-pointer"
                >
                    <X size={18} />
                </button>

                <div className="p-8 text-center relative z-10">
                    <div className="w-16 h-16 bg-amber-50 border border-amber-200 rounded-2xl mx-auto flex items-center justify-center shadow-xs mb-5">
                        <Sparkles size={28} className="text-amber-600" />
                    </div>
                    
                    <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 mb-3">
                        <Lock size={10} /> Pro Feature
                    </span>
                    
                    <h2 className="text-xl font-bold text-slate-800 mb-2">
                        {featureName}
                    </h2>
                    
                    <p className="text-xs text-slate-500 leading-relaxed mb-6 max-w-xs mx-auto">
                        This module is an enterprise-tier capability. Please contact your system administrator or account representative to enable this feature for your organization.
                    </p>
                    
                    <button 
                        onClick={onClose}
                        className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer"
                    >
                        Got It
                    </button>
                </div>
            </motion.div>
        </div>
    );
}
