import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Box, Upload, Zap, Building2, Users, Receipt, ListOrdered, Copy, Check, FileText, Landmark, Calculator, AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { getFieldMetadata } from '../../utils/metadataResolver';
import Tooltip from '../common/Tooltip';
import { validateInvoice, formatCurrency, parseAmount as safeParseAmount } from '../../services/invoiceValidationEngine';

const LINE_ITEM_KEY_REGEX = /^(line_items|items|lineItems)\.(\d+)\.(.*)$/i;

export function removeLineItemFromFields(fields, indexToDelete) {
  const removedFields = [];
  const nextFields = (fields || []).reduce((acc, f) => {
    const match = String(f.key || '').match(LINE_ITEM_KEY_REGEX);
    if (!match) {
      acc.push(f);
      return acc;
    }
    const idx = parseInt(match[2], 10);
    if (idx === indexToDelete) {
      removedFields.push({ ...f });
      return acc;
    }
    if (idx > indexToDelete) {
      acc.push({ ...f, key: `${match[1]}.${idx - 1}.${match[3]}` });
      return acc;
    }
    acc.push(f);
    return acc;
  }, []);
  return { fields: nextFields, removedFields };
}

export function restoreLineItemToFields(fields, restoreIdx, restoreFields = []) {
  const shifted = (fields || []).map(f => {
    const match = String(f.key || '').match(LINE_ITEM_KEY_REGEX);
    if (!match) return f;
    const idx = parseInt(match[2], 10);
    if (idx >= restoreIdx) {
      return { ...f, key: `${match[1]}.${idx + 1}.${match[3]}` };
    }
    return f;
  });
  return [...shifted, ...restoreFields];
}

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
  { label: 'Vendor GSTIN / Tax ID', placeholder: 'Tax Id', keys: ['vendor_gstin', 'vendordetails.taxid'] },
  { label: 'Vendor Name', placeholder: 'Name', keys: ['vendor_name', 'vendordetails.name', 'supplier_name'] },
  { label: 'Vendor Address', placeholder: 'Address', keys: ['vendor_address', 'vendordetails.address'], multiline: true },
];

const customerFields = [
  { label: 'Customer GSTIN / Tax ID', placeholder: 'Tax Id', keys: ['billing_gstin', 'customerdetails.taxid', 'shipping_gstin'] },
  { label: 'Customer Name', placeholder: 'Name', keys: ['customer_name', 'customerdetails.name', 'buyer_name'] },
  { label: 'Customer Address', placeholder: 'Address', keys: ['billing_address', 'customerdetails.address', 'shipping_address'], multiline: true },
];

const headerFields = [
  { label: 'Invoice Number', keys: ['invoice_number', 'invoiceno', 'invoice_no', 'invoicenumber', 'bill_no'] },
  { label: 'Invoice Date', keys: ['invoice_date', 'invoicedate', 'invoice_date', 'bill_date'] },
  { label: 'Due Date', keys: ['due_date', 'duedate', 'due_date'] },
  { label: 'PO / Ref No', keys: ['po_number', 'purchaseorder', 'po_no', 'customer_ref_no', 'reference_no'] },
  { label: 'GRN Number', keys: ['grn_number', 'grnnumber', 'grn_no'] },
  { label: 'Tax Type', keys: ['tax_type', 'taxtype'], isDropdown: true, options: ['INTRASTATE TAX', 'INTERSTATE TAX'] },
  { label: 'Currency', keys: ['currency'] },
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

function TooltipPortal({ text, triggerRect, onClose }) {
  const tooltipRef = useRef(null);
  const [coords, setCoords] = useState({ top: -9999, left: -9999 });

  useEffect(() => {
    if (!tooltipRef.current) return;
    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    const viewportPadding = 12;
    const spacing = 8;
    const windowWidth = window.innerWidth;

    let left = triggerRect.left + (triggerRect.width / 2) - (tooltipRect.width / 2);
    if (left < viewportPadding) {
      left = viewportPadding;
    } else if (left + tooltipRect.width > windowWidth - viewportPadding) {
      left = windowWidth - viewportPadding - tooltipRect.width;
    }

    let top = triggerRect.top - tooltipRect.height - spacing;
    if (top < viewportPadding) {
      top = triggerRect.bottom + spacing;
    }

    setCoords({ top, left });
  }, [triggerRect]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (tooltipRef.current && !tooltipRef.current.contains(e.target)) {
        onClose();
      }
    };
    const timer = setTimeout(() => {
      document.addEventListener('click', handleOutsideClick);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', handleOutsideClick);
    };
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={tooltipRef}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        zIndex: 9999,
        maxWidth: '240px',
        width: 'max-content',
        backgroundColor: '#1e293b',
        color: '#f8fafc',
        fontSize: '11px',
        fontWeight: '500',
        lineHeight: '1.4',
        padding: '6px 10px',
        borderRadius: '6px',
        boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
        wordWrap: 'break-word',
        whiteSpace: 'normal',
        pointerEvents: 'none'
      }}
    >
      {text}
    </div>,
    document.body
  );
}

