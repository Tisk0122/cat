"use client"

import type React from "react"

import { createContext, useContext, useEffect, useState } from "react"
import {
  type User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from "firebase/auth"
import { auth, googleProvider, db } from "./firebase"
import { doc, setDoc } from "firebase/firestore"

interface AuthContextType {
  user: User | null
  loading: boolean
  displayName: string | null
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  updateDisplayName: (name: string) => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  displayName: null,
  signInWithGoogle: async () => {},
  signOut: async () => {},
  updateDisplayName: async () => {},
})

const createUserDocument = async (user: User) => {
  if (!user) return
  const userRef = doc(db, "users", user.uid)
  try {
    await setDoc(
      userRef,
      {
        uid: user.uid,
        email: user.email?.toLowerCase() ?? null,
        displayName: user.displayName,
        photoURL: user.photoURL,
      },
      { merge: true },
    )
  } catch (error) {
    console.error("Error creating user document:", error)
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [displayName, setDisplayName] = useState<string | null>(null)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (nextUser) {
        createUserDocument(nextUser)
      }
      setUser(nextUser)
      setDisplayName(nextUser?.displayName ?? null)
      setLoading(false)
    })

    return unsubscribe
  }, [])

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (error) {
      console.error("Error signing in with Google:", error)
      throw error
    }
  }

  const signOut = async () => {
    try {
      await firebaseSignOut(auth)
    } catch (error) {
      console.error("Error signing out:", error)
      throw error
    }
  }

  const updateDisplayName = async (name: string) => {
    const currentUser = auth.currentUser
    if (!currentUser) return
    const trimmed = name.trim()
    await updateProfile(currentUser, { displayName: trimmed })
    await setDoc(doc(db, "users", currentUser.uid), { displayName: trimmed }, { merge: true })
    setDisplayName(trimmed)
  }

  return (
    <AuthContext.Provider value={{ user, loading, displayName, signInWithGoogle, signOut, updateDisplayName }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
