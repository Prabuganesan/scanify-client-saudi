import { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, Database, FileCheck, Filter, IndianRupee, RefreshCw, ShoppingCart, X } from 'lucide-react';
import { motion } from 'framer-motion';
import APIbridge from '../../services/APIbridge';

export default function SapSalesOrderModal({ isOpen, onClose, documentId, extractedData, onSuccess, documentType, workflowStatus, tags }) {
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);

  const [customerMatch, setCustomerMatch] = useState(null);
  const [itemsMatch, setItemsMatch] = useState([]);

  const [draftResult, setDraftResult] = useState(null);
  const [sapOrderDetails, setSapOrderDetails] = useState(null);

  // Editable states
  const [selectedCardCode, setSelectedCardCode] = useState('');
  const [lineItems, setLineItems] = useState([]);
  const [taxCodes, setTaxCodes] = useState([]);
  const [transactionType, setTransactionType] = useState('INTRASTATE');
  const [docDate, setDocDate] = useState('');
  const [docDueDate, setDocDueDate] = useState('');


  // Extract keys flexibly based on typical AI extraction formats
  const extractVal = (keys) => {
    const docContext = extractedData?.documents?.[0] || {};
    for (const key of keys) {
      if (extractedData && extractedData[key]) return extractedData[key];
      if (docContext && docContext[key]) return docContext[key];

      const parts = key.split('.');
      if (parts.length > 1) {
        const val1 = parts.reduce((acc, part) => acc && acc[part], extractedData);
        if (val1) return val1;
        const val2 = parts.reduce((acc, part) => acc && acc[part], docContext);
        if (val2) return val2;
      }
    }
    return '';
  };

  const formatDateToSap = (dateStr) => {
    if (!dateStr) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    const parts = dateStr.split(/[/-]/);
    if (parts.length === 3) {
      if (parts[2].length === 4) {
        return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
      if (parts[0].length === 4) {
        return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      }
    }
    try {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
      }
    } catch (e) { }
    return dateStr;
  };

  const normalizeText = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  const deriveBranch = (rawBranch, shippingAddress) => {
    const combined = `${normalizeText(rawBranch)} ${normalizeText(shippingAddress)}`.trim();
    if (combined.includes('mumbai')) return 'Mumbai';
    if (combined.includes('chennai')) return 'Chennai';
    if (combined.includes('haryana')) return 'Haryana';
    return 'K.P.Manish';
  };

  const deriveWarehouseCode = (branch, customerName) => {
    const normalizedBranch = normalizeText(branch);
    const normalizedCustomer = normalizeText(customerName);
    const specialMumbaiCustomers = ['ajanta', 'gsk', 'intas', 'alkem', 'jubilant generics'];

    if (normalizedBranch.includes('chennai')) return 'C-MVM-W2';
    if (normalizedBranch.includes('haryana')) return 'HR-SP-W2';
    if (normalizedBranch.includes('mumbai')) {
      const useSpecialWarehouse = specialMumbaiCustomers.some(name => normalizedCustomer.includes(name));
      return useSpecialWarehouse ? 'MU-NF-W2' : 'MU-PG-W2';
    }
    return '';
  };

  const detectIsSez = (rawFlag, shippingAddress, billingAddress) => {
    if (typeof rawFlag === 'boolean') return rawFlag;
    const combined = `${shippingAddress || ''} ${billingAddress || ''}`.toUpperCase();
    return combined.includes('SEZ') || combined.includes('ISEZ');
  };

  const extCustomerName = extractVal(['customer_name', 'vendor_name', 'client_name', 'buyer_name', 'buyer_details.legal_name']);
  const extInvoiceNumber = extractVal(['invoice_number', 'document_number', 'reference_number', 'po_number', 'po_header.po_number', 'customer_ref_no']);
  let extInvoiceDate = extractVal(['invoice_date', 'document_date', 'date', 'po_date', 'po_header.po_date', 'delivery_date']);

  if (!extInvoiceDate) {
    const refVal = extractVal(['customer_ref_no']);
    if (refVal) {
      const dateMatch = refVal.match(/DT:?\s*(\d{2}[\/\-]\d{2}[\/\-]\d{4})/i);
      if (dateMatch) {
        extInvoiceDate = dateMatch[1];
      }
    }
  }

  const extDueDate = extractVal(['due_date', 'due_date_date', 'payment_due_date']) || extInvoiceDate;
  const extVendorAddress = extractVal(['vendor_address', 'billing_address.address_text', 'vendor_details.vendor_address', 'billing_address']);
  const extGstin = extractVal(['gstin', 'buyer_details.gstin', 'buyer_gstin', 'vendor_details.gstin', 'billing_gstin', 'shipping_gstin']);
  const extShippingAddress = extractVal(['shipping_address', 'shipping_address.address_text']);
  const extBillingAddress = extractVal(['billing_address', 'billing_address.address_text']);
  const extBranch = extractVal(['branch']);
  const extTrackingId = extractVal(['tracking_id', 'trackingid']);
  const extRemarks = extractVal(['remarks', 'opening_remarks', 'openingremarks']);
  const extIsSez = detectIsSez(extractVal(['is_sez']), extShippingAddress, extBillingAddress);
  const resolvedBranch = deriveBranch(extBranch, extShippingAddress);
  const resolvedWarehouseCode = deriveWarehouseCode(resolvedBranch, extCustomerName);
  const isPurchaseOrder = documentType
    ? (documentType.toUpperCase().includes('PURCHASE_ORDER') || documentType.toUpperCase().includes('PO') || documentType.toUpperCase().includes('PO_EXTRACTION'))
    : (extractVal(['document_type']) === 'PURCHASE_ORDER');

  const sapTag = tags?.split(',').map(t => t.trim()).find(t => t.startsWith('SAP: '));
  const linkedSapDocNum = sapTag ? sapTag.substring(5) : null;

  const sapEntryTag = tags?.split(',').map(t => t.trim()).find(t => t.startsWith('SAPEntry: '));
  const linkedSapDocEntry = sapEntryTag ? sapEntryTag.substring(10) : null;

  const isCompleted = workflowStatus === 'Completed' && (!!linkedSapDocEntry || !!linkedSapDocNum);

  const isMatched = !!selectedCardCode && lineItems.length > 0 && lineItems.every(item => !!item.selectedItemCode);

  // Parse all line items (both nested and flat) preserving all fields
  const parseAllLineItems = () => {
    const docContext = extractedData?.documents?.[0] || {};
    const nestedLines = docContext.line_items || docContext.items || extractedData.line_items || extractedData.items;
    if (Array.isArray(nestedLines)) {
      return nestedLines;
    }

    const rows = {};
    for (const [key, value] of Object.entries(extractedData || {})) {
      if (key.includes('line_items.') || key.includes('items.')) {
        const parts = key.split('.');
        const rowIdx = parts.length >= 2 ? parts[parts.length - 2] : '0';
        const fieldName = parts[parts.length - 1];

        if (!rows[rowIdx]) rows[rowIdx] = {};
        rows[rowIdx][fieldName] = value;
      }
    }
    return Object.values(rows);
  };

  const parseAllFinancials = () => {
    const docContext = extractedData?.documents?.[0] || {};
    const nestedFinancials = docContext.financials || extractedData.financials;
    if (nestedFinancials && typeof nestedFinancials === 'object') {
      return nestedFinancials;
    }

    const financials = {};
    for (const [key, value] of Object.entries(extractedData || {})) {
      if (key.startsWith('financials.')) {
        const fieldName = key.substring(11);
        financials[fieldName] = value;
      }
    }
    return financials;
  };

  // Parse flat line items into array
  const parseExtractedItems = () => {
    const items = parseAllLineItems();
    return items.map(row => ({
      description: row.description || row.item_description || row.name || row.item_name || '',
      productCode: row.product_code || row.item_code || '',
      quantity: parseFloat(row.quantity || row.qty || 0),
      unitPrice: parseFloat(row.unit_price || row.price || row.rate || 0),
    })).filter(row => row.description || row.productCode);
  };

  // Re-construct tax breakdown list from flat extracted data
  const parseExtractedTaxBreakdown = () => {
    const docContext = extractedData?.documents?.[0] || extractedData || {};
    if (Array.isArray(docContext.tax_breakdown)) {
      return docContext.tax_breakdown.map(row => ({
        type: row.type || row.tax_type || '',
        percentage: parseFloat(row.percentage || row.rate || 0),
        amount: parseFloat(row.amount || row.tax_amount || 0)
      })).filter(row => row.type || row.percentage || row.amount);
    }

    const rows = {};
    for (const [key, value] of Object.entries(extractedData || {})) {
      if (key.includes('tax_breakdown.') || key.includes('tax_breakdowns.')) {
        const parts = key.split('.');
        const rowIdx = parts.length >= 2 ? parts[parts.length - 2] : '0';
        const fieldName = parts[parts.length - 1]; // type, percentage, amount

        if (!rows[rowIdx]) rows[rowIdx] = {};
        rows[rowIdx][fieldName] = value;
      }
    }
    return Object.values(rows).map(row => ({
      type: row.type || '',
      percentage: parseFloat(row.percentage || 0),
      amount: parseFloat(row.amount || 0)
    })).filter(row => row.type || row.percentage || row.amount);
  };

  const getExtractedTaxPercentage = () => {
    let extTaxPercentage = parseFloat(extractVal([
      'tax_percentage',
      'tax_percent',
      'gst_rate',
      'financials.tax_percentage',
      'financials.tax_percent',
      'financials.gst_rate'
    ]) || 0);

    if (extTaxPercentage === 0) {
      const taxBreakdown = parseExtractedTaxBreakdown();
      if (taxBreakdown.length > 0) {
        extTaxPercentage = taxBreakdown.reduce((sum, item) => sum + (item.percentage || 0), 0);
      }
    }

    if (extTaxPercentage === 0) {
      const lines = parseAllLineItems();
      if (lines.length > 0) {
        const firstLine = lines[0];
        const igst = parseFloat(firstLine.igst_pct || firstLine.igst_percent || firstLine.igst_percentage || firstLine.igst_rate || 0);
        const cgst = parseFloat(firstLine.cgst_pct || firstLine.cgst_percent || firstLine.cgst_percentage || firstLine.cgst_rate || 0);
        const sgst = parseFloat(firstLine.sgst_pct || firstLine.sgst_percent || firstLine.sgst_percentage || firstLine.sgst_rate || 0);
        if (igst > 0) {
          extTaxPercentage = igst;
        } else if (cgst > 0 || sgst > 0) {
          extTaxPercentage = cgst + sgst;
        }
      }
    }

    if (extTaxPercentage === 0) {
      const financials = parseAllFinancials();
      const totalCgst = parseFloat(financials.total_cgst || financials.cgst_amount || 0);
      const totalSgst = parseFloat(financials.total_sgst || financials.sgst_amount || 0);
      const totalIgst = parseFloat(financials.total_igst || financials.igst_amount || 0);
      const totalTaxable = parseFloat(financials.total_taxable_value || financials.taxable_value || financials.total_taxable_amount || 0);
      const totalTax = totalCgst + totalSgst + totalIgst;
      if (totalTax > 0 && totalTaxable > 0) {
        extTaxPercentage = Math.round((totalTax / totalTaxable) * 100);
      }
    }

    return extTaxPercentage;
  };

  // Auto-match extracted tax percentage to the correct SAP TaxCode using breakdown tags
  const getBestTaxCodeMatch = (fetchedTaxCodes, rate, isIgst, isCgstSgst) => {
    if (!fetchedTaxCodes || fetchedTaxCodes.length === 0) return '';

    const numericRate = parseFloat(rate || 0);
    const roundedRate = Math.round(numericRate);

    // 1. Try to find the exact preferred Chennai tax code if applicable
    if (roundedRate === 12 || roundedRate === 18 || roundedRate === 28) {
      if (isIgst) {
        const preferred = fetchedTaxCodes.find(tc => (tc.Code || '').toUpperCase() === `CHIGST${roundedRate}`);
        if (preferred) return preferred.Code;
      } else if (isCgstSgst) {
        const preferred = fetchedTaxCodes.find(tc => (tc.Code || '').toUpperCase() === `CHCGST${roundedRate}`);
        if (preferred) return preferred.Code;
      }
    }

    // Filter by exact rate match
    const matchingRates = fetchedTaxCodes.filter(tc => parseFloat(tc.Rate || 0) === numericRate);
    if (matchingRates.length === 0) return '';

    // If we have multiple matching rate codes, disambiguate using IGST vs CGST/SGST tags
    if (matchingRates.length > 1) {
      if (isIgst) {
        const chigstMatch = matchingRates.find(tc => (tc.Code || '').toUpperCase().includes(`CHIGST`));
        if (chigstMatch) return chigstMatch.Code;

        const igstMatch = matchingRates.find(tc =>
          (tc.Code || '').toUpperCase().includes('IGST') ||
          (tc.Name || '').toUpperCase().includes('IGST')
        );
        if (igstMatch) return igstMatch.Code;
      }
      if (isCgstSgst) {
        const chcgstMatch = matchingRates.find(tc => (tc.Code || '').toUpperCase().includes(`CHCGST`));
        if (chcgstMatch) return chcgstMatch.Code;

        const cgstSgstMatch = matchingRates.find(tc => {
          const code = (tc.Code || '').toUpperCase();
          const name = (tc.Name || '').toUpperCase();
          return (code.includes('GST') || code.includes('CGST') || code.includes('SGST') ||
            name.includes('GST') || name.includes('CGST') || name.includes('SGST')) &&
            !code.includes('IGST') && !name.includes('IGST');
        });
        if (cgstSgstMatch) return cgstSgstMatch.Code;
      }
    }

    // Fallback to first matching rate code
    return matchingRates[0].Code;
  };

  const fetchSapOrderDetails = async (docNum) => {
    setLoading(true);
    setError(null);
    try {
      const res = await APIbridge.getSapSalesOrder(docNum);
      if (res.ok) {
        setSapOrderDetails(res.order);
      } else {
        setError(res.message || `Failed to fetch Sales Quotation details for DocNum ${docNum} from SAP.`);
      }
    } catch (err) {
      setError(err.message || "Failed to load quotation details from SAP Service Layer.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setDraftResult(null);
      setCreating(false);
      setSapOrderDetails(null);

      const parsedItems = parseExtractedItems();

      // Initialize date states
      const defaultDate = formatDateToSap(extInvoiceDate) || new Date().toISOString().split('T')[0];
      const defaultDueDate = formatDateToSap(extDueDate) || formatDateToSap(extInvoiceDate) || new Date().toISOString().split('T')[0];
      setDocDate(defaultDate);
      setDocDueDate(defaultDueDate);

      if (isCompleted) {

        fetchSapOrderDetails(linkedSapDocEntry || linkedSapDocNum);
      } else {
        if (!extCustomerName) {
          setLoading(false);
          setError("Customer Name is missing from the extracted data. Cannot perform matching.");
        } else {
          performMatching(extCustomerName, parsedItems);
        }
      }
    }
  }, [isOpen]);

  const performMatching = async (custName, parsedItems) => {
    setLoading(true);
    setError(null);
    try {
      // 1. Fetch SAP Tax Codes
      let fetchedTaxCodes = [];
      try {
        const taxRes = await APIbridge.getSapTaxCodes();
        if (taxRes.ok) {
          fetchedTaxCodes = taxRes.tax_codes || [];
          setTaxCodes(fetchedTaxCodes);
        }
      } catch (err) {
        console.error("Failed to fetch SAP tax codes:", err);
      }

      // 2. Match Customer
      const custRes = await APIbridge.matchSapCustomer(custName, extGstin);
      if (!custRes.ok) throw new Error(custRes.message);

      const cMatch = custRes.match;
      setCustomerMatch(cMatch);
      const matchedCardCode = cMatch ? cMatch.CardCode : '';
      setSelectedCardCode(matchedCardCode);

      // 3. Resolve GST Tax Decision
      let bestTaxCode = '';
      let resolvedTxType = 'INTRASTATE';

      const taxBreakdown = parseExtractedTaxBreakdown();
      let extTaxPercentage = getExtractedTaxPercentage();

      if (matchedCardCode) {
        try {
          const decisionRes = await APIbridge.resolveSapTaxDecision(
            matchedCardCode,
            extVendorAddress,
            extTaxPercentage,
            extIsSez
          );
          if (decisionRes.ok) {
            bestTaxCode = decisionRes.tax_code || '';
            resolvedTxType = decisionRes.transaction_type || 'INTRASTATE';
            setTransactionType(resolvedTxType);
          }
        } catch (err) {
          console.error("Failed to resolve GST tax decision:", err);
        }
      }

      if (!bestTaxCode) {
        const lines = parseAllLineItems();
        const hasIgst = taxBreakdown.some(t => t.type === 'IGST') || lines.some(l => parseFloat(l.igst_pct || l.igst_percent || l.igst_rate || 0) > 0);
        const hasCgstSgst = taxBreakdown.some(t => t.type === 'CGST' || t.type === 'SGST / UTGST') || lines.some(l => parseFloat(l.cgst_pct || l.cgst_percent || 0) > 0 || parseFloat(l.sgst_pct || l.sgst_percent || 0) > 0);
        bestTaxCode = getBestTaxCodeMatch(fetchedTaxCodes, extTaxPercentage, hasIgst, hasCgstSgst);
      }

      // 4. Match Items (Bypassed SAP Item lookup - always using P01900)
      if (parsedItems.length > 0) {
        const mappedItems = parsedItems.map(item => ({
          extracted: item,
          sapMatch: { ItemCode: 'P01900', ItemName: 'Imported Item' },
          selectedItemCode: 'P01900',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          selectedTaxCode: bestTaxCode,
          warehouseCode: resolvedWarehouseCode
        }));
        setItemsMatch(mappedItems);
        setLineItems(mappedItems);
      } else {
        setItemsMatch([]);
        setLineItems([]);
      }

    } catch (err) {
      setError(err.message || "Failed to communicate with SAP Service Layer.");
    } finally {
      setLoading(false);
    }
  };

  // Reactive effect when user manually edits/overrides CardCode input
  useEffect(() => {
    const handleCustomerChangeDecision = async () => {
      if (!selectedCardCode || loading) return;
      try {
        const taxBreakdown = parseExtractedTaxBreakdown();
        let extTaxPercentage = getExtractedTaxPercentage();

        const decisionRes = await APIbridge.resolveSapTaxDecision(
          selectedCardCode,
          extVendorAddress,
          extTaxPercentage,
          extIsSez
        );
        if (decisionRes.ok) {
          const resolvedTxType = decisionRes.transaction_type || 'INTRASTATE';
          setTransactionType(resolvedTxType);
          if (decisionRes.tax_code) {
            setLineItems(prev => prev.map(item => ({
              ...item,
              selectedTaxCode: decisionRes.tax_code
            })));
          }
        }
      } catch (err) {
        console.error("Failed to re-evaluate GST tax decision on customer change:", err);
      }
    };
    handleCustomerChangeDecision();
  }, [selectedCardCode]);

  const handleCreateSalesOrder = async () => {
    if (!selectedCardCode) {
      setError("Please provide a valid SAP CardCode for the customer.");
      return;
    }

    setCreating(true);
    setError(null);

    // Format payload
    const payload = {
      documentId: documentId,
      CardCode: selectedCardCode,
      DocDate: docDate,
      DocDueDate: docDueDate,
      NumAtCard: extInvoiceNumber || "",
      Comments: "Created from Scanify AI Extraction",
      BPL_IDAssignedToInvoice: 1,
      kpManishBranch: resolvedBranch,
      kpManishCustomerName: extCustomerName || '',
      kpManishShippingAddress: extShippingAddress || '',
      U_AVA_TrackingId: extTrackingId || "",
      OpeningRemarks: extRemarks || "",

      DocumentLines: lineItems.map(line => ({
        ItemCode: line.selectedItemCode || "P01900",
        Quantity: parseFloat(line.quantity || 1),
        UnitPrice: parseFloat(line.unitPrice || 0),
        TaxCode: line.selectedTaxCode || "",
        "U_PODescription": line.extracted?.description || "",
        WarehouseCode: line.warehouseCode || resolvedWarehouseCode || ""
      }))
    };

    if (payload.DocumentLines.length === 0) {
      setError("Please map at least one valid ItemCode before generating the Sales Quotation.");
      setCreating(false);
      return;
    }

    try {
      const res = await APIbridge.createSapSalesOrder(JSON.stringify(payload));
      if (res.ok) {
        // Link SAP Order to the Document in Frappe database
        await APIbridge.linkSapOrderToDocument(documentId, res.doc_num, res.doc_entry);
        setDraftResult(res);
      } else {
        const errMessage = res.message || '';
        const isInterstateErr = errMessage.includes('interstate transactions') || errMessage.includes('choose IGST');
        const isIntrastateErr = errMessage.includes('intrastate transactions') || errMessage.includes('choose CGST') || errMessage.includes('choose SGST');

        if (isInterstateErr || isIntrastateErr) {
          let healedAny = false;
          const updatedItems = lineItems.map(item => {
            const currentCode = item.selectedTaxCode;
            if (!currentCode) return item;

            const currentTax = taxCodes.find(tc => tc.Code === currentCode);
            if (!currentTax) return item;

            const currentRate = parseFloat(currentTax.Rate || 0);

            let alternative = null;
            const roundedRate = Math.round(currentRate);
            if (isInterstateErr) {
              // Switch to IGST - prefer CHIGST
              if (roundedRate === 12 || roundedRate === 18 || roundedRate === 28) {
                alternative = taxCodes.find(tc => (tc.Code || '').toUpperCase() === `CHIGST${roundedRate}`);
              }
              if (!alternative) {
                alternative = taxCodes.find(tc =>
                  parseFloat(tc.Rate || 0) === currentRate &&
                  ((tc.Code || '').toUpperCase().includes('IGST') || (tc.Name || '').toUpperCase().includes('IGST'))
                );
              }
            } else {
              // Switch to CGST/SGST (GST) - prefer CHCGST
              if (roundedRate === 12 || roundedRate === 18 || roundedRate === 28) {
                alternative = taxCodes.find(tc => (tc.Code || '').toUpperCase() === `CHCGST${roundedRate}`);
              }
              if (!alternative) {
                alternative = taxCodes.find(tc =>
                  parseFloat(tc.Rate || 0) === currentRate &&
                  ((tc.Code || '').toUpperCase().includes('GST') || (tc.Name || '').toUpperCase().includes('GST') ||
                    (tc.Code || '').toUpperCase().includes('CGST') || (tc.Name || '').toUpperCase().includes('CGST')) &&
                  !(tc.Code || '').toUpperCase().includes('IGST') && !(tc.Name || '').toUpperCase().includes('IGST')
                );
              }
            }

            if (alternative && alternative.Code !== currentCode) {
              healedAny = true;
              return { ...item, selectedTaxCode: alternative.Code };
            }
            return item;
          });

          if (healedAny) {
            setLineItems(updatedItems);
            setError(isInterstateErr
              ? "Interstate transaction detected! We have automatically updated your line item tax codes to IGST. Please review and click 'Confirm & Create Sales Quotation' again."
              : "Intrastate transaction detected! We have automatically updated your line item tax codes to CGST/SGST. Please review and click 'Confirm & Create Sales Quotation' again."
            );
            setCreating(false);
            return;
          }
        }
        setError(res.message);
      }
    } catch (err) {
      setError(err.message || "Failed to create Sales Quotation in SAP.");
    } finally {
      setCreating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={draftResult ? (onSuccess || onClose) : undefined} />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden text-slate-700"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-white z-10 flex-shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
              <ShoppingCart size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">
                {isPurchaseOrder ? 'SAP Sales Quotation from PO' : 'SAP Sales Quotation'}
              </h2>
              <p className="text-xs font-semibold text-slate-500">Cross-referencing and preparing Sales Quotation via Service Layer</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-xl transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <div className="w-12 h-12 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                {isCompleted ? 'Fetching SAP Quotation Details...' : 'Matching Entities in SAP...'}
              </p>
            </div>
          ) : isCompleted ? (
            // Completed Order Handling
            error ? (
              <div className="flex flex-col items-center justify-center py-16 space-y-6 text-center">
                <div className="w-20 h-20 bg-rose-100 text-rose-500 rounded-full flex items-center justify-center shadow-inner animate-bounce">
                  <AlertCircle size={40} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-800 mb-2">Failed to Load SAP Quotation</h3>
                  <p className="text-sm font-semibold text-rose-600 max-w-md mx-auto">
                    {error}
                  </p>
                </div>
                <div className="flex gap-4">
                  <button
                    onClick={() => fetchSapOrderDetails(linkedSapDocEntry || linkedSapDocNum)}
                    className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest bg-indigo-600 hover:bg-indigo-700 text-white shadow-md active:scale-95 transition-all"
                  >
                    Retry Loading
                  </button>
                  <button
                    onClick={onClose}
                    className="px-6 py-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-slate-50 hover:shadow-md transition-all active:scale-95"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : sapOrderDetails ? (
              // Read-Only Linked Order Details Screen
              <div className="space-y-6">
                <div className="bg-emerald-50 border border-emerald-100 p-5 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center animate-pulse">
                      <FileCheck size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-emerald-800 uppercase tracking-wide">Linked with SAP Sales Quotation</h3>
                      <p className="text-xs font-semibold text-emerald-600">This document has been synchronized and successfully posted to SAP Business One.</p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="bg-white px-4 py-2 rounded-xl border border-emerald-100 text-center shadow-sm">
                      <p className="text-[9px] font-black text-slate-400 uppercase">DocNum</p>
                      <p className="text-sm font-black text-emerald-600">{sapOrderDetails.DocNum}</p>
                    </div>
                    <div className="bg-white px-4 py-2 rounded-xl border border-emerald-100 text-center shadow-sm">
                      <p className="text-[9px] font-black text-slate-400 uppercase">DocEntry</p>
                      <p className="text-sm font-black text-emerald-600">{sapOrderDetails.DocEntry}</p>
                    </div>
                  </div>
                </div>

                {/* Order Metadata */}
                <div className="grid grid-cols-3 gap-6">
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 border-b pb-1.5">BP Details</h4>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase">Customer Code</p>
                      <p className="text-xs font-bold text-slate-800">{sapOrderDetails.CardCode}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase">Customer Name</p>
                      <p className="text-xs font-bold text-slate-800">{sapOrderDetails.CardName}</p>
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 border-b pb-1.5">Dates & References</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase">Posting Date</p>
                        <p className="text-xs font-bold text-slate-800">{sapOrderDetails.DocDate}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase">Due Date</p>
                        <p className="text-xs font-bold text-slate-800">{sapOrderDetails.DocDueDate}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase">Ref. / PO Number</p>
                      <p className="text-xs font-bold text-slate-800">{sapOrderDetails.NumAtCard || <span className="text-slate-300">—</span>}</p>
                    </div>
                  </div>

                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 border-b pb-1.5">Financials & Status</h4>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase">Document Total</p>
                      <p className="text-lg font-black text-indigo-600 flex items-center gap-1">
                        <IndianRupee size={14} />
                        {parseFloat(sapOrderDetails.DocTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase">Status</p>
                      <span className="px-2 py-0.5 bg-indigo-50 border border-indigo-100 rounded text-[9px] font-black text-indigo-600 uppercase tracking-widest">
                        {sapOrderDetails.DocumentStatus === 'bost_Open' ? 'Open' : sapOrderDetails.DocumentStatus === 'bost_Close' ? 'Closed' : sapOrderDetails.DocumentStatus || 'Open'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Items Table */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 bg-slate-50">
                    <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-600 flex items-center gap-2">
                      <FileCheck size={14} className="text-indigo-500" /> Linked Quotation Lines ({(sapOrderDetails.DocumentLines || []).length})
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[1000px]">
                      <thead>
                        <tr className="bg-white border-b border-slate-100">
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 w-[5%]">#</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 w-[10%]">Item Code</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 w-[25%]">Description</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 w-[12%]">Warehouse</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 w-[10%]">Tax Code</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 w-[18%]">PO Description</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 text-right w-[6%]">Qty</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 text-right w-[10%]">Unit Price</th>
                          <th className="px-4 py-3 text-[9px] font-black uppercase tracking-widest text-slate-400 text-right w-[12%]">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {(sapOrderDetails.DocumentLines || []).map((line, idx) => (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-3 text-xs font-semibold text-slate-500">#{line.LineNum + 1}</td>
                            <td className="px-4 py-3 text-xs font-bold text-indigo-700">{line.ItemCode}</td>
                            <td className="px-4 py-3 text-xs font-semibold text-slate-800">{line.ItemDescription || '—'}</td>
                            <td className="px-4 py-3">
                              {line.WarehouseCode ? (
                                <span className="inline-block px-1.5 py-0.5 bg-blue-50 border border-blue-100 text-blue-700 text-[10px] font-bold rounded">
                                  {line.WarehouseCode}
                                </span>
                              ) : (
                                <span className="text-slate-300 text-xs">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {line.TaxCode ? (
                                <span className="inline-block px-1.5 py-0.5 bg-teal-50 border border-teal-100 text-teal-700 text-[10px] font-bold rounded">
                                  {line.TaxCode}
                                </span>
                              ) : (
                                <span className="text-slate-300 text-xs">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-slate-600 truncate max-w-[200px]" title={line.U_PODescription || ''}>
                              {line.U_PODescription || <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-4 py-3 text-right text-xs font-bold text-slate-800">{parseFloat(line.Quantity).toLocaleString('en-IN')}</td>
                            <td className="px-4 py-3 text-right text-xs font-semibold text-slate-800">₹{parseFloat(line.Price).toFixed(2)}</td>
                            <td className="px-4 py-3 text-right text-xs font-black text-indigo-600">₹{parseFloat(line.LineTotal || (line.Quantity * line.Price)).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {sapOrderDetails.Comments && (
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 border-b pb-1.5 mb-2">Quotation Comments</h4>
                    <p className="text-xs font-semibold text-slate-600 italic">"{sapOrderDetails.Comments}"</p>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                  <button
                    onClick={onClose}
                    className="px-8 py-3 rounded-xl text-xs font-black uppercase tracking-widest bg-indigo-600 hover:bg-indigo-700 text-white shadow-md active:scale-95 transition-all"
                  >
                    Close Window
                  </button>
                </div>
              </div>
            ) : null
          ) : draftResult ? (
            // Success Screen
            <div className="flex flex-col items-center justify-center py-16 space-y-6 text-center">
              <div className="w-20 h-20 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center shadow-inner">
                <CheckCircle size={40} />
              </div>
              <div>
                <h3 className="text-2xl font-black text-slate-800 mb-2">Sales Quotation Created</h3>
                <p className="text-sm font-semibold text-slate-500 max-w-md mx-auto">
                  The Sales Quotation has been successfully placed into the SAP Service Layer.
                </p>
              </div>
              <div className="flex gap-4">
                <div className="px-6 py-3 bg-white border border-slate-200 shadow-sm rounded-xl text-center">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">DocEntry</p>
                  <p className="text-xl font-black text-indigo-600">{draftResult.doc_entry}</p>
                </div>
                <div className="px-6 py-3 bg-white border border-slate-200 shadow-sm rounded-xl text-center">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">DocNum</p>
                  <p className="text-xl font-black text-indigo-600">{draftResult.doc_num}</p>
                </div>
              </div>
              <button
                onClick={onSuccess || onClose}
                className="mt-4 px-8 py-3 rounded-xl font-bold uppercase tracking-wide bg-indigo-600 hover:bg-indigo-700 text-white shadow-md active:scale-95 transition-all"
              >
                Close Window
              </button>
            </div>
          ) : (
            <div className="space-y-6">

              {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 shadow-sm">
                  <AlertCircle className="text-red-600 flex-shrink-0 mt-0.5 animate-pulse" size={18} />
                  <div>
                    <p className="text-xs font-bold text-red-900">Validation Error</p>
                    <p className="text-[12px] text-red-700 font-medium leading-relaxed mt-0.5">{error}</p>
                  </div>
                </div>
              )}

              {/* Customer Match Section */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <Database size={14} className="text-indigo-600" /> Customer Mapping
                  </h3>
                  <div className="flex items-center gap-2">
                    {transactionType && (
                      <span className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded border ${transactionType === 'INTERSTATE' ? 'bg-purple-100 text-purple-800 border-purple-300' : 'bg-teal-100 text-teal-800 border-teal-300'}`}>
                        {transactionType}
                      </span>
                    )}
                    {customerMatch ? (
                      <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider rounded border border-emerald-300">Match Found</span>
                    ) : (
                      <span className="px-2.5 py-1 bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider rounded border border-amber-300">No Direct Match</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6">
                  {/* Extracted */}
                  <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/60 flex flex-col gap-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Extracted Data</p>
                    <p className="text-sm font-bold text-slate-900">{extCustomerName}</p>
                    {extGstin && <p className="text-xs font-semibold text-slate-600">GSTIN: {extGstin}</p>}
                  </div>
                  {/* SAP Mapping */}
                  <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/60 relative group">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex justify-between">
                      <span>SAP Target (CardCode)</span>
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        className="flex-1 text-sm font-bold text-slate-950 bg-white border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-all"
                        value={selectedCardCode}
                        onChange={(e) => setSelectedCardCode(e.target.value)}
                        placeholder="e.g. C03591"
                      />
                      {customerMatch && (
                        <div className="flex-1 truncate bg-white px-2.5 py-1 border border-slate-100 rounded-md">
                          <p className="text-xs font-bold text-slate-800 truncate">{customerMatch.CardName}</p>
                          <p className="text-[10px] font-medium text-slate-500">{customerMatch.CardType}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Dates Section */}
                <div className="grid grid-cols-2 gap-6 mt-4 border-t border-slate-100 pt-4">
                  {/* Posting Date */}
                  <div className="p-4 bg-slate-50/30 rounded-xl border border-slate-200/50 flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Posting Date (DocDate)</label>
                    <input
                      type="date"
                      className="text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-all"
                      value={docDate}
                      onChange={(e) => setDocDate(e.target.value)}
                    />
                  </div>
                  {/* Due Date */}
                  <div className="p-4 bg-slate-50/30 rounded-xl border border-slate-200/50 flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Due Date (DocDueDate)</label>
                    <input
                      type="date"
                      className="text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-all"
                      value={docDueDate}
                      onChange={(e) => setDocDueDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>


              {/* Items Match Section */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <FileCheck size={14} className="text-indigo-600" /> Line Item Mapping ({lineItems.length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-slate-200">
                        <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 w-[28%]">Extracted Item</th>
                        <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 w-[28%]">SAP ItemCode</th>
                        <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 w-[22%]">Tax Code</th>
                        <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right w-[10%]">Extracted Qty</th>
                        <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right w-[12%]">Unit Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {lineItems.map((line, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3">
                            <p className="text-xs font-bold text-slate-900">{line.extracted.description}</p>
                            {line.extracted.productCode && <p className="text-[10px] text-slate-500 font-semibold mt-0.5">Code: {line.extracted.productCode}</p>}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-1">
                              <input
                                type="text"
                                className={`w-full text-xs font-bold bg-white border rounded-lg px-2.5 py-1.5 outline-none transition-all ${!line.selectedItemCode ? 'border-amber-300 bg-amber-50/40 text-amber-900 focus:border-amber-500' : 'border-slate-300 text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10'}`}
                                value={line.selectedItemCode}
                                onChange={(e) => {
                                  const newItems = [...lineItems];
                                  newItems[idx].selectedItemCode = e.target.value;
                                  setLineItems(newItems);
                                }}
                                placeholder="Missing ItemCode..."
                              />
                              {line.sapMatch && (
                                <p className="text-[10px] font-semibold text-slate-500 truncate max-w-[200px] px-1" title={line.sapMatch.ItemName}>
                                  {line.sapMatch.ItemName}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              className="w-full text-xs font-bold bg-white border border-slate-300 text-slate-900 rounded-lg px-2 py-1.5 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10 transition-all"
                              value={line.selectedTaxCode || ''}
                              onChange={(e) => {
                                const newItems = [...lineItems];
                                newItems[idx].selectedTaxCode = e.target.value;
                                setLineItems(newItems);
                              }}
                            >
                              <option value="">No Tax Code</option>
                              {taxCodes.map((tc) => (
                                <option key={tc.Code} value={tc.Code}>
                                  {tc.Code} ({tc.Rate}%) - {tc.Name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <input
                              type="number"
                              className="w-20 text-xs font-bold bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-right outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10 transition-all text-slate-900"
                              value={line.quantity}
                              onChange={(e) => {
                                const newItems = [...lineItems];
                                newItems[idx].quantity = e.target.value;
                                setLineItems(newItems);
                              }}
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <IndianRupee size={10} className="text-slate-400" />
                              <input
                                type="number"
                                step="0.01"
                                className="w-24 text-xs font-bold bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-right outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/10 transition-all text-slate-900"
                                value={line.unitPrice}
                                onChange={(e) => {
                                  const newItems = [...lineItems];
                                  newItems[idx].unitPrice = e.target.value;
                                  setLineItems(newItems);
                                }}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                      {lineItems.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400 font-semibold italic">
                            No line items extracted.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex justify-between items-center pt-4 border-t border-slate-200">
                <div>
                  {!isMatched && (
                    <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5 bg-amber-50 border border-amber-200/80 rounded-xl px-4 py-2.5 shadow-sm">
                      <AlertCircle size={15} className="text-amber-700" />
                      Please map both the Customer CardCode and all Line Item Codes to enable quotation creation.
                    </p>
                  )}
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={onClose}
                    className="px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreateSalesOrder}
                    disabled={creating || !isMatched}
                    className={`flex items-center gap-2 px-8 py-2.5 text-xs font-bold uppercase tracking-wider rounded-xl transition-all ${creating || !isMatched
                      ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md hover:shadow-lg active:scale-[0.98]'
                      }`}
                  >
                    {creating ? <RefreshCw size={14} className="animate-spin" /> : <Database size={14} />}
                    {creating ? 'Creating Sales Quotation...' : 'Confirm & Create Sales Quotation'}
                  </button>
                </div>
              </div>

            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