export function FieldTooltip({ fieldKey, children }) {
  const metadata = getFieldMetadata(fieldKey);
  const [isOpen, setIsOpen] = useState(false);
  const [triggerRect, setTriggerRect] = useState(null);
  const triggerRef = useRef(null);

  if (!metadata || !metadata.tooltip) {
    return children;
  }

  const handleOpen = () => {
    if (triggerRef.current) {
      setTriggerRect(triggerRef.current.getBoundingClientRect());
      setIsOpen(true);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  return (
    <div
      ref={triggerRef}
      className="inline-flex items-center justify-center cursor-help outline-none"
      onMouseEnter={handleOpen}
      onMouseLeave={handleClose}
      onFocus={handleOpen}
      onBlur={handleClose}
      onClick={(e) => {
        e.stopPropagation();
        if (isOpen) {
          handleClose();
        } else {
          handleOpen();
        }
      }}
      tabIndex={0}
    >
      {children}
      {isOpen && triggerRect && (
        <TooltipPortal
          text={metadata.tooltip}
          triggerRect={triggerRect}
          onClose={handleClose}
        />
      )}
    </div>
  );
}

export default function EnhancedExtractionReview({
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
  onDeleteLineItem,
  onUndoDeleteLineItem,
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

  const [deletedLineNotice, setDeletedLineNotice] = useState(null);
  const [pendingDeleteLineIndex, setPendingDeleteLineIndex] = useState(null);

  const isLineManual = (idx) => {
    if (idx < 0) return false;
    if (idx >= baseLineItems.length) return true;
    const item = currentLineItems?.[idx];
    const respItem = responseLineItems?.[idx];
    if (item?.isManual === true || String(item?.isManual || '').toLowerCase() === 'true') return true;
    if (item?.is_manual === true || String(item?.is_manual || '').toLowerCase() === 'true') return true;
    if (respItem?.isManual === true || String(respItem?.isManual || '').toLowerCase() === 'true') return true;
    if (respItem?.is_manual === true || String(respItem?.is_manual || '').toLowerCase() === 'true') return true;
    return (editFields || []).some(f => {
      const m = String(f?.key || '').match(/^(?:line_items|items|lineItems)\.(\d+)\.(?:isManual|is_manual)$/i);
      return m && parseInt(m[1], 10) === idx && String(f.value || '').toLowerCase() === 'true';
    });
  };

  const handleDeleteNewlyAddedLine = (indexToDelete) => {
    if (!isEditable || isQCDone || !isLineManual(indexToDelete)) return;

    if (typeof onDeleteLineItem === 'function') {
      const result = onDeleteLineItem(indexToDelete);
      setDeletedLineNotice({
        index: indexToDelete,
        label: `Line ${indexToDelete + 1}`,
        origIdx: result?.origIdx ?? null,
        fields: result?.fields || [],
      });
    } else if (typeof setEditFields === 'function') {
      let deletedFields = [];
      setEditFields(prev => {
        const { fields: nextFields, removedFields } = removeLineItemFromFields(prev, indexToDelete);
        deletedFields = removedFields;
        return nextFields;
      });

      setDeletedLineNotice({
        index: indexToDelete,
        label: `Line ${indexToDelete + 1}`,
        origIdx: null,
        fields: deletedFields,
      });
    }

    const nextLength = Math.max(0, currentLineItems.length - 1);
    if (activeLineItemIndex >= nextLength) {
      setActiveLineItemIndex(Math.max(0, nextLength - 1));
    }
  };

  const handleUndoDeleteLine = () => {
    if (!deletedLineNotice) return;
    if (typeof onUndoDeleteLineItem === 'function') {
      onUndoDeleteLineItem(deletedLineNotice);
    } else if (typeof setEditFields === 'function') {
      const { index: restoreIdx, fields: restoreFields } = deletedLineNotice;
      setEditFields(prev => restoreLineItemToFields(prev, restoreIdx, restoreFields));
    }

    setActiveLineItemIndex(deletedLineNotice.index);
    setDeletedLineNotice(null);
  };

  const handleAddLineItem = () => {
    if (typeof setEditFields !== 'function') {
      console.warn("setEditFields is not provided to EnhancedExtractionReview. Cannot add line item.");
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
      { key: `lineItems.${newIndex}.isManual`, value: 'true', label: 'Manual Line' },
    ];

    // Add tax fields if needed
    if (taxLevel === 'line_item') {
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
  const [manualTaxType, setManualTaxType] = useState(null); // Explicit user selection for Tax Type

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
    setDeletedLineNotice(null);
    setPendingDeleteLineIndex(null);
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
  addKeys(bankFields);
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
    const synonyms = [
      fieldName,
      fieldName.toLowerCase().includes('quantity') ? ['quantity', 'qty', 'invoicequantity', 'invoice_quantity'] : [],
      fieldName.toLowerCase().includes('price') || (fieldName.toLowerCase().includes('rate') && !fieldName.toLowerCase().includes('gst')) ? ['unit_price', 'unitprice', 'rate', 'price'] : [],
      fieldName.toLowerCase().includes('total') || (fieldName.toLowerCase().includes('amount') && !fieldName.toLowerCase().includes('gst')) ? ['line_total', 'linetotal', 'amount', 'total'] : [],
      fieldName.toLowerCase().includes('number') || fieldName.toLowerCase().includes('code') ? ['item_number', 'itemnumber', 'item_code', 'itemcode', 'hsn'] : [],
    ].flat().map(s => String(s || '').toLowerCase().replace(/_/g, ''));

    const match = (editFields || []).find((field) => {
      const key = String(field?.key || '');
      const m = key.match(new RegExp(`(?:^|\\.)(?:line_items|items|lineItems)\\.${index}\\.([^.]+)$`, 'i'));
      if (!m) return false;
      const sub = m[1].toLowerCase().replace(/_/g, '');
      return synonyms.includes(sub);
    });
    return match?.key || `line_items.${index}.${fieldName}`;
  };

  const getLineItemValue = (index, fieldName) => {
    const key = getLineItemFieldKey(index, fieldName);
    const match = (editFields || []).find((field) => field?.key === key);
    if (match && match.value !== null && match.value !== undefined) {
      return valueOrEmpty(match.value);
    }
    const item = currentLineItems?.[index];
    return valueOrEmpty(item?.[fieldName]);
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
  
  const rawVendorTax = String(getFieldValue(['vendor_gstin', 'vendordetails.taxid', 'vendordetails.gstin', 'vendor_tax_id', 'supplier_gstin', 'seller_gstin', 'vendor_gst', 'vendortaxid']) || '').trim().toUpperCase();
  const rawCustomerTax = String(getFieldValue(['billing_gstin', 'customerdetails.taxid', 'customerdetails.gstin', 'shipping_gstin', 'customer_gstin', 'buyer_gstin', 'customertaxid']) || '').trim().toUpperCase();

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
  const numTotalTax = safeParseAmount(getFieldValue(['tax_amount', 'totaltax', 'total_tax']));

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

  // Auto-detect GST Tax Regime based on Indian GST Rules & Extracted Data
  let detectedTaxType = 'INTRASTATE TAX';
  if (vendorGstState && customerGstState && vendorGstState !== customerGstState) {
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

  const rawTaxType = getFieldValue(['tax_type', 'taxtype']);
  let currentTaxType = detectedTaxType;
  if (manualTaxType) {
    currentTaxType = manualTaxType;
  } else if (rawTaxType) {
    const upper = String(rawTaxType).trim().toUpperCase();
    if (upper.includes('INTERSTATE') || upper.includes('IGST')) {
      currentTaxType = 'INTERSTATE TAX';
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

  const financialFields = [
    { label: 'Sub Total', keys: ['subtotal', 'subtotal', 'sub_total'] },
    { label: 'Discount', keys: ['discount', 'discount_amount'] },
    { label: 'Freight', keys: ['freight', 'freight_amount', 'freightAmount'] },
    ...(taxLevel === 'overall' ? (currentTaxType === 'INTERSTATE TAX' ? [
      { label: 'IGST Rate %', keys: ['igst_rate', 'igstrate', 'igstRate'] },
      { label: 'IGST Amount', keys: ['igst_amount', 'igstamount', 'igstAmount'] },
    ] : [
      { label: 'CGST Rate %', keys: ['cgst_rate', 'cgstrate', 'cgstRate'] },
      { label: 'CGST Amount', keys: ['cgst_amount', 'cgstamount', 'cgstAmount'] },
      { label: 'SGST Rate %', keys: ['sgst_rate', 'sgstrate', 'sgstRate'] },
      { label: 'SGST Amount', keys: ['sgst_amount', 'sgstamount', 'sgstAmount'] },
    ]) : []),
    { label: 'Total Tax', keys: ['tax_amount', 'totaltax', 'total_tax'] },
    { label: 'Round Off', keys: ['round_off', 'roundoff'] },
    { label: 'Total Amount', keys: ['total_amount', 'totalamount', 'grand_total'] },
  ];

  const baseLineItemFields = [
    { label: 'Description', key: 'description', span: 'col-span-2', multiline: true },
    { label: 'Item / Product Code', key: 'item_number' },
    { label: 'Quantity', key: 'quantity' },
    { label: 'Unit/Rate Price', key: 'unit_price' },
  ];

  const taxLineItemFields = taxLevel === 'line_item' ? (
    currentTaxType === 'INTERSTATE TAX' ? [
      { label: 'IGST Rate %', key: 'igst_rate' },
      { label: 'IGST Amount', key: 'igst_amount' },
    ] : [
      { label: 'CGST Rate %', key: 'cgst_rate' },
      { label: 'CGST Amount', key: 'cgst_amount' },
      { label: 'SGST Rate %', key: 'sgst_rate' },
      { label: 'SGST Amount', key: 'sgst_amount' },
    ]
  ) : [];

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
    cgst_rate: getFieldValue(['cgst_rate', 'cgstrate', 'cgstRate']),
    cgst_amount: getFieldValue(['cgst_amount', 'cgstamount', 'cgstAmount']),
    sgst_rate: getFieldValue(['sgst_rate', 'sgstrate', 'sgstRate']),
    sgst_amount: getFieldValue(['sgst_amount', 'sgstamount', 'sgstAmount']),
    igst_rate: igstRateResolved,
    igst_amount: igstAmountResolved,
    total_tax: getFieldValue(['tax_amount', 'totaltax', 'total_tax']),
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
    igst_amount: getLineItemValue(i, 'igst_amount')
  }));

  const gstValidationResult = validateInvoice({
    financials: extractedFinancials,
    lineItems: lineItemsData,
    taxLevel,
    taxType: currentTaxType,
    vendorGstin: rawVendorTax,
    customerGstin: rawCustomerTax
  });

  const isInvoiceValid = gstValidationResult.isValid;
  const hasFinancialValues = gstValidationResult.hasFinancialValues;
  const isSubtotalValid = gstValidationResult.isSubtotalValid;
  const isArithmeticValid = gstValidationResult.isArithmeticValid;
  const hasLineItemErrors = gstValidationResult.hasLineItemErrors;
  const fieldErrors = gstValidationResult.fieldErrors;
  const lineItemErrors = gstValidationResult.lineItemErrors;
  const validationErrors = gstValidationResult.errors;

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

  const renderField = (field) => {
    const fieldKey = findFieldKey(field.keys);
    const value = getFieldValue(field.keys);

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
          <AutoResizeTextarea
            value={value}
            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
            className={`${textareaClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''}`}
            disabled={!isEditable}
            readOnly={!isEditable}
            placeholder={field.placeholder || field.label}
          />
        ) : field.isDropdown ? (
          <select
            value={field.label === 'Tax Type' ? currentTaxType : (value || '')}
            onChange={(e) => {
              if (field.label === 'Tax Type') {
                setManualTaxType(e.target.value);
              }
              handleFieldChange(fieldKey, e.target.value, field.label);
            }}
            className={`${inputClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''}`}
            disabled={!isEditable}
          >
            <option value="" disabled>Select {field.label}</option>
            {field.options.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
            className={`${inputClassName} ${!isEditable ? '!bg-slate-100/90 !text-slate-700 !cursor-default' : ''}`}
            disabled={!isEditable}
            readOnly={!isEditable}
            placeholder={field.placeholder || field.label}
          />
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
    const hasBankDetails = bankName !== 'N/A' || bankBranch !== 'N/A' || bankAccountNo !== 'N/A' || bankIfsc !== 'N/A';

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

    const bankCopyPayload = [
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
                  <div key={idx} className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold flex items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <AlertTriangle size={16} className="text-red-500 flex-shrink-0" />
                      <span>{err.message}</span>
                    </div>
                    {err.expectedValue !== undefined && (
                      <span className="text-[10px] font-mono bg-red-100 text-red-800 px-2 py-0.5 rounded whitespace-nowrap">
                        Expected: {err.expectedValue}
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

                {/* Left column extras for Overall Tax (CGST Rate & Amount) */}
                {readOnlyTaxMode === 'overall' && currentTaxType !== 'INTERSTATE TAX' && (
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
                )}
              </div>

              {/* Right Column */}
              <div className="space-y-3.5 min-w-0">
                {/* Right column extras for Overall Tax (SGST or IGST) */}
                {readOnlyTaxMode === 'overall' && (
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
                }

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
              <div className="min-w-0">
                <p className="font-semibold text-black">IFSC Code</p>
                <p className="font-normal text-black mt-1 break-words whitespace-normal">{bankIfsc || 'N/A'}</p>
              </div>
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
            {headerFields.map(field => renderField({ ...field, span: field.multiline ? 'col-span-2' : '' }))}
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
                    {isEditable && !isQCDone && isLineManual(activeLineItemIndex) && (
                      <Tooltip content={`Delete Line ${activeLineItemIndex + 1}`}>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteLineIndex(activeLineItemIndex)}
                          aria-label={`Delete Line ${activeLineItemIndex + 1}`}
                          className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                      </Tooltip>
                    )}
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

          {deletedLineNotice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs text-slate-700">
              <span className="font-medium">
                Deleted <strong className="text-slate-900">{deletedLineNotice.label}</strong>.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndoDeleteLine}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                >
                  Undo
                </button>
                <button
                  type="button"
                  onClick={() => setDeletedLineNotice(null)}
                  className="text-slate-400 hover:text-slate-600 text-xs font-bold px-1 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {pendingDeleteLineIndex !== null && typeof document !== 'undefined' && createPortal(
            <div
              className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setPendingDeleteLineIndex(null)}
            >
              <div
                className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                    <Trash2 size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      Delete Line {pendingDeleteLineIndex + 1}?
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Are you sure you want to delete Line {pendingDeleteLineIndex + 1}? You can undo this before saving.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingDeleteLineIndex(null)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteNewlyAddedLine(pendingDeleteLineIndex);
                      setPendingDeleteLineIndex(null);
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
        </div>

        {/* Bank Details & Financial Summary */}
        <div className="space-y-4 pt-2">
          {(() => {
            const editBankName = getFieldValue(['bank_name', 'bankdetails.name']);
            const editBankBranch = getFieldValue(['bank_branch', 'bankdetails.branch']);
            const editBankAccountNo = getFieldValue(['bank_account_number', 'bankdetails.accountnumber']);
            const editBankIfsc = getFieldValue(['ifsc_code', 'bankdetails.ifsc']);
            const hasEditBankDetails = Boolean(
              (editBankName && String(editBankName).trim() !== '' && String(editBankName).trim() !== 'N/A') ||
              (editBankBranch && String(editBankBranch).trim() !== '' && String(editBankBranch).trim() !== 'N/A') ||
              (editBankAccountNo && String(editBankAccountNo).trim() !== '' && String(editBankAccountNo).trim() !== 'N/A') ||
              (editBankIfsc && String(editBankIfsc).trim() !== '' && String(editBankIfsc).trim() !== 'N/A')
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
                    {bankFields.map(field => renderBankField({ ...field, span: '' }))}
                  </div>
                  <div className="flex flex-col gap-2">
                    {validationErrors.length > 0 && (
                      <div className="mb-2 space-y-1.5">
                        {validationErrors.map((err, i) => (
                          <div key={i} className="p-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold flex items-start justify-between gap-2 shadow-2xs">
                            <div className="flex items-start gap-2 min-w-0">
                              <AlertTriangle size={15} className="text-red-500 mt-0.5 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="leading-snug text-left">{err.message}</p>
                                {err.formula && (
                                  <p className="text-[10px] font-mono text-red-500 mt-0.5 text-left">{err.formula}</p>
                                )}
                              </div>
                            </div>
                            {err.expectedValue !== undefined && (
                              <span className="text-[10px] font-mono bg-red-100 text-red-800 px-2 py-0.5 rounded whitespace-nowrap flex-shrink-0">
                                Expected: {err.expectedValue}
                              </span>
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
