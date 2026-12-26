"use client"

import type React from "react"

import { useState } from "react"
import { collection, addDoc, doc, updateDoc, getDocs, query, where, Timestamp } from "firebase/firestore"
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
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { getDayRange, parseLocalDate, todayLocalString, toLocalDateString } from "@/lib/date"
import { LIMITS, isValidWeight } from "@/lib/validation"
import { refreshCatLatestWeight } from "@/lib/cats"
import type { WeightRecord } from "@/lib/types"

interface AddWeightDialogProps {
  open: boolean
  onClose: () => void
  catId: string
  onSuccess: () => void
  /** 指定すると編集モードになる */
  record?: WeightRecord | null
}

function initialDate(record?: WeightRecord | null): string {
  if (!record) return todayLocalString()
  try {
    return toLocalDateString(record.date.toDate())
  } catch {
    return todayLocalString()
  }
}

export function AddWeightDialog({ open, onClose, catId, onSuccess, record }: AddWeightDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : onClose())}>
      {open ? <AddWeightForm catId={catId} record={record} onClose={onClose} onSuccess={onSuccess} /> : null}
    </Dialog>
  )
}

function AddWeightForm({
  catId,
  record,
  onClose,
  onSuccess,
}: {
  catId: string
  record?: WeightRecord | null
  onClose: () => void
  onSuccess: () => void
}) {
  const { toast } = useToast()
  const [weight, setWeight] = useState(record ? record.weight.toString() : "")
  const [date, setDate] = useState(initialDate(record))
  const [note, setNote] = useState(record?.note ?? "")
  const [submitting, setSubmitting] = useState(false)

  const isEditing = Boolean(record)
  const today = todayLocalString()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const weightValue = Number.parseFloat(weight)
    if (!isValidWeight(weightValue)) {
      toast({
        title: "入力エラー",
        description: `体重は 0 より大きく ${LIMITS.weightMaxKg} kg 以下で入力してください`,
        variant: "destructive",
      })
      return
    }
    if (!date || date > today) {
      toast({
        title: "入力エラー",
        description: "日付は今日以前を指定してください",
        variant: "destructive",
      })
      return
    }
    if (note.trim().length > LIMITS.note) {
      toast({
        title: "入力エラー",
        description: `メモは${LIMITS.note}文字以内で入力してください`,
        variant: "destructive",
      })
      return
    }

    setSubmitting(true)

    try {
      const { start, end } = getDayRange(date)
      const duplicateQuery = query(
        collection(db, "weights"),
        where("catId", "==", catId),
        where("date", ">=", Timestamp.fromDate(start)),
        where("date", "<", Timestamp.fromDate(end)),
      )
      const duplicateSnapshot = await getDocs(duplicateQuery)
      const duplicate = duplicateSnapshot.docs.find((d) => d.id !== record?.id)

      if (duplicate) {
        toast({
          title: "同じ日付の記録があります",
          description: "この日付の記録はすでにあります。記録一覧から編集してください。",
          variant: "destructive",
        })
        return
      }

      const selectedDate = parseLocalDate(date)
      const noteValue = note.trim() || null

      if (record) {
        await updateDoc(doc(db, "weights", record.id), {
          weight: weightValue,
          date: Timestamp.fromDate(selectedDate),
          note: noteValue,
        })
      } else {
        await addDoc(collection(db, "weights"), {
          catId,
          weight: weightValue,
          date: Timestamp.fromDate(selectedDate),
          note: noteValue,
          createdAt: Timestamp.now(),
        })
      }

      // 一覧表示用の最新体重を更新する（失敗しても記録自体は保存済み）
      try {
        await refreshCatLatestWeight(catId)
      } catch (syncError) {
        console.error("Error syncing latest weight:", syncError)
      }

      toast({
        title: record ? "体重記録を更新しました" : "体重を記録しました",
        description: `${weightValue.toFixed(2)} kg を${record ? "更新" : "記録"}しました`,
      })

      onSuccess()
    } catch (error) {
      console.error("Error saving weight:", error)
      toast({
        title: "エラーが発生しました",
        description: "体重の保存に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DialogContent className="w-[95vw] sm:max-w-md max-h-[90vh] overflow-y-auto px-4 sm:px-6">
      <form onSubmit={handleSubmit}>
        <DialogHeader>
          <DialogTitle className="text-base sm:text-lg md:text-xl">
            {isEditing ? "体重記録を編集" : "体重を記録"}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {isEditing ? "記録した体重・日付・メモを修正できます" : "測った体重を入力してください"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 sm:space-y-4 py-3 sm:py-4">
          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="weight" className="text-xs sm:text-sm">
              体重 (kg) *
            </Label>
            <Input
              id="weight"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={LIMITS.weightMaxKg}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="例: 4.5"
              required
              className="text-sm sm:text-base h-9 sm:h-10"
            />
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="weight-date" className="text-xs sm:text-sm">
              日付 *
            </Label>
            <Input
              id="weight-date"
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
              required
              className="text-sm sm:text-base h-9 sm:h-10"
            />
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="weight-note" className="text-xs sm:text-sm">
              メモ（任意）
            </Label>
            <Textarea
              id="weight-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例: 元気に遊んでいた"
              rows={3}
              maxLength={LIMITS.note}
              className="text-sm resize-none"
            />
            <p className="text-xs text-muted-foreground text-right">
              {note.length}/{LIMITS.note}
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 sm:flex-initial bg-transparent text-xs sm:text-sm h-9 sm:h-10"
          >
            キャンセル
          </Button>
          <Button type="submit" disabled={submitting} className="flex-1 sm:flex-initial text-xs sm:text-sm h-9 sm:h-10">
            {submitting ? "保存中..." : isEditing ? "保存" : "記録"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
