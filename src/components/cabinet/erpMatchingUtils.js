const ERP_DISPLAY_NAMES = {
  SAP: 'SAP',
  TALLY: 'Tally',
  ORACLE_ERP: 'Oracle',
  ZOHO: 'Zoho Books',
  DYNAMICS: 'Dynamics 365',
};

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX']);
const THREE_DECIMAL_CURRENCIES = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
  SAR: 'SAR ',
  SGD: 'S$',
  AUD: 'A$',
  CAD: 'C$',
  JPY: '¥',
  CNY: '¥',
  CHF: 'CHF ',
};

export const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹) - Indian Rupee' },
  { value: 'USD', label: 'USD ($) - US Dollar' },
  { value: 'EUR', label: 'EUR (€) - Euro' },
  { value: 'GBP', label: 'GBP (£) - British Pound' },
  { value: 'AED', label: 'AED - UAE Dirham' },
  { value: 'SAR', label: 'SAR - Saudi Riyal' },
  { value: 'SGD', label: 'SGD (S$) - Singapore Dollar' },
  { value: 'AUD', label: 'AUD (A$) - Australian Dollar' },
  { value: 'CAD', label: 'CAD (C$) - Canadian Dollar' },
  { value: 'JPY', label: 'JPY (¥) - Japanese Yen' },
  { value: 'CNY', label: 'CNY (¥) - Chinese Yuan' },
  { value: 'CHF', label: 'CHF - Swiss Franc' },
];

export function getCurrencyPrecision(currency = 'INR') {
  const code = String(currency || 'INR').trim().toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 3;
  return 2;
}

export function getCurrencySymbol(currency = 'INR') {
  const code = String(currency || 'INR').trim().toUpperCase();
  if (CURRENCY_SYMBOLS[code]) return CURRENCY_SYMBOLS[code];
  try {
    const parts = new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).formatToParts(0);
    const sym = parts.find((p) => p.type === 'currency')?.value;
    if (sym) return sym;
  } catch {
    // Fallback to ISO currency code when Intl does not recognize the currency
  }
  return `${code} `;
}

export function getToleranceType(config) {
  return String(config?.tolerance_type || 'percentage').trim().toLowerCase() === 'fixed'
    ? 'fixed'
    : 'percentage';
}

/**
 * Normalize an ERP identifier (e.g. "Tally" / "TALLY") to a canonical profile key.
 */
export function normalizeErpKey(erpSystem) {
  const normalized = String(erpSystem || '').trim().toUpperCase();
  if (!normalized || normalized === 'NONE') return '';
  if (normalized.includes('TALLY')) return 'TALLY';
  if (normalized === 'SAP' || normalized.startsWith('SAP ')) return 'SAP';
  return normalized;
}

/**
 * Return the human-readable ERP label used in descriptions.
 */
export function getErpDisplayName(erpSystem) {
  const key = normalizeErpKey(erpSystem);
  return ERP_DISPLAY_NAMES[key] || key || 'ERP';
}

/**
 * Return a clean unconfigured matching profile for an ERP system.
 */
export function buildEmptyErpProfile() {
  return {
    enable_three_way_matching: 0,
    three_way_match_config: {
      enable_tolerances: false,
      tolerance_type: 'percentage',
      price_tolerance_pct: 0,
      amount_tolerance_pct: 0,
      quantity_tolerance_pct: 0,
      price_tolerance: 0,
      amount_tolerance: 0,
      quantity_tolerance: 0,
    },
    enable_two_way_matching: 0,
    two_way_match_config: {
      enable_tolerances: false,
      tolerance_type: 'percentage',
      price_tolerance_pct: 0,
      amount_tolerance_pct: 0,
      quantity_tolerance_pct: 0,
      price_tolerance: 0,
      amount_tolerance: 0,
      quantity_tolerance: 0,
    },
  };
}

/**
 * Normalize a per-ERP profile while enforcing mutual exclusion.
 */
