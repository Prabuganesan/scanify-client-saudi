import React from 'react';
import { WifiOff, RefreshCw, AlertTriangle } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      isChecking: false,
      isReconnecting: false,
      stillOffline: false,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidMount() {
    window.addEventListener('online', this.handleNetworkRestore);
  }

  componentWillUnmount() {
    window.removeEventListener('online', this.handleNetworkRestore);
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary caught error]:', error, errorInfo);
    this.setState({ errorInfo });
  }

  checkInternet = async () => {
    if (!navigator.onLine) {
      return false;
    }
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const baseUrl = window.location.href.split('#')[0];
      const pingUrl = baseUrl + (baseUrl.includes('?') ? '&' : '?') + '_ping=' + Date.now();

      const response = await fetch(pingUrl, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return response.ok || response.status < 500;
    } catch {
      return false;
    }
  };

  handleNetworkRestore = async () => {
    // When browser fires online event, verify real connectivity first before reloading
    if (this.state.hasError && this.isNetworkOrChunkError(this.state.error)) {
      this.setState({ isChecking: true, stillOffline: false });
      const isOnline = await this.checkInternet();
      if (isOnline) {
        this.setState({ isReconnecting: true, isChecking: false });
        setTimeout(() => {
          window.location.reload();
        }, 500);
      } else {
        this.setState({ isChecking: false, stillOffline: true });
      }
    }
  };

  handleRetry = async () => {
    try {
      sessionStorage.removeItem('last_active_cabinet_id');
    } catch {
      // ignore
    }
    if (this.state.isChecking || this.state.isReconnecting) return;
    this.setState({ isChecking: true, stillOffline: false });

    // 1. Verify that internet is genuinely working first
    const isOnline = await this.checkInternet();

    if (isOnline) {
      // Internet is active! Safe to reload without browser ERR_INTERNET_DISCONNECTED error
      this.setState({ isReconnecting: true, isChecking: false });
      setTimeout(() => {
        window.location.reload();
      }, 300);
    } else {
      // Still offline: Stay on the SAME page, do not reload
      this.setState({ isChecking: false, stillOffline: true });
    }
  };

  isNetworkOrChunkError(error) {
    if (!error) return !navigator.onLine;
    const msg = (error.message || error.toString() || '').toLowerCase();
    const name = (error.name || '').toLowerCase();
    return (
      !navigator.onLine ||
      msg.includes('failed to fetch dynamically imported module') ||
      msg.includes('loading chunk') ||
      msg.includes('chunkloaderror') ||
      msg.includes('network error') ||
      msg.includes('failed to fetch') ||
      msg.includes('load failed') ||
      name.includes('chunkloaderror')
    );
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { error, isChecking, isReconnecting, stillOffline } = this.state;
    const isNetwork = this.isNetworkOrChunkError(error);

    return (
      <div className="flex items-center justify-center p-6 min-h-[60vh] w-full">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-100 p-8 text-center transition-all animate-in fade-in zoom-in-95 duration-200">
          {/* Status Icon */}
          <div className="mx-auto mb-5 flex items-center justify-center">
            {isNetwork ? (
              <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center ring-8 ring-amber-50/50">
                <WifiOff className="w-8 h-8" />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center ring-8 ring-rose-50/50">
                <AlertTriangle className="w-8 h-8" />
              </div>
            )}
          </div>

          {/* Heading */}
          <h2 className="text-xl font-bold text-slate-800 tracking-tight mb-2">
            {isReconnecting
              ? 'Network Restored'
              : isNetwork
              ? 'Connection Interrupted'
              : 'Something went wrong'}
          </h2>

          {/* Message */}
          <p className="text-sm text-slate-600 leading-relaxed max-w-sm mx-auto mb-4">
            {isReconnecting
              ? 'Your internet connection is back. Reconnecting now...'
              : isNetwork
              ? 'Unable to load this section due to a network drop. Please verify your connection and click Retry.'
              : 'An unexpected error occurred while displaying this page. Your data is safe.'}
          </p>

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-left text-xs font-mono text-rose-700 max-h-40 overflow-auto">
              <div className="font-bold mb-1">{error.name || 'Error'}: {error.message || String(error)}</div>
              {error.stack && <pre className="text-[10px] text-rose-500 whitespace-pre-wrap leading-tight">{error.stack.split('\n').slice(1, 4).join('\n')}</pre>}
            </div>
          )}

          {/* Offline warning notification if retry was attempted without internet */}
          {stillOffline && (
            <div className="mb-5 py-2.5 px-3.5 bg-amber-50 border border-amber-200/80 rounded-xl text-xs text-amber-800 font-medium animate-in fade-in duration-150">
              No internet connection detected yet. Please check your connection and try again.
            </div>
          )}


          {/* Single Action Button: Retry */}
          <div className="flex items-center justify-center">
            <button
              onClick={this.handleRetry}
              disabled={isChecking || isReconnecting}
              className="inline-flex items-center gap-2 px-7 py-2.5 rounded-xl bg-slate-900 text-white font-medium text-sm hover:bg-slate-800 active:scale-95 transition-all shadow-sm shadow-slate-900/10 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${(isChecking || isReconnecting) ? 'animate-spin' : ''}`} />
              {isReconnecting
                ? 'Reconnecting...'
                : isChecking
                ? 'Checking connection...'
                : 'Retry'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
