/**
 * Automated Test Suite for Invoice Arithmetic & GST Validation Engine
 * 
 * Verifies 10 scenarios with actual invoice data:
 * 1. Clean Intrastate Invoice (SKP/25-26/225)
 * 2. Clean Paisa-precision Invoice (Invoice1)
 * 3. Incorrect GST Amount Detection
 * 4. Inconsistent GST Rates (Parity Check)
 * 5. Line Item Multiplication Mismatch
 * 6. Line Item Sum vs Subtotal Mismatch
 * 7. Total Tax vs GST Sum Mismatch
 * 8. Grand Total Formula Mismatch
 * 9. Clean Interstate (IGST) Invoice
 * 10. Legitimate Fractional Rounding Tolerance (No False Positives)
 */

import { validateInvoice, parseAmount, roundDecimal, formatCurrency, isAmountEqual } from './invoiceValidationEngine.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

console.log('====================================================');
console.log(' RUNNING INVOICE ARITHMETIC & GST VALIDATION TESTS');
console.log('====================================================\n');

// ──────────────────────────────────────────────
// TEST 1: SKP/25-26/225 (Actual Invoice, Clean Intrastate)
// ──────────────────────────────────────────────
console.log('Test 1: Actual Invoice SKP/25-26/225 (Clean Intrastate)');
const t1Result = validateInvoice({
  financials: {
    subtotal: '28800.00',
    discount: '0.00',
    freight: '0.00',
    cgst_rate: '9',
    cgst_amount: '2592.00',
    sgst_rate: '9',
    sgst_amount: '2592.00',
    total_tax: '5184.00',
    round_off: '0.00',
    total_amount: '33984.00'
  },
  lineItems: [
    { quantity: '100', unit_price: '288', line_total: '28800' }
  ],
  taxType: 'INTRASTATE TAX'
});
assert(t1Result.isValid === true, 'Invoice marked as valid');
assert(t1Result.errors.length === 0, 'No errors found');
assert(t1Result.isSubtotalValid === true, 'Subtotal matches line items');
assert(t1Result.isArithmeticValid === true, 'Grand total matches formula');
assert(t1Result.summary.taxableBase === 28800, 'Taxable base is 28800.00');

