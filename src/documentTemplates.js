/**
 * Document Templates Configuration
 * Defines field groupings and metadata for various document types.
 */

export const DOCUMENT_TEMPLATES = {
  PAN_CARD: {
    label: 'PAN Card',
    sections: [
      { id: 'issuing', title: 'Issuing Authority', keys: ['government', 'department', 'issuing_authority'] },
      { id: 'person', title: 'Person Details', keys: ['full_name', 'father_name', 'date_of_birth', 'photo_present'] },
      { id: 'identity', title: 'Identity Details', keys: ['document_number', 'secondary_id_number', 'qr_code_present', 'pan'] }
    ],
    summaryKeys: ['full_name', 'document_number', 'date_of_birth']
  },
  PURCHASE_ORDER: {
    label: 'Purchase Order',
    sections: [
      { id: 'header', title: 'PO Header', keys: ['customer_ref_no', 'delivery_date', 'etd', 'branch', 'currency', 'tracking_id'] },
      { id: 'customer', title: 'Customer Details', keys: ['customer_name', 'customer_code', 'broker', 'remarks'] },
      { id: 'billing', title: 'Billing Address', keys: ['billing_address', 'billing_gstin'] },
      { id: 'shipping', title: 'Shipping Address', keys: ['shipping_address', 'shipping_gstin', 'warehouse'] },
      { id: 'lineItems', title: 'Line Items', keys: ['line_items'], isTable: true },
      { id: 'financial', title: 'Financial Summary', keys: ['subtotal', 'tax_amount', 'tax_percentage', 'discount_amount', 'round_off_amount', 'total_amount', 'net_payable_amount'] },
      { id: 'validation', title: 'Validation & SAP Status', keys: ['validation_status', 'manual_correction_required_flag', 'corrected_by', 'corrected_datetime'] }
    ],
    summaryKeys: ['customer_ref_no', 'customer_name', 'net_payable_amount', 'branch', 'etd']
  },
  AADHAAR_CARD: {
    label: 'Aadhaar Card',
    sections: [
      { id: 'identity', title: 'Identity Details', keys: ['uid', 'aadhaar_number', 'vid'] },
      { id: 'person', title: 'Personal Details', keys: ['name', 'full_name', 'gender', 'date_of_birth', 'year_of_birth'] },
      { id: 'address', title: 'Address Details', keys: ['address', 'street', 'city', 'state', 'pin_code', 'house_number', 'landmark'] },
      { id: 'verification', title: 'Verification', keys: ['qr_code_present', 'photo_present', 'is_masked'] }
    ],
    summaryKeys: ['name', 'uid', 'aadhaar_number', 'city', 'state']
  },
  INVOICE: {
    label: 'Invoice',
    sections: [
      { id: 'header', title: 'Invoice Header', keys: ['invoice_number', 'invoice_date', 'due_date', 'currency', 'payment_terms'] },
      { id: 'vendor', title: 'Vendor Details', keys: ['vendor_name', 'vendor_address'] },
      { id: 'billing', title: 'Billing Address', keys: ['billing_address'] },
      { id: 'lineItems', title: 'Line Items', keys: ['line_items'], isTable: true },
      { id: 'additionalCharges', title: 'Additional Charges', keys: ['additional_charges'], isTable: true },
      { id: 'taxBreakdown', title: 'GST / Tax Breakdown', keys: ['tax_breakdown'], isTable: true },
      { id: 'financial', title: 'Financial Summary', keys: ['subtotal', 'tax_amount', 'tax_percentage', 'total_amount'] },
      { id: 'assets', title: 'Extracted Assets', keys: ['assets'], isTable: true }
    ],
    summaryKeys: ['invoice_number', 'invoice_date', 'vendor_name', 'total_amount', 'currency']
  },
  PAYMENT_ADVICE: {
    label: 'Payment Advice',
    sections: [
      { id: 'reference', title: 'Payment Reference', keys: ['payment_advice_number', 'payment_date', 'value_date', 'payment_mode', 'utr_number', 'bank_reference_number', 'customer_reference_number', 'cheque_number', 'currency'] },
      { id: 'payer', title: 'Payer Details', keys: ['payer_name', 'payer_address', 'payer_bank_name', 'payer_bank_account', 'payer_bank_ifsc'] },
      { id: 'payee', title: 'Payee Details', keys: ['payee_name', 'payee_address', 'payee_bank_name', 'payee_bank_account', 'payee_bank_ifsc'] },
      { id: 'invoices', title: 'Settled Invoices', keys: ['invoices'], isTable: true },
      { id: 'totals', title: 'Payment Summary', keys: ['gross_amount', 'total_tds_amount', 'total_gst_tds_amount', 'total_discount', 'total_deductions', 'net_payment_amount'] },
      { id: 'notes', title: 'Narration & Remarks', keys: ['narration', 'remarks'] },
    ],
    summaryKeys: ['payment_advice_number', 'payment_date', 'payer_name', 'payee_name', 'net_payment_amount', 'utr_number']
  },
  PHARMA_PO: {
    label: 'Pharma Purchase Order',
    sections: [
      { id: 'header', title: 'PO Header', keys: ['po_number', 'po_date', 'broker_name', 'reference_no'] },
      { id: 'buyer', title: 'Buyer Details', keys: ['legal_name', 'gstin', 'pan', 'drug_license_no'] },
      { id: 'vendor', title: 'Vendor Details', keys: ['vendor_name', 'gstin'] },
      { id: 'billing', title: 'Billing Address', keys: ['billing_address'] },
      { id: 'shipping', title: 'Shipping Address', keys: ['shipping_address'] },
      { id: 'lineItems', title: 'Products / Items', keys: ['line_items'], isTable: true },
      { id: 'financial', title: 'Financial Summary', keys: ['total_taxable_value', 'total_cgst', 'total_sgst', 'total_igst', 'total_po_value'] },
      { id: 'terms', title: 'Commercial Terms', keys: ['payment_terms', 'delivery_terms', 'mode_of_transport'] },
      { id: 'compliance', title: 'Compliance & Special Requirements', keys: ['coa_required', 'msds_required', 'batchwise_cert_required', 'remarks'] }
    ],
    summaryKeys: ['po_number', 'po_date', 'total_po_value', 'legal_name']
  },
  DEFAULT: {
    label: 'Document',
    sections: [
      { id: 'others', title: 'Extracted Fields', keys: [] }
    ],
    summaryKeys: []
  }
};

