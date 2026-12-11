import { useState } from 'react';
import { User, CheckCircle2, Loader2 } from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import { useAuth } from '../context/AuthContext';

export default function Profile() {
  const { user, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.user_metadata?.full_name || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile(fullName.trim());
      setSaved(true);
    } catch (err) {
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5EFE6] bg-grid-pattern text-[#2C1E17]">
      <AppNavbar />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#604638]/15 bg-[#FFFDF9]/95 p-6 shadow-xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C49A78]/40 bg-[#C49A78]/15 text-[#604638]">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#2C1E17]">Profile</h1>
              <p className="text-xs text-[#6E5649]">Manage your Transform2Shape account details.</p>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="profile-name" className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-[#604638]/20 bg-[#FAF4EC]/85 px-3.5 py-2.5 text-sm text-[#2C1E17] outline-none focus:border-[#604638]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A362B]">Email</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full cursor-not-allowed rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/60 px-3.5 py-2.5 text-sm text-[#6E5649]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A362B]">
                Account Created
              </label>
              <p className="rounded-xl border border-[#604638]/15 bg-[#FAF4EC]/60 px-3.5 py-2.5 text-xs text-[#4A362B]">
                {user?.created_at ? new Date(user.created_at).toLocaleString() : '—'}
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-[#9E3A33]/35 bg-[#FDF0EE] px-3.5 py-2.5 text-xs text-[#9E3A33]">
                {error}
              </div>
            )}

            {saved && (
              <div className="flex items-center gap-2 rounded-xl border border-[#2F6B4F]/30 bg-[#EDF5F0] px-3.5 py-2.5 text-xs text-[#2F6B4F]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2F6B4F]" />
                <span>Profile updated successfully.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#604638] to-[#7A5947] px-5 py-2.5 text-sm font-semibold text-[#FFFDF9]"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
