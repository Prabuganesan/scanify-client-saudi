import { AlertTriangle } from 'lucide-react';
import {
  applyMatchingModeToggle,
  getCurrencyPrecision,
  getCurrencySymbol,
  getErpDisplayName,
  getToleranceType,
  isThresholdEnabled,
  updateErpToleranceConfig,
  validateMatchConfig,
} from './erpMatchingUtils';

const getToleranceFields = (toleranceType, currency) => {
  if (toleranceType === 'fixed') {
    const symbol = getCurrencySymbol(currency).trim();
    const precision = getCurrencyPrecision(currency);
    const currencyStep = precision === 0 ? '1' : (precision === 3 ? '0.001' : '0.01');
    const zeroExample = precision === 0 ? '5' : `5.${'0'.repeat(precision)}`;
    const amtExample = precision === 0 ? '500' : `500.${'0'.repeat(precision)}`;
    return [
      {
        key: 'price_tolerance',
        label: `Unit Price Tolerance (±${symbol})`,
        placeholder: zeroExample,
        step: currencyStep,
        helper: `Allowed fixed unit price difference in ${currency}.`,
      },
      {
        key: 'amount_tolerance',
        label: `Line Total Amount Tolerance (±${symbol})`,
        placeholder: amtExample,
        step: currencyStep,
        helper: `Allowed fixed line total amount difference in ${currency}.`,
      },
      {
        key: 'quantity_tolerance',
        label: 'Quantity Tolerance (±Unit)',
        placeholder: '2',
        step: '0.01',
        helper: 'Allowed fixed quantity difference in item unit of measurement.',
      },
    ];
  }

  return [
    {
      key: 'price_tolerance_pct',
      label: 'Unit Price Tolerance (±%)',
      placeholder: '5',
      step: '0.1',
      max: '100',
      helper: 'Allowed unit price variance (0% to 100%).',
    },
    {
      key: 'amount_tolerance_pct',
      label: 'Line Total Amount Tolerance (±%)',
      placeholder: '5',
      step: '0.1',
      max: '100',
      helper: 'Allowed line total amount variance (0% to 100%).',
    },
    {
      key: 'quantity_tolerance_pct',
      label: 'Quantity Tolerance (±%)',
      placeholder: '5',
      step: '0.1',
      max: '100',
      helper: 'Allowed quantity variance (0% to 100%).',
    },
  ];
};

const getMatchingModes = (erpLabel) => [
  {
    mode: 'three_way',
    title: '3-Way Matching (Invoice / PO / GRN)',
    description: `Automate line-level validation between Extracted Invoices, ${erpLabel} Purchase Orders, and Goods Receipts.`,
    enableField: 'enable_three_way_matching',
    configField: 'three_way_match_config',
    thresholdTitle: 'Tolerance Thresholds',
    thresholdDescriptionPct: 'Allow acceptable variance percentages for Unit Price, Line Total Amount, and Quantity line items.',
    thresholdDescriptionFixed: 'Allow acceptable fixed-value differences for Unit Price, Line Total Amount, and Quantity line items.',
  },
  {
    mode: 'two_way',
    title: '2-Way Matching (Invoice / PO)',
    description: `Automate line-level validation directly between Extracted Invoices and ${erpLabel} Purchase Orders without Goods Receipt (GRN).`,
    enableField: 'enable_two_way_matching',
    configField: 'two_way_match_config',
    thresholdTitle: 'Tolerance Thresholds',
    thresholdDescriptionPct: 'Allow acceptable variance percentages for Unit Price, Line Total Amount, and Quantity line items without GRN.',
    thresholdDescriptionFixed: 'Allow acceptable fixed-value differences for Unit Price, Line Total Amount, and Quantity line items without GRN.',
  },
];

/**
 * Shared ERP matching configuration section enforcing mutual exclusion between 3-Way and 2-Way matching.
 */
