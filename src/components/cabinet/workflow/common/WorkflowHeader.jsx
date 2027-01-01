import { ChevronRight, ArrowLeft, GitBranch, X } from 'lucide-react';
import { ProgressHeader } from './shared';

export default function WorkflowHeader({ cabinetName, isEditing, viewState, onClose }) {
  return (
    <div className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs flex flex-col w-full">
      {/* Primary Header Row */}
      <div className="px-6 py-4 flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          {/* Breadcrumbs */}
          <div className="flex items-center gap-2 text-xs text-slate-505 font-semibold tracking-wide">
            <span className="hover:text-primary-605 cursor-pointer transition-colors font-medium" onClick={onClose}>Documents</span>
            <ChevronRight size={12} className="text-slate-400" />
            <span className="text-slate-505 font-semibold">{cabinetName}</span>
            <ChevronRight size={12} className="text-slate-400" />
            <span className="text-slate-900 font-black">Workflow Designer</span>
          </div>
          
          <div className="flex items-center gap-3 mt-1.5">
            <button 
              onClick={onClose} 
              className="p-1.5 rounded-lg border border-slate-200 text-slate-655 hover:text-slate-900 hover:bg-slate-50 transition-all flex items-center justify-center shadow-xs"
              title="Back to Documents"
            >
              <ArrowLeft size={16} />
            </button>
            <h1 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <GitBranch className="text-primary-850" size={20} />
              Workflow Designer
            </h1>
          </div>
        </div>
        
        <button 
          type="button" 
          onClick={onClose}
          className="p-2 rounded-xl text-slate-455 hover:text-slate-700 hover:bg-slate-50 transition-all border border-transparent hover:border-slate-200"
          title="Close Editor"
        >
          <X size={18} />
        </button>
      </div>

      {/* Setup stages timeline */}
      {isEditing && <ProgressHeader viewState={viewState} />}
    </div>
  );
}
