import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { RegistrationForm } from './components/RegistrationForm';
import { StatusCheck } from './components/StatusCheck';
import type { AppView } from './types';

export function App() {
  const [view, setView] = useState<AppView>('register');
  const [statusPrefillId, setStatusPrefillId] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = (next: AppView) => {
    setView(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleGoToStatus = (regId: string) => {
    setStatusPrefillId(regId);
    navigate('status');
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      active
        ? 'text-slate-900 border-blue-700'
        : 'text-slate-600 border-transparent hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#f7f8fa] text-slate-900">
      {/* Three-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate("register")}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            VidyaSetu
          </button>

          {/* Zone 2: Primary Text Links */}
          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="Main navigation"
          >
            <button
              type="button"
              onClick={() => navigate("register")}
              className={navLinkClass(view === "register")}
            >
              Registration
            </button>
            <button
              type="button"
              onClick={() => navigate("status")}
              className={navLinkClass(view === "status")}
            >
              Check Status
            </button>
            
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="hidden md:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate("admin")}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                view === "admin"
                  ? "bg-slate-900 text-white"
                  : "bg-blue-700 text-white hover:bg-blue-800"
              }`}
            >
              Admin Panel
            </button>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 text-slate-700 hover:text-slate-900 rounded-lg"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-2"
            aria-label="Mobile navigation"
          >
            <button
              type="button"
              onClick={() => navigate("register")}
              className={`text-left px-3 py-2 text-sm font-medium rounded-lg ${
                view === "register"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-700"
              }`}
            >
              Registration
            </button>
            <button
              type="button"
              onClick={() => navigate("status")}
              className={`text-left px-3 py-2 text-sm font-medium rounded-lg ${
                view === "status"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-700"
              }`}
            >
              Check Status
            </button>
            {/* <button
              type="button"
              onClick={() => navigate("guide")}
              className={`text-left px-3 py-2 text-sm font-medium rounded-lg ${
                view === "guide"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-700"
              }`}
            >
              Free Setup Guide
            </button> */}
            <button
              type="button"
              onClick={() => navigate("admin")}
              className="mt-1 px-3 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg text-center"
            >
              Admin Panel
            </button>
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {view === "register" && (
          <RegistrationForm
            onGoToStatus={handleGoToStatus}
            onGoToGuide={() => navigate("guide")}
          />
        )}
        {view === "status" && (
          <StatusCheck initialRegistrationId={statusPrefillId} />
        )}

        {view === "admin" && (
          <AdminDashboard onGoToRegister={() => navigate("register")} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>VidyaSetu Student Portal · </span>
          <button
            type="button"
            
            className="text-slate-600 hover:text-slate-900 underline underline-offset-2"
          >
            Registration &amp; Fee Management
          </button>
        </div>
      </footer>
    </div>
  );
}

export default App;
