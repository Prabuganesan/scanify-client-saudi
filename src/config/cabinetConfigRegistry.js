import IrctcExtractionReview from '../components/documents/IrctcExtractionReview';
import IrctcDocumentSummary from '../components/documents/IrctcDocumentSummary';
import KpManishExtractionReview from '../components/documents/KpManishExtractionReview';
import KpManishDocumentSummary from '../components/documents/KpManishDocumentSummary';
import EnhancedExtractionReview from '../components/documents/EnhancedExtractionReview';
import ZatcaExtractionReview from '../components/documents/ZatcaExtractionReview';
import SilGradingReportReview from '../components/documents/SilGradingReportReview';
import SchemaDocumentSummary from '../components/documents/SchemaDocumentSummary';
import SchemaExtractionReview from '../components/documents/SchemaExtractionReview';
import { isZatcaEnabled } from './featureFlags';

export { isZatcaEnabled };

const ZATCA_STORAGE_KEY = 'scanify_cabinet_zatca_config';

/** Reads a cached per-cabinet ZATCA flag from localStorage, if present. */
export const getStoredCabinetZatcaFlag = (cabinetId, cabinetName) => {
  try {
    const map = JSON.parse(localStorage.getItem(ZATCA_STORAGE_KEY) || '{}');
    for (const key of [cabinetId, cabinetName]) {
      if (key !== undefined && key !== null && key !== '') {
        const val = map[String(key)];
        if (typeof val === 'boolean') return val;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return undefined;
};

/** Persists a per-cabinet ZATCA flag in localStorage for immediate client routing. */
export const saveStoredCabinetZatcaFlag = (cabinetId, cabinetName, enabled) => {
  try {
    const map = JSON.parse(localStorage.getItem(ZATCA_STORAGE_KEY) || '{}');
    const boolVal = Boolean(enabled);
    if (cabinetId !== undefined && cabinetId !== null && cabinetId !== '') {
      map[String(cabinetId)] = boolVal;
    }
    if (cabinetName) {
      map[String(cabinetName)] = boolVal;
    }
    localStorage.setItem(ZATCA_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage write errors
  }
};

/** Resolves whether ZATCA review UI should render for a cabinet. */
export const resolveCabinetZatcaEnabled = (cabinet, doc, featureFlags) => {
  if (!isZatcaEnabled()) return false;
  if (typeof featureFlags?.enable_zatca_validation === 'boolean') {
    return featureFlags.enable_zatca_validation;
  }
  const stored = getStoredCabinetZatcaFlag(
    cabinet?.id || cabinet?.name || doc?.cabinet,
    cabinet?.cabinet_name
  );
  return typeof stored === 'boolean' ? stored : false;
};

const INVOICE_KEYWORDS = ['invoice', 'ap_invoice', 'ap'];

const hasKeywordMatch = (cabinet, doc, localAgent, keywords) => {
  const searchStr = [
    localAgent?.agent_id,
    localAgent?.service_name,
    localAgent?.name,
    cabinet?.ai_agent_id,
    cabinet?.ai_agent_service,
    cabinet?.cabinet_name,
    doc?.cabinet
  ].join(' ').toLowerCase();

  return keywords.some(kw => searchStr.includes(kw));
};

/**
 * A central configuration registry mapping AI Agent Services
 * to their respective UI Layouts, Reports, and ERP configurations.
 * 
 * In the future, this entire JSON structure will be fetched directly 
 * from the backend Cabinet doctype via the `ui_schema` field.
 */
export const CabinetConfigurations = [
  // ──────────────────────────────────────────────
  // Saudi ZATCA Invoices (gated by VITE_ENABLE_ZATCA=true and per-cabinet toggle)
  // ──────────────────────────────────────────────
  {
    match: (cabinet, doc, _localAgent, featureFlags) =>
      resolveCabinetZatcaEnabled(cabinet, doc, featureFlags),
    config: {
      review_layout: 'ZATCA_Review',
      report_template: 'Generic_Report',
      erp_system: 'SAP'
    }
  },

  // ──────────────────────────────────────────────
  // Invoices (AP Invoice / General Invoice)
  // ──────────────────────────────────────────────
  {
    match: (cabinet, doc, localAgent) =>
      hasKeywordMatch(cabinet, doc, localAgent, INVOICE_KEYWORDS),
    config: {
      review_layout: 'Generic_Review',
      report_template: 'Generic_Report',
      erp_system: 'SAP'
    }
  },
  
  // ──────────────────────────────────────────────
  // Default — schema-driven layout for everything in Kodivian Scanify
  // ──────────────────────────────────────────────
  {
    match: () => true, 
    config: {
      // Schema-driven components handle rendering based on the cabinet's field_definitions.
      // They gracefully fall back to showing raw extracted fields when no schema is linked.
      review_layout: 'Schema_Review',
      report_template: 'Generic_Report',
      erp_system: 'None'
    }
  }
];

export const UIComponentRegistry = {
  ReviewLayouts: {
    'IRCTC_Asset': IrctcExtractionReview,
    'KP_Manish_PO': KpManishExtractionReview,
    'SIL_Grading_Report': SilGradingReportReview,
    'Generic_Review': EnhancedExtractionReview,
    'ZATCA_Review': ZatcaExtractionReview,
    'Schema_Review': SchemaExtractionReview,   // ← schema-driven default
  },
  SummaryLayouts: {
    'IRCTC_Asset': IrctcDocumentSummary,
    'KP_Manish_PO': KpManishDocumentSummary,
    'Generic_Review': SchemaDocumentSummary,   // ← schema-driven
    'ZATCA_Review': SchemaDocumentSummary,     // ← schema-driven
    'Schema_Review': SchemaDocumentSummary,    // ← schema-driven default
  }
};

export const getCabinetConfig = (cabinet, doc, localAgent, featureFlags = null) => {
  const match = CabinetConfigurations.find(c => c.match(cabinet, doc, localAgent, featureFlags));
  return match ? match.config : CabinetConfigurations[CabinetConfigurations.length - 1].config;
};

