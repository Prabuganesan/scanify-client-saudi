

const CORE_FIELD_LABELS = {
  customer_name: 'Customer Name',
  customer_ref_no: 'Customer Ref No',
  po_number: 'Purchase Order Number',
  reference_no: 'Reference Number',
  tracking_id: 'Tracking ID',
  branch: 'Branch',
  currency: 'Currency',
  delivery_date: 'Delivery Date',
  etd: 'ETD',
  broker: 'Broker',
  remarks: 'Remarks',
  shipping_address: 'Shipping Address',
  shipping_gstin: 'Shipping GSTIN',
  billing_address: 'Billing Address',
  billing_gstin: 'Billing GSTIN',
  warehouse: 'Warehouse',
  is_sez: 'SEZ Flag',
  subtotal: 'Subtotal',
  sub_total: 'Subtotal',
  subTotal: 'Subtotal',
  tax_amount: 'Tax Amount',
  tax_percentage: 'Tax %',
  tax_code: 'Tax Code',
  discount_amount: 'Discount',
  round_off_amount: 'Round Off',
  total_amount: 'Total Amount',
  totalAmount: 'Total Amount',
  totalTax: 'Total Tax',
  net_payable_amount: 'Net Payable',
  validation_status: 'Validation Status',
  invoice_number: 'Invoice Number',
  invoice_date: 'Invoice Date',
  invoiceNo: 'Invoice Number',
  invoiceDate: 'Invoice Date',
  dueDate: 'Due Date',
  due_date: 'Due Date',
  po_date: 'PO Date',
  purchaseOrder: 'Purchase Order Number',
  grnNumber: 'GRN Number',
  vendor_name: 'Vendor Name',
  vendor_gstin: 'Vendor GSTIN',
  cgst: 'CGST',
  sgst: 'SGST',
  igst: 'IGST',
  cgst_amount: 'CGST Amount',
  cgstAmount: 'CGST Amount',
  sgst_amount: 'SGST Amount',
  sgstAmount: 'SGST Amount',
  cgst_rate: 'CGST Rate %',
  cgstRate: 'CGST Rate %',
  sgst_rate: 'SGST Rate %',
  sgstRate: 'SGST Rate %',
  taxType: 'Tax Type',
  item_name: 'Item Name',
  description: 'Description',
  original_cost: 'Original Cost',
  date_of_purchase: 'Date of Purchase',
  useful_life_years: 'Useful Life Years',
  asset_number: 'Asset Number',
  region_code: 'Region Code',
  dept_code: 'Department Code',
  asset_code: 'Asset Code',
  major_category: 'Major Category',
  location_zone: 'Location Zone'
};

const COMMON_NESTED_LABELS = {
  'vendorDetails.name': 'Vendor Name',
  'vendorDetails.taxId': 'Vendor Tax ID / GSTIN',
  'vendorDetails.address': 'Vendor Address',
  'customerDetails.name': 'Customer Name',
  'customerDetails.taxId': 'Customer Tax ID / GSTIN',
  'customerDetails.address': 'Customer Address',
  'bankDetails.accountNumber': 'Bank Account Number',
  'bankDetails.ifsc': 'Bank IFSC',
  'bankDetails.bankName': 'Bank Name'
};

function formatFieldLabel(key) {
  if (COMMON_NESTED_LABELS[key]) return COMMON_NESTED_LABELS[key];
  if (CORE_FIELD_LABELS[key]) return CORE_FIELD_LABELS[key];

  const leafKey = key.split('.').pop() || key;
  if (CORE_FIELD_LABELS[leafKey]) return CORE_FIELD_LABELS[leafKey];

  return leafKey
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b(cgst|sgst|igst|gstin|pan|po|grn|pnr|id|etd|ftd|ifsc|sez)\b/gi, m => m.toUpperCase())
    .replace(/\b\w/g, l => l.toUpperCase())
    .trim();
}

function isConfidenceKey(k) {
  const norm = String(k || '').toLowerCase().replace(/[^a-z]/g, '');
  return (
    norm === 'accuracy' ||
    norm === 'confidence' ||
    norm === 'confidencescore' ||
    norm === 'extractionconfidence' ||
    norm === 'extractionaccuracy'
  );
}

