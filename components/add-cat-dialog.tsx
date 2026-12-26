"use client"

import type React from "react"

import { useState } from "react"
import { useAuth } from "@/lib/auth-context"
import { collection, addDoc, doc, updateDoc, Timestamp } from "firebase/firestore"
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { todayLocalString } from "@/lib/date"
import { LIMITS } from "@/lib/validation"
import { buildShareSnapshot, syncShareSnapshot } from "@/lib/cats"
import type { CatData } from "@/lib/types"

interface AddCatDialogProps {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  /** 指定すると編集モードになる */
  cat?: CatData | null
}

export function AddCatDialog({ open, onClose, onSuccess, cat }: AddCatDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : onClose())}>
      {open ? <AddCatForm cat={cat} onClose={onClose} onSuccess={onSuccess} /> : null}
    </Dialog>
  )
}

function AddCatForm({
  cat,
  onClose,
  onSuccess,
}: {
  cat?: CatData | null
  onClose: () => void
  onSuccess: () => void
}) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [name, setName] = useState(cat?.name ?? "")
  const [breed, setBreed] = useState(cat?.breed ?? "")
  const [gender, setGender] = useState<"male" | "female" | "">(cat?.gender ?? "")
  const [birthDate, setBirthDate] = useState(cat?.birthDate ?? "")
  const [isNeutered, setIsNeutered] = useState<"yes" | "no" | "">(
    cat?.isNeutered === true ? "yes" : cat?.isNeutered === false ? "no" : "",
  )
  const [submitting, setSubmitting] = useState(false)

  const isEditing = Boolean(cat)
  const today = todayLocalString()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const trimmedName = name.trim()
    if (!user || !trimmedName) {
      toast({
        title: "入力エラー",
        description: "名前を入力してください",
        variant: "destructive",
      })
      return
    }
    if (trimmedName.length > LIMITS.catName) {
      toast({
        title: "入力エラー",
        description: `名前は${LIMITS.catName}文字以内で入力してください`,
        variant: "destructive",
      })
      return
    }
    if (birthDate && birthDate > today) {
      toast({
        title: "入力エラー",
        description: "生年月日に未来の日付は指定できません",
        variant: "destructive",
      })
      return
    }

    setSubmitting(true)

    try {
      const payload = {
        name: trimmedName,
        breed: breed.trim() || null,
        gender: gender || null,
        birthDate: birthDate || null,
        isNeutered: isNeutered === "" ? null : isNeutered === "yes",
      }

      if (cat) {
        if (cat.ownerId !== user.uid) {
          toast({
            title: "エラー",
            description: "この猫の情報を編集する権限がありません",
            variant: "destructive",
          })
          return
        }
        await updateDoc(doc(db, "cats", cat.id), payload)
        // 共有中の場合は共有ページの公開情報も更新する
        try {
          await syncShareSnapshot(
            cat.shareToken,
            cat.id,
            buildShareSnapshot({ name: payload.name, breed: payload.breed, targetWeight: cat.targetWeight ?? null }),
          )
        } catch (syncError) {
          console.error("Error syncing share snapshot:", syncError)
        }
        toast({
          title: "猫の情報を更新しました",
          description: `${trimmedName}の情報を保存しました`,
        })
      } else {
        await addDoc(collection(db, "cats"), {
          ...payload,
          ownerId: user.uid,
          collaborators: [],
          collaboratorIds: [],
          createdAt: Timestamp.now(),
        })
        toast({
          title: "猫を追加しました",
          description: `${trimmedName}の記録を開始しました`,
        })
      }

      onSuccess()
    } catch (error) {
      console.error("Error saving cat:", error)
      toast({
        title: "エラーが発生しました",
        description: isEditing
          ? "猫の情報の更新に失敗しました。もう一度お試しください。"
          : "猫の追加に失敗しました。もう一度お試しください。",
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
            {isEditing ? "猫の情報を編集" : "猫を追加"}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {isEditing ? "猫ちゃんの情報を変更できます" : "新しい猫ちゃんの情報を入力してください"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 sm:space-y-4 py-3 sm:py-4">
          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="cat-name" className="text-xs sm:text-sm">
              名前 *
            </Label>
            <Input
              id="cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例: たま"
              required
              maxLength={LIMITS.catName}
              className="text-sm sm:text-base h-9 sm:h-10"
            />
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="cat-breed" className="text-xs sm:text-sm">
              品種（任意）
            </Label>
            <Input
              id="cat-breed"
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder="例: スコティッシュフォールド"
              maxLength={LIMITS.breed}
              className="text-sm sm:text-base h-9 sm:h-10"
            />
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="cat-gender" className="text-xs sm:text-sm">
              性別（任意）
            </Label>
            <Select value={gender} onValueChange={(value) => setGender(value as "male" | "female" | "")}>
              <SelectTrigger id="cat-gender" className="text-sm sm:text-base h-9 sm:h-10">
                <SelectValue placeholder="選択してください" />
              </SelectTrigger>
              <SelectContent className="text-sm sm:text-base">
                <SelectItem value="male">オス</SelectItem>
                <SelectItem value="female">メス</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="cat-birthdate" className="text-xs sm:text-sm">
              生年月日（任意）
            </Label>
            <Input
              id="cat-birthdate"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              max={today}
              className="text-sm sm:text-base h-9 sm:h-10"
            />
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="cat-neutered" className="text-xs sm:text-sm">
              避妊・去勢手術（任意）
            </Label>
            <Select value={isNeutered} onValueChange={(value) => setIsNeutered(value as "yes" | "no" | "")}>
              <SelectTrigger id="cat-neutered" className="text-sm sm:text-base h-9 sm:h-10">
                <SelectValue placeholder="選択してください" />
              </SelectTrigger>
              <SelectContent className="text-sm sm:text-base">
                <SelectItem value="yes">済み</SelectItem>
                <SelectItem value="no">未実施</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 sm:flex-none bg-transparent text-xs sm:text-sm h-9 sm:h-10"
          >
            キャンセル
          </Button>
          <Button
            type="submit"
            disabled={submitting || !name.trim()}
            className="flex-1 sm:flex-none text-xs sm:text-sm h-9 sm:h-10"
          >
            {submitting ? "保存中..." : isEditing ? "保存" : "追加"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
