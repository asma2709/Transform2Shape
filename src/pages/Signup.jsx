import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Box, Eye, EyeOff, Loader2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Signup() {
  const { user, signUp } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the terms of service to create an account.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await signUp({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });

      if (data?.session) {
        navigate('/dashboard', { replace: true });
      } else {
        setVerificationSent(true);
      }
    } catch (err) {
      setError(err?.message || 'Unable to create account.');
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
        <h1 className="text-xl font-bold text-[#2C1E17]">Create your account</h1>
        <p className="mt-1 text-xs text-[#6E5649]">
          Start converting 2D object images into textured 3D GLB models.
        </p>

        {verificationSent ? (
          <div className="mt-6 space-y-4 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] p-4 text-xs text-[#2F6B4F]">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F6B4F]" />
              <div>
                <p className="font-semibold text-[#2F6B4F]">Verify your email</p>
                <p className="mt-1 leading-relaxed">
                  We sent a confirmation link to <span className="font-semibold">{email}</span>.
                  Confirm your email, then sign in.
                </p>
              </div>
            </div>
            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center rounded-xl bg-[#DFEFE5] px-4 py-2 font-semibold text-[#2F6B4F] hover:bg-[#CFE6D8]"
            >
              Go to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="signup-name" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Full Name
              </label>
              <input
                id="signup-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Johnson"
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none focus:border-[#604638]"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Email Address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none focus:border-[#604638]"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Password (min. 8 characters)
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 pr-10 text-sm text-[#2C1E17] placeholder-slate-500 outline-none focus:border-[#604638]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E5649] hover:text-[#2C1E17]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="signup-confirm" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Confirm Password
              </label>
              <input
                id="signup-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none focus:border-[#604638]"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#6E5649]">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#604638]/20 bg-[#FAF4EC] text-[#604638] focus:ring-[#C49A78]"
              />
              <span>
                I agree to the Transform2Shape MVP Terms of Use and Privacy Policy.
              </span>
            </label>

            {error && (
              <div className="rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] px-3.5 py-2.5 text-xs text-[#9E3A33]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9] shadow-lg shadow-[#604638]/15 transition-all hover:from-[#4D372B] hover:to-[#604638] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating account...
                </>
              ) : (
                'Create Account'
              )}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-[#6E5649]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#604638] hover:text-[#604638]">
            Login
          </Link>
        </p>
      </div>
    </div>
  );
}