export default function ErpMatchingSection({
  form,
  setForm,
  Toggle,
  disabled = false,
  currency = 'INR',
  className = '',
}) {
  const isThreeWayOn = Boolean(Number(form.enable_three_way_matching));
  const isTwoWayOn = Boolean(Number(form.enable_two_way_matching));
  const bothEnabled = isThreeWayOn && isTwoWayOn;
  const erpLabel = getErpDisplayName(form.erp_system);
  const matchingModes = getMatchingModes(erpLabel);
  const defaultCurrency = String(currency || 'INR').trim().toUpperCase();

  return (
    <div className={`space-y-6 ${className}`}>
      {bothEnabled && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex items-start gap-2">
          <AlertTriangle size={15} className="text-rose-600 shrink-0 mt-0.5" />
          <span>
            Both 3-Way Matching and 2-Way Matching are currently enabled from a previous configuration. Please disable one mode before saving.
          </span>
        </div>
      )}

      {matchingModes.map((item) => {
        const isModeEnabled = Boolean(Number(form[item.enableField]));
        const config = form[item.configField] || {};
        const isTolEnabled = isThresholdEnabled(config);
        const toleranceType = getToleranceType(config);
        const activeCurrency = String(config.currency || defaultCurrency).trim().toUpperCase();
        const toleranceFields = getToleranceFields(toleranceType, activeCurrency);
        const { errors } = validateMatchConfig(config, activeCurrency);

        return (
          <div key={item.mode} className="pt-6 border-t border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="text-sm font-bold text-slate-800">{item.title}</h4>
                <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
              </div>
              <Toggle
                disabled={disabled}
                checked={isModeEnabled}
                onChange={() => setForm((state) => applyMatchingModeToggle(state, item.mode))}
              />
            </div>

            <div className={`pt-2 transition-opacity ${!isModeEnabled ? 'opacity-50 pointer-events-none' : ''}`}>
              <div className="rounded-xl border border-slate-200 p-4 space-y-4 bg-slate-50/50">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    disabled={disabled || !isModeEnabled}
                    checked={isTolEnabled}
                    onChange={() => setForm((state) => updateErpToleranceConfig(state, item.configField, (curr) => {
                      const nextVal = !isThresholdEnabled(curr);
                      const currType = getToleranceType(curr);
                      if (currType === 'fixed') {
                        return {
                          ...curr,
                          tolerance_type: currType,
                          currency: curr?.currency || activeCurrency,
                          enable_tolerances: nextVal,
                          price_tolerance: nextVal ? (Number(curr?.price_tolerance) || 5) : 0,
                          amount_tolerance: nextVal ? (Number(curr?.amount_tolerance) || 500) : 0,
                          quantity_tolerance: nextVal ? (Number(curr?.quantity_tolerance) || 2) : 0,
                        };
                      }
                      return {
                        ...curr,
                        tolerance_type: currType,
                        enable_tolerances: nextVal,
                        price_tolerance_pct: nextVal ? (Number(curr?.price_tolerance_pct) || 5) : 0,
                        amount_tolerance_pct: nextVal ? (Number(curr?.amount_tolerance_pct) || 5) : 0,
                        quantity_tolerance_pct: nextVal ? (Number(curr?.quantity_tolerance_pct) || 5) : 0,
                      };
                    }))}
                    className="mt-0.5 accent-indigo-600 w-4 h-4 rounded"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {item.thresholdTitle} ({toleranceType === 'fixed' ? `±${getCurrencySymbol(activeCurrency).trim()}` : '±%'})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {toleranceType === 'fixed' ? item.thresholdDescriptionFixed : item.thresholdDescriptionPct}
                    </p>
                  </div>
                </label>

                {isTolEnabled && (
                  <div className="pl-7 pt-3 border-t border-slate-200/80 space-y-4">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700 mb-2">Select Tolerance Type:</p>
                      <div className="flex flex-wrap gap-4">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                          <input
                            type="radio"
                            name={`${item.mode}_tolerance_type`}
                            value="percentage"
                            disabled={disabled || !isModeEnabled}
                            checked={toleranceType === 'percentage'}
                            onChange={() => setForm((state) => updateErpToleranceConfig(state, item.configField, (curr) => ({
                              ...curr,
                              tolerance_type: 'percentage',
                            })))}
                            className="accent-indigo-600 w-3.5 h-3.5"
                          />
                          <span className="font-medium">Percentage-Based Tolerance (±%)</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                          <input
                            type="radio"
                            name={`${item.mode}_tolerance_type`}
                            value="fixed"
                            disabled={disabled || !isModeEnabled}
                            checked={toleranceType === 'fixed'}
                            onChange={() => setForm((state) => updateErpToleranceConfig(state, item.configField, (curr) => ({
                              ...curr,
                              tolerance_type: 'fixed',
                            })))}
                            className="accent-indigo-600 w-3.5 h-3.5"
                          />
                          <span className="font-medium">Amount-Based Tolerance (Fixed Value)</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {toleranceFields.map((field) => {
                        const fieldErr = errors[field.key];
                        return (
                          <div key={field.key}>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">{field.label}</label>
                            <input
                              type="number"
                              step={field.step}
                              min="0"
                              max={field.max}
                              disabled={disabled || !isModeEnabled}
                              value={config?.[field.key] ?? ''}
                              placeholder={field.placeholder}
                              onChange={(e) => setForm((state) => updateErpToleranceConfig(state, item.configField, (curr) => ({
                                ...curr,
                                [field.key]: e.target.value === '' ? '' : Number(e.target.value),
                              })))}
                              className={`w-full h-9 rounded-lg border px-3 text-xs bg-white focus:ring-2 outline-none disabled:bg-slate-100 ${
                                fieldErr
                                  ? 'border-rose-400 focus:ring-rose-500'
                                  : 'border-slate-300 focus:ring-indigo-500'
                              }`}
                            />
                            {fieldErr ? (
                              <p className="mt-1 text-[10px] font-medium text-rose-600">{fieldErr}</p>
                            ) : (
                              <p className="mt-1 text-[10px] text-slate-400">{field.helper}</p>
                            )}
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
      })}
    </div>
  );
}
