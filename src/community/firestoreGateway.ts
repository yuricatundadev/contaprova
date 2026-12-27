import { collection, deleteDoc, doc, getCount, getDoc, getDocs, getFirestore, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore/lite'
import { firebaseApp } from '../auth/firebaseGateway'
import { addDays } from '../domain/periods'
import type { CommunityGateway } from './community'

const db = () => getFirestore(firebaseApp())
export const firestoreGateway: CommunityGateway = {
  async ensureAccount(uid, policyVersion) {
    const ref = doc(db(), 'accounts', uid)
    if (!(await getDoc(ref)).exists()) await setDoc(ref, { createdAt: serverTimestamp(), policyVersion })
  },
  touch: (uid, day) => setDoc(doc(db(), 'usage', uid), { day }),
  async getReview(uid) {
    const d = (await getDoc(doc(db(), 'reviews', uid))).data()
    return d ? { rating: d.rating, text: d.text } : null
  },
  putReview: (uid, rating, text) => setDoc(doc(db(), 'reviews', uid), { rating, text, updatedAt: serverTimestamp() }),
  isAdmin: async (uid) => (await getDoc(doc(db(), 'admins', uid))).exists(),
  async stats(today) {
    const active = async (days: number) => (await getCount(query(collection(db(), 'usage'), where('day', '>', addDays(today, -days))))).data().count
    const [accounts, active7, active30, docs] = await Promise.all([
      getCount(collection(db(), 'accounts')).then((c) => c.data().count), active(7), active(30),
      getDocs(query(collection(db(), 'reviews'), orderBy('updatedAt', 'desc'), limit(200))),
    ])
    const reviews = docs.docs.map((d) => ({ rating: d.data().rating as number, text: d.data().text as string, date: (d.data().updatedAt as Timestamp).toDate().toISOString().slice(0, 10) }))
    return { accounts, active7, active30, reviews, average: reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : null }
  },
  async erase(uid) {
    for (const name of ['usage', 'reviews', 'accounts']) await deleteDoc(doc(db(), name, uid))
  },
}
