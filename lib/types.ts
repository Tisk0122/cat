import type { Timestamp } from "firebase/firestore"

export interface Collaborator {
  userId: string
  email: string
  addedAt: string
}

export interface CatData {
  id: string
  name: string
  breed?: string | null
  gender?: "male" | "female" | null
  birthDate?: string | null
  isNeutered?: boolean | null
  ownerId: string
  shareToken?: string | null
  collaborators?: Collaborator[]
  collaboratorIds?: string[]
  targetWeight?: number | null
  createdAt?: Timestamp
  /** undefined: 未計算（旧データ）, null: 記録なし */
  lastWeight?: number | null
  lastWeightDate?: Timestamp | null
}

export interface WeightRecord {
  id: string
  catId: string
  weight: number
  date: Timestamp
  note?: string | null
  createdAt?: Timestamp
}