// ──────────────────────────────────────────────
// TEST 2: Invoice1 (Actual Invoice, Paisa Precision)
// ──────────────────────────────────────────────
console.log('\nTest 2: Actual Invoice1 (Paisa Precision)');
const t2Result = validateInvoice({
  financials: {
    subtotal: '13347.46',
    discount: '0.00',
    freight: '0.00',
    cgst_rate: '9',
    cgst_amount: '1201.27',
    sgst_rate: '9',
    sgst_amount: '1201.27',
    total_tax: '2402.54',
    round_off: '0.00',
    total_amount: '15750.00'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t2Result.isValid === true, 'Invoice marked as valid');
assert(t2Result.errors.length === 0, 'Zero errors with fractional paise');
assert(t2Result.summary.expectedTotalAmount === 15750.00, 'Calculated total matches 15750.00');

// ──────────────────────────────────────────────
// TEST 3: Incorrect GST Amount Detection
// ──────────────────────────────────────────────
console.log('\nTest 3: Incorrect GST Amount (Extracted ₹250.00 vs Expected ₹238.50 on ₹2650.00 @ 9%)');
const t3Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    discount: '0.00',
    freight: '0.00',
    cgst_rate: '9',
    cgst_amount: '250.00', // Incorrect! Expected is 238.50
    sgst_rate: '9',
    sgst_amount: '238.50',
    total_tax: '477.00',
    round_off: '0.00',
    total_amount: '3127.00'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t3Result.isValid === false, 'Invoice correctly marked invalid');
assert(Boolean(t3Result.fieldErrors['cgst_amount']), 'Field error flagged on cgst_amount');
assert(t3Result.fieldErrors['cgst_amount'].expectedValue === 238.50, 'Expected CGST is 238.50');
assert(t3Result.fieldErrors['cgst_amount'].actualValue === 250.00, 'Actual CGST is 250.00');

// ──────────────────────────────────────────────
// TEST 4: Inconsistent GST Rates (Parity Check)
// ──────────────────────────────────────────────
console.log('\nTest 4: Inconsistent GST Rates (CGST 9% vs SGST 14%)');
const t4Result = validateInvoice({
  financials: {
    subtotal: '1000.00',
    cgst_rate: '9',
    cgst_amount: '90.00',
    sgst_rate: '14', // Inconsistent!
    sgst_amount: '140.00',
    total_tax: '230.00',
    total_amount: '1230.00'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t4Result.isValid === false, 'Invoice marked invalid due to rate parity violation');
assert(Boolean(t4Result.fieldErrors['cgst_rate']), 'Field error on cgst_rate');
assert(Boolean(t4Result.fieldErrors['sgst_rate']), 'Field error on sgst_rate');
assert(t4Result.fieldErrors['cgst_rate'].type === 'GST_RATE_PARITY', 'Error type is GST_RATE_PARITY');

// ──────────────────────────────────────────────
// TEST 5: Line Item Multiplication Mismatch
// ──────────────────────────────────────────────
console.log('\nTest 5: Line Item Product Mismatch (Qty 5 × ₹100 != ₹600)');
const t5Result = validateInvoice({
  financials: {
    subtotal: '600.00',
    total_tax: '0.00',
    total_amount: '600.00'
  },
  lineItems: [
    { quantity: '5', unit_price: '100', line_total: '600' } // Should be 500!
  ]
});
assert(t5Result.isValid === false, 'Invoice marked invalid');
assert(t5Result.hasLineItemErrors === true, 'hasLineItemErrors is true');
assert(Boolean(t5Result.lineItemErrors[0]?.fieldErrors?.['line_total']), 'Line 1 line_total flagged with error');
assert(t5Result.lineItemErrors[0].fieldErrors['line_total'].expectedValue === 500, 'Expected Line Total is 500');

// ──────────────────────────────────────────────
// TEST 6: Line Items Sum vs Subtotal Mismatch
// ──────────────────────────────────────────────
console.log('\nTest 6: Line Items Sum vs Subtotal (Lines Sum ₹1,200 != Subtotal ₹1,500)');
const t6Result = validateInvoice({
  financials: {
    subtotal: '1500.00',
    total_tax: '0.00',
    total_amount: '1500.00'
  },
  lineItems: [
    { quantity: '5', unit_price: '100', line_total: '500' },
    { quantity: '7', unit_price: '100', line_total: '700' }
  ]
});
assert(t6Result.isValid === false, 'Invoice marked invalid');
assert(t6Result.isSubtotalValid === false, 'isSubtotalValid is false');
assert(Boolean(t6Result.fieldErrors['subtotal']), 'Field error on subtotal');
assert(t6Result.fieldErrors['subtotal'].expectedValue === 1200, 'Expected subtotal is 1200');

// ──────────────────────────────────────────────
// TEST 7: Total Tax vs GST Sum Mismatch
// ──────────────────────────────────────────────
console.log('\nTest 7: Total Tax vs GST Sum (CGST ₹238.50 + SGST ₹238.50 != Total Tax ₹500.00)');
const t7Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    cgst_rate: '9',
    cgst_amount: '238.50',
    sgst_rate: '9',
    sgst_amount: '238.50',
    total_tax: '500.00', // Incorrect! Expected is 477.00
    total_amount: '3150.00'
  },
  lineItems: []
});
assert(t7Result.isValid === false, 'Invoice marked invalid');
assert(Boolean(t7Result.fieldErrors['tax_amount']), 'Field error on tax_amount');
assert(t7Result.fieldErrors['tax_amount'].expectedValue === 477.00, 'Expected Total Tax is 477.00');

// ──────────────────────────────────────────────
// TEST 8: Grand Total Formula Mismatch
// ──────────────────────────────────────────────
console.log('\nTest 8: Grand Total Formula Mismatch (Subtotal 2650 + Tax 477 = 3127, Extracted is 3150)');
const t8Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    discount: '0.00',
    freight: '0.00',
    cgst_rate: '9',
    cgst_amount: '238.50',
    sgst_rate: '9',
    sgst_amount: '238.50',
    total_tax: '477.00',
    round_off: '0.00',
    total_amount: '3150.00' // Extracted total mismatch!
  },
  lineItems: []
});
assert(t8Result.isValid === false, 'Invoice marked invalid');
assert(t8Result.isArithmeticValid === false, 'isArithmeticValid is false');
assert(Boolean(t8Result.fieldErrors['total_amount']), 'Field error on total_amount');
assert(t8Result.fieldErrors['total_amount'].expectedValue === 3127.00, 'Expected Total is 3127.00');

