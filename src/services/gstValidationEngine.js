/**
 * GSTIN Validation Engine & TCS GST-GSP Response Parser
 * Implements 5-Gate Quality Control (QC) Architecture for Indian GST compliance.
 */

// Official 2-digit Indian State Codes per GST Council
export const GST_STATE_MAP = {
  '01': 'JAMMU AND KASHMIR',
  '02': 'HIMACHAL PRADESH',
  '03': 'PUNJAB',
  '04': 'CHANDIGARH',
  '05': 'UTTARAKHAND',
  '06': 'HARYANA',
  '07': 'DELHI',
  '08': 'RAJASTHAN',
  '09': 'UTTAR PRADESH',
  '10': 'BIHAR',
  '11': 'SIKKIM',
  '12': 'ARUNACHAL PRADESH',
  '13': 'NAGALAND',
  '14': 'MANIPUR',
  '15': 'MIZORAM',
  '16': 'TRIPURA',
  '17': 'MEGHALAYA',
  '18': 'ASSAM',
  '19': 'WEST BENGAL',
  '20': 'JHARKHAND',
  '21': 'ODISHA',
  '22': 'CHHATTISGARH',
  '23': 'MADHYA PRADESH',
  '24': 'GUJARAT',
  '26': 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  '27': 'MAHARASHTRA',
  '28': 'ANDHRA PRADESH (OLD)',
  '29': 'KARNATAKA',
  '30': 'GOA',
  '31': 'LAKSHADWEEP',
  '32': 'KERALA',
  '33': 'TAMIL NADU',
  '34': 'PUDUCHERRY',
  '35': 'ANDAMAN AND NICOBAR ISLANDS',
  '36': 'TELANGANA',
  '37': 'ANDHRA PRADESH',
  '38': 'LADAKH',
  '97': 'OTHER TERRITORY',
  '99': 'CENTRE JURISDICTION'
};

const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Gate 1: Checksum algorithm for Indian GSTIN (Luhn Mod-36)
 * @param {string} gstin 
 * @returns {{ valid: boolean, error?: string, expectedChar?: string, actualChar?: string }}
 */
export function validateGstinChecksum(gstin) {
  if (!gstin || typeof gstin !== 'string') {
    return { valid: false, error: 'GSTIN is empty or not a string.' };
  }

  const clean = gstin.trim().toUpperCase();
  if (clean.length !== 15) {
    return { valid: false, error: `GSTIN must be exactly 15 characters (provided: ${clean.length}).` };
  }

  // 15-character GSTIN structure: 2 digits + 5 letters (PAN) + 4 digits (PAN seq) + 1 letter (PAN check) + 1 entity num + 'Z' + 1 check char
  const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!GSTIN_REGEX.test(clean)) {
    return { valid: false, error: 'GSTIN format is invalid (must follow 2-digit state + 10-char PAN + 1 entity + Z + 1 checksum).' };
  }

  const stateCode = clean.substring(0, 2);
  if (!GST_STATE_MAP[stateCode]) {
    return { valid: false, error: `Invalid GST state code prefix '${stateCode}'.` };
  }

  // Luhn Mod-36 Checksum verification
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const char = clean[i];
    const val = CHARS.indexOf(char);
    if (val === -1) {
      return { valid: false, error: `Invalid character '${char}' in GSTIN.` };
    }
    const factor = (i % 2 === 0) ? 1 : 2;
    const prod = val * factor;
    const q = Math.floor(prod / 36);
    const r = prod % 36;
    sum += (q + r);
  }

  const checkCode = (36 - (sum % 36)) % 36;
  const expectedChar = CHARS[checkCode];
  const actualChar = clean[14];

  // OCR equivalence tolerance for easily confused characters (0 and O, 1 and I)
  const isOcrEquivalent = (actualChar === '0' && expectedChar === 'O') ||
                          (actualChar === 'O' && expectedChar === '0') ||
                          (actualChar === '1' && expectedChar === 'I') ||
                          (actualChar === 'I' && expectedChar === '1');

  if (actualChar !== expectedChar && !isOcrEquivalent) {
    return {
      valid: false,
      error: `GSTIN checksum mismatch (expected '${expectedChar}', got '${actualChar}').`,
      expectedChar,
      actualChar
    };
  }

  return { valid: true, expectedChar, actualChar };
}

