import { getApps, initializeApp } from 'firebase/app'
import { deleteUser, getAuth, getRedirectResult, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, type UserCredential } from 'firebase/auth'
import { readConfig } from '../config'
import type { AuthGateway, GoogleResult } from './googleSession'

export const firebaseApp = () => getApps()[0] ?? initializeApp(readConfig(import.meta.env))

export const prepare = () => getAuth(firebaseApp())

const provider = (scopes: string[]) => {
  const p = new GoogleAuthProvider()
  scopes.forEach((s) => p.addScope(s))
  const known = getAuth(firebaseApp()).currentUser?.email
  if (known) p.setCustomParameters({ login_hint: known })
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
  async deleteAccount() {
    const user = getAuth(firebaseApp()).currentUser
    if (user) await deleteUser(user)
  },
}
