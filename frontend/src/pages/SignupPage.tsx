import { useState, useEffect, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import Logo from "../components/ui/Logo";
import Button from "../components/ui/Button";
import ThemeToggle from "../components/ui/ThemeToggle";
import { useAuthStore } from "../store/useAuthStore";

const SignupPage = () => {
  const navigate = useNavigate();
  const { signup, isSigningUp, authUser } = useAuthStore();

  const [form, setForm] = useState({ fullName: "", username: "", email: "", password: "" });
  const [showPw, setShowPw] = useState(false);

  useEffect(() => {
    if (authUser) navigate("/");
  }, [authUser, navigate]);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    signup({
      fullName: form.fullName.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      password: form.password,
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <div className="flex items-center justify-between px-6 py-4">
        <Logo size="md" />
        <ThemeToggle />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm animate-fade-up rounded-2xl border border-line bg-surface p-8 shadow-sm">
          <div className="mb-8 text-center">
            <h1 className="font-display text-3xl font-black text-ink">Join grabit</h1>
            <p className="mt-1.5 text-sm text-muted">YOUR NEXT GREAT FIND AWAITS.</p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {([
              { name: "fullName", label: "Full name", type: "text", placeholder: "Alex Johnson", autoComplete: "name" },
              { name: "username", label: "Username", type: "text", placeholder: "alexj", autoComplete: "username" },
              { name: "email", label: "Email", type: "email", placeholder: "you@example.com", autoComplete: "email" },
            ] as const).map(({ name, label, type, placeholder, autoComplete }) => (
              <div key={name} className="flex flex-col gap-1.5">
                <label className="text-xs font-medium uppercase tracking-widest text-muted">
                  {label}
                </label>
                <input
                  type={type}
                  name={name}
                  value={form[name]}
                  onChange={handleChange}
                  placeholder={placeholder}
                  required
                  autoComplete={autoComplete}
                  className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none transition-colors"
                />
              </div>
            ))}

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-widest text-muted">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Min. 6 characters"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 pr-10 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink transition-colors"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" loading={isSigningUp} size="lg" className="mt-1 w-full">
              {isSigningUp ? "Creating account…" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-accent hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default SignupPage;
