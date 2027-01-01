export const STANDARD_METADATA_FIELDS = [
  { key: 'accuracy', label: 'Extraction Confidence Score' },
  { key: 'vendor_name', label: 'Vendor Name' },
  { key: 'invoice_amount', label: 'Invoice Amount' },
  { key: 'department', label: 'Department' },
  { key: 'gstin', label: 'GSTIN' },
  { key: 'invoice_date', label: 'Invoice Date' },
  { key: 'due_date', label: 'Due Date' },
  { key: 'currency', label: 'Currency' }
];

export const TEXT_OPERATORS = [
  { value: '=', label: 'contains exact' },
  { value: '!=', label: 'does not equal' },
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: 'does not contain' },
  { value: 'starts_with', label: 'starts with' },
  { value: 'ends_with', label: 'ends with' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' },
  { value: 'in', label: 'is in list' }
];

export const NUMERIC_OPERATORS = [
  { value: '=', label: 'equals' },
  { value: '!=', label: 'does not equal' },
  { value: '>', label: 'is greater than' },
  { value: '<', label: 'is less than' },
  { value: '>=', label: 'is greater or equal to' },
  { value: '<=', label: 'is less or equal to' },
  { value: 'between', label: 'is between' }
];

export const getFieldLabel = (key) => STANDARD_METADATA_FIELDS.find(f => f.key === key)?.label || key;
export const getOperatorLabel = (val) => {
  const op = [...TEXT_OPERATORS, ...NUMERIC_OPERATORS].find(o => o.value === val);
  return op ? op.label : val;
};

const FIELD_ALIASES = {
  accuracy: ['accuracy', 'confidence', 'confidencescore', 'confidence_score', 'extractionaccuracy', 'extractionconfidence', 'extractionconfidencescore'],
  confidence: ['confidence', 'accuracy', 'confidencescore', 'confidence_score', 'extractionaccuracy', 'extractionconfidence', 'extractionconfidencescore'],
  confidencescore: ['confidencescore', 'confidence_score', 'accuracy', 'confidence', 'extractionaccuracy', 'extractionconfidence', 'extractionconfidencescore'],
  totalamount: ['totalamount', 'grandtotal', 'invoicetotal', 'netamount', 'netpayableamount', 'total', 'invoiceamount'],
  invoiceamount: ['invoiceamount', 'totalamount', 'grandtotal', 'invoicetotal', 'netamount', 'total'],
  subtotal: ['subtotal', 'subtotalamount', 'taxableamount'],
  taxamount: ['taxamount', 'totaltax', 'tax', 'totaltaxamount', 'vatamount', 'gstamount'],
  invoicenumber: ['invoicenumber', 'invoiceno', 'billno', 'billnumber', 'invno'],
  invoicedate: ['invoicedate', 'date', 'billdate'],
  duedate: ['duedate', 'paymentduedate'],
  ponumber: ['ponumber', 'purchaseorder', 'orderno', 'customerrefno'],
  vendorname: ['vendorname', 'suppliername', 'vendor', 'supplier'],
  vendorgstin: ['vendorgstin', 'suppliergstin', 'gstin', 'taxid'],
  gstin: ['gstin', 'vendorgstin', 'suppliergstin', 'taxid'],
  customername: ['customername', 'clientname', 'buyername'],
  customergstin: ['customergstin', 'clientgstin', 'buyergstin']
};

