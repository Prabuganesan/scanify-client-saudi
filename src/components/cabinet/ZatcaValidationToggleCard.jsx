import { isZatcaEnabled } from '../../config/cabinetConfigRegistry';

/**
 * Cabinet-level toggle card for Saudi ZATCA FATOORA extraction and validation.
 * Renders only when VITE_ENABLE_ZATCA=true so India deployments remain untouched.
 */
export default function ZatcaValidationToggleCard({ Toggle, enabled, onToggle, disabled = false }) {
  if (!isZatcaEnabled()) return null;

  const isOn = Boolean(Number(enabled || 0));

  return (
    <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold text-slate-800">Saudi ZATCA Validation (FATOORA)</h4>
            <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              SAUDI ZATCA
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Enable Saudi ZATCA invoice validation rules, 15-digit VAT checks, and TLV QR pre-clearance checks for documents in this cabinet.
          </p>
        </div>
        <Toggle
          disabled={disabled}
          checked={isOn}
          onChange={onToggle}
        />
      </div>
      {!isOn && (
        <div className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
          <span className="font-bold text-amber-700">Notice:</span>
          <span>When disabled, documents in this cabinet use the standard invoice extraction review layout.</span>
        </div>
      )}
    </div>
  );
}
