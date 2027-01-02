import { lazy, Suspense, useCallback } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthenticateWithRedirectCallback, ClerkProvider } from '@clerk/react';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import { AuthProvider, clerkPublishableKey } from './hooks/useAuth';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import SplashScreen from './components/SplashScreen';
import ChatDashboard from './pages/ChatDashboard';

const ToolsPage = lazy(() => import('./pages/ToolsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));

function RouteFallback() {
  return (
    <div className="flex h-[100dvh] items-center justify-center bg-classic-light-bg dark:bg-classic-dark-bg text-xs text-classic-light-muted dark:text-classic-dark-muted">
      Loading...
    </div>
  );
}

function AppRoutes() {
  return (
    <AuthProvider>
      <SplashScreen />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login/*" element={<LoginPage />} />
          <Route path="/signup/*" element={<SignupPage />} />
          {clerkPublishableKey && (
            <>
              <Route path="/sso-callback" element={<AuthenticateWithRedirectCallback />} />
              <Route path="/login/sso-callback" element={<AuthenticateWithRedirectCallback />} />
              <Route path="/signup/sso-callback" element={<AuthenticateWithRedirectCallback />} />
            </>
          )}

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <ChatDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tools"
            element={
              <ProtectedRoute>
                <ToolsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}

function ClerkRouterBridge() {
  const navigate = useNavigate();

  const routerPush = useCallback((to) => navigate(to), [navigate]);
  const routerReplace = useCallback((to) => navigate(to, { replace: true }), [navigate]);

  if (!clerkPublishableKey) {
    return <AppRoutes />;
  }

  return (
    <ClerkProvider
      publishableKey={clerkPublishableKey}
      routerPush={routerPush}
      routerReplace={routerReplace}
      signInUrl="/login"
      signUpUrl="/signup"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      <AppRoutes />
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <BrowserRouter>
            <ClerkRouterBridge />
          </BrowserRouter>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
