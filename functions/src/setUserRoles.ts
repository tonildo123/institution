import * as functions from 'firebase-functions';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { hasRole, requireManager, rolesOf, STAFF_ROLES } from './roles.js';

/**
 * Cambia los roles de personal de una cuenta con email. `familia` no se elige acá:
 * se conserva si la cuenta ya es tutor de algún alumno (se agrega al vincularla).
 */
export const setUserRoles = functions.https.onCall(async (data, context) => {
  const actorId = await requireManager(context, 'cambiar roles');
  const userId = data?.userId;
  if (typeof userId !== 'string' || !userId || userId.includes('/')) {
    throw new functions.https.HttpsError('invalid-argument', 'Usuario inválido');
  }
  const requested: unknown[] = Array.isArray(data?.roles) ? data.roles : [];
  const staff = [...new Set(requested)].filter((role): role is string => typeof role === 'string');
  if (staff.some(role => !STAFF_ROLES.includes(role))) {
    throw new functions.https.HttpsError('invalid-argument', 'Rol no permitido');
  }
  const db = getFirestore();
  const ref = db.collection('users').doc(userId);
  const profile = await ref.get();
  if (!profile.exists) throw new functions.https.HttpsError('not-found', 'No se encontró el usuario');
  if (!profile.data()?.email && staff.length > 0) {
    throw new functions.https.HttpsError('failed-precondition', 'Solo las cuentas con email pueden tener roles de personal');
  }
  const roles = [...staff, ...(hasRole(profile.data(), ['familia']) ? ['familia'] : [])];
  if (roles.length === 0) throw new functions.https.HttpsError('invalid-argument', 'Elegí al menos un rol');
  if (userId === actorId && !roles.some(role => ['admin', 'equipo directivo', 'representante legal'].includes(role))) {
    throw new functions.https.HttpsError('failed-precondition', 'No podés quitarte tu propio rol de administración');
  }
  await ref.update({ role: roles.length === 1 ? roles[0] : roles, updatedAt: Timestamp.now() });
  return { roles: rolesOf({ role: roles }) };
});
