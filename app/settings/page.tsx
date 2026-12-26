"use client"

import { useAuth } from "@/lib/auth-context"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Cat, ArrowLeft, Trash2, LogOut, Download, Monitor, Moon, Sun } from "lucide-react"
import Link from "next/link"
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
import {
  collection,
  query,
  where,
  getDocs,
  deleteDoc,
  doc,
  writeBatch,
  arrayRemove,
  orderBy,
} from "firebase/firestore"
import { db } from "@/lib/firebase"
import { deleteUser } from "firebase/auth"
import { useToast } from "@/hooks/use-toast"
import { CatLoader } from "@/components/cat-loader"
import { deleteCatWithData } from "@/lib/cats"
import { toLocalDateString, todayLocalString } from "@/lib/date"
import { LIMITS } from "@/lib/validation"
import type { CatData } from "@/lib/types"

const THEME_OPTIONS = [
  { value: "light", label: "ライト", icon: Sun },
  { value: "dark", label: "ダーク", icon: Moon },
  { value: "system", label: "端末の設定", icon: Monitor },
] as const

function csvEscape(value: string): string {
  const text = String(value ?? "")
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export default function SettingsPage() {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!loading && !user) {
      router.push("/")
    }
  }, [user, loading, router])

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <CatLoader />
      </div>
    )
  }

  return <SettingsContent />
}

