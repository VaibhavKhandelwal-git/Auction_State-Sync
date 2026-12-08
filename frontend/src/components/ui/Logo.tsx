import { Link } from "react-router";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

const sizeClasses = {
  sm: "text-xl",
  md: "text-2xl",
  lg: "text-4xl",
};

// lowercase bold wordmark — the brand is "grabit", not an icon
const Logo = ({ className = "", size = "md" }: LogoProps) => {
  return (
    <Link
      to="/"
      className={`font-display font-black tracking-tight text-ink hover:text-accent transition-colors ${sizeClasses[size]} ${className}`}
      aria-label="grabit — go to homepage"
    >
      grabit
    </Link>
  );
};

export default Logo;