const normalizeSchemaDataType = (rawType) => {
  const dt = String(rawType || '').trim().toLowerCase();
  if (['number', 'numeric', 'decimal', 'integer', 'int', 'float', 'currency', 'amount'].includes(dt)) {
    return 'number';
  }
  if (['date', 'datetime', 'timestamp'].includes(dt)) {
    return 'date';
  }
  if (['boolean', 'bool'].includes(dt)) {
    return 'boolean';
  }
  if (['string', 'text'].includes(dt)) {
    return 'text';
  }
  return null;
};

export function extractCabinetFields(documents, schemaConfig) {
  const rawFields = [];
  const SKIP_KEYS = new Set([
    'document_type',
    'confidence_reason',
    'raw_text',
    'text',
    'lineItems',
    'line_items',
    'status',
    'is_trashed',
    'chatId',
    'chat_id',
    'chatMessageId',
    'chat_message_id',
    'sessionId',
    'session_id',
    'question',
    'isStreamValid',
    'prompt',
    'verificationDetails',
    'verification_details',
    'checkedVerifiedBy',
    'verifiedBy',
    'receivedBy',
    'preparedBy',
    'remarks',
    'ai_response',
    'agent_id',
    'chatflowid',
    'chattype',
    'confidence_score',
    'confidence'
  ]);

  let hasExtractedDocs = false;
  let hasSchemaFields = false;

  // 1. Ingest schema field definitions for this cabinet ONLY when a schema/field config exists
  if (schemaConfig) {
    const enabledKeys = Array.isArray(schemaConfig.enabled_field_keys)
      ? schemaConfig.enabled_field_keys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const enabledSet = enabledKeys.length > 0 ? new Set(enabledKeys) : null;

    let defs = schemaConfig.field_definitions || schemaConfig.schema_json || schemaConfig.json_schema || schemaConfig.fields || null;
    if (!defs && (Array.isArray(schemaConfig.sections) || Array.isArray(schemaConfig))) {
      defs = schemaConfig;
    }
    if (typeof defs === 'string') {
      try { defs = JSON.parse(defs); } catch { /* ignore JSON parse error */ }
    }
    const pushSchemaField = (f) => {
      if (!f || typeof f !== 'object') return;
      const key = f.field_path || f.field_key || f.key || f.name;
      if (!key) return;
      if (enabledSet) {
        const candidates = [f.field_key, f.field_path, f.key, f.name].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
        if (!candidates.some((c) => enabledSet.has(c))) return;
      }
      const resolvedSchemaType = normalizeSchemaDataType(f.data_type || f.type);
      rawFields.push({
        key,
        value: resolvedSchemaType === 'number' ? 0 : (resolvedSchemaType === 'boolean' ? false : ''),
        _label: f.field_label || f.label || null,
        _type: resolvedSchemaType || 'text',
        _rules: {
          required: Boolean(f.required),
          min: f.min !== undefined && f.min !== null && f.min !== '' ? Number(f.min) : undefined,
          max: f.max !== undefined && f.max !== null && f.max !== '' ? Number(f.max) : undefined,
          pattern: f.pattern || undefined,
          enum: Array.isArray(f.enum) ? f.enum : undefined,
        }
      });
      hasSchemaFields = true;
    };

    if (defs && Array.isArray(defs.sections)) {
      defs.sections.forEach(sec => {
        if (Array.isArray(sec.fields)) {
          sec.fields.forEach(pushSchemaField);
        }
      });
    } else if (defs && Array.isArray(defs.fields)) {
      defs.fields.forEach(pushSchemaField);
    } else if (Array.isArray(defs)) {
      defs.forEach(pushSchemaField);
    }
  }

  const flatten = (obj, prefix = '') => {
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (SKIP_KEYS.has(key) || SKIP_KEYS.has(k)) continue;

      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        flatten(v, key);
      } else if (Array.isArray(v)) {
        if (v.length > 0 && typeof v[0] === 'object') {
          v.slice(0, 1).forEach(item => flatten(item, key));
        } else if (v.length > 0) {
          rawFields.push({ key, value: v });
        }
      } else {
        // Only keep fields that have real allocated values (not empty strings or nulls)
        if (v !== null && v !== undefined && String(v).trim() !== '') {
          rawFields.push({ key, value: v });
        }
      }
    }
  };

  (documents || []).forEach(doc => {
    const rawData = doc.extraction_data;
    if (!rawData) return;
    try {
      let parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;

      if (parsed && typeof parsed === 'object' && typeof parsed.text === 'string') {
        try {
          let rawText = parsed.text;
          if (rawText.includes('```json')) {
            rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
          } else if (rawText.includes('```')) {
            rawText = rawText.replace(/```/g, '').trim();
          }
          parsed = JSON.parse(rawText);
        } catch { /* ignore JSON parse error */ }
      }

      if (parsed && typeof parsed === 'object') {
        if ('scanify_document' in parsed) {
          const inner = parsed.scanify_document;
          if (inner && inner.extracted_json) {
            try {
              parsed = typeof inner.extracted_json === 'string' 
                ? JSON.parse(inner.extracted_json) 
                : inner.extracted_json;
            } catch { /* ignore JSON parse error */ }
          }
        } else if (parsed.json && typeof parsed.json === 'object') {
          parsed = parsed.json;
        }
      }

      let docObj = {};
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.documents) && parsed.documents.length > 0) {
          docObj = parsed.documents[0];
        } else if (Array.isArray(parsed) && parsed.length > 0) {
          docObj = parsed[0];
        } else {
          docObj = parsed;
        }
      }

      if (docObj && Object.keys(docObj).length > 0) {
        flatten(docObj);
        hasExtractedDocs = true;
      }
    } catch (e) {
      console.warn('Failed to parse document extraction data', e);
    }
  });

  // Strict deduplication map keyed by clean user-visible label
  const uniqueByLabel = new Map();

  // Only include Confidence score when this cabinet has configured schema fields or extracted documents
  if (hasSchemaFields || hasExtractedDocs) {
    uniqueByLabel.set('Confidence score', {
      key: 'accuracy',
      label: 'Confidence score',
      type: 'number'
    });
  }

  // 2. Add real schema / document fields
  rawFields.forEach(f => {
    // If the field is any variant of confidence / accuracy, skip (already added once above)
    if (isConfidenceKey(f.key) || isConfidenceKey(f.key.split('.').pop())) {
      return;
    }

    const label = f._label || formatFieldLabel(f.key);
    if (
      !label ||
      label === 'Vendor Details' ||
      label === 'Customer Details' ||
      label === 'Bank Details' ||
      label === 'Verification Details' ||
      label.toLowerCase().includes('chat') ||
      label === 'Checked Verified By' ||
      label === 'Session ID' ||
      label === 'Is Stream Valid'
    ) {
      return; // Skip container object labels and system chat metadata
    }

    // Deduplicate: if this label is already registered, do not re-add
    if (uniqueByLabel.has(label)) return;

    let type = 'text';
    const lowerKey = f.key.toLowerCase();
    const val = f.value;

    if (
      lowerKey.includes('branch') ||
      lowerKey.includes('ifsc') ||
      lowerKey.includes('account') ||
      lowerKey.includes('name') ||
      lowerKey.includes('code') ||
      lowerKey.includes('number') ||
      lowerKey.includes('address') ||
      lowerKey.includes('gstin') ||
      lowerKey.includes('pan') ||
      lowerKey.includes('email') ||
      lowerKey.includes('phone')
    ) {
      type = 'text';
    } else if (
      lowerKey.includes('amount') || 
      lowerKey.includes('price') || 
      lowerKey.includes('total') || 
      lowerKey.includes('subtotal') || 
      lowerKey.includes('cost') ||
      lowerKey.includes('rate') ||
      typeof val === 'number'
    ) {
      type = 'number';
    } else if (lowerKey.includes('date') || (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val))) {
      type = 'date';
    } else if (typeof val === 'boolean' || lowerKey.includes('flag') || lowerKey.startsWith('is_')) {
      type = 'boolean';
    }

    uniqueByLabel.set(label, {
      key: f.key,
      label,
      type: f._type || type,
      ...(f._rules ? { schemaRules: f._rules } : {})
    });
  });

  // Do NOT inject hardcoded DEFAULT_FALLBACK_FIELDS when a cabinet has no schema and no extracted documents
  return Array.from(uniqueByLabel.values()).sort((a, b) => {
    if (a.key === 'accuracy') return -1;
    if (b.key === 'accuracy') return 1;
    return a.label.localeCompare(b.label);
  });
}
