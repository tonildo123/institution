import * as functions from 'firebase-functions';
import { getFirestore } from 'firebase-admin/firestore';

export const MANAGER_ROLES = ['admin', 'equipo directivo', 'representante legal'];
export const STAFF_ROLES = [...MANAGER_ROLES, 'preceptor'];

/** `role` puede ser un texto o una lista de textos. */
export function rolesOf(profile: { role?: unknown } | undefined | null): string[] {
  const role = profile?.role;
  if (Array.isArray(role)) return role.filter((item): item is string => typeof item === 'string');
  return typeof role === 'string' ? [role] : [];
}

export function hasRole(profile: { role?: unknown } | undefined | null, roles: string[]): boolean {
  return rolesOf(profile).some(role => roles.includes(role));
}

/** Devuelve el UID del administrador habilitado que llama, o corta con permission-denied. */
export async function requireManager(context: functions.https.CallableContext, action: string): Promise<string> {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Ingresá con una cuenta administrativa');
  const actor = await getFirestore().collection('users').doc(context.auth.uid).get();
  if (!actor.exists || actor.data()?.isEnabled !== true || !hasRole(actor.data(), MANAGER_ROLES)) {
    throw new functions.https.HttpsError('permission-denied', `No tenés permiso para ${action}`);
  }
  return context.auth.uid;
}
