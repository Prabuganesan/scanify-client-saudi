/**
 * Test Suite for ZATCA E-Invoicing Validation Engine
 */

import {
  validateZatcaInvoice,
  validateZatcaVatNumber,
  decodeZatcaTlvQr,
  generateZatcaTlvQr,
  generateZatcaUuid,
  isValidZatcaUuid,
  validateSaudiAddress,
  INITIAL_ZATCA_PIH
} from './zatcaValidationEngine.js';

console.log('=================================================================');
console.log('🧪 RUNNING ZATCA VALIDATION ENGINE TEST SUITE');
console.log('=================================================================\n');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passCount++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failCount++;
  }
}

// -------------------------------------------------------------
// TEST 1: VAT Number Validation (Rule 1 & 2)
// -------------------------------------------------------------
console.log('Test 1: VAT Number Structure (Rule 1 & 2)');
const validVat1 = validateZatcaVatNumber('300065257200003');
assert(validVat1.valid === true, 'Valid 15-digit KSA VAT starting & ending with 3 accepted');

const invalidVatLength = validateZatcaVatNumber('30006525720000');
assert(invalidVatLength.valid === false && invalidVatLength.error.includes('15 digits'), 'Rejects 14-digit VAT');

const invalidVatPrefix = validateZatcaVatNumber('200065257200003');
assert(invalidVatPrefix.valid === false && invalidVatPrefix.error.includes("start with '3'"), "Rejects VAT not starting with '3'");

const invalidVatSuffix = validateZatcaVatNumber('300065257200001');
assert(invalidVatSuffix.valid === false && invalidVatSuffix.error.includes("end with '3'"), "Rejects VAT not ending with '3'");

// -------------------------------------------------------------
// TEST 2: Saudi National Address Validation (Rule 13)
// -------------------------------------------------------------
console.log('\nTest 2: Saudi National Address Validation (Rule 13)');
const validAddr = validateSaudiAddress({
  building_number: '1234',
  street: 'King Fahd Road',
  district: 'Al Olaya',
  city: 'Riyadh',
  postal_code: '12253'
});
assert(validAddr.valid === true, 'Accepts complete Saudi National Address');

const invalidAddr = validateSaudiAddress({
  building_number: '12', // Too short
  street: 'King Fahd Road',
  city: 'Riyadh',
  postal_code: '01223' // Starts with 0
});
assert(invalidAddr.valid === false, 'Rejects invalid building number and postal code');

// -------------------------------------------------------------
// TEST 3: UUID v4 Generation and Validation (Rule 9)
// -------------------------------------------------------------
console.log('\nTest 3: UUID v4 Validation & Generation (Rule 9)');
const newUuid = generateZatcaUuid();
assert(isValidZatcaUuid(newUuid), `Generated UUID is valid RFC 4122 v4: ${newUuid}`);
assert(!isValidZatcaUuid('12345-invalid-uuid'), 'Rejects malformed UUID');

// -------------------------------------------------------------
// TEST 4: TLV Base64 QR Code Encoding & Decoding (Rule 12)
// -------------------------------------------------------------
console.log('\nTest 4: Base64 TLV QR Code Decoder (Rule 12)');
// Construct a sample TLV buffer
// Tag 1: "Blue Square IT" (14 bytes)
// Tag 2: "300065257200003" (15 bytes)
// Tag 3: "2026-08-17T12:00:00Z" (20 bytes)
// Tag 4: "12075.00" (8 bytes)
// Tag 5: "1575.00" (7 bytes)
function buildTlvTag(tagNum, strVal) {
  const buf = Buffer.from(strVal, 'utf-8');
  return Buffer.concat([Buffer.from([tagNum, buf.length]), buf]);
}
const mockTlvBuf = Buffer.concat([
  buildTlvTag(1, 'Blue Square Information Technology'),
  buildTlvTag(2, '300065257200003'),
  buildTlvTag(3, '2026-08-17T12:00:00Z'),
  buildTlvTag(4, '12075.00'),
  buildTlvTag(5, '1575.00')
]);
const mockQrBase64 = mockTlvBuf.toString('base64');
const qrDecodeRes = decodeZatcaTlvQr(mockQrBase64);
assert(qrDecodeRes.valid === true, 'Successfully decodes ZATCA TLV QR code');
assert(qrDecodeRes.tags.sellerVat === '300065257200003', 'Extracted Seller VAT matches Tag 2');
assert(qrDecodeRes.tags.invoiceTotal === 12075.00, 'Extracted Total matches Tag 4');
assert(qrDecodeRes.tags.vatTotal === 1575.00, 'Extracted VAT Total matches Tag 5');

