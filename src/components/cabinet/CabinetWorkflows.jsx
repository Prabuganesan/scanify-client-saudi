import { useState, useEffect } from 'react';
import { useWorkflowDesigner } from './workflow/hooks/useWorkflowDesigner';
import WorkflowDashboard from './workflow/dashboard/WorkflowDashboard';
import WorkflowBuilder from './workflow/builder/WorkflowBuilder';
import WorkflowErrorModal from './workflow/WorkflowErrorModal';
import ConfirmDialog from '../common/ConfirmDialog';
import { useApp } from '../../context/AppContext';

export default function CabinetWorkflows({
  cabinetId,
  cabinetName,
  cabinetsList = [],
  onCabinetChange
}) {
  const designer = useWorkflowDesigner(cabinetId, cabinetsList);
  const [editingWorkflowCabinet, setEditingWorkflowCabinet] = useState(null);

  const handleEditWorkflow = (wf) => {
    if (wf && (wf.cabinet_id || wf.cabinet_name)) {
      const match = cabinetsList.find(c => String(c.id) === String(wf.cabinet_id) || c.name === wf.cabinet_name || c.cabinet_name === wf.cabinet_name);
      const targetVal = match?.name || match?.id || wf.cabinet_name || wf.cabinet_id;
      setEditingWorkflowCabinet(targetVal || null);
    } else {
      setEditingWorkflowCabinet(null);
    }
    designer.handleEdit(wf);
  };

  const handleOpenCreateWorkflow = (params = {}) => {
    setEditingWorkflowCabinet(null);
    designer.handleOpenCreate(params);
  };

  const matchedEditingCabinet = editingWorkflowCabinet
    ? cabinetsList.find(c => String(c.id) === String(editingWorkflowCabinet) || c.name === editingWorkflowCabinet || c.cabinet_name === editingWorkflowCabinet)
    : null;
  const activeBuilderCabinetId = editingWorkflowCabinet || cabinetId;
  const activeBuilderCabinetName = matchedEditingCabinet
    ? (matchedEditingCabinet.name || matchedEditingCabinet.cabinet_name)
    : (editingWorkflowCabinet || cabinetName);
  const [deleteWorkflowId, setDeleteWorkflowId] = useState(null);
  const { user } = useApp();
  const isAdmin = user?.role === 'org_admin' || user?.role === 'super_admin';
  const isReadOnly = !isAdmin;

  // Remove padding from main.scanify-content on Workflows page so there is zero outer padding (no green space)
  useEffect(() => {
    const main = document.querySelector('.scanify-content');
    if (main) {
      main.style.padding = '0';
      return () => {
        main.style.removeProperty('padding');
        main.style.padding = '';
      };
    }
  }, []);

  if (designer.loading && !designer.isEditing && (!designer.workflows || designer.workflows.length === 0)) {
    return (
      <div className="flex flex-col items-center justify-center py-24 w-full font-sans">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mb-3"></div>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Loading Workflows...</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col overflow-hidden font-sans relative">
      {/* Scrollable Container (p-0 to eliminate inner green space) */}
      <div className={`flex-1 p-0 custom-scrollbar ${designer.isEditing ? 'overflow-hidden flex flex-col h-full' : 'overflow-y-auto bg-slate-50'}`}>
        <div className="w-full h-full flex flex-col overflow-hidden">
          {designer.isEditing ? (
            /* Screen 2: Workflow Management (Builder) */
            <div className="w-full h-full p-0 flex flex-col flex-1 min-h-0 overflow-hidden">
              <WorkflowBuilder
                wfId={designer.wfId}
                isActive={designer.isActive}
                setIsActive={designer.setIsActive}
                isPublishing={designer.isPublishing}
                initialCanvasLayout={designer.initialCanvasLayout}
                name={designer.name}
                setName={designer.setName}
                description={designer.description}
                setDescription={designer.setDescription}
                mode={designer.mode}
                setMode={designer.setMode}
                combinator={designer.combinator}
                setCombinator={designer.setCombinator}
                conditions={designer.conditions}
                setConditions={designer.setConditions}
                conditionalLevels={designer.conditionalLevels}
                setConditionalLevels={designer.setConditionalLevels}
                uiSteps={designer.uiSteps}
                approvalMode={designer.approvalMode}
                setApprovalMode={designer.setApprovalMode}
                parallelLogic={designer.parallelLogic}
                setParallelLogic={designer.setParallelLogic}
                rejectionPolicy={designer.rejectionPolicy}
                setRejectionPolicy={designer.setRejectionPolicy}
                autoTriggerExisting={designer.autoTriggerExisting}
                setAutoTriggerExisting={designer.setAutoTriggerExisting}
                generatedDiagram={designer.generatedDiagram}
                setGeneratedDiagram={designer.setGeneratedDiagram}
                validationErrors={designer.validationErrors}
                hasUnpublishedChanges={designer.hasUnpublishedChanges}
                setHasUnpublishedChanges={designer.setHasUnpublishedChanges}
                workflows={designer.workflows}
                users={designer.users}
                onRefreshUsers={designer.refreshOrgUsers}
                cabinetFields={designer.cabinetFields}
                cabinetsList={cabinetsList}
                cabinetId={activeBuilderCabinetId}
                cabinetName={activeBuilderCabinetName}
                onClearErrors={designer.handleClearErrors}
                onAddApprovalLevel={designer.addApprovalLevel}
                onRemoveApprovalLevel={designer.removeApprovalLevel}
                onUpdateApprovalLevelCombinator={designer.updateApprovalLevelCombinator}
                onAddConditionRule={designer.addConditionRule}
                onRemoveConditionRule={designer.removeConditionRule}
                onUpdateConditionRule={designer.updateConditionRule}
                onAddUiStep={designer.addUiStep}
                onInsertUiStepAt={designer.insertUiStepAt}
                onReorderUiSteps={designer.reorderUiSteps}
                onRemoveUiStep={designer.removeUiStep}
                onUpdateUiStep={designer.updateUiStep}
                onSaveWorkflow={async (...args) => {
                  const res = await designer.handleSaveWorkflow(...args);
                  if (res) {
                    setEditingWorkflowCabinet(null);
                  }
                  return res;
                }}
                onBack={() => {
                  setEditingWorkflowCabinet(null);
                  designer.setIsEditing(false);
                }}
                isReadOnly={isReadOnly}
              />
            </div>
          ) : (
            /* Screen 1: Simple Workflow List */
            <WorkflowDashboard
              workflows={designer.workflows}
              cabinetId={cabinetId}
              cabinetName={cabinetName}
              cabinetsList={cabinetsList}
              onCabinetChange={onCabinetChange}
              onOpenCreate={handleOpenCreateWorkflow}
              onEdit={handleEditWorkflow}
              onClone={designer.handleClone}
              onDelete={(id) => setDeleteWorkflowId(id)}
              onBulkDelete={designer.handleBulkDelete}
              onToggleActive={designer.handleToggleActive}
              onMove={designer.handleMove}
              isAdmin={isAdmin}
            />
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal (Replaces browser confirm) */}
      <ConfirmDialog
        open={!!deleteWorkflowId}
        title="Delete Workflow"
        message="Are you sure you want to delete this workflow? This action is permanent and cannot be undone."
        confirmLabel="Delete Workflow"
        cancelLabel="Cancel"
        tone="rose"
        onConfirm={async () => {
          if (deleteWorkflowId) {
            const id = deleteWorkflowId;
            setDeleteWorkflowId(null);
            await designer.handleDelete(id);
          }
        }}
        onCancel={() => setDeleteWorkflowId(null)}
      />

      {/* Styled System Modal (Replaces browser window.alert) */}
      <WorkflowErrorModal
        isOpen={designer.errorModal?.isOpen}
        onClose={designer.closeErrorModal}
        title={designer.errorModal?.title}
        message={designer.errorModal?.message}
        details={designer.errorModal?.details}
      />
    </div>
  );
}