export function normalizeErpProfile(profile) {
  const empty = buildEmptyErpProfile();
  if (!profile || typeof profile !== 'object') return empty;

  const threeWayOn = Number(Boolean(profile.enable_three_way_matching));
  const twoWayOn = threeWayOn ? 0 : Number(Boolean(profile.enable_two_way_matching));

  return {
    enable_three_way_matching: threeWayOn,
    three_way_match_config: {
      ...empty.three_way_match_config,
      ...(profile.three_way_match_config || {}),
    },
    enable_two_way_matching: twoWayOn,
    two_way_match_config: {
      ...empty.two_way_match_config,
      ...(profile.two_way_match_config || {}),
    },
  };
}

/**
 * Determine whether line-level matching tolerance thresholds are enabled.
 */
export function isThresholdEnabled(config) {
  const tolType = getToleranceType(config);
  const hasPositive = tolType === 'fixed'
    ? (
      Number(config?.price_tolerance || 0) > 0 ||
      Number(config?.amount_tolerance || 0) > 0 ||
      Number(config?.quantity_tolerance || 0) > 0
    )
    : (
      Number(config?.price_tolerance_pct || 0) > 0 ||
      Number(config?.amount_tolerance_pct || 0) > 0 ||
      Number(config?.quantity_tolerance_pct || 0) > 0
    );

  return Boolean(
    config?.enable_tolerances !== false && (
      config?.enable_tolerances ||
      hasPositive
    )
  );
}

/**
 * Normalize tolerance config values before saving to the API.
 */
export function normalizeMatchConfig(config) {
  const tolType = getToleranceType(config);
  return {
    ...config,
    tolerance_type: tolType,
    enable_tolerances: isThresholdEnabled(config),
    price_tolerance_pct: Number(config?.price_tolerance_pct || 0),
    amount_tolerance_pct: Number(config?.amount_tolerance_pct || 0),
    quantity_tolerance_pct: Number(config?.quantity_tolerance_pct || 0),
    price_tolerance: Number(config?.price_tolerance || 0),
    amount_tolerance: Number(config?.amount_tolerance || 0),
    quantity_tolerance: Number(config?.quantity_tolerance || 0),
  };
}

function countDecimals(num) {
  const str = String(num);
  if (str.includes('e-')) {
    const [base, exp] = str.split('e-');
    const baseDecimals = base.includes('.') ? base.split('.')[1].length : 0;
    return baseDecimals + Number(exp);
  }
  const parts = str.split('.');
  return parts.length > 1 ? parts[1].length : 0;
}

/**
 * Validate active tolerance inputs for a matching config.
 */
