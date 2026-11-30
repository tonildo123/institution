import * as functions from 'firebase-functions';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { familyEmail } from './families.js';
import { hasRole, MANAGER_ROLES } from './roles.js';

/** Preparar una familia existente sin cambiar su UID ni sus asignaciones. */
async function savePassword(data: any, context: functions.https.CallableContext, familyOnly: boolean) {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Ingresá con una cuenta administrativa');
  const db = getFirestore();
  const actor = await db.collection('users').doc(context.auth.uid).get();
  if (!actor.exists || actor.data()?.isEnabled !== true || !hasRole(actor.data(), MANAGER_ROLES)) {
    throw new functions.https.HttpsError('permission-denied', 'No tenés permiso para establecer contraseñas');
  }
  const userId = data?.userId;
  const password = data?.password;
  if (typeof userId !== 'string' || !userId || userId.includes('/') || typeof password !== 'string' || password.length < 6 || password.length > 128) {
    throw new functions.https.HttpsError('invalid-argument', 'Indicá una contraseña de 6 a 128 caracteres');
  }
  const profile = await db.collection('users').doc(userId).get();
  if (!profile.exists || (familyOnly && !hasRole(profile.data(), ['familia']))) {
    throw new functions.https.HttpsError('not-found', 'No se encontró la familia');
  }
  // Las familias ingresan con su DNI: el email interno de Auth se arma con él.
  const family = hasRole(profile.data(), ['familia']) && !profile.data()?.email;
  const email = family ? (profile.data()?.dni ? familyEmail(profile.data()?.dni) : null) : profile.data()?.email;
  if (!email || typeof email !== 'string') throw new functions.https.HttpsError('failed-precondition', 'El usuario no tiene un email vinculado');
  const auth = getAuth();
  try {
    let existing;
    try { existing = await auth.getUser(userId); }
    catch (error: any) { if (error.code !== 'auth/user-not-found') throw error; }
    if (existing && existing.email !== email) {
      throw new functions.https.HttpsError('failed-precondition', 'La identidad ya está vinculada a otra cuenta; revisá la vinculación');
    }
    if (!existing && !family) throw new functions.https.HttpsError('failed-precondition', 'Primero vinculá el usuario con su cuenta de Firebase Auth');
    if (existing) await auth.updateUser(userId, { password, disabled: profile.data()?.isEnabled !== true });
    else await auth.createUser({ uid: userId, email, password, displayName: profile.data()?.displayName, disabled: profile.data()?.isEnabled !== true });
    // Una contraseña puesta por administración se pide cambiar si está activo el cambio obligatorio.
    await profile.ref.update({ passwordChanged: false });
  } catch (error: any) {
    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', 'No se pudo establecer la contraseña. Revisá los requisitos de Firebase Auth');
  }
  return { success: true };
}

export const setFamilyPassword = functions.https.onCall((data, context) => savePassword(data, context, true));
export const setUserPassword = functions.https.onCall((data, context) => savePassword(data, context, false));
