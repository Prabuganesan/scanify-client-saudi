import React, { useState } from 'react';
import { AlertTriangle, Zap, FileText, Users, Building2, Receipt, ListOrdered, Copy, Check } from 'lucide-react';

const inputClassName = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none transition-all focus:border-primary-400 focus:ring-2 focus:ring-primary-400/20 disabled:bg-slate-100/90 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-default cursor-default';
const textareaClassName = `${inputClassName} min-h-[92px] resize-y`;

const topLevelFields = [
    { label: 'Customer Name', keys: ['customer_name', 'customer.details.customer_name'], span: 'col-span-2' },
    { label: 'Customer Ref No', keys: ['customer_ref_no', 'po_number', 'reference_no'] },
    { label: 'Tracking ID', keys: ['tracking_id'] },
    { label: 'Branch', keys: ['branch'] },
    { label: 'Currency', keys: ['currency'] },
    { label: 'Delivery Date', keys: ['delivery_date'] },
    { label: 'ETD', keys: ['etd'] },
    { label: 'Broker', keys: ['broker'] },
    { label: 'Remarks', keys: ['remarks'], span: 'col-span-2', multiline: true },
];

const addressFields = [
    { label: 'Shipping Address', keys: ['shipping_address'], multiline: true },
    { label: 'Shipping GSTIN', keys: ['shipping_gstin'] },
    { label: 'Billing Address', keys: ['billing_address'], multiline: true },
    { label: 'Billing GSTIN', keys: ['billing_gstin'] },
    { label: 'Warehouse', keys: ['warehouse'] },
    { label: 'SEZ Flag', keys: ['is_sez'] },
];

const financialFields = [
    { label: 'Subtotal', keys: ['subtotal'] },
    { label: 'Tax Amount', keys: ['tax_amount'] },
    { label: 'Tax %', keys: ['tax_percentage'] },
    { label: 'Tax Code', keys: ['tax_code'] },
    { label: 'Discount', keys: ['discount_amount'] },
    { label: 'Round Off', keys: ['round_off_amount'] },
    { label: 'Total Amount', keys: ['total_amount'] },
    { label: 'Net Payable', keys: ['net_payable_amount'] },
    { label: 'Validation Status', keys: ['validation_status'] },
];

const lineItemFields = [
    { label: 'Description', key: 'description', span: 'col-span-2', multiline: true },
    { label: 'Item Number', key: 'item_number' },
    { label: 'Quantity', key: 'quantity' },
    { label: 'Unit/Rate Price', key: 'unit_price' },
    { label: 'Tax %', key: 'tax_percentage' },
    { label: 'Tax Code', key: 'tax_code' },
    { label: 'Line Total', key: 'line_total' },
    { label: 'Warehouse', key: 'warehouse' },
];

