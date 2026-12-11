import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings as SettingsIcon, LogOut, KeyRound, CheckCircle2 } from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import { useAuth } from '../context/AuthContext';

export default function Settings() {
  const { user, resetPasswordForEmail, signOut } = useAuth();
  const navigate = useNavigate();
  const [resetSent, setResetSent] = useState(false);
  const [error, setError] = useState('');

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setError('');
    setResetSent(false);
    try {
      await resetPasswordForEmail(user.email);
      setResetSent(true);
    } catch (err) {
      setError(err?.message || 'Unable to send password reset email.');
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F5EFE6] bg-grid-pattern text-[#2C1E17]">
      <AppNavbar />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-6 shadow-xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C49A78]/40 bg-[#C49A78]/15 text-[#604638]">
              <SettingsIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#2C1E17]">Account Settings</h1>
              <p className="text-xs text-[#6E5649]">Security and session preferences.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/75 p-4">
              <div>
                <p className="text-sm font-medium text-[#2C1E17]">Password Reset</p>
                <p className="text-xs text-[#6E5649]">
                  Send a password reset link to {user?.email}.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePasswordReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C49A78]/50 bg-[#C49A78]/15 px-3.5 py-2 text-xs font-semibold text-[#604638] hover:bg-[#C49A78]/25"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Send Reset Email
              </button>
            </div>

            {resetSent && (
              <div className="flex items-center gap-2 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] px-3.5 py-2.5 text-xs text-[#2F6B4F]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2F6B4F]" />
                <span>Password reset email sent.</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] px-3.5 py-2.5 text-xs text-[#9E3A33]">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/75 p-4">
              <div>
                <p className="text-sm font-medium text-[#2C1E17]">Sign Out</p>
                <p className="text-xs text-[#6E5649]">End your current session on this device.</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#9E3A33]/35 bg-[#FDF0EE] px-3.5 py-2 text-xs font-semibold text-[#9E3A33] hover:bg-[#F9E0DC]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
