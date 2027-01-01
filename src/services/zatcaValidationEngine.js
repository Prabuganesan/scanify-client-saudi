/**
 * ZATCA E-Invoicing (FATOORA) Phase 1 & Phase 2 Validation Engine
 * 
 * Provides comprehensive standalone business document validation for Saudi e-invoices:
 * 1. Rule 1: Incorrect seller VAT number (15 digits, starts/ends with 3)
 * 2. Rule 2: Invalid buyer VAT number (B2B vs B2C rules)
 * 3. Rule 3: Missing buyer name (Mandatory for Standard B2B)
 * 4. Rule 4: Incorrect invoice date / format (ISO 8601 YYYY-MM-DD + time)
 * 5. Rule 5: Incorrect invoice type (Standard 0100000, Simplified 0200000; Proforma strictly rejected)
 * 6. Rule 6: VAT calculation mismatch (Taxable base × 15%, line items sum, grand total)
 * 7. Rule 7: Incorrect VAT rate (Standard 15%, Zero 0%, Exempt 0%)
 * 8. Rule 8: Missing supply date (Mandatory where supply differs from invoice date)
 * 9. Rule 9: Missing invoice UUID (RFC 4122 v4)
 * 10. Rule 10: Incorrect invoice counter (ICV sequential integer)
 * 11. Rule 11: Missing previous invoice hash (PIH Base64 SHA-256)
 * 12. Rule 12: Missing or invalid QR code (Base64 TLV Tag 1-9 parsing & cross-verification)
 * 13. Rule 13: Incorrect customer address (Saudi National Address: 4-digit Building, 5-digit Postal Code)
 * 14. Rule 14: Missing original invoice reference (Credit/Debit notes)
 * 15. Rule 15: Incorrect XML / data structure (UBL 2.1 mandatory nodes)
 */

import { parseAmount, roundDecimal, isAmountEqual } from './invoiceValidationEngine.js';

// KSA Standard VAT rate (15% since July 1, 2020)
export const KSA_STANDARD_VAT_RATE = 15.0;

// Valid KSA VAT Rates
export const VALID_KSA_VAT_RATES = [15.0, 0.0];

// Recognized Invoice Types under ZATCA
export const ZATCA_INVOICE_TYPES = {
  STANDARD: '0100000',       // Standard Tax Invoice (B2B / B2G) - Clearance
  SIMPLIFIED: '0200000',     // Simplified Tax Invoice (B2C) - Reporting
  CREDIT_NOTE: '381',        // Credit Note
  DEBIT_NOTE: '383',         // Debit Note
  TAX_INVOICE_CODE: '388'    // UBL code for Invoice
};

/**
 * Formats amount in Saudi Riyal (SAR / ﷼)
 * @param {number} num 
 * @returns {string}
 */
