import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Box, Loader2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ResetPassword() {
  const { updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(password);
      setUpdated(true);
      setTimeout(() => navigate('/dashboard', { replace: true }), 1500);
    } catch (err) {
      setError(err?.message || 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5EFE6] bg-grid-pattern px-4 py-12 text-[#2C1E17]">
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#604638] to-[#7A5947] shadow-lg shadow-[#604638]/15">
          <Box className="h-5 w-5 text-[#FFFDF9]" strokeWidth={2.2} />
        </div>
        <span className="text-lg font-semibold tracking-tight text-[#2C1E17]">
          Transform<span className="text-[#604638]">2Shape</span>
        </span>
      </Link>

      <div className="w-full max-w-md rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-6 shadow-2xl sm:p-8">
        <h1 className="text-xl font-bold text-[#2C1E17]">Set a new password</h1>
        <p className="mt-1 text-xs text-[#6E5649]">
          Choose a strong password for your Transform2Shape account.
        </p>

        {updated ? (
          <div className="mt-6 flex items-center gap-2.5 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] p-4 text-xs text-[#2F6B4F]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2F6B4F]" />
            <span>Password updated successfully! Redirecting to dashboard...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="reset-pass" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                New Password
              </label>
              <input
                id="reset-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none focus:border-[#604638]"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Confirm New Password
              </label>
              <input
                id="reset-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none focus:border-[#604638]"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] px-3.5 py-2.5 text-xs text-[#9E3A33]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] shadow-lg shadow-[#604638]/15 hover:from-[#4D372B] hover:to-[#604638] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                'Update Password'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
