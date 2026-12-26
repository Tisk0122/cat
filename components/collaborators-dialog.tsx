"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { doc, getDoc, updateDoc, arrayUnion, arrayRemove } from "firebase/firestore"
import { db, getUserById, getUserByEmail, type UserSummary } from "@/lib/firebase"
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
import { UserPlus, X } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { useToast } from "@/hooks/use-toast"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type { Collaborator, CatData } from "@/lib/types"

interface CollaboratorsDialogProps {
  open: boolean
  onClose: () => void
  catId: string
  catName: string
  ownerId: string
}

export function CollaboratorsDialog({ open, onClose, catId, catName, ownerId }: CollaboratorsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : onClose())}>
      {open ? <CollaboratorsContent catId={catId} catName={catName} ownerId={ownerId} onClose={onClose} /> : null}
    </Dialog>
  )
}

function CollaboratorsContent({
  catId,
  catName,
  ownerId,
  onClose,
}: {
  catId: string
  catName: string
  ownerId: string
  onClose: () => void
}) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [collaborators, setCollaborators] = useState<Collaborator[]>([])
  const [newUserId, setNewUserId] = useState("")
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [showRemoveDialog, setShowRemoveDialog] = useState(false)
  const [removingUserId, setRemovingUserId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const catDoc = await getDoc(doc(db, "cats", catId))
        if (catDoc.exists() && !cancelled) {
          const data = catDoc.data() as Partial<CatData>
          setCollaborators(data.collaborators ?? [])
        }
      } catch (error) {
        console.error("Error loading collaborators:", error)
        if (!cancelled) {
          toast({
            title: "エラーが発生しました",
            description: "共同編集者の読み込みに失敗しました",
            variant: "destructive",
          })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [catId, toast])

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault()

    const input = newUserId.trim()
    if (!input || !user) return

    setSubmitting(true)

    try {
      const isEmail = input.includes("@")
      const userToAdd: UserSummary | null = isEmail ? await getUserByEmail(input) : await getUserById(input)

      if (!userToAdd) {
        toast({
          title: "ユーザーが見つかりません",
          description:
            "入力されたユーザーIDまたはメールアドレスが正しくありません。一度このアプリにログインしたことのあるユーザーのみ追加できます。",
          variant: "destructive",
        })
        return
      }

      if (userToAdd.uid === ownerId) {
        toast({
          title: "追加できません",
          description: "この猫のオーナーはすでに編集できます。",
          variant: "destructive",
        })
        return
      }

      if (collaborators.some((c) => c.userId === userToAdd.uid)) {
        toast({
          title: "すでに追加されています",
          description: "このユーザーはすでに共同編集者として追加されています。",
        })
        return
      }

      const newCollaborator: Collaborator = {
        userId: userToAdd.uid,
        email: userToAdd.email,
        addedAt: new Date().toISOString(),
      }

      await updateDoc(doc(db, "cats", catId), {
        collaborators: arrayUnion(newCollaborator),
        collaboratorIds: arrayUnion(newCollaborator.userId),
      })

      setCollaborators((prev) => [...prev, newCollaborator])
      setNewUserId("")
      toast({
        title: "共同編集者を追加しました",
        description: `${newCollaborator.email}を共同編集者として追加しました`,
      })
    } catch (error) {
      console.error("Error adding collaborator:", error)
      toast({
        title: "エラーが発生しました",
        description: "共同編集者の追加に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleRemoveCollaboratorClick = (userId: string) => {
    setRemovingUserId(userId)
    setShowRemoveDialog(true)
  }

  const handleRemoveCollaborator = async () => {
    if (!removingUserId) return

    try {
      const collaboratorToRemove = collaborators.find((c) => c.userId === removingUserId)
      if (!collaboratorToRemove) return

      await updateDoc(doc(db, "cats", catId), {
        collaborators: arrayRemove(collaboratorToRemove),
        collaboratorIds: arrayRemove(collaboratorToRemove.userId),
      })

      setCollaborators((prev) => prev.filter((c) => c.userId !== removingUserId))
      toast({
        title: "削除しました",
        description: "共同編集者を削除しました",
      })
    } catch (error) {
      console.error("Error removing collaborator:", error)
      toast({
        title: "エラーが発生しました",
        description: "共同編集者の削除に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setShowRemoveDialog(false)
      setRemovingUserId(null)
    }
  }

  return (
    <>
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg md:text-xl">{catName}の共同編集者</DialogTitle>
          <DialogDescription className="text-xs md:text-sm">
            共同編集者は体重記録を追加・編集・削除できます。ユーザーIDまたはメールアドレスで追加してください。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <form onSubmit={handleAddCollaborator} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="userId" className="text-sm">
                ユーザーID / メールアドレス
              </Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  id="userId"
                  type="text"
                  value={newUserId}
                  onChange={(e) => setNewUserId(e.target.value)}
                  placeholder="例: user@example.com または user123"
                  maxLength={254}
                  className="flex-1 text-base h-11"
                />
                <Button type="submit" disabled={submitting || !newUserId.trim()} className="w-full sm:w-auto h-11">
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  {submitting ? "追加中..." : "追加"}
                </Button>
              </div>
            </div>
          </form>

          <div className="space-y-2">
            <Label className="text-sm">現在の共同編集者</Label>
            {loading ? (
              <div className="flex justify-center py-8" role="status" aria-label="読み込み中">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : collaborators.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p className="text-sm">まだ共同編集者がいません</p>
              </div>
            ) : (
              <div className="space-y-2">
                {collaborators.map((collaborator) => (
                  <div
                    key={collaborator.userId}
                    className="flex items-center justify-between p-3 border rounded-lg bg-muted/30"
                  >
                    <div className="flex-1 min-w-0 pr-2">
                      <p className="font-medium text-sm md:text-base break-words">{collaborator.email}</p>
                      <p className="text-xs text-muted-foreground">
                        追加日: {new Date(collaborator.addedAt).toLocaleDateString("ja-JP")}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveCollaboratorClick(collaborator.userId)}
                      className="flex-shrink-0 h-10 w-10 p-0"
                      aria-label={`${collaborator.email}を共同編集者から削除`}
                    >
                      <X className="w-5 h-5 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-amber-50 dark:bg-amber-950/30 p-3 sm:p-4 rounded-lg border border-amber-200 dark:border-amber-800">
            <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
              <strong>注意:</strong>{" "}
              共同編集者は体重記録を追加・編集・削除できますが、猫の情報の変更・削除・共有設定はオーナーだけができます。
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={onClose} className="w-full sm:w-auto h-11">
            閉じる
          </Button>
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={showRemoveDialog} onOpenChange={setShowRemoveDialog}>
        <AlertDialogContent className="max-w-[90vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base md:text-lg">共同編集者を削除しますか？</AlertDialogTitle>
            <AlertDialogDescription className="text-xs md:text-sm">
              このユーザーは{catName}の記録を閲覧・編集できなくなります。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0 flex-col sm:flex-row">
            <AlertDialogCancel className="w-full sm:w-auto h-11 m-0">キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleRemoveCollaborator()
              }}
              className="w-full sm:w-auto h-11 bg-destructive"
            >
              削除する
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