export function formatSarCurrency(num) {
  if (num === null || num === undefined || isNaN(num)) return '0.00 SAR';
  return Number(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' SAR';
}

/**
 * Validates a Saudi 15-digit VAT number.
 * Format:
 * - Exactly 15 digits
 * - Starts with '3' (Saudi Arabia country code in GCC VAT framework)
 * - Ends with '3' (VAT tax identifier)
 * - Digits 2-9: Enterprise serial number
 * - Digit 10: Check digit (Luhn/Modulo-10)
 * - Digits 11-14: Branch/subsidiary code
 * 
 * @param {string|number} vat 
 * @returns {{ valid: boolean, cleanVat: string, error?: string }}
 */
export function validateZatcaVatNumber(vat) {
  if (!vat) {
    return { valid: false, cleanVat: '', error: 'VAT number is empty.' };
  }

  const clean = String(vat).replace(/[^0-9]/g, '');

  if (clean.length !== 15) {
    return {
      valid: false,
      cleanVat: clean,
      error: `VAT number must be exactly 15 digits (provided: ${clean.length} digits).`
    };
  }

  if (!clean.startsWith('3')) {
    return {
      valid: false,
      cleanVat: clean,
      error: `VAT number must start with '3' (Saudi country identifier, provided: '${clean[0]}').`
    };
  }

  if (!clean.endsWith('3')) {
    return {
      valid: false,
      cleanVat: clean,
      error: `VAT number must end with '3' (VAT tax type identifier, provided: '${clean[14]}').`
    };
  }

  // Modulo-10 checksum validation on the 10th digit
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let digit = parseInt(clean[i], 10);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  const expectedCheckDigit = (10 - (sum % 10)) % 10;
  const actualCheckDigit = parseInt(clean[9], 10);

  // Note: Some legacy TIN numbers have variations in check-digit mapping, so we flag as soft warning if modulo differs
  const isCheckDigitAccurate = actualCheckDigit === expectedCheckDigit;

  return {
    valid: true,
    cleanVat: clean,
    isCheckDigitAccurate,
    expectedCheckDigit,
    actualCheckDigit
  };
}

/**
 * Validates Saudi National Address fields.
 * Required fields:
 * - Building Number: 4 digits
 * - Street Name
 * - District
 * - City
 * - Postal Code: 5 digits
 * 
 * @param {Object} address 
 * @returns {{ valid: boolean, missingFields: string[], errors: string[] }}
 */
export function validateSaudiAddress(address = {}) {
  const errors = [];
  const missingFields = [];

  const buildingNo = String(address.building_number || address.building_no || address.buildingNo || '').trim();
  const street = String(address.street || address.street_name || address.streetName || '').trim();
  const district = String(address.district || address.subdivision || '').trim();
  const city = String(address.city || address.cityName || '').trim();
  const postalCode = String(address.postal_code || address.postalCode || address.zip || '').trim();
  const fullAddress = String(address.full_address || address.address || '').trim();

  // If parsed components are available:
  if (!buildingNo && !postalCode && fullAddress) {
    // Attempt to extract building number and postal code from raw text
    const postalMatch = fullAddress.match(/\b([1-9][0-9]{4})\b/);
    const buildingMatch = fullAddress.match(/\b([0-9]{4})\b/);
    if (!postalMatch) {
      missingFields.push('postal_code');
      errors.push('Saudi Postal Code (5 digits) could not be detected in address.');
    }
    if (!buildingMatch) {
      missingFields.push('building_number');
      errors.push('Saudi 4-digit Building Number could not be detected in address.');
    }
  } else {
    if (!buildingNo) {
      missingFields.push('building_number');
      errors.push('Building Number is required for Saudi National Address.');
    } else if (!/^[0-9]{4}$/.test(buildingNo)) {
      errors.push(`Building Number must be exactly 4 digits (provided: '${buildingNo}').`);
    }

    if (!postalCode) {
      missingFields.push('postal_code');
      errors.push('Postal Code is required for Saudi National Address.');
    } else if (!/^[1-9][0-9]{4}$/.test(postalCode)) {
      errors.push(`Saudi Postal Code must be exactly 5 digits and cannot start with 0 (provided: '${postalCode}').`);
    }

    if (!city) {
      missingFields.push('city');
      errors.push('City is required.');
    }
  }

  return {
    valid: errors.length === 0,
    missingFields,
    errors
  };
}

/**
 * Decodes a ZATCA TLV (Tag-Length-Value) Base64 encoded QR Code string.
 * Tags:
 * 1: Seller's Name
 * 2: Seller's VAT Registration Number
 * 3: Timestamp (YYYY-MM-DDTHH:mm:ssZ)
 * 4: Invoice Total (with VAT)
 * 5: VAT Total
 * 6: Invoice Hash (SHA-256) - Phase 2
 * 7: ECDSA Signature - Phase 2
 * 8: ECDSA Public Key - Phase 2
 * 9: Cryptographic Stamp Identifier - Phase 2
 * 
 * @param {string} base64Str 
 * @returns {{ valid: boolean, tags: Object, error?: string }}
 */
export function decodeZatcaTlvQr(base64Str) {
  if (!base64Str || typeof base64Str !== 'string') {
    return { valid: false, tags: {}, error: 'QR Code Base64 string is empty.' };
  }

  const clean = base64Str.trim().replace(/\s/g, '');

  let binaryBuffer;
  try {
    if (typeof Buffer !== 'undefined') {
      binaryBuffer = Buffer.from(clean, 'base64');
    } else if (typeof atob === 'function') {
      const binaryString = atob(clean);
      const len = binaryString.length;
      binaryBuffer = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        binaryBuffer[i] = binaryString.charCodeAt(i);
      }
    } else {
      return { valid: false, tags: {}, error: 'Base64 decoder unavailable in runtime.' };
    }
  } catch (err) {
    return { valid: false, tags: {}, error: `Failed to decode Base64 QR code: ${err.message}` };
  }

  const tags = {};
  let i = 0;
  const len = binaryBuffer.length;

  try {
    while (i < len) {
      const tag = binaryBuffer[i++];
      if (i >= len) break;
      const length = binaryBuffer[i++];
      if (i + length > len) break;

      let valueBytes = binaryBuffer.slice(i, i + length);
      i += length;

      // Decode UTF-8 string for tags 1-5
      let valueStr;
      if (typeof TextDecoder !== 'undefined') {
        valueStr = new TextDecoder('utf-8').decode(valueBytes);
      } else if (typeof Buffer !== 'undefined' && Buffer.isBuffer(valueBytes)) {
        valueStr = valueBytes.toString('utf-8');
      } else {
        valueStr = String.fromCharCode.apply(null, Array.from(valueBytes));
      }

      tags[tag] = valueStr;
    }

    const hasBasicTags = Boolean(tags[1] && tags[2] && tags[3] && tags[4] && tags[5]);
    if (!hasBasicTags) {
      return {
        valid: false,
        tags,
        error: 'QR code does not contain mandatory ZATCA TLV tags 1 through 5.'
      };
    }

    return {
      valid: true,
      tags: {
        sellerName: tags[1],
        sellerVat: tags[2],
        timestamp: tags[3],
        invoiceTotal: parseAmount(tags[4]),
        vatTotal: parseAmount(tags[5]),
        hash: tags[6] || null,
        signature: tags[7] || null,
        publicKey: tags[8] || null,
        stampId: tags[9] || null,
        rawTags: tags
      }
    };
  } catch (err) {
    return { valid: false, tags: {}, error: `TLV parsing error: ${err.message}` };
  }
}