// ──────────────────────────────────────────────
// TEST 9: Clean Interstate (IGST) Invoice
// ──────────────────────────────────────────────
console.log('\nTest 9: Clean Interstate Invoice (IGST 18% on ₹10,000)');
const t9Result = validateInvoice({
  financials: {
    subtotal: '10000.00',
    discount: '500.00', // Taxable base 9500
    freight: '200.00',  // Taxable base 9700
    igst_rate: '18',
    igst_amount: '1746.00', // 9700 * 0.18 = 1746.00
    total_tax: '1746.00',
    round_off: '0.00',
    total_amount: '11446.00' // 10000 - 500 + 200 + 1746 = 11446.00
  },
  lineItems: [],
  taxType: 'INTERSTATE TAX'
});
assert(t9Result.isValid === true, 'Interstate invoice marked valid');
assert(t9Result.summary.isInterstate === true, 'isInterstate is true');
assert(t9Result.summary.taxableBase === 9700, 'Taxable base is 9700 (10000 - 500 + 200)');
assert(t9Result.errors.length === 0, 'No errors found');

// ──────────────────────────────────────────────
// TEST 10: Fractional Paisa Rounding Tolerance
// ──────────────────────────────────────────────
console.log('\nTest 10: Fractional Paisa Rounding Tolerance (₹0.02 variance allowed without false positive)');
const t10Result = validateInvoice({
  financials: {
    subtotal: '100.00',
    cgst_rate: '9',
    cgst_amount: '9.01', // 1 paisa rounding difference
    sgst_rate: '9',
    sgst_amount: '9.01', // 1 paisa rounding difference
    total_tax: '18.02',
    total_amount: '118.02'
  },
  lineItems: [],
  options: { tolerance: 0.05 }
});
assert(t10Result.isValid === true, 'Tolerated fractional variance without false positive');
assert(t10Result.errors.length === 0, '0 errors within 5-paise tolerance');

// ──────────────────────────────────────────────
// TEST 11: Erased SGST Amount (User Image 1)
// ──────────────────────────────────────────────
console.log('\nTest 11: Erased SGST Amount (CGST: 9% / 238.5, SGST: 9% / [erased/empty], Taxable: 2650)');
const t11Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    discount: '0.00',
    freight: '0.00',
    cgst_rate: '9',
    cgst_amount: '238.5',
    sgst_rate: '9',
    sgst_amount: '', // Erased by user!
    total_tax: '477.0',
    total_amount: '3127.0'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t11Result.isValid === false, 'Marked invalid when SGST amount is erased');
assert(Boolean(t11Result.fieldErrors['sgst_amount']), 'Field error flagged on sgst_amount');
assert(t11Result.fieldErrors['sgst_amount'].expectedValue === 238.50, 'Expected SGST amount is 238.50');
assert(Boolean(t11Result.fieldErrors['tax_amount']), 'Field error flagged on total_tax (sum mismatch)');

// ──────────────────────────────────────────────
// TEST 12: Erased CGST Rate & SGST Amount (User Image 2)
// ──────────────────────────────────────────────
console.log('\nTest 12: Erased CGST Rate & SGST Amount (CGST: [erased] / 238.5, SGST: 9% / [erased])');
const t12Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    discount: '0.00',
    freight: '0.00',
    cgst_rate: '',  // Erased by user!
    cgst_amount: '238.5',
    sgst_rate: '9',
    sgst_amount: '', // Erased by user!
    total_tax: '477.0',
    total_amount: '3127.0'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t12Result.isValid === false, 'Marked invalid when rate and amount are erased');
assert(Boolean(t12Result.fieldErrors['cgst_rate']), 'Field error flagged on cgst_rate (missing)');
assert(Boolean(t12Result.fieldErrors['sgst_amount']), 'Field error flagged on sgst_amount (missing)');
assert(t12Result.fieldErrors['cgst_rate'].expectedValue === 9, 'Expected CGST rate is 9%');
assert(t12Result.fieldErrors['sgst_amount'].expectedValue === 238.50, 'Expected SGST amount is 238.50');

// ──────────────────────────────────────────────
// TEST 13: Erased Both Rates with Amounts Present
// ──────────────────────────────────────────────
console.log('\nTest 13: Erased Both Rates with Amounts Present (CGST: 238.5, SGST: 238.5, Rates empty)');
const t13Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    cgst_rate: '',
    cgst_amount: '238.50',
    sgst_rate: '',
    sgst_amount: '238.50',
    total_tax: '477.00',
    total_amount: '3127.00'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t13Result.isValid === false, 'Marked invalid when both rates are erased');
assert(Boolean(t13Result.fieldErrors['cgst_rate']), 'Field error on cgst_rate');
assert(Boolean(t13Result.fieldErrors['sgst_rate']), 'Field error on sgst_rate');

