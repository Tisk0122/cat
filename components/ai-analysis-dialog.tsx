"use client"

import { useCallback, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { AlertCircle, Loader2, Sparkles } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { auth } from "@/lib/firebase"
import ReactMarkdown from "react-markdown"
import type { CatData, WeightRecord } from "@/lib/types"

interface AIAnalysisDialogProps {
  open: boolean
  onClose: () => void
  weights: WeightRecord[]
  catData: CatData
}

function buildCacheKey(catData: CatData, weights: WeightRecord[]): string {
  const latest = weights[0]
  const latestTime = latest?.date?.toDate ? latest.date.toDate().getTime() : 0
  return `ai-analysis:${catData.id}:${weights.length}:${latest?.weight ?? 0}:${latestTime}:${catData.targetWeight ?? ""}`
}

function readCache(catData: CatData, weights: WeightRecord[]): string | null {
  try {
    return sessionStorage.getItem(buildCacheKey(catData, weights))
  } catch {
    return null
  }
}

export function AIAnalysisDialog({ open, onClose, weights, catData }: AIAnalysisDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : onClose())}>
      {open ? <AIAnalysisContent weights={weights} catData={catData} onClose={onClose} /> : null}
    </Dialog>
  )
}

function AIAnalysisContent({
  weights,
  catData,
  onClose,
}: {
  weights: WeightRecord[]
  catData: CatData
  onClose: () => void
}) {
  const [analysis, setAnalysis] = useState<string | null>(() => readCache(catData, weights))
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()

  const handleAnalyze = useCallback(async () => {
    setLoading(true)
    try {
      const currentUser = auth.currentUser
      if (!currentUser) {
        throw new Error("ログインが必要です")
      }
      const idToken = await currentUser.getIdToken()

      const payload = {
        weights: weights.map((w) => ({
          weight: w.weight,
          date: w.date,
        })),
        catData: {
          name: catData.name,
          breed: catData.breed ?? null,
          gender: catData.gender ?? null,
          birthDate: catData.birthDate ?? null,
          isNeutered: catData.isNeutered ?? null,
          targetWeight: catData.targetWeight ?? null,
        },
      }

      const response = await fetch("/api/analyze-weight", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      })

      let data: { analysis?: string; error?: string } = {}
      try {
        data = await response.json()
      } catch {
        data = {}
      }

      if (!response.ok || !data.analysis) {
        throw new Error(data.error || "分析に失敗しました")
      }

      setAnalysis(data.analysis)
      try {
        sessionStorage.setItem(buildCacheKey(catData, weights), data.analysis)
      } catch {
        // 保存できなくても結果は表示する
      }
    } catch (error) {
      console.error("Error analyzing:", error)
      toast({
        title: "エラーが発生しました",
        description: error instanceof Error && error.message ? error.message : "分析に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [catData, weights, toast])

  return (
    <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[85vh] overflow-y-auto px-4 sm:px-6">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-base sm:text-lg md:text-xl">
          <Sparkles className="w-4 sm:w-5 h-4 sm:h-5 text-primary flex-shrink-0" aria-hidden="true" />
          <span>AI健康分析</span>
        </DialogTitle>
        <DialogDescription className="text-xs sm:text-sm">
          Gemini AIが猫の体重データを分析し、健康管理の参考情報を提供します
        </DialogDescription>
      </DialogHeader>

      {!analysis && !loading && (
        <div className="py-4 sm:py-6 md:py-8 text-center">
          <div className="mb-3 sm:mb-4 flex justify-center">
            <div className="w-12 sm:w-14 md:w-16 h-12 sm:h-14 md:h-16 bg-primary/10 rounded-full flex items-center justify-center">
              <Sparkles className="w-6 sm:w-7 md:w-8 h-6 sm:h-7 md:h-8 text-primary" aria-hidden="true" />
            </div>
          </div>
          <p className="text-xs sm:text-sm md:text-base text-muted-foreground mb-4 sm:mb-6 px-2 sm:px-4">
            AIが体重データを分析し、健康状態と推奨事項を提供します
          </p>
          <Button
            onClick={handleAnalyze}
            size="lg"
            className="h-10 sm:h-11 md:h-12 text-xs sm:text-sm md:text-base"
            disabled={loading}
          >
            <Sparkles className="w-3 sm:w-4 h-3 sm:h-4" aria-hidden="true" />
            分析を開始
          </Button>
          <p className="mt-4 text-xs text-muted-foreground px-2 sm:px-6">
            この分析は参考情報です。健康上の問題が心配なときは獣医師に相談してください。
          </p>
        </div>
      )}

      {loading && (
        <div className="py-6 sm:py-8 text-center" role="status">
          <Loader2 className="w-6 sm:w-8 h-6 sm:h-8 animate-spin mx-auto mb-3 sm:mb-4 text-primary" aria-hidden="true" />
          <p className="text-xs sm:text-sm md:text-base text-muted-foreground">分析中...</p>
        </div>
      )}

      {analysis && (
        <div className="space-y-3 sm:space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs sm:text-sm text-amber-900 dark:text-amber-100">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p>この分析は参考情報です。病気の診断ではありません。気になる症状があるときは獣医師に相談してください。</p>
          </div>
          <div className="bg-card border rounded-xl p-4 sm:p-6 text-sm leading-relaxed prose prose-neutral max-w-none dark:prose-invert prose-headings:text-foreground prose-p:text-muted-foreground overflow-auto shadow-inner">
            <ReactMarkdown
              components={{
                h1: ({ node: _node, ...props }) => (
                  <h2 className="text-lg sm:text-xl font-bold mt-6 mb-4 pb-2 border-b flex items-center gap-2" {...props} />
                ),
                h2: ({ node: _node, ...props }) => (
                  <h3 className="text-base sm:text-lg font-bold mt-5 mb-3 text-primary" {...props} />
                ),
                h3: ({ node: _node, ...props }) => <h4 className="text-sm sm:text-base font-bold mt-4 mb-2" {...props} />,
                ul: ({ node: _node, ...props }) => <ul className="list-disc list-inside space-y-2 my-4" {...props} />,
                ol: ({ node: _node, ...props }) => <ol className="list-decimal list-inside space-y-2 my-4" {...props} />,
                li: ({ node: _node, ...props }) => <li className="text-sm sm:text-base" {...props} />,
                p: ({ node: _node, ...props }) => <p className="my-3 text-sm sm:text-base leading-relaxed" {...props} />,
                hr: ({ node: _node, ...props }) => <hr className="my-6 border-muted" {...props} />,
                blockquote: ({ node: _node, ...props }) => (
                  <blockquote
                    className="border-l-4 border-primary/30 pl-4 italic my-4 bg-primary/5 py-2 rounded-r-lg text-sm"
                    {...props}
                  />
                ),
                table: ({ node: _node, ...props }) => (
                  <div className="overflow-x-auto my-4">
                    <table className="min-w-full border-collapse border border-border text-sm" {...props} />
                  </div>
                ),
                th: ({ node: _node, ...props }) => (
                  <th className="border border-border bg-muted/50 p-2 text-left font-bold" {...props} />
                ),
                td: ({ node: _node, ...props }) => <td className="border border-border p-2" {...props} />,
              }}
            >
              {analysis}
            </ReactMarkdown>
          </div>
          <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3">
            <Button
              onClick={handleAnalyze}
              variant="outline"
              disabled={loading}
              className="w-full sm:w-auto h-9 sm:h-10 bg-transparent text-xs sm:text-sm"
            >
              {loading ? "再分析中..." : "再分析"}
            </Button>
            <Button onClick={onClose} className="w-full sm:w-auto h-9 sm:h-10 text-xs sm:text-sm">
              閉じる
            </Button>
          </div>
        </div>
      )}
    </DialogContent>
  )
}
