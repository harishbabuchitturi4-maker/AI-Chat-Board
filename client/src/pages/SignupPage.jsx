import { Link, Navigate } from 'react-router-dom';
import { Show, SignUp } from '@clerk/react';
import NovaLogo from '../components/NovaLogo';
import { useAuth } from '../hooks/useAuth';

export default function SignupPage() {
  const { isClerkConfigured } = useAuth();

  return (
    <div className="min-h-[100dvh] flex items-center justify-center overflow-x-hidden px-3 sm:px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10 bg-classic-light-bg dark:bg-classic-dark-bg">
      <div className="w-full max-w-md flex flex-col items-center space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <NovaLogo />
          <h1 className="text-xl font-semibold text-classic-light-text dark:text-white">
            Create your NOVA AI account
          </h1>
          <p className="text-xs text-classic-light-muted dark:text-classic-dark-muted">
            Get started in seconds with Clerk authentication
          </p>
        </div>

        {isClerkConfigured ? (
          <>
            <Show when="signed-in">
              <Navigate to="/" replace />
            </Show>
            <Show when="signed-out">
              <SignUp
                routing="path"
                path="/signup"
                signInUrl="/login"
                fallbackRedirectUrl="/"
              />
            </Show>
          </>
        ) : (
          <div className="w-full rounded-2xl border border-classic-light-border dark:border-classic-dark-border bg-white dark:bg-classic-dark-input p-5 text-center text-xs text-amber-600 dark:text-amber-300">
            Clerk publishable key (<code className="font-mono">VITE_CLERK_PUBLISHABLE_KEY</code>) is missing in <code className="font-mono">.env</code>.
          </div>
        )}

        <div className="text-center space-y-2 text-xs text-classic-light-muted dark:text-classic-dark-muted">
          <p>
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-[#10A37F] hover:underline">
              Sign in
            </Link>
          </p>
          <p>
            <Link to="/" className="hover:underline">
              Continue without signing in
            </Link>
          </p>
          <p className="pt-2 text-[11px] opacity-80">
            Founded by <span className="font-semibold">Harish Babu Chitturi</span>
          </p>
        </div>
      </div>
    </div>
  );
}
