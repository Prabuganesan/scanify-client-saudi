import { motion } from 'framer-motion';
import { Settings } from 'lucide-react';

const Configuration = () => {
    return (
        <div className="w-full">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white/50 backdrop-blur-xl border border-white rounded-3xl p-12 shadow-sm flex flex-col items-center justify-center min-h-[500px] border-slate-200"
            >
                <div className="w-20 h-20 rounded-2xl bg-primary-50 flex items-center justify-center text-primary-600 mb-6 border border-primary-100 shadow-sm">
                    <Settings size={40} />
                </div>
                <h1 className="text-3xl font-bold text-slate-900 mb-2">Configuration</h1>
                <p className="text-slate-500 max-w-md text-center">
                    Manage global application settings, AI model parameters, and default document processing behaviors.
                </p>
                <div className="mt-8 flex gap-4">
                    <div className="px-4 py-2 bg-slate-100 rounded-full text-[10px] font-black text-slate-400 uppercase tracking-widest">Admin Control</div>
                    <div className="px-4 py-2 bg-primary-100 rounded-full text-[10px] font-black text-primary-600 uppercase tracking-widest">In Development</div>
                </div>
            </motion.div>
        </div>
    );
};

export default Configuration;