// ──────────────────────────────────────────────
// TEST 14: Erased Both Amounts with Rates Present
// ──────────────────────────────────────────────
console.log('\nTest 14: Erased Both Amounts with Rates Present (CGST: 9%, SGST: 9%, Amounts empty)');
const t14Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    cgst_rate: '9',
    cgst_amount: '',
    sgst_rate: '9',
    sgst_amount: '',
    total_tax: '477.00',
    total_amount: '3127.00'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t14Result.isValid === false, 'Marked invalid when both amounts are erased');
assert(Boolean(t14Result.fieldErrors['cgst_amount']), 'Field error on cgst_amount');
assert(Boolean(t14Result.fieldErrors['sgst_amount']), 'Field error on sgst_amount');

// ──────────────────────────────────────────────
// TEST 15: Erased IGST Amount when Rate Present
// ──────────────────────────────────────────────
console.log('\nTest 15: Erased IGST Amount (IGST Rate: 18%, Amount: [erased], Taxable: 10000)');
const t15Result = validateInvoice({
  financials: {
    subtotal: '10000.00',
    igst_rate: '18',
    igst_amount: '', // Erased!
    total_tax: '1800.00',
    total_amount: '11800.00'
  },
  lineItems: [],
  taxType: 'INTERSTATE TAX'
});
assert(t15Result.isValid === false, 'Marked invalid when IGST amount is erased');
assert(Boolean(t15Result.fieldErrors['igst_amount']), 'Field error on igst_amount');
assert(t15Result.fieldErrors['igst_amount'].expectedValue === 1800.00, 'Expected IGST is 1800.00');

// ──────────────────────────────────────────────
// TEST 16: Erased IGST Rate when Amount Present
// ──────────────────────────────────────────────
console.log('\nTest 16: Erased IGST Rate (IGST Amount: 1800, Rate: [erased], Taxable: 10000)');
const t15bResult = validateInvoice({
  financials: {
    subtotal: '10000.00',
    igst_rate: '', // Erased!
    igst_amount: '1800.00',
    total_tax: '1800.00',
    total_amount: '11800.00'
  },
  lineItems: [],
  taxType: 'INTERSTATE TAX'
});
assert(t15bResult.isValid === false, 'Marked invalid when IGST rate is erased');
assert(Boolean(t15bResult.fieldErrors['igst_rate']), 'Field error on igst_rate');
assert(t15bResult.fieldErrors['igst_rate'].expectedValue === 18, 'Expected IGST rate is 18%');


// ──────────────────────────────────────────────
// TEST 17: User's Ravago Shah Polymers Invoice (State 29 vs 33 Auto-detected Interstate)
// ──────────────────────────────────────────────
console.log('\nTest 17: Ravago Shah Polymers Invoice (Karnataka 29 to Tamil Nadu 33)');
const t17Result = validateInvoice({
  financials: {
    subtotal: '447000.00',
    discount: '0.00',
    freight: '0.00',
    igst_rate: '18',
    igst_amount: '80460.00',
    total_tax: '80460.00',
    round_off: '0.00',
    total_amount: '527460.00',
    vendor_gstin: '29AAACR1234A1Z5',    // Karnataka (29)
    customer_gstin: '33AACCA2990E1Z0'   // Tamil Nadu (33)
  },
  lineItems: [
    { quantity: '1000', unit_price: '447.00', line_total: '447000.00' }
  ]
  // Note: taxType is omitted to test AUTO-DETECTION from GSTIN state codes!
});
assert(t17Result.isValid === true, 'Ravago invoice auto-detected and marked valid');
assert(t17Result.summary.isInterstate === true, 'Auto-detected Interstate regime from GSTIN state codes');
assert(t17Result.summary.taxableBase === 447000, 'Taxable base is 447,000.00');
assert(t17Result.errors.length === 0, 'Zero errors on Interstate validation');

// ──────────────────────────────────────────────
// TEST 18: Erased Subtotal with GST Amount & Rate (Fallbacks)
// ──────────────────────────────────────────────
console.log('\nTest 18: Erased Subtotal with GST Validation Fallbacks (Line sum 2650, Taxable derived)');
const t18Result = validateInvoice({
  financials: {
    subtotal: '', // Erased by user!
    discount: '',
    freight: '0',
    cgst_rate: '9',
    cgst_amount: '238.5',
    sgst_rate: '9',
    sgst_amount: '', // Erased by user!
    total_tax: '477.0',
    round_off: '0',
    total_amount: '3127.0'
  },
  lineItems: [
    { quantity: '1', unit_price: '2650', line_total: '2650' }
  ],
  taxType: 'INTRASTATE TAX'
});
assert(t18Result.isValid === false, 'Marked invalid when SGST amount erased with empty subtotal');
assert(Boolean(t18Result.fieldErrors['sgst_amount']), 'Field error flagged on sgst_amount even when subtotal is empty');
assert(t18Result.fieldErrors['sgst_amount'].expectedValue === 238.50, 'Expected SGST is 238.50 via line sum fallback');