// -------------------------------------------------------------
// TEST 5: Real Case - User's Uploaded Sample Invoice (INV-000044)
// -------------------------------------------------------------
console.log("\nTest 5: Blue Square Information Technology (Uploaded Sample INV-000044)");
const sampleInvoiceResult = validateZatcaInvoice({
  header: {
    invoice_number: 'INV-000044',
    invoice_date: '2026-08-17',
    supply_date: '2026-08-17',
    invoice_type: 'PROFORMA INVOICE', // Marked as proforma
    currency: 'SAR'
  },
  seller: {
    name: 'Blue Square Information Technology',
    vat_number: '300065257200003',
    cr_number: '1009220948',
    address: 'Riyadh 12842'
  },
  buyer: {
    name: 'AL Bilad Trading and Economy Company',
    vat_number: '310166607700003',
    cr_number: '1010006579',
    address: 'SHORT ADDRESS-RHW STREET - AL OLAYA, Riyadh 12253'
  },
  financials: {
    subtotal: 10500.00,
    vat_rate: 15.0,
    vat_amount: 1575.00,
    total_amount: 12075.00
  },
  lineItems: [
    {
      item_code: 'P2',
      description: 'Dynamics 365 Business Central Essentials - Opening Balance Rework & Go-Live Services',
      quantity: 1.0,
      unit_price: 10500.00,
      line_total: 10500.00,
      vat_rate: 15.0,
      vat_amount: 1575.00
    }
  ],
  qrCodeBase64: null, // No QR code on this proforma
  options: { isPhase2: false }
});

assert(sampleInvoiceResult.classification.isProforma === true, 'Correctly detected PROFORMA INVOICE classification');
assert(sampleInvoiceResult.isClearanceReady === false, 'Proforma invoice marked NOT clearance ready');
const hasProformaError = sampleInvoiceResult.errors.some(e => e.type === 'ZATCA_PROFORMA_REJECTED');
assert(hasProformaError, 'Flagged Rule 5: ZATCA_PROFORMA_REJECTED error');
assert(sampleInvoiceResult.summary.vatAmount === 1575.00, 'Calculated 15% VAT matches exact 1575.00 SAR');
assert(sampleInvoiceResult.summary.totalAmount === 12075.00, 'Calculated Grand Total matches 12075.00 SAR');

// -------------------------------------------------------------
// TEST 6: Fully Compliant Standard Tax Invoice
// -------------------------------------------------------------
console.log('\nTest 6: Fully Compliant ZATCA Standard Tax Invoice');
const compliantResult = validateZatcaInvoice({
  header: {
    invoice_number: 'INV-2026-0001',
    invoice_date: '2026-08-17',
    supply_date: '2026-08-17',
    invoice_type: 'STANDARD TAX INVOICE',
    uuid: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    icv: '1',
    pih: 'NWZlY2ViNjZmZmM4NmYxYWJjZGUxMjM0NTY3ODkwMTI=',
    currency: 'SAR'
  },
  seller: {
    name: 'Blue Square Information Technology',
    vat_number: '300065257200003',
    address: 'Building 1234, King Fahd Road, Al Olaya, Riyadh 12253'
  },
  buyer: {
    name: 'AL Bilad Trading and Economy Company',
    vat_number: '310166607700003',
    address: 'Building 5678, Olaya Street, Al Olaya, Riyadh 12253',
    address_components: {
      building_number: '5678',
      street: 'Olaya Street',
      district: 'Al Olaya',
      city: 'Riyadh',
      postal_code: '12253'
    }
  },
  financials: {
    subtotal: 10000.00,
    vat_rate: 15.0,
    vat_amount: 1500.00,
    total_amount: 11500.00
  },
  lineItems: [
    {
      description: 'Consulting Services',
      quantity: 10,
      unit_price: 1000,
      line_total: 10000,
      vat_rate: 15.0,
      vat_amount: 1500.00
    }
  ],
  qrCodeBase64: Buffer.concat([
    buildTlvTag(1, 'Blue Square Information Technology'),
    buildTlvTag(2, '300065257200003'),
    buildTlvTag(3, '2026-08-17T12:00:00Z'),
    buildTlvTag(4, '11500.00'),
    buildTlvTag(5, '1500.00')
  ]).toString('base64'),
  options: { isPhase2: true }
});

assert(compliantResult.isClearanceReady === true, 'Compliant invoice passes all 15 ZATCA checks');
assert(compliantResult.errors.length === 0, 'Zero errors on compliant invoice');