export function validateMatchConfig(config, currency = 'INR') {
  const errors = {};
  if (!isThresholdEnabled(config)) {
    return { valid: true, errors };
  }

  const tolType = getToleranceType(config);
  const effectiveCurrency = String(config?.currency || currency || 'INR').trim().toUpperCase();
  const currencyPrecision = getCurrencyPrecision(effectiveCurrency);

  const fields = tolType === 'fixed'
    ? [
      { key: 'price_tolerance', label: 'Unit Price Tolerance', maxDecimals: currencyPrecision },
      { key: 'amount_tolerance', label: 'Line Total Amount Tolerance', maxDecimals: currencyPrecision },
      { key: 'quantity_tolerance', label: 'Quantity Tolerance', maxDecimals: 4 },
    ]
    : [
      { key: 'price_tolerance_pct', label: 'Unit Price Tolerance (%)', max: 100, maxDecimals: 4 },
      { key: 'amount_tolerance_pct', label: 'Line Total Amount Tolerance (%)', max: 100, maxDecimals: 4 },
      { key: 'quantity_tolerance_pct', label: 'Quantity Tolerance (%)', max: 100, maxDecimals: 4 },
    ];

  for (const field of fields) {
    const raw = config?.[field.key];
    if (raw === '' || raw === null || raw === undefined) {
      errors[field.key] = `${field.label} is required (enter 0 for strict matching).`;
      continue;
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      errors[field.key] = `${field.label} must be a valid number.`;
      continue;
    }
    if (num < 0) {
      errors[field.key] = `${field.label} cannot be negative.`;
      continue;
    }
    if (field.max !== undefined && num > field.max) {
      errors[field.key] = `${field.label} must be between 0 and ${field.max}.`;
      continue;
    }
    if (field.maxDecimals !== undefined && countDecimals(num) > field.maxDecimals) {
      errors[field.key] = `${field.label} supports at most ${field.maxDecimals} decimal places.`;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Seed per-ERP matching profiles on initial cabinet load if not yet recorded.
 */
export function initErpMatchProfiles(state) {
  const rawProfiles = state?.erp_match_profiles && typeof state.erp_match_profiles === 'object' && !Array.isArray(state.erp_match_profiles)
    ? state.erp_match_profiles
    : {};
  const normalizedProfiles = {};

  for (const [k, v] of Object.entries(rawProfiles)) {
    const key = normalizeErpKey(k);
    if (key) normalizedProfiles[key] = normalizeErpProfile(v);
  }

  const activeKey = normalizeErpKey(state?.erp_system);
  if (activeKey && !normalizedProfiles[activeKey]) {
    normalizedProfiles[activeKey] = normalizeErpProfile(state);
  }

  return {
    ...state,
    erp_match_profiles: normalizedProfiles,
  };
}

/**
 * Synchronize the currently selected ERP's active matching fields into erp_match_profiles.
 */
export function syncActiveProfile(state) {
  const activeKey = normalizeErpKey(state?.erp_system);
  if (!activeKey) return state;

  return {
    ...state,
    erp_match_profiles: {
      ...(state.erp_match_profiles || {}),
      [activeKey]: {
        enable_three_way_matching: Number(Boolean(state.enable_three_way_matching)),
        three_way_match_config: {
          ...buildEmptyErpProfile().three_way_match_config,
          ...(state.three_way_match_config || {}),
        },
        enable_two_way_matching: Number(Boolean(state.enable_two_way_matching)),
        two_way_match_config: {
          ...buildEmptyErpProfile().two_way_match_config,
          ...(state.two_way_match_config || {}),
        },
      },
    },
  };
}

/**
 * Toggle 3-Way or 2-Way matching while enforcing mutual exclusivity between both modes.
 */
export function applyMatchingModeToggle(state, mode) {
  const isThreeWay = mode === 'three_way';
  const enableKey = isThreeWay ? 'enable_three_way_matching' : 'enable_two_way_matching';
  const oppositeEnableKey = isThreeWay ? 'enable_two_way_matching' : 'enable_three_way_matching';
  const stageKey = isThreeWay ? 'three_way_match' : 'two_way_match';
  const oppositeStageKey = isThreeWay ? 'two_way_match' : 'three_way_match';

  const nextVal = Number(state[enableKey]) ? 0 : 1;
  const currStages = state.fraud_detection_config?.enabled_stages || [];
  const baseStages = currStages.filter(
    (s) => s !== stageKey && (nextVal ? s !== oppositeStageKey : true)
  );
  const nextStages = nextVal ? [...baseStages, stageKey] : baseStages;

  return syncActiveProfile({
    ...state,
    [enableKey]: nextVal,
    ...(nextVal ? { [oppositeEnableKey]: 0 } : {}),
    fraud_detection_config: {
      ...state.fraud_detection_config,
      enabled_stages: nextStages,
    },
  });
}

/**
 * Update a tolerance config object and keep the active ERP profile synchronized.
 */
export function updateErpToleranceConfig(state, configField, updater) {
  const currentConfig = state[configField] || {};
  return syncActiveProfile({
    ...state,
    [configField]: updater(currentConfig),
  });
}

/**
 * Switch the cabinet ERP system while preserving separate matching settings per ERP.
 */
export function switchErpSystem(state, nextErp) {
  const prevKey = normalizeErpKey(state?.erp_system);
  const nextKey = normalizeErpKey(nextErp);
  if (prevKey === nextKey && String(state?.erp_system || '') === String(nextErp || '')) {
    return state;
  }

  const synced = prevKey ? syncActiveProfile(state) : state;
  const profiles = { ...(synced.erp_match_profiles || {}) };

  const targetProfile = nextKey && profiles[nextKey]
    ? normalizeErpProfile(profiles[nextKey])
    : buildEmptyErpProfile();

  const currStages = state.fraud_detection_config?.enabled_stages || [];
  const baseStages = currStages.filter((s) => s !== 'three_way_match' && s !== 'two_way_match');
  const nextStages = targetProfile.enable_three_way_matching
    ? [...baseStages, 'three_way_match']
    : (targetProfile.enable_two_way_matching ? [...baseStages, 'two_way_match'] : baseStages);

  return {
    ...state,
    erp_system: nextErp || '',
    enable_three_way_matching: targetProfile.enable_three_way_matching,
    three_way_match_config: { ...targetProfile.three_way_match_config },
    enable_two_way_matching: targetProfile.enable_two_way_matching,
    two_way_match_config: { ...targetProfile.two_way_match_config },
    erp_match_profiles: profiles,
    fraud_detection_config: {
      ...state.fraud_detection_config,
      enabled_stages: nextStages,
    },
  };
}

/**
 * Normalize all stored ERP profiles right before saving to the API.
 */
export function prepareErpProfilesForSave(state) {
  const synced = syncActiveProfile(state);
  const rawProfiles = synced?.erp_match_profiles || {};
  const prepared = {};

  for (const [k, profile] of Object.entries(rawProfiles)) {
    const key = normalizeErpKey(k);
    if (!key) continue;
    const norm = normalizeErpProfile(profile);
    prepared[key] = {
      enable_three_way_matching: Boolean(norm.enable_three_way_matching),
      three_way_match_config: normalizeMatchConfig(norm.three_way_match_config),
      enable_two_way_matching: Boolean(norm.enable_two_way_matching),
      two_way_match_config: normalizeMatchConfig(norm.two_way_match_config),
    };
  }

  return prepared;
}

/**
 * Resolves the effective tolerance thresholds and enabled flag for verification UI display.
 * Honors explicit `enable_tolerances: true` even when all percentages are 0%.
 */
export function resolveDisplayTolerances(cabMatchConfig, fallbackTolerances = null) {
  if (cabMatchConfig && typeof cabMatchConfig === 'object') {
    const isCabEnabled = isThresholdEnabled(cabMatchConfig);
    const tolType = getToleranceType(cabMatchConfig);
    const currency = String(cabMatchConfig.currency || fallbackTolerances?.currency || 'INR').trim().toUpperCase();
    const priceTol = isCabEnabled
      ? Number(tolType === 'fixed'
        ? (cabMatchConfig.price_tolerance ?? cabMatchConfig.priceTol ?? 0)
        : (cabMatchConfig.price_tolerance_pct ?? cabMatchConfig.priceTolPct ?? 0))
      : 0;
    const amountTol = isCabEnabled
      ? Number(tolType === 'fixed'
        ? (cabMatchConfig.amount_tolerance ?? cabMatchConfig.amountTol ?? 0)
        : (cabMatchConfig.amount_tolerance_pct ?? cabMatchConfig.amountTolPct ?? 0))
      : 0;
    const quantityTol = isCabEnabled
      ? Number(tolType === 'fixed'
        ? (cabMatchConfig.quantity_tolerance ?? cabMatchConfig.quantityTol ?? 0)
        : (cabMatchConfig.quantity_tolerance_pct ?? cabMatchConfig.quantityTolPct ?? 0))
      : 0;

    return {
      hasTolerances: isCabEnabled,
      toleranceType: tolType,
      currency,
      effectiveTolerances: {
        priceTol,
        amountTol,
        quantityTol,
        priceTolPct: tolType === 'percentage' ? priceTol : 0,
        amountTolPct: tolType === 'percentage' ? amountTol : 0,
        quantityTolPct: tolType === 'percentage' ? quantityTol : 0,
      },
    };
  }

  const fb = fallbackTolerances && typeof fallbackTolerances === 'object' ? fallbackTolerances : {};
  const tolType = String(fb.toleranceType || fb.tolerance_type || 'percentage').trim().toLowerCase() === 'fixed' ? 'fixed' : 'percentage';
  const currency = String(fb.currency || 'INR').trim().toUpperCase();
  const rawPrice = Number(tolType === 'fixed' ? (fb.priceTol ?? fb.price_tolerance ?? 0) : (fb.priceTolPct ?? fb.price_tolerance_pct ?? fb.priceTol ?? 0));
  const rawAmount = Number(tolType === 'fixed' ? (fb.amountTol ?? fb.amount_tolerance ?? 0) : (fb.amountTolPct ?? fb.amount_tolerance_pct ?? fb.amountTol ?? 0));
  const rawQty = Number(tolType === 'fixed' ? (fb.quantityTol ?? fb.quantity_tolerance ?? 0) : (fb.quantityTolPct ?? fb.quantity_tolerance_pct ?? fb.quantityTol ?? 0));
  const hasPositive = rawPrice > 0 || rawAmount > 0 || rawQty > 0;
  const isFallbackEnabled = fb.enabled === true || (fb.enabled !== false && hasPositive);

  return {
    hasTolerances: isFallbackEnabled,
    toleranceType: tolType,
    currency,
    effectiveTolerances: {
      priceTol: isFallbackEnabled ? rawPrice : 0,
      amountTol: isFallbackEnabled ? rawAmount : 0,
      quantityTol: isFallbackEnabled ? rawQty : 0,
      priceTolPct: isFallbackEnabled && tolType === 'percentage' ? rawPrice : 0,
      amountTolPct: isFallbackEnabled && tolType === 'percentage' ? rawAmount : 0,
      quantityTolPct: isFallbackEnabled && tolType === 'percentage' ? rawQty : 0,
    },
  };
}

/**
 * Checks whether stored matching tolerances differ from the current cabinet match config,
 * including transitions of `enable_tolerances`, `tolerance_type`, or threshold values.
 */
export function hasStoredToleranceMismatch(storedTol, cabMatchConfig) {
  const { hasTolerances: isCabTolEnabled, toleranceType: cabType, currency: cabCurrency, effectiveTolerances } = resolveDisplayTolerances(cabMatchConfig || {});
  const stored = storedTol && typeof storedTol === 'object' ? storedTol : {};
  const storedType = String(stored.toleranceType || stored.tolerance_type || 'percentage').trim().toLowerCase() === 'fixed' ? 'fixed' : 'percentage';
  const enabledChanged = stored.enabled !== undefined && Boolean(stored.enabled) !== isCabTolEnabled;

  const storedPrice = storedType === 'fixed' ? Number(stored.priceTol ?? 0) : Number(stored.priceTolPct ?? stored.priceTol ?? 0);
  const storedAmt = storedType === 'fixed' ? Number(stored.amountTol ?? 0) : Number(stored.amountTolPct ?? stored.amountTol ?? 0);
  const storedQty = storedType === 'fixed' ? Number(stored.quantityTol ?? 0) : Number(stored.quantityTolPct ?? stored.quantityTol ?? 0);

  const storedCurrency = String(stored.currency || cabType === 'fixed' ? (stored.currency || 'INR') : cabCurrency).trim().toUpperCase();

  return (
    enabledChanged ||
    storedType !== cabType ||
    (cabType === 'fixed' && storedCurrency !== cabCurrency) ||
    storedPrice !== effectiveTolerances.priceTol ||
    storedAmt !== effectiveTolerances.amountTol ||
    storedQty !== effectiveTolerances.quantityTol
  );
}
