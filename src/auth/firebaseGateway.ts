import { getApps, initializeApp } from 'firebase/app'
import { getAuth, getRedirectResult, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, type UserCredential } from 'firebase/auth'
import { readConfig } from '../config'
import type { AuthGateway, GoogleResult } from './googleSession'

export const firebaseApp = () => getApps()[0] ?? initializeApp(readConfig(import.meta.env))

const provider = (scopes: string[]) => {
  const p = new GoogleAuthProvider()
  scopes.forEach((s) => p.addScope(s))
  return p
}
const toResult = (c: UserCredential): GoogleResult => ({
  uid: c.user.uid,
  email: c.user.email ?? '',
  accessToken: GoogleAuthProvider.credentialFromResult(c)?.accessToken ?? '',
})

export const firebaseGateway: AuthGateway = {
  popup: async (scopes) => toResult(await signInWithPopup(getAuth(firebaseApp()), provider(scopes))),
  redirect: (scopes) => signInWithRedirect(getAuth(firebaseApp()), provider(scopes)),
  redirectResult: async () => {
    const c = await getRedirectResult(getAuth(firebaseApp()))
    return c && toResult(c)
  },
  signOut: () => signOut(getAuth(firebaseApp())),
}
