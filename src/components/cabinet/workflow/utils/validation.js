export const WORKFLOW_NAME_MIN_LENGTH = 5;
export const WORKFLOW_NAME_MAX_LENGTH = 25;
export const WORKFLOW_DESC_MAX_LENGTH = 200;

export const getWorkflowNameError = (name, { requiredMessage = 'Workflow Name is required.' } = {}) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return requiredMessage;
  }
  if (trimmed.length < WORKFLOW_NAME_MIN_LENGTH) {
    return `Workflow Name must be at least ${WORKFLOW_NAME_MIN_LENGTH} characters (currently ${trimmed.length}).`;
  }
  if (/^\d+$/.test(trimmed)) {
    return 'Workflow Name cannot be numbers only (must include letters).';
  }
  if (!/[a-zA-Z]/.test(trimmed)) {
    return 'Workflow Name must include at least one letter.';
  }
  if (trimmed.length > WORKFLOW_NAME_MAX_LENGTH) {
    return `Workflow Name cannot exceed ${WORKFLOW_NAME_MAX_LENGTH} characters (currently ${trimmed.length}).`;
  }
  return '';
};

export const validateWorkflowConfig = ({
  name,
  description,
  mode,
  conditions,
  conditionalLevels,
  uiSteps,
  canvasLayout,
}) => {
  const errors = {};

  const nameError = getWorkflowNameError(name);
  if (nameError) {
    errors.name = nameError;
  }

  if (description && String(description).trim().length > WORKFLOW_DESC_MAX_LENGTH) {
    errors.description = `Description cannot exceed ${WORKFLOW_DESC_MAX_LENGTH} characters (currently ${String(description).trim().length}).`;
  }

  // Validate conditional rules for Based on Condition workflows
  if (mode === 'Based on Condition') {
    const levels = conditionalLevels || (conditions ? [{ id: 1, rules: conditions }] : []);
    const containerRules = (canvasLayout?.containers || []).flatMap((c) => c.rules || []);
    const decisionRules = (canvasLayout?.decisions || []).flatMap((d) => d.condition?.rules || []);
    let hasAtLeastOneRule = false;

    if (levels && levels.length > 0) {
      levels.forEach((lvl, lvlIdx) => {
        const rules = lvl.rules || [];
        rules.forEach((c, ruleIdx) => {
          if (c.field || c.val1 || c.value) {
            const prefix = `cond_${lvlIdx}_${ruleIdx}`;
            if (!c.field) {
              errors[`${prefix}_field`] = 'Field selector is missing.';
            } else {
              hasAtLeastOneRule = true;
            }
            if (!c.operator) errors[`${prefix}_op`] = 'Operator is missing.';
            const op = String(c.operator || '=').trim().toLowerCase();
            if (!['is_empty', 'is_not_empty'].includes(op)) {
              const hasPrimaryVal =
                (c.val1 !== undefined && c.val1 !== null && String(c.val1).trim() !== '') ||
                (c.value !== undefined && c.value !== null && String(c.value).trim() !== '');
              if (!hasPrimaryVal) {
                errors[`${prefix}_val`] = 'Condition Value is required.';
              }
            }
            if (op === 'between') {
              if (
                c.val1 === undefined || String(c.val1).trim() === '' ||
                c.val2 === undefined || String(c.val2).trim() === ''
              ) {
                errors[`${prefix}_val`] = 'Both Min and Max values are required for Between.';
              } else {
                const n1 = Number(String(c.val1).replace(/[₹$€£¥,\s]/g, ''));
                const n2 = Number(String(c.val2).replace(/[₹$€£¥,\s]/g, ''));
                if (Number.isFinite(n1) && Number.isFinite(n2)) {
                  if (n1 >= n2) {
                    errors[`${prefix}_val`] = 'Min value must be less than Max value.';
                  }
                } else {
                  const d1 = Date.parse(String(c.val1).trim());
                  const d2 = Date.parse(String(c.val2).trim());
                  if (!Number.isNaN(d1) && !Number.isNaN(d2) && d1 >= d2) {
                    errors[`${prefix}_val`] = 'Min date must be earlier than Max date.';
                  }
                }
              }
            }
          }
        });
      });
    }

    if (!hasAtLeastOneRule && (containerRules.some((r) => r && r.field) || decisionRules.some((r) => r && r.field))) {
      hasAtLeastOneRule = true;
    }
    if (!hasAtLeastOneRule) {
      errors.conditions = 'Conditional workflows require at least 1 rule before publishing.';
    }
  }

  // Validate at least 1 stage and at least 1 approver per stage when publishing
  const stagesToCheck = (canvasLayout?.containers && canvasLayout.containers.length > 0)
    ? canvasLayout.containers.map((c, idx) => ({
        userEmails: (c.userEmails && c.userEmails.length > 0)
          ? c.userEmails
          : (uiSteps?.[idx]?.userEmails || []),
      }))
    : (uiSteps || []);

  if (!stagesToCheck || stagesToCheck.length === 0) {
    errors.steps = 'Workflow must contain at least 1 approval stage.';
  } else {
    stagesToCheck.forEach((s, idx) => {
      const emails = (s.userEmails || []).filter(Boolean);
      if (emails.length === 0) {
        errors[`step_${idx}_user`] = `Stage ${idx + 1}: At least 1 approver is required.`;
      }
    });
  }

  return errors;
};


