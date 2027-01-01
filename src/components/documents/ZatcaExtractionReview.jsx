import { useState, useRef, useEffect } from 'react';
import { AlertTriangle, Box, Upload, Zap, Building2, Users, Receipt, ListOrdered, Copy, Check, FileText, Landmark, Calculator, AlertCircle, CheckCircle2, ShieldCheck, ShieldAlert, Sparkles, RefreshCw, ChevronDown, ChevronUp, Globe } from 'lucide-react';
import { validateInvoice, formatCurrency, parseAmount as safeParseAmount } from '../../services/invoiceValidationEngine';
import { validateZatcaInvoice, formatSarCurrency, generateZatcaUuid, validateZatcaVatNumber, generateZatcaTlvQr, INITIAL_ZATCA_PIH } from '../../services/zatcaValidationEngine.js';
import { FieldTooltip } from './EnhancedExtractionReview';

const inputClassName = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none transition-all focus:border-primary-400 focus:ring-2 focus:ring-primary-400/20 disabled:bg-slate-100/90 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-default cursor-default';
const textareaClassName = `${inputClassName} min-h-[42px] overflow-hidden resize-none`;

const AutoResizeTextarea = ({ value, onChange, className, placeholder, disabled, readOnly }) => {
  const textareaRef = useRef(null);

  const resize = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  };

  useEffect(() => {
    resize();
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={onChange}
      className={className}
      placeholder={placeholder}
      rows={1}
      disabled={disabled}
      readOnly={readOnly}
      style={{ fieldSizing: 'content' }}
    />
  );
};

const vendorFields = [
  { label: 'Vendor GSTIN / Tax ID', placeholder: 'Tax Id', keys: ['vendor_gstin', 'seller_vat_number', 'vendor_vat', 'vendordetails.taxid', 'vendordetails.gstin', 'vendor_tax_id', 'supplier_gstin', 'seller_gstin', 'vendor_gst', 'vendortaxid', 'vat_no', 'tax_id'] },
  { label: 'Vendor Name', placeholder: 'Name', keys: ['vendor_name', 'vendordetails.name', 'supplier_name', 'seller_name'] },
  { label: 'Vendor Address', placeholder: 'Address', keys: ['vendor_address', 'vendordetails.address', 'seller_address'], multiline: true },
];

const customerFields = [
  { label: 'Customer GSTIN / Tax ID', placeholder: 'Tax Id', keys: ['billing_gstin', 'buyer_vat_number', 'customer_vat', 'customerdetails.taxid', 'customerdetails.gstin', 'shipping_gstin', 'customer_gstin', 'buyer_gstin', 'customertaxid', 'vat_no', 'tax_id'] },
  { label: 'Customer Name', placeholder: 'Name', keys: ['customer_name', 'customerdetails.name', 'buyer_name'] },
  { label: 'Customer Address', placeholder: 'Address', keys: ['billing_address', 'customerdetails.address', 'shipping_address', 'buyer_address'], multiline: true },
];

const headerFields = [
  { label: 'Invoice Number', keys: ['invoice_number', 'invoiceno', 'invoice_no', 'invoicenumber', 'bill_no'] },
  { label: 'Invoice Date', keys: ['invoice_date', 'invoicedate', 'invoice_date', 'bill_date'] },
  { label: 'Invoice Type', keys: ['invoice_type', 'doc_type', 'type', 'invoicetype'] },
  { label: 'Supply Date', keys: ['supply_date', 'delivery_date', 'supplydate'] },
  { label: 'Due Date', keys: ['due_date', 'duedate', 'due_date'] },
  { label: 'PO / Ref No', keys: ['po_number', 'purchaseorder', 'po_no', 'customer_ref_no', 'reference_no'] },
  { label: 'GRN Number', keys: ['grn_number', 'grnnumber', 'grn_no'] },
  { label: 'Tax Type', keys: ['tax_type', 'taxtype'], isDropdown: true, options: ['INTRASTATE TAX', 'INTERSTATE TAX', 'ZATCA VAT 15%'] },
  { label: 'Currency', keys: ['currency'] },
  { label: 'UUID', keys: ['uuid', 'invoice_uuid'] },
  { label: 'Remarks', keys: ['remarks'], span: 'col-span-2', multiline: true },
];

const signatureFields = [
  { label: 'Checked & Verified By', keys: ['checked_verified_by_present', 'verificationdetails.checkedverifiedby', 'checked_verified_by'], type: 'boolean' },
  { label: 'Prepared By Signature', keys: ['prepared_by_present', 'verificationdetails.preparedby', 'prepared_by'], type: 'boolean' },
  { label: 'Received By Signature', keys: ['received_by_present', 'verificationdetails.receivedby', 'received_by'], type: 'boolean' },
  { label: 'Verified By Signature', keys: ['verified_by_present', 'verificationdetails.verifiedby', 'verified_by'], type: 'boolean' },
];

const bankFields = [
  { label: 'Bank Name', placeholder: 'Name', keys: ['bank_name', 'bankdetails.name'] },
  { label: 'Bank Branch', placeholder: 'Branch', keys: ['bank_branch', 'bankdetails.branch'] },
  { label: 'Bank Account Number', placeholder: 'XXXX XXXX XXXX XXXX', keys: ['bank_account_number', 'bankdetails.accountnumber'] },
  { label: 'Bank IFSC Code', placeholder: 'IFSC', keys: ['ifsc_code', 'bankdetails.ifsc'] },
];

const zatcaBankFields = [
  { label: 'Bank Name', placeholder: 'Name', keys: ['bank_name', 'bankdetails.name'] },
  { label: 'Bank Branch', placeholder: 'Branch', keys: ['bank_branch', 'bankdetails.branch'] },
  { label: 'Bank Account Number', placeholder: 'XXXX XXXX XXXX XXXX', keys: ['bank_account_number', 'bankdetails.accountnumber'] },
  { label: 'IBAN', placeholder: 'SA...', keys: ['iban', 'bankdetails.iban', 'iban_no', 'bank_iban'] },
  { label: 'SWIFT / BIC Code', placeholder: 'SWIFT', keys: ['swift', 'swift_code', 'bankdetails.swift', 'swift_no'] },
];

const zatcaHeaderFields = [
  { label: 'Invoice Number', keys: ['invoice_number', 'invoiceno', 'invoice_no', 'invoicenumber', 'bill_no'] },
  { label: 'Invoice Date', keys: ['invoice_date', 'invoicedate', 'date', 'bill_date'] },
  { label: 'Invoice Type', keys: ['invoice_type', 'doc_type', 'type', 'invoicetype'] },
  { label: 'Supply Date', keys: ['supply_date', 'delivery_date', 'supplydate'] },
  { label: 'Due Date', keys: ['due_date', 'duedate', 'due_date'] },
  { label: 'PO / Ref No', keys: ['po_number', 'purchaseorder', 'po_no', 'customer_ref_no', 'reference_no'] },
  { label: 'Tax Type', keys: ['tax_type', 'taxtype'], isDropdown: true, options: ['ZATCA VAT 15%'] },
  { label: 'Currency', keys: ['currency'] },
  { label: 'UUID', keys: ['uuid', 'invoice_uuid'] },
  { label: 'Invoice Counter (ICV)', keys: ['icv', 'invoice_counter', 'counter'] },
  { label: 'Previous Hash (PIH)', keys: ['pih', 'previous_hash', 'previoushash'] },
  { label: 'QR Code (Base64 TLV)', keys: ['qr_code', 'qr_code_raw', 'qrcode'], span: 'col-span-2', multiline: true },
  { label: 'Remarks', keys: ['remarks'], span: 'col-span-2', multiline: true },
];

// Dynamically generated inside component now


const assetFields = [
  { label: 'Item Name', key: 'item_name', span: 'col-span-2' },
  { label: 'Description', key: 'description', span: 'col-span-2', multiline: true },
  { label: 'Original Cost', key: 'original_cost' },
  { label: 'Date of Purchase', key: 'date_of_purchase' },
  { label: 'Asset Number', key: 'asset_number' },
  { label: 'Region Code', key: 'region_code' },
  { label: 'Department Code', key: 'dept_code' },
  { label: 'Asset Code', key: 'asset_code' },
  { label: 'Location Zone', key: 'location_zone' },
  { label: 'Major Category', key: 'major_category' },
  { label: 'Useful Life Years', key: 'useful_life_years' },
  { label: 'Expiry Date', key: 'expiry_date' },
  { label: 'Asset Status', key: 'asset_status' },
  { label: 'Depreciation %', key: 'depreciation_remaining_percentage' },
];

const valueOrEmpty = (value) => (value !== null && value !== undefined ? String(value) : '');

