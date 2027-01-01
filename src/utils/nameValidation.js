export const WORKSPACE_DUPLICATE_ERROR = 'Workspace name already exists.';
export const CABINET_DUPLICATE_ERROR = 'A cabinet with this name already exists in this workspace.';

export function normalizeEntityName(name) {
  if (typeof name === 'string') return name.trim();
  if (name === null || name === undefined) return '';
  return String(name).trim();
}

export function normalizeNameForComparison(name) {
  return normalizeEntityName(name).toLowerCase();
}

export function isDuplicateName(candidate, existingNames = []) {
  const target = normalizeNameForComparison(candidate);
  if (!target) return false;
  for (const existing of existingNames) {
    if (normalizeNameForComparison(existing) === target) {
      return true;
    }
  }
  return false;
}
