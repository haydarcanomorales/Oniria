// src/auth/useAuth.js
import { useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { auth } from '../firebase/config';
import { saveUserSessionInFirestore } from '../firebase/notification';
import { deleteAnonymousAccountData } from '../services/anonymousAccountCleanup';
import {
  clearUserLocalDataById,
  migrateUserLocalDataById,
} from '../services/userStorage';
import { migrateAnonymousServerState } from '../services/anonymousAccountMigration';
import { deleteRemoteUserAccount } from '../services/accountDeletion';
import { resetRevenueCatUser } from '../services/subscriptionService';
import {
  flushJournalSync,
  resumeJournalSync,
} from '../services/journalSyncRepository';

const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID,
});

const LINK_CONFLICT_ERROR_CODES = new Set([
  'auth/account-exists-with-different-credential',
  'auth/credential-already-in-use',
  'auth/email-already-in-use',
]);

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (user) {
      saveUserSessionInFirestore(user);
    }
  }, [user]);

  const clearCurrentSession = async () => {
    const currentUser = auth.currentUser;
    if (currentUser?.uid && !currentUser.isAnonymous) {
      await flushJournalSync(currentUser.uid);
    }
    await GoogleSignin.signOut().catch(() => null);
    await signOut(auth).catch(() => null);
    setUser(null);
  };

  const migrateAnonymousState = async (
    anonymousUid,
    targetUid,
    anonymousIdToken
  ) => {
    if (!anonymousUid || !targetUid || anonymousUid === targetUid) return;

    await migrateUserLocalDataById(anonymousUid, targetUid);
    await migrateAnonymousServerState(anonymousIdToken).catch(error => {
      console.warn('No se pudo migrar el estado remoto del invitado:', error);
    });
  };

  const signInExistingAccount = async (signInAction) => {
    const anonymousUser = auth.currentUser?.isAnonymous
      ? auth.currentUser
      : null;
    const anonymousUid = anonymousUser?.uid || null;
    const anonymousIdToken = anonymousUser
      ? await anonymousUser.getIdToken()
      : '';

    if (!anonymousUid) {
      await clearCurrentSession();
    }

    const userCredential = await signInAction();

    if (anonymousUid && userCredential.user.uid !== anonymousUid) {
      await migrateAnonymousState(
        anonymousUid,
        userCredential.user.uid,
        anonymousIdToken
      );
    }

    setUser(userCredential.user);
    return userCredential.user;
  };

  const linkAnonymousAccount = async (credential, fallbackSignInAction) => {
    const currentUser = auth.currentUser;
    const anonymousUid = currentUser?.isAnonymous ? currentUser.uid : null;
    const anonymousIdToken = currentUser?.isAnonymous
      ? await currentUser.getIdToken()
      : '';

    if (!anonymousUid) {
      return signInExistingAccount(fallbackSignInAction);
    }

    try {
      const userCredential = await linkWithCredential(currentUser, credential);
      setUser(userCredential.user);
      return userCredential.user;
    } catch (error) {
      if (!LINK_CONFLICT_ERROR_CODES.has(error?.code)) {
        throw error;
      }

      const userCredential = await fallbackSignInAction();

      if (userCredential.user.uid !== anonymousUid) {
        await migrateAnonymousState(
          anonymousUid,
          userCredential.user.uid,
          anonymousIdToken
        );
      }

      setUser(userCredential.user);
      return userCredential.user;
    }
  };

  const signInWithGoogle = async () => {
    try {
      if (!GOOGLE_WEB_CLIENT_ID) {
        throw new Error(
          'Google Sign-In no esta configurado para este entorno.'
        );
      }

      await GoogleSignin.signOut().catch(() => null);

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();

      if (response.type !== 'success') {
        return null;
      }

      const { idToken } = response.data;

      if (!idToken) {
        throw new Error('Google no devolvio un idToken para Firebase.');
      }

      const credential = GoogleAuthProvider.credential(idToken);

      return linkAnonymousAccount(
        credential,
        () => signInWithCredential(auth, credential)
      );
    } catch (error) {
      console.error('Error al autenticar con Google:', error);
      throw error;
    }
  };

  const signInWithEmail = async (email, password) => {
    try {
      return signInExistingAccount(() =>
        signInWithEmailAndPassword(auth, email.trim(), password)
      );
    } catch (error) {
      console.error('Error al autenticar con correo:', error);
      throw error;
    }
  };

  const registerWithEmail = async (email, password) => {
    try {
      const currentUser = auth.currentUser;
      const credential = EmailAuthProvider.credential(
        email.trim(),
        password
      );

      if (currentUser?.isAnonymous) {
        const userCredential = await linkWithCredential(currentUser, credential);
        setUser(userCredential.user);
        return userCredential.user;
      }

      await clearCurrentSession();
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      setUser(userCredential.user);
      return userCredential.user;
    } catch (error) {
      console.error('Error al registrar con correo:', error);
      throw error;
    }
  };

  const resetPassword = async (email) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      console.error('Error al enviar recuperacion de contrasena:', error);
      throw error;
    }
  };

  const signInAsGuest = async () => {
    try {
      await clearCurrentSession();
      const userCredential = await signInAnonymously(auth);
      setUser(userCredential.user);
      return userCredential.user;
    } catch (error) {
      console.error('Error al autenticar como invitado:', error);
      throw error;
    }
  };

  const signOutUser = async () => {
    const currentUser = auth.currentUser;
    const anonymousUid = currentUser?.isAnonymous ? currentUser.uid : null;
    let remoteAnonymousCleanupDone = false;

    try {
      if (anonymousUid) {
        await deleteAnonymousAccountData();
        remoteAnonymousCleanupDone = true;
        await clearUserLocalDataById(anonymousUid);
      }

      await resetRevenueCatUser().catch(error => {
        console.warn('No se pudo cerrar la identidad de RevenueCat:', error);
      });

      await clearCurrentSession();
      console.log('Usuario cerro sesion correctamente');
    } catch (error) {
      console.error('Error al cerrar sesion:', error);

      if (remoteAnonymousCleanupDone) {
        await clearCurrentSession();
      }

      throw error;
    }
  };

  const deleteAccount = async () => {
    const currentUser = auth.currentUser;
    const uid = currentUser?.uid || '';
    let remoteAccountDeleted = false;

    if (!uid) {
      throw new Error('No hay una cuenta activa que eliminar.');
    }

    try {
      await flushJournalSync(uid, { block: true });
      await deleteRemoteUserAccount();
      remoteAccountDeleted = true;
      await resetRevenueCatUser().catch(error => {
        console.warn('No se pudo cerrar la identidad de RevenueCat:', error);
      });
      await clearUserLocalDataById(uid);
      await clearCurrentSession();
      return true;
    } catch (error) {
      if (!remoteAccountDeleted) {
        resumeJournalSync(uid);
      }
      if (remoteAccountDeleted) {
        await clearCurrentSession();
      }
      throw error;
    }
  };

  return {
    user,
    loading,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    signInAsGuest,
    deleteAccount,
    signOut: signOutUser,
  };
}
