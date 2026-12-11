import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Loader2, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
  const { resetPasswordForEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await resetPasswordForEmail(email.trim());
      setSent(true);
    } catch (err) {
      setError(err?.message || 'Failed to send password reset email.');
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
        <h1 className="text-xl font-bold text-[#2C1E17]">Reset your password</h1>
        <p className="mt-1 text-xs text-[#6E5649]">
          Enter your account email and we will send you a password reset link.
        </p>

        {sent ? (
          <div className="mt-6 space-y-4 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] p-4 text-xs text-[#2F6B4F]">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F6B4F]" />
              <p>
                Password reset instructions have been sent to{' '}
                <span className="font-semibold">{email}</span>.
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 font-semibold text-[#2F6B4F] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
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
                  Sending link...
                </>
              ) : (
                'Send Reset Link'
              )}
            </button>

            <div className="text-center">
              <Link to="/login" className="text-xs font-medium text-[#6E5649] hover:text-[#604638]">
                Back to Login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