// -------------------------------------------------------------
// TEST 7: Rule 12 - Saudi National Address Validation
// -------------------------------------------------------------
console.log('\nTest 7: Rule 12 - Saudi National Address Validation');
const addressMissingBldgRes = validateZatcaInvoice({
  seller: { name: 'Seller Corp', vat_number: '300065257200003' },
  buyer: { name: 'Buyer Corp', vat_number: '310166607700003', address: 'King Fahd Rd, Riyadh' }, // No 4-digit bldg or 5-digit postal
  financials: { total_amount: 100 },
  options: { isPhase2: true }
});
assert(addressMissingBldgRes.errors.some(e => e.type === 'ZATCA_ADDRESS_INVALID'), 'Rejects incomplete address in Phase 2');

// -------------------------------------------------------------
// TEST 8: Rule 13 - QR Code Validation (Mismatch & Decoder)
// -------------------------------------------------------------
console.log('\nTest 8: Rule 13 - QR Code Validation');
const generatedQr = generateZatcaTlvQr({
  sellerName: 'Blue Square Information Technology',
  sellerVat: '300065257200003',
  timestamp: '2026-08-17T12:00:00Z',
  invoiceTotal: 11500.00,
  vatTotal: 1500.00
});
assert(generatedQr && generatedQr.length > 20, 'generateZatcaTlvQr successfully generated Base64 TLV string');

const decodedGenQr = decodeZatcaTlvQr(generatedQr);
assert(decodedGenQr.valid === true, 'Generated QR code successfully decodes back');
assert(decodedGenQr.tags.sellerVat === '300065257200003', 'Decoded Tag 2 matches Seller VAT');
assert(decodedGenQr.tags.invoiceTotal === 11500.00, 'Decoded Tag 4 matches Total');

// Test mismatch when invoice total is 12000 but QR code has 11500
const qrMismatchRes = validateZatcaInvoice({
  seller: { name: 'Seller Corp', vat_number: '300065257200003' },
  buyer: { name: 'Buyer Corp', vat_number: '310166607700003' },
  financials: { subtotal: 10000, vat_amount: 1500, total_amount: 12000.00 }, // 12000 vs 11500 in QR
  qrCodeBase64: generatedQr
});
assert(qrMismatchRes.errors.some(e => e.type === 'ZATCA_QR_TOTAL_MISMATCH'), 'Detects mismatch between QR Code Total and Invoice Grand Total');

// -------------------------------------------------------------
// TEST 9: Rule 14 - UUID Validation
// -------------------------------------------------------------
console.log('\nTest 9: Rule 14 - UUID Validation');
const invalidUuidRes = validateZatcaInvoice({
  header: { uuid: '12345-invalid' },
  seller: { name: 'Seller Corp', vat_number: '300065257200003' },
  financials: { total_amount: 100 },
  options: { isPhase2: false } // Should still reject malformed UUID when provided!
});
assert(invalidUuidRes.errors.some(e => e.type === 'ZATCA_UUID_INVALID'), 'Rejects malformed UUID even in Phase 1 mode');

const missingUuidPhase2 = validateZatcaInvoice({
  header: { uuid: '' },
  seller: { name: 'Seller Corp', vat_number: '300065257200003' },
  financials: { total_amount: 100 },
  options: { isPhase2: true }
});
assert(missingUuidPhase2.errors.some(e => e.type === 'ZATCA_UUID_MISSING'), 'Enforces mandatory UUID in Phase 2 clearance');

// -------------------------------------------------------------
// TEST 10: Rule 15 - ICV & PIH Validation
// -------------------------------------------------------------
console.log('\nTest 10: Rule 15 - ICV & PIH Validation');
const invalidIcvRes = validateZatcaInvoice({
  header: { icv: '0' }, // 0 is invalid
  seller: { name: 'Seller Corp', vat_number: '300065257200003' },
  financials: { total_amount: 100 }
});
assert(invalidIcvRes.errors.some(e => e.type === 'ZATCA_ICV_INVALID'), 'Rejects non-positive ICV (0)');

const invalidPihRes = validateZatcaInvoice({
  header: { pih: 'too-short-hash' }, // Not 44 chars
  seller: { name: 'Seller Corp', vat_number: '300065257200003' },
  financials: { total_amount: 100 }
});
assert(invalidPihRes.errors.some(e => e.type === 'ZATCA_PIH_INVALID'), 'Rejects invalid PIH hash length');

const validInitialPihRes = validateZatcaInvoice({
  header: { pih: INITIAL_ZATCA_PIH },
  seller: { name: 'Seller Corp', vat_number: '300065257200003' },
  financials: { total_amount: 100 }
});
assert(!validInitialPihRes.errors.some(e => e.field === 'pih'), 'Accepts valid initial PIH hash');

console.log('\n=================================================================');
console.log(`🏁 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log('=================================================================');

if (failCount > 0) {
  process.exit(1);
}