// ──────────────────────────────────────────────
// TEST 19: Wrong IGST Rate (1% on ₹19,558.96 with ₹3,520.61 tax)
// ──────────────────────────────────────────────
console.log('\nTest 19: Wrong IGST Rate (1% on ₹19,558.96 with ₹3,520.61 tax)');
const t19Result = validateInvoice({
  financials: {
    subtotal: '19558.96',
    igst_rate: '1', // User entered 1% instead of 18%!
    igst_amount: '3520.61',
    total_tax: '3520.61',
    total_amount: '23079.57'
  },
  lineItems: [],
  taxType: 'INTERSTATE TAX'
});
assert(t19Result.isValid === false, 'Marked invalid when wrong IGST rate is entered');
assert(Boolean(t19Result.fieldErrors['igst_rate']), 'Field error flagged on igst_rate');
assert(t19Result.fieldErrors['igst_rate'].type === 'GST_IGST_RATE_MISMATCH', 'Error type is GST_IGST_RATE_MISMATCH');
assert(t19Result.fieldErrors['igst_rate'].expectedValue === 18, 'Expected IGST rate is 18%');
assert(Boolean(t19Result.fieldErrors['igst_amount']), 'Field error flagged on igst_amount');

// ──────────────────────────────────────────────
// TEST 20: Wrong CGST & SGST Rates (1% on ₹2,650 with ₹238.50 taxes)
// ──────────────────────────────────────────────
console.log('\nTest 20: Wrong CGST & SGST Rates (1% on ₹2,650 with ₹238.50 taxes)');
const t20Result = validateInvoice({
  financials: {
    subtotal: '2650.00',
    cgst_rate: '1', // User entered 1% instead of 9%!
    cgst_amount: '238.50',
    sgst_rate: '1', // User entered 1% instead of 9%!
    sgst_amount: '238.50',
    total_tax: '477.00',
    total_amount: '3127.00'
  },
  lineItems: [],
  taxType: 'INTRASTATE TAX'
});
assert(t20Result.isValid === false, 'Marked invalid when wrong CGST/SGST rates are entered');
assert(Boolean(t20Result.fieldErrors['cgst_rate']), 'Field error flagged on cgst_rate');
assert(t20Result.fieldErrors['cgst_rate'].type === 'GST_CGST_RATE_MISMATCH', 'Error type is GST_CGST_RATE_MISMATCH');
assert(t20Result.fieldErrors['cgst_rate'].expectedValue === 9, 'Expected CGST rate is 9%');
assert(Boolean(t20Result.fieldErrors['sgst_rate']), 'Field error flagged on sgst_rate');
assert(t20Result.fieldErrors['sgst_rate'].type === 'GST_SGST_RATE_MISMATCH', 'Error type is GST_SGST_RATE_MISMATCH');
assert(t20Result.fieldErrors['sgst_rate'].expectedValue === 9, 'Expected SGST rate is 9%');

// ──────────────────────────────────────────────
// TEST 21: Auto-detect Interstate from Single Total Tax (CGST/SGST = 0, no vendor GSTIN)
// ──────────────────────────────────────────────
console.log('\nTest 21: Ravago Invoice Auto-detect Interstate from Single Total Tax (0 CGST/SGST)');
const t21Result = validateInvoice({
  financials: {
    subtotal: '447000.00',
    cgst_rate: '0',
    cgst_amount: '0',
    sgst_rate: '0',
    sgst_amount: '0',
    igst_rate: '18',
    igst_amount: '80460.00',
    total_tax: '80460.00',
    total_amount: '527460.00'
  },
  lineItems: [
    { quantity: '1000', unit_price: '447.00', line_total: '447000.00' }
  ]
  // taxType omitted; should auto-detect INTERSTATE because totalTax > 0 and cgst/sgst are 0
});
assert(t21Result.isValid === true, 'Invoice auto-detected as valid Interstate');
assert(t21Result.summary.isInterstate === true, 'Regime auto-detected as Interstate');
assert(t21Result.errors.length === 0, 'Zero errors on auto-detected Interstate invoice');


console.log('\n====================================================');
console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('====================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}

