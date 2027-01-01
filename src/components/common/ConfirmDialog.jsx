import { X } from 'lucide-react';

const ConfirmDialog = ({
    open,
    title,
    message,
    confirmLabel = 'OK',
    cancelLabel = 'Close',
    tone = 'navy',
    onConfirm,
    onCancel,
    hideCancel = false,
    image,
}) => {
    if (!open) return null;

    const resolvedImage = image || (typeof message === 'string' && message.toLowerCase().includes('agent') ? 'assets/kodivian_scanify/kodivian-scanify-ai-logo.png' : null);

    const isDanger = tone === 'rose' || tone === 'danger' || tone === 'red' || (typeof confirmLabel === 'string' && (confirmLabel.toLowerCase().includes('trash') || confirmLabel.toLowerCase().includes('delete')));
    const confirmButtonClasses = isDanger
        ? "min-w-[90px] px-5 py-2 rounded-lg text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-all shadow-sm active:scale-95 flex items-center justify-center gap-2"
        : "min-w-[90px] px-5 py-2 rounded-lg text-sm font-semibold text-white bg-[#0B132B] hover:bg-[#15234d] transition-all shadow-sm active:scale-95 flex items-center justify-center gap-2 border border-white/10";

    return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
                onClick={onCancel}
            />

            {/* Modal Card */}
            <div className="relative z-10 w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-100 flex flex-col animate-in fade-in zoom-in-95 duration-150">
                {/* Application Header Bar with Sidebar Color */}
                <div className="bg-[#0B132B] px-5 py-3.5 flex items-center justify-between text-white select-none border-b border-white/10">
                    <div className="flex items-center gap-3">
                        {resolvedImage ? (
                            <img
                                src={resolvedImage}
                                alt="AI"
                                className="w-10 h-10 object-contain shrink-0 drop-shadow-md"
                            />
                        ) : null}
                        <h3 className="font-semibold text-base tracking-wide text-white">
                            {title || 'Notice'}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="text-white/70 hover:text-white p-1 rounded-md transition-colors hover:bg-white/10"
                        aria-label="Close"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Modal Body */}
                <div className="p-6">
                    <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap font-normal">
                        {message}
                    </p>
                </div>

                {/* Modal Footer */}
                <div className="px-6 pb-5 pt-2 flex items-center justify-end gap-3">
                    <button
                        type="button"
                        onClick={onConfirm || onCancel}
                        className={confirmButtonClasses}
                    >
                        {confirmLabel}
                    </button>
                    {!hideCancel && !isDanger && (
                        <button
                            type="button"
                            onClick={onCancel}
                            className="min-w-[90px] px-5 py-2 rounded-lg text-sm font-semibold text-white bg-[#2563eb] hover:bg-[#1d4ed8] transition-all shadow-sm active:scale-95 flex items-center justify-center gap-1.5"
                        >
                            <X size={15} />
                            {cancelLabel}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ConfirmDialog;