export const INITIAL_ZATCA_PIH = 'NWZlY2ViNjZmZmM4NmYxYWJjZGUxMjM0NTY3ODkwMTI=';

/**
 * Generates a compliant ZATCA TLV Base64 QR code string.
 * Tags:
 * 1: Seller's Name
 * 2: Seller's VAT Registration Number
 * 3: Timestamp (YYYY-MM-DDTHH:mm:ssZ)
 * 4: Invoice Total (with VAT)
 * 5: VAT Total
 */
export function generateZatcaTlvQr({ sellerName = '', sellerVat = '', timestamp = '', invoiceTotal = 0, vatTotal = 0 } = {}) {
  const enc = (tagNum, strVal) => {
    const val = String(strVal || '');
    if (typeof TextEncoder !== 'undefined') {
      const bytes = new TextEncoder().encode(val);
      const res = new Uint8Array(2 + bytes.length);
      res[0] = tagNum;
      res[1] = bytes.length;
      res.set(bytes, 2);
      return res;
    }
    const len = val.length;
    const res = new Uint8Array(2 + len);
    res[0] = tagNum;
    res[1] = len;
    for (let i = 0; i < len; i++) {
      res[2 + i] = val.charCodeAt(i) & 0xff;
    }
    return res;
  };

  const t1 = enc(1, sellerName || 'Seller');
  const t2 = enc(2, sellerVat || '300000000000003');
  const t3 = enc(3, timestamp || new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'));
  const t4 = enc(4, Number(invoiceTotal || 0).toFixed(2));
  const t5 = enc(5, Number(vatTotal || 0).toFixed(2));

  const totalLen = t1.length + t2.length + t3.length + t4.length + t5.length;
  const combined = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of [t1, t2, t3, t4, t5]) {
    combined.set(part, offset);
    offset += part.length;
  }

  if (typeof Buffer !== 'undefined') {
    return Buffer.from(combined).toString('base64');
  } else if (typeof btoa === 'function') {
    let binary = '';
    for (let i = 0; i < combined.length; i++) {
      binary += String.fromCharCode(combined[i]);
    }
    return btoa(binary);
  }
  return '';
}

/**
 * Validates a UUID v4 string.
 * @param {string} uuid 
 * @returns {boolean}
 */
export function isValidZatcaUuid(uuid) {
  if (!uuid || typeof uuid !== 'string') return false;
  const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return regex.test(uuid.trim());
}

/**
 * Generates a valid RFC 4122 Version 4 UUID.
 * @returns {string}
 */
export function generateZatcaUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Main ZATCA Invoice Validation Engine
 * 
 * Validates all 15 ZATCA rejection reasons:
 * @param {Object} params
 * @param {Object} params.header - Invoice header fields (invoice_number, invoice_date, supply_date, invoice_type, uuid, icv, pih, currency, original_invoice_ref)
 * @param {Object} params.seller - Seller info (name, vat_number, cr_number, address)
 * @param {Object} params.buyer - Buyer info (name, vat_number, cr_number, address)
 * @param {Object} params.financials - Flat financial values (subtotal, discount, freight, vat_rate, vat_amount, total_amount)
 * @param {Array} params.lineItems - Array of line items
 * @param {string} [params.qrCodeBase64] - Raw QR code Base64 string if extracted from image
 * @param {Object} [params.options] - Configuration options { tolerance: 0.05, isPhase2: false }
 * @returns {Object} Validation result with categorized errors and warnings
 */
