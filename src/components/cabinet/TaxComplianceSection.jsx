import ZatcaValidationToggleCard from './ZatcaValidationToggleCard';

/**
 * Shared Tax & Compliance settings tab content used by CabinetCreate and CabinetDetail.
 * Separates GST and ZATCA validation switches cleanly from ERP integration.
 */
export default function TaxComplianceSection({
  Toggle,
  gstEnabled,
  onToggleGst,
  zatcaEnabled,
  onToggleZatca,
  disabled = false,
}) {
  const isGstOn = Boolean(Number(gstEnabled || 0));

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* GST Verification & Live Validation */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-slate-800">GST Verification &amp; Live Validation</h4>
              <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                GST LIVE
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Automate live GSTIN verification, taxpayer identity, and 5-gate quality control checks for documents in this cabinet.
            </p>
          </div>
          <Toggle
            disabled={disabled}
            checked={isGstOn}
            onChange={onToggleGst}
          />
        </div>
        {!isGstOn && (
          <div className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
            <span className="font-bold text-amber-700">Notice:</span>
            <span>When disabled, this cabinet and its documents will not appear in the GST Validation screen.</span>
          </div>
        )}
      </div>

      {/* Saudi ZATCA Validation (rendered only when VITE_ENABLE_ZATCA=true) */}
      <ZatcaValidationToggleCard
        Toggle={Toggle}
        disabled={disabled}
        enabled={zatcaEnabled}
        onToggle={onToggleZatca}
      />
    </div>
  );
}
