"use client";

import { Moon, Sun } from "lucide-react";
import { setTheme, useTheme } from "@/lib/theme";
import { IconButton } from "./ui/button";

export const ThemeToggle = ({ className }: { className?: string }) => {
  const theme = useTheme();
  if (theme === null) {
    return <span aria-hidden className={`inline-block size-10 ${className ?? ""}`} />;
  }
  const next = theme === "dark" ? "light" : "dark";
  return (
    <IconButton
      label={next === "light" ? "Açık temaya geç" : "Koyu temaya geç"}
      onClick={() => setTheme(next)}
      className={className}
    >
      {theme === "dark" ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
    </IconButton>
  );
};
