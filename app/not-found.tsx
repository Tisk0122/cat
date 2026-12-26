import Link from "next/link"
import { Cat } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md text-center space-y-4">
        <div className="inline-flex items-center justify-center p-4 bg-primary/10 rounded-2xl text-primary">
          <Cat className="w-10 h-10" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold">ページが見つかりません</h1>
        <p className="text-sm text-muted-foreground">URL が正しいか確認してください。</p>
        <Button asChild>
          <Link href="/">ホームに戻る</Link>
        </Button>
      </div>
    </div>
  )
}
