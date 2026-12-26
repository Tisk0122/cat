"use client"

import type React from "react"
import { useState } from "react"
import { doc, updateDoc } from "firebase/firestore"
import { db } from "@/lib/firebase"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Target } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { LIMITS, isValidWeight } from "@/lib/validation"

interface SetTargetDialogProps {
  open: boolean
  onClose: () => void
  catId: string
  currentTarget?: number | null
  onSuccess: (targetWeight: number | null) => void
}

export function SetTargetDialog({ open, onClose, catId, currentTarget, onSuccess }: SetTargetDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : onClose())}>
      {open ? (
        <SetTargetForm catId={catId} currentTarget={currentTarget} onClose={onClose} onSuccess={onSuccess} />
      ) : null}
    </Dialog>
  )
}

function SetTargetForm({
  catId,
  currentTarget,
  onClose,
  onSuccess,
}: {
  catId: string
  currentTarget?: number | null
  onClose: () => void
  onSuccess: (targetWeight: number | null) => void
}) {
  const { toast } = useToast()
  const [targetWeight, setTargetWeight] = useState(currentTarget != null ? currentTarget.toString() : "")
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const trimmed = targetWeight.trim()
    const weightValue = trimmed ? Number.parseFloat(trimmed) : null
    if (weightValue !== null && !isValidWeight(weightValue)) {
      toast({
        title: "入力エラー",
        description: `目標体重は 0 より大きく ${LIMITS.weightMaxKg} kg 以下で入力してください`,
        variant: "destructive",
      })
      return
    }

    setSubmitting(true)

    try {
      await updateDoc(doc(db, "cats", catId), {
        targetWeight: weightValue,
      })

      toast({
        title: weightValue ? "目標体重を設定しました" : "目標体重を解除しました",
        description: weightValue ? `${weightValue.toFixed(2)} kg に設定しました` : "目標体重を未設定にしました",
      })
      onSuccess(weightValue)
      onClose()
    } catch (error) {
      console.error("Error setting target:", error)
      toast({
        title: "エラーが発生しました",
        description: "目標体重の設定に失敗しました",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DialogContent className="w-[95vw] sm:max-w-md">
      <form onSubmit={handleSubmit}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Target className="h-5 w-5" aria-hidden="true" />
            目標体重を設定
          </DialogTitle>
          <DialogDescription>目標体重を設定すると、グラフに目標線が表示されます</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="target">目標体重 (kg)</Label>
            <Input
              id="target"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={LIMITS.weightMaxKg}
              value={targetWeight}
              onChange={(e) => setTargetWeight(e.target.value)}
              placeholder="例: 4.5（空白で解除）"
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            キャンセル
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "設定中..." : "設定"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