const valueOrEmpty = (value) => (value !== null && value !== undefined ? String(value) : '');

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
    activeLineItemIndex,
    setActiveLineItemIndex,
    handleFieldChange,
    formatDateTime,
    isEditable = true,
    isQCDone = false,
}) {
    const [copiedSection, setCopiedSection] = useState(null);

    const handleCopyText = (text, sectionName) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedSection(sectionName);
        setTimeout(() => setCopiedSection(null), 2000);
    };

    const currentLineItems = (() => {
        if (lineItems?.length) return lineItems;
        if (responseLineItems?.length) return responseLineItems;

        const itemFields = (editFields || []).filter(f => {
            const key = String(f?.key || '');
            return key.startsWith('line_items.') || key.startsWith('items.');
        });

        if (itemFields.length === 0) return [];

        const rows = {};
        itemFields.forEach(field => {
            const parts = String(field.key).split('.');
            const rowIdx = parts.length >= 2 ? parts[parts.length - 2] : '0';
            if (!rows[rowIdx]) rows[rowIdx] = [];
            rows[rowIdx].push(field);
        });

        return Object.keys(rows).sort((a, b) => Number(a) - Number(b)).map(idx => ({ index: idx, fields: rows[idx] }));
    })();
    const activeLineItem = currentLineItems?.[activeLineItemIndex] || null;

    const knownKeys = new Set();
    const addKeys = (fields) => {
        fields.forEach(f => {
            if (f.keys) f.keys.forEach(k => knownKeys.add(k.toLowerCase()));
            if (f.key) knownKeys.add(f.key.toLowerCase());
        });
    };
    addKeys(topLevelFields);
    addKeys(addressFields);
    addKeys(financialFields);

    const additionalFields = (editFields || []).filter(f => {
        const key = String(f?.key || '').toLowerCase();
        if (key.startsWith('line_items.') || key.startsWith('items.') || key.startsWith('assets.')) return false;
        if (['document_type', 'confidence_score', 'confidence_reason', 'validation_message', 'validation_status'].includes(key)) return false;
        const isKnown = Array.from(knownKeys).some(k => {
            return key === k || key.endsWith(`.${k}`) || key.includes(k);
        });
        return !isKnown;
    });

    const findFieldKey = (keys) => {
        for (const candidate of keys) {
            const needle = String(candidate || '').toLowerCase();
            const match = (editFields || []).find((field) => {
                const key = String(field?.key || '').toLowerCase();
                return key === needle || key.endsWith(`.${needle}`) || key.includes(needle);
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
            fieldName.toLowerCase().includes('price') || fieldName.toLowerCase().includes('rate') ? ['unit_price', 'unitprice', 'rate', 'price'] : [],
            fieldName.toLowerCase().includes('total') || fieldName.toLowerCase().includes('amount') ? ['line_total', 'linetotal', 'amount', 'total'] : [],
            fieldName.toLowerCase().includes('number') || fieldName.toLowerCase().includes('code') ? ['item_number', 'itemnumber', 'item_code', 'itemcode', 'hsn', 'product_code'] : [],
            fieldName.toLowerCase().includes('description') ? ['description', 'item_description', 'product_description'] : [],
            fieldName.toLowerCase().includes('uom') ? ['uom', 'unit', 'unit_of_measure'] : [],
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
        if (item && item[fieldName] !== undefined && item[fieldName] !== null) {
            return valueOrEmpty(item[fieldName]);
        }
        if (item && item.fields) {
            const fMatch = item.fields.find(f => String(f.key || '').toLowerCase().includes(fieldName.toLowerCase()));
            if (fMatch) return valueOrEmpty(fMatch.value);
        }
        return '';
    };

    const renderField = (field) => {
        const fieldKey = findFieldKey(field.keys);
        const value = getFieldValue(field.keys);

        return (
            <div key={field.label} className={field.span || ''}>
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{field.label}</p>
                {field.multiline ? (
                    <textarea
                        value={value}
                        onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                        className={textareaClassName}
                        disabled={!isEditable}
                    />
                ) : (
                    <input
                        type="text"
                        value={value}
                        onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                        className={inputClassName}
                        disabled={!isEditable}
                    />
                )}
            </div>
        );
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
        const vendorTaxId = getFieldValue(['vendor_gstin', 'vendor_tax_id', 'vendor.gstin', 'gstin', 'shipping_gstin', 'billing_gstin']) || 'N/A';
        const vendorName = getFieldValue(['vendor_name', 'vendor.name', 'supplier_name', 'company_name']) || 'N/A';
        const vendorAddress = getFieldValue(['vendor_address', 'vendor.address', 'company_address', 'shipping_address']) || 'N/A';
        const vendorPhone = getFieldValue(['vendor_phone', 'phone', 'telephone', 'mobile']) || 'N/A';
        const vendorEmail = getFieldValue(['vendor_email', 'email', 'contact_email']) || 'N/A';

        // Extract Customer details
        const customerTaxId = getFieldValue(['customer_gstin', 'customer.gstin', 'billing_gstin', 'buyer_gstin']) || 'N/A';
        const customerName = getFieldValue(['customer_name', 'customer.details.customer_name', 'bill_to_name', 'buyer_name']) || 'N/A';
        const customerAddress = getFieldValue(['billing_address', 'customer_address', 'buyer_address', 'shipping_address']) || 'N/A';

        // Extract Invoice & PO details
        const invoiceNo = getFieldValue(['invoice_number', 'invoice_no', 'customer_ref_no', 'po_number', 'reference_no']) || 'N/A';
        const invoiceDate = getFieldValue(['invoice_date', 'date', 'bill_date']) || 'N/A';
        const invoiceTotal = getFieldValue(['total_amount', 'net_payable_amount', 'grand_total', 'total', 'subtotal']) || 'N/A';
        const dueDate = getFieldValue(['due_date', 'payment_due_date', 'delivery_date', 'etd']) || 'N/A';
        const purchaseOrder = getFieldValue(['purchase_order', 'po_number', 'customer_ref_no', 'po_no', 'order_no']) || 'N/A';
        const grnNumber = getFieldValue(['grn_number', 'grn_no', 'goods_receipt_number', 'tracking_id']) || 'N/A';

        const vendorCopyPayload = `Tax Id: ${vendorTaxId}\nName: ${vendorName}\nAddress: ${vendorAddress}\nPhone: ${vendorPhone}\nEmail: ${vendorEmail}`;
        const customerCopyPayload = `Tax Id: ${customerTaxId}\nName: ${customerName}\nAddress: ${customerAddress}`;

        return (
            <div className="flex-1 w-full bg-[#f8fafc] overflow-y-auto overflow-x-hidden">
                <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
                    
                    {/* Top Metric Cards: Confidence & Document Type */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Confidence Card */}
                        <div className="bg-white rounded-2xl p-4.5 border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex items-center justify-between">
                            <div className="flex items-center gap-3.5 min-w-0">
                                <div className="w-11 h-11 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center flex-shrink-0 border border-emerald-100/60">
                                    <Zap size={22} className="fill-emerald-500/20 text-emerald-600" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">EXTRACTION CONFIDENCE</p>
                                    <p className="text-xl font-black text-slate-900 tracking-tight mt-0.5">
                                        {confidenceValue != null ? `${Number(confidenceValue).toFixed(0)}%` : '100%'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Document Type Card */}
                        <div className="bg-white rounded-2xl p-4.5 border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex items-center justify-between">
                            <div className="flex items-center gap-3.5 min-w-0">
                                <div className="w-11 h-11 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center flex-shrink-0 border border-blue-100/60">
                                    <FileText size={22} className="text-blue-600" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">DOCUMENT TYPE</p>
                                    <p className="text-lg font-black text-slate-900 tracking-tight mt-0.5 break-words">
                                        {docType || doc?.document_type || 'Invoice'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {confidenceReason && (
                        <div className="p-3.5 rounded-2xl border border-amber-500/20 bg-amber-50/70 flex items-start gap-3">
                            <AlertTriangle size={18} className="text-amber-500 mt-0.5 flex-shrink-0" />
                            <div className="min-w-0 break-words">
                                <p className="text-xs font-bold text-amber-800 uppercase tracking-wide">AI Extraction Note</p>
                                <p className="text-xs font-medium text-amber-900 mt-0.5 whitespace-normal break-words">{confidenceReason}</p>
                            </div>
                        </div>
                    )}

                    {/* Middle Section: Vendor Details & Customer Details */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Vendor Details Card */}
                        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex flex-col justify-between">
                            <div>
                                <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3.5">
                                    <div className="flex items-center gap-2">
                                        <div className="w-7 h-7 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
                                            <Building2 size={16} />
                                        </div>
                                        <h3 className="text-sm font-black text-slate-800 tracking-tight">Vendor Details</h3>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleCopyText(vendorCopyPayload, 'vendor')}
                                        title="Copy Vendor Details"
                                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
                                    >
                                        {copiedSection === 'vendor' ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                                    </button>
                                </div>

                                <div className="space-y-2.5 text-xs">
                                    <div className="grid grid-cols-12 gap-2">
                                        <span className="col-span-3 text-slate-400 font-semibold">Tax Id</span>
                                        <span className="col-span-9 text-slate-800 font-bold break-words whitespace-normal">: {vendorTaxId}</span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-2">
                                        <span className="col-span-3 text-slate-400 font-semibold">Name</span>
                                        <span className="col-span-9 text-slate-800 font-bold break-words whitespace-normal">: {vendorName}</span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-2">
                                        <span className="col-span-3 text-slate-400 font-semibold">Address</span>
                                        <span className="col-span-9 text-slate-700 font-medium break-words whitespace-normal leading-relaxed">: {vendorAddress}</span>
                                    </div>
                                    {vendorPhone !== 'N/A' && (
                                        <div className="grid grid-cols-12 gap-2">
                                            <span className="col-span-3 text-slate-400 font-semibold">Phone</span>
                                            <span className="col-span-9 text-slate-800 font-semibold break-words whitespace-normal">: {vendorPhone}</span>
                                        </div>
                                    )}
                                    {vendorEmail !== 'N/A' && (
                                        <div className="grid grid-cols-12 gap-2">
                                            <span className="col-span-3 text-slate-400 font-semibold">Email</span>
                                            <span className="col-span-9 text-slate-800 font-semibold break-words whitespace-normal">: {vendorEmail}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Customer Details Card */}
                        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.03)] flex flex-col justify-between">
                            <div>
                                <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3.5">
                                    <div className="flex items-center gap-2">
                                        <div className="w-7 h-7 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
                                            <Users size={16} />
                                        </div>
                                        <h3 className="text-sm font-black text-slate-800 tracking-tight">Customer Details</h3>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleCopyText(customerCopyPayload, 'customer')}
                                        title="Copy Customer Details"
                                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
                                    >
                                        {copiedSection === 'customer' ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                                    </button>
                                </div>

                                <div className="space-y-2.5 text-xs">
                                    <div className="grid grid-cols-12 gap-2">
                                        <span className="col-span-3 text-slate-400 font-semibold">Tax Id</span>
                                        <span className="col-span-9 text-slate-800 font-bold break-words whitespace-normal">: {customerTaxId}</span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-2">
                                        <span className="col-span-3 text-slate-400 font-semibold">Name</span>
                                        <span className="col-span-9 text-slate-800 font-bold break-words whitespace-normal">: {customerName}</span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-2">
                                        <span className="col-span-3 text-slate-400 font-semibold">Address</span>
                                        <span className="col-span-9 text-slate-700 font-medium break-words whitespace-normal leading-relaxed">: {customerAddress}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Invoice Details Card */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-4">
                            <div className="w-7 h-7 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center">
                                <Receipt size={16} />
                            </div>
                            <h3 className="text-sm font-black text-slate-800 tracking-tight">Invoice Details</h3>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6">
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Invoice No</p>
                                <p className="text-sm font-black text-slate-800 mt-0.5 break-words whitespace-normal">{invoiceNo}</p>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Invoice Date</p>
                                <p className="text-sm font-black text-slate-800 mt-0.5 break-words whitespace-normal">{invoiceDate}</p>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Invoice Total</p>
                                <p className="text-sm font-black text-slate-900 mt-0.5 break-words whitespace-normal">{invoiceTotal}</p>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Due Date</p>
                                <p className="text-sm font-black text-slate-800 mt-0.5 break-words whitespace-normal">{dueDate}</p>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Purchase Order</p>
                                <p className="text-sm font-black text-slate-800 mt-0.5 break-words whitespace-normal">{purchaseOrder}</p>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">GRN Number</p>
                                <p className="text-sm font-black text-slate-800 mt-0.5 break-words whitespace-normal">{grnNumber}</p>
                            </div>
                        </div>
                    </div>

                    {/* Extracted Line Items Table Card */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                            <div className="flex items-center gap-2">
                                <div className="w-7 h-7 bg-purple-50 text-purple-600 rounded-lg flex items-center justify-center">
                                    <ListOrdered size={16} />
                                </div>
                                <h3 className="text-sm font-black text-slate-800 tracking-tight">Extracted Line Items</h3>
                            </div>
                            <span className="px-2.5 py-0.5 bg-blue-50 text-blue-600 text-xs font-black rounded-full">
                                {currentLineItems.length} {currentLineItems.length === 1 ? 'Item' : 'Items'}
                            </span>
                        </div>

                        {currentLineItems.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center text-slate-400 text-xs font-semibold">
                                No line items extracted for this document.
                            </div>
                        ) : (
                            <div className="overflow-x-auto rounded-xl border border-slate-100">
                                <table className="w-full text-left border-collapse min-w-[640px]">
                                    <thead>
                                        <tr className="bg-[#f8fafc] text-slate-600 text-[11px] font-black uppercase tracking-wider border-b border-slate-100">
                                            <th className="py-2.5 px-3 w-10 text-center">#</th>
                                            <th className="py-2.5 px-3">Product Code</th>
                                            <th className="py-2.5 px-3">Item Code</th>
                                            <th className="py-2.5 px-4 min-w-[200px]">Product Description</th>
                                            <th className="py-2.5 px-3 text-right">Invoice Quantity</th>
                                            <th className="py-2.5 px-3 text-right">GRN Quantity</th>
                                            <th className="py-2.5 px-3 text-center">UOM</th>
                                            <th className="py-2.5 px-3 text-right">Unit Price</th>
                                            <th className="py-2.5 px-3 text-right">Line Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-xs">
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
                                                <tr key={idx} className="hover:bg-slate-50/60 transition-colors text-slate-800">
                                                    <td className="py-3 px-3 text-center font-bold text-slate-400">{idx + 1}</td>
                                                    <td className="py-3 px-3 font-semibold text-slate-700 break-words whitespace-normal">{prodCode}</td>
                                                    <td className="py-3 px-3 font-semibold text-slate-700 break-words whitespace-normal">{itemCode}</td>
                                                    <td className="py-3 px-4 font-bold text-slate-900 break-words whitespace-normal leading-snug">{desc}</td>
                                                    <td className="py-3 px-3 text-right font-bold text-slate-800">{qty}</td>
                                                    <td className="py-3 px-3 text-right font-medium text-slate-500">{grnQty}</td>
                                                    <td className="py-3 px-3 text-center font-semibold text-slate-600">{uom}</td>
                                                    <td className="py-3 px-3 text-right font-bold text-slate-800">{unitPrice}</td>
                                                    <td className="py-3 px-3 text-right font-black text-slate-900">{lineTotal}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                </div>
            </div>
        );
    }

    // ── EDITABLE FORM VIEW (Rendered when isEditable === true) ──
    return (
        <div className="flex-1 w-full bg-slate-100 overflow-y-auto overflow-x-hidden">
            <div className="p-6 md:p-8 pb-6 max-w-2xl mx-auto space-y-6">
                <div className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 bg-slate-50">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-200 flex-shrink-0">
                            <Zap size={22} style={{ color: '#d97706' }} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">Extraction Confidence</p>
                            <p className="text-xl font-black text-slate-800">
                                {confidenceValue != null ? `${Number(confidenceValue).toFixed(0)}%` : '—'}
                            </p>
                        </div>
                    </div>
                    <div className="sm:text-right min-w-0">
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest truncate">Document</p>
                        <p className="text-sm font-bold text-slate-800 truncate" title={docType || 'PO'}>{docType || 'PO'}</p>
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

                <div className="space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">PO Header</h3>
                    <div className="grid grid-cols-2 gap-3">
                        {topLevelFields.map(renderField)}
                    </div>
                </div>

                <div className="space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Address Details</h3>
                    <div className="grid grid-cols-2 gap-3">
                        {addressFields.map((field) => renderField({ ...field, span: field.multiline ? 'col-span-2' : field.span }))}
                    </div>
                </div>

                <div className="space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Financial Summary</h3>
                    <div className="grid grid-cols-2 gap-3">
                        {financialFields.map(renderField)}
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
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-slate-500 text-sm">
                            No line items extracted.
                        </div>
                    ) : (
                        <>
                            <div className="flex flex-wrap gap-2">
                                {currentLineItems.map((item, index) => (
                                    <button
                                        key={`${item.index || index}-${index}`}
                                        type="button"
                                        onClick={() => setActiveLineItemIndex(index)}
                                        className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-colors ${activeLineItemIndex === index
                                                ? 'bg-primary-500 text-white border-primary-400'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                            }`}
                                    >
                                        Line {index + 1}
                                    </button>
                                ))}
                            </div>

                            {activeLineItem && (
                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Active Line</p>
                                            <p className="text-sm font-bold text-slate-800">Line {activeLineItemIndex + 1}</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        {lineItemFields.map((field) => {
                                            const value = getLineItemValue(activeLineItemIndex, field.key);
                                            const fieldKey = getLineItemFieldKey(activeLineItemIndex, field.key);

                                            return (
                                                <div key={field.key} className={field.span || ''}>
                                                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{field.label}</p>
                                                    {field.multiline ? (
                                                        <textarea
                                                            value={value}
                                                            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                                                            className={textareaClassName}
                                                            disabled={!isEditable}
                                                        />
                                                    ) : (
                                                        <input
                                                            type="text"
                                                            value={value}
                                                            onChange={(e) => handleFieldChange(fieldKey, e.target.value, field.label)}
                                                            className={inputClassName}
                                                            disabled={!isEditable}
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    {additionalFields.length > 0 && (
                        <div className="space-y-3 mt-6">
                            <h3 className="text-xs font-black uppercase tracking-[0.2em] pb-2 border-b text-slate-700 border-primary-500/15">Additional Extracted Fields</h3>
                            <div className="grid grid-cols-2 gap-3">
                                {additionalFields.map((field) => {
                                    const label = field.label || field.key.split('.').pop().replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                                    return (
                                        <div key={field.key} className="col-span-1">
                                            <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>
                                            <input
                                                type="text"
                                                value={field.value !== null && field.value !== undefined ? String(field.value) : ''}
                                                onChange={(e) => handleFieldChange(field.key, e.target.value, label)}
                                                className={inputClassName}
                                                disabled={!isEditable}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