/**
 * Returns the best matching template for a given document type or service name.
 * Priority: 1) formal service_type enum  2) keyword fallback  3) DEFAULT
 */
export function getTemplate(type = '') {
  const normalizedType = (type || '').toUpperCase().replace(/\s+/g, '_');

  // --- Primary: match on the formal service_type enum set by Admin ---
  if (normalizedType === 'INVOICE') return DOCUMENT_TEMPLATES.INVOICE;
  if (normalizedType === 'PURCHASE_ORDER') return DOCUMENT_TEMPLATES.PURCHASE_ORDER;
  if (normalizedType === 'PHARMA_PO') return DOCUMENT_TEMPLATES.PHARMA_PO;
  if (normalizedType === 'PAN_CARD') return DOCUMENT_TEMPLATES.PAN_CARD;
  if (normalizedType === 'AADHAAR_CARD') return DOCUMENT_TEMPLATES.AADHAAR_CARD;
  if (normalizedType === 'PAYMENT_ADVICE') return DOCUMENT_TEMPLATES.PAYMENT_ADVICE;

  // --- Fallback: keyword matching for legacy service names ---
  if (normalizedType.includes('PHARMA_PO') || normalizedType.includes('PHARMA')) {
    return DOCUMENT_TEMPLATES.PHARMA_PO;
  }
  if (normalizedType.includes('PURCHASE_ORDER') || normalizedType.includes('PO_EXTRACTION') || normalizedType === 'PO') {
    return DOCUMENT_TEMPLATES.PURCHASE_ORDER;
  }
  if (normalizedType.includes('INVOICE') || normalizedType.includes('INV_EXTRACTION')) {
    return DOCUMENT_TEMPLATES.INVOICE;
  }
  if (normalizedType.includes('PAN')) {
    return DOCUMENT_TEMPLATES.PAN_CARD;
  }
  if (normalizedType.includes('AADHAAR') || normalizedType.includes('ADHAR')) {
    return DOCUMENT_TEMPLATES.AADHAAR_CARD;
  }
  if (normalizedType.includes('PAYMENT_ADVICE') || normalizedType.includes('REMITTANCE') || normalizedType.includes('PAYMENT_ADVI')) {
    return DOCUMENT_TEMPLATES.PAYMENT_ADVICE;
  }

  return DOCUMENT_TEMPLATES[normalizedType] || DOCUMENT_TEMPLATES.DEFAULT;
}
