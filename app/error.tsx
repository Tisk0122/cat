"use client"

import { useEffect } from "react"
import { AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Page error:", error)
  }, [error])

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md text-center space-y-4">
        <div className="inline-flex items-center justify-center p-4 bg-destructive/10 rounded-2xl text-destructive">
          <AlertCircle className="w-8 h-8" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold">エラーが発生しました</h1>
        <p className="text-sm text-muted-foreground">
          ページの表示中に問題が起きました。もう一度お試しください。
        </p>
        <Button onClick={reset}>再読み込み</Button>
      </div>
    </div>
  )
}
