import { useMemo } from 'react';

export default function TemplatePreview({ docType, editFields, title, className = '' }) {
  // Convert array of fields [{key, value, label}, ...] to a robust dictionary with fallback keys
  const fields = useMemo(() => {
    const list = editFields || [];
    const getVal = (searchKey) => {
      // 1. Exact match
      let found = list.find(f => f.key?.toLowerCase() === searchKey.toLowerCase());
      if (found) return found.value;

      // 2. Ends with .searchKey
      found = list.find(f => f.key?.toLowerCase().endsWith('.' + searchKey.toLowerCase()));
      if (found) return found.value;

      // 3. Includes searchKey
      found = list.find(f => f.key?.toLowerCase().includes(searchKey.toLowerCase()));
      if (found) return found.value;

      return '';
    };

    const getAddressVal = (prefix) => {
      const addressFields = list.filter(f => f.key?.toLowerCase().startsWith(prefix.toLowerCase()));
      if (addressFields.length === 0) {
        const found = list.find(f => f.key?.toLowerCase().includes(prefix.toLowerCase()));
        return found ? found.value : '';
      }
      
      if (addressFields.length === 1 && addressFields[0].key.toLowerCase() === prefix.toLowerCase()) {
        return addressFields[0].value || '';
      }
      
      const getSub = (sub) => {
        const found = addressFields.find(f => f.key?.toLowerCase().endsWith(sub));
        return found ? found.value : '';
      };

      const street = getSub('street');
      const city = getSub('city');
      const state = getSub('state');
      const pin = getSub('pin_code');
      const gstin = getSub('gstin');

      const lines = [];
      if (street) lines.push(street);
      const cityStatePin = [city, state, pin].filter(Boolean).join(', ');
      if (cityStatePin) lines.push(cityStatePin);
      if (gstin) lines.push(`GSTIN: ${gstin}`);

      return lines.join('\n');
    };

    return {
      legal_entity_name: getVal('legal_entity_name') || getVal('issuing_entity') || getVal('company_name') || getVal('org_name'),
      po_number: getVal('po_number') || getVal('invoice_number') || getVal('invoice_no') || getVal('document_number') || getVal('doc_number') || getVal('number'),
      po_date: getVal('po_date') || getVal('invoice_date') || getVal('date') || getVal('document_date'),
      vendor_name: getVal('vendor_name') || getVal('supplier_name') || getVal('customer_name') || getVal('customer_details.customer_name') || getVal('vendor_details.vendor_name'),
      vendor_address: getAddressVal('vendor_address') || getAddressVal('supplier_address') || getVal('vendor_address') || getVal('vendor_details') || getVal('customer_details') || '',
      shipping_address: getAddressVal('shipping_address') || getVal('shipping_address') || getVal('ship_to'),
      billing_address: getAddressVal('billing_address') || getVal('billing_address') || getVal('bill_to'),
      line_items: getVal('line_items') || getVal('items'),
      payment_schedule: getVal('payment_schedule') || getVal('payment_terms') || getVal('payment_days'),
      delivery_timeline: getVal('delivery_timeline') || getVal('delivery_date') || getVal('delivery_days'),
      contract_period_days: getVal('contract_period_days') || getVal('contract_period') || getVal('contract_days'),
      boq: getVal('boq') || getVal('total_otc') || getVal('subtotal') || getVal('sub_total') || getVal('amount_before_tax'),
      taxes: getVal('taxes') || getVal('tax_amount') || getVal('total_taxes') || getVal('cgst') || getVal('sgst') || getVal('igst') || getVal('tax'),
      total_po_value: getVal('total_po_value') || getVal('financials') || getVal('total_value') || getVal('total_amount') || getVal('grand_total') || getVal('invoice_total') || getVal('total'),
    };
  }, [editFields]);

  // Robust line items parser
  const lineItems = useMemo(() => {
    const itemsMap = {};
    const list = editFields || [];
    
    // 1. Check dot-notation/index-prefixed fields (e.g., line_items.0.description)
    list.forEach(f => {
      const key = f.key || '';
      const match = key.match(/(?:^|\.)(?:line_items|items)\.(\d+)\.([^.]+)(?:$|\.)/i);
      if (match) {
        const index = parseInt(match[1], 10);
        const subKey = match[2].toLowerCase();
        if (!itemsMap[index]) itemsMap[index] = {};
        
        let stdKey = subKey;
        if (subKey.includes('desc')) stdKey = 'description';
        else if (subKey === 'qty' || subKey === 'quantity') stdKey = 'quantity';
        else if (subKey === 'rate' || subKey === 'price' || subKey === 'unit_price') stdKey = 'rate';
        else if (subKey === 'amount' || subKey === 'total' || subKey === 'total_amount' || subKey === 'otc_amount' || subKey === 'rc_amount') stdKey = 'amount';
        
        itemsMap[index][stdKey] = f.value;
      }
    });

    const sortedIndices = Object.keys(itemsMap).map(Number).sort((a, b) => a - b);
    let parsedItems = sortedIndices.map(idx => itemsMap[idx]);

    // 2. Fallback: Parse single flat 'line_items' or 'items' field
    if (parsedItems.length === 0) {
      const rawLineItemsField = list.find(f => {
        const k = f.key?.toLowerCase() || '';
        return k === 'line_items' || k === 'items' || k.endsWith('.line_items') || k.endsWith('.items');
      });
      if (rawLineItemsField && rawLineItemsField.value) {
        let val = rawLineItemsField.value;
        if (typeof val === 'string') {
          try {
            val = JSON.parse(val);
          } catch (e) {}
        }
        if (Array.isArray(val)) {
          parsedItems = val.map(item => {
            if (typeof item === 'object' && item !== null) {
              // Normalize keys
              const normalized = {};
              Object.entries(item).forEach(([k, v]) => {
                const lk = k.toLowerCase();
                let stdKey = lk;
                if (lk.includes('desc')) stdKey = 'description';
                else if (lk === 'qty' || lk === 'quantity') stdKey = 'quantity';
                else if (lk === 'rate' || lk === 'price' || lk === 'unit_price') stdKey = 'rate';
                else if (lk === 'amount' || lk === 'total' || lk === 'total_amount') stdKey = 'amount';
                normalized[stdKey] = v;
              });
              return normalized;
            }
            return { description: String(item) };
          });
        } else if (typeof val === 'object' && val !== null) {
          parsedItems = [val];
        } else if (typeof val === 'string' && val.trim()) {
          parsedItems = val.split(',').map(item => ({ description: item.trim() }));
        }
      }
    }

    return parsedItems;
  }, [editFields]);

  // Determine dynamic labels
  const docTypeUpper = String(docType || '').toUpperCase();
  const isInvoice = docTypeUpper.includes('INVOICE') || docTypeUpper.includes('BILL');
  
  const docHeaderTitle = useMemo(() => {
    if (!docType) return 'Document Details';
    return docType
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }, [docType]);

  const numberLabel = isInvoice ? 'Invoice Number' : 'PO Number';
  const dateLabel = isInvoice ? 'Invoice Date' : 'PO Date';

  // Extract supplementary fields (fields that are not rendered in the template)
  const supplementaryFields = useMemo(() => {
    const list = editFields || [];
    
    const isRenderedKey = (key) => {
      const k = key.toLowerCase();
      
      // Exclude system fields
      const systemKeys = ['document_type', 'confidence_score', 'confidence_reason', 'confidence_value', 'tags', 'owner', 'modified_by', 'uploaded_by', 'upload_date'];
      if (systemKeys.some(s => k === s || k.endsWith('.' + s))) return true;
      
      // Exclude line items
      if (k === 'line_items' || k === 'items' || k.includes('line_items.') || k.includes('items.')) return true;
      
      // Exclude shipping/billing address subkeys
      if (k.startsWith('shipping_address') || k.startsWith('billing_address') || k.startsWith('vendor_address') || k.startsWith('vendor_details') || k.startsWith('customer_details') || k.startsWith('supplier_address')) return true;

      // Exclude primary fields displayed in the main slots
      const primaryKeys = [
        'po_number', 'invoice_number', 'invoice_no', 'document_number', 'doc_number', 'number',
        'po_date', 'invoice_date', 'date', 'document_date',
        'legal_entity_name', 'issuing_entity', 'company_name', 'organization_name', 'org_name',
        'vendor_name', 'supplier_name', 'customer_name', 'customer_details.customer_name', 'vendor_details.vendor_name',
        'payment_schedule', 'payment_terms', 'payment_days',
        'delivery_timeline', 'delivery_date', 'delivery_days',
        'contract_period_days', 'contract_period', 'contract_days',
        'boq', 'total_otc', 'subtotal', 'sub_total', 'amount_before_tax',
        'taxes', 'tax_amount', 'total_taxes', 'cgst', 'sgst', 'igst', 'tax',
        'total_po_value', 'financials', 'total_value', 'total_amount', 'grand_total', 'invoice_total', 'total'
      ];

      return primaryKeys.some(pk => k === pk || k.endsWith('.' + pk));
    };

    return list.filter(f => !isRenderedKey(f.key));
  }, [editFields]);

  return (
    <div className={`bg-white p-10 shadow-lg border border-slate-200 overflow-y-auto text-slate-800 ${className}`} style={{ fontFamily: 'sans-serif' }}>
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-start border-b-2 border-slate-800 pb-6 mb-8">
          <div>
            <h1 className="text-3xl font-black uppercase tracking-wider text-slate-900 mb-2">{docHeaderTitle}</h1>
            <p className="text-sm font-bold text-slate-500">{fields['legal_entity_name'] || 'Company Details Not Extracted'}</p>
          </div>
          <div className="text-right">
            <div className="text-sm space-y-1">
              <p>
                <span className="font-bold text-slate-400 uppercase text-[10px] tracking-widest mr-2">{numberLabel}</span> 
                <span className="font-bold text-slate-900">{fields['po_number'] || 'N/A'}</span>
              </p>
              <p>
                <span className="font-bold text-slate-400 uppercase text-[10px] tracking-widest mr-2">{dateLabel}</span> 
                <span className="text-slate-700 font-semibold">{fields['po_date'] || 'N/A'}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Counterparty & Addresses */}
        <div className="grid grid-cols-2 gap-8 mb-10">
          <div className="col-span-2 border-b border-slate-100 pb-4">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 border-b border-slate-100 pb-1">
              {isInvoice ? 'Billed By / Vendor' : 'Vendor / Supplier'}
            </h3>
            <p className="font-bold text-slate-900 mb-1">{fields['vendor_name'] || 'Vendor/Supplier Name Not Extracted'}</p>
            <p className="text-sm whitespace-pre-line text-slate-600">{fields['vendor_address'] || 'Address Not Provided'}</p>
          </div>
          <div>
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 border-b border-slate-100 pb-1">Billing Address</h3>
            <p className="text-sm whitespace-pre-line text-slate-600">{fields['billing_address'] || 'Same as vendor address'}</p>
          </div>
          <div>
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 border-b border-slate-100 pb-1">Shipping Address</h3>
            <p className="text-sm whitespace-pre-line text-slate-600">{fields['shipping_address'] || 'As per order instructions'}</p>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="mb-10">
          <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">Line Items Details</h3>
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 border-b-2 border-slate-200">
                <th className="py-2 px-3 font-bold uppercase text-[10px] tracking-wider w-12 text-slate-500">#</th>
                <th className="py-2 px-3 font-bold uppercase text-[10px] tracking-wider text-slate-500">Item / Description</th>
                <th className="py-2 px-3 font-bold uppercase text-[10px] tracking-wider text-right w-24 text-slate-500">Qty</th>
                <th className="py-2 px-3 font-bold uppercase text-[10px] tracking-wider text-right w-28 text-slate-500">Rate / Price</th>
                <th className="py-2 px-3 font-bold uppercase text-[10px] tracking-wider text-right w-32 text-slate-500">Amount</th>
              </tr>
            </thead>
            <tbody>
              {Array.isArray(lineItems) && lineItems.length > 0 ? (
                lineItems.map((item, idx) => {
                  const desc = item.description || item.service_type || item.service_category || 'Line Item';
                  const qty = item.quantity || item.qty || '—';
                  const rate = item.rate || item.price || item.unit_price || '—';
                  const amt = item.amount || item.total || item.total_amount || '—';
                  return (
                    <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50/50">
                      <td className="py-3 px-3 text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="py-3 px-3 font-semibold text-slate-800">{desc}</td>
                      <td className="py-3 px-3 text-right text-slate-600 font-semibold">{qty}</td>
                      <td className="py-3 px-3 text-right text-slate-600 font-semibold">{rate}</td>
                      <td className="py-3 px-3 text-right font-bold text-slate-800">{amt}</td>
                    </tr>
                  );
                })
              ) : (
                <tr className="border-b border-slate-100">
                  <td colSpan={5} className="py-6 px-3 text-slate-400 italic text-center">No line items extracted.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Totals & Terms */}
        <div className="flex gap-8 mb-10">
          <div className="flex-1 bg-slate-50 p-5 rounded-xl border border-slate-100">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3 border-b border-slate-200 pb-1">Terms & Conditions</h3>
            <ul className="text-xs text-slate-600 space-y-2.5 list-disc pl-4">
              {fields['payment_schedule'] && <li><span className="font-bold text-slate-700">Payment Terms:</span> {fields['payment_schedule']}</li>}
              {fields['delivery_timeline'] && <li><span className="font-bold text-slate-700">Delivery Timeline:</span> {fields['delivery_timeline']}</li>}
              {fields['contract_period_days'] && <li><span className="font-bold text-slate-700">Contract Period:</span> {fields['contract_period_days']} days</li>}
              {!fields['payment_schedule'] && !fields['delivery_timeline'] && !fields['contract_period_days'] && <li>Standard commercial terms and conditions apply.</li>}
            </ul>
          </div>
          
          <div className="w-64 space-y-3 pt-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-bold">Subtotal</span>
              <span className="font-bold text-slate-800">{fields['boq'] || '—'}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-bold">Taxes</span>
              <span className="font-bold text-slate-800">{fields['taxes'] || '—'}</span>
            </div>
            <div className="flex justify-between text-lg border-t-2 border-slate-800 pt-2 font-black text-slate-900 mt-2">
              <span>Grand Total</span>
              <span>{fields['total_po_value'] || '—'}</span>
            </div>
          </div>
        </div>

        {/* Supplementary / Additional Extracted Fields */}
        {supplementaryFields.length > 0 && (
          <div className="border-t border-slate-200 pt-8 mt-8">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4 tracking-widest">
              Additional Extracted Details
            </h3>
            <div className="grid grid-cols-3 gap-4 bg-slate-50/50 p-5 rounded-xl border border-slate-100">
              {supplementaryFields.map(f => {
                let displayVal = f.value;
                if (displayVal === null || displayVal === undefined || displayVal === '') {
                  displayVal = '—';
                } else if (typeof displayVal === 'boolean') {
                  displayVal = displayVal ? 'True' : 'False';
                } else if (typeof displayVal === 'object') {
                  displayVal = JSON.stringify(displayVal);
                }
                return (
                  <div key={f.key} className="bg-white p-3 rounded-lg border border-slate-200/60 shadow-sm flex flex-col justify-between min-h-[56px]">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1 truncate block" title={f.label || f.key}>
                      {f.label || f.key.split('.').pop().replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs font-bold text-slate-700 break-words block">
                      {String(displayVal)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

