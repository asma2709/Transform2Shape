import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Box,
  LayoutDashboard,
  PlusSquare,
  FolderKanban,
  User,
  Settings,
  HelpCircle,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const APP_LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/create', label: 'Create 3D Model', icon: PlusSquare },
  { to: '/projects', label: 'My Projects', icon: FolderKanban },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/help', label: 'Help', icon: HelpCircle },
];

export default function AppNavbar() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const displayName = user?.user_metadata?.full_name || user?.email || 'Account';

  const handleLogout = async () => {
    try {
      await signOut();
      navigate('/login');
    } catch {
      navigate('/login');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#604638]/12 bg-[#F5EFE6]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#604638] to-[#C49A78] shadow-md shadow-[#604638]/20">
            <Box className="h-5 w-5 text-[#FFFDF9]" strokeWidth={2.2} />
          </div>
          <span className="text-base font-semibold tracking-tight text-[#2C1E17]">
            Transform<span className="text-[#604638]">2Shape</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {APP_LINKS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#604638] text-[#FFFDF9] shadow-xs'
                    : 'text-[#6E5649] hover:bg-[#604638]/8 hover:text-[#604638]'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <span className="hidden max-w-[180px] truncate rounded-full border border-[#604638]/15 bg-[#FFFDF9] px-3 py-1 text-xs font-medium text-[#604638] sm:inline-block">
            {displayName}
          </span>

          <button
            type="button"
            onClick={handleLogout}
            className="hidden items-center gap-1.5 rounded-lg border border-[#604638]/20 bg-[#FFFDF9] px-3 py-1.5 text-xs font-medium text-[#604638] transition-colors hover:border-[#9E3A33]/40 hover:bg-[#FDF0EE] hover:text-[#9E3A33] lg:inline-flex"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle app menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#604638]/20 bg-[#FFFDF9] text-[#604638] lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#604638]/12 bg-[#FAF4EC] px-4 py-3 lg:hidden">
          <div className="mb-2 truncate px-3 text-xs font-medium text-[#6E5649]">
            Signed in as <span className="text-[#2C1E17]">{displayName}</span>
          </div>
          <nav className="flex flex-col space-y-1">
            {APP_LINKS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                    isActive
                      ? 'bg-[#604638] text-[#FFFDF9]'
                      : 'text-[#6E5649] hover:bg-[#604638]/8'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={handleLogout}
              className="mt-1 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#9E3A33] hover:bg-[#FDF0EE]"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
