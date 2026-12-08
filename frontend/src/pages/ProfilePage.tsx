import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Camera, LayoutDashboard, LogOut, Save, UserRound, Wallet } from "lucide-react";
import toast from "react-hot-toast";
import PageShell from "../components/layout/PageShell";
import Button from "../components/ui/Button";
import ThemeToggle from "../components/ui/ThemeToggle";
import { updateProfile, updateProfilePicture } from "../api/users";
import { extractError, formatDate } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";

const ProfilePage = () => {
  const { authUser, updateAuthUser, logout } = useAuthStore();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState(authUser?.fullName ?? "");
  const [username, setUsername] = useState(authUser?.username ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authUser) return;
    setSaving(true);
    try {
      const updated = await updateProfile({ fullName: fullName.trim(), username: username.trim() });
      updateAuthUser(updated);
      toast.success("Profile updated.");
    } catch (error: unknown) {
      toast.error(extractError(error));
    } finally {
      setSaving(false);
    }
  };

  const uploadPicture = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file.");
      return;
    }
    setUploading(true);
    try {
      const updated = await updateProfilePicture(file);
      updateAuthUser(updated);
      toast.success("Profile photo updated.");
    } catch (error: unknown) {
      toast.error(extractError(error));
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    if (!useAuthStore.getState().authUser) navigate("/login", { replace: true });
  };

  return (
    <PageShell>
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Account settings</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Your profile</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-7">
            <div className="mb-6 flex items-center gap-4">
              <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} aria-label="Change profile picture" className="group relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2 transition hover:border-accent disabled:opacity-60">
                {authUser?.profilePicture ? <img src={authUser.profilePicture} alt={authUser.fullName} className="size-full object-cover" /> : <UserRound className="size-8 text-muted" />}
                <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 transition group-hover:opacity-100"><Camera className="size-5" /></span>
              </button>
              <div>
                <h2 className="font-display text-xl font-semibold">{authUser?.fullName}</h2>
                <p className="mt-1 text-sm text-muted">@{authUser?.username}</p>
                <button type="button" onClick={() => inputRef.current?.click()} className="mt-2 text-xs font-medium text-accent hover:underline">{uploading ? "Uploading…" : "Change profile photo"}</button>
                <input ref={inputRef} type="file" accept="image/*" onChange={uploadPicture} className="sr-only" />
              </div>
            </div>
            <form onSubmit={saveProfile} className="space-y-5 border-t border-line pt-6">
              <TextField label="Full name" value={fullName} onChange={setFullName} maxLength={100} required />
              <TextField label="Username" value={username} onChange={setUsername} minLength={3} maxLength={30} pattern="[A-Za-z0-9_]+" required />
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-medium">Email</label>
                <input id="email" value={authUser?.email ?? ""} readOnly className={`${inputClass} cursor-not-allowed opacity-70`} />
                <p className="mt-1.5 text-xs text-muted">Email changes aren’t supported from profile settings.</p>
              </div>
              <div className="flex justify-end border-t border-line pt-5">
                <Button type="submit" loading={saving}><Save className="size-4" /> Save changes</Button>
              </div>
            </form>
          </section>
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-7">
            <h2 className="font-display text-xl font-semibold">Appearance</h2>
            <p className="mt-1 text-sm text-muted">Choose light, dark, or follow your system setting.</p>
            <div className="mt-4"><ThemeToggle /></div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-line bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">Member since</p>
            <p className="mt-2 text-sm font-medium">{authUser?.createdAt ? formatDate(authUser.createdAt) : "—"}</p>
          </div>
          <Link to="/dashboard" className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 transition hover:border-accent">
            <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent"><LayoutDashboard className="size-5" /></span>
            <span className="flex-1"><span className="block text-sm font-medium">Dashboard</span><span className="mt-0.5 block text-xs text-muted">Auctions and activity</span></span>
          </Link>
          <Link to="/wallet" className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4 transition hover:border-accent">
            <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent"><Wallet className="size-5" /></span>
            <span className="flex-1"><span className="block text-sm font-medium">Wallet</span><span className="mt-0.5 block text-xs text-muted">Balance and transactions</span></span>
          </Link>
          <button type="button" onClick={handleLogout} className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-4 text-left text-negative transition hover:border-negative/50">
            <LogOut className="size-5" /><span className="text-sm font-medium">Log out</span>
          </button>
        </aside>
      </div>
    </PageShell>
  );
};

const inputClass = "w-full rounded-lg border border-line bg-bg px-3 py-3 text-sm text-ink outline-none transition focus:border-accent";

const TextField = ({ label, value, onChange, ...props }: { label: string; value: string; onChange: (value: string) => void; maxLength?: number; minLength?: number; pattern?: string; required?: boolean }) => (
  <div>
    <label htmlFor={label.toLowerCase().replaceAll(" ", "-")} className="mb-2 block text-sm font-medium">{label}</label>
    <input id={label.toLowerCase().replaceAll(" ", "-")} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} {...props} />
  </div>
);

export default ProfilePage;
