import { Sun, Moon, Monitor } from "lucide-react";
import { useThemeStore, type ThemeMode } from "../../store/useThemeStore";

const options: { value: ThemeMode; icon: React.ReactNode; label: string }[] = [
  { value: "light", icon: <Sun className="size-4" />, label: "Light" },
  { value: "dark", icon: <Moon className="size-4" />, label: "Dark" },
  { value: "system", icon: <Monitor className="size-4" />, label: "System" },
];

const ThemeToggle = () => {
  const { mode, setMode } = useThemeStore();

  return (
    <div
      className="flex items-center rounded-lg border border-line bg-surface-2 p-0.5"
      role="group"
      aria-label="Color theme"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          onClick={() => setMode(opt.value)}
          aria-label={opt.label}
          aria-pressed={mode === opt.value}
          className={`flex items-center justify-center rounded-md p-1.5 transition-colors
            ${
              mode === opt.value
                ? "bg-accent text-accent-ink"
                : "text-muted hover:text-ink"
            }`}
        >
          {opt.icon}
        </button>
      ))}
    </div>
  );
};

export default ThemeToggle;
