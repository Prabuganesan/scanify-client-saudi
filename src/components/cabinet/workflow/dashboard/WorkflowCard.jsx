import { ArrowDown, ArrowUp, ClipboardCheck, Copy, Edit2, Trash2 } from 'lucide-react';
import { StatusBadge } from '../common/shared';

export default function WorkflowCard({ 
  workflow, 
  index, 
  totalCount, 
  onEdit, 
  onClone, 
  onDelete, 
  onToggleActive, 
  onMove 
}) {
  const getFieldLabel = (key) => {
    const labels = {
      vendor_name: 'Vendor Name',
      invoice_amount: 'Invoice Amount',
      department: 'Department',
      gstin: 'GSTIN',
      invoice_date: 'Invoice Date',
      due_date: 'Due Date',
      currency: 'Currency'
    };
    return labels[key] || key;
  };

  const getOperatorLabel = (val) => {
    const labels = {
      '=': 'contains exact',
      '!=': 'does not equal',
      'contains': 'contains',
      'not_contains': 'does not contain',
      'starts_with': 'starts with',
      'ends_with': 'ends with',
      'is_empty': 'is empty',
      'is_not_empty': 'is not empty',
      'in': 'is in list',
      '>': 'is greater than',
      '<': 'is less than',
      '>=': 'is greater or equal to',
      '<=': 'is less or equal to',
      'between': 'is between'
    };
    return labels[val] || val;
  };

  const condSummary = workflow.execution_mode === 'Always' 
    ? 'Always match and execute routing.'
    : `Matches ${workflow.conditions?.combinator || 'AND'}: ${workflow.conditions?.rules?.map(r => `[${getFieldLabel(r.field)} ${getOperatorLabel(r.operator)} "${r.value || ''}"]`).join(', ')}`;

  return (
    <div className="bg-slate-50/40 border border-slate-205 rounded-2xl p-5 shadow-xs flex flex-col justify-between hover:border-slate-350 transition-all hover:bg-white">
      <div>
        {/* Card Header & Title */}
        <div className="flex justify-between items-start gap-2 mb-3">
          <div className="min-w-0">
            <span className="text-[10px] font-black tracking-widest text-slate-450 uppercase block">Priority {index + 1}</span>
            <h4 className="text-sm font-black text-slate-800 truncate" title={workflow.name}>{workflow.name}</h4>
          </div>
          
          {/* Actions Bar */}
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 flex-shrink-0">
            <button 
              type="button" 
              onClick={() => onEdit(workflow)} 
              className="p-1 text-slate-405 hover:text-blue-650 rounded hover:bg-slate-100 transition-colors" 
              title="Edit"
            >
              <Edit2 size={12} />
            </button>
            <button 
              type="button" 
              onClick={() => onClone(workflow)} 
              className="p-1 text-slate-405 hover:text-indigo-650 rounded hover:bg-slate-100 transition-colors" 
              title="Clone"
            >
              <Copy size={12} />
            </button>
            <button 
              type="button" 
              onClick={() => onDelete(workflow.id)} 
              className="p-1 text-slate-405 hover:text-rose-650 rounded hover:bg-slate-100 transition-colors" 
              title="Delete"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>

        {/* Trigger Type Badge */}
        <div className="mb-4">
          <StatusBadge mode={workflow.execution_mode} />
        </div>

        {/* Embedded Mini Flow Preview Map */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 space-y-2.5 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[9px] font-black text-slate-450 uppercase tracking-widest pb-1 border-b border-slate-100">
            <ClipboardCheck size={10} /> Mini Flow Map
          </div>
          
          <div className="flex flex-col items-center space-y-1.5 text-center">
            <div className="text-[9px] font-black text-slate-455 uppercase">START</div>
            <div className="h-2 w-0.5 bg-slate-250"></div>
            
            {/* Trigger/Condition Node */}
            <div className="px-2.5 py-1 rounded bg-slate-50 border border-slate-200 text-[10px] font-bold text-slate-705 max-w-full truncate" title={condSummary}>
              {workflow.execution_mode === 'Always' ? 'Always Active' : 'Routing Conditions'}
            </div>
            <div className="h-2 w-0.5 bg-slate-250"></div>

            {/* Approval Steps Node */}
            <div className="px-2.5 py-1 rounded bg-slate-50 border border-slate-205 text-[10px] font-bold text-slate-705">
              {workflow.steps?.length || 0} Approval Step(s)
            </div>
            
            <div className="h-2 w-0.5 bg-slate-250"></div>
            <div className="text-[9px] font-black text-slate-455 uppercase">END</div>
          </div>
        </div>
      </div>

      {/* Enable/Disable status and Rank buttons at Card Footer */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-150 mt-3 font-sans">
        <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">
          {workflow.is_active ? 'Active' : 'Disabled'}
        </span>
        
        <div className="flex items-center gap-3">
          {/* Priority sorting rank controls */}
          <div className="flex items-center gap-1 border border-slate-200 bg-white p-0.5 rounded-lg">
            <button 
              type="button" 
              disabled={index === 0} 
              onClick={() => onMove(index, 'up')} 
              className="p-0.5 text-slate-450 hover:text-slate-750 disabled:opacity-30"
              title="Increase Priority"
            >
              <ArrowUp size={11} />
            </button>
            <button 
              type="button" 
              disabled={index === totalCount - 1} 
              onClick={() => onMove(index, 'down')} 
              className="p-0.5 text-slate-450 hover:text-slate-755 disabled:opacity-30"
              title="Decrease Priority"
            >
              <ArrowDown size={11} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleActive(workflow)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${workflow.is_active ? 'bg-primary-750' : 'bg-slate-250'}`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${workflow.is_active ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>
      </div>
    </div>
  );
}
