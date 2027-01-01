export const CORE_FIELD_METADATA = {
  // Invoice Header Fields
  invoice_number: {
    tooltip: 'The unique reference number of the invoice (e.g. Invoice #, Bill #).'
  },
  invoice_date: {
    tooltip: 'The billing date of the invoice.'
  },
  total_amount: {
    tooltip: 'The total invoice amount, including taxes and discounts.'
  },

  // ZATCA / Saudi E-Invoicing Fields
  seller_vat_number: {
    tooltip: '15-digit Saudi VAT registration number (starts and ends with 3).'
  },
  vendor_gstin: {
    tooltip: 'Vendor Tax Registration ID (GSTIN for India or 15-digit VAT for Saudi Arabia).'
  },
  buyer_vat_number: {
    tooltip: 'Customer 15-digit VAT registration number (mandatory for B2B Standard Tax Invoices).'
  },
  billing_gstin: {
    tooltip: 'Customer Tax Registration ID (GSTIN for India or 15-digit VAT for Saudi Arabia).'
  },
  vat_rate: {
    tooltip: 'Value Added Tax rate (standard 15% in Saudi Arabia).'
  },
  vat_amount: {
    tooltip: 'Total VAT amount calculated on the taxable base.'
  },
  supply_date: {
    tooltip: 'The actual date of supply / delivery of goods or services.'
  },
  invoice_type: {
    tooltip: 'ZATCA invoice subtype: Standard Tax Invoice (0100000) or Simplified (0200000).'
  },
  uuid: {
    tooltip: '128-bit RFC 4122 Version 4 Unique Identifier required for ZATCA Phase 2 clearance.'
  },
  icv: {
    tooltip: 'Invoice Counter Value (ICV) - sequential positive integer tracking invoice order.'
  },
  pih: {
    tooltip: 'Previous Invoice Hash (Base64 SHA-256) maintaining the cryptographic invoice chain.'
  },
  qr_code: {
    tooltip: 'ZATCA TLV Base64 QR code containing seller name, VAT, timestamp, and totals.'
  },
  building_number: {
    tooltip: 'Mandatory 4-digit Building Number per Saudi National Address standard.'
  },
  postal_code: {
    tooltip: 'Mandatory 5-digit Postal Code per Saudi National Address standard.'
  },

  // Asset Fields
  item_name: {
    tooltip: 'The name or designation of the asset.'
  },
  description: {
    tooltip: 'The description of the asset.'
  },
  original_cost: {
    tooltip: 'The purchase cost of the asset.'
  },
  date_of_purchase: {
    tooltip: 'The date when the asset was purchased.'
  },
  asset_number: {
    tooltip: 'The unique identification number assigned to the asset.'
  },
  region_code: {
    tooltip: 'The code representing the geographic region where the asset is located.'
  },
  dept_code: {
    tooltip: 'The department code responsible for the asset.'
  },
  department_code: {
    tooltip: 'The department code responsible for the asset.'
  },
  asset_code: {
    tooltip: 'The code classifying the specific type of asset.'
  },
  location_zone: {
    tooltip: 'The specific zone or section within the location where the asset is placed.'
  },
  major_category: {
    tooltip: 'The primary classification category of the asset (e.g. Plant & Machinery, Furniture).'
  },
  useful_life_years: {
    tooltip: 'The expected service life of the asset in years.'
  },
  expiry_date: {
    tooltip: 'The date when the asset service life expires.'
  },
  asset_status: {
    tooltip: 'The operational status of the asset.'
  },
  depreciation_remaining_percentage: {
    tooltip: 'The remaining percentage value of the asset after depreciation.'
  }
};
