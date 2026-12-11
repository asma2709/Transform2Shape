import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Box, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn({ email: trimmedEmail, password, rememberMe });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please check your credentials.');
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
        <h1 className="text-xl font-bold text-[#2C1E17]">Sign in to your account</h1>
        <p className="mt-1 text-xs text-[#6E5649]">
          Access your 3D studio, generated GLB models, and project history.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 text-sm text-[#2C1E17] placeholder-slate-500 outline-none transition-colors focus:border-[#604638]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="login-password" className="text-xs font-medium text-[#4A362B]">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#604638] hover:text-[#604638]"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 pr-10 text-sm text-[#2C1E17] placeholder-slate-500 outline-none transition-colors focus:border-[#604638]"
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

          <label className="flex items-center gap-2 text-xs text-[#6E5649]">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-[#604638]/20 bg-[#FAF4EC] text-[#604638] focus:ring-[#C49A78]"
            />
            Keep my session active on this device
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
                Signing in...
              </>
            ) : (
              'Login'
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#6E5649]">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-semibold text-[#604638] hover:text-[#604638]">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
