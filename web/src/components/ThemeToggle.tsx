import { useState } from "react";

type Theme = "system" | "light" | "dark";

/** localStorage key, also read by the inline script of index.html so that the page opens in the right theme */
const STORAGE_KEY = "theme";
const NEXT: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<Theme, string> = {
  system: "Thème du système",
  light: "Thème clair",
  dark: "Thème sombre",
};

function currentTheme(): Theme {
  const theme = document.documentElement.dataset.theme;
  return theme === "light" || theme === "dark" ? theme : "system";
}

function apply(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") {
    delete root.dataset.theme;
    localStorage.removeItem(STORAGE_KEY);
  } else {
    root.dataset.theme = theme;
    localStorage.setItem(STORAGE_KEY, theme);
  }
}

const Icon = ({ theme }: { theme: Theme }) => (
  <svg
    viewBox="0 0 16 16"
    width="16"
    height="16"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
  >
    {theme === "light" && (
      <>
        <circle cx="8" cy="8" r="3" />
        <path
          d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1"
          strokeLinecap="round"
        />
      </>
    )}
    {theme === "dark" && (
      <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7Z" strokeLinejoin="round" />
    )}
    {theme === "system" && (
      <>
        <circle cx="8" cy="8" r="6" />
        <path d="M8 2a6 6 0 0 1 0 12Z" fill="currentColor" />
      </>
    )}
  </svg>
);

/** Cycles system → light → dark; the choice is kept for the next visits. */
export function ThemeToggle({ className }: { className?: string | undefined }) {
  const [theme, setTheme] = useState(currentTheme);
  const next = NEXT[theme];
  return (
    <button
      type="button"
      className={className}
      title={`${LABEL[theme]} : passer au ${LABEL[next].toLowerCase()}`}
      aria-label={`${LABEL[theme]}, passer au ${LABEL[next].toLowerCase()}`}
      onClick={() => {
        apply(next);
        setTheme(next);
      }}
    >
      <Icon theme={theme} />
    </button>
  );
}