function SettingsContent() {
  const { user, displayName, signOut, updateDisplayName } = useAuth()
  const router = useRouter()
  const { toast } = useToast()
  const { theme, setTheme } = useTheme()
  const [nameInput, setNameInput] = useState(displayName ?? "")
  const [savingName, setSavingName] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [showLogoutDialog, setShowLogoutDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const handleSaveName = async () => {
    const trimmed = nameInput.trim()
    if (!trimmed) {
      toast({
        title: "入力エラー",
        description: "表示名を入力してください",
        variant: "destructive",
      })
      return
    }
    if (trimmed.length > LIMITS.catName) {
      toast({
        title: "入力エラー",
        description: `表示名は${LIMITS.catName}文字以内で入力してください`,
        variant: "destructive",
      })
      return
    }

    setSavingName(true)
    try {
      await updateDisplayName(trimmed)
      toast({
        title: "表示名を更新しました",
        description: `表示名を「${trimmed}」に変更しました`,
      })
    } catch (error) {
      console.error("Error updating display name:", error)
      toast({
        title: "エラーが発生しました",
        description: "表示名の更新に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setSavingName(false)
    }
  }

  const handleExportCsv = async () => {
    if (!user) return

    setExporting(true)
    try {
      const catsSnapshot = await getDocs(
        query(collection(db, "cats"), where("ownerId", "==", user.uid)),
      )
      const rows: string[][] = [["猫の名前", "日付", "体重(kg)", "メモ"]]

      for (const catDoc of catsSnapshot.docs) {
        const cat = catDoc.data() as Partial<CatData>
        const weightsSnapshot = await getDocs(
          query(
            collection(db, "weights"),
            where("catId", "==", catDoc.id),
            orderBy("date", "asc"),
          ),
        )
        for (const weightDoc of weightsSnapshot.docs) {
          const data = weightDoc.data()
          const dateValue = data.date?.toDate ? toLocalDateString(data.date.toDate()) : ""
          rows.push([
            cat.name ?? "",
            dateValue,
            typeof data.weight === "number" ? data.weight.toFixed(2) : "",
            typeof data.note === "string" ? data.note : "",
          ])
        }
      }

      const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")
      // Excel で文字化けしないよう BOM を付ける
      const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `cat-weights-${todayLocalString()}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)

      toast({
        title: "エクスポートしました",
        description: "CSVファイルをダウンロードしました",
      })
    } catch (error) {
      console.error("Error exporting CSV:", error)
      toast({
        title: "エラーが発生しました",
        description: "CSVの作成に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setExporting(false)
    }
  }

  const handleSignOut = async () => {
    try {
      await signOut()
      toast({
        title: "ログアウトしました",
        description: "またのご利用をお待ちしております",
      })
      router.push("/")
    } catch (error) {
      console.error("Error signing out:", error)
      toast({
        title: "エラーが発生しました",
        description: "ログアウトに失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    }
  }

  const handleDeleteAccount = async () => {
    if (!user) return

    setIsDeleting(true)
    try {
      // 1. 自分がオーナーの猫と体重記録をまとめて削除する
      const catsSnapshot = await getDocs(
        query(collection(db, "cats"), where("ownerId", "==", user.uid)),
      )
      for (const catDoc of catsSnapshot.docs) {
        const catData = catDoc.data() as Partial<CatData>
        await deleteCatWithData({ id: catDoc.id, shareToken: catData.shareToken ?? null })
      }

      // 2. 共同編集者として登録されている猫から自分を外す
      const collaboratorCatsSnapshot = await getDocs(
        query(collection(db, "cats"), where("collaboratorIds", "array-contains", user.uid)),
      )
      for (const catDoc of collaboratorCatsSnapshot.docs) {
        const catData = catDoc.data() as Partial<CatData>
        const remainingCollaborators = (catData.collaborators ?? []).filter(
          (collaborator) => collaborator.userId !== user.uid,
        )
        await writeBatch(db)
          .update(catDoc.ref, {
            collaboratorIds: arrayRemove(user.uid),
            collaborators: remainingCollaborators,
          })
          .commit()
      }

      // 3. ユーザー情報を削除する
      try {
        await deleteDoc(doc(db, "users", user.uid))
      } catch (error) {
        console.error("Error deleting user document:", error)
      }

      // 4. 認証アカウントを削除する
      await deleteUser(user)

      toast({
        title: "アカウントを削除しました",
        description: "ご利用ありがとうございました",
      })
      router.push("/")
    } catch (error: unknown) {
      console.error("Error deleting account:", error)

      const code = (error as { code?: string })?.code
      if (code === "auth/requires-recent-login") {
        toast({
          title: "再ログインが必要です",
          description: "セキュリティのため、一度ログアウトして再度ログインしてからアカウント削除を行ってください。",
          variant: "destructive",
        })
      } else {
        toast({
          title: "エラーが発生しました",
          description: "アカウントの削除に失敗しました。もう一度お試しください。",
          variant: "destructive",
        })
      }
    } finally {
      setIsDeleting(false)
      setShowDeleteDialog(false)
    }
  }

  if (!user) return null

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card sticky top-0 z-50 shadow-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center">
            <Link
              href="/"
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span className="text-base sm:text-lg">戻る</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-4 md:py-8">
        <div className="max-w-2xl mx-auto space-y-4 md:space-y-6">
          <div className="flex items-center gap-3 md:gap-4">
            <div className="p-2 md:p-3 bg-primary/10 rounded-xl">
              <Cat className="w-6 h-6 md:w-8 md:h-8 text-primary" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">アカウント設定</h1>
              <p className="text-sm md:text-base text-muted-foreground">アカウント情報と設定</p>
            </div>
          </div>

          <Card>
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="text-lg md:text-xl">プロフィール</CardTitle>
              <CardDescription className="text-xs md:text-sm">表示名とログイン中のアカウント情報</CardDescription>
            </CardHeader>
            <CardContent className="p-4 md:p-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="display-name" className="text-xs md:text-sm">
                  表示名
                </Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    id="display-name"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={LIMITS.catName}
                    disabled={savingName}
                    placeholder="表示名を入力"
                    className="flex-1"
                  />
                  <Button
                    onClick={handleSaveName}
                    disabled={savingName || !nameInput.trim() || nameInput.trim() === (displayName ?? "")}
                  >
                    {savingName ? "保存中..." : "保存"}
                  </Button>
                </div>
              </div>
              <div>
                <p className="text-xs md:text-sm text-muted-foreground mb-1">メールアドレス</p>
                <p className="text-sm md:text-base font-medium break-all">{user.email}</p>
              </div>
              <div>
                <p className="text-xs md:text-sm text-muted-foreground mb-1">ユーザーID（共同編集の追加に使います）</p>
                <p className="text-xs md:text-sm font-mono bg-muted px-2 py-1 rounded break-all">{user.uid}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="text-lg md:text-xl">表示テーマ</CardTitle>
              <CardDescription className="text-xs md:text-sm">画面の明るさを選べます</CardDescription>
            </CardHeader>
            <CardContent className="p-4 md:p-6">
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="表示テーマ">
                {THEME_OPTIONS.map((option) => {
                  const Icon = option.icon
                  const selected = theme === option.value
                  return (
                    <Button
                      key={option.value}
                      type="button"
                      variant={selected ? "default" : "outline"}
                      className="h-auto py-3 flex-col gap-1"
                      aria-pressed={selected}
                      onClick={() => setTheme(option.value)}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span className="text-xs">{option.label}</span>
                    </Button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="text-lg md:text-xl">データ</CardTitle>
              <CardDescription className="text-xs md:text-sm">
                自分がオーナーの猫の体重記録を CSV で保存できます
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 md:p-6">
              <Button
                variant="outline"
                className="w-full justify-start gap-2 bg-transparent"
                onClick={handleExportCsv}
                disabled={exporting}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                {exporting ? "作成中..." : "体重記録をCSVでエクスポート"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 md:p-6">
              <CardTitle className="text-lg md:text-xl">アカウント管理</CardTitle>
              <CardDescription className="text-xs md:text-sm">ログアウトまたはアカウントの削除</CardDescription>
            </CardHeader>
            <CardContent className="p-4 md:p-6 space-y-3">
              <Button
                variant="outline"
                className="w-full justify-start gap-2 bg-transparent"
                onClick={() => setShowLogoutDialog(true)}
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                ログアウト
              </Button>
              <Button
                variant="destructive"
                className="w-full justify-start gap-2"
                onClick={() => setShowDeleteDialog(true)}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                アカウントを削除
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog open={showLogoutDialog} onOpenChange={setShowLogoutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ログアウトしますか？</AlertDialogTitle>
            <AlertDialogDescription>本当にログアウトしてもよろしいですか？</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction onClick={handleSignOut}>ログアウト</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>アカウントを削除しますか？</AlertDialogTitle>
            <AlertDialogDescription>
              この操作は取り消せません。あなたがオーナーの猫の情報と体重記録、共有リンクが完全に削除されます。
              共同編集者として参加している猫からは自動で外れます。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleDeleteAccount()
              }}
              disabled={isDeleting}
              className="bg-destructive"
            >
              {isDeleting ? "削除中..." : "削除する"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
