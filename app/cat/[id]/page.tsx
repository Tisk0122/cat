"use client"

import { useAuth } from "@/lib/auth-context"
import { useRouter, useParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  doc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  deleteDoc,
} from "firebase/firestore"
import { db } from "@/lib/firebase"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Cat,
  Plus,
  ArrowLeft,
  Share2,
  Trash2,
  Target,
  Sparkles,
  Users,
  Pencil,
  AlertCircle,
} from "lucide-react"
import Link from "next/link"
import { AddWeightDialog } from "@/components/add-weight-dialog"
import { WeightChart } from "@/components/weight-chart"
import { ShareDialog } from "@/components/share-dialog"
import { CollaboratorsDialog } from "@/components/collaborators-dialog"
import { SetTargetDialog } from "@/components/set-target-dialog"
import { AIAnalysisDialog } from "@/components/ai-analysis-dialog"
import { AddCatDialog } from "@/components/add-cat-dialog"
import { ThemeToggle } from "@/components/theme-toggle"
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
import { useToast } from "@/hooks/use-toast"
import { CatLoader } from "@/components/cat-loader"
import { buildShareSnapshot, deleteCatWithData, refreshCatLatestWeight, syncShareSnapshot } from "@/lib/cats"
import { formatWeightDate, getAgeLabel } from "@/lib/date"
import type { CatData, WeightRecord } from "@/lib/types"

interface CatSnapshotState {
  catId: string
  cat: CatData | null
  notFound: boolean
}

interface WeightsSnapshotState {
  catId: string
  weights: WeightRecord[]
}