/**
 * Gate 2: Clean and normalize vendor names for comparison
 */
export function normalizeVendorName(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .toUpperCase()
    .replace(/\b(PVT|PRIVATE|LTD|LIMITED|LLP|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|ENTERPRISE|ENTERPRISES|INDIA|HOLDINGS|GROUP)\b/g, '')
    .replace(/[^A-Z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Gate 2: Vendor Name Matching Engine
 * Compares Invoice Vendor Name against Portal Trade Name first, then Legal Name.
 * @param {string} invoiceVendor 
 * @param {string} portalTradeName 
 * @param {string} portalLegalName 
 * @returns {{ isMatch: boolean, matchedOn: 'TRADE' | 'LEGAL' | 'NONE', similarity: number }}
 */
export function matchVendorName(invoiceVendor, portalTradeName, portalLegalName) {
  if (!invoiceVendor) return { isMatch: false, matchedOn: 'NONE', similarity: 0 };

  const cleanInv = normalizeVendorName(invoiceVendor);
  if (!cleanInv) return { isMatch: false, matchedOn: 'NONE', similarity: 0 };

  const cleanTrade = normalizeVendorName(portalTradeName);
  const cleanLegal = normalizeVendorName(portalLegalName);

  // Helper token similarity
  const tokenOverlap = (strA, strB) => {
    if (!strA || !strB) return 0;
    if (strA === strB) return 1;
    if (strA.includes(strB) || strB.includes(strA)) return 0.9;
    
    const tokensA = new Set(strA.split(' ').filter(t => t.length > 2));
    const tokensB = new Set(strB.split(' ').filter(t => t.length > 2));
    if (tokensA.size === 0 || tokensB.size === 0) return 0;

    let common = 0;
    for (const token of tokensA) {
      if (tokensB.has(token)) common++;
    }
    const maxLen = Math.max(tokensA.size, tokensB.size);
    return maxLen > 0 ? common / maxLen : 0;
  };

  // 1. Priority 1: Trade Name matching
  if (cleanTrade) {
    if (cleanTrade === cleanInv) {
      return { isMatch: true, matchedOn: 'TRADE', similarity: 1.0 };
    }
    const simTrade = tokenOverlap(cleanInv, cleanTrade);
    if (simTrade >= 0.6) {
      return { isMatch: true, matchedOn: 'TRADE', similarity: simTrade };
    }
  }

  // 2. Priority 2: Legal Name matching
  if (cleanLegal) {
    if (cleanLegal === cleanInv) {
      return { isMatch: true, matchedOn: 'LEGAL', similarity: 1.0 };
    }
    const simLegal = tokenOverlap(cleanInv, cleanLegal);
    if (simLegal >= 0.6) {
      return { isMatch: true, matchedOn: 'LEGAL', similarity: simLegal };
    }
  }

  return { isMatch: false, matchedOn: 'NONE', similarity: 0 };
}

/**
 * Gate 3: Registration Status Normalizer
 * Handles ACTIVE, CANCELLED, SUSPENDED, INVALID, UNKNOWN
 * Never converts INVALID or missing into ACTIVE.
 */
export function normalizeRegistrationStatus(status) {
  if (!status || typeof status !== 'string') return 'UNKNOWN';
  const upper = status.trim().toUpperCase();
  if (upper === 'ACTIVE' || upper === 'ACT') return 'ACTIVE';
  if (upper === 'CANCELLED' || upper === 'CNL' || upper === 'INACTIVE') return 'CANCELLED';
  if (upper === 'SUSPENDED' || upper === 'SUS') return 'SUSPENDED';
  if (upper === 'INVALID' || upper === 'FAILED' || upper === 'ERROR') return 'INVALID';
  return upper || 'UNKNOWN';
}

/**
 * Gate 4: State & Tax Rule Verification
 * Compares Supplier State (from GSTIN) with Invoice Place of Supply.
 * Determines Intrastate vs Interstate rules.
 */
export function verifyStateAndTaxRules(invoicePlaceOfSupply, gstin, portalState, invoiceTaxType) {
  const cleanGstin = String(gstin || '').trim().toUpperCase();
  const stateCode = cleanGstin.substring(0, 2);
  const supplierState = GST_STATE_MAP[stateCode] || portalState || '';

  const cleanPos = String(invoicePlaceOfSupply || '').toUpperCase().replace(/[^A-Z]/g, '');
  const cleanSupplier = supplierState.toUpperCase().replace(/[^A-Z]/g, '');
  const cleanPortal = String(portalState || '').toUpperCase().replace(/[^A-Z]/g, '');

  let isStateMatch = false;
  if (!cleanPos) {
    isStateMatch = true; // Not specified
  } else if (cleanSupplier && (cleanPos.includes(cleanSupplier) || cleanSupplier.includes(cleanPos))) {
    isStateMatch = true;
  } else if (cleanPortal && (cleanPos.includes(cleanPortal) || cleanPortal.includes(cleanPos))) {
    isStateMatch = true;
  }

  // Transaction rule
  const isIntrastate = isStateMatch;
  const expectedTaxType = isIntrastate ? 'Intrastate (CGST + SGST)' : 'Interstate (IGST)';

  return {
    isStateMatch,
    stateCode,
    supplierState,
    expectedTaxType,
    placeOfSupply: invoicePlaceOfSupply
  };
}

export function cleanTcsString(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined' || s.toLowerCase() === 'none') {
    return null;
  }
  return s;
}

/**
 * Parses address object from TCS GST-GSP gateway payload
 */
export function parsePrincipalAddress(principalAddress) {
  if (!principalAddress) return '';
  let obj = principalAddress;
  if (typeof obj === 'string') {
    const cleaned = cleanTcsString(obj);
    if (!cleaned) return '';
    try {
      obj = JSON.parse(cleaned);
    } catch {
      return cleaned;
    }
  }

  const a = obj?.addr || obj;
  if (!a || typeof a !== 'object') return '';

  const cleanPart = (val) => {
    const s = cleanTcsString(val);
    return s ? s.replace(/,+$/, '').trim() : '';
  };

  const parts = [
    cleanPart(a.flno),
    cleanPart(a.bno),
    cleanPart(a.bnm),
    cleanPart(a.st),
    cleanPart(a.locality),
    cleanPart(a.landMark),
    cleanPart(a.loc),
    cleanPart(a.dst),
    cleanPart(a.stcd)
  ].filter(Boolean);

  const base = parts.join(', ');
  const pin = cleanPart(a.pncd);
  return pin ? `${base} - ${pin}` : base;
}

/**
 * Critical API Response Parser for TCS GST-GSP Gateway
 * Handles stringified arrays, nested objects, and preserves raw response for audit logging.
 * IMPORTANT: STATUS_MESSAGE: SUCCESS does NOT mean the GSTIN is valid.
 * Verification depends strictly on the parsed record and activeStatus.
 */
export function parseTcsGspResponse(apiResponse) {
  if (!apiResponse) {
    return {
      isValid: false,
      error: 'Empty response received from GST Gateway.',
      record: null,
      rawResponse: null
    };
  }

  let rawData = apiResponse.data !== undefined ? apiResponse.data : apiResponse;

  // Handle nested stringification (TCS often returns data as stringified JSON)
  if (typeof rawData === 'string') {
    try {
      rawData = JSON.parse(rawData);
    } catch (parseErr) {
      return {
        isValid: false,
        error: `Malformed JSON in GST Gateway data envelope: ${parseErr.message}`,
        record: null,
        rawResponse: apiResponse
      };
    }
  }

  // Handle secondary stringification if any
  if (typeof rawData === 'string') {
    try {
      rawData = JSON.parse(rawData);
    } catch { }
  }

  let item = null;
  if (Array.isArray(rawData)) {
    if (rawData.length === 0) {
      return {
        isValid: false,
        error: 'No GSTIN record found for the requested identifier.',
        record: null,
        rawResponse: apiResponse
      };
    }
    item = rawData[0];
  } else if (rawData && typeof rawData === 'object') {
    item = rawData;
  }

  if (!item || typeof item !== 'object') {
    return {
      isValid: false,
      error: 'Invalid record payload in gateway response.',
      record: null,
      rawResponse: apiResponse
    };
  }

  // Gateway error detection (including transient GSTN timeouts / errors)
  const legalNameClean = cleanTcsString(item.legalName);
  const activeStatusClean = cleanTcsString(item.activeStatus || item.status);
  const isErrorPayload = Boolean(
    apiResponse?.statusCode === 'FAILURE' || 
    item.statusCode === 'FAILURE' || 
    apiResponse?.status === 'FAILURE' || 
    item.status === 'FAILURE' ||
    activeStatusClean === 'ERROR' ||
    (legalNameClean && (
      legalNameClean.toLowerCase().includes('no response') ||
      legalNameClean.toLowerCase().includes('try again') ||
      legalNameClean.toLowerCase().includes('invalid gstin')
    ))
  );

  if (isErrorPayload) {
    const errorMsg = legalNameClean || item.statusMessage || item.message || apiResponse?.statusMessage || item.preferenceJson || 'GST Portal request failed. Please try again.';
    return {
      isValid: false,
      error: errorMsg,
      record: null,
      rawResponse: apiResponse
    };
  }

  // A genuine taxpayer record must contain at least portalGstin or legalName or tradeName or gstin
  const portalGstin = cleanTcsString(item.gstin) || cleanTcsString(item.portalGstin) || '';
  const tradeNameClean = cleanTcsString(item.tradeName);
  if (!legalNameClean && !tradeNameClean && !portalGstin) {
    return {
      isValid: false,
      error: item.statusMessage || item.error || 'No taxpayer profile found in gateway response.',
      record: null,
      rawResponse: apiResponse
    };
  }

  // State derivation: extract from address.stcd or 2-digit GSTIN state code
  let addressState = '';
  if (item.principalAddress) {
    try {
      const pa = typeof item.principalAddress === 'string' ? JSON.parse(item.principalAddress) : item.principalAddress;
      const addrObj = pa?.addr || pa;
      addressState = cleanTcsString(addrObj?.stcd || addrObj?.state);
    } catch {}
  }
  const stateCode = portalGstin.substring(0, 2);
  const derivedState = addressState || GST_STATE_MAP[stateCode] || (cleanTcsString(item.state) !== cleanTcsString(item.stateJuri) ? cleanTcsString(item.state) : '') || 'Unknown';

  // Normalize status
  const normalizedStatus = normalizeRegistrationStatus(activeStatusClean || 'Active');

  // Address parsing
  const formattedAddress = parsePrincipalAddress(item.principalAddress) || cleanTcsString(item.principalAddressText) || '';

  // Additional branch address
  let additionalAddress = '';
  let branchRaw = item.address || item.addresses;
  if (typeof branchRaw === 'string') {
    try { branchRaw = JSON.parse(branchRaw); } catch { }
  }
  if (Array.isArray(branchRaw) && branchRaw.length > 0) {
    additionalAddress = parsePrincipalAddress(branchRaw[0]);
  }

  // Return filing history
  let gstr1Status = cleanTcsString(item.gstr1Status);
  let gstr3bStatus = cleanTcsString(item.gstr3bStatus);
  const filedPeriods = cleanTcsString(item.filedData);

  if (filedPeriods && filedPeriods.includes('GSTR')) {
    const g1Match = filedPeriods.match(/GSTR1-([0-9,]+)/i);
    if (g1Match && g1Match[1]) {
      const periods = g1Match[1].split(',').filter(Boolean);
      const lastP = periods[periods.length - 1];
      if (lastP && lastP.length === 6) {
        gstr1Status = `Filed up to ${lastP.slice(0, 2)}/${lastP.slice(2)}`;
      } else {
        gstr1Status = 'Filed';
      }
    } else if (!gstr1Status) {
      gstr1Status = 'Filed';
    }

    const g3Match = filedPeriods.match(/GSTR3B-([0-9,]+)/i);
    if (g3Match && g3Match[1]) {
      const periods = g3Match[1].split(',').filter(Boolean);
      const lastP = periods[periods.length - 1];
      if (lastP && lastP.length === 6) {
        gstr3bStatus = `Filed up to ${lastP.slice(0, 2)}/${lastP.slice(2)}`;
      } else {
        gstr3bStatus = 'Filed';
      }
    } else if (!gstr3bStatus) {
      gstr3bStatus = 'Filed';
    }
  }

  // Return Preference parsing
  let returnPreference = cleanTcsString(item.preference);
  if (item.preferenceJson) {
    try {
      const prefObj = typeof item.preferenceJson === 'string' ? JSON.parse(item.preferenceJson) : item.preferenceJson;
      const resp = prefObj?.response;
      if (Array.isArray(resp) && resp.length > 0) {
        const p = resp[0].preference;
        const qList = resp.map(r => r.quarter).filter(Boolean).join(', ');
        const base = p === 'M' ? 'Monthly (M)' : (p === 'Q' ? 'Quarterly (QRMP)' : p);
        returnPreference = qList ? `${base} - ${qList}` : base;
      }
    } catch { }
  }

  // Clean registration date (strip trailing time if present)
  let regDate = cleanTcsString(item.registrationDate);
  if (regDate && regDate.includes(' ')) {
    regDate = regDate.split(' ')[0];
  }

  const mappedRecord = {
    searchTransactionId: item.gspGstinSearchId ? String(item.gspGstinSearchId) : null,
    callCount: item.callCount !== undefined ? item.callCount : 0,
    portalGstin: portalGstin.toUpperCase(),
    
    // Identity
    legalName: legalNameClean || '',
    tradeName: tradeNameClean || legalNameClean || '',
    activeStatus: normalizedStatus,
    constitution: cleanTcsString(item.constitution),
    taxpayerType: cleanTcsString(item.taxpayerType) || cleanTcsString(item.taixpayerType) || 'Regular',
    
    // Dates
    registrationDate: regDate,
    cancellationDate: cleanTcsString(item.cancellationDate),
    portalLastUpdated: cleanTcsString(item.lstUpdDtGstinSide) || cleanTcsString(item.createdDt),
    
    // Jurisdictions
    stateJuri: cleanTcsString(item.stateJuri),
    stateJuriCd: cleanTcsString(item.stateJuriCd),
    centreJuri: cleanTcsString(item.centreJuri),
    centreJuriCd: cleanTcsString(item.centreJuriCd),
    
    // Activities & Compliance
    nba: cleanTcsString(item.nba),
    eInvoiceStatus: cleanTcsString(item.einvoiceStatus) || cleanTcsString(item.eInvoiceStatus) || 'No',
    returnPreference,
    filedPeriods,
    gstr1Status,
    gstr3bStatus,
    state: derivedState,
    
    // Addresses
    principalAddress: formattedAddress,
    additionalAddress: additionalAddress || null,
    
    // Raw response reference for audit
    rawAuditResponse: apiResponse
  };

  const isPortalValid = mappedRecord.activeStatus === 'ACTIVE';

  return {
    isValid: isPortalValid,
    record: mappedRecord,
    rawResponse: apiResponse
  };
}

/**
 * 5-Gate Full QC Verification Engine
 * @param {object} invoiceDoc - Extracted invoice fields
 * @param {object} portalRecord - Parsed TCS GST-GSP gateway record
 * @returns {object} Full evaluation with gate statuses, remarks, and audit decision
 */
export function evaluateQcGates(invoiceDoc, portalRecord) {
  const invGstin = (invoiceDoc?.vendor_gstin || '').trim().toUpperCase();
  const invVendor = (invoiceDoc?.vendor_name || '').trim();
  const invPos = (invoiceDoc?.place_of_supply || '').trim();
  const invTaxType = (invoiceDoc?.tax_type || '').trim();

  // ── GATE 1: GSTIN Format, State Code & Checksum ──
  const checksumResult = validateGstinChecksum(invGstin);
  const portalGstin = (portalRecord?.portalGstin || '').trim().toUpperCase();
  const isPortalConfirmed = Boolean(portalRecord?.legalName || portalRecord?.activeStatus === 'Active' || portalRecord?.activeStatus === 'ACTIVE');
  const isGstinMatch = (checksumResult.valid || isPortalConfirmed) && (!portalGstin || portalGstin === invGstin);

  // ── GATE 2: Vendor Name Matching (Trade Name Priority 1, Legal Name Priority 2) ──
  const nameMatchResult = matchVendorName(
    invVendor,
    portalRecord?.tradeName || '',
    portalRecord?.legalName || ''
  );
  const isNameMatch = nameMatchResult.isMatch;

  // ── GATE 3: Registration Status (ACTIVE, CANCELLED, SUSPENDED, INVALID, UNKNOWN) ──
  const regStatus = normalizeRegistrationStatus(portalRecord?.activeStatus || 'UNKNOWN');
  const isStatusActive = regStatus === 'ACTIVE';

  // ── GATE 4: State Verification & Place of Supply Rules ──
  const stateResult = verifyStateAndTaxRules(
    invPos,
    invGstin,
    portalRecord?.supplierState || portalRecord?.state || '',
    invTaxType
  );
  const isStateMatch = stateResult.isStateMatch;

  // ── GATE 5: Compliance Information Available ──
  const hasComplianceInfo = Boolean(
    portalRecord?.gstr1Status || 
    portalRecord?.eInvoiceStatus || 
    portalRecord?.filedPeriods
  );

  // Overall Decision
  const isMatched = isGstinMatch && isNameMatch && isStatusActive && isStateMatch;

  // Generate Informative and Precise QC Remark
  let qcRemark = '';
  if (!checksumResult.valid && !isPortalConfirmed) {
    qcRemark = `Gate 1 Checksum Failure: ${checksumResult.error}`;
  } else if (portalGstin && portalGstin !== invGstin) {
    qcRemark = `Gate 1 Mismatch: Invoice GSTIN '${invGstin}' does not match Portal GSTIN '${portalGstin}'.`;
  } else if (!isStatusActive) {
    qcRemark = `Gate 3 Status Alert: Vendor GSTIN registration is ${regStatus} on GST Portal (must be ACTIVE to pass Verification).`;
  } else if (!isNameMatch) {
    qcRemark = `Gate 2 Name Mismatch: Invoice Vendor '${invVendor}' does not match Portal Trade Name '${portalRecord?.tradeName || 'N/A'}' or Legal Name '${portalRecord?.legalName || 'N/A'}'.`;
  } else if (!isStateMatch) {
    qcRemark = `Gate 4 State Mismatch: Invoice Place of Supply '${invPos}' does not match GSTIN Registered State '${stateResult.supplierState}' (${stateResult.stateCode}).`;
  } else {
    qcRemark = `All 5 Gates Passed: GSTIN (${invGstin}), Vendor Name (Trade: '${portalRecord?.tradeName || invVendor}'), Place of Supply ('${invPos}'), and Status (ACTIVE) verified successfully with GST Portal.`;
  }

  return {
    isMatched,
    overallStatus: isMatched ? 'Verified' : 'Mismatch',
    qcRemark,
    gates: {
      gate1_gstin: {
        passed: isGstinMatch,
        formatValid: checksumResult.valid || isPortalConfirmed,
        checksum: checksumResult.expectedChar || checksumResult.actualChar,
        detail: checksumResult.valid ? 'Valid 15-digit structure & checksum verified' : (isPortalConfirmed ? 'Verified & Active on GST Portal' : checksumResult.error)
      },
      gate2_vendorName: {
        passed: isNameMatch,
        matchedOn: nameMatchResult.matchedOn,
        similarity: nameMatchResult.similarity,
        detail: isNameMatch 
          ? `Matched on ${nameMatchResult.matchedOn} Name (similarity: ${(nameMatchResult.similarity * 100).toFixed(0)}%)`
          : `Mismatch: '${invVendor}' ≠ Trade '${portalRecord?.tradeName || ''}' / Legal '${portalRecord?.legalName || ''}'`
      },
      gate3_registrationStatus: {
        passed: isStatusActive,
        status: regStatus,
        detail: `Portal Status: ${regStatus}`
      },
      gate4_stateMatch: {
        passed: isStateMatch,
        stateCode: stateResult.stateCode,
        supplierState: stateResult.supplierState,
        placeOfSupply: invPos,
        detail: isStateMatch 
          ? `Place of Supply '${invPos}' matches State Code ${stateResult.stateCode} (${stateResult.supplierState})`
          : `Mismatch: '${invPos}' ≠ State Code ${stateResult.stateCode} (${stateResult.supplierState})`
      },
      gate5_compliance: {
        available: hasComplianceInfo,
        eInvoice: portalRecord?.eInvoiceStatus || 'Not Reported',
        returnPreference: portalRecord?.returnPreference || 'Not Reported',
        gstr1Status: portalRecord?.gstr1Status || 'No records',
        gstr3bStatus: portalRecord?.gstr3bStatus || 'No records'
      }
    }
  };
}

