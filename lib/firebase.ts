import { initializeApp, getApps, getApp } from "firebase/app"
import { getAuth, GoogleAuthProvider } from "firebase/auth"
import { getFirestore, collection, query, where, getDocs, doc, getDoc } from "firebase/firestore"

// 設定は .env.local に置く（.env.example を参照）
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp()
const auth = getAuth(app)
const db = getFirestore(app)
const googleProvider = new GoogleAuthProvider()

export interface UserSummary {
  uid: string
  email: string
  displayName: string | null
}

/** ユーザー ID でユーザーを取得する */
const getUserById = async (userId: string): Promise<UserSummary | null> => {
  try {
    const userDoc = await getDoc(doc(db, "users", userId))
    if (!userDoc.exists()) return null
    const data = userDoc.data()
    if (typeof data.email !== "string") return null
    return {
      uid: userDoc.id,
      email: data.email,
      displayName: typeof data.displayName === "string" ? data.displayName : null,
    }
  } catch (error) {
    console.error("Error getting user by id:", error)
    return null
  }
}

/** メールアドレスでユーザーを取得する */
const getUserByEmail = async (email: string): Promise<UserSummary | null> => {
  try {
    const usersRef = collection(db, "users")
    const q = query(usersRef, where("email", "==", email.trim().toLowerCase()))
    const querySnapshot = await getDocs(q)
    if (querySnapshot.empty) return null
    const userDoc = querySnapshot.docs[0]
    const data = userDoc.data()
    if (typeof data.email !== "string") return null
    return {
      uid: userDoc.id,
      email: data.email,
      displayName: typeof data.displayName === "string" ? data.displayName : null,
    }
  } catch (error) {
    console.error("Error getting user by email:", error)
    return null
  }
}

export { auth, db, googleProvider, getUserById, getUserByEmail }
