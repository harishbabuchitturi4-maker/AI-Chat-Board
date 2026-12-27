import { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', duration = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-[calc(4rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 sm:top-auto sm:bottom-4 sm:left-auto sm:translate-x-0 sm:right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-3 sm:px-0">
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isSuccess = toast.type === 'success';
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 shadow-md border text-sm ${
                isError
                  ? 'bg-white dark:bg-[#2A2A2A] border-red-500/40 text-red-600 dark:text-red-400'
                  : isSuccess
                  ? 'bg-white dark:bg-[#2A2A2A] border-[#10A37F]/40 text-classic-light-text dark:text-classic-dark-text'
                  : 'bg-white dark:bg-[#2A2A2A] border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-classic-dark-text'
              }`}
            >
              {isError ? (
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              ) : isSuccess ? (
                <CheckCircle2 className="w-4 h-4 text-[#10A37F] shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-[#10A37F] shrink-0 mt-0.5" />
              )}
              <p className="text-xs sm:text-sm leading-snug flex-1">{toast.message}</p>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="text-classic-light-muted hover:text-classic-light-text dark:text-classic-dark-muted dark:hover:text-white"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
