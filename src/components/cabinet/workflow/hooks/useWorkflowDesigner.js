import { useCallback, useEffect, useState, useRef } from 'react';
import { workflowService } from '../services/workflowService';
import { getWorkflowNameError, validateWorkflowConfig } from '../utils/validation';
import { extractCabinetFields } from '../utils/cabinetFields';
import APIbridge from '../../../../services/APIbridge';

export function useWorkflowDesigner(cabinetId, cabinetsList = []) {
  const [workflows, setWorkflows] = useState([]);
  const [users, setUsers] = useState([]);
  const [cabinetPermissions, setCabinetPermissions] = useState(null);
  const [cabinetFields, setCabinetFields] = useState([]);
  const [loading, setLoading] = useState(true);

  // Keep live ref to cabinetsList to avoid stale closures
  const cabinetsListRef = useRef(cabinetsList);
  useEffect(() => {
    cabinetsListRef.current = cabinetsList;
  }, [cabinetsList]);

  // Form State
  const [isEditing, setIsEditing] = useState(false);
  const [wfId, setWfId] = useState(null);
  const [isActive, setIsActive] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState('Always'); // 'Always' | 'Based on Condition'
  const [combinator, setCombinator] = useState('AND'); // 'AND' | 'OR'
  const [conditions, setConditions] = useState([]); // [{ field, operator, value, user }]

  // Multi-Level Conditional Approvals State
  const [conditionalLevels, setConditionalLevels] = useState([
    {
      id: 1,
      combinator: 'AND',
      rules: []
    }
  ]);

  // Steps Builder State
  const [uiSteps, setUiSteps] = useState([]);
  const [approvalMode, setApprovalMode] = useState('any'); // 'any' | 'all'
  const [parallelLogic, setParallelLogic] = useState('any');
  const [rejectionPolicy, setRejectionPolicy] = useState('stop'); // 'stop' | 'continue'

  const [generatedDiagram, setGeneratedDiagram] = useState(true);
  const [validationErrors, setValidationErrors] = useState({});
  const [autoTriggerExisting, setAutoTriggerExisting] = useState(false);
  const [errorModal, setErrorModal] = useState({ isOpen: false, title: '', message: '', details: '' });
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const isSavingRef = useRef(false);
  const loadSeqRef = useRef(0);
  const [publishSuccessBanner, setPublishSuccessBanner] = useState(false);
  const [initialCanvasLayout, setInitialCanvasLayout] = useState(null);

  const loadInitialData = useCallback(async (skipLoadingReset = false) => {
    const reqId = ++loadSeqRef.current;
    if (!skipLoadingReset) {
      setLoading(true);
    }
    try {
      const orgUsersPromise = workflowService.getOrgUsersStrict().catch(err => {
        console.error("Failed to load organization users:", err);
        return null;
      });

      const targetCabs = (cabinetsListRef.current && cabinetsListRef.current.length > 0)
        ? cabinetsListRef.current
        : ((cabinetsList && cabinetsList.length > 0) ? cabinetsList : []);

      if (cabinetId === 'all') {
        // Fetch all workflows across all cabinets in one call
        const [allRes, orgUsers] = await Promise.all([
          workflowService.getWorkflows('all').catch(() => []),
          orgUsersPromise
        ]);

        let rawList = Array.isArray(allRes)
          ? allRes
          : (Array.isArray(allRes?.data)
            ? allRes.data
            : (Array.isArray(allRes?.workflows)
              ? allRes.workflows
              : []));

        // If 'all' returned empty, fallback to querying targetCabs individually
        if (rawList.length === 0 && targetCabs.length > 0) {
          const individualLists = await Promise.all(
            targetCabs.map(async (cab) => {
              try {
                const res = await workflowService.getWorkflows(cab.id || cab.name);
                const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
                return list.map(w => ({
                  ...w,
                  cabinet_id: cab.id,
                  cabinet_name: cab.cabinet_name || cab.name
                }));
              } catch {
                return [];
              }
            })
          );
          rawList = individualLists.flat();
        }

        const uniqueMap = new Map();
        rawList.forEach(w => {
          if (w && w.id && !uniqueMap.has(w.id)) {
            if (!w.cabinet_name) {
              const matchedCab = targetCabs.find(c =>
                String(c.id) === String(w.cabinet_id) ||
                String(c.name || '').toLowerCase() === String(w.cabinet_name || '').toLowerCase() ||
                String(c.cabinet_name || '').toLowerCase() === String(w.cabinet_name || '').toLowerCase()
              );
              w.cabinet_name = matchedCab?.cabinet_name || matchedCab?.name || 'Invoice';
            }
            uniqueMap.set(w.id, w);
          }
        });
        const wfArray = Array.from(uniqueMap.values());
        if (reqId !== loadSeqRef.current) return;
        setWorkflows(wfArray);

        if (orgUsers !== null) {
          const safeUsers = Array.isArray(orgUsers) ? orgUsers : (Array.isArray(orgUsers?.data) ? orgUsers.data : []);
          setUsers(safeUsers);
        }
        setCabinetPermissions([]);

        // Sample fields from first cabinet if available
        let extractedFields = [];
        if (targetCabs.length > 0) {
          const firstId = targetCabs[0].id || targetCabs[0].name;
          try {
            const [docsRes, schemaRes] = await Promise.all([
              APIbridge.client.get(`/cabinets/${firstId}/documents`).catch(() => ({ data: [] })),
              APIbridge.client.get(`/schemas/cabinet/${firstId}`).catch(() => ({ data: null }))
            ]);
            extractedFields = extractCabinetFields(docsRes.data || [], schemaRes.data);
          } catch {
            // ignore
          }
        }
        if (reqId !== loadSeqRef.current) return;
        setCabinetFields(extractedFields);
        setLoading(false);
        return;
      }

      // Single cabinet view (robust case-insensitive matching by id, code, or name)
      const resolvedCab = targetCabs.find(c =>
        String(c.id) === String(cabinetId) ||
        String(c.name || '').toLowerCase() === String(cabinetId).toLowerCase() ||
        String(c.cabinet_name || '').toLowerCase() === String(cabinetId).toLowerCase()
      );
      const effectiveCabId = resolvedCab?.id || cabinetId;
      const effectiveCabName = resolvedCab?.cabinet_name || resolvedCab?.name;

      const [wfList, orgUsers, cabPerms, docsRes, schemaRes] = await Promise.all([
        workflowService.getWorkflows(effectiveCabId).catch(err => {
          console.error("Failed to load workflows list:", err);
          return [];
        }),
        orgUsersPromise,
        workflowService.getCabinetPermissions(effectiveCabId).catch(err => {
          console.error("Failed to load cabinet permissions:", err);
          return [];
        }),
        APIbridge.client.get(`/cabinets/${effectiveCabId}/documents`).catch(err => {
          console.error("Failed to load cabinet documents:", err);
          return { data: [] };
        }),
        APIbridge.client.get(`/schemas/cabinet/${effectiveCabId}`).catch(err => {
          console.error("Failed to load cabinet schema config:", err);
          return { data: null };
        })
      ]);

      const rawArray = Array.isArray(wfList)
        ? wfList
        : (Array.isArray(wfList?.data)
          ? wfList.data
          : (Array.isArray(wfList?.workflows)
            ? wfList.workflows
            : []));

      const wfArray = rawArray.map(w => ({
        ...w,
        cabinet_id: resolvedCab?.id || w.cabinet_id || effectiveCabId,
        cabinet_name: w.cabinet_name || effectiveCabName || 'Invoice'
      }));
      if (reqId !== loadSeqRef.current) return;
      setWorkflows(wfArray);

      if (orgUsers !== null) {
        const userArray = Array.isArray(orgUsers)
          ? orgUsers
          : (Array.isArray(orgUsers?.data) ? orgUsers.data : []);
        setUsers(userArray);
      }
      setCabinetPermissions(cabPerms);

      const docs = Array.isArray(docsRes?.data) ? docsRes.data : [];
      const fields = extractCabinetFields(docs, schemaRes?.data);
      setCabinetFields(Array.isArray(fields) ? fields : []);
    } catch (e) {
      if (reqId !== loadSeqRef.current) return;
      console.error('Failed to load initial designer data assets', e);
      setWorkflows([]);
      setCabinetFields([]);
    } finally {
      if (reqId === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [cabinetId, cabinetsList]);

  const refreshOrgUsers = useCallback(async () => {
    try {
      const orgUsers = await workflowService.getOrgUsersStrict();
      const safeUsers = Array.isArray(orgUsers)
        ? orgUsers
        : (Array.isArray(orgUsers?.data) ? orgUsers.data : []);
      setUsers(safeUsers);
      return safeUsers;
    } catch (err) {
      console.error('Failed to refresh organization users:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!cabinetId) return;
    let active = true;
    (async () => {
      if (!active) return;
      await loadInitialData(true);
    })();
    return () => { active = false; };
  }, [cabinetId, cabinetsList, loadInitialData]);

  // Safe Mode Switcher: clears steps when toggling mode
  const changeApprovalMode = (newMode) => {
    if (newMode !== approvalMode) {
      setApprovalMode(newMode);
    }
  };

  // Reorder priorities
  const handleMove = async (index, direction) => {
    const nextIndex = direction === 'up' ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= workflows.length) return;

    const list = [...workflows];
    const tempPri = list[index].priority;
    list[index].priority = list[nextIndex].priority;
    list[nextIndex].priority = tempPri;

    const tempItem = list[index];
    list[index] = list[nextIndex];
    list[nextIndex] = tempItem;

    setWorkflows(list);

    try {
      const orders = list.map((w, idx) => ({ id: w.id, priority: (list.length - idx) * 10 }));
      await workflowService.reorderWorkflows(orders);
      await loadInitialData();
    } catch (e) {
      console.error('Failed to save priority order rankings', e);
    }
  };

  const handleToggleActive = async (wf) => {
    try {
      if (!wf.is_active) {
        const otherActiveSameMode = workflows.filter(w =>
          w.is_active &&
          w.id !== wf.id &&
          w.execution_mode === wf.execution_mode &&
          (w.cabinet_id && wf.cabinet_id ? String(w.cabinet_id) === String(wf.cabinet_id) : true)
        );
        for (const other of otherActiveSameMode) {
          await workflowService.toggleWorkflowActive(other.id, true);
        }
      }
      await workflowService.toggleWorkflowActive(wf.id, wf.is_active);
      await loadInitialData();
    } catch (e) {
      console.error('Failed to toggle workflow status', e);
    }
  };

  const handleDelete = async (id) => {
    try {
      await workflowService.deleteWorkflow(id);
      await loadInitialData();
    } catch (e) {
      console.error('Failed to delete workflow', e);
    }
  };

  const handleBulkDelete = async (ids) => {
    const idList = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (idList.length === 0) return { deleted: 0, failed: 0 };
    try {
      const results = await Promise.allSettled(
        idList.map((id) => workflowService.deleteWorkflow(id))
      );
      const failedCount = results.filter((r) => r.status === 'rejected').length;
      const deletedCount = idList.length - failedCount;
      await loadInitialData();
      if (failedCount > 0) {
        setErrorModal({
          isOpen: true,
          title: 'Bulk Delete Partially Completed',
          message: `Deleted ${deletedCount} workflow(s), but ${failedCount} workflow(s) could not be deleted.`,
          details: 'Some selected workflows may have already been removed or require administrator permissions.',
        });
      }
      return { deleted: deletedCount, failed: failedCount };
    } catch (e) {
      console.error('Failed to bulk delete workflows', e);
      return { deleted: 0, failed: idList.length };
    }
  };

  const parseConditionalLevelsFromWf = (wf) => {
    if (wf.conditions?.levels && Array.isArray(wf.conditions.levels) && wf.conditions.levels.length > 0) {
      return wf.conditions.levels;
    }
    const oldRules = wf.conditions?.rules && wf.conditions.rules.length > 0 ? wf.conditions.rules : [];
    if (oldRules.length > 0) {
      return [
        {
          id: 1,
          combinator: wf.conditions?.combinator || 'AND',
          rules: oldRules.map((r, rIdx) => ({
            id: r.id || rIdx + 1,
            field: r.field || '',
            operator: r.operator || '=',
            val1: r.val1 || '',
            value: r.value || '',
            user: Array.isArray(r.user) ? r.user : (r.user ? [r.user] : []),
            logic: r.logic || 'any'
          }))
        }
      ];
    }
    return [
      {
        id: 1,
        combinator: 'AND',
        rules: [{ id: 1, field: '', operator: '=', val1: '', value: '', user: [], logic: 'any' }]
      }
    ];
  };

  const handleEdit = (wf) => {
    setWfId(wf.id);
    setIsActive(Boolean(wf.is_active));
    setName(wf.name || '');
    setDescription(wf.description || wf.conditions?.description || '');
    setAutoTriggerExisting(Boolean(wf.conditions?.auto_trigger_existing));
    setErrorModal({ isOpen: false, title: '', message: '', details: '' });
    setMode(wf.execution_mode);
    setCombinator(wf.conditions?.combinator || 'AND');
    setRejectionPolicy(wf.conditions?.rejection_policy || wf.rejection_policy || 'stop');
    setHasUnpublishedChanges(false);
    setPublishSuccessBanner(false);
    setIsPublishing(false);

    const parsedLevels = parseConditionalLevelsFromWf(wf);
    setConditionalLevels(parsedLevels);
    setConditions(parsedLevels.flatMap(lvl => lvl.rules));

    if (wf.steps && wf.steps.length > 0) {
      setUiSteps(wf.steps.map((s, idx) => ({
        id: idx + 1,
        name: s.name || wf.conditions?.canvas_layout?.containers?.[idx]?.title || `Stage ${idx + 1} - Approval`,
        logic: s.logic || 'any',
        rejectionPolicy: s.rejection_policy || wf.conditions?.rejection_policy || 'stop',
        ruleCombinator: s.rule_combinator || wf.conditions?.canvas_layout?.containers?.[idx]?.ruleCombinator || 'AND',
        rules: Array.isArray(s.rules) ? s.rules : (wf.conditions?.canvas_layout?.containers?.[idx]?.rules || []),
        userEmails: (s.approvers || []).map(app => app.value).filter(Boolean)
      })));
      setApprovalMode(wf.steps[0].logic || 'any');
    } else {
      setUiSteps([{ id: 1, userEmails: [] }]);
      setApprovalMode('any');
    }

    setGeneratedDiagram(true);
    setValidationErrors({});
    setInitialCanvasLayout({
      ...(wf.conditions?.canvas_layout || {}),
      trigger_type: wf.trigger_type || wf.conditions?.canvas_layout?.trigger_type || 'upload',
      trigger_status: wf.trigger_status ?? wf.conditions?.canvas_layout?.trigger_status ?? null,
      execution_scope: wf.execution_scope || wf.conditions?.canvas_layout?.execution_scope || (wf.conditions?.auto_trigger_existing ? 'all' : 'future'),
      send_notification_alert: wf.conditions?.canvas_layout?.send_notification_alert ?? wf.conditions?.send_notification_alert ?? true,
    });
    setIsEditing(true);
  };

  const handleClone = (wf) => {
    setWfId(null);
    setIsActive(false);
    let cloneName = `${wf.name || 'Workflow'} (Copy)`.slice(0, 25);
    let copyIndex = 2;
    while ((workflows || []).some(w => String(w.cabinet_id) === String(wf.cabinet_id) && String(w.name || '').trim().toLowerCase() === cloneName.toLowerCase())) {
      cloneName = `${wf.name || 'Workflow'} (${copyIndex})`.slice(0, 25);
      copyIndex++;
    }
    setName(cloneName);
    setDescription('');
    setAutoTriggerExisting(Boolean(wf.conditions?.auto_trigger_existing));
    setMode(wf.execution_mode);
    setCombinator(wf.conditions?.combinator || 'AND');
    setRejectionPolicy(wf.conditions?.rejection_policy || wf.rejection_policy || 'stop');
    setHasUnpublishedChanges(false);
    setPublishSuccessBanner(false);
    setIsPublishing(false);

    const parsedLevels = parseConditionalLevelsFromWf(wf);
    setConditionalLevels(parsedLevels);
    setConditions(parsedLevels.flatMap(lvl => lvl.rules));

    if (wf.steps && wf.steps.length > 0) {
      setUiSteps(wf.steps.map((s, idx) => ({
        id: idx + 1,
        name: s.name || wf.conditions?.canvas_layout?.containers?.[idx]?.title || `Stage ${idx + 1} - Approval`,
        logic: s.logic || 'any',
        rejectionPolicy: s.rejection_policy || wf.conditions?.rejection_policy || 'stop',
        ruleCombinator: s.rule_combinator || wf.conditions?.canvas_layout?.containers?.[idx]?.ruleCombinator || 'AND',
        rules: Array.isArray(s.rules) ? s.rules : (wf.conditions?.canvas_layout?.containers?.[idx]?.rules || []),
        userEmails: (s.approvers || []).map(app => app.value).filter(Boolean)
      })));
      setApprovalMode(wf.steps[0].logic || 'any');
    } else {
      setUiSteps([{ id: 1, userEmails: [] }]);
      setApprovalMode('any');
    }

    setGeneratedDiagram(true);
    setValidationErrors({});
    setInitialCanvasLayout({
      ...(wf.conditions?.canvas_layout || {}),
      trigger_type: wf.trigger_type || wf.conditions?.canvas_layout?.trigger_type || 'upload',
      trigger_status: wf.trigger_status ?? wf.conditions?.canvas_layout?.trigger_status ?? null,
      execution_scope: wf.execution_scope || wf.conditions?.canvas_layout?.execution_scope || (wf.conditions?.auto_trigger_existing ? 'all' : 'future'),
      send_notification_alert: wf.conditions?.canvas_layout?.send_notification_alert ?? wf.conditions?.send_notification_alert ?? true,
    });
    setIsEditing(true);
  };

  const handleOpenCreate = (params = {}) => {
    setWfId(null);
    setIsActive(false);
    setName(params?.name || '');
    setDescription(params?.description || '');
    setAutoTriggerExisting(false);
    setErrorModal({ isOpen: false, title: '', message: '', details: '' });
    setMode(params?.mode || 'Always');
    setCombinator('AND');
    setRejectionPolicy('stop');
    setHasUnpublishedChanges(false);
    setPublishSuccessBanner(false);
    setIsPublishing(false);
    setInitialCanvasLayout(null);

    const defaultLevels = [
      {
        id: 1,
        combinator: 'AND',
        rules: []
      }
    ];
    setConditionalLevels(defaultLevels);
    setConditions(defaultLevels.flatMap(lvl => lvl.rules));
    setUiSteps([]);
    setApprovalMode('any');
    setGeneratedDiagram(true);
    setValidationErrors({});
    setIsEditing(true);
  };

  // --- Multi-Level Conditional Operations ---
  const addApprovalLevel = () => {
    const newLevel = {
      id: Date.now(),
      combinator: 'AND',
      rules: [{ id: Date.now() + 1, field: '', operator: '=', val1: '', value: '', user: [], logic: 'any' }]
    };
    const updated = [...conditionalLevels, newLevel];
    setConditionalLevels(updated);
    setConditions(updated.flatMap(lvl => lvl.rules));
    setHasUnpublishedChanges(true);
  };

  const removeApprovalLevel = (levelIdx) => {
    if (conditionalLevels.length <= 1) return;
    const updated = conditionalLevels.filter((_, i) => i !== levelIdx);
    setConditionalLevels(updated);
    setConditions(updated.flatMap(lvl => lvl.rules));
    setValidationErrors({});
    setHasUnpublishedChanges(true);
  };

  const updateApprovalLevelCombinator = (levelIdx, newCombinator) => {
    const updated = conditionalLevels.map((lvl, i) => (
      i === levelIdx ? { ...lvl, combinator: newCombinator } : lvl
    ));
    setConditionalLevels(updated);
    setConditions(updated.flatMap(lvl => lvl.rules));
    setHasUnpublishedChanges(true);
  };

  const addConditionRule = (levelIdx) => {
    const updated = conditionalLevels.map((lvl, i) => {
      if (i === levelIdx) {
        return {
          ...lvl,
          rules: [...lvl.rules, { id: Date.now(), field: '', operator: '=', val1: '', value: '', user: [], logic: 'any' }]
        };
      }
      return lvl;
    });
    setConditionalLevels(updated);
    setConditions(updated.flatMap(lvl => lvl.rules));
    setHasUnpublishedChanges(true);
  };

  const removeConditionRule = (levelIdx, ruleIdx) => {
    const updated = conditionalLevels.map((lvl, i) => {
      if (i === levelIdx) {
        return {
          ...lvl,
          rules: (lvl.rules || []).filter((_, rI) => rI !== ruleIdx)
        };
      }
      return lvl;
    });
    setConditionalLevels(updated);
    setConditions(updated.flatMap(lvl => lvl.rules || []));
    setValidationErrors({});
    setHasUnpublishedChanges(true);
  };

  const updateConditionRule = (levelIdx, ruleIdx, updates) => {
    const updated = conditionalLevels.map((lvl, i) => {
      if (i === levelIdx) {
        return {
          ...lvl,
          rules: lvl.rules.map((r, rI) => (rI === ruleIdx ? { ...r, ...updates } : r))
        };
      }
      return lvl;
    });
    setConditionalLevels(updated);
    setConditions(updated.flatMap(lvl => lvl.rules));
    setHasUnpublishedChanges(true);

    // Clear field-level error
    const nextErrors = { ...validationErrors };
    const prefix = `cond_${levelIdx}_${ruleIdx}`;
    if (updates.value !== undefined && updates.value.trim() !== '') delete nextErrors[`${prefix}_val`];
    if (updates.field !== undefined && updates.field !== '') delete nextErrors[`${prefix}_field`];
    if (updates.operator !== undefined && updates.operator !== '') delete nextErrors[`${prefix}_op`];
    if (updates.user !== undefined && (Array.isArray(updates.user) ? updates.user.length > 0 : updates.user !== '')) {
      delete nextErrors[`${prefix}_user`];
      delete nextErrors.conditions;
    }
    setValidationErrors(nextErrors);
  };

  // Steps operations for sequence mode
  const addUiStep = () => {
    setUiSteps([...uiSteps, { id: Date.now(), userEmails: [] }]);
    setHasUnpublishedChanges(true);
  };

  const insertUiStepAt = (index, userEmails = [], logic = 'any', name = '', stepRejectionPolicy = undefined) => {
    const newStep = {
      id: Date.now(),
      userEmails,
      logic,
      name: name || `Stage ${index + 1} - Approval`,
      ...(stepRejectionPolicy ? { rejectionPolicy: stepRejectionPolicy } : {})
    };
    const nextSteps = [...uiSteps];
    nextSteps.splice(index, 0, newStep);
    setUiSteps(nextSteps);
    setHasUnpublishedChanges(true);
  };

  const reorderUiSteps = (startIndex, endIndex) => {
    if (startIndex === endIndex) return;
    const next = [...uiSteps];
    const [removed] = next.splice(startIndex, 1);
    next.splice(endIndex, 0, removed);
    setUiSteps(next);
    setHasUnpublishedChanges(true);
  };

  const removeUiStep = (idx) => {
    const list = uiSteps.filter((_, i) => i !== idx);
    setUiSteps(list);
    setHasUnpublishedChanges(true);

    const nextErrors = { ...validationErrors };
    delete nextErrors[`step_${idx}_user`];
    if (list.length > 0 && list.every(s => s.userEmails && s.userEmails.length > 0)) {
      delete nextErrors.steps;
    }
    setValidationErrors(nextErrors);
  };

  const updateUiStep = (idx, userEmails, logic, name, stepRejectionPolicy = undefined) => {
    setUiSteps(prev => {
      const list = Array.isArray(prev) ? [...prev] : [];
      while (list.length <= idx) {
        list.push({
          id: Date.now() + list.length,
          step_number: list.length + 1,
          userEmails: [],
          logic: 'any',
          name: `Stage ${list.length + 1}`
        });
      }
      list[idx] = {
        ...list[idx],
        userEmails: userEmails || [],
        ...(logic !== undefined ? { logic } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(stepRejectionPolicy !== undefined ? { rejectionPolicy: stepRejectionPolicy } : {})
      };
      return list;
    });
    setHasUnpublishedChanges(true);

    const nextErrors = { ...validationErrors };
    if (userEmails && userEmails.length > 0) {
      delete nextErrors[`step_${idx}_user`];
      delete nextErrors.steps;
    }
    setValidationErrors(nextErrors);
  };

  const handleClearErrors = (fieldKey) => {
    if (!fieldKey) {
      setValidationErrors({});
    } else {
      const next = { ...validationErrors };
      delete next[fieldKey];
      setValidationErrors(next);
    }
  };

  const handleSaveWorkflow = async (isActive, overrideCabinetId, canvasLayout = null) => {
    // Prevent duplicate simultaneous submissions
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    setIsPublishing(true);

    const trimmedName = String(name || '').trim();
    const nameRuleError = getWorkflowNameError(name);
    if (nameRuleError) {
      isSavingRef.current = false;
      setIsPublishing(false);
      setValidationErrors(prev => ({ ...prev, name: nameRuleError }));
      setErrorModal({
        isOpen: true,
        title: !trimmedName ? 'Workflow Name Required' : 'Invalid Workflow Name Rule',
        message: !trimmedName
          ? 'Please provide a name for this workflow before saving or publishing.'
          : nameRuleError,
        details: 'Enter a workflow name of 5 to 25 characters containing at least one letter (not numbers only).'
      });
      return null;
    }
    const trimmedDesc = String(description || '').trim();
    if (trimmedDesc.length > 200) {
      isSavingRef.current = false;
      setIsPublishing(false);
      const descMsg = `Description cannot exceed 200 characters (currently ${trimmedDesc.length}).`;
      setValidationErrors(prev => ({ ...prev, description: descMsg }));
      setErrorModal({
        isOpen: true,
        title: 'Invalid Description Rule',
        message: descMsg,
        details: 'Please enter a workflow description of 200 characters or fewer.'
      });
      return null;
    }

    // Check for duplicate workflow name in the target cabinet
    const trimmedLower = trimmedName.toLowerCase();
    const effectiveTargetCab = overrideCabinetId || (cabinetId !== 'all' ? cabinetId : null);
    let targetCabNumericId = effectiveTargetCab ? parseInt(effectiveTargetCab, 10) : NaN;
    if (isNaN(targetCabNumericId) && effectiveTargetCab) {
      const targetCabs = (cabinetsListRef.current && cabinetsListRef.current.length > 0)
        ? cabinetsListRef.current
        : (cabinetsList || []);
      const match = targetCabs.find(c =>
        String(c.id) === String(effectiveTargetCab) ||
        String(c.name || '').toLowerCase() === String(effectiveTargetCab).toLowerCase() ||
        String(c.cabinet_name || '').toLowerCase() === String(effectiveTargetCab).toLowerCase()
      );
      if (match) {
        targetCabNumericId = parseInt(match.id, 10);
      }
    }

    if (!targetCabNumericId || isNaN(targetCabNumericId)) {
      isSavingRef.current = false;
      setIsPublishing(false);
      setErrorModal({
        isOpen: true,
        title: 'Cabinet Required',
        message: 'Please select a specific cabinet for this workflow before saving or publishing.',
        details: 'A workflow must belong to a specific cabinet.'
      });
      return null;
    }

    const isDuplicate = (workflows || []).some(w =>
      (!wfId || String(w.id) !== String(wfId)) &&
      (String(w.cabinet_id) === String(targetCabNumericId) || String(w.cabinet_id) === String(effectiveTargetCab)) &&
      String(w.name || '').trim().toLowerCase() === trimmedLower
    );

    if (isDuplicate) {
      isSavingRef.current = false;
      setIsPublishing(false);
      setValidationErrors(prev => ({ ...prev, name: 'A workflow with this name already exists in this cabinet.' }));
      setErrorModal({
        isOpen: true,
        title: 'Duplicate Workflow Name',
        message: `A workflow named "${trimmedName}" already exists in this cabinet.`,
        details: 'Each workflow in a cabinet must have a unique name. Please choose a different name.'
      });
      return null;
    }

    // Only strictly validate required fields, rules & approvers when PUBLISHING (isActive === true)
    // Run validation BEFORE touching/deactivating any existing active workflow in this cabinet!
    if (isActive) {
      const errors = validateWorkflowConfig({ name, description, mode, conditions, conditionalLevels, uiSteps, canvasLayout });
      setValidationErrors(errors);

      const errorKeys = Object.keys(errors);
      if (errorKeys.length > 0) {
        isSavingRef.current = false;
        setIsPublishing(false);
        const missingDetails = [];
        if (mode === 'Based on Condition') {
          conditionalLevels.forEach((lvl, lIdx) => {
            (lvl.rules || []).forEach((r, rIdx) => {
              const prefix = `cond_${lIdx}_${rIdx}`;
              if (errors[`${prefix}_field`]) {
                missingDetails.push(`Approval ${lIdx + 1} (Rule ${rIdx + 1}): Field Name is missing`);
              }
              if (errors[`${prefix}_val`]) {
                missingDetails.push(`Approval ${lIdx + 1} (Rule ${rIdx + 1}): ${errors[`${prefix}_val`]}`);
              }
              if (errors[`${prefix}_user`]) {
                missingDetails.push(`Approval ${lIdx + 1} (Rule ${rIdx + 1}): At least one reviewer must be assigned`);
              }
            });
          });
        }
        const stageCount = Math.max(uiSteps?.length || 0, canvasLayout?.containers?.length || 0);
        for (let sIdx = 0; sIdx < stageCount; sIdx++) {
          if (errors[`step_${sIdx}_user`]) {
            missingDetails.push(errors[`step_${sIdx}_user`]);
          }
        }

        if (errors.conditions) missingDetails.push(errors.conditions);
        if (errors.steps) missingDetails.push(errors.steps);
        if (errors.name) missingDetails.push(errors.name);

        setErrorModal({
          isOpen: true,
          title: 'Cannot Publish Workflow',
          message: 'Some required configuration fields are missing or incomplete.',
          details: missingDetails.length > 0
            ? missingDetails.join(' • ')
            : 'Please complete all highlighted fields to publish this workflow.'
        });

        setTimeout(() => {
          const firstErrEl = document.querySelector('.border-red-500');
          if (firstErrEl) {
            firstErrEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            firstErrEl.focus();
          }
        }, 50);

        return null;
      }

      // Backend createWorkflow / updateWorkflow atomically replaces any active workflow of the same mode
      // only after all validation & approver checks pass.
    } else {
      setValidationErrors({});
    }

    try {
      const canvasContainers = canvasLayout?.containers || [];
      const workflowNotify = canvasLayout?.send_notification_alert !== false;

      // Gather explicitly assigned users across canvas containers, uiSteps, and conditional levels (no silent fallback)
      const explicitApprovers = [
        ...canvasContainers.flatMap(c => c.userEmails || []),
        ...(uiSteps || []).flatMap(s => s.userEmails || []),
        ...(conditionalLevels || []).flatMap(lvl => (lvl.rules || []).flatMap(r => Array.isArray(r.user) ? r.user : [r.user]))
      ].filter(Boolean);

      // Build backendSteps prioritizing visual UI containers created on canvas
      let backendSteps = [];
      if (canvasContainers.length > 0) {
        // Trace graph connections via BFS starting from 'trigger' so branched/decision paths order containers predictably
        const canvasConns = canvasLayout?.connections || [];
        const orderedContainers = [];
        const visited = new Set();
        const queue = ['trigger'];

        while (queue.length > 0) {
          const currentId = queue.shift();
          if (!currentId || visited.has(currentId)) continue;
          visited.add(currentId);

          const foundContainer = canvasContainers.find(c => c.id === currentId);
          if (foundContainer) {
            orderedContainers.push(foundContainer);
          }

          canvasConns
            .filter(c => c.from === currentId && c.to && !String(c.to).startsWith('stop') && !visited.has(c.to))
            .forEach(c => queue.push(c.to));
        }

        // Add any remaining containers not reached in linear trace
        canvasContainers.forEach(c => {
          if (!visited.has(c.id)) {
            orderedContainers.push(c);
          }
        });

        backendSteps = orderedContainers.map((c, idx) => {
          const matchingUiStep = (uiSteps || []).find((s, sIdx) =>
            (c.title && s?.name && s.name === c.title) || sIdx === canvasContainers.findIndex(cc => cc.id === c.id)
          );
          const approvers = Array.from(new Set(
            ((c.userEmails && c.userEmails.length > 0)
              ? c.userEmails
              : (matchingUiStep?.userEmails || [])
            ).filter(Boolean)
          ));
          return {
            step_number: idx + 1,
            node_id: c.id,
            name: c.title || `Stage ${idx + 1}`,
            logic: c.logic || matchingUiStep?.logic || approvalMode || 'any',
            rule_combinator: c.ruleCombinator || 'AND',
            rejection_policy: c.rejectionPolicy || matchingUiStep?.rejectionPolicy || rejectionPolicy || 'stop',
            send_notification_alert: workflowNotify,
            rules: c.rules || [],
            linked_workflow_id: c.linkedWorkflowId || null,
            linked_workflow_name: c.linkedWorkflowName || null,
            approvers: approvers.map(email => ({ type: 'user', value: email }))
          };
        });
      } else if (uiSteps && uiSteps.length > 0) {
        backendSteps = uiSteps.map((s, idx) => {
          const approvers = Array.from(new Set((s.userEmails || []).filter(Boolean)));
          return {
            step_number: idx + 1,
            name: s.name || `Stage ${idx + 1}`,
            logic: s.logic || approvalMode || 'any',
            rejection_policy: s.rejectionPolicy || rejectionPolicy || 'stop',
            send_notification_alert: workflowNotify,
            approvers: approvers.map(email => ({ type: 'user', value: email }))
          };
        });
      } else if (conditionalLevels && conditionalLevels.length > 0) {
        backendSteps = conditionalLevels.map((lvl, idx) => {
          const ruleUsers = (lvl.rules || []).flatMap(c => Array.isArray(c.user) ? c.user : [c.user]).filter(Boolean);
          const uniqueUsers = Array.from(new Set(ruleUsers));
          return {
            step_number: idx + 1,
            logic: lvl.rules?.some(c => c.logic === 'all') ? 'all' : 'any',
            approvers: uniqueUsers.map(email => ({ type: 'user', value: email }))
          };
        });
      }

      if (isActive && (backendSteps.length === 0 || backendSteps.some(s => !s.approvers || s.approvers.length === 0))) {
        isSavingRef.current = false;
        setIsPublishing(false);
        setErrorModal({
          isOpen: true,
          title: 'Approvers Required to Publish',
          message: 'Every approval stage must have at least one assigned approver before publishing.',
          details: 'Open each Approval Stage in Step 2 and assign at least one reviewer.'
        });
        return null;
      }

      // Sync approvers to rules only if rules already have explicit stage approvers
      const allRules = (conditionalLevels || []).flatMap(lvl => lvl.rules || []);
      if (explicitApprovers.length > 0 && allRules.length > 0) {
        allRules.forEach(r => {
          if (!r.user || (Array.isArray(r.user) && r.user.length === 0)) {
            r.user = Array.from(new Set(explicitApprovers));
          }
        });
      }

      const effectiveTargetCab = overrideCabinetId || (cabinetId !== 'all' ? cabinetId : null);
      let targetCabNumericId = effectiveTargetCab ? parseInt(effectiveTargetCab, 10) : NaN;
      if (isNaN(targetCabNumericId) && effectiveTargetCab) {
        const targetCabs = (cabinetsListRef.current && cabinetsListRef.current.length > 0)
          ? cabinetsListRef.current
          : (cabinetsList || []);
        const match = targetCabs.find(c =>
          String(c.id) === String(effectiveTargetCab) ||
          String(c.name || '').toLowerCase() === String(effectiveTargetCab).toLowerCase() ||
          String(c.cabinet_name || '').toLowerCase() === String(effectiveTargetCab).toLowerCase()
        );
        if (match) {
          targetCabNumericId = parseInt(match.id, 10);
        }
      }

      if (!targetCabNumericId || isNaN(targetCabNumericId)) {
        isSavingRef.current = false;
        setIsPublishing(false);
        setErrorModal({
          isOpen: true,
          title: 'Cabinet Required',
          message: 'Please select a specific cabinet for this workflow before saving or publishing.',
          details: 'A workflow must belong to a specific cabinet.'
        });
        return;
      }

      const isFileBased = mode === 'Always' || canvasLayout?.is_file_based === true;
      const workflowType = isFileBased ? 'file_based' : 'rule_based';
      const execScope = canvasLayout?.execution_scope || (autoTriggerExisting ? 'all' : 'future');
      const triggerType = canvasLayout?.trigger_type || 'upload';
      const triggerStatus = canvasLayout?.trigger_status || null;
      const statusValue = isActive ? 'published' : 'draft';

      const nodes = [
        {
          id: 'trigger',
          type: 'trigger',
          data: {
            label: canvasLayout?.trigger_event_label || 'When document is uploaded',
            trigger_type: triggerType,
            trigger_status: triggerStatus,
            execution_scope: execScope,
            send_notification_alert: canvasLayout?.send_notification_alert !== false
          },
          position: canvasLayout?.positions?.trigger || { x: 400, y: 100 }
        }
      ];

      (canvasLayout?.containers || uiSteps || []).forEach((c, idx) => {
        nodes.push({
          id: c.id || `stage_${idx + 1}`,
          type: 'approval_stage',
          data: {
            title: c.title || `Stage ${idx + 1}`,
            userEmails: c.userEmails || [],
            logic: c.logic || 'any',
            linkedWorkflowId: c.linkedWorkflowId || null,
            linkedWorkflowName: c.linkedWorkflowName || null,
            sendNotificationAlert: workflowNotify
          },
          position: canvasLayout?.positions?.[c.id] || { x: 400, y: 220 + idx * 120 }
        });
      });

      (canvasLayout?.decisions || []).forEach(d => {
        nodes.push({
          id: d.id,
          type: 'decision_branch',
          data: {
            condition: d.condition || {},
            userEmails: d.userEmails || [],
            logic: d.logic || 'any',
            sendNotificationAlert: workflowNotify
          },
          position: canvasLayout?.positions?.[d.id] || { x: 400, y: 400 }
        });
      });

      (canvasLayout?.stops || []).forEach(s => {
        nodes.push({
          id: s.id,
          type: 'stop_flow',
          data: { label: s.label || 'Stop Flow' },
          position: canvasLayout?.positions?.[s.id] || { x: 400, y: 550 }
        });
      });

      const edges = (canvasLayout?.connections || []).map((conn, idx) => ({
        id: `edge_${idx}_${conn.from}_${conn.to}`,
        source: conn.from,
        target: conn.to,
        label: conn.label || '',
        color: conn.color || 'normal'
      }));

      const payload = {
        name: name.trim(),
        description: trimmedDesc || null,
        cabinet_id: targetCabNumericId,
        type: workflowType,
        execution_scope: execScope,
        trigger_type: triggerType,
        trigger_status: triggerStatus,
        nodes: nodes,
        edges: edges,
        status: statusValue,
        send_notification_alert: canvasLayout?.send_notification_alert !== false,
        execution_mode: mode,
        conditions: mode === 'Always'
          ? {
            rejection_policy: rejectionPolicy,
            auto_trigger_existing: Boolean(autoTriggerExisting),
            send_notification_alert: canvasLayout?.send_notification_alert !== false,
            canvas_layout: canvasLayout || initialCanvasLayout
          }
          : {
            combinator: conditionalLevels[0]?.combinator || 'AND',
            rules: allRules,
            levels: conditionalLevels,
            rejection_policy: rejectionPolicy,
            auto_trigger_existing: Boolean(autoTriggerExisting),
            send_notification_alert: canvasLayout?.send_notification_alert !== false,
            canvas_layout: canvasLayout || initialCanvasLayout
          },
        steps: backendSteps,
        priority: workflows.length * 10,
        is_active: isActive
      };

      const saveRes = await workflowService.saveWorkflow(wfId, payload);
      const savedWf = saveRes?.data || saveRes;
      if (savedWf?.id) {
        setWfId(savedWf.id);
      }

      // Note: Backend createWorkflow / updateWorkflow already evaluates existing documents once when execution_scope === 'all'
      if (isActive) {
        setIsActive(true);
        setHasUnpublishedChanges(false);
        setPublishSuccessBanner(true);

        // Fetch fresh workflows BEFORE switching views so designer.workflows is immediately updated!
        await loadInitialData();

        setIsEditing(false);
        setIsPublishing(false);
        setPublishSuccessBanner(false);
        return savedWf;
      } else {
        setIsActive(false);
        setHasUnpublishedChanges(false);
        setIsEditing(false);
        setIsPublishing(false);
        try {
          await loadInitialData();
        } catch {
          // ignore refresh errors
        }
        return savedWf;
      }
    } catch (e) {
      setIsPublishing(false);
      setPublishSuccessBanner(false);
      console.error('Failed to persist workflow configuration changes', e);
      const errMsg = e.response?.data?.message || e.message || 'Error saving workflow configuration.';
      const formattedMsg = Array.isArray(errMsg) ? errMsg.join(', ') : errMsg;
      let failureDetails = 'Please check the entered values and approver assignments.';
      const isConflict = e.response?.status === 409 || formattedMsg.toLowerCase().includes('already exists in this cabinet');
      if (isConflict) {
        failureDetails = `A workflow named "${name.trim()}" already exists in the selected cabinet. Please choose a unique name.`;
      } else if (formattedMsg.toLowerCase().includes('only one published')) {
        failureDetails = 'Each cabinet can only have one active Sequence Approval and one active Conditional Flow workflow. Please deactivate or archive the existing active workflow first.';
      } else if (formattedMsg.toLowerCase().includes('characters')) {
        failureDetails = formattedMsg;
      } else if (formattedMsg.toLowerCase().includes('internal server error')) {
        failureDetails = 'A database validation error occurred. Make sure the workflow name is not too long and all stages have valid approvers.';
      }

      setErrorModal({
        isOpen: true,
        title: 'Unable to Save Workflow',
        message: formattedMsg,
        details: failureDetails
      });
      return null;
    } finally {
      isSavingRef.current = false;
    }
  };

  const handleSetName = (val) => {
    setName(val);
    setHasUnpublishedChanges(true);
  };

  const handleSetDescription = (val) => {
    setDescription(val);
    setHasUnpublishedChanges(true);
  };

  const handleSetCombinator = (val) => {
    setCombinator(val);
    setHasUnpublishedChanges(true);
  };

  const handleSetParallelLogic = (val) => {
    setParallelLogic(val);
    setHasUnpublishedChanges(true);
  };

  const handleSetRejectionPolicy = (val) => {
    setRejectionPolicy(val);
    setHasUnpublishedChanges(true);
  };

  const handleSetMode = (newMode) => {
    setMode(newMode);
    setHasUnpublishedChanges(true);
    if (newMode === 'Based on Condition') {
      if (conditionalLevels.length === 0) {
        setConditionalLevels([
          {
            id: 1,
            combinator: 'AND',
            rules: [{ id: 1, field: '', operator: '=', val1: '', value: '', user: [], logic: 'any' }]
          }
        ]);
      }
    }
  };

  return {
    workflows,
    users,
    cabinetPermissions,
    cabinetFields,
    loading,
    isEditing,
    setIsEditing,
    wfId,
    isActive,
    name,
    setName: handleSetName,
    description,
    setDescription: handleSetDescription,
    mode,
    setMode: handleSetMode,
    combinator,
    setCombinator: handleSetCombinator,
    conditions,
    setConditions,
    conditionalLevels,
    setConditionalLevels,
    uiSteps,
    approvalMode,
    setApprovalMode: (newMode) => {
      changeApprovalMode(newMode);
      setHasUnpublishedChanges(true);
    },
    parallelLogic,
    setParallelLogic: handleSetParallelLogic,
    rejectionPolicy,
    setRejectionPolicy: handleSetRejectionPolicy,
    hasUnpublishedChanges,
    isPublishing,
    initialCanvasLayout,
    publishSuccessBanner,
    generatedDiagram,
    setGeneratedDiagram,
    validationErrors,
    handleClearErrors,
    handleMove,
    handleToggleActive,
    handleDelete,
    handleBulkDelete,
    handleEdit,
    handleClone,
    handleOpenCreate,
    addApprovalLevel,
    removeApprovalLevel,
    updateApprovalLevelCombinator,
    addConditionRule,
    removeConditionRule,
    updateConditionRule,
    addUiStep,
    insertUiStepAt,
    reorderUiSteps,
    removeUiStep,
    updateUiStep,
    handleSaveWorkflow,
    autoTriggerExisting,
    setAutoTriggerExisting,
    errorModal,
    closeErrorModal: () => setErrorModal(prev => ({ ...prev, isOpen: false })),
    refreshOrgUsers
  };
}