export function validateZatcaInvoice({
  header = {},
  seller = {},
  buyer = {},
  financials = {},
  lineItems = [],
  qrCodeBase64 = null,
  options = {}
} = {}) {
  const tolerance = typeof options.tolerance === 'number' ? options.tolerance : 0.05;
  const isPhase2 = Boolean(options.isPhase2);

  const errors = [];       // Hard Rejection Errors (Clearance Blockers)
  const warnings = [];     // Validation Warnings (Accepted with Notes)
  const fieldErrors = {};
  const fieldWarnings = {};
  const lineItemErrors = {};

  const addError = (fieldKey, ruleNo, type, message, expectedValue, actualValue, details = {}) => {
    const errObj = {
      ruleNo,
      type,
      field: fieldKey,
      severity: 'ERROR',
      isHardRejection: true,
      message,
      expectedValue,
      actualValue,
      ...details
    };
    errors.push(errObj);
    if (!fieldErrors[fieldKey]) {
      fieldErrors[fieldKey] = errObj;
    }
  };

  const addWarning = (fieldKey, ruleNo, type, message, expectedValue, actualValue, details = {}) => {
    const warnObj = {
      ruleNo,
      type,
      field: fieldKey,
      severity: 'WARNING',
      isHardRejection: false,
      message,
      expectedValue,
      actualValue,
      ...details
    };
    warnings.push(warnObj);
    if (!fieldWarnings[fieldKey]) {
      fieldWarnings[fieldKey] = warnObj;
    }
  };

  const addLineItemError = (lineIndex, fieldKey, ruleNo, type, message, expectedValue, actualValue) => {
    const errObj = {
      ruleNo,
      type,
      field: fieldKey,
      lineIndex,
      severity: 'ERROR',
      isHardRejection: true,
      message,
      expectedValue,
      actualValue
    };
    errors.push(errObj);
    if (!lineItemErrors[lineIndex]) {
      lineItemErrors[lineIndex] = { hasError: true, errors: [], fieldErrors: {} };
    }
    lineItemErrors[lineIndex].errors.push(errObj);
    lineItemErrors[lineIndex].fieldErrors[fieldKey] = errObj;
  };

  // Extract Seller Info
  const sellerVat = seller.vat_number || seller.vat || seller.tax_id || seller.vatNumber || '';
  const sellerName = seller.name || seller.vendor_name || seller.company_name || '';

  // Extract Buyer Info
  const buyerVat = buyer.vat_number || buyer.vat || buyer.tax_id || buyer.vatNumber || '';
  const buyerName = buyer.name || buyer.customer_name || buyer.company_name || '';

  // Extract Header Info
  const invoiceNo = header.invoice_number || header.invoice_no || header.invoiceNo || header.ref || '';
  const invoiceDate = header.invoice_date || header.date || header.invoiceDate || '';
  const supplyDate = header.supply_date || header.delivery_date || header.supplyDate || '';
  const rawInvoiceType = header.invoice_type || header.doc_type || header.type || header.title || '';
  const uuid = header.uuid || header.invoice_uuid || '';
  const icv = header.icv || header.invoice_counter || header.counter || '';
  const pih = header.pih || header.previous_hash || '';
  const originalRef = header.original_invoice_ref || header.billing_reference || header.original_ref || '';

  // Determine Invoice Classification (Standard B2B vs Simplified B2C)
  const cleanTypeStr = String(rawInvoiceType).toUpperCase();
  const isProforma = cleanTypeStr.includes('PROFORMA') || cleanTypeStr.includes('PRO-FORMA') || cleanTypeStr.includes('ESTIMATE') || cleanTypeStr.includes('QUOTATION');
  const isCreditNote = cleanTypeStr.includes('CREDIT') || cleanTypeStr.includes('381');
  const isDebitNote = cleanTypeStr.includes('DEBIT') || cleanTypeStr.includes('383');

  // If buyer VAT is present or type explicitly says Standard/B2B, treat as Standard Tax Invoice (B2B)
  const isStandardB2b = cleanTypeStr.includes('STANDARD') || cleanTypeStr.includes('B2B') || cleanTypeStr.includes('0100000') || Boolean(buyerVat && buyerVat.trim().length > 0);
  const isSimplifiedB2c = !isStandardB2b || cleanTypeStr.includes('SIMPLIFIED') || cleanTypeStr.includes('B2C') || cleanTypeStr.includes('0200000');

  // Extract Financials
  const subtotal = parseAmount(financials.subtotal || financials.sub_total || financials.subTotal);
  const discount = parseAmount(financials.discount || financials.discount_amount);
  const freight = parseAmount(financials.freight || financials.freight_amount);
  const vatRate = parseAmount(financials.vat_rate || financials.tax_rate || financials.vatRate || financials.rate || 15.0);
  const vatAmount = parseAmount(financials.vat_amount || financials.tax_amount || financials.vatAmount || financials.taxAmount);
  const totalAmount = parseAmount(financials.total_amount || financials.grand_total || financials.totalAmount);

  // ──────────────────────────────────────────────
  // RULE 1: INCORRECT SELLER VAT NUMBER
  // ──────────────────────────────────────────────
  const sellerVatRes = validateZatcaVatNumber(sellerVat);
  if (!sellerVat) {
    addError('seller_vat_number', 1, 'ZATCA_SELLER_VAT_MISSING', 'Seller VAT number is missing. A 15-digit KSA VAT number is mandatory.', '15-digit VAT (e.g. 300065257200003)', 'Empty');
  } else if (!sellerVatRes.valid) {
    addError('seller_vat_number', 1, 'ZATCA_SELLER_VAT_INVALID', `Seller VAT number is invalid: ${sellerVatRes.error}`, '15 digits starting & ending with 3', sellerVat);
  }

  // ──────────────────────────────────────────────
  // RULE 2: INVALID BUYER VAT NUMBER
  // ──────────────────────────────────────────────
  if (isStandardB2b) {
    if (!buyerVat) {
      addError('buyer_vat_number', 2, 'ZATCA_BUYER_VAT_MISSING', 'Buyer VAT registration number is mandatory for Standard B2B Tax Invoices.', '15-digit VAT', 'Empty');
    } else {
      const buyerVatRes = validateZatcaVatNumber(buyerVat);
      if (!buyerVatRes.valid) {
        addError('buyer_vat_number', 2, 'ZATCA_BUYER_VAT_INVALID', `Buyer VAT number is invalid: ${buyerVatRes.error}`, '15 digits starting & ending with 3', buyerVat);
      }
    }
  } else if (buyerVat) {
    // If provided in B2C, check format
    const buyerVatRes = validateZatcaVatNumber(buyerVat);
    if (!buyerVatRes.valid) {
      addWarning('buyer_vat_number', 2, 'ZATCA_BUYER_VAT_FORMAT_WARN', `Provided Buyer VAT does not follow standard 15-digit KSA structure: ${buyerVatRes.error}`, '15 digits starting & ending with 3', buyerVat);
    }
  }

  // ──────────────────────────────────────────────
  // RULE 3: MISSING BUYER NAME
  // ──────────────────────────────────────────────
  if (isStandardB2b) {
    if (!buyerName || buyerName.trim().length < 3) {
      addError('buyer_name', 3, 'ZATCA_BUYER_NAME_MISSING', 'Customer Legal Company Name is mandatory for Standard Tax Invoices (min 3 characters).', 'Legal Company Name', buyerName || 'Empty');
    }
  }

  // ──────────────────────────────────────────────
  // RULE 4: INCORRECT INVOICE DATE
  // ──────────────────────────────────────────────
  if (!invoiceDate) {
    addError('invoice_date', 4, 'ZATCA_INVOICE_DATE_MISSING', 'Invoice date is missing.', 'YYYY-MM-DD', 'Empty');
  } else {
    const parsedDate = new Date(invoiceDate);
    const isValidDate = !isNaN(parsedDate.getTime());
    if (!isValidDate) {
      addError('invoice_date', 4, 'ZATCA_INVOICE_DATE_INVALID', `Invoice date '${invoiceDate}' is not a valid date format. Must follow standard ISO format (YYYY-MM-DD).`, 'YYYY-MM-DD', invoiceDate);
    } else {
      // Future date check (tolerance of 24h for timezones)
      const now = new Date();
      now.setHours(23, 59, 59, 999);
      if (parsedDate > now) {
        addError('invoice_date', 4, 'ZATCA_INVOICE_DATE_FUTURE', `Invoice date '${invoiceDate}' is in the future. ZATCA strictly rejects future-dated invoices.`, 'Current or Past Date', invoiceDate);
      }
    }
  }

  // ──────────────────────────────────────────────
  // RULE 5: INCORRECT INVOICE TYPE (PROFORMA CHECK)
  // ──────────────────────────────────────────────
  if (isProforma) {
    addError('invoice_type', 5, 'ZATCA_PROFORMA_REJECTED', 'Invoice is marked as "PROFORMA INVOICE". Proforma invoices and estimates are strictly rejected by ZATCA and cannot be cleared or reported. Change type to Standard Tax Invoice or Simplified Tax Invoice.', 'Standard Tax Invoice (0100000)', rawInvoiceType);
  }

  // ──────────────────────────────────────────────
  // RULE 6 & 7: VAT CALCULATION & VAT RATE CHECKS
  // ──────────────────────────────────────────────
  // A. Line Items Arithmetic
  let sumOfLines = 0;
  let sumOfLineVat = 0;

  lineItems.forEach((item, idx) => {
    const qty = parseAmount(item.quantity || item.qty);
    const price = parseAmount(item.unit_price || item.price || item.rate);
    const lineTotal = parseAmount(item.line_total || item.total_amount || item.amount || (qty * price));
    const itemVatRate = parseAmount(item.vat_rate || item.tax_rate || vatRate || 15.0);
    const itemVatAmount = parseAmount(item.vat_amount || item.tax_amount);

    sumOfLines = roundDecimal(sumOfLines + lineTotal, 2);

    // Quantity × Unit Price = Line Total
    if (qty > 0 && price > 0) {
      const expectedLineTotal = roundDecimal(qty * price, 2);
      if (lineTotal > 0 && !isAmountEqual(expectedLineTotal, lineTotal, tolerance)) {
        addLineItemError(idx, 'line_total', 6, 'ZATCA_LINE_TOTAL_MISMATCH', `Line ${idx + 1}: Qty (${qty}) × Price (${price}) = ${expectedLineTotal.toFixed(2)} SAR, does not match Line Total (${lineTotal.toFixed(2)} SAR).`, expectedLineTotal, lineTotal);
      }
    }

    // Line VAT Rate validation (Standard 15% or 0%)
    if (!VALID_KSA_VAT_RATES.includes(itemVatRate)) {
      addLineItemError(idx, 'vat_rate', 7, 'ZATCA_INVALID_LINE_VAT_RATE', `Line ${idx + 1}: VAT rate ${itemVatRate}% is invalid under ZATCA. Valid rates are 15% (Standard) or 0% (Zero-rated / Exempt).`, '15% or 0%', `${itemVatRate}%`);
    }

    // Line VAT Amount check
    if (itemVatRate > 0 && lineTotal > 0) {
      const expectedLineVat = roundDecimal(lineTotal * (itemVatRate / 100), 2);
      sumOfLineVat = roundDecimal(sumOfLineVat + (itemVatAmount > 0 ? itemVatAmount : expectedLineVat), 2);
      if (itemVatAmount > 0 && !isAmountEqual(expectedLineVat, itemVatAmount, tolerance)) {
        addLineItemError(idx, 'vat_amount', 6, 'ZATCA_LINE_VAT_MISMATCH', `Line ${idx + 1}: Calculated ${itemVatRate}% VAT is ${expectedLineVat.toFixed(2)} SAR, does not match extracted VAT (${itemVatAmount.toFixed(2)} SAR).`, expectedLineVat, itemVatAmount);
      }
    }
  });

  // B. Subtotal vs Line Sum
  if (lineItems.length > 0 && subtotal > 0 && sumOfLines > 0) {
    if (!isAmountEqual(sumOfLines, subtotal, tolerance)) {
      addError('subtotal', 6, 'ZATCA_SUBTOTAL_MISMATCH', `Sum of line item totals (${sumOfLines.toFixed(2)} SAR) does not match invoice Subtotal (${subtotal.toFixed(2)} SAR).`, sumOfLines, subtotal);
    }
  }

  // C. Header VAT Rate check
  const effectiveVatRate = vatRate > 0 ? vatRate : 15.0;
  if (!VALID_KSA_VAT_RATES.includes(effectiveVatRate)) {
    addError('vat_rate', 7, 'ZATCA_VAT_RATE_INVALID', `Invoice VAT rate (${effectiveVatRate}%) is invalid under ZATCA. Saudi Arabia standard VAT rate is 15.00%.`, '15%', `${effectiveVatRate}%`);
  }

  // D. Taxable Base & Total VAT check
  const effectiveSubtotal = subtotal > 0 ? subtotal : sumOfLines;
  const taxableBase = Math.max(0, roundDecimal(effectiveSubtotal - discount + freight, 2));
  const expectedTotalVat = roundDecimal(taxableBase * (effectiveVatRate / 100), 2);

  if (taxableBase > 0 && vatAmount > 0) {
    if (!isAmountEqual(expectedTotalVat, vatAmount, tolerance)) {
      addError('vat_amount', 6, 'ZATCA_TOTAL_VAT_MISMATCH', `Total VAT amount (${vatAmount.toFixed(2)} SAR) does not match calculated ${effectiveVatRate}% tax on taxable base (${taxableBase.toFixed(2)} SAR). Expected: ${expectedTotalVat.toFixed(2)} SAR.`, expectedTotalVat, vatAmount);
    }
  }

  // E. Grand Total Reconciliation
  const effVat = vatAmount > 0 ? vatAmount : expectedTotalVat;
  const expectedTotalAmount = roundDecimal(taxableBase + effVat, 2);

  if (totalAmount > 0 && expectedTotalAmount > 0) {
    if (!isAmountEqual(expectedTotalAmount, totalAmount, tolerance)) {
      addError('total_amount', 6, 'ZATCA_TOTAL_AMOUNT_MISMATCH', `Invoice Grand Total (${totalAmount.toFixed(2)} SAR) does not match Subtotal + VAT. Expected: ${expectedTotalAmount.toFixed(2)} SAR (Taxable Base ${taxableBase.toFixed(2)} + VAT ${effVat.toFixed(2)}).`, expectedTotalAmount, totalAmount);
    }
  }

  // ──────────────────────────────────────────────
  // RULE 8: MISSING SUPPLY DATE
  // ──────────────────────────────────────────────
  if (!supplyDate) {
    addWarning('supply_date', 8, 'ZATCA_SUPPLY_DATE_MISSING', 'Supply / Delivery date is missing. Under ZATCA, if supply date differs from invoice date, it must be specified.', invoiceDate || 'YYYY-MM-DD', 'Not provided');
  }

  // ──────────────────────────────────────────────
  // RULE 11: CREDIT/DEBIT NOTE VALIDATION
  // ──────────────────────────────────────────────
  if (isCreditNote || isDebitNote) {
    if (!originalRef) {
      addError('original_invoice_ref', 11, 'ZATCA_ORIGINAL_REF_MISSING', 'Original Invoice Reference (Invoice Number / UUID) is mandatory for Credit and Debit Notes.', 'Original Invoice Number/UUID', 'Empty');
    }
  }

  // ──────────────────────────────────────────────
  // RULE 12: SAUDI NATIONAL ADDRESS VALIDATION
  // ──────────────────────────────────────────────
  if (isStandardB2b) {
    const addr = buyer.address_components || {
      building_number: buyer.building_number || buyer.building_no,
      street: buyer.street || buyer.street_name,
      district: buyer.district,
      city: buyer.city,
      postal_code: buyer.postal_code || buyer.postalCode,
      full_address: buyer.address || buyer.billing_address
    };

    const addrValidation = validateSaudiAddress(addr);
    if (!addrValidation.valid) {
      const mainErr = addrValidation.errors.join('. ');
      if (isPhase2) {
        addError('buyer_address', 12, 'ZATCA_ADDRESS_INVALID', `Customer Saudi National Address: ${mainErr}.`, 'Complete Saudi National Address (4-digit Building Number, 5-digit Postal Code)', buyer.address || 'Incomplete');
      } else {
        addWarning('buyer_address', 12, 'ZATCA_ADDRESS_INCOMPLETE', `Customer Saudi National Address: ${mainErr}.`, 'Complete Saudi National Address (4-digit Building Number, 5-digit Postal Code)', buyer.address || 'Incomplete');
      }
    }
  }

  // ──────────────────────────────────────────────
  // RULE 13: QR CODE VALIDATION (TLV Base64)
  // ──────────────────────────────────────────────
  if (!qrCodeBase64) {
    if (isSimplifiedB2c) {
      addError('qr_code', 13, 'ZATCA_QR_CODE_MISSING', 'QR Code is mandatory for Simplified Tax Invoices (B2C). No QR code was found on the invoice.', 'Base64 TLV QR Code', 'Missing');
    } else if (isPhase2) {
      addError('qr_code', 13, 'ZATCA_QR_CODE_MISSING', 'QR Code is mandatory for ZATCA Phase 2 clearance.', 'Base64 TLV QR Code', 'Missing');
    } else {
      addWarning('qr_code', 13, 'ZATCA_QR_CODE_RECOMMENDED', 'QR Code (Base64 TLV) is required on printed/visual copies of Standard Tax Invoices.', 'Base64 TLV QR Code', 'Missing');
    }
  } else {
    const qrResult = decodeZatcaTlvQr(qrCodeBase64);
    if (!qrResult.valid) {
      addError('qr_code', 13, 'ZATCA_QR_CODE_CORRUPT', `QR code is invalid or corrupt: ${qrResult.error}`, 'Valid TLV Base64', 'Corrupt Payload');
    } else {
      // Cross-verify QR code tags with invoice text!
      const qrTags = qrResult.tags;

      // Check Seller VAT in QR
      if (sellerVat && qrTags.sellerVat && qrTags.sellerVat !== sellerVatRes.cleanVat) {
        addError('qr_code', 13, 'ZATCA_QR_VAT_MISMATCH', `QR Code Seller VAT (${qrTags.sellerVat}) does not match invoice Seller VAT (${sellerVat}).`, sellerVat, qrTags.sellerVat);
      }

      // Check Total in QR
      if (totalAmount > 0 && qrTags.invoiceTotal > 0) {
        if (!isAmountEqual(totalAmount, qrTags.invoiceTotal, tolerance)) {
          addError('qr_code', 13, 'ZATCA_QR_TOTAL_MISMATCH', `QR Code Total (${qrTags.invoiceTotal.toFixed(2)} SAR) does not match invoice Grand Total (${totalAmount.toFixed(2)} SAR).`, totalAmount, qrTags.invoiceTotal);
        }
      }

      // Check VAT in QR
      if (effVat > 0 && qrTags.vatTotal > 0) {
        if (!isAmountEqual(effVat, qrTags.vatTotal, tolerance)) {
          addError('qr_code', 13, 'ZATCA_QR_VAT_TOTAL_MISMATCH', `QR Code VAT (${qrTags.vatTotal.toFixed(2)} SAR) does not match invoice VAT Amount (${effVat.toFixed(2)} SAR).`, effVat, qrTags.vatTotal);
        }
      }
    }
  }

  // ──────────────────────────────────────────────
  // RULE 14: INVOICE UUID (RFC 4122 v4)
  // ──────────────────────────────────────────────
  if (uuid) {
    if (!isValidZatcaUuid(uuid)) {
      addError('uuid', 14, 'ZATCA_UUID_INVALID', `Invoice UUID '${uuid}' does not follow RFC 4122 Version 4 format.`, 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx', uuid);
    }
  } else if (isPhase2) {
    addError('uuid', 14, 'ZATCA_UUID_MISSING', 'Invoice UUID is mandatory for ZATCA Phase 2 clearance (RFC 4122 v4).', 'Valid UUID v4', 'Empty');
  }

  // ──────────────────────────────────────────────
  // RULE 15: INVOICE COUNTER VALUE (ICV) & PREVIOUS HASH (PIH)
  // ──────────────────────────────────────────────
  if (icv) {
    if (!/^[1-9][0-9]*$/.test(String(icv).trim())) {
      addError('icv', 15, 'ZATCA_ICV_INVALID', `Invoice Counter Value (ICV) '${icv}' must be a positive non-zero integer.`, 'Sequential Integer (e.g. 1, 2, 3...)', icv);
    }
  } else if (isPhase2) {
    addError('icv', 15, 'ZATCA_ICV_MISSING', 'Invoice Counter Value (ICV) is required for Phase 2 sequential tracking.', 'Positive integer (e.g. 1)', 'Empty');
  }

  if (pih) {
    const cleanPih = String(pih).trim();
    if (cleanPih.length !== 44) {
      addError('pih', 15, 'ZATCA_PIH_INVALID', 'Previous Invoice Hash (PIH) must be a 44-character Base64-encoded SHA-256 hash.', '44-char Base64 hash (e.g. NWZlY2ViNjZmZmM4NmYxYWJjZGUxMjM0NTY3ODkwMTI=)', pih);
    }
  } else if (isPhase2) {
    addError('pih', 15, 'ZATCA_PIH_MISSING', 'Previous Invoice Hash (PIH) is required for Phase 2 cryptographic chain verification.', '44-char Base64 hash', 'Empty');
  }

  // ──────────────────────────────────────────────
  // XML / SCHEMA STRUCTURAL READINESS
  // ──────────────────────────────────────────────
  const missingCoreFields = [];
  if (!sellerName) missingCoreFields.push('Seller Name');
  if (!sellerVat) missingCoreFields.push('Seller VAT');
  if (!invoiceNo) missingCoreFields.push('Invoice Number');
  if (!invoiceDate) missingCoreFields.push('Invoice Date');
  if (totalAmount <= 0) missingCoreFields.push('Grand Total');

  if (missingCoreFields.length > 0) {
    addError('xml_structure', 15, 'ZATCA_XML_MANDATORY_FIELDS_MISSING', `Cannot generate compliant UBL 2.1 XML: Mandatory fields missing (${missingCoreFields.join(', ')}).`, 'All mandatory fields populated', missingCoreFields.join(', '));
  }

  const isClearanceReady = errors.length === 0;

  return {
    isClearanceReady,
    isValid: isClearanceReady,
    hasWarnings: warnings.length > 0,
    errorsCount: errors.length,
    warningsCount: warnings.length,
    errors,
    warnings,
    fieldErrors,
    fieldWarnings,
    lineItemErrors,
    classification: {
      isStandardB2b,
      isSimplifiedB2c,
      isProforma,
      isCreditNote,
      isDebitNote,
      detectedType: isProforma
        ? 'PROFORMA INVOICE'
        : isCreditNote
          ? 'CREDIT NOTE'
          : isDebitNote
            ? 'DEBIT NOTE'
            : isStandardB2b
              ? 'STANDARD TAX INVOICE (B2B)'
              : 'SIMPLIFIED TAX INVOICE (B2C)'
    },
    summary: {
      sellerVat: sellerVatRes.cleanVat || sellerVat,
      buyerVat,
      invoiceNo,
      invoiceDate,
      subtotal: effectiveSubtotal,
      discount,
      freight,
      taxableBase,
      vatRate: effectiveVatRate,
      vatAmount: effVat,
      totalAmount,
      expectedTotalVat,
      expectedTotalAmount
    }
  };
}
