let serverZatcaEnabled = null;

/** Sets the runtime ZATCA flag received from the backend /auth/me endpoint. */
export const setServerZatcaEnabled = (enabled) => {
  serverZatcaEnabled = enabled === null || enabled === undefined ? null : Boolean(enabled);
};

/**
 * Returns true only when Saudi ZATCA is enabled by scanify-core (.env ENABLE_ZATCA=true)
 * or explicitly via VITE_ENABLE_ZATCA=true.
 */
export const isZatcaEnabled = () =>
  serverZatcaEnabled !== null
    ? serverZatcaEnabled
    : import.meta.env.VITE_ENABLE_ZATCA === 'true';
