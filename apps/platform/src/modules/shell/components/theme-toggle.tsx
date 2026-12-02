import { Button } from "@mux/ui/button";
import { IconMoon, IconSun } from "@tabler/icons-react";
import { useTheme } from "../hooks/use-theme";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const nextLabel = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={nextLabel}
      title={nextLabel}
      onClick={toggleTheme}
      className={`overflow-hidden ${className}`}
    >
      <span className="relative flex size-4 items-center justify-center">
        <IconSun
          size={16}
          stroke={1.75}
          className={`absolute transition-[transform,opacity] duration-300 ease-out ${theme === "dark" ? "rotate-0 opacity-100" : "-rotate-90 opacity-0"}`}
        />
        <IconMoon
          size={16}
          stroke={1.75}
          className={`absolute transition-[transform,opacity] duration-300 ease-out ${theme === "light" ? "rotate-0 opacity-100" : "rotate-90 opacity-0"}`}
        />
      </span>
    </Button>
  );
}
