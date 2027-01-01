/**
 * Invoice Arithmetic & GST Validation Engine
 * 
 * Provides decimal-safe arithmetic validation for invoices:
 * 1. Line Item Validation (Quantity × Unit Price = Line Total, sum vs Subtotal, missing values)
 * 2. GST Validation (CGST/SGST/IGST rates, amounts against taxable base, parity, total tax)
 * 3. Total Amount Validation (Subtotal - Discount + Freight + Total Tax + Round Off = Total Amount)
 * 4. Field-level error diagnostics and expected vs. actual values
 */

/**
 * Safely parses string numbers, handling commas, currency symbols, and whitespace.
 * @param {any} val 
 * @returns {number}
 */
export function parseAmount(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).trim();
  if (str === '' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined' || str === '-') return 0;
  // Strip currency symbols (₹, $, €, etc.) and commas, keeping numbers, minus and decimal point
  const cleaned = str.replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * Decimal-safe rounding to specified decimal places (default 2).
 * Prevents IEEE-754 floating point drift (e.g., 0.1 + 0.2).
 * @param {number} num 
 * @param {number} decimals 
 * @returns {number}
 */
export function roundDecimal(num, decimals = 2) {
  if (typeof num !== 'number' || isNaN(num)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((num + Number.EPSILON) * factor) / factor;
}

/**
 * Formats a numeric value as standard Indian currency string (e.g. ₹ 25,000.00).
 * @param {number} num 
 * @returns {string}
 */
export function formatCurrency(num) {
  if (num === null || num === undefined || isNaN(num)) return '₹ 0.00';
  return '₹ ' + Number(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Helper to check decimal equality within tolerance.
 * @param {number} a 
 * @param {number} b 
 * @param {number} tolerance 
 * @returns {boolean}
 */
export function isAmountEqual(a, b, tolerance = 0.05) {
  return Math.abs(roundDecimal(a) - roundDecimal(b)) <= tolerance;
}

/**
 * Main Invoice Validation Function
 * 
 * @param {Object} params
 * @param {Object} params.financials - Flat or resolved financial values (subtotal, discount, freight, cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, total_tax, round_off, total_amount)
 * @param {Array} params.lineItems - Array of line items with { quantity, unit_price, line_total, cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount }
 * @param {string} [params.taxLevel='overall'] - 'overall' | 'line_item'
 * @param {string} [params.taxType] - 'INTRASTATE TAX' | 'INTERSTATE TAX'
 * @param {Object} [params.options] - { tolerance: 0.05 }
 * @returns {Object} Validation result with detailed errors and summary
 */
export function validateInvoice({
  financials = {},
  lineItems = [],
  taxLevel = 'overall',
  taxType = null,
  vendorGstin = null,
  customerGstin = null,
  options = {}
} = {}) {
  const tolerance = typeof options.tolerance === 'number' ? options.tolerance : 0.05;

  const subtotal = parseAmount(financials.subtotal || financials.sub_total || financials.subTotal);
  const discount = parseAmount(financials.discount || financials.discount_amount || financials.discountAmount);
  const freight = parseAmount(financials.freight || financials.freight_amount || financials.freightAmount);
  const cgstRate = parseAmount(financials.cgst_rate || financials.cgstrate || financials.cgstRate);
  const cgstAmount = parseAmount(financials.cgst_amount || financials.cgstamount || financials.cgstAmount);
  const sgstRate = parseAmount(financials.sgst_rate || financials.sgstrate || financials.sgstRate);
  const sgstAmount = parseAmount(financials.sgst_amount || financials.sgstamount || financials.sgstAmount);
  const igstRate = parseAmount(financials.igst_rate || financials.igstrate || financials.igstRate);
  const igstAmount = parseAmount(financials.igst_amount || financials.igstamount || financials.igstAmount);
  const totalTax = parseAmount(financials.tax_amount || financials.totaltax || financials.total_tax || financials.totalTax);
  const roundOff = parseAmount(financials.round_off || financials.roundoff || financials.roundOff);
  const totalAmount = parseAmount(financials.total_amount || financials.totalamount || financials.grand_total || financials.grandTotal);

  const getGstStateCode = (taxStr) => {
    if (!taxStr) return null;
    const clean = String(taxStr).trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (/^[0-9]{2}/.test(clean)) return clean.slice(0, 2);
    return null;
  };

  const vState = getGstStateCode(vendorGstin || financials.vendor_gstin);
  const cState = getGstStateCode(customerGstin || financials.customer_gstin || financials.billing_gstin);

  const hasFinancialValues = Boolean(
    subtotal !== 0 ||
    totalTax !== 0 ||
    totalAmount !== 0 ||
    cgstAmount !== 0 ||
    sgstAmount !== 0 ||
    igstAmount !== 0 ||
    discount !== 0 ||
    freight !== 0
  );

  // Determine tax regime (Intrastate vs Interstate)
  let currentTaxType = taxType ? String(taxType).toUpperCase() : null;
  if (currentTaxType && currentTaxType.includes('INTRASTATE')) {
    // If passed as Intrastate, but GSTIN states clearly prove Interstate, or explicit IGST / single tax present:
    if (vState && cState && vState !== cState) {
      currentTaxType = 'INTERSTATE TAX';
    } else if (igstAmount > 0 || igstRate > 0) {
      currentTaxType = 'INTERSTATE TAX';
    } else if (totalTax > 0 && cgstAmount === 0 && sgstAmount === 0 && cgstRate === 0 && sgstRate === 0) {
      currentTaxType = 'INTERSTATE TAX';
    }
  } else if (!currentTaxType) {
    if (vState && cState && vState !== cState) {
      currentTaxType = 'INTERSTATE TAX';
    } else if (igstAmount > 0 || igstRate > 0) {
      currentTaxType = 'INTERSTATE TAX';
    } else if (totalTax > 0 && cgstAmount === 0 && sgstAmount === 0 && cgstRate === 0 && sgstRate === 0) {
      currentTaxType = 'INTERSTATE TAX';
    } else {
      currentTaxType = 'INTRASTATE TAX';
    }
  }
  const isInterstate = currentTaxType.includes('INTERSTATE');

  const errors = [];
  const fieldErrors = {};
  const lineItemErrors = {};

  const addFieldError = (fieldKey, errorObj) => {
    errors.push(errorObj);
    if (!fieldErrors[fieldKey]) {
      fieldErrors[fieldKey] = errorObj;
    }
  };

  const addLineItemError = (lineIndex, fieldKey, errorObj) => {
    errors.push(errorObj);
    if (!lineItemErrors[lineIndex]) {
      lineItemErrors[lineIndex] = {
        hasError: true,
        errors: [],
        fieldErrors: {}
      };
    }
    lineItemErrors[lineIndex].errors.push(errorObj);
    lineItemErrors[lineIndex].fieldErrors[fieldKey] = errorObj;
  };

  // ──────────────────────────────────────────────
  // 1. LINE ITEM VALIDATION
  // ──────────────────────────────────────────────
  let sumOfLineTotals = 0;
  let sumOfLineCgst = 0;
  let sumOfLineSgst = 0;
  let sumOfLineIgst = 0;
  let hasLineItemErrors = false;

  (lineItems || []).forEach((item, idx) => {
    const qty = parseAmount(item?.quantity || item?.invoice_quantity || item?.qty);
    const unitPrice = parseAmount(item?.unit_price || item?.rate || item?.price);
    const lineTotal = parseAmount(item?.line_total || item?.amount || item?.total);
    const desc = item?.description || item?.product_description || item?.item_name || '';
    const itemNumber = item?.item_number || item?.item_code || item?.product_code || '';

    // Accumulate sum of lines
    sumOfLineTotals = roundDecimal(sumOfLineTotals + lineTotal, 2);

    const hasItemContext = Boolean(desc || itemNumber || lineTotal > 0 || (qty > 0 && unitPrice > 0));

    // A. Quantity × Unit Price = Line Total
    if (qty > 0 && unitPrice > 0) {
      const expectedTotal = roundDecimal(qty * unitPrice, 2);
      if (lineTotal > 0 && !isAmountEqual(expectedTotal, lineTotal, tolerance)) {
        hasLineItemErrors = true;
        addLineItemError(idx, 'line_total', {
          type: 'LINE_ITEM_PRODUCT',
          field: 'line_total',
          lineIndex: idx,
          message: `Line ${idx + 1}: Quantity (${qty}) × Unit Price (${unitPrice}) = ${expectedTotal.toFixed(2)}, does not match Line Total (${lineTotal.toFixed(2)}).`,
          expectedValue: expectedTotal,
          actualValue: lineTotal,
          difference: roundDecimal(lineTotal - expectedTotal, 2)
        });
      } else if (lineTotal === 0 && hasItemContext) {
        hasLineItemErrors = true;
        addLineItemError(idx, 'line_total', {
          type: 'LINE_ITEM_MISSING_TOTAL',
          field: 'line_total',
          lineIndex: idx,
          message: `Line ${idx + 1}: Line Total is missing or 0 (calculated: ${expectedTotal.toFixed(2)}).`,
          expectedValue: expectedTotal,
          actualValue: 0
        });
      }
    } else if (hasItemContext && lineTotal > 0) {
      // B. Missing values when Line Total exists
      if (qty === 0 && unitPrice > 0) {
        hasLineItemErrors = true;
        const expectedQty = roundDecimal(lineTotal / unitPrice, 2);
        addLineItemError(idx, 'quantity', {
          type: 'LINE_ITEM_MISSING_QTY',
          field: 'quantity',
          lineIndex: idx,
          message: `Line ${idx + 1}: Quantity is missing or 0 (calculated: ${expectedQty}).`,
          expectedValue: expectedQty,
          actualValue: 0
        });
      } else if (unitPrice === 0 && qty > 0) {
        hasLineItemErrors = true;
        const expectedPrice = roundDecimal(lineTotal / qty, 4);
        addLineItemError(idx, 'unit_price', {
          type: 'LINE_ITEM_MISSING_PRICE',
          field: 'unit_price',
          lineIndex: idx,
          message: `Line ${idx + 1}: Unit Price is missing or 0 (calculated: ${expectedPrice}).`,
          expectedValue: expectedPrice,
          actualValue: 0
        });
      }
    }

    // C. Line-Item Level Tax Validation
    if (taxLevel === 'line_item') {
      const lineCgstRate = parseAmount(item?.cgst_rate || item?.cgstRate);
      const lineCgstAmt = parseAmount(item?.cgst_amount || item?.cgstAmount);
      const lineSgstRate = parseAmount(item?.sgst_rate || item?.sgstRate);
      const lineSgstAmt = parseAmount(item?.sgst_amount || item?.sgstAmount);
      const lineIgstRate = parseAmount(item?.igst_rate || item?.igstRate);
      const lineIgstAmt = parseAmount(item?.igst_amount || item?.igstAmount);

      sumOfLineCgst = roundDecimal(sumOfLineCgst + lineCgstAmt, 2);
      sumOfLineSgst = roundDecimal(sumOfLineSgst + lineSgstAmt, 2);
      sumOfLineIgst = roundDecimal(sumOfLineIgst + lineIgstAmt, 2);

      const hasLineTax = Boolean(lineCgstRate > 0 || lineCgstAmt > 0 || lineSgstRate > 0 || lineSgstAmt > 0 || lineIgstRate > 0 || lineIgstAmt > 0);

      if (hasLineTax && lineTotal > 0) {
        if (isInterstate) {
          if (lineIgstRate > 0) {
            const expectedIgst = roundDecimal(lineTotal * (lineIgstRate / 100), 2);
            if (!isAmountEqual(expectedIgst, lineIgstAmt, tolerance)) {
              hasLineItemErrors = true;
              addLineItemError(idx, 'igst_amount', {
                type: 'LINE_ITEM_IGST_MISMATCH',
                field: 'igst_amount',
                lineIndex: idx,
                message: `Line ${idx + 1}: IGST amount (${lineIgstAmt === 0 ? 'missing / 0.00' : '₹' + lineIgstAmt.toFixed(2)}) does not match calculated ${lineIgstRate}% tax (${expectedIgst.toFixed(2)}).`,
                expectedValue: expectedIgst,
                actualValue: lineIgstAmt
              });
            }
          } else if (lineIgstAmt > 0) {
            const expRate = roundDecimal((lineIgstAmt / lineTotal) * 100, 2);
            hasLineItemErrors = true;
            addLineItemError(idx, 'igst_rate', {
              type: 'LINE_ITEM_IGST_RATE_MISSING',
              field: 'igst_rate',
              lineIndex: idx,
              message: `Line ${idx + 1}: IGST rate is missing or 0%. Calculated: ${expRate}%.`,
              expectedValue: expRate,
              actualValue: 0
            });
          }
        } else {
          // Intrastate Line Item Tax
          if (lineCgstRate > 0 && lineSgstRate > 0) {
            if (Math.abs(lineCgstRate - lineSgstRate) > 0.001) {
              hasLineItemErrors = true;
              addLineItemError(idx, 'cgst_rate', {
                type: 'LINE_ITEM_RATE_PARITY',
                field: 'cgst_rate',
                lineIndex: idx,
                message: `Line ${idx + 1}: CGST rate (${lineCgstRate}%) and SGST rate (${lineSgstRate}%) must be identical.`,
                expectedValue: lineSgstRate,
                actualValue: lineCgstRate
              });
              addLineItemError(idx, 'sgst_rate', {
                type: 'LINE_ITEM_RATE_PARITY',
                field: 'sgst_rate',
                lineIndex: idx,
                message: `Line ${idx + 1}: SGST rate (${lineSgstRate}%) and CGST rate (${lineCgstRate}%) must be identical.`,
                expectedValue: lineCgstRate,
                actualValue: lineSgstRate
              });
            }
          } else if (lineCgstRate > 0 && lineSgstRate === 0) {
            hasLineItemErrors = true;
            addLineItemError(idx, 'sgst_rate', {
              type: 'LINE_ITEM_RATE_MISSING',
              field: 'sgst_rate',
              lineIndex: idx,
              message: `Line ${idx + 1}: SGST rate is missing or 0%. Must match CGST rate (${lineCgstRate}%).`,
              expectedValue: lineCgstRate,
              actualValue: 0
            });
          } else if (lineSgstRate > 0 && lineCgstRate === 0) {
            hasLineItemErrors = true;
            addLineItemError(idx, 'cgst_rate', {
              type: 'LINE_ITEM_RATE_MISSING',
              field: 'cgst_rate',
              lineIndex: idx,
              message: `Line ${idx + 1}: CGST rate is missing or 0%. Must match SGST rate (${lineSgstRate}%).`,
              expectedValue: lineSgstRate,
              actualValue: 0
            });
          }

          const effLineCgstRate = lineCgstRate > 0 ? lineCgstRate : lineSgstRate;
          const effLineSgstRate = lineSgstRate > 0 ? lineSgstRate : lineCgstRate;

          if (effLineCgstRate > 0) {
            const expectedCgst = roundDecimal(lineTotal * (effLineCgstRate / 100), 2);
            if (!isAmountEqual(expectedCgst, lineCgstAmt, tolerance)) {
              hasLineItemErrors = true;
              addLineItemError(idx, 'cgst_amount', {
                type: 'LINE_ITEM_CGST_MISMATCH',
                field: 'cgst_amount',
                lineIndex: idx,
                message: `Line ${idx + 1}: CGST amount (${lineCgstAmt === 0 ? 'missing / 0.00' : '₹' + lineCgstAmt.toFixed(2)}) does not match calculated ${effLineCgstRate}% tax (${expectedCgst.toFixed(2)}).`,
                expectedValue: expectedCgst,
                actualValue: lineCgstAmt
              });
            }
          }

          if (effLineSgstRate > 0) {
            const expectedSgst = roundDecimal(lineTotal * (effLineSgstRate / 100), 2);
            if (!isAmountEqual(expectedSgst, lineSgstAmt, tolerance)) {
              hasLineItemErrors = true;
              addLineItemError(idx, 'sgst_amount', {
                type: 'LINE_ITEM_SGST_MISMATCH',
                field: 'sgst_amount',
                lineIndex: idx,
                message: `Line ${idx + 1}: SGST amount (${lineSgstAmt === 0 ? 'missing / 0.00' : '₹' + lineSgstAmt.toFixed(2)}) does not match calculated ${effLineSgstRate}% tax (${expectedSgst.toFixed(2)}).`,
                expectedValue: expectedSgst,
                actualValue: lineSgstAmt
              });
            }
          }
        }
      }
    }
  });

  // D. Sum of Line Items vs Subtotal
  let isSubtotalValid = true;
  if (lineItems.length > 0 && sumOfLineTotals > 0 && subtotal > 0) {
    if (!isAmountEqual(sumOfLineTotals, subtotal, tolerance)) {
      isSubtotalValid = false;
      addFieldError('subtotal', {
        type: 'SUBTOTAL_SUM_MISMATCH',
        field: 'subtotal',
        message: `Line items sum (${sumOfLineTotals.toFixed(2)}) does not match Subtotal (${subtotal.toFixed(2)}).`,
        expectedValue: sumOfLineTotals,
        actualValue: subtotal,
        difference: roundDecimal(subtotal - sumOfLineTotals, 2)
      });
    }
  }

  // ──────────────────────────────────────────────
  // 2. GST TAX VALIDATION
  // ──────────────────────────────────────────────
  // Taxable Base = Subtotal - Discount + Freight (and applicable taxable charges)
  let taxableBase = Math.max(0, roundDecimal(subtotal - discount + freight, 2));

  // Fallback 1: If subtotal is missing/0, fallback to sum of line items
  if (taxableBase === 0 && sumOfLineTotals > 0) {
    taxableBase = Math.max(0, roundDecimal(sumOfLineTotals - discount + freight, 2));
  }

  // Fallback 2: If still 0, derive from Total Amount - Total Tax
  if (taxableBase === 0 && totalAmount > 0 && totalTax > 0 && totalAmount > totalTax) {
    taxableBase = Math.max(0, roundDecimal(totalAmount - totalTax - freight + discount, 2));
  }

  // Fallback 3: If still 0, derive from GST Amount and Rate
  if (taxableBase === 0) {
    if (cgstAmount > 0 && cgstRate > 0) {
      taxableBase = roundDecimal((cgstAmount / (cgstRate / 100)), 2);
    } else if (sgstAmount > 0 && sgstRate > 0) {
      taxableBase = roundDecimal((sgstAmount / (sgstRate / 100)), 2);
    } else if (igstAmount > 0 && igstRate > 0) {
      taxableBase = roundDecimal((igstAmount / (igstRate / 100)), 2);
    }
  }

  const hasTaxInfo = Boolean(
    cgstRate > 0 ||
    cgstAmount > 0 ||
    sgstRate > 0 ||
    sgstAmount > 0 ||
    igstRate > 0 ||
    igstAmount > 0 ||
    totalTax > 0 ||
    sumOfLineCgst > 0 ||
    sumOfLineSgst > 0 ||
    sumOfLineIgst > 0
  );

  let expectedCgstAmount = 0;
  let expectedSgstAmount = 0;
  let expectedIgstAmount = 0;
  let expectedTotalTax = 0;

  if (isInterstate) {
    // ----------------------------------------
    // INTERSTATE (IGST)
    // ----------------------------------------
    if (hasTaxInfo) {
      if (igstRate > 0) {
        if (taxableBase > 0) {
          expectedIgstAmount = roundDecimal(taxableBase * (igstRate / 100), 2);
          // Validates IGST Amount against rate (catches missing / 0 as well as wrong amounts!)
          if (!isAmountEqual(expectedIgstAmount, igstAmount, tolerance)) {
            addFieldError('igst_amount', {
              type: 'GST_IGST_AMOUNT_MISMATCH',
              field: 'igst_amount',
              message: `IGST amount (${igstAmount === 0 ? 'missing / 0.00' : '₹' + igstAmount.toFixed(2)}) does not match calculated ${igstRate}% tax on taxable base ₹${taxableBase.toFixed(2)}. Expected: ₹${expectedIgstAmount.toFixed(2)}.`,
              expectedValue: expectedIgstAmount,
              actualValue: igstAmount,
              difference: roundDecimal(igstAmount - expectedIgstAmount, 2)
            });

            // Also flag IGST Rate as mismatch when rate does not produce extracted tax
            if (igstAmount > 0) {
              const expectedRate = roundDecimal((igstAmount / taxableBase) * 100, 2);
              addFieldError('igst_rate', {
                type: 'GST_IGST_RATE_MISMATCH',
                field: 'igst_rate',
                message: `IGST rate (${igstRate}%) does not match amount ₹${igstAmount.toFixed(2)} on taxable base ₹${taxableBase.toFixed(2)}. Expected: ${expectedRate}%.`,
                expectedValue: expectedRate,
                actualValue: igstRate,
                difference: roundDecimal(igstRate - expectedRate, 2)
              });
            }
          }
        } else if (igstAmount === 0) {
          addFieldError('igst_amount', {
            type: 'GST_IGST_AMOUNT_MISSING',
            field: 'igst_amount',
            message: `IGST amount is missing or 0.00 for ${igstRate}% tax rate.`,
            expectedValue: totalTax > 0 ? totalTax : 0,
            actualValue: 0
          });
        }
      } else if (igstAmount > 0) {
        // Amount is present but rate is erased/missing
        const calcRate = taxableBase > 0 ? roundDecimal((igstAmount / taxableBase) * 100, 2) : 0;
        addFieldError('igst_rate', {
          type: 'GST_IGST_RATE_MISSING',
          field: 'igst_rate',
          message: `IGST rate is missing or 0%. ${calcRate > 0 ? `Calculated rate: ${calcRate}% for amount ₹${igstAmount.toFixed(2)} on taxable base ₹${taxableBase.toFixed(2)}.` : `IGST amount ₹${igstAmount.toFixed(2)} present without tax rate.`}`,
          expectedValue: calcRate > 0 ? calcRate : 18,
          actualValue: 0
        });
      }

      // Expected Total Tax for Interstate
      expectedTotalTax = taxLevel === 'line_item' && sumOfLineIgst > 0
        ? sumOfLineIgst
        : (expectedIgstAmount > 0 ? expectedIgstAmount : igstAmount);

      if (totalTax > 0 && expectedTotalTax > 0 && !isAmountEqual(expectedTotalTax, totalTax, tolerance)) {
        addFieldError('tax_amount', {
          type: 'TOTAL_TAX_MISMATCH',
          field: 'tax_amount',
          message: `Total Tax (₹${totalTax.toFixed(2)}) does not match the IGST amount (₹${expectedTotalTax.toFixed(2)}). Expected: ₹${expectedTotalTax.toFixed(2)}.`,
          expectedValue: expectedTotalTax,
          actualValue: totalTax,
          difference: roundDecimal(totalTax - expectedTotalTax, 2)
        });
      }
    }
  } else {
    // ----------------------------------------
    // INTRASTATE (CGST + SGST)
    // ----------------------------------------
    if (hasTaxInfo) {
      // 1. Rate Parity & Rate Presence (runs even if taxableBase <= 0!)
      if (cgstRate > 0 && sgstRate > 0) {
        if (Math.abs(cgstRate - sgstRate) > 0.001) {
          addFieldError('cgst_rate', {
            type: 'GST_RATE_PARITY',
            field: 'cgst_rate',
            message: `CGST rate (${cgstRate}%) and SGST rate (${sgstRate}%) must be identical for Intrastate transactions.`,
            expectedValue: sgstRate,
            actualValue: cgstRate
          });
          addFieldError('sgst_rate', {
            type: 'GST_RATE_PARITY',
            field: 'sgst_rate',
            message: `SGST rate (${sgstRate}%) and CGST rate (${cgstRate}%) must be identical for Intrastate transactions.`,
            expectedValue: cgstRate,
            actualValue: sgstRate
          });
        }
      } else if (cgstRate > 0 && sgstRate === 0) {
        // SGST Rate was erased or missing
        addFieldError('sgst_rate', {
          type: 'GST_RATE_MISSING',
          field: 'sgst_rate',
          message: `SGST rate is missing or 0%. Must match CGST rate (${cgstRate}%). Expected: ${cgstRate}%.`,
          expectedValue: cgstRate,
          actualValue: 0
        });
      } else if (sgstRate > 0 && cgstRate === 0) {
        // CGST Rate was erased or missing
        addFieldError('cgst_rate', {
          type: 'GST_RATE_MISSING',
          field: 'cgst_rate',
          message: `CGST rate is missing or 0%. Must match SGST rate (${sgstRate}%). Expected: ${sgstRate}%.`,
          expectedValue: sgstRate,
          actualValue: 0
        });
      } else {
        // Both rates are 0/empty, but tax amounts exist
        if (cgstAmount > 0) {
          const calcRate = taxableBase > 0 ? roundDecimal((cgstAmount / taxableBase) * 100, 2) : 0;
          addFieldError('cgst_rate', {
            type: 'GST_RATE_MISSING',
            field: 'cgst_rate',
            message: `CGST rate is missing or 0%. ${calcRate > 0 ? `Calculated rate: ${calcRate}% for amount ₹${cgstAmount.toFixed(2)}.` : `CGST amount ₹${cgstAmount.toFixed(2)} present without rate.`}`,
            expectedValue: calcRate > 0 ? calcRate : 9,
            actualValue: 0
          });
        }
        if (sgstAmount > 0) {
          const calcRate = taxableBase > 0 ? roundDecimal((sgstAmount / taxableBase) * 100, 2) : 0;
          addFieldError('sgst_rate', {
            type: 'GST_RATE_MISSING',
            field: 'sgst_rate',
            message: `SGST rate is missing or 0%. ${calcRate > 0 ? `Calculated rate: ${calcRate}% for amount ₹${sgstAmount.toFixed(2)}.` : `SGST amount ₹${sgstAmount.toFixed(2)} present without rate.`}`,
            expectedValue: calcRate > 0 ? calcRate : 9,
            actualValue: 0
          });
        }
      }

      // 2. Expected CGST & SGST Amounts from Rates
      const effectiveCgstRate = cgstRate > 0 ? cgstRate : sgstRate;
      const effectiveSgstRate = sgstRate > 0 ? sgstRate : cgstRate;

      if (effectiveCgstRate > 0 && taxableBase > 0) {
        expectedCgstAmount = roundDecimal(taxableBase * (effectiveCgstRate / 100), 2);
      } else if (cgstAmount > 0) {
        expectedCgstAmount = cgstAmount;
      }

      if (effectiveSgstRate > 0 && taxableBase > 0) {
        expectedSgstAmount = roundDecimal(taxableBase * (effectiveSgstRate / 100), 2);
      } else if (sgstAmount > 0) {
        expectedSgstAmount = sgstAmount;
      }

      // 3. CGST Amount Validation (Flag missing / 0 or wrong amount!)
      if (effectiveCgstRate > 0) {
        if (taxableBase > 0 && !isAmountEqual(expectedCgstAmount, cgstAmount, tolerance)) {
          addFieldError('cgst_amount', {
            type: 'GST_CGST_AMOUNT_MISMATCH',
            field: 'cgst_amount',
            message: `CGST amount (${cgstAmount === 0 ? 'missing / 0.00' : '₹' + cgstAmount.toFixed(2)}) does not match calculated ${effectiveCgstRate}% tax on taxable base ₹${taxableBase.toFixed(2)}. Expected: ₹${expectedCgstAmount.toFixed(2)}.`,
            expectedValue: expectedCgstAmount,
            actualValue: cgstAmount,
            difference: roundDecimal(cgstAmount - expectedCgstAmount, 2)
          });
          if (cgstAmount > 0) {
            const expCgstRate = roundDecimal((cgstAmount / taxableBase) * 100, 2);
            addFieldError('cgst_rate', {
              type: 'GST_CGST_RATE_MISMATCH',
              field: 'cgst_rate',
              message: `CGST rate (${cgstRate}%) does not match amount ₹${cgstAmount.toFixed(2)} on taxable base ₹${taxableBase.toFixed(2)}. Expected: ${expCgstRate}%.`,
              expectedValue: expCgstRate,
              actualValue: cgstRate,
              difference: roundDecimal(cgstRate - expCgstRate, 2)
            });
          }
        } else if (taxableBase === 0 && cgstAmount === 0 && sgstAmount > 0) {
          addFieldError('cgst_amount', {
            type: 'GST_AMOUNT_MISSING',
            field: 'cgst_amount',
            message: `CGST amount is missing or 0.00. Must match SGST amount (₹${sgstAmount.toFixed(2)}).`,
            expectedValue: sgstAmount,
            actualValue: 0
          });
        }
      }

      // 4. SGST Amount Validation (Flag missing / 0 or wrong amount!)
      if (effectiveSgstRate > 0) {
        if (taxableBase > 0 && !isAmountEqual(expectedSgstAmount, sgstAmount, tolerance)) {
          addFieldError('sgst_amount', {
            type: 'GST_SGST_AMOUNT_MISMATCH',
            field: 'sgst_amount',
            message: `SGST amount (${sgstAmount === 0 ? 'missing / 0.00' : '₹' + sgstAmount.toFixed(2)}) does not match calculated ${effectiveSgstRate}% tax on taxable base ₹${taxableBase.toFixed(2)}. Expected: ₹${expectedSgstAmount.toFixed(2)}.`,
            expectedValue: expectedSgstAmount,
            actualValue: sgstAmount,
            difference: roundDecimal(sgstAmount - expectedSgstAmount, 2)
          });
          if (sgstAmount > 0) {
            const expSgstRate = roundDecimal((sgstAmount / taxableBase) * 100, 2);
            addFieldError('sgst_rate', {
              type: 'GST_SGST_RATE_MISMATCH',
              field: 'sgst_rate',
              message: `SGST rate (${sgstRate}%) does not match amount ₹${sgstAmount.toFixed(2)} on taxable base ₹${taxableBase.toFixed(2)}. Expected: ${expSgstRate}%.`,
              expectedValue: expSgstRate,
              actualValue: sgstRate,
              difference: roundDecimal(sgstRate - expSgstRate, 2)
            });
          }
        } else if (taxableBase === 0 && sgstAmount === 0 && cgstAmount > 0) {
          addFieldError('sgst_amount', {
            type: 'GST_AMOUNT_MISSING',
            field: 'sgst_amount',
            message: `SGST amount is missing or 0.00. Must match CGST amount (₹${cgstAmount.toFixed(2)}).`,
            expectedValue: cgstAmount,
            actualValue: 0
          });
        }
      }

      // 5. Amount Parity: CGST Amount must equal SGST Amount in Intrastate
      if (cgstAmount > 0 && sgstAmount > 0) {
        if (!isAmountEqual(cgstAmount, sgstAmount, tolerance)) {
          if (!fieldErrors['cgst_amount'] && !fieldErrors['sgst_amount']) {
            addFieldError('sgst_amount', {
              type: 'GST_AMOUNT_PARITY',
              field: 'sgst_amount',
              message: `SGST amount (₹${sgstAmount.toFixed(2)}) does not match CGST amount (₹${cgstAmount.toFixed(2)}). They must be equal for Intrastate tax.`,
              expectedValue: cgstAmount,
              actualValue: sgstAmount
            });
          }
        }
      } else if (cgstAmount > 0 && sgstAmount === 0 && !fieldErrors['sgst_amount']) {
        addFieldError('sgst_amount', {
          type: 'GST_AMOUNT_MISSING',
          field: 'sgst_amount',
          message: `SGST amount is missing or 0.00. Must match CGST amount (₹${cgstAmount.toFixed(2)}). Expected: ₹${cgstAmount.toFixed(2)}.`,
          expectedValue: cgstAmount,
          actualValue: 0
        });
      } else if (sgstAmount > 0 && cgstAmount === 0 && !fieldErrors['cgst_amount']) {
        addFieldError('cgst_amount', {
          type: 'GST_AMOUNT_MISSING',
          field: 'cgst_amount',
          message: `CGST amount is missing or 0.00. Must match SGST amount (₹${sgstAmount.toFixed(2)}). Expected: ₹${sgstAmount.toFixed(2)}.`,
          expectedValue: sgstAmount,
          actualValue: 0
        });
      }

      // 6. Total Tax Reconciliation (CGST + SGST vs Total Tax)
      if (taxLevel === 'line_item' && (sumOfLineCgst > 0 || sumOfLineSgst > 0)) {
        expectedTotalTax = roundDecimal(sumOfLineCgst + sumOfLineSgst, 2);
      } else {
        expectedTotalTax = roundDecimal(
          (expectedCgstAmount > 0 ? expectedCgstAmount : cgstAmount) +
          (expectedSgstAmount > 0 ? expectedSgstAmount : sgstAmount),
          2
        );
      }

      const extractedSumOfGst = roundDecimal(cgstAmount + sgstAmount, 2);
      if (totalTax > 0) {
        if (!isAmountEqual(extractedSumOfGst, totalTax, tolerance) || !isAmountEqual(expectedTotalTax, totalTax, tolerance)) {
          addFieldError('tax_amount', {
            type: 'TOTAL_TAX_MISMATCH',
            field: 'tax_amount',
            message: `Total Tax (₹${totalTax.toFixed(2)}) does not match the sum of CGST + SGST (₹${extractedSumOfGst.toFixed(2)}). Expected: ₹${expectedTotalTax.toFixed(2)}.`,
            expectedValue: expectedTotalTax,
            actualValue: totalTax,
            difference: roundDecimal(totalTax - expectedTotalTax, 2)
          });
        }
      }
    }
  }

  // ──────────────────────────────────────────────
  // 3. TOTAL AMOUNT VALIDATION
  // ──────────────────────────────────────────────
  // Formula: Subtotal - Discount + Freight + Total Tax + Round Off = Total Amount
  const effectiveTax = totalTax > 0 ? totalTax : expectedTotalTax;
  const expectedTotalAmount = roundDecimal(subtotal - discount + freight + effectiveTax + roundOff, 2);

  let isArithmeticValid = true;
  if (hasFinancialValues && totalAmount > 0) {
    if (!isAmountEqual(expectedTotalAmount, totalAmount, tolerance)) {
      isArithmeticValid = false;
      addFieldError('total_amount', {
        type: 'TOTAL_AMOUNT_MISMATCH',
        field: 'total_amount',
        message: `Invoice Total (${totalAmount.toFixed(2)}) does not match the calculated amount. Expected: ₹${expectedTotalAmount.toFixed(2)}.`,
        expectedValue: expectedTotalAmount,
        actualValue: totalAmount,
        difference: roundDecimal(totalAmount - expectedTotalAmount, 2),
        formula: `Subtotal (${subtotal.toFixed(2)}) - Discount (${discount.toFixed(2)}) + Freight (${freight.toFixed(2)}) + Total Tax (${effectiveTax.toFixed(2)}) + Round Off (${roundOff.toFixed(2)}) = ₹${expectedTotalAmount.toFixed(2)}`
      });
    }
  }

  return {
    isValid: errors.length === 0,
    hasFinancialValues,
    isSubtotalValid,
    isArithmeticValid,
    hasLineItemErrors,
    errors,
    fieldErrors,
    lineItemErrors,
    summary: {
      subtotal,
      discount,
      freight,
      taxableBase,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      totalTax,
      roundOff,
      totalAmount,
      currentTaxType,
      isInterstate,
      sumOfLineTotals,
      sumOfLineCgst,
      sumOfLineSgst,
      sumOfLineIgst,
      expectedCgstAmount,
      expectedSgstAmount,
      expectedIgstAmount,
      expectedTotalTax,
      expectedTotalAmount
    }
  };
}

