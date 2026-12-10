import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { deleteDoc, doc, getDoc, getFirestore, onSnapshot, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore'
import type { Profile } from './Communities'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
}

export const firebaseConfigured = Object.values(firebaseConfig).every(Boolean)
export const firebaseApp = firebaseConfigured ? (getApps().length ? getApp() : initializeApp(firebaseConfig)) : undefined
export const firebaseAuth = firebaseApp ? getAuth(firebaseApp) : undefined
export const firestore = firebaseApp ? getFirestore(firebaseApp) : undefined

export type AdminConfig = { passwordHash: string; adminUids: string[] }
export type CommunityDirectoryRecord = { name: string; passwordHash: string; memberCount?: number; createdBy: string }

export async function hashSecret(value: string) {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function loadCommunityDirectory(communityId: string): Promise<CommunityDirectoryRecord | null> {
  if (!firestore) return null
  const snapshot = await getDoc(doc(firestore, 'communityDirectory', communityId))
  if (!snapshot.exists()) return null
  const data = snapshot.data()
  return typeof data.name === 'string' && typeof data.passwordHash === 'string' && typeof data.createdBy === 'string'
    ? { name: data.name, passwordHash: data.passwordHash, memberCount: typeof data.memberCount === 'number' ? data.memberCount : undefined, createdBy: data.createdBy }
    : null
}

/** Creates an ID directory entry without overwriting an existing community. */
export async function createCommunityDirectory(communityId: string, record: CommunityDirectoryRecord): Promise<boolean> {
  if (!firestore) return false
  return runTransaction(firestore, async transaction => {
    const reference = doc(firestore!, 'communityDirectory', communityId)
    const snapshot = await transaction.get(reference)
    if (snapshot.exists()) return false
    transaction.set(reference, { ...record, updatedAt: serverTimestamp() })
    return true
  })
}

export async function updateCommunityDirectory(communityId: string, values: Partial<Pick<CommunityDirectoryRecord, 'name' | 'memberCount'>>) {
  if (!firestore) return
  await setDoc(doc(firestore, 'communityDirectory', communityId), { ...values, updatedAt: serverTimestamp() }, { merge: true })
}

export async function loadAdminConfig(communityId: string): Promise<AdminConfig | null> {
  if (!firestore) return null
  const snapshot = await getDoc(doc(firestore, 'communities', communityId, 'admin', 'config'))
  if (!snapshot.exists()) return null
  const data = snapshot.data()
  return Array.isArray(data.adminUids) && typeof data.passwordHash === 'string'
    ? { passwordHash: data.passwordHash, adminUids: data.adminUids.filter((uid): uid is string => typeof uid === 'string') }
    : null
}

export async function saveAdminConfig(communityId: string, config: AdminConfig) {
  if (!firestore) return
  await setDoc(doc(firestore, 'communities', communityId, 'admin', 'config'), { ...config, updatedAt: serverTimestamp() }, { merge: true })
}

export function subscribeAdminConfig(communityId: string, onValue: (config: AdminConfig | null) => void, onError: (error: unknown) => void) {
  if (!firestore) return () => undefined
  return onSnapshot(doc(firestore, 'communities', communityId, 'admin', 'config'), snapshot => {
    if (!snapshot.exists()) { onValue(null); return }
    const data = snapshot.data()
    onValue(Array.isArray(data.adminUids) && typeof data.passwordHash === 'string'
      ? { passwordHash: data.passwordHash, adminUids: data.adminUids.filter((uid): uid is string => typeof uid === 'string') }
      : null)
  }, onError)
}

/** Shared community state used after leaving demo mode. Each feature has its
 * own document so schedule edits do not overwrite news or equipment data. */
export async function loadCommunityState<T>(communityId: string, key: string): Promise<T | null> {
  if (!firestore) return null
  const snapshot = await getDoc(doc(firestore, 'communities', communityId, 'appState', key))
  if (!snapshot.exists()) return null
  return (snapshot.data().value ?? null) as T | null
}

export async function saveCommunityState<T>(communityId: string, key: string, value: T) {
  if (!firestore) return
  await setDoc(doc(firestore, 'communities', communityId, 'appState', key), { value, updatedAt: serverTimestamp() }, { merge: true })
}

export function subscribeCommunityState<T>(communityId: string, key: string, onValue: (value: T | null) => void, onError: (error: unknown) => void) {
  if (!firestore) return () => undefined
  return onSnapshot(doc(firestore, 'communities', communityId, 'appState', key), snapshot => {
    onValue(snapshot.exists() ? (snapshot.data().value ?? null) as T | null : null)
  }, onError)
}

export async function saveMemberProfile(communityId: string, uid: string, profile: Profile) {
  if (!firestore) return
  await setDoc(doc(firestore, 'communities', communityId, 'members', uid), { ...profile, uid, updatedAt: serverTimestamp() }, { merge: true })
}

export async function deleteMemberProfile(communityId: string, uid: string) {
  if (!firestore) return
  await deleteDoc(doc(firestore, 'communities', communityId, 'members', uid))
}

/** Reserve one display name per community without exposing the name itself. */
export async function reserveMemberName(communityId: string, uid: string, name: string): Promise<boolean> {
  if (!firestore) return true
  const key = await hashSecret(name.trim().normalize('NFKC').toLocaleLowerCase('ja-JP'))
  return runTransaction(firestore, async transaction => {
    const reference = doc(firestore!, 'communities', communityId, 'memberNames', key)
    const snapshot = await transaction.get(reference)
    if (snapshot.exists() && snapshot.data().uid !== uid) return false
    transaction.set(reference, { uid, updatedAt: serverTimestamp() }, { merge: true })
    return true
  })
}

export async function releaseMemberName(communityId: string, uid: string, name: string) {
  if (!firestore) return
  const key = await hashSecret(name.trim().normalize('NFKC').toLocaleLowerCase('ja-JP'))
  const reference = doc(firestore, 'communities', communityId, 'memberNames', key)
  const snapshot = await getDoc(reference)
  if (snapshot.exists() && snapshot.data().uid === uid) await deleteDoc(reference)
}

export async function loadMemberProfile(communityId: string, uid: string): Promise<Profile | null> {
  if (!firestore) return null
  const snapshot = await getDoc(doc(firestore, 'communities', communityId, 'members', uid))
  return snapshot.exists() ? snapshot.data() as Profile : null
}
