import { deleteField, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './config';

export async function saveUserSessionInFirestore(user) {
  if (!user?.uid) return;

  const userPayload = {
    fcmToken: deleteField(),
    isAnonymous: Boolean(user.isAnonymous),
    lastSeenAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', user.uid), userPayload, { merge: true });
    console.log('Sesion de usuario guardada exitosamente en Firestore');
  } catch (error) {
    console.error('Error guardando la sesion en Firestore:', error);
  }
}
