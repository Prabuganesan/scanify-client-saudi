export const PENDING_TRASH_UNDO_KEY = 'scanify_pending_trash_undo';
export const TRASH_UNDO_DURATION_MS = 8 * 1000;

/**
 * Persists a temporary trash-undo payload in sessionStorage with a short expiry.
 */
export function savePendingTrashUndo(ids, msg) {
    if (!Array.isArray(ids) || ids.length === 0) return null;
    const payload = {
        ids,
        msg: msg || `${ids.length} document${ids.length === 1 ? '' : 's'} moved to trash.`,
        expiresAt: Date.now() + TRASH_UNDO_DURATION_MS,
    };
    try {
        sessionStorage.setItem(PENDING_TRASH_UNDO_KEY, JSON.stringify(payload));
    } catch {
        // Ignore storage quota / private mode errors
    }
    return payload;
}

/**
 * Reads any stored trash-undo payload without mutating React state during render.
 */
export function readPendingTrashUndo() {
    try {
        const raw = sessionStorage.getItem(PENDING_TRASH_UNDO_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.ids) || parsed.ids.length === 0) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

/**
 * Clears the persisted trash-undo payload once undone, dismissed, or expired.
 */
export function clearPendingTrashUndo() {
    try {
        sessionStorage.removeItem(PENDING_TRASH_UNDO_KEY);
    } catch {
        // Ignore storage errors
    }
}
