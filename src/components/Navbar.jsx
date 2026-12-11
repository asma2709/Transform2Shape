import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, ArrowRight, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { href: '#top', label: 'Home' },
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#about', label: 'About' },
];

export default function Navbar() {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#604638]/12 bg-[#F5EFE6]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a href="#top" className="group flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#604638] to-[#C49A78] shadow-md shadow-[#604638]/20 transition-transform group-hover:scale-105">
            <Box className="h-5 w-5 text-[#FFFDF9]" strokeWidth={2.2} />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-semibold tracking-tight text-[#2C1E17]">
              Transform<span className="text-[#604638]">2Shape</span>
            </span>
            <span className="text-[11px] font-medium tracking-wide text-[#6E5649]">
              AI Image-to-3D Studio
            </span>
          </div>
        </a>

        <nav className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-[#6E5649] transition-colors hover:text-[#604638]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <Link
              to="/dashboard"
              className="hidden items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#604638] to-[#7A5947] px-4 py-2 text-sm font-semibold text-[#FFFDF9] shadow-md shadow-[#604638]/20 transition-all hover:from-[#4D372B] hover:to-[#604638] sm:inline-flex"
            >
              Go to Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="hidden rounded-lg px-3.5 py-2 text-sm font-medium text-[#604638] transition-colors hover:bg-[#604638]/8 sm:inline-flex"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="hidden items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#604638] to-[#7A5947] px-4 py-2 text-sm font-semibold text-[#FFFDF9] shadow-md shadow-[#604638]/20 transition-all hover:from-[#4D372B] hover:to-[#604638] sm:inline-flex"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#604638]/20 bg-[#FFFDF9] text-[#604638] transition-colors hover:border-[#C49A78] hover:bg-[#FAF4EC] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#604638]/12 bg-[#FAF4EC] px-4 py-3 md:hidden">
          <nav className="flex flex-col space-y-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#6E5649] transition-colors hover:bg-[#604638]/8 hover:text-[#604638]"
              >
                {item.label}
              </a>
            ))}
            {user ? (
              <Link
                to="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#604638] to-[#7A5947] px-3.5 py-2 text-sm font-semibold text-[#FFFDF9]"
              >
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <div className="flex flex-col gap-2 pt-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg border border-[#604638]/25 bg-[#FFFDF9] px-3.5 py-2 text-center text-sm font-medium text-[#604638]"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#604638] to-[#7A5947] px-3.5 py-2 text-sm font-semibold text-[#FFFDF9]"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