export default function CatDetailPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const params = useParams()
  const catId = params.id as string
  const { toast } = useToast()

  const [catState, setCatState] = useState<CatSnapshotState | null>(null)
  const [weightsState, setWeightsState] = useState<WeightsSnapshotState | null>(null)

  const [showAddDialog, setShowAddDialog] = useState(false)
  const [editingWeight, setEditingWeight] = useState<WeightRecord | null>(null)
  const [showEditCatDialog, setShowEditCatDialog] = useState(false)
  const [showShareDialog, setShowShareDialog] = useState(false)
  const [showCollaboratorsDialog, setShowCollaboratorsDialog] = useState(false)
  const [showTargetDialog, setShowTargetDialog] = useState(false)
  const [showAIAnalysisDialog, setShowAIAnalysisDialog] = useState(false)
  const [showDeleteCatDialog, setShowDeleteCatDialog] = useState(false)
  const [showDeleteWeightDialog, setShowDeleteWeightDialog] = useState(false)
  const [deletingWeightId, setDeletingWeightId] = useState<string | null>(null)
  const [deletingCat, setDeletingCat] = useState(false)
  const deletingCatRef = useRef(false)

  // 猫ドキュメントをリアルタイムに購読する
  useEffect(() => {
    if (loading || !user) return

    const unsubscribe = onSnapshot(
      doc(db, "cats", catId),
      (snapshot) => {
        if (!snapshot.exists()) {
          setCatState({ catId, cat: null, notFound: !deletingCatRef.current })
          return
        }
        setCatState({
          catId,
          cat: { id: snapshot.id, ...snapshot.data() } as CatData,
          notFound: false,
        })
      },
      (error) => {
        console.error("Error loading cat data:", error)
        setCatState({ catId, cat: null, notFound: !deletingCatRef.current })
        if (!deletingCatRef.current) {
          toast({
            title: "表示できません",
            description: "このページを表示する権限がないか、データが見つかりませんでした。",
            variant: "destructive",
          })
        }
      },
    )

    return unsubscribe
  }, [catId, user, loading, toast])

  const catChecked = !user || catState?.catId === catId
  const cat = catState?.catId === catId ? catState.cat : null
  const notFound = catState?.catId === catId ? catState.notFound : false

  const isOwner = Boolean(user && cat && user.uid === cat.ownerId)

  const isCollaborator = useMemo(() => {
    if (!user || !cat) return false
    const uidMatch = cat.collaboratorIds?.includes(user.uid) ?? false
    const emailMatch =
      Boolean(user.email) &&
      (cat.collaborators?.some((c) => c.userId === user.uid || c.email.toLowerCase() === user.email?.toLowerCase()) ??
        false)
    return uidMatch || emailMatch
  }, [user, cat])

  const canEdit = isOwner || isCollaborator
  const catExists = Boolean(cat)
  const weights = catExists && canEdit && weightsState?.catId === catId ? weightsState.weights : []
  const weightsLoaded = !catExists || !canEdit || weightsState?.catId === catId

  // 体重記録をリアルタイムに購読する（権限がある場合のみ）
  useEffect(() => {
    if (loading || !user || !catExists || !canEdit) return

    const weightsQuery = query(
      collection(db, "weights"),
      where("catId", "==", catId),
      orderBy("date", "desc"),
    )

    const unsubscribe = onSnapshot(
      weightsQuery,
      (snapshot) => {
        setWeightsState({
          catId,
          weights: snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as WeightRecord),
        })
      },
      (error) => {
        console.error("Error loading weights:", error)
        toast({
          title: "エラーが発生しました",
          description: "体重記録の読み込みに失敗しました",
          variant: "destructive",
        })
        setWeightsState({ catId, weights: [] })
      },
    )

    return unsubscribe
  }, [catId, catExists, canEdit, loading, user, toast])

  const handleDeleteWeight = async () => {
    if (!deletingWeightId || !cat) return

    try {
      await deleteDoc(doc(db, "weights", deletingWeightId))
      try {
        await refreshCatLatestWeight(cat.id)
      } catch (syncError) {
        console.error("Error syncing latest weight:", syncError)
      }
      toast({
        title: "削除しました",
        description: "体重記録を削除しました",
      })
    } catch (error) {
      console.error("Error deleting weight:", error)
      toast({
        title: "エラーが発生しました",
        description: "削除に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setShowDeleteWeightDialog(false)
      setDeletingWeightId(null)
    }
  }

  const handleDeleteCat = async () => {
    if (!cat || !isOwner) return

    deletingCatRef.current = true
    setDeletingCat(true)
    try {
      await deleteCatWithData({ id: cat.id, shareToken: cat.shareToken })
      toast({
        title: "削除しました",
        description: "猫のデータを削除しました",
      })
      router.push("/")
    } catch (error) {
      console.error("Error deleting cat:", error)
      deletingCatRef.current = false
      toast({
        title: "エラーが発生しました",
        description: "削除に失敗しました。もう一度お試しください。",
        variant: "destructive",
      })
    } finally {
      setDeletingCat(false)
      setShowDeleteCatDialog(false)
    }
  }

  const latestWeight = weights.length > 0 ? weights[0].weight : null
  const previousWeight = weights.length > 1 ? weights[1].weight : null
  const weightDiff =
    latestWeight !== null && previousWeight !== null ? latestWeight - previousWeight : null
  const diffInfo =
    weightDiff === null
      ? null
      : weightDiff > 0
        ? { symbol: "▲", label: "増加", className: "text-orange-600 dark:text-orange-400" }
        : weightDiff < 0
          ? { symbol: "▼", label: "減少", className: "text-blue-600 dark:text-blue-400" }
          : { symbol: "−", label: "変化なし", className: "text-muted-foreground" }

  if (loading || (user && !catChecked) || (cat && canEdit && !weightsLoaded)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <CatLoader />
      </div>
    )
  }

  // 未ログイン・権限なし・不存在のときの案内
  if (!cat || (!isOwner && !isCollaborator)) {
    const title = !user
      ? "ログインが必要です"
      : notFound
        ? "猫が見つかりませんでした"
        : "このページを表示する権限がありません"
    const description = !user
      ? "この猫の記録を見るにはログインしてください。"
      : notFound
        ? "削除されたか、URLが正しくない可能性があります。"
        : "オーナーまたは共同編集者として登録されているアカウントでログインしてください。"

    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="inline-flex items-center justify-center p-3 bg-destructive/10 rounded-2xl text-destructive mx-auto mb-2">
              <AlertCircle className="w-7 h-7" aria-hidden="true" />
            </div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild>
              <Link href="/">ホームに戻る</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const ageLabel = cat.birthDate ? getAgeLabel(cat.birthDate) : null

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card sticky top-0 z-50 shadow-sm">
        <div className="container mx-auto px-3 sm:px-4 py-4">
          <div className="flex flex-row justify-between items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span className="text-base sm:text-lg">戻る</span>
            </Link>
            <div className="flex items-center justify-end gap-1 sm:gap-2">
              <ThemeToggle />
              {isOwner && (
                <>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setShowEditCatDialog(true)}
                    className="sm:hidden w-8 h-8"
                    aria-label="猫の情報を編集"
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowEditCatDialog(true)}
                    className="hidden sm:inline-flex text-xs"
                  >
                    <Pencil className="w-3 h-3 mr-1" aria-hidden="true" />
                    <span>編集</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setShowDeleteCatDialog(true)}
                    className="sm:hidden text-destructive hover:text-destructive bg-transparent w-8 h-8"
                    aria-label="猫を削除"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowDeleteCatDialog(true)}
                    className="hidden sm:inline-flex text-destructive hover:text-destructive bg-transparent text-xs"
                  >
                    <Trash2 className="w-3 h-3 mr-1" aria-hidden="true" />
                    <span>削除</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setShowCollaboratorsDialog(true)}
                    className="sm:hidden w-8 h-8"
                    aria-label="共同編集者"
                  >
                    <Users className="w-4 h-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowCollaboratorsDialog(true)}
                    className="hidden sm:inline-flex text-xs"
                  >
                    <Users className="w-3 h-3 mr-1" aria-hidden="true" />
                    <span>共同編集者</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setShowShareDialog(true)}
                    className="sm:hidden w-8 h-8"
                    aria-label="共有"
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowShareDialog(true)}
                    className="hidden sm:inline-flex text-xs"
                  >
                    <Share2 className="w-3 h-3 mr-1" aria-hidden="true" />
                    <span>共有</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-6 md:py-8">
        <div className="max-w-6xl mx-auto space-y-4 md:space-y-8">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 sm:gap-4">
            <div className="flex items-start gap-2 sm:gap-3 md:gap-4">
              <div className="p-2 md:p-3 bg-primary/10 rounded-xl flex-shrink-0">
                <Cat className="w-6 sm:w-8 h-6 sm:h-8 md:w-10 md:h-10 text-primary" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl sm:text-2xl md:text-4xl font-bold break-words">{cat.name}</h1>
                <div className="space-y-1 mt-2">
                  <p className="text-xs sm:text-sm md:text-base text-muted-foreground">{cat.breed || "品種：未登録"}</p>
                  <div className="flex flex-wrap gap-1.5 sm:gap-2 text-xs md:text-sm text-muted-foreground">
                    <span className="bg-muted px-2 py-0.5 rounded text-xs">
                      {cat.gender === "male" ? "オス" : cat.gender === "female" ? "メス" : "性別：未登録"}
                    </span>
                    <span className="bg-muted px-2 py-0.5 rounded text-xs">
                      {ageLabel ? `年齢：${ageLabel}` : "年齢：未登録"}
                    </span>
                    <span className="bg-muted px-2 py-0.5 rounded text-xs">
                      {cat.isNeutered === true
                        ? "避妊・去勢済"
                        : cat.isNeutered === false
                          ? "未手術"
                          : "避妊・去勢：未登録"}
                    </span>
                  </div>
                </div>
                {isCollaborator && !isOwner && (
                  <p className="text-xs md:text-sm text-muted-foreground mt-2 bg-muted px-2 py-0.5 rounded inline-block">
                    共同編集者
                  </p>
                )}
              </div>
            </div>
            {canEdit && (
              <Button
                size="lg"
                className="w-full sm:w-auto flex-shrink-0"
                onClick={() => {
                  setEditingWeight(null)
                  setShowAddDialog(true)
                }}
              >
                <Plus className="w-3 sm:w-4 h-3 sm:h-4 md:w-5 md:h-5" aria-hidden="true" />
                体重を記録
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 md:gap-4">
            <Card>
              <CardHeader className="p-2 sm:p-3 md:p-6">
                <CardDescription className="text-xs md:text-sm">最新体重</CardDescription>
                <CardTitle className="text-base sm:text-lg md:text-3xl mt-1">
                  {latestWeight !== null ? `${latestWeight.toFixed(2)} kg` : "未記録"}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="p-2 sm:p-3 md:p-6">
                <CardDescription className="text-xs md:text-sm">前回比</CardDescription>
                {weightDiff !== null && diffInfo ? (
                  <CardTitle className={`text-base sm:text-lg md:text-3xl mt-1 ${diffInfo.className}`}>
                    <span aria-hidden="true">{diffInfo.symbol}</span>{" "}
                    {weightDiff > 0 ? "+" : ""}
                    {weightDiff.toFixed(2)} kg
                    <span className="block text-xs sm:text-sm font-normal mt-0.5">{diffInfo.label}</span>
                  </CardTitle>
                ) : (
                  <CardTitle className="text-base sm:text-lg md:text-3xl mt-1 text-muted-foreground">−</CardTitle>
                )}
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="p-2 sm:p-3 md:p-6">
                <CardDescription className="text-xs md:text-sm">記録数</CardDescription>
                <CardTitle className="text-base sm:text-lg md:text-3xl mt-1">{weights.length}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="p-2 sm:p-3 md:p-6">
                <CardDescription className="text-xs md:text-sm">目標体重</CardDescription>
                <CardTitle className="text-base sm:text-lg md:text-3xl mt-1">
                  {cat.targetWeight != null ? (
                    `${cat.targetWeight.toFixed(2)} kg`
                  ) : (
                    <span className="text-muted-foreground">未設定</span>
                  )}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          {weights.length > 0 && (
            <div className="flex flex-col sm:flex-row gap-2 md:gap-3">
              <Button
                variant="outline"
                className="gap-1.5 sm:gap-2 flex-1 bg-gradient-to-r from-primary/10 to-primary/5 hover:from-primary/20 hover:to-primary/10 border-primary/20 text-xs sm:text-sm"
                onClick={() => setShowAIAnalysisDialog(true)}
              >
                <Sparkles className="w-3 sm:w-4 h-3 sm:h-4" aria-hidden="true" />
                AI健康分析
              </Button>
              {isOwner && (
                <Button
                  variant="outline"
                  className="gap-1.5 sm:gap-2 flex-1 bg-transparent text-xs sm:text-sm"
                  onClick={() => setShowTargetDialog(true)}
                >
                  <Target className="w-3 sm:w-4 h-3 sm:h-4" aria-hidden="true" />
                  目標体重設定
                </Button>
              )}
            </div>
          )}

          {weights.length > 0 && (
            <Card>
              <CardHeader className="p-3 sm:p-4 md:p-6">
                <CardTitle className="text-base sm:text-lg md:text-xl">体重の推移</CardTitle>
                <CardDescription className="text-xs md:text-sm">過去の記録をグラフで表示</CardDescription>
              </CardHeader>
              <CardContent className="p-2 sm:p-3 md:p-6 overflow-x-auto">
                <WeightChart weights={weights} targetWeight={cat.targetWeight ?? null} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="p-3 sm:p-4 md:p-6">
              <CardTitle className="text-base sm:text-lg md:text-xl">記録一覧</CardTitle>
              <CardDescription className="text-xs md:text-sm">{weights.length}件の記録</CardDescription>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 md:p-6 overflow-x-auto">
              {weights.length === 0 ? (
                <div className="text-center py-6 sm:py-8 md:py-12">
                  <div className="inline-block mb-3 sm:mb-4">
                    <div className="w-14 sm:w-16 h-14 sm:h-16 md:w-20 md:h-20 bg-muted rounded-full flex items-center justify-center">
                      <Cat className="w-7 sm:w-8 h-7 sm:h-8 md:w-10 md:h-10 text-muted-foreground" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm md:text-base text-muted-foreground mb-3 sm:mb-4">まだ体重記録がありません</p>
                  {canEdit && (
                    <Button
                      onClick={() => {
                        setEditingWeight(null)
                        setShowAddDialog(true)
                      }}
                      className="text-xs sm:text-sm"
                    >
                      <Plus className="w-4 h-4 md:w-5 md:h-5" aria-hidden="true" />
                      最初の記録を追加
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 md:space-y-3">
                  {weights.map((weight) => (
                    <div
                      key={weight.id}
                      className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 p-3 md:p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex-1">
                        <p className="font-semibold text-base md:text-lg">{weight.weight.toFixed(2)} kg</p>
                        <p className="text-xs md:text-sm text-muted-foreground">
                          {formatWeightDate(weight.date.toDate())}
                        </p>
                        {weight.note && <p className="text-xs md:text-sm text-muted-foreground mt-1 break-words">{weight.note}</p>}
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 self-end sm:self-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingWeight(weight)
                              setShowAddDialog(true)
                            }}
                            aria-label={`${formatWeightDate(weight.date.toDate())}の記録を編集`}
                          >
                            <Pencil className="w-3 h-3 md:w-4 md:h-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setDeletingWeightId(weight.id)
                              setShowDeleteWeightDialog(true)
                            }}
                            aria-label={`${formatWeightDate(weight.date.toDate())}の記録を削除`}
                          >
                            <Trash2 className="w-3 h-3 md:w-4 md:h-4 text-destructive" aria-hidden="true" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {canEdit && (
        <AddWeightDialog
          open={showAddDialog}
          onClose={() => {
            setShowAddDialog(false)
            setEditingWeight(null)
          }}
          catId={catId}
          record={editingWeight}
          onSuccess={() => {
            setShowAddDialog(false)
            setEditingWeight(null)
          }}
        />
      )}

      {isOwner && (
        <>
          <AddCatDialog
            open={showEditCatDialog}
            onClose={() => setShowEditCatDialog(false)}
            cat={cat}
            onSuccess={() => setShowEditCatDialog(false)}
          />
          <ShareDialog
            open={showShareDialog}
            onClose={() => setShowShareDialog(false)}
            catId={catId}
            catName={cat.name}
          />
          <CollaboratorsDialog
            open={showCollaboratorsDialog}
            onClose={() => setShowCollaboratorsDialog(false)}
            catId={catId}
            catName={cat.name}
            ownerId={cat.ownerId}
          />
          <SetTargetDialog
            open={showTargetDialog}
            onClose={() => setShowTargetDialog(false)}
            catId={catId}
            currentTarget={cat.targetWeight ?? null}
            onSuccess={(newTarget) => {
              void syncShareSnapshot(
                cat.shareToken,
                cat.id,
                buildShareSnapshot({ name: cat.name, breed: cat.breed ?? null, targetWeight: newTarget }),
              ).catch((syncError) => {
                console.error("Error syncing share snapshot:", syncError)
              })
            }}
          />
        </>
      )}

      {weights.length > 0 && (
        <AIAnalysisDialog
          open={showAIAnalysisDialog}
          onClose={() => setShowAIAnalysisDialog(false)}
          weights={weights}
          catData={cat}
        />
      )}

      <AlertDialog open={showDeleteCatDialog} onOpenChange={setShowDeleteCatDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>この猫を削除しますか？</AlertDialogTitle>
            <AlertDialogDescription>
              この操作は取り消せません。{cat.name}に関連するすべてのデータ（体重記録・共有リンクなど）が完全に削除されます。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingCat}>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleDeleteCat()
              }}
              disabled={deletingCat}
              className="bg-destructive"
            >
              {deletingCat ? "削除中..." : "削除する"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteWeightDialog} onOpenChange={setShowDeleteWeightDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>この記録を削除しますか？</AlertDialogTitle>
            <AlertDialogDescription>この操作は取り消せません。本当に削除してもよろしいですか？</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleDeleteWeight()
              }}
              className="bg-destructive"
            >
              削除する
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
