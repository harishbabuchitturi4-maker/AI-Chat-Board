import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SignInButton, SignUpButton } from '@clerk/react';
import { Lock, LogIn, UserPlus, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function AuthRequiredModal({ isOpen, onClose, message }) {
  const { isClerkConfigured } = useAuth();

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5">
          <span className="h-1 w-10 rounded-full bg-classic-light-border dark:bg-classic-dark-border" />
        </div>
        <div className="flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-classic-light-border dark:border-classic-dark-border">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#10A37F]/12 text-[#10A37F]">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-classic-light-text dark:text-white">
                Sign in to continue
              </h2>
              <p className="text-[11px] text-classic-light-muted dark:text-classic-dark-muted">
                Login required before generating AI responses
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-classic-light-muted hover:text-classic-light-text hover:bg-classic-light-surface dark:text-classic-dark-muted dark:hover:text-white dark:hover:bg-classic-dark-surface transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-classic-light-muted dark:text-classic-dark-muted leading-relaxed">
            {message ||
              'Please sign in to your account first to chat with NOVA AI, get responses, and save your conversations.'}
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            {isClerkConfigured ? (
              <>
                <SignInButton mode="modal" fallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#10A37F] to-[#0EA5A0] hover:opacity-95 shadow-sm shadow-[#10A37F]/25 transition-all"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign in</span>
                  </button>
                </SignInButton>

                <SignUpButton mode="modal" fallbackRedirectUrl="/" signInFallbackRedirectUrl="/">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium border border-classic-light-border dark:border-classic-dark-border text-classic-light-text dark:text-white hover:border-[#10A37F]/60 hover:text-[#10A37F] transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Sign up</span>
                  </button>
                </SignUpButton>
              </>
            ) : (
              <Link
                to="/login"
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#10A37F] to-[#0EA5A0] hover:opacity-95 transition-all"
              >
                <LogIn className="w-4 h-4" />
                <span>Go to Login</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
