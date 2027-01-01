import React from 'react';

export default function MailFetchConfigCard({
  mailFetchConfig,
  onChange,
  disabled = false,
}) {
  const cfg = mailFetchConfig || {
    only_after_connect: true,
    fetch_mode: 'last_1_month',
    from_date: '',
  };
  const onlyAfterConnect = Boolean(cfg.only_after_connect ?? true);

  const updateField = (patch) => {
    onChange({
      ...cfg,
      ...patch,
    });
  };

  return (
    <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-5 h-fit">
      <div>
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Mail Fetch Configuration</h4>
        <p className="text-[11px] text-slate-400">
          Control whether older inbox emails should be fetched before mailbox connection, or only new incoming emails.
        </p>
      </div>

      <div className={onlyAfterConnect ? 'opacity-50 pointer-events-none select-none' : ''}>
        <label className="block text-sm font-semibold text-slate-800 mb-2">
          Fetch Emails From (Before Connect Range)
        </label>
        <select
          value={cfg.fetch_mode || 'last_1_month'}
          disabled={disabled || onlyAfterConnect}
          onChange={(e) => updateField({ fetch_mode: e.target.value })}
          className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none disabled:bg-slate-100 disabled:cursor-not-allowed"
        >
          <option value="last_7_days">Last 7 Days</option>
          <option value="last_1_month">Last 1 Month</option>
          <option value="last_3_months">Last 3 Months</option>
          <option value="last_6_months">Last 6 Months</option>
          <option value="last_1_year">Last 1 Year</option>
          <option value="custom_date">From Specific Date</option>
          <option value="all">All Inbox History</option>
        </select>
        <p className="mt-1.5 text-[10px] text-slate-500 leading-normal">
          Choose how far back to fetch emails from the mailbox when historical sync is enabled.
        </p>
      </div>

      {!onlyAfterConnect && cfg.fetch_mode === 'custom_date' && (
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-2">Start Date</label>
          <input
            type="date"
            value={cfg.from_date || ''}
            disabled={disabled}
            onChange={(e) => updateField({ from_date: e.target.value })}
            className="w-full h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none disabled:bg-slate-100"
          />
          <p className="mt-1.5 text-[10px] text-slate-500 leading-normal">
            Only emails received on or after this date will be fetched.
          </p>
        </div>
      )}

      <div className="pt-3 border-t border-slate-100">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyAfterConnect}
            disabled={disabled}
            onChange={(e) => updateField({ only_after_connect: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:cursor-not-allowed"
          />
          <div>
            <span className="block text-sm font-semibold text-slate-800">
              Only fetch incoming emails from now onwards
            </span>
            <span className="block mt-1 text-[11px] text-slate-500 leading-normal">
              When checked, emails received before saving this setting are ignored and only new emails arriving after this time are fetched. Uncheck to fetch older emails using the date or month filter above.
            </span>
          </div>
        </label>
      </div>
    </div>
  );
}
