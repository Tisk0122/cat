"use client"

import { useEffect, useState } from "react"
import { doc, getDoc, writeBatch, Timestamp } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { generateShareToken } from "@/lib/share"
import { buildShareSnapshot, syncShareSnapshot } from "@/lib/cats"
import type { CatData } from "@/lib/types"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Check, Copy, Link2, RefreshCw, Share2, Trash2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

interface ShareDialogProps {
  open: boolean
  onClose: () => void
  catId: string
  catName: string
}

export function ShareDialog({ open, onClose, catId, catName }: ShareDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? undefined : onClose())}>
      {open ? <ShareContent catId={catId} catName={catName} onClose={onClose} /> : null}
    </Dialog>
  )
}

function ShareContent({ catId, catName, onClose }: { catId: string; catName: string; onClose: () => void }) {
  const { toast } = useToast()
  const [shareToken, setShareToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [copied, setCopied] = useState(false)
  const [canShare] = useState(() => typeof navigator !== "undefined" && !!navigator.share)
  const [showRevokeDialog, setShowRevokeDialog] = useState(false)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const catDoc = await getDoc(doc(db, "cats", catId))
        if (!catDoc.exists()) {
          throw new Error("cat not found")
        }
        const catData = catDoc.data() as Partial<CatData>
        const token: string | null = catData.shareToken ?? null
        if (token) {
          // 共有ドキュメントの公開情報を最新にする（旧データはここで移行される）
          await syncShareSnapshot(token, catId, buildShareSnapshot(catData))
        }
        if (!cancelled) setShareToken(token)
      } catch (error) {
        console.error("Error loading share token:", error)
        if (!cancelled) {
          toast({
            title: "エラーが発生しました",
            description: "共有URLの読み込みに失敗しました",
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

  const getShareUrl = () => {
    if (!shareToken || typeof window === "undefined") return ""
    return `${window.location.origin}/share/${shareToken}`
  }

  const createNewToken = async (oldToken: string | null) => {
    const catDoc = await getDoc(doc(db, "cats", catId))
    if (!catDoc.exists()) {
      throw new Error("cat not found")
    }
    const snapshot = buildShareSnapshot(catDoc.data() as Partial<CatData>)
    const token = generateShareToken()
    const now = Timestamp.now()
    const batch = writeBatch(db)
    if (oldToken) {
      batch.delete(doc(db, "shares", oldToken))
    }
    // 公開情報だけを保存する
    batch.set(doc(db, "shares", token), { catId, ...snapshot, createdAt: now, updatedAt: now })
    batch.update(doc(db, "cats", catId), { shareToken: token })
    await batch.commit()
    return token
  }

  const handleCreate = async () => {
    setWorking(true)
    try {
      const token = await createNewToken(null)
      setShareToken(token)
      toast({
        title: "共有リンクを作成しました",
        description: "URLを知っている人は誰でも閲覧できます",
      })
    } catch (error) {
      console.error("Error creating share link:", error)
      toast({
        title: "エラーが発生しました",
        description: "共有URLの作成に失敗しました",
        variant: "destructive",
      })
    } finally {
      setWorking(false)
    }
  }

  const handleRegenerate = async () => {
    if (!shareToken) return
    setWorking(true)
    try {
      const token = await createNewToken(shareToken)
      setShareToken(token)
      setCopied(false)
      toast({
        title: "共有リンクを再発行しました",
        description: "古いURLは使えなくなりました",
      })
    } catch (error) {
      console.error("Error regenerating share link:", error)
      toast({
        title: "エラーが発生しました",
        description: "共有URLの再発行に失敗しました",
        variant: "destructive",
      })
    } finally {
      setWorking(false)
    }
  }

  const handleRevoke = async () => {
    if (!shareToken) return
    setWorking(true)
    try {
      const batch = writeBatch(db)
      batch.delete(doc(db, "shares", shareToken))
      batch.update(doc(db, "cats", catId), { shareToken: null })
      await batch.commit()
      setShareToken(null)
      setCopied(false)
      toast({
        title: "共有を停止しました",
        description: "共有URLは使えなくなりました",
      })
    } catch (error) {
      console.error("Error revoking share link:", error)
      toast({
        title: "エラーが発生しました",
        description: "共有の停止に失敗しました",
        variant: "destructive",
      })
    } finally {
      setWorking(false)
      setShowRevokeDialog(false)
    }
  }

  const handleCopy = async () => {
    const url = getShareUrl()
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast({
        title: "コピーしました",
        description: "共有URLをクリップボードにコピーしました",
      })
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error("Error copying to clipboard:", error)
      toast({
        title: "エラーが発生しました",
        description: "クリップボードへのコピーに失敗しました",
        variant: "destructive",
      })
    }
  }

  const handleShare = async () => {
    const url = getShareUrl()
    if (!url) return
    const shareData = {
      title: `${catName}の体重記録`,
      text: `${catName}の体重記録をチェックしてね！`,
      url,
    }

    if (navigator.share) {
      try {
        await navigator.share(shareData)
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          console.error("Error sharing:", error)
          handleCopy()
        }
      }
    } else {
      handleCopy()
    }
  }

  return (
    <>
      <DialogContent className="w-[95vw] sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{catName}の記録を共有</DialogTitle>
          <DialogDescription>URLを知っている人は誰でも体重記録を閲覧できます</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {loading ? (
            <div className="flex justify-center py-4" role="status" aria-label="読み込み中">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : !shareToken ? (
            <div className="text-center space-y-4 py-2">
              <p className="text-sm text-muted-foreground">共有リンクはまだ作成されていません。</p>
              <Button onClick={handleCreate} disabled={working}>
                <Link2 className="w-4 h-4" aria-hidden="true" />
                {working ? "作成中..." : "共有リンクを作成"}
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="share-url">共有URL</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex gap-2 flex-1">
                    <Input id="share-url" value={getShareUrl()} readOnly className="flex-1" />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCopy}
                      className="shrink-0 bg-transparent"
                      aria-label="共有URLをコピー"
                    >
                      {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                    </Button>
                  </div>
                  {canShare && (
                    <Button type="button" onClick={handleShare} className="w-full sm:w-auto">
                      <Share2 className="w-4 h-4" aria-hidden="true" />
                      共有する
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <Button type="button" variant="outline" onClick={handleRegenerate} disabled={working} className="bg-transparent">
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  URLを再発行
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRevokeDialog(true)}
                  disabled={working}
                  className="text-destructive hover:text-destructive bg-transparent"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  共有を停止
                </Button>
              </div>

              <div className="bg-muted p-3 sm:p-4 rounded-lg">
                <p className="text-xs sm:text-sm text-muted-foreground">
                  <strong>注意:</strong> このURLを知っている人は誰でも{catName}の体重記録（メモを含む）を見ることができます。
                  新しい記録を追加することはできません。共有をやめたいときは「共有を停止」を押してください。
                </p>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button onClick={onClose}>閉じる</Button>
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={showRevokeDialog} onOpenChange={setShowRevokeDialog}>
        <AlertDialogContent className="w-[90vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>共有を停止しますか？</AlertDialogTitle>
            <AlertDialogDescription>
              現在の共有URLは使えなくなります。共有を再開する場合は新しいURLを作成してください。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working}>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleRevoke()
              }}
              disabled={working}
              className="bg-destructive"
            >
              {working ? "停止中..." : "共有を停止"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
