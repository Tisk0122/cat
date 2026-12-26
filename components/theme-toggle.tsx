"use client"

import { useTheme } from "next-themes"
import { Monitor, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"

const THEMES = ["system", "light", "dark"] as const

const LABELS: Record<(typeof THEMES)[number], string> = {
  system: "端末の設定",
  light: "ライト",
  dark: "ダーク",
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()

  const current = (THEMES.find((value) => value === theme) ?? "system") as (typeof THEMES)[number]
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]
  const Icon = current === "light" ? Sun : current === "dark" ? Moon : Monitor

  return (
    <Button
      variant="outline"
      size="icon"
      className="w-9 h-9"
      onClick={() => setTheme(next)}
      aria-label={`表示テーマ: ${LABELS[current]}（押すと${LABELS[next]}に切替）`}
      title={`表示テーマ: ${LABELS[current]}`}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
    </Button>
  )
}