const normalizeKey = (str) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const resolveFieldValue = (data, path) => {
  if (!data || !path) return '';
  if (data[path] !== undefined && data[path] !== null) return data[path];

  if (typeof path === 'string' && path.includes('.')) {
    const parts = path.split('.');
    let cur = data;
    let ok = true;
    for (const p of parts) {
      if (cur === null || cur === undefined) { ok = false; break; }
      cur = cur[p];
    }
    if (ok && cur !== undefined && cur !== null) return cur;
  }

  const normTarget = normalizeKey(path);
  const aliasList = FIELD_ALIASES[normTarget] || [normTarget];

  for (const k of Object.keys(data)) {
    const normK = normalizeKey(k);
    if (normK === normTarget || aliasList.includes(normK)) {
      const val = data[k];
      if (val !== undefined && val !== null && val !== '') return val;
    }
  }

  if (data.vendorDetails && typeof data.vendorDetails === 'object') {
    if ((normTarget === 'vendorname' || aliasList.includes('vendorname')) && data.vendorDetails.name) return data.vendorDetails.name;
    if ((normTarget === 'vendorgstin' || normTarget === 'gstin' || aliasList.includes('vendorgstin')) && data.vendorDetails.taxId) return data.vendorDetails.taxId;
  }
  if (data.customerDetails && typeof data.customerDetails === 'object') {
    if ((normTarget === 'customername' || aliasList.includes('customername')) && data.customerDetails.name) return data.customerDetails.name;
    if ((normTarget === 'customergstin' || aliasList.includes('customergstin')) && data.customerDetails.taxId) return data.customerDetails.taxId;
  }

  if (Array.isArray(data.fields)) {
    for (const f of data.fields) {
      const fKey = normalizeKey(f.key || f.name || f.label);
      if (fKey === normTarget || aliasList.includes(fKey)) {
        if (f.value !== undefined && f.value !== null && f.value !== '') return f.value;
      }
    }
  }

  return '';
};

