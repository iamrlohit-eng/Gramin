import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { AdvisorPage } from './pages/AdvisorPage';
import { IntroPage } from './pages/IntroPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ReportPage } from './pages/ReportPage';
import { VerifyPage } from './pages/VerifyPage';

const RequireAuth: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const location = useLocation();
  const { isAuthenticated, isAuthLoading } = useAuth();

  if (isAuthLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#fdfdfd] text-sm font-medium text-slate-600">
        Verifying session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname, authRequired: true }}
      />
    );
  }
  return children;
};

function AppLayout() {
  const location = useLocation();
  const hideNavbar =
    location.pathname === '/' ||
    location.pathname === '/intro' ||
    location.pathname === '/overview';

  return (
    <div className="min-h-screen bg-[#fdfdfd] text-[#141414]">
      {!hideNavbar && <Navbar />}
      <Routes>
        <Route path="/" element={<IntroPage />} />
        <Route path="/intro" element={<IntroPage />} />
        <Route path="/overview" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/advisor"
          element={
            <RequireAuth>
              <AdvisorPage />
            </RequireAuth>
          }
        />
        <Route
          path="/report/:id"
          element={
            <RequireAuth>
              <ReportPage />
            </RequireAuth>
          }
        />
        <Route path="/verify" element={<VerifyPage />} />
        <Route path="/verify/:auditId" element={<VerifyPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppLayout />
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