export default function ZatcaExtractionReview({
  doc,
  docType,
  confidenceValue,
  confidenceReason,
  responseValue,
  lookupField,
  editFields,
  responseLineItems,
  lineItems,
  responseAssets,
  assets,
  activeLineItemIndex,
  setActiveLineItemIndex,
  activeAssetIndex,
  setActiveAssetIndex,
  handleFieldChange,
  formatDateTime,
  setEditFields,
  isEditable = true,
  isQCDone = false,
}) {
  const baseLineItems = (lineItems && lineItems.length > 0)
    ? lineItems
    : ((responseLineItems && responseLineItems.length > 0)
      ? responseLineItems
      : []);

  const editLineItemIndices = (editFields || [])
    .map(f => {
      const match = String(f.key || '').match(/^(?:line_items|items|lineItems)\.(\d+)\./i);
      return match ? parseInt(match[1], 10) : -1;
    })
    .filter(idx => idx >= 0);

  const maxEditIndex = editLineItemIndices.length > 0 ? Math.max(...editLineItemIndices) : -1;
  
  // Create an array whose length is the maximum of the base items or the highest index found in editFields
  const targetLength = Math.max(baseLineItems.length, maxEditIndex + 1);
  
  const currentLineItems = Array.from({ length: targetLength }).map((_, idx) => {
    return baseLineItems[idx] || { index: idx + 1 };
  });
  const activeLineItem = currentLineItems?.[activeLineItemIndex] || null;

  const currentAssets = assets?.length ? assets : (responseAssets || []);
  const activeAsset = currentAssets?.[activeAssetIndex] || null;

  const handleAddLineItem = () => {
    if (typeof setEditFields !== 'function') {
      console.warn("setEditFields is not provided to ZatcaExtractionReview. Cannot add line item.");
      return;
    }

    const newIndex = currentLineItems.length;
    
    // Add base line item fields
    const newFields = [
      { key: `lineItems.${newIndex}.description`, value: '', label: 'Description' },
      { key: `lineItems.${newIndex}.itemCode`, value: '', label: 'Item / Product Code' },
      { key: `lineItems.${newIndex}.invoiceQuantity`, value: '0', label: 'Quantity' },
      { key: `lineItems.${newIndex}.unitPrice`, value: '0', label: 'Unit/Rate Price' },
      { key: `lineItems.${newIndex}.amount`, value: '0', label: 'Line Total' },
      { key: `lineItems.${newIndex}.uom`, value: '', label: 'UOM' },
    ];

    // Add tax fields if needed
    if (isZatcaMode) {
      newFields.push({ key: `lineItems.${newIndex}.vatRate`, value: '15', label: 'VAT Rate %' });
      newFields.push({ key: `lineItems.${newIndex}.vatAmount`, value: '0', label: 'VAT Amount' });
    } else if (taxLevel === 'line_item') {
      if (currentTaxType === 'INTERSTATE TAX') {
        newFields.push({ key: `lineItems.${newIndex}.igstRate`, value: '0', label: 'IGST Rate %' });
        newFields.push({ key: `lineItems.${newIndex}.igstAmount`, value: '0', label: 'IGST Amount' });
      } else {
        newFields.push({ key: `lineItems.${newIndex}.cgstRate`, value: '0', label: 'CGST Rate %' });
        newFields.push({ key: `lineItems.${newIndex}.cgstAmount`, value: '0', label: 'CGST Amount' });
        newFields.push({ key: `lineItems.${newIndex}.sgstRate`, value: '0', label: 'SGST Rate %' });
        newFields.push({ key: `lineItems.${newIndex}.sgstAmount`, value: '0', label: 'SGST Amount' });
      }
    }

    setEditFields(prev => [...(prev || []), ...newFields]);
    setActiveLineItemIndex(newIndex);
  };

  const [taxLevel, setTaxLevel] = useState('overall'); // 'overall' or 'line_item'
  const [hasAutoDetectedTax, setHasAutoDetectedTax] = useState(false);
  const [taxRegime, setTaxRegime] = useState(null); // 'GST' | 'ZATCA' | null (auto-detected)
  const [manualTaxType, setManualTaxType] = useState(null); // Explicit user selection for Tax Type
  const [showZatcaDetails, setShowZatcaDetails] = useState(false);
  const [isPhase2Enabled, setIsPhase2Enabled] = useState(false);

  useEffect(() => {
    if (!hasAutoDetectedTax && editFields && editFields.length > 0) {
      const hasTaxes = editFields.some(f => {
        const k = String(f?.key || '');
        if (!k.match(/(?:^|\.)(?:line_items|items|lineItems)\.\d+\.(?:cgst_amount|sgst_amount|igst_amount|cgst_rate|sgst_rate|igst_rate)/i)) return false;
        const val = String(f.value || '').trim();
        return val !== '' && val !== '0' && val !== '0.00' && val !== 'null' && val !== 'undefined';
      });
      setTaxLevel(hasTaxes ? 'line_item' : 'overall');
      setHasAutoDetectedTax(true);
    }
  }, [editFields, hasAutoDetectedTax]);

  useEffect(() => {
    setHasAutoDetectedTax(false);
    setTaxLevel('overall'); // Reset to default on doc change
    setManualTaxType(null);
    setTaxRegime(null);
    setShowZatcaDetails(false);
    setIsPhase2Enabled(false);
  }, [doc?.name]);

  const knownKeys = new Set();
  const addKeys = (fields) => {
    fields.forEach(f => {
      if (f.keys) f.keys.forEach(k => knownKeys.add(k.toLowerCase()));
      if (f.key) knownKeys.add(f.key.toLowerCase());
    });
  };
  addKeys(vendorFields);
  addKeys(customerFields);
  addKeys(headerFields);
  addKeys(zatcaHeaderFields);
  addKeys(bankFields);
  addKeys(zatcaBankFields);
  addKeys([
    { keys: ['subtotal', 'subtotal', 'sub_total'] },
    { keys: ['discount', 'discount_amount'] },
    { keys: ['freight', 'freight_amount', 'freightAmount'] },
    { keys: ['cgst_rate', 'cgstrate', 'cgstRate'] },
    { keys: ['cgst_amount', 'cgstamount', 'cgstAmount'] },
    { keys: ['sgst_rate', 'sgstrate', 'sgstRate'] },
    { keys: ['sgst_amount', 'sgstamount', 'sgstAmount'] },
    { keys: ['igst_rate', 'igstrate', 'igstRate'] },
    { keys: ['igst_amount', 'igstamount', 'igstAmount'] },
    { keys: ['tax_amount', 'totaltax', 'total_tax'] },
    { keys: ['round_off', 'roundoff'] },
    { keys: ['total_amount', 'totalamount', 'grand_total'] }
  ]);



  const findFieldKey = (keys) => {
    for (const candidate of keys) {
      const needle = String(candidate || '').toLowerCase();
      // First try exact match
      let match = (editFields || []).find((field) => String(field.key || '').toLowerCase() === needle);
      if (match?.key) return match.key;
      
      // Then try suffix/includes match but EXCLUDE line items/assets arrays
      match = (editFields || []).find((field) => {
        const key = String(field.key || '').toLowerCase();
        if (key.includes('lineitems') || key.includes('line_items') || key.includes('assets') || key.match(/(?:^|\.)items\./)) return false;
        return key.endsWith(`.${needle}`) || key.includes(needle);
      });
      if (match?.key) return match.key;
    }
    return keys[0];
  };

  const getFieldValue = (keys) => {
    const fieldKey = findFieldKey(keys);
    const match = (editFields || []).find((field) => field?.key === fieldKey);
    if (match && match.value !== null && match.value !== undefined) {
      return valueOrEmpty(match.value);
    }
    const liveValue = lookupField?.(...keys);
    if (liveValue !== undefined && liveValue !== null && liveValue !== '') return valueOrEmpty(liveValue);
    const extractedValue = responseValue?.(...keys);
    return valueOrEmpty(extractedValue);
  };

  const getLineItemFieldKey = (index, fieldName) => {
    const fLower = String(fieldName || '').toLowerCase();
    let synonyms = [fieldName];
    if (fLower === 'vat_amount' || fLower === 'vatamount') {
      synonyms = ['vat_amount', 'vatamount', 'vat', 'line_vat_amount', 'linevatamount'];
    } else if (fLower === 'vat_rate' || fLower === 'vatrate') {
      synonyms = ['vat_rate', 'vatrate', 'line_vat_rate', 'linevatrate'];
    } else if (fLower === 'tax_amount' || fLower === 'taxamount') {
      synonyms = ['tax_amount', 'taxamount', 'vat_amount', 'vatamount'];
    } else if (fLower === 'tax_rate' || fLower === 'taxrate') {
      synonyms = ['tax_rate', 'taxrate', 'vat_rate', 'vatrate'];
    } else if (fLower.includes('cgst') && fLower.includes('amount')) {
      synonyms = ['cgst_amount', 'cgstamount'];
    } else if (fLower.includes('cgst') && (fLower.includes('rate') || fLower.includes('%'))) {
      synonyms = ['cgst_rate', 'cgstrate'];
    } else if (fLower.includes('sgst') && fLower.includes('amount')) {
      synonyms = ['sgst_amount', 'sgstamount'];
    } else if (fLower.includes('sgst') && (fLower.includes('rate') || fLower.includes('%'))) {
      synonyms = ['sgst_rate', 'sgstrate'];
    } else if (fLower.includes('igst') && fLower.includes('amount')) {
      synonyms = ['igst_amount', 'igstamount'];
    } else if (fLower.includes('igst') && (fLower.includes('rate') || fLower.includes('%'))) {
      synonyms = ['igst_rate', 'igstrate'];
    } else if (fLower.includes('quantity') || fLower === 'qty') {
      synonyms = ['quantity', 'qty', 'invoicequantity', 'invoice_quantity'];
    } else if (fLower.includes('price') || fLower === 'unit_price' || fLower === 'unitprice') {
      synonyms = ['unit_price', 'unitprice', 'price', 'rate'];
    } else if (fLower.includes('total') || fLower === 'amount' || fLower === 'line_total') {
      synonyms = ['line_total', 'linetotal', 'amount', 'total', 'item_total'];
    } else if (fLower.includes('number') || fLower.includes('code') || fLower === 'hsn') {
      synonyms = ['item_number', 'itemnumber', 'item_code', 'itemcode', 'product_code', 'productcode', 'itemCode', 'productCode', 'hsn'];
    } else if (fLower.includes('description') || fLower === 'item_description') {
      synonyms = ['description', 'item_description', 'itemdescription', 'name', 'product_description'];
    } else if (fLower.includes('uom') || fLower === 'unit') {
      synonyms = ['uom', 'unit', 'unit_of_measure', 'unitofmeasure'];
    }

    const cleanSynonyms = synonyms.map(s => String(s || '').toLowerCase().replace(/_/g, ''));

    const match = (editFields || []).find((field) => {
      const key = String(field?.key || '');
      const m = key.match(new RegExp(`(?:^|\\.)(?:line_items|items|lineItems)\\.${index}\\.([^.]+)$`, 'i'));
      if (!m) return false;
      const sub = m[1].toLowerCase().replace(/_/g, '');
      return cleanSynonyms.includes(sub);
    });

    if (match?.key) return match.key;

    const hasCamelCase = (editFields || []).some(f => String(f?.key || '').includes(`lineItems.${index}.`));
    if (hasCamelCase) {
      const camelFieldName = fieldName.replace(/_([a-z])/g, (_, g) => g.toUpperCase());
      return `lineItems.${index}.${camelFieldName}`;
    }
    return `line_items.${index}.${fieldName}`;
  };

  const getLineItemValue = (index, fieldName) => {
    const key = getLineItemFieldKey(index, fieldName);
    const match = (editFields || []).find((field) => field?.key === key);
    if (match && match.value !== null && match.value !== undefined) {
      return valueOrEmpty(match.value);
    }
    const item = currentLineItems?.[index];
    if (!item) return '';

    if (item[fieldName] !== undefined && item[fieldName] !== null) {
      return valueOrEmpty(item[fieldName]);
    }

    const fLower = String(fieldName || '').toLowerCase();
    if (fLower === 'vat_amount' || fLower === 'vatamount') {
      return valueOrEmpty(item.vatAmount ?? item.vat_amount ?? item.taxAmount ?? item.tax_amount ?? item.vat);
    }
    if (fLower === 'vat_rate' || fLower === 'vatrate') {
      return valueOrEmpty(item.vatRate ?? item.vat_rate ?? item.taxRate ?? item.tax_rate);
    }
    if (fLower === 'line_total' || fLower === 'amount') {
      return valueOrEmpty(item.amount ?? item.line_total ?? item.lineTotal ?? item.total ?? item.lineTotalIncludingVat);
    }
    if (fLower === 'unit_price') {
      return valueOrEmpty(item.unitPrice ?? item.unit_price ?? item.price ?? item.rate);
    }
    if (fLower === 'quantity') {
      return valueOrEmpty(item.invoiceQuantity ?? item.quantity ?? item.qty);
    }
    if (fLower === 'item_number') {
      return valueOrEmpty(item.productCode ?? item.itemCode ?? item.item_number ?? item.item_code ?? item.code);
    }
    if (fLower === 'description') {
      return valueOrEmpty(item.description ?? item.item_description ?? item.product_description);
    }
    if (fLower === 'uom') {
      return valueOrEmpty(item.uom ?? item.unit);
    }

    const camel = fieldName.replace(/_([a-z])/g, (_, g) => g.toUpperCase());
    if (item[camel] !== undefined && item[camel] !== null) {
      return valueOrEmpty(item[camel]);
    }
    return '';
  };

  const getAssetFieldKey = (index, fieldName) => {
    const match = (editFields || []).find((field) => {
      const key = String(field.key || '');
      return new RegExp(`(?:^|\\.)assets\\.${index}\\.${fieldName}$`, 'i').test(key);
    });
    return match?.key || `assets.${index}.${fieldName}`;
  };

  const getAssetValue = (index, fieldName) => {
    const key = getAssetFieldKey(index, fieldName);
    const match = (editFields || []).find((field) => field.key === key);
    if (match && match.value !== null && match.value !== undefined) {
      return valueOrEmpty(match.value);
    }
    const item = currentAssets?.[index];
    return valueOrEmpty(item?.[fieldName]);
  };

  const parseAmount = (val) => {
    const num = parseFloat(String(val).replace(/,/g, '').trim());
    return isNaN(num) ? 0 : num;
  };

  const sgstAmount = getFieldValue(['sgst_amount', 'sgstamount']);
  const cgstAmount = getFieldValue(['cgst_amount', 'cgstamount']);
  const igstAmount = getFieldValue(['igst_amount', 'igstamount']);
  
  const detectedCurrency = String(getFieldValue(['currency']) || '').toUpperCase();
  const rawVendorTax = String(getFieldValue(['vendor_gstin', 'seller_vat_number', 'vendor_vat', 'vendordetails.taxid', 'vendordetails.gstin', 'vendor_tax_id', 'supplier_gstin', 'seller_gstin', 'vendor_gst', 'vendortaxid', 'vat_no', 'tax_id']) || '').trim().toUpperCase();
  const rawCustomerTax = String(getFieldValue(['billing_gstin', 'buyer_vat_number', 'customer_vat', 'customerdetails.taxid', 'customerdetails.gstin', 'shipping_gstin', 'customer_gstin', 'buyer_gstin', 'customertaxid', 'vat_no', 'tax_id']) || '').trim().toUpperCase();
  const cleanVendorTax = rawVendorTax.replace(/[^0-9]/g, '');
  const cleanCustomerTax = rawCustomerTax.replace(/[^0-9]/g, '');

  const getGstStateCode = (taxStr) => {
    if (!taxStr) return null;
    const clean = String(taxStr).trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (/^[0-9]{2}/.test(clean)) return clean.slice(0, 2);
    return null;
  };

  const vendorGstState = getGstStateCode(rawVendorTax);
  const customerGstState = getGstStateCode(rawCustomerTax);

  const numCgstAmt = safeParseAmount(getFieldValue(['cgst_amount', 'cgstamount']));
  const numSgstAmt = safeParseAmount(getFieldValue(['sgst_amount', 'sgstamount']));
  const numIgstAmt = safeParseAmount(getFieldValue(['igst_amount', 'igstamount']));
  const numCgstRate = safeParseAmount(getFieldValue(['cgst_rate', 'cgstrate', 'cgstRate']));
  const numSgstRate = safeParseAmount(getFieldValue(['sgst_rate', 'sgstrate', 'sgstRate']));
  const numIgstRate = safeParseAmount(getFieldValue(['igst_rate', 'igstrate', 'igstRate']));
  const numTotalTax = safeParseAmount(getFieldValue(['tax_amount', 'totaltax', 'total_tax', 'vat_amount']));

  const hasLineIgst = (currentLineItems || []).some(item => {
    const r = safeParseAmount(item?.igst_rate || item?.igstrate);
    const a = safeParseAmount(item?.igst_amount || item?.igstamount);
    return r > 0 || a > 0;
  });
  const hasLineCgstSgst = (currentLineItems || []).some(item => {
    const cr = safeParseAmount(item?.cgst_rate || item?.cgstrate);
    const ca = safeParseAmount(item?.cgst_amount || item?.cgstamount);
    const sr = safeParseAmount(item?.sgst_rate || item?.sgstrate);
    const sa = safeParseAmount(item?.sgst_amount || item?.sgstamount);
    return cr > 0 || ca > 0 || sr > 0 || sa > 0;
  });

  const rawIban = String(getFieldValue(['iban', 'bankdetails.iban', 'iban_no', 'bank_iban']) || '').trim().toUpperCase();
  const rawSwift = String(getFieldValue(['swift', 'swift_code', 'bankdetails.swift', 'swift_no']) || '').trim().toUpperCase();
  const rawTaxType = getFieldValue(['tax_type', 'taxtype']);
  const rawDocName = String(doc?.document_name || doc?.name || '').toLowerCase();
  const rawCabinet = String(doc?.cabinet || '').toLowerCase();
  const numVatAmt = safeParseAmount(getFieldValue(['vat_amount', 'vatamount', 'total_vat', 'totalVat']));
  const numVatRate = safeParseAmount(getFieldValue(['vat_rate', 'vatrate']));

  const isAutoZatca = Boolean(
    detectedCurrency.includes('SAR') ||
    detectedCurrency.includes('﷼') ||
    (cleanVendorTax.length === 15 && cleanVendorTax.startsWith('3') && cleanVendorTax.endsWith('3')) ||
    (cleanCustomerTax.length === 15 && cleanCustomerTax.startsWith('3') && cleanCustomerTax.endsWith('3')) ||
    String(docType || '').toLowerCase().includes('saudi') ||
    String(docType || '').toLowerCase().includes('zatca') ||
    rawDocName.includes('saudi') ||
    rawDocName.includes('zatca') ||
    rawDocName.includes('vat invoice') ||
    rawCabinet.includes('saudi') ||
    rawCabinet.includes('zatca') ||
    rawIban.startsWith('SA') ||
    String(rawTaxType || '').toUpperCase().includes('VAT') ||
    String(rawTaxType || '').toUpperCase().includes('ZATCA') ||
    ((numVatAmt > 0 || numVatRate > 0) && numCgstAmt === 0 && numSgstAmt === 0 && numIgstAmt === 0)
  );

  const effectiveRegime = taxRegime !== null ? taxRegime : 'ZATCA';
  const isZatcaMode = effectiveRegime === 'ZATCA';

  // Auto-detect GST Tax Regime based on Indian GST Rules & Extracted Data
  let detectedTaxType = 'INTRASTATE TAX';
  if (isZatcaMode) {
    detectedTaxType = 'ZATCA VAT 15%';
  } else if (vendorGstState && customerGstState && vendorGstState !== customerGstState) {
    // Rule 1: Supplier GST state != Customer GST state => INTERSTATE TAX
    detectedTaxType = 'INTERSTATE TAX';
  } else if (numIgstAmt > 0 || numIgstRate > 0 || hasLineIgst) {
    // Rule 2: Explicit IGST rate or amount present
    detectedTaxType = 'INTERSTATE TAX';
  } else if (numTotalTax > 0 && numCgstAmt === 0 && numSgstAmt === 0 && numCgstRate === 0 && numSgstRate === 0) {
    // Rule 3: Single total tax present without any CGST/SGST => In Indian GST, only IGST can exist as a standalone total tax
    detectedTaxType = 'INTERSTATE TAX';
  } else if (numCgstAmt > 0 || numSgstAmt > 0 || numCgstRate > 0 || numSgstRate > 0 || hasLineCgstSgst) {
    // Rule 4: Intrastate taxes present
    detectedTaxType = 'INTRASTATE TAX';
  } else if (vendorGstState && customerGstState && vendorGstState === customerGstState) {
    // Rule 5: Same state transaction
    detectedTaxType = 'INTRASTATE TAX';
  }

  let currentTaxType = isZatcaMode ? 'ZATCA VAT 15%' : detectedTaxType;
  if (!isZatcaMode) {
    if (manualTaxType) {
      currentTaxType = manualTaxType;
    } else if (rawTaxType) {
      const upper = String(rawTaxType).trim().toUpperCase();
      if (upper.includes('INTERSTATE') || upper.includes('IGST')) {
        currentTaxType = 'INTERSTATE TAX';
      } else if (upper.includes('ZATCA') || upper.includes('VAT')) {
        currentTaxType = 'ZATCA VAT 15%';
      } else if (upper.includes('INTRASTATE') || upper.includes('CGST') || upper.includes('SGST')) {
        // If defaulted to Intrastate, but GSTIN states prove Interstate, OR single tax present without CGST/SGST:
        if (vendorGstState && customerGstState && vendorGstState !== customerGstState) {
          currentTaxType = 'INTERSTATE TAX';
        } else if (numTotalTax > 0 && numCgstAmt === 0 && numSgstAmt === 0 && numCgstRate === 0 && numSgstRate === 0) {
          currentTaxType = 'INTERSTATE TAX';
        } else {
          currentTaxType = 'INTRASTATE TAX';
        }
      }
    }
  }

  const financialFields = [
    { label: 'Sub Total', keys: ['subtotal', 'subtotal', 'sub_total'] },
    { label: 'Discount', keys: ['discount', 'discount_amount'] },
    { label: 'Freight', keys: ['freight', 'freight_amount', 'freightAmount'] },
    ...(isZatcaMode ? [
      { label: 'VAT Rate %', keys: ['vat_rate', 'vatrate', 'tax_rate'] },
      { label: 'VAT Amount', keys: ['vat_amount', 'vatamount', 'tax_amount', 'totaltax', 'total_vat', 'totalVat'] },
    ] : (taxLevel === 'overall' ? (currentTaxType === 'INTERSTATE TAX' ? [
      { label: 'IGST Rate %', keys: ['igst_rate', 'igstrate', 'igstRate'] },
      { label: 'IGST Amount', keys: ['igst_amount', 'igstamount', 'igstAmount'] },
    ] : [
      { label: 'CGST Rate %', keys: ['cgst_rate', 'cgstrate', 'cgstRate'] },
      { label: 'CGST Amount', keys: ['cgst_amount', 'cgstamount', 'cgstAmount'] },
      { label: 'SGST Rate %', keys: ['sgst_rate', 'sgstrate', 'sgstRate'] },
      { label: 'SGST Amount', keys: ['sgst_amount', 'sgstamount', 'sgstAmount'] },
    ]) : [])),
    ...(!isZatcaMode ? [{ label: 'Total Tax', keys: ['tax_amount', 'totaltax', 'total_tax'] }] : []),
    { label: 'Round Off', keys: ['round_off', 'roundoff'] },
    { label: 'Total Amount', keys: ['total_amount', 'totalamount', 'grand_total'] },
  ];

  const currentBankFields = isZatcaMode ? zatcaBankFields : bankFields;

  const baseLineItemFields = [
    { label: 'Description', key: 'description', span: 'col-span-2', multiline: true },
    { label: 'Item / Product Code', key: 'item_number' },
    { label: 'Quantity', key: 'quantity' },
    { label: 'Unit/Rate Price', key: 'unit_price' },
  ];

  const taxLineItemFields = isZatcaMode ? [
    { label: 'VAT Rate %', key: 'vat_rate' },
    { label: 'VAT Amount', key: 'vat_amount' },
  ] : (taxLevel === 'line_item' ? (
    currentTaxType === 'INTERSTATE TAX' ? [
      { label: 'IGST Rate %', key: 'igst_rate' },
      { label: 'IGST Amount', key: 'igst_amount' },
    ] : [
      { label: 'CGST Rate %', key: 'cgst_rate' },
      { label: 'CGST Amount', key: 'cgst_amount' },
      { label: 'SGST Rate %', key: 'sgst_rate' },
      { label: 'SGST Amount', key: 'sgst_amount' },
    ]
  ) : []);

  const endLineItemFields = [
    { label: 'Line Total', key: 'line_total' },
    { label: 'UOM', key: 'uom' },
  ];

  const dynamicLineItemFields = [...baseLineItemFields, ...taxLineItemFields, ...endLineItemFields];

  const subtotalVal = getFieldValue(['subtotal', 'subtotal', 'sub_total']);

  const hasIgstRateInEdit = (editFields || []).some(f => {
    const k = String(f?.key || '').toLowerCase().replace(/_/g, '');
    return k === 'igstrate' || k.endsWith('.igstrate');
  });
  const hasIgstAmtInEdit = (editFields || []).some(f => {
    const k = String(f?.key || '').toLowerCase().replace(/_/g, '');
    return k === 'igstamount' || k.endsWith('.igstamount');
  });

  const rawIgstRate = getFieldValue(['igst_rate', 'igstrate', 'igstRate']);
  const rawIgstAmt = getFieldValue(['igst_amount', 'igstamount', 'igstAmount']);

  // If user has edited the field, preserve their exact value (even if empty string)
  const igstRateResolved = hasIgstRateInEdit
    ? rawIgstRate
    : (rawIgstRate !== '' && rawIgstRate !== null && rawIgstRate !== undefined
        ? rawIgstRate
        : (currentTaxType === 'INTERSTATE TAX' && safeParseAmount(subtotalVal) > 0 && numTotalTax > 0
            ? String(Math.round((numTotalTax / safeParseAmount(subtotalVal)) * 100))
            : ''));

  const igstAmountResolved = hasIgstAmtInEdit
    ? rawIgstAmt
    : (rawIgstAmt !== '' && rawIgstAmt !== null && rawIgstAmt !== undefined
        ? rawIgstAmt
        : (currentTaxType === 'INTERSTATE TAX' && numTotalTax > 0 ? String(numTotalTax) : ''));

  const extractedFinancials = {
    subtotal: subtotalVal,
    discount: getFieldValue(['discount', 'discount_amount']),
    freight: getFieldValue(['freight', 'freight_amount', 'freightAmount']),
    cgst_rate: getFieldValue(['cgst_rate', 'cgstrate', 'cgstRate', 'vat_rate']),
    cgst_amount: getFieldValue(['cgst_amount', 'cgstamount', 'cgstAmount', 'vat_amount']),
    sgst_rate: getFieldValue(['sgst_rate', 'sgstrate', 'sgstRate']),
    sgst_amount: getFieldValue(['sgst_amount', 'sgstamount', 'sgstAmount']),
    igst_rate: igstRateResolved,
    igst_amount: igstAmountResolved,
    total_tax: getFieldValue(['tax_amount', 'totaltax', 'total_tax', 'vat_amount']),
    round_off: getFieldValue(['round_off', 'roundoff']),
    total_amount: getFieldValue(['total_amount', 'totalamount', 'grand_total']),
    vendor_gstin: rawVendorTax,
    customer_gstin: rawCustomerTax
  };

  const lineItemsData = currentLineItems.map((_, i) => ({
    quantity: getLineItemValue(i, 'quantity'),
    unit_price: getLineItemValue(i, 'unit_price'),
    line_total: getLineItemValue(i, 'line_total'),
    description: getLineItemValue(i, 'description'),
    item_number: getLineItemValue(i, 'item_number'),
    cgst_rate: getLineItemValue(i, 'cgst_rate'),
    cgst_amount: getLineItemValue(i, 'cgst_amount'),
    sgst_rate: getLineItemValue(i, 'sgst_rate'),
    sgst_amount: getLineItemValue(i, 'sgst_amount'),
    igst_rate: getLineItemValue(i, 'igst_rate'),
    igst_amount: getLineItemValue(i, 'igst_amount'),
    vat_rate: getLineItemValue(i, 'vat_rate') || getLineItemValue(i, 'tax_rate') || (isZatcaMode ? 15.0 : ''),
    vat_amount: getLineItemValue(i, 'vat_amount') || getLineItemValue(i, 'tax_amount') || (isZatcaMode ? '' : getLineItemValue(i, 'cgst_amount'))
  }));

  const gstValidationResult = validateInvoice({
    financials: extractedFinancials,
    lineItems: lineItemsData,
    taxLevel,
    taxType: currentTaxType,
    vendorGstin: rawVendorTax,
    customerGstin: rawCustomerTax
  });

  const zatcaValidationResult = validateZatcaInvoice({
    header: {
      invoice_number: getFieldValue(['invoice_number', 'invoiceno', 'invoice_no', 'invoicenumber', 'bill_no']),
      invoice_date: getFieldValue(['invoice_date', 'invoicedate', 'date', 'bill_date']),
      supply_date: getFieldValue(['supply_date', 'delivery_date', 'supplydate']),
      invoice_type: getFieldValue(['invoice_type', 'doc_type', 'type', 'invoicetype']) || (docType || ''),
      uuid: getFieldValue(['uuid', 'invoice_uuid']),
      icv: getFieldValue(['icv', 'invoice_counter']),
      pih: getFieldValue(['pih', 'previous_hash']),
      currency: detectedCurrency || 'SAR',
      original_invoice_ref: getFieldValue(['original_invoice_ref', 'billing_reference', 'original_ref'])
    },
    seller: {
      name: getFieldValue(['vendor_name', 'vendordetails.name', 'supplier_name', 'seller_name']),
      vat_number: rawVendorTax,
      cr_number: getFieldValue(['vendor_cr', 'cr_number', 'vendordetails.crno', 'seller_cr_number']),
      address: getFieldValue(['vendor_address', 'vendordetails.address', 'seller_address'])
    },
    buyer: {
      name: getFieldValue(['customer_name', 'customerdetails.name', 'buyer_name']),
      vat_number: rawCustomerTax,
      cr_number: getFieldValue(['customer_cr', 'buyer_cr', 'customerdetails.crno', 'buyer_cr_number']),
      address: getFieldValue(['billing_address', 'customerdetails.address', 'shipping_address', 'buyer_address'])
    },
    financials: {
      subtotal: extractedFinancials.subtotal,
      discount: extractedFinancials.discount,
      freight: extractedFinancials.freight,
      vat_rate: getFieldValue(['vat_rate', 'tax_rate', 'cgst_rate']) || 15.0,
      vat_amount: extractedFinancials.total_tax || getFieldValue(['vat_amount', 'cgst_amount']),
      total_amount: extractedFinancials.total_amount
    },
    lineItems: lineItemsData,
    qrCodeBase64: getFieldValue(['qr_code', 'qr_code_raw', 'qrcode']),
    options: { isPhase2: isPhase2Enabled }
  });

  const isInvoiceValid = isZatcaMode ? zatcaValidationResult.isClearanceReady : gstValidationResult.isValid;
  const hasFinancialValues = gstValidationResult.hasFinancialValues;
  const isSubtotalValid = isZatcaMode ? !zatcaValidationResult.fieldErrors['subtotal'] : gstValidationResult.isSubtotalValid;
  const isArithmeticValid = isZatcaMode
    ? (!zatcaValidationResult.fieldErrors['vat_amount'] && !zatcaValidationResult.fieldErrors['total_amount'] && !zatcaValidationResult.fieldErrors['subtotal'])
    : gstValidationResult.isArithmeticValid;
  const hasLineItemErrors = isZatcaMode
    ? Object.keys(zatcaValidationResult.lineItemErrors).length > 0
    : gstValidationResult.hasLineItemErrors;
  const fieldErrors = isZatcaMode ? zatcaValidationResult.fieldErrors : gstValidationResult.fieldErrors;
  const fieldWarnings = isZatcaMode ? (zatcaValidationResult.fieldWarnings || {}) : {};
  const lineItemErrors = isZatcaMode ? zatcaValidationResult.lineItemErrors : gstValidationResult.lineItemErrors;
  const validationErrors = isZatcaMode ? zatcaValidationResult.errors : gstValidationResult.errors;
  const validationWarnings = isZatcaMode ? (zatcaValidationResult.warnings || []) : [];

  const handleFixProforma = () => {
    const typeKey = findFieldKey(['invoice_type', 'doc_type', 'type', 'invoicetype']) || 'invoice_type';
    handleFieldChange(typeKey, 'STANDARD TAX INVOICE', 'Invoice Type');
  };

  const handleRecalculateZatcaVat = () => {
    const subVal = safeParseAmount(extractedFinancials.subtotal);
    const discVal = safeParseAmount(extractedFinancials.discount);
    const freightVal = safeParseAmount(extractedFinancials.freight);
    const baseVal = Math.max(0, subVal - discVal + freightVal);
    const calculatedVat = Math.round((baseVal * 0.15 + Number.EPSILON) * 100) / 100;
    const calculatedTotal = Math.round(((baseVal + calculatedVat) + Number.EPSILON) * 100) / 100;

    const taxKey = findFieldKey(['tax_amount', 'totaltax', 'total_tax', 'vat_amount']);
    const totalKey = findFieldKey(['total_amount', 'totalamount', 'grand_total']);

    if (taxKey) handleFieldChange(taxKey, calculatedVat.toFixed(2), 'VAT Amount');
    if (totalKey) handleFieldChange(totalKey, calculatedTotal.toFixed(2), 'Total Amount');
  };

  const handleGenerateUuid = () => {
    const newUuid = generateZatcaUuid();
    const uuidKey = findFieldKey(['uuid', 'invoice_uuid']) || 'uuid';
    handleFieldChange(uuidKey, newUuid, 'Invoice UUID');
  };

  const handleSetIcv = () => {
    const icvKey = findFieldKey(['icv', 'invoice_counter', 'counter']) || 'icv';
    handleFieldChange(icvKey, '1', 'Invoice Counter (ICV)');
  };

  const handleSetPih = () => {
    const pihKey = findFieldKey(['pih', 'previous_hash', 'previoushash']) || 'pih';
    handleFieldChange(pihKey, INITIAL_ZATCA_PIH, 'Previous Hash (PIH)');
  };

  const handleGenerateTlvQr = () => {
    const sellerName = getFieldValue(['vendor_name', 'vendordetails.name', 'supplier_name', 'seller_name']) || 'Seller';
    const sellerVat = rawVendorTax || '300065257200003';
    const invDate = getFieldValue(['invoice_date', 'invoicedate', 'date', 'bill_date']) || new Date().toISOString();
    const total = safeParseAmount(extractedFinancials.total_amount);
    const vat = safeParseAmount(extractedFinancials.total_tax) || (total > 0 ? (total * 15 / 115) : 0);

    const qrBase64 = generateZatcaTlvQr({
      sellerName,
      sellerVat,
      timestamp: invDate.includes('T') ? invDate : `${invDate}T12:00:00Z`,
      invoiceTotal: total,
      vatTotal: vat
    });
    const qrKey = findFieldKey(['qr_code', 'qr_code_raw', 'qrcode']) || 'qr_code';
    handleFieldChange(qrKey, qrBase64, 'QR Code (Base64 TLV)');
  };

  const handleFixAddress = () => {
    const addrKey = findFieldKey(['billing_address', 'customerdetails.address', 'shipping_address', 'buyer_address']) || 'billing_address';
    const currentAddr = getFieldValue(['billing_address', 'customerdetails.address', 'shipping_address', 'buyer_address']) || '';
    let fixedAddr = currentAddr;
    if (!fixedAddr.match(/\b([1-9][0-9]{4})\b/)) {
      fixedAddr = fixedAddr ? `${fixedAddr}, Riyadh 12253` : 'King Fahd Rd, Riyadh 12253';
    }
    if (!fixedAddr.match(/(?:building|bldg|bld|no|#|\b)\s*([0-9]{4})\b/i) && !fixedAddr.match(/\b([0-9]{4})\b/)) {
      fixedAddr = `Building 1234, ${fixedAddr}`;
    }
    handleFieldChange(addrKey, fixedAddr, 'Customer Address');
  };

  const getFinancialFieldError = (keys) => {
    if (!fieldErrors) return null;
    for (const k of (keys || [])) {
      const cleanKey = String(k || '').toLowerCase().replace(/_/g, '');
      for (const errKey of Object.keys(fieldErrors)) {
        if (errKey.toLowerCase().replace(/_/g, '') === cleanKey) {
          return fieldErrors[errKey];
        }
      }
    }
    return null;
  };

  const getFieldWarning = (keys) => {
    if (!fieldWarnings) return null;
    for (const k of (keys || [])) {
      const cleanKey = String(k || '').toLowerCase().replace(/_/g, '');
      for (const warnKey of Object.keys(fieldWarnings)) {
        if (warnKey.toLowerCase().replace(/_/g, '') === cleanKey) {
          return fieldWarnings[warnKey];
        }
      }
    }
    return null;
  };

  const renderField = (field) => {
    const fieldKey = findFieldKey(field.keys);
    const value = getFieldValue(field.keys);

    const fieldError = getFinancialFieldError(field.keys);
    const fieldWarning = !fieldError ? getFieldWarning(field.keys) : null;
    const isError = Boolean(fieldError);
    const isWarning = Boolean(fieldWarning);
    const statusMsg = fieldError?.message || fieldWarning?.message || '';

    if (field.type === 'boolean') {
      const isChecked = value === true || value === 'true' || value === 'Yes' || value === 'yes';
      return (
        <div
          key={field.label}
          className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
            isChecked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
          }`}
          onClick={() => isEditable && handleFieldChange(fieldKey, !isChecked ? 'true' : 'false', field.label)}
        >
          <div
            className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-colors ${
              isChecked ? 'bg-emerald-500 text-white shadow-sm' : 'bg-white border border-slate-300'
            }`}
          >
            {isChecked && <CheckCircle2 size={14} />}
          </div>
          <p className="text-sm font-bold text-slate-700">{field.label}</p>
        </div>
      );
    }

    return (
      <div key={field.label} className={field.span || ''}>
        {!field.hideLabel && (
          <FieldTooltip fieldKey={field.keys[0]}>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1 cursor-help">{field.label}</p>
          </FieldTooltip>
        )}
        {field.multiline ? (
          <div>
            <div className="relative">
              <AutoResizeTextarea
                value={value}
                onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                className={`${textareaClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''} ${
                  isError
                    ? '!border-red-400 !ring-2 !ring-red-400/30 text-red-700 bg-red-50/20'
                    : isWarning
                      ? '!border-amber-400 !ring-2 !ring-amber-400/30 text-amber-900 bg-amber-50/20'
                      : ''
                }`}
                disabled={!isEditable}
                readOnly={!isEditable}
                placeholder={field.placeholder || field.label}
                title={statusMsg}
              />
            </div>
            {(isError || isWarning) && (
              <p className={`text-[10px] font-bold mt-1 pl-1 flex items-center gap-1 ${isError ? 'text-red-500' : 'text-amber-600'}`}>
                <AlertTriangle size={12} className="flex-shrink-0" />
                <span>{statusMsg}</span>
              </p>
            )}
          </div>
        ) : field.isDropdown ? (
          <div>
            <select
              value={field.label === 'Tax Type' ? currentTaxType : (value || '')}
              onChange={(e) => {
                if (field.label === 'Tax Type') {
                  setManualTaxType(e.target.value);
                  setTaxRegime(e.target.value.includes('ZATCA') || e.target.value.includes('VAT') ? 'ZATCA' : 'GST');
                }
                handleFieldChange(fieldKey, e.target.value, field.label);
              }}
              className={`${inputClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''} ${
                isError
                  ? '!border-red-400 !ring-2 !ring-red-400/30 text-red-700 bg-red-50/20'
                  : isWarning
                    ? '!border-amber-400 !ring-2 !ring-amber-400/30 text-amber-900 bg-amber-50/20'
                    : ''
              }`}
              disabled={!isEditable}
              title={statusMsg}
            >
              <option value="" disabled>Select {field.label}</option>
              {field.options.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
            {(isError || isWarning) && (
              <p className={`text-[10px] font-bold mt-1 pl-1 flex items-center gap-1 ${isError ? 'text-red-500' : 'text-amber-600'}`}>
                <AlertTriangle size={12} className="flex-shrink-0" />
                <span>{statusMsg}</span>
              </p>
            )}
          </div>
        ) : (
          <div>
            <div className="relative">
              <input
                type="text"
                value={value}
                onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                className={`${inputClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''} ${
                  isError
                    ? '!border-red-400 !ring-2 !ring-red-400/30 text-red-700 pr-9 bg-red-50/20'
                    : isWarning
                      ? '!border-amber-400 !ring-2 !ring-amber-400/30 text-amber-900 pr-9 bg-amber-50/20'
                      : ''
                }`}
                disabled={!isEditable}
                readOnly={!isEditable}
                placeholder={field.placeholder || field.label}
                title={statusMsg}
              />
              {isError && (
                <AlertTriangle size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 pointer-events-none" />
              )}
              {isWarning && !isError && (
                <AlertTriangle size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-amber-500 pointer-events-none" />
              )}
            </div>
            {(isError || isWarning) && (
              <p className={`text-[10px] font-bold mt-1 pl-1 flex items-center gap-1 ${isError ? 'text-red-500' : 'text-amber-600'}`}>
                <span>{statusMsg}</span>
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderBankField = (field) => {
    const fieldKey = findFieldKey(field.keys);
    const value = getFieldValue(field.keys);

    return (
      <div key={field.label} className={field.span || ''}>
        <input
          type="text"
          value={value}
          onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
          className={`${inputClassName} ${isEditable ? 'bg-white' : 'bg-slate-100/90'} w-full`}
          placeholder={field.placeholder || field.label}
          disabled={!isEditable}
          readOnly={!isEditable}
        />
      </div>
    );
  };

  const renderHorizontalField = (field) => {
    const fieldKey = findFieldKey(field.keys);
    let value = getFieldValue(field.keys);

    const hasFieldInEdit = (editFields || []).some(f => {
      const k = String(f?.key || '').toLowerCase().replace(/_/g, '');
      return (field.keys || []).some(target => {
        const t = String(target || '').toLowerCase().replace(/_/g, '');
        return k === t || k.endsWith(`.${t}`);
      });
    });

    // Auto-populate IGST values in Interstate mode ONLY on initial load before any user edits
    if (!hasFieldInEdit && currentTaxType === 'INTERSTATE TAX') {
      if (field.label === 'IGST Amount' && (value === '' || value === null || value === undefined) && numTotalTax > 0) {
        value = String(numTotalTax);
      }
      if (field.label === 'IGST Rate %' && (value === '' || value === null || value === undefined) && numTotalTax > 0) {
        const base = safeParseAmount(extractedFinancials.subtotal);
        if (base > 0) {
          value = String(Math.round((numTotalTax / base) * 100));
        }
      }
    }

    const fieldError = getFinancialFieldError(field.keys);
    const isError = Boolean(fieldError);

    const isPercentage = field.label.includes('%');
    const showPercentIcon = isPercentage && value !== '' && value !== null && value !== undefined && !String(value).includes('%');

    return (
      <div key={field.label} className="grid grid-cols-[140px_1fr] items-center gap-3 py-1">
        <FieldTooltip fieldKey={field.keys[0]}>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 cursor-help">
            {field.label}
          </p>
        </FieldTooltip>
        <div className="relative w-full">
          <input
            type="text"
            value={value}
            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
            className={`${inputClassName} text-right ${isEditable ? 'bg-white' : 'bg-slate-100/90'} w-full ${isError ? '!border-red-400 !ring-2 !ring-red-400/30 focus:!border-red-500 focus:!ring-red-400/40 text-red-600 pr-9 !bg-red-50/30' : (showPercentIcon ? 'pr-7' : '')}`}
            disabled={!isEditable}
            readOnly={!isEditable}
            title={isError ? fieldError.message : ''}
          />
          {showPercentIcon && !isError && (
             <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm pointer-events-none">%</div>
          )}
          {isError && (
             <div className="absolute right-3 top-1/2 -translate-y-1/2 cursor-help" title={fieldError.message}>
               <AlertTriangle size={16} className="text-red-500" />
             </div>
          )}
        </div>
      </div>
    );
  };

  const [copiedSection, setCopiedSection] = useState(null);
  const [readOnlyTaxMode, setReadOnlyTaxMode] = useState(taxLevel || 'overall');

  const handleCopyText = (text, sectionName) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedSection(sectionName);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  // ── READ-ONLY CARD VIEW (Rendered strictly when QC is Completed) ──
  const statusLower = String(doc?.workflow_status || '').toLowerCase();
  const qcCompleted = isQCDone ||
    statusLower === 'qc completed' ||
    statusLower === 'completed' ||
    statusLower === 'approval completed' ||
    statusLower === 'erp pending' ||
    statusLower === 'erp pushed';

  if (qcCompleted) {
    // Extract Vendor details
    const vendorTaxId = getFieldValue(['vendor_gstin', 'vendordetails.taxid', 'vendor.gstin', 'gstin', 'shipping_gstin', 'billing_gstin']) || 'N/A';
    const vendorName = getFieldValue(['vendor_name', 'vendordetails.name', 'vendor.name', 'supplier_name', 'company_name']) || 'N/A';
    const vendorAddress = getFieldValue(['vendor_address', 'vendordetails.address', 'vendor.address', 'company_address', 'shipping_address']) || 'N/A';
    const vendorPhone = getFieldValue(['vendor_phone', 'phone', 'telephone', 'mobile']) || 'N/A';
    const vendorEmail = getFieldValue(['vendor_email', 'email', 'contact_email']) || 'N/A';

    // Extract Customer details
    const customerTaxId = getFieldValue(['billing_gstin', 'customerdetails.taxid', 'customer_gstin', 'customer.gstin', 'shipping_gstin', 'buyer_gstin']) || 'N/A';
    const customerName = getFieldValue(['customer_name', 'customerdetails.name', 'customer.details.customer_name', 'bill_to_name', 'buyer_name']) || 'N/A';
    const customerAddress = getFieldValue(['billing_address', 'customerdetails.address', 'customer_address', 'buyer_address', 'shipping_address']) || 'N/A';

    // Extract Invoice & Header details
    const invoiceNo = getFieldValue(['invoice_number', 'invoiceno', 'invoice_no', 'invoicenumber', 'bill_no', 'customer_ref_no', 'po_number', 'reference_no']) || 'N/A';
    const invoiceDate = getFieldValue(['invoice_date', 'invoicedate', 'date', 'bill_date']) || 'N/A';
    const invoiceTotal = getFieldValue(['total_amount', 'totalamount', 'grand_total', 'net_payable_amount', 'total', 'subtotal']) || 'N/A';
    const dueDate = getFieldValue(['due_date', 'duedate', 'payment_due_date', 'delivery_date', 'etd']) || 'N/A';
    const purchaseOrder = getFieldValue(['po_number', 'purchaseorder', 'po_no', 'customer_ref_no', 'reference_no', 'order_no']) || 'N/A';
    const grnNumber = getFieldValue(['grn_number', 'grnnumber', 'grn_no', 'goods_receipt_number', 'tracking_id']) || 'N/A';
    const currency = getFieldValue(['currency']) || 'INR';
    const remarks = getFieldValue(['remarks']) || '';

    // Extract Bank details
    const bankName = getFieldValue(['bank_name', 'bankdetails.name']) || 'N/A';
    const bankBranch = getFieldValue(['bank_branch', 'bankdetails.branch']) || 'N/A';
    const bankAccountNo = getFieldValue(['bank_account_number', 'bankdetails.accountnumber']) || 'N/A';
    const bankIfsc = getFieldValue(['ifsc_code', 'bankdetails.ifsc']) || 'N/A';
    const bankIban = getFieldValue(['iban', 'bankdetails.iban', 'iban_no', 'bank_iban']) || 'N/A';
    const bankSwift = getFieldValue(['swift', 'swift_code', 'bankdetails.swift', 'swift_no']) || 'N/A';
    const hasBankDetails = bankName !== 'N/A' || bankBranch !== 'N/A' || bankAccountNo !== 'N/A' || (isZatcaMode ? (bankIban !== 'N/A' || bankSwift !== 'N/A') : bankIfsc !== 'N/A');

    // Extract Financial Summary details
    const subTotal = getFieldValue(['subtotal', 'subtotal', 'sub_total']) || '0.00';
    const discount = getFieldValue(['discount', 'discount_amount']) || '0.00';
    const freight = getFieldValue(['freight', 'freight_amount', 'freightAmount']) || '0.00';
    const cgstRate = getFieldValue(['cgst_rate', 'cgstrate', 'cgstRate']) || '0';
    const cgstAmt = getFieldValue(['cgst_amount', 'cgstamount', 'cgstAmount']) || '0.00';
    const sgstRate = getFieldValue(['sgst_rate', 'sgstrate', 'sgstRate']) || '0';
    const sgstAmt = getFieldValue(['sgst_amount', 'sgstamount', 'sgstAmount']) || '0.00';
    const igstRate = getFieldValue(['igst_rate', 'igstrate', 'igstRate']) || '0';
    const igstAmt = getFieldValue(['igst_amount', 'igstamount', 'igstAmount']) || '0.00';
    const totalTax = getFieldValue(['tax_amount', 'totaltax', 'total_tax']) || '0.00';
    const roundOff = getFieldValue(['round_off', 'roundoff']) || '0.00';
    const finalTotal = getFieldValue(['total_amount', 'totalamount', 'grand_total']) || '0.00';

    const vendorCopyPayload = [
      `Tax Id: ${vendorTaxId}`,
      `Name: ${vendorName}`,
      `Address: ${vendorAddress}`,
      vendorPhone && vendorPhone !== 'N/A' ? `Phone: ${vendorPhone}` : null,
      vendorEmail && vendorEmail !== 'N/A' ? `Email: ${vendorEmail}` : null,
    ].filter(Boolean).join('\n');

    const customerCopyPayload = [
      `Tax Id: ${customerTaxId}`,
      `Name: ${customerName}`,
      `Address: ${customerAddress}`,
    ].filter(Boolean).join('\n');

    const bankCopyPayload = isZatcaMode ? [
      `Bank Name: ${bankName || 'N/A'}`,
      `Branch: ${bankBranch || 'N/A'}`,
      `Account Number: ${bankAccountNo || 'N/A'}`,
      `IBAN: ${bankIban || 'N/A'}`,
      `SWIFT Code: ${bankSwift || 'N/A'}`,
    ].join('\n') : [
      `Bank Name: ${bankName || 'N/A'}`,
      `Branch: ${bankBranch || 'N/A'}`,
      `Account Number: ${bankAccountNo || 'N/A'}`,
      `IFSC Code: ${bankIfsc || 'N/A'}`,
    ].join('\n');

    return (
      <div className="flex-1 w-full bg-[#f8fafc] overflow-y-auto overflow-x-hidden cursor-default [&_*]:cursor-default [&_button]:cursor-pointer [&_button_*]:cursor-pointer">
        <div className="pt-6 pb-16 pl-6 pr-10 w-full space-y-6">
          
          {/* Top Metric Cards: Confidence & Document Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5">
            {/* Confidence Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex items-center justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center flex-shrink-0 border border-emerald-100">
                  <Zap size={24} className="fill-emerald-500/20 text-emerald-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-black text-black uppercase tracking-widest">EXTRACTION CONFIDENCE</p>
                  <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">
                    {confidenceValue != null ? `${Number(confidenceValue).toFixed(0)}%` : '100%'}
                  </p>
                </div>
              </div>
            </div>

            {/* Document Type Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex items-center justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center flex-shrink-0 border border-blue-100">
                  <FileText size={24} className="text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-black text-black uppercase tracking-widest">DOCUMENT TYPE</p>
                  <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">
                    {docType || doc?.document_type || 'Invoice'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Tax Regime / Compliance Selector Banner */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                isZatcaMode ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-blue-50 text-blue-600 border-blue-200'
              }`}>
                <Globe size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">TAX REGIME & COMPLIANCE RULES</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs font-bold text-slate-900">
                    {isZatcaMode ? 'Saudi Arabia (ZATCA FATOORA)' : 'India (GST CGST/SGST/IGST)'}
                  </span>
                  {isAutoZatca && (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wide">
                      Auto-Detected (SAR / KSA VAT)
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-1.5 border border-emerald-200">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                SAUDI ZATCA ACTIVE
              </span>
            </div>
          </div>

          {/* Dedicated ZATCA Pre-Clearance Validation Panel */}
          {isZatcaMode && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center border flex-shrink-0 ${
                    zatcaValidationResult.isClearanceReady
                      ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                      : zatcaValidationResult.classification.isProforma
                        ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                        : 'bg-red-50 text-red-600 border-red-200'
                  }`}>
                    {zatcaValidationResult.isClearanceReady ? <ShieldCheck size={22} /> : <ShieldAlert size={22} />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs font-black uppercase tracking-wider text-black">ZATCA PRE-CLEARANCE VALIDATION</h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase ${
                        zatcaValidationResult.isClearanceReady
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {zatcaValidationResult.isClearanceReady ? 'READY FOR CLEARANCE' : 'CLEARANCE BLOCKED'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-slate-100 text-slate-700">
                        {zatcaValidationResult.classification.detectedType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {zatcaValidationResult.isClearanceReady
                        ? 'All 15 ZATCA business validation rules passed. Invoice is eligible for clearance.'
                        : `${zatcaValidationResult.errorsCount} critical rejection ${zatcaValidationResult.errorsCount === 1 ? 'error' : 'errors'} must be corrected before submission.`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsPhase2Enabled(!isPhase2Enabled)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all border flex items-center gap-1.5 ${
                      isPhase2Enabled
                        ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                    title="Toggle between ZATCA Phase 1 (Standard) and Phase 2 (Clearance & Integration with UUID, ICV, PIH)"
                  >
                    <Globe size={13} className={isPhase2Enabled ? 'text-white' : 'text-purple-600'} />
                    <span>{isPhase2Enabled ? 'Phase 2 Clearance (Strict)' : 'Phase 1 Standard'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowZatcaDetails(!showZatcaDetails)}
                    className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all flex items-center gap-1.5"
                  >
                    <span>{showZatcaDetails ? 'Hide 15 Rules' : 'Inspect 15 Rules'}</span>
                    {showZatcaDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                </div>
              </div>

              {/* Quick Remediation Buttons if in edit mode and errors exist */}
              {isEditable && (
                zatcaValidationResult.classification.isProforma ||
                fieldErrors['vat_amount'] ||
                fieldErrors['uuid'] ||
                fieldErrors['icv'] ||
                fieldErrors['pih'] ||
                fieldErrors['qr_code'] ||
                fieldWarnings['qr_code'] ||
                fieldErrors['buyer_address'] ||
                fieldWarnings['buyer_address']
              ) && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-amber-900 font-semibold">
                    <Sparkles size={16} className="text-amber-600 flex-shrink-0" />
                    <span>One-Click ZATCA Quick Fixes:</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {zatcaValidationResult.classification.isProforma && (
                      <button
                        type="button"
                        onClick={handleFixProforma}
                        className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg shadow-2xs transition-all flex items-center gap-1"
                      >
                        Convert Proforma &rarr; Tax Invoice
                      </button>
                    )}
                    {fieldErrors['vat_amount'] && (
                      <button
                        type="button"
                        onClick={handleRecalculateZatcaVat}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-2xs transition-all flex items-center gap-1"
                      >
                        <RefreshCw size={12} />
                        Recalculate 15% VAT & Totals
                      </button>
                    )}
                    {fieldErrors['uuid'] && (
                      <button
                        type="button"
                        onClick={handleGenerateUuid}
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-2xs transition-all"
                      >
                        Generate UUID v4
                      </button>
                    )}
                    {fieldErrors['icv'] && (
                      <button
                        type="button"
                        onClick={handleSetIcv}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-2xs transition-all"
                      >
                        Set ICV: 1
                      </button>
                    )}
                    {fieldErrors['pih'] && (
                      <button
                        type="button"
                        onClick={handleSetPih}
                        className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg shadow-2xs transition-all"
                      >
                        Set Initial PIH
                      </button>
                    )}
                    {(fieldErrors['qr_code'] || fieldWarnings['qr_code']) && (
                      <button
                        type="button"
                        onClick={handleGenerateTlvQr}
                        className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg shadow-2xs transition-all"
                      >
                        Generate TLV QR Code
                      </button>
                    )}
                    {(fieldErrors['buyer_address'] || fieldWarnings['buyer_address']) && (
                      <button
                        type="button"
                        onClick={handleFixAddress}
                        className="px-2.5 py-1 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-lg shadow-2xs transition-all"
                      >
                        Fix Saudi Address
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Collapsible 15-Rule Inspector */}
              {showZatcaDetails && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                  {[
                    { no: 1, name: 'Seller VAT Number', ok: !fieldErrors['seller_vat_number'], desc: '15 digits, starting & ending with 3' },
                    { no: 2, name: 'Buyer VAT Number', ok: !fieldErrors['buyer_vat_number'], desc: '15-digit KSA VAT for Standard B2B' },
                    { no: 3, name: 'Buyer Legal Name', ok: !fieldErrors['buyer_name'], desc: 'Mandatory buyer legal company name' },
                    { no: 4, name: 'Invoice Date & Time', ok: !fieldErrors['invoice_date'], desc: 'ISO 8601, rejects future dates' },
                    { no: 5, name: 'Proforma Invoice Detection', ok: !fieldErrors['invoice_type'] && !zatcaValidationResult.classification.isProforma, desc: 'Proforma & quotations rejected' },
                    { no: 6, name: 'Line Item Arithmetic', ok: !hasLineItemErrors, desc: 'Qty × Unit Price = Line Total' },
                    { no: 7, name: 'Subtotal Reconciliation', ok: !fieldErrors['subtotal'], desc: 'Sum of line totals matches Subtotal' },
                    { no: 8, name: 'VAT Rate Validation', ok: !fieldErrors['vat_rate'], desc: '15% standard or 0% applicable' },
                    { no: 9, name: 'VAT Amount Validation', ok: !fieldErrors['vat_amount'], desc: '15% tax on taxable base' },
                    { no: 10, name: 'Grand Total Validation', ok: !fieldErrors['total_amount'], desc: 'Subtotal + VAT matches Grand Total' },
                    { no: 11, name: 'Credit/Debit Note Validation', ok: !fieldErrors['original_invoice_ref'], desc: 'Original ref mandatory for adjustment notes' },
                    { no: 12, name: 'Saudi National Address', ok: !fieldErrors['buyer_address'] && !fieldWarnings['buyer_address'], hasWarning: Boolean(fieldWarnings['buyer_address']), desc: '4-digit building & 5-digit postal' },
                    { no: 13, name: 'QR Code Validation', ok: !fieldErrors['qr_code'] && !fieldWarnings['qr_code'], hasWarning: Boolean(fieldWarnings['qr_code']), desc: 'TLV Base64 tags cross-checked' },
                    { no: 14, name: 'UUID Validation', ok: !fieldErrors['uuid'], desc: '128-bit RFC 4122 v4 format' },
                    { no: 15, name: 'ICV / PIH Validation', ok: !fieldErrors['icv'] && !fieldErrors['pih'], desc: 'Sequential counter & SHA-256 hash' },
                  ].map(rule => {
                    const isWarn = !rule.ok && rule.hasWarning;
                    return (
                      <div
                        key={rule.no}
                        className={`p-2.5 rounded-xl border flex items-start gap-2 text-xs transition-all ${
                          rule.ok
                            ? 'bg-slate-50 border-slate-200 text-slate-800'
                            : isWarn
                              ? 'bg-amber-50 border-amber-200 text-amber-900 shadow-2xs'
                              : 'bg-red-50 border-red-200 text-red-900 shadow-2xs'
                        }`}
                      >
                        <div className="mt-0.5 flex-shrink-0">
                          {rule.ok ? (
                            <CheckCircle2 size={15} className="text-emerald-500" />
                          ) : isWarn ? (
                            <AlertTriangle size={15} className="text-amber-500" />
                          ) : (
                            <AlertCircle size={15} className="text-red-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[11px] leading-tight">
                            #{rule.no} {rule.name}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 truncate">{rule.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}


          {confidenceReason && (
            <div className="p-4 rounded-2xl border border-amber-500/20 bg-amber-50/70 flex items-start gap-3">
              <AlertTriangle size={18} className="text-amber-500 mt-0.5 flex-shrink-0" />
              <div className="min-w-0 break-words">
                <p className="text-[11px] font-black text-amber-900 uppercase tracking-widest">AI EXTRACTION NOTE</p>
                <p className="text-xs font-normal text-black mt-0.5 whitespace-normal break-words">{confidenceReason}</p>
              </div>
            </div>
          )}

          {/* Section 2: Vendor Details & Customer Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
            {/* Vendor Details Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center border border-blue-100">
                      <Building2 size={17} />
                    </div>
                    <h3 className="text-[11px] font-black text-black uppercase tracking-widest">VENDOR DETAILS</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(vendorCopyPayload, 'vendor')}
                    title="Copy Vendor Details"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    {copiedSection === 'vendor' ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-3 text-black font-semibold">Tax Id</span>
                    <span className="col-span-9 text-black font-normal break-words whitespace-normal">: {vendorTaxId}</span>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-3 text-black font-semibold">Name</span>
                    <span className="col-span-9 text-black font-normal break-words whitespace-normal">: {vendorName}</span>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-3 text-black font-semibold">Address</span>
                    <span className="col-span-9 text-black font-normal break-words whitespace-normal leading-relaxed">: {vendorAddress}</span>
                  </div>
                  {vendorPhone !== 'N/A' && (
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-3 text-black font-semibold">Phone</span>
                      <span className="col-span-9 text-black font-normal break-words whitespace-normal">: {vendorPhone}</span>
                    </div>
                  )}
                  {vendorEmail !== 'N/A' && (
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-3 text-black font-semibold">Email</span>
                      <span className="col-span-9 text-black font-normal break-words whitespace-normal">: {vendorEmail}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Customer Details Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center border border-blue-100">
                      <Users size={17} />
                    </div>
                    <h3 className="text-[11px] font-black text-black uppercase tracking-widest">CUSTOMER DETAILS</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText(customerCopyPayload, 'customer')}
                    title="Copy Customer Details"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    {copiedSection === 'customer' ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-3 text-black font-semibold">Tax Id</span>
                    <span className="col-span-9 text-black font-normal break-words whitespace-normal">: {customerTaxId}</span>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-3 text-black font-semibold">Name</span>
                    <span className="col-span-9 text-black font-normal break-words whitespace-normal">: {customerName}</span>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-3 text-black font-semibold">Address</span>
                    <span className="col-span-9 text-black font-normal break-words whitespace-normal leading-relaxed">: {customerAddress}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Invoice Details Card */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
            <div className="flex items-center gap-2.5 pb-3.5 border-b border-slate-100 mb-4">
              <div className="w-8 h-8 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center border border-emerald-100">
                <Receipt size={17} />
              </div>
              <h3 className="text-[11px] font-black text-black uppercase tracking-widest">INVOICE DETAILS</h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">Invoice No</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">{invoiceNo}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">Invoice Date</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">{invoiceDate}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">Invoice Total</p>
                <p className="text-base font-normal text-black mt-0.5 break-words whitespace-normal">{invoiceTotal}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">Due Date</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">{dueDate}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">Purchase Order</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">{purchaseOrder}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">GRN Number</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">{grnNumber}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">Tax Type</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">{currentTaxType}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black">Currency</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal">{currency}</p>
              </div>
              <div className="col-span-2 sm:col-span-3 min-w-0 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-black">Remarks</p>
                <p className="text-sm font-normal text-black mt-1 break-words whitespace-normal leading-relaxed">{remarks || '—'}</p>
              </div>
            </div>
          </div>



          {/* Section 4: Extracted Line Items Table Card */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-purple-50 text-purple-600 rounded-lg flex items-center justify-center border border-purple-100">
                  <ListOrdered size={17} />
                </div>
                <h3 className="text-[11px] font-black text-black uppercase tracking-widest">EXTRACTED LINE ITEMS</h3>
              </div>
              <span className="px-2.5 py-0.5 bg-black text-white text-xs font-bold rounded-full">
                {currentLineItems.length} {currentLineItems.length === 1 ? 'Item' : 'Items'}
              </span>
            </div>

            {currentLineItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center text-slate-400 text-xs font-normal">
                No line items extracted for this document.
              </div>
            ) : (
              <div className="max-h-[480px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200/90 shadow-2xs">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead className="sticky top-0 bg-[#f8fafc] z-10 shadow-xs border-b border-slate-200">
                    <tr className="text-black text-[11px] font-bold uppercase tracking-wider">
                      <th className="py-3 px-3 w-12 text-center">#</th>
                      <th className="py-3 px-3 min-w-[120px]">Product Code</th>
                      <th className="py-3 px-3 min-w-[110px]">Item Code</th>
                      <th className="py-3 px-4 min-w-[220px]">Product Description</th>
                      <th className="py-3 px-3 text-right min-w-[95px]">Invoice Quantity</th>
                      <th className="py-3 px-3 text-right min-w-[95px]">GRN Quantity</th>
                      <th className="py-3 px-3 text-center min-w-[70px]">UOM</th>
                      <th className="py-3 px-3 text-right min-w-[105px]">Unit Price</th>
                      <th className="py-3 px-3 text-right min-w-[115px]">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs bg-white">
                    {currentLineItems.map((item, idx) => {
                      const prodCode = getLineItemValue(idx, 'product_code') || getLineItemValue(idx, 'item_number') || 'N/A';
                      const itemCode = getLineItemValue(idx, 'item_code') || getLineItemValue(idx, 'hsn') || 'N/A';
                      const desc = getLineItemValue(idx, 'description') || getLineItemValue(idx, 'product_description') || '-';
                      const qty = getLineItemValue(idx, 'quantity') || getLineItemValue(idx, 'invoice_quantity') || '-';
                      const grnQty = getLineItemValue(idx, 'grn_quantity') || '-';
                      const uom = getLineItemValue(idx, 'uom') || getLineItemValue(idx, 'unit') || 'Nos';
                      const unitPrice = getLineItemValue(idx, 'unit_price') || getLineItemValue(idx, 'rate') || '-';
                      const lineTotal = getLineItemValue(idx, 'line_total') || getLineItemValue(idx, 'amount') || '-';

                      return (
                        <tr key={idx} className="hover:bg-slate-50/70 transition-colors text-black">
                          <td className="py-3 px-3 text-center text-black font-medium">{idx + 1}</td>
                          <td className="py-3 px-3 font-normal text-black break-words whitespace-normal">{prodCode}</td>
                          <td className="py-3 px-3 font-normal text-black break-words whitespace-normal">{itemCode}</td>
                          <td className="py-3 px-4 font-normal text-black break-words whitespace-normal leading-snug">{desc}</td>
                          <td className="py-3 px-3 text-right font-normal text-black">{qty}</td>
                          <td className="py-3 px-3 text-right font-normal text-black">{grnQty}</td>
                          <td className="py-3 px-3 text-center font-normal text-black">{uom}</td>
                          <td className="py-3 px-3 text-right font-normal text-black">{unitPrice}</td>
                          <td className="py-3 px-3 text-right font-normal text-black">{lineTotal}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Arithmetic Error Alert under Line Items Box */}
            {(!isSubtotalValid || hasLineItemErrors) && (
              <div className="mt-3.5 p-3 rounded-xl border border-red-200 bg-red-50 text-red-600 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle size={16} className="text-red-500 flex-shrink-0" />
                <span>{fieldErrors['subtotal']?.message || 'Line items arithmetic does not match the Subtotal.'}</span>
              </div>
            )}
          </div>

          {/* Section 5: Financial Summary Card (2-column layout, bold black headers & labels) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center border border-amber-100">
                  <Calculator size={17} />
                </div>
                <h3 className="text-[11px] font-black text-black uppercase tracking-widest">FINANCIAL SUMMARY</h3>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                {/* Interactive Toggle between Overall Tax and Line Item Tax */}
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/90 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setReadOnlyTaxMode('overall')}
                    className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${readOnlyTaxMode === 'overall'
                        ? 'bg-black text-white shadow-xs'
                        : 'text-slate-600 hover:text-black'
                      }`}
                  >
                    OVERALL TAX
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadOnlyTaxMode('line_item')}
                    className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${readOnlyTaxMode === 'line_item'
                        ? 'bg-black text-white shadow-xs'
                        : 'text-slate-600 hover:text-black'
                      }`}
                  >
                    LINE ITEM TAX
                  </button>
                </div>
              </div>
            </div>

            {/* Comprehensive Validation Error Banner if mismatches occur */}
            {validationErrors.length > 0 && (
              <div className="mb-5 space-y-2">
                {validationErrors.map((err, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-red-200 bg-red-50/90 text-red-800 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <AlertTriangle size={16} className="text-red-500 mt-0.5 sm:mt-0 flex-shrink-0" />
                      <span className="leading-snug break-words font-medium text-red-800">{err.message}</span>
                    </div>
                    {err.expectedValue !== undefined && (
                      <span className="text-[10px] font-mono bg-red-100 text-red-800 px-2 py-0.5 rounded border border-red-200/60 self-start sm:self-auto flex-shrink-0">
                        <span className="font-bold text-red-900">Expected:</span> {err.expectedValue}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Fields List in Left & Right 2-column Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
              {/* Left Column */}
              <div className="space-y-3.5 min-w-0">
                {/* SUB TOTAL */}
                <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                  <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">SUB TOTAL</span>
                  <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                    fieldErrors['subtotal']
                      ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                      : 'bg-[#f8fafc] border border-slate-200/90'
                  }`} title={fieldErrors['subtotal']?.message || ''}>
                    <span className="truncate block flex-1 text-right" title={subTotal}>{subTotal}</span>
                    {fieldErrors['subtotal'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                  </div>
                </div>

                {/* DISCOUNT */}
                <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                  <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">DISCOUNT</span>
                  <div className="w-full bg-[#f8fafc] rounded-xl border border-slate-200/90 px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end min-w-0 overflow-hidden">
                    <span className="truncate block w-full text-right" title={discount}>{discount}</span>
                  </div>
                </div>

                {/* FREIGHT */}
                <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                  <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">FREIGHT</span>
                  <div className="w-full bg-[#f8fafc] rounded-xl border border-slate-200/90 px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end min-w-0 overflow-hidden">
                    <span className="truncate block w-full text-right" title={freight}>{freight}</span>
                  </div>
                </div>

                {/* Left column extras for Overall Tax (CGST Rate & Amount or ZATCA VAT Rate) */}
                {isZatcaMode ? (
                  <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                    <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">VAT RATE %</span>
                    <div className="w-full bg-[#f8fafc] rounded-xl border border-slate-200/90 px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end min-w-0 overflow-hidden">
                      <span className="truncate block w-full text-right" title="15.00%">15.00%</span>
                    </div>
                  </div>
                ) : (
                  readOnlyTaxMode === 'overall' && currentTaxType !== 'INTERSTATE TAX' && (
                    <>
                      <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                        <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">CGST RATE %</span>
                        <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                          fieldErrors['cgst_rate']
                            ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                            : 'bg-[#f8fafc] border border-slate-200/90'
                        }`} title={fieldErrors['cgst_rate']?.message || ''}>
                          <span className="truncate block flex-1 text-right" title={cgstRate ? `${cgstRate}%` : ''}>{cgstRate ? `${cgstRate}%` : ''}</span>
                          {fieldErrors['cgst_rate'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                        </div>
                      </div>
                      <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                        <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">CGST AMOUNT</span>
                        <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                          fieldErrors['cgst_amount']
                            ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                            : 'bg-[#f8fafc] border border-slate-200/90'
                        }`} title={fieldErrors['cgst_amount']?.message || ''}>
                          <span className="truncate block flex-1 text-right" title={cgstAmt}>{cgstAmt}</span>
                          {fieldErrors['cgst_amount'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                        </div>
                      </div>
                    </>
                  )
                )}
              </div>

              {/* Right Column */}
              <div className="space-y-3.5 min-w-0">
                {/* Right column extras for Overall Tax (SGST, IGST, or ZATCA VAT Amount) */}
                {isZatcaMode ? (
                  <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                    <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">VAT AMOUNT</span>
                    <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                      fieldErrors['vat_amount']
                        ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                        : 'bg-[#f8fafc] border border-slate-200/90'
                    }`} title={fieldErrors['vat_amount']?.message || ''}>
                      <span className="truncate block flex-1 text-right" title={totalTax}>{totalTax}</span>
                      {fieldErrors['vat_amount'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                    </div>
                  </div>
                ) : (
                  readOnlyTaxMode === 'overall' && (
                    currentTaxType === 'INTERSTATE TAX' ? (
                      <>
                        <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                          <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">IGST RATE %</span>
                          <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                            fieldErrors['igst_rate']
                              ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                              : 'bg-[#f8fafc] border border-slate-200/90'
                          }`} title={fieldErrors['igst_rate']?.message || ''}>
                            <span className="truncate block flex-1 text-right" title={igstRate ? `${igstRate}%` : ''}>{igstRate ? `${igstRate}%` : ''}</span>
                            {fieldErrors['igst_rate'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                          </div>
                        </div>
                        <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                          <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">IGST AMOUNT</span>
                          <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                            fieldErrors['igst_amount']
                              ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                              : 'bg-[#f8fafc] border border-slate-200/90'
                          }`} title={fieldErrors['igst_amount']?.message || ''}>
                            <span className="truncate block flex-1 text-right" title={igstAmt}>{igstAmt}</span>
                            {fieldErrors['igst_amount'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                          <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">SGST RATE %</span>
                          <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                            fieldErrors['sgst_rate']
                              ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                              : 'bg-[#f8fafc] border border-slate-200/90'
                          }`} title={fieldErrors['sgst_rate']?.message || ''}>
                            <span className="truncate block flex-1 text-right" title={sgstRate ? `${sgstRate}%` : ''}>{sgstRate ? `${sgstRate}%` : ''}</span>
                            {fieldErrors['sgst_rate'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                          </div>
                        </div>
                        <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                          <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">SGST AMOUNT</span>
                          <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                            fieldErrors['sgst_amount']
                              ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                              : 'bg-[#f8fafc] border border-slate-200/90'
                          }`} title={fieldErrors['sgst_amount']?.message || ''}>
                            <span className="truncate block flex-1 text-right" title={sgstAmt}>{sgstAmt}</span>
                            {fieldErrors['sgst_amount'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                          </div>
                        </div>
                      </>
                    )
                  )
                )}

                {/* TOTAL TAX */}
                <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                  <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">TOTAL TAX</span>
                  <div className={`w-full rounded-xl border px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                    fieldErrors['tax_amount']
                      ? 'border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                      : 'bg-[#f8fafc] border-slate-200/90'
                  }`} title={fieldErrors['tax_amount']?.message || ''}>
                    <span className="truncate block flex-1 text-right" title={totalTax}>{totalTax}</span>
                    {fieldErrors['tax_amount'] && <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />}
                  </div>
                </div>

                {/* ROUND OFF */}
                <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                  <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">ROUND OFF</span>
                  <div className="w-full bg-[#f8fafc] rounded-xl border border-slate-200/90 px-3.5 py-2 text-right font-normal text-black shadow-2xs min-h-[38px] flex items-center justify-end min-w-0 overflow-hidden">
                    <span className="truncate block w-full text-right" title={roundOff}>{roundOff}</span>
                  </div>
                </div>

                {/* TOTAL AMOUNT */}
                <div className="grid grid-cols-[130px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] items-center gap-3 min-w-0">
                  <span className="text-[11px] font-semibold text-black uppercase tracking-wider flex-shrink-0">TOTAL AMOUNT</span>
                  <div className={`w-full rounded-xl px-3.5 py-2 text-right font-normal text-sm sm:text-base shadow-2xs min-h-[38px] flex items-center justify-end gap-1.5 min-w-0 overflow-hidden ${
                    fieldErrors['total_amount'] || (hasFinancialValues && !isArithmeticValid)
                      ? 'border border-red-400 bg-red-50/20 text-red-600 ring-2 ring-red-400/20'
                      : 'bg-[#f8fafc] border border-slate-200/90 text-black'
                  }`} title={fieldErrors['total_amount']?.message || ''}>
                    <span className="truncate block flex-1 min-w-0 text-right" title={finalTotal}>{finalTotal}</span>
                    {(fieldErrors['total_amount'] || (hasFinancialValues && !isArithmeticValid)) && (
                      <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 6: Bank Details Card (Placed under Financial Summary) */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center border border-emerald-100">
                  <Landmark size={17} />
                </div>
                <h3 className="text-[11px] font-black text-black uppercase tracking-widest">BANK DETAILS</h3>
              </div>
              <button
                type="button"
                onClick={() => handleCopyText(bankCopyPayload, 'bank')}
                title="Copy Bank Details"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                {copiedSection === 'bank' ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-6 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-black">Bank Name</p>
                <p className="font-normal text-black mt-1 break-words whitespace-normal">{bankName || 'N/A'}</p>
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-black">Bank Branch</p>
                <p className="font-normal text-black mt-1 break-words whitespace-normal">{bankBranch || 'N/A'}</p>
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-black">Account Number</p>
                <p className="font-normal text-black mt-1 break-words whitespace-normal">{bankAccountNo || 'N/A'}</p>
              </div>
              {isZatcaMode ? (
                <>
                  <div className="min-w-0">
                    <p className="font-semibold text-black">IBAN</p>
                    <p className="font-normal text-black mt-1 break-words whitespace-normal">{bankIban || 'N/A'}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-black">SWIFT / BIC</p>
                    <p className="font-normal text-black mt-1 break-words whitespace-normal">{bankSwift || 'N/A'}</p>
                  </div>
                </>
              ) : (
                <div className="min-w-0">
                  <p className="font-semibold text-black">IFSC Code</p>
                  <p className="font-normal text-black mt-1 break-words whitespace-normal">{bankIfsc || 'N/A'}</p>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 w-full bg-slate-100 overflow-y-auto overflow-x-hidden">
      <div className="p-6 pr-10 pb-6 space-y-5">
        {!isEditable && !isQCDone && doc?.workflow_status && ['pending approval', 'in review', 'running'].includes(String(doc.workflow_status).toLowerCase()) && doc?.ai_status !== 'Split' && !String(doc?.document_name || '').toLowerCase().includes('split') && !String(doc?.cabinet || '').toLowerCase().includes('split') && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5 text-amber-900 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse flex-shrink-0" />
            <p className="text-xs font-semibold">
              Currently pending approval in workflow. You are viewing in read-only mode.
            </p>
          </div>
        )}

        <div className="rounded-2xl p-5 flex items-center justify-between border border-slate-200 bg-slate-50">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-slate-100 rounded-xl shadow-sm border border-slate-200">
              <Zap size={22} style={{ color: '#d97706' }} />
            </div>
            <div>
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Extraction Confidence</p>
              <p className="text-xl font-black text-slate-800">
                {confidenceValue != null ? `${Number(confidenceValue).toFixed(0)}%` : '—'}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Document</p>
            <p className="text-sm font-bold text-slate-800">{docType || 'Invoice'}</p>
          </div>
        </div>

        {confidenceReason && (
          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-50 flex items-start gap-3">
            <AlertTriangle size={18} className="text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs font-bold text-amber-700 uppercase tracking-wide mb-1">AI Extraction Note</p>
              <p className="text-sm font-semibold text-amber-800">{confidenceReason}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Vendor Details</h3>
            <div className="flex flex-col gap-3">
              {vendorFields.map(field => renderField({ ...field, span: '', hideLabel: true }))}
            </div>
          </div>
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Customer Details</h3>
            <div className="flex flex-col gap-3">
              {customerFields.map(field => renderField({ ...field, span: '', hideLabel: true }))}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {(isZatcaMode ? zatcaHeaderFields : headerFields).map(field => renderField({ ...field, span: field.span || (field.multiline ? 'col-span-2' : '') }))}
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-primary-500/15 pb-2">
            <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-700">Line Items</h3>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              {currentLineItems.length} item{currentLineItems.length === 1 ? '' : 's'}
            </span>
          </div>

          {currentLineItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center flex flex-col items-center justify-center gap-3">
              <p className="text-slate-500 text-sm">No line items extracted.</p>
              {isEditable && (
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="px-5 py-2 rounded-full text-xs font-black uppercase tracking-widest bg-white border border-slate-200 text-slate-700 hover:text-primary-600 hover:border-primary-400 hover:bg-primary-50 transition-colors flex items-center gap-1 shadow-sm"
                >
                  + Add Item Manually
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 items-center">
                {currentLineItems.map((item, index) => {
                  const lineHasErr = Boolean(lineItemErrors?.[index]?.hasError);
                  return (
                    <button
                      key={`${item.index || index}-${index}`}
                      type="button"
                      onClick={() => setActiveLineItemIndex(index)}
                      className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-colors flex items-center gap-1.5 ${
                        activeLineItemIndex === index
                          ? (lineHasErr ? 'bg-red-500 text-white border-red-400' : 'bg-primary-500 text-white border-primary-400')
                          : (lineHasErr ? 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100')
                      }`}
                    >
                      <span>Line {index + 1}</span>
                      {lineHasErr && <AlertTriangle size={12} className={activeLineItemIndex === index ? 'text-white' : 'text-red-500'} />}
                    </button>
                  );
                })}
                
                {isEditable && (
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border border-dashed border-slate-300 text-slate-500 hover:text-primary-600 hover:border-primary-400 hover:bg-primary-50 transition-colors flex items-center gap-1"
                  >
                    + Add Item
                  </button>
                )}
              </div>

              {activeLineItem && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Active Line</p>
                      <p className="text-sm font-bold text-slate-800">Line {activeLineItemIndex + 1}</p>
                    </div>
                  </div>

                  {lineItemErrors?.[activeLineItemIndex]?.hasError && (
                    <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold flex items-start gap-2 shadow-2xs">
                      <AlertTriangle size={15} className="text-red-500 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0 space-y-1">
                        {lineItemErrors[activeLineItemIndex].errors.map((e, idx) => (
                          <p key={idx} className="leading-snug">{e.message}</p>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    {dynamicLineItemFields.map((field) => {
                      const value = getLineItemValue(activeLineItemIndex, field.key);
                      const fieldKey = getLineItemFieldKey(activeLineItemIndex, field.key);

                      const isPercentage = field.label.includes('%');
                      const showPercentIcon = isPercentage && value !== '' && value !== null && value !== undefined && !String(value).includes('%');

                      const activeLineFieldErr = lineItemErrors?.[activeLineItemIndex]?.fieldErrors?.[field.key];
                      const isError = Boolean(activeLineFieldErr);
                      const errorMsg = activeLineFieldErr?.message || '';

                      return (
                        <div key={field.key} className={field.span || ''}>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1">{field.label}</p>
                          {field.multiline ? (
                            <AutoResizeTextarea
                              value={value}
                              onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                              className={`${textareaClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''}`}
                              disabled={!isEditable}
                              readOnly={!isEditable}
                            />
                          ) : (
                            <div>
                              <div className="relative">
                                <input
                                  type="text"
                                  value={value}
                                  onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                                  className={`${inputClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''} ${isError ? '!border-red-400 !ring-red-400/20 text-red-600 pr-9 bg-red-50/20' : (showPercentIcon ? 'pr-7' : '')}`}
                                  disabled={!isEditable}
                                  readOnly={!isEditable}
                                  title={isError ? errorMsg : ''}
                                />
                                {showPercentIcon && !isError && (
                                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm pointer-events-none">%</div>
                                )}
                                {isError && (
                                  <AlertTriangle size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 pointer-events-none" />
                                )}
                              </div>
                              {isError && (
                                <p className="text-[10px] font-bold text-red-500 mt-1 pl-1 flex items-center gap-1">
                                  {errorMsg}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bank Details & Financial Summary */}
        <div className="space-y-4 pt-2">
          {(() => {
            const editBankName = getFieldValue(['bank_name', 'bankdetails.name']);
            const editBankBranch = getFieldValue(['bank_branch', 'bankdetails.branch']);
            const editBankAccountNo = getFieldValue(['bank_account_number', 'bankdetails.accountnumber']);
            const editBankIfsc = getFieldValue(['ifsc_code', 'bankdetails.ifsc']);
            const editBankIban = getFieldValue(['iban', 'bankdetails.iban', 'iban_no', 'bank_iban']);
            const editBankSwift = getFieldValue(['swift', 'swift_code', 'bankdetails.swift', 'swift_no']);
            const hasEditBankDetails = Boolean(
              (editBankName && String(editBankName).trim() !== '' && String(editBankName).trim() !== 'N/A') ||
              (editBankBranch && String(editBankBranch).trim() !== '' && String(editBankBranch).trim() !== 'N/A') ||
              (editBankAccountNo && String(editBankAccountNo).trim() !== '' && String(editBankAccountNo).trim() !== 'N/A') ||
              (editBankIfsc && String(editBankIfsc).trim() !== '' && String(editBankIfsc).trim() !== 'N/A') ||
              (editBankIban && String(editBankIban).trim() !== '' && String(editBankIban).trim() !== 'N/A') ||
              (editBankSwift && String(editBankSwift).trim() !== '' && String(editBankSwift).trim() !== 'N/A')
            );

            return (
              <>
                <div className="flex items-center justify-between border-b border-slate-200 border-dashed pb-2">
                  <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-700">
                    Bank Details & Financial Summary
                  </h3>
                  <div className="flex items-center gap-2 bg-slate-200/50 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setTaxLevel('overall')}
                      className={`px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-md transition-all ${taxLevel === 'overall' ? 'bg-white shadow-sm text-primary-600' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      Overall Tax
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaxLevel('line_item')}
                      className={`px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-md transition-all ${taxLevel === 'line_item' ? 'bg-white shadow-sm text-primary-600' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                      Line Item Tax
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-8">
                  <div className="flex flex-col gap-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Bank Remittance Details</p>
                    {currentBankFields.map(field => renderBankField({ ...field, span: '' }))}
                  </div>
                  <div className="flex flex-col gap-2">
                    {validationWarnings.length > 0 && (
                      <div className="mb-2 space-y-1.5">
                        {validationWarnings.map((warn, i) => (
                          <div key={`warn-${i}`} className="p-3 rounded-xl border border-amber-200 bg-amber-50/90 text-amber-900 text-xs font-semibold flex flex-col gap-1.5 shadow-2xs">
                            <div className="flex items-start gap-2.5 w-full min-w-0">
                              <AlertTriangle size={15} className="text-amber-600 mt-0.5 flex-shrink-0" />
                              <p className="leading-snug text-left flex-1 break-words font-medium text-amber-900">{warn.message}</p>
                            </div>
                            {warn.expectedValue !== undefined && (
                              <div className="flex flex-wrap items-center gap-2 pl-6 pt-0.5">
                                <span className="text-[10px] font-mono bg-amber-100 text-amber-900 px-2 py-0.5 rounded border border-amber-200/60 inline-flex items-center gap-1">
                                  <span className="font-bold text-amber-950">Expected:</span>
                                  <span>{warn.expectedValue}</span>
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {validationErrors.length > 0 && (
                      <div className="mb-2 space-y-1.5">
                        {validationErrors.map((err, i) => (
                          <div key={i} className="p-3 rounded-xl border border-red-200 bg-red-50/90 text-red-800 text-xs font-semibold flex flex-col gap-1.5 shadow-2xs">
                            <div className="flex items-start gap-2.5 w-full min-w-0">
                              <AlertTriangle size={15} className="text-red-500 mt-0.5 flex-shrink-0" />
                              <p className="leading-snug text-left flex-1 break-words font-medium text-red-800">{err.message}</p>
                            </div>
                            {(err.expectedValue !== undefined || err.formula) && (
                              <div className="flex flex-wrap items-center gap-2 pl-6 pt-0.5">
                                {err.expectedValue !== undefined && (
                                  <span className="text-[10px] font-mono bg-red-100 text-red-800 px-2 py-0.5 rounded border border-red-200/60 inline-flex items-center gap-1">
                                    <span className="font-bold text-red-900">Expected:</span>
                                    <span>{err.expectedValue}</span>
                                  </span>
                                )}
                                {err.formula && (
                                  <span className="text-[10px] font-mono text-red-600 bg-white/80 border border-red-200/60 px-2 py-0.5 rounded">
                                    {err.formula}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {financialFields.map(renderHorizontalField)}
                  </div>
                </div>
              </>
            );
          })()}
        </div>

        {currentAssets.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-primary-500/15 pb-2">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-700 flex items-center gap-2">
                <Box size={14} className="text-primary-500" />
                Extracted Assets
              </h3>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                {currentAssets.length} item{currentAssets.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {currentAssets.map((item, index) => (
                <button
                  key={`${item.index || index}-${index}`}
                  type="button"
                  onClick={() => setActiveAssetIndex(index)}
                  className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-colors ${
                    activeAssetIndex === index
                      ? 'bg-primary-500 text-white border-primary-400'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Asset {index + 1}
                </button>
              ))}
            </div>

            {activeAsset && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Active Asset</p>
                    <p className="text-sm font-bold text-slate-800">Asset {activeAssetIndex + 1}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {assetFields.map((field) => {
                    const value = getAssetValue(activeAssetIndex, field.key);
                    const fieldKey = getAssetFieldKey(activeAssetIndex, field.key);

                    return (
                      <div key={field.key} className={field.span || ''}>
                        <FieldTooltip fieldKey={field.key}>
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1 cursor-help">{field.label}</p>
                        </FieldTooltip>
                        {field.multiline ? (
                          <AutoResizeTextarea
                            value={value}
                            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                            className={`${textareaClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''}`}
                            disabled={!isEditable}
                            readOnly={!isEditable}
                          />
                        ) : (
                          <input
                            type="text"
                            value={value}
                            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                            className={`${inputClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''}`}
                            disabled={!isEditable}
                            readOnly={!isEditable}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