export const evaluateRule = (rule, extractionData = {}) => {
  const fieldLabel = getFieldLabel(rule.field);
  const rawValue = resolveFieldValue(extractionData, rule.field);
  const fieldValue = rawValue === null || rawValue === undefined ? '' : String(rawValue).trim();
  const operator = (rule.operator || '=').toLowerCase();
  const conditionValue = String(rule.value || '').trim();

  let passed = false;
  let explanation = '';
  let operatorLabel = getOperatorLabel(rule.operator);

  switch (operator) {
    case 'is_empty':
      passed = fieldValue === '';
      explanation = passed ? 'Field is empty.' : `Expected empty field, but actual value is "${fieldValue}".`;
      break;
    case 'is_not_empty':
      passed = fieldValue !== '';
      explanation = passed ? `Field is not empty (actual value: "${fieldValue}").` : 'Expected field to contain a value, but it is empty.';
      break;
    case '=':
      passed = fieldValue.toLowerCase() === conditionValue.toLowerCase();
      explanation = passed 
        ? `Actual value "${fieldValue}" equals expected "${conditionValue}".` 
        : `Actual value "${fieldValue}" does not equal expected "${conditionValue}".`;
      break;
    case '!=':
      passed = fieldValue.toLowerCase() !== conditionValue.toLowerCase();
      explanation = passed 
        ? `Actual value "${fieldValue}" is not equal to expected "${conditionValue}".` 
        : `Actual value "${fieldValue}" is equal to "${conditionValue}".`;
      break;
    case 'contains':
      passed = fieldValue.toLowerCase().includes(conditionValue.toLowerCase());
      explanation = passed 
        ? `Actual value "${fieldValue}" contains expected "${conditionValue}".` 
        : `Actual value "${fieldValue}" does not contain expected "${conditionValue}".`;
      break;
    case 'not_contains':
      passed = !fieldValue.toLowerCase().includes(conditionValue.toLowerCase());
      explanation = passed 
        ? `Actual value "${fieldValue}" does not contain expected "${conditionValue}".` 
        : `Actual value "${fieldValue}" contains expected "${conditionValue}".`;
      break;
    case 'starts_with':
      passed = fieldValue.toLowerCase().startsWith(conditionValue.toLowerCase());
      explanation = passed 
        ? `Actual value "${fieldValue}" starts with expected "${conditionValue}".` 
        : `Actual value "${fieldValue}" does not start with expected "${conditionValue}".`;
      break;
    case 'ends_with':
      passed = fieldValue.toLowerCase().endsWith(conditionValue.toLowerCase());
      explanation = passed 
        ? `Actual value "${fieldValue}" ends with expected "${conditionValue}".` 
        : `Actual value "${fieldValue}" does not end with expected "${conditionValue}".`;
      break;
    case 'in': {
      const allowed = conditionValue.split(',').map(v => v.trim().toLowerCase());
      passed = allowed.includes(fieldValue.toLowerCase());
      explanation = passed 
        ? `Actual value "${fieldValue}" is in the allowed list [${conditionValue}].` 
        : `Actual value "${fieldValue}" is not in the allowed list [${conditionValue}].`;
      break;
    }
    case 'between': {
      const hasVal1Val2 =
        rule.val1 !== undefined && rule.val1 !== null && String(rule.val1).trim() !== '' &&
        rule.val2 !== undefined && rule.val2 !== null && String(rule.val2).trim() !== '';
      const rawParts = hasVal1Val2
        ? [String(rule.val1).trim(), String(rule.val2).trim()]
        : conditionValue.split(',').map(v => v.trim()).filter(Boolean);

      const bounds = rawParts.map(v => parseFloat(String(v).replace(/[^0-9.-]+/g, '')));
      const cleanField = String(fieldValue).replace(/[^0-9.-]+/g, '');
      const numVal = parseFloat(cleanField);

      if (rawParts.length >= 2 && isNaN(bounds[0]) && isNaN(bounds[1])) {
        const dField = Date.parse(fieldValue);
        const d1 = Date.parse(rawParts[0]);
        const d2 = Date.parse(rawParts[1]);
        if (!Number.isNaN(dField) && !Number.isNaN(d1) && !Number.isNaN(d2)) {
          const minD = Math.min(d1, d2);
          const maxD = Math.max(d1, d2);
          passed = dField >= minD && dField <= maxD;
          explanation = passed
            ? `Actual date "${fieldValue}" is between "${rawParts[0]}" and "${rawParts[1]}".`
            : `Actual date "${fieldValue}" is not between "${rawParts[0]}" and "${rawParts[1]}".`;
          break;
        }
      }

      if (isNaN(numVal)) {
        passed = false;
        explanation = `Actual value "${fieldValue}" is not a valid number.`;
      } else if (bounds.length < 2 || isNaN(bounds[0]) || isNaN(bounds[1])) {
        passed = false;
        explanation = `Invalid target bounds configured: [${rawParts.join(', ') || conditionValue}].`;
      } else {
        const min = Math.min(bounds[0], bounds[1]);
        const max = Math.max(bounds[0], bounds[1]);
        passed = numVal >= min && numVal <= max;
        explanation = passed
          ? `Actual value ${numVal} is between ${min} and ${max}.`
          : `Actual value ${numVal} is not between ${min} and ${max}.`;
      }
      break;
    }
    default: {
      const cleanField = String(fieldValue).replace(/[^0-9.-]+/g, '');
      const cleanCond = String(conditionValue).replace(/[^0-9.-]+/g, '');
      const numVal = parseFloat(cleanField);
      const numCond = parseFloat(cleanCond);
      if (isNaN(numVal)) {
        passed = false;
        explanation = `Actual value "${fieldValue}" is not a number.`;
      } else if (isNaN(numCond)) {
        passed = false;
        explanation = `Configured criteria value "${conditionValue}" is not a number.`;
      } else {
        if (operator === '>') {
          passed = numVal > numCond;
          explanation = passed ? `Actual ${numVal} is greater than ${numCond}.` : `Actual ${numVal} is not greater than ${numCond}.`;
        } else if (operator === '<') {
          passed = numVal < numCond;
          explanation = passed ? `Actual ${numVal} is less than ${numCond}.` : `Actual ${numVal} is not less than ${numCond}.`;
        } else if (operator === '>=') {
          passed = numVal >= numCond;
          explanation = passed ? `Actual ${numVal} is greater or equal to ${numCond}.` : `Actual ${numVal} is not greater or equal to ${numCond}.`;
        } else if (operator === '<=') {
          passed = numVal <= numCond;
          explanation = passed ? `Actual ${numVal} is less or equal to ${numCond}.` : `Actual ${numVal} is not less or equal to ${numCond}.`;
        }
      }
      break;
    }
  }

  return {
    fieldLabel,
    operatorLabel,
    expected: conditionValue,
    actual: fieldValue || '(empty)',
    passed,
    explanation
  };
};
