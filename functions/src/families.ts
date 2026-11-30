import * as functions from 'firebase-functions';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Firestore, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { hasRole, requireManager, rolesOf, STAFF_ROLES } from './roles.js';

/** Email interno de Auth: el usuario solo escribe su DNI. `.invalid` es un dominio reservado. */
export const FAMILY_DOMAIN = 'familias.imep.invalid';
export const familyEmail = (dni: string) => `${dni}@${FAMILY_DOMAIN}`;

export type Level = 'inicial' | 'primario' | 'secundario';
const LEVELS: Level[] = ['inicial', 'primario', 'secundario'];

/** Mismos IDs que getCursos() de la app. */
export function cursoIds(level: Level): string[] {
  if (level === 'inicial') return [3, 4, 5].flatMap(edad => ['tm', 'tt'].map(t => `sala-${edad}-${t}`));
  if (level === 'primario') return [1, 2, 3, 4, 5, 6].flatMap(g => ['tm', 'tt'].map(t => `grado-${g}-${t}`));
  return [1, 2, 3, 4, 5, 6].map(n => `sec-${n}`);
}

export interface PersonInput { dni: string; displayName: string }
export interface StudentInput extends PersonInput { level: Level; cursoId: string }
export interface CreateFamilyInput {
  student: StudentInput;
  tutors: PersonInput[];
  studentAccess?: boolean;
  password: string;
  isEnabled?: boolean;
}

const fail = (code: functions.https.FunctionsErrorCode, message: string): never => {
  throw new functions.https.HttpsError(code, message);
};

export function cleanDni(value: unknown): string {
  const dni = typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\D/g, '') : '';
  if (!/^\d{7,8}$/.test(dni)) fail('invalid-argument', 'El DNI debe tener 7 u 8 dígitos');
  return dni;
}

export function cleanName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 120) fail('invalid-argument', 'Revisá el nombre (hasta 120 caracteres)');
  return name;
}

function cleanPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 6 || value.length > 128) {
    fail('invalid-argument', 'La contraseña debe tener entre 6 y 128 caracteres');
  }
  return value as string;
}

function cleanPlacement(level: unknown, cursoId: unknown): { level: Level; cursoId: string } {
  if (!LEVELS.includes(level as Level) || typeof cursoId !== 'string' || !cursoIds(level as Level).includes(cursoId)) {
    fail('invalid-argument', 'Elegí un nivel y un curso válidos');
  }
  return { level: level as Level, cursoId: cursoId as string };
}

export function cleanFamilyInput(data: any): CreateFamilyInput {
  const placement = cleanPlacement(data?.student?.level, data?.student?.cursoId);
  const student = { dni: cleanDni(data?.student?.dni), displayName: cleanName(data?.student?.displayName), ...placement };
  const studentAccess = data?.studentAccess === true;
  if (studentAccess && student.level !== 'secundario') fail('invalid-argument', 'Solo los alumnos de secundario tienen cuenta propia');
  const rawTutors: unknown[] = Array.isArray(data?.tutors) ? data.tutors : [];
  if (rawTutors.length > 6) fail('invalid-argument', 'Hasta 6 tutores por alumno');
  const tutors: PersonInput[] = [];
  for (const raw of rawTutors as any[]) {
    const tutor = { dni: cleanDni(raw?.dni), displayName: cleanName(raw?.displayName) };
    if (tutor.dni === student.dni) fail('invalid-argument', 'El DNI de un tutor no puede ser el del alumno');
    if (!tutors.some(item => item.dni === tutor.dni)) tutors.push(tutor);
  }
  if (tutors.length === 0 && !studentAccess) fail('invalid-argument', 'Cargá al menos un tutor');
  const isEnabled = data?.isEnabled ?? true;
  if (typeof isEnabled !== 'boolean') fail('invalid-argument', 'Estado inválido');
  return { student, tutors, studentAccess, password: cleanPassword(data?.password), isEnabled };
}

async function findUserByDni(db: Firestore, dni: string) {
  const snapshot = await db.collection('users').where('dni', '==', dni).limit(1).get();
  return snapshot.empty ? null : snapshot.docs[0];
}

/** Rol de la cuenta con `familia` agregado (texto si queda uno solo). */
const withFamilyRole = (profile: { role?: unknown }) => {
  const roles = [...new Set([...rolesOf(profile), 'familia'])];
  return roles.length === 1 ? roles[0] : roles;
};

/**
 * Cuenta existente con ese DNI, o los datos para crearla.
 * Una cuenta de personal con ese DNI (docente que además es tutor) se reutiliza: suma el rol `familia`
 * y sigue entrando con su email.
 */
async function resolveFamilyAccount(db: Firestore, person: PersonInput): Promise<{ uid: string; create: boolean; addFamilyRole?: unknown }> {
  const existing = await findUserByDni(db, person.dni);
  if (existing) {
    if (hasRole(existing.data(), ['familia'])) return { uid: existing.id, create: false };
    if (hasRole(existing.data(), STAFF_ROLES) && existing.data()?.email) {
      return { uid: existing.id, create: false, addFamilyRole: withFamilyRole(existing.data()) };
    }
    fail('already-exists', `El DNI ${person.dni} pertenece a una cuenta que no puede ser tutor`);
  }
  try {
    await getAuth().getUserByEmail(familyEmail(person.dni));
    fail('already-exists', `Ya existe un acceso para el DNI ${person.dni} sin perfil. Revisalo antes de reintentar`);
  } catch (error: any) {
    if (error instanceof functions.https.HttpsError) throw error;
    if (error.code !== 'auth/user-not-found') throw error;
  }
  return { uid: db.collection('users').doc().id, create: true };
}

function familyProfile(uid: string, person: PersonInput, isEnabled: boolean, extra: Record<string, unknown> = {}) {
  const now = Timestamp.now();
  return {
    id: uid, role: 'familia', dni: person.dni, displayName: person.displayName, isEnabled,
    pushTokens: [], studentIds: [], assignedLevels: [], assignedCursos: [],
    passwordChanged: false, createdAt: now, updatedAt: now, ...(isEnabled ? { enabledAt: now } : {}), ...extra,
  };
}

async function createAuthAccount(uid: string, person: PersonInput, password: string, isEnabled: boolean) {
  try {
    await getAuth().createUser({ uid, email: familyEmail(person.dni), password, displayName: person.displayName, disabled: !isEnabled });
  } catch (error: any) {
    // Un reintento de red puede llegar después de que la cuenta ya se creó: si es la misma, seguir.
    if (error.code === 'auth/uid-already-exists') {
      const existing = await getAuth().getUser(uid);
      if (existing.email === familyEmail(person.dni)) return;
    }
    if (error.code === 'auth/email-already-exists') fail('already-exists', `Ya existe un acceso para el DNI ${person.dni}`);
    if (['auth/invalid-password', 'auth/password-does-not-meet-requirements'].includes(error.code)) {
      fail('invalid-argument', 'La contraseña no cumple los requisitos de Firebase Auth');
    }
    throw error;
  }
}

async function deleteAuthAccounts(uids: string[]) {
  for (const uid of uids) {
    try { await getAuth().deleteUser(uid); }
    catch (error: any) {
      if (error.code !== 'auth/user-not-found') functions.logger.error('No se pudo revertir un acceso creado', { uid });
    }
  }
}

/** Recalcula alumnos y cuentas familiares de un curso. Conserva los demás miembros de `users`. */
export async function syncCurso(db: Firestore, level: Level, cursoId: string) {
  const ref = db.collection('salas').doc(level).collection('cursos').doc(cursoId);
  await db.runTransaction(async tx => {
    const [curso, alumnos] = await Promise.all([
      tx.get(ref),
      tx.get(db.collection('alumnos').where('level', '==', level).where('cursoId', '==', cursoId)),
    ]);
    const family = [...new Set(alumnos.docs.flatMap(item => item.data().familyUserIds || []))] as string[];
    const previous: string[] = curso.data()?.familyMemberIds || [];
    const others = ((curso.data()?.users || []) as string[]).filter(uid => !previous.includes(uid));
    tx.set(ref, {
      level,
      users: [...new Set([...others, ...family])],
      familyMemberIds: family,
      studentIds: alumnos.docs.map(item => item.id),
    }, { merge: true });
  });
}

/** Recalcula los alumnos y cursos visibles para una cuenta familiar. */
export async function syncFamilyUser(db: Firestore, uid: string) {
  const ref = db.collection('users').doc(uid);
  const [user, alumnos] = await Promise.all([ref.get(), db.collection('alumnos').where('familyUserIds', 'array-contains', uid).get()]);
  if (!user.exists) return;
  await ref.update({
    studentIds: alumnos.docs.map(item => item.id),
    assignedLevels: [...new Set(alumnos.docs.map(item => item.data().level))],
    assignedCursos: [...new Set(alumnos.docs.map(item => item.data().cursoId))],
    updatedAt: Timestamp.now(),
  });
}

const SENT_COLLECTIONS = ['communications', 'classroom'];

/** Da acceso a los envíos anteriores de un alumno a una cuenta que se suma a su familia. */
export async function grantHistory(db: Firestore, uid: string, studentId: string) {
  for (const name of SENT_COLLECTIONS) {
    const sent = await db.collection(name).where('targetStudentIds', 'array-contains', studentId).get();
    for (let i = 0; i < sent.docs.length; i += 400) {
      const batch = db.batch();
      sent.docs.slice(i, i + 400).forEach(item => batch.update(item.ref, { targetUserIds: FieldValue.arrayUnion(uid) }));
      await batch.commit();
    }
  }
}

/** Quita el acceso a los envíos de un alumno, salvo los que también alcanzaron a otro alumno de esa cuenta. */
export async function revokeHistory(db: Firestore, uid: string, studentId: string) {
  const remaining = (await db.collection('alumnos').where('familyUserIds', 'array-contains', uid).get()).docs.map(item => item.id);
  for (const name of SENT_COLLECTIONS) {
    const sent = await db.collection(name).where('targetStudentIds', 'array-contains', studentId).get();
    const affected = sent.docs.filter(item => !((item.data().targetStudentIds || []) as string[]).some(id => remaining.includes(id)));
    for (let i = 0; i < affected.length; i += 400) {
      const batch = db.batch();
      affected.slice(i, i + 400).forEach(item => batch.update(item.ref, { targetUserIds: FieldValue.arrayRemove(uid) }));
      await batch.commit();
    }
  }
}

/**
 * Borra una cuenta familiar que quedó sin alumnos (acceso y perfil).
 * Si además tiene roles de personal, no se borra: solo pierde el rol `familia`.
 */
async function deleteIfOrphan(db: Firestore, uid: string): Promise<boolean> {
  const students = await db.collection('alumnos').where('familyUserIds', 'array-contains', uid).limit(1).get();
  if (!students.empty) return false;
  const profile = await db.collection('users').doc(uid).get();
  const otherRoles = rolesOf(profile.data()).filter(role => role !== 'familia');
  if (profile.exists && otherRoles.length > 0) {
    await profile.ref.update({
      role: otherRoles.length === 1 ? otherRoles[0] : otherRoles,
      studentIds: [], assignedLevels: [], assignedCursos: [], updatedAt: Timestamp.now(),
    });
    return false;
  }
  try { await getAuth().deleteUser(uid); }
  catch (error: any) { if (error.code !== 'auth/user-not-found') throw error; }
  await db.collection('users').doc(uid).delete();
  return true;
}

export interface CreateFamilyResult { studentId: string; createdUserIds: string[]; linkedUserIds: string[] }

/** Alumno + tutores (reutilizados por DNI o nuevos) + cuenta propia opcional. Todo o nada. */
export async function createFamilyCore(db: Firestore, input: CreateFamilyInput): Promise<CreateFamilyResult> {
  const { student, tutors, studentAccess, password } = input;
  const isEnabled = input.isEnabled ?? true;
  const existingStudent = await db.collection('alumnos').where('dni', '==', student.dni).limit(1).get();
  if (!existingStudent.empty) fail('already-exists', `Ya existe un alumno con DNI ${student.dni}`);

  const tutorAccounts = [];
  for (const tutor of tutors) tutorAccounts.push({ person: tutor, ...(await resolveFamilyAccount(db, tutor)) });
  let studentAccount: { uid: string; create: boolean } | null = null;
  if (studentAccess) {
    if (await findUserByDni(db, student.dni)) fail('already-exists', `Ya existe una cuenta con el DNI del alumno ${student.dni}`);
    studentAccount = await resolveFamilyAccount(db, student);
  }

  const studentRef = db.collection('alumnos').doc();
  const created: string[] = [];
  try {
    const batch = db.batch();
    for (const account of tutorAccounts.filter(item => item.create)) {
      created.push(account.uid);
      await createAuthAccount(account.uid, account.person, password, isEnabled);
      batch.create(db.collection('users').doc(account.uid), familyProfile(account.uid, account.person, isEnabled));
    }
    if (studentAccount) {
      created.push(studentAccount.uid);
      await createAuthAccount(studentAccount.uid, student, password, isEnabled);
      batch.create(db.collection('users').doc(studentAccount.uid),
        familyProfile(studentAccount.uid, student, isEnabled, { studentAccount: true }));
    }
    for (const account of tutorAccounts.filter(item => item.addFamilyRole)) {
      batch.update(db.collection('users').doc(account.uid), { role: account.addFamilyRole });
    }
    const tutorIds = tutorAccounts.map(item => item.uid);
    const now = Timestamp.now();
    batch.create(studentRef, {
      id: studentRef.id, dni: student.dni, displayName: student.displayName, level: student.level, cursoId: student.cursoId,
      tutorIds, accountUserId: studentAccount?.uid ?? null,
      familyUserIds: [...tutorIds, ...(studentAccount ? [studentAccount.uid] : [])],
      createdAt: now, updatedAt: now,
    });
    await batch.commit();
  } catch (error) {
    await deleteAuthAccounts(created);
    throw error;
  }

  const familyUserIds = [...tutorAccounts.map(item => item.uid), ...(studentAccount ? [studentAccount.uid] : [])];
  await syncCurso(db, student.level, student.cursoId);
  await Promise.all(familyUserIds.map(uid => syncFamilyUser(db, uid)));
  return {
    studentId: studentRef.id,
    createdUserIds: created,
    linkedUserIds: tutorAccounts.filter(item => !item.create).map(item => item.uid),
  };
}

async function getStudent(db: Firestore, studentId: unknown) {
  if (typeof studentId !== 'string' || !studentId || studentId.includes('/')) fail('invalid-argument', 'Alumno inválido');
  const snapshot = await db.collection('alumnos').doc(studentId as string).get();
  if (!snapshot.exists) fail('not-found', 'No se encontró el alumno');
  return snapshot;
}

export const createFamily = functions.https.onCall(async (data, context) => {
  await requireManager(context, 'crear familias');
  return createFamilyCore(getFirestore(), cleanFamilyInput(data));
});

export const updateStudent = functions.https.onCall(async (data, context) => {
  await requireManager(context, 'editar alumnos');
  const db = getFirestore();
  const snapshot = await getStudent(db, data?.studentId);
  const current = snapshot.data()!;
  const updates: Record<string, unknown> = {};
  if (data?.displayName !== undefined) updates.displayName = cleanName(data.displayName);
  if (data?.dni !== undefined) {
    const dni = cleanDni(data.dni);
    if (dni !== current.dni) {
      const taken = await db.collection('alumnos').where('dni', '==', dni).limit(1).get();
      if (!taken.empty) fail('already-exists', `Ya existe un alumno con DNI ${dni}`);
      updates.dni = dni;
    }
  }
  if (data?.level !== undefined || data?.cursoId !== undefined) {
    Object.assign(updates, cleanPlacement(data?.level ?? current.level, data?.cursoId ?? current.cursoId));
    if (current.accountUserId && updates.level !== 'secundario') {
      fail('failed-precondition', 'El alumno tiene cuenta propia: solo puede estar en secundario');
    }
  }
  if (current.accountUserId && (updates.dni || updates.displayName)) {
    await applyAccountChanges(db, current.accountUserId, { dni: updates.dni as string | undefined, displayName: updates.displayName as string | undefined });
  }
  await snapshot.ref.update({ ...updates, updatedAt: Timestamp.now() });
  const moved = (updates.level && updates.level !== current.level) || (updates.cursoId && updates.cursoId !== current.cursoId);
  if (moved) {
    await syncCurso(db, current.level, current.cursoId);
    await syncCurso(db, (updates.level ?? current.level) as Level, (updates.cursoId ?? current.cursoId) as string);
    await Promise.all((current.familyUserIds || []).map((uid: string) => syncFamilyUser(db, uid)));
  }
  return { success: true };
});

export const linkTutor = functions.https.onCall(async (data, context) => {
  await requireManager(context, 'vincular tutores');
  const db = getFirestore();
  const snapshot = await getStudent(db, data?.studentId);
  const student = snapshot.data()!;
  const person = { dni: cleanDni(data?.tutor?.dni), displayName: cleanName(data?.tutor?.displayName) };
  if (person.dni === student.dni) fail('invalid-argument', 'El DNI del tutor no puede ser el del alumno');
  const account = await resolveFamilyAccount(db, person);
  if ((student.familyUserIds || []).includes(account.uid)) fail('already-exists', 'Ese tutor ya está vinculado');
  if (account.create) {
    const password = cleanPassword(data?.password);
    await createAuthAccount(account.uid, person, password, true);
    try { await db.collection('users').doc(account.uid).create(familyProfile(account.uid, person, true)); }
    catch (error) { await deleteAuthAccounts([account.uid]); throw error; }
  }
  if (account.addFamilyRole) await db.collection('users').doc(account.uid).update({ role: account.addFamilyRole });
  await snapshot.ref.update({
    tutorIds: FieldValue.arrayUnion(account.uid), familyUserIds: FieldValue.arrayUnion(account.uid), updatedAt: Timestamp.now(),
  });
  await syncCurso(db, student.level, student.cursoId);
  await syncFamilyUser(db, account.uid);
  await grantHistory(db, account.uid, snapshot.id);
  return { userId: account.uid, created: account.create };
});

export const unlinkTutor = functions.https.onCall(async (data, context) => {
  await requireManager(context, 'desvincular tutores');
  const db = getFirestore();
  const snapshot = await getStudent(db, data?.studentId);
  const student = snapshot.data()!;
  const uid = data?.userId;
  if (typeof uid !== 'string' || !(student.tutorIds || []).includes(uid)) fail('not-found', 'Ese tutor no está vinculado al alumno');
  if ((student.tutorIds || []).length <= 1 && !student.accountUserId) fail('failed-precondition', 'El alumno debe tener al menos un tutor');
  await snapshot.ref.update({
    tutorIds: FieldValue.arrayRemove(uid), familyUserIds: FieldValue.arrayRemove(uid), updatedAt: Timestamp.now(),
  });
  await syncCurso(db, student.level, student.cursoId);
  await revokeHistory(db, uid, snapshot.id);
  const deleted = await deleteIfOrphan(db, uid);
  if (!deleted) await syncFamilyUser(db, uid);
  return { success: true, deletedAccount: deleted };
});

export const deleteStudent = functions.https.onCall(async (data, context) => {
  await requireManager(context, 'eliminar alumnos');
  const db = getFirestore();
  const snapshot = await getStudent(db, data?.studentId);
  const student = snapshot.data()!;
  await snapshot.ref.delete();
  await syncCurso(db, student.level, student.cursoId);
  const deletedAccounts: string[] = [];
  for (const uid of (student.familyUserIds || []) as string[]) {
    await revokeHistory(db, uid, snapshot.id);
    if (await deleteIfOrphan(db, uid)) deletedAccounts.push(uid);
    else await syncFamilyUser(db, uid);
  }
  return { success: true, deletedAccounts };
});

/** Cambia nombre o DNI de una cuenta familiar; el DNI también cambia el email interno de Auth. */
async function applyAccountChanges(db: Firestore, uid: string, changes: { dni?: string; displayName?: string }) {
  const ref = db.collection('users').doc(uid);
  const profile = await ref.get();
  if (!profile.exists || !hasRole(profile.data(), ['familia'])) fail('not-found', 'No se encontró la cuenta familiar');
  const updates: Record<string, unknown> = {};
  if (changes.displayName) updates.displayName = changes.displayName;
  if (changes.dni && changes.dni !== profile.data()?.dni) {
    const taken = await findUserByDni(db, changes.dni);
    if (taken && taken.id !== uid) fail('already-exists', `Ya existe una cuenta con DNI ${changes.dni}`);
    updates.dni = changes.dni;
  }
  if (Object.keys(updates).length === 0) return;
  try {
    // Las cuentas con email (personal que además es tutor) siguen entrando con su email.
    const loginByDni = !profile.data()?.email;
    await getAuth().updateUser(uid, {
      ...(updates.dni && loginByDni ? { email: familyEmail(updates.dni as string) } : {}),
      ...(updates.displayName ? { displayName: updates.displayName as string } : {}),
    });
  } catch (error: any) {
    if (error.code === 'auth/email-already-exists') fail('already-exists', `Ya existe un acceso para el DNI ${updates.dni}`);
    if (error.code !== 'auth/user-not-found') throw error;
  }
  await ref.update({ ...updates, updatedAt: Timestamp.now() });
}

export const updateFamilyAccount = functions.https.onCall(async (data, context) => {
  await requireManager(context, 'editar cuentas familiares');
  const uid = data?.userId;
  if (typeof uid !== 'string' || !uid || uid.includes('/')) fail('invalid-argument', 'Cuenta inválida');
  const db = getFirestore();
  const changes = {
    ...(data?.dni !== undefined ? { dni: cleanDni(data.dni) } : {}),
    ...(data?.displayName !== undefined ? { displayName: cleanName(data.displayName) } : {}),
  };
  // La cuenta propia de un alumno comparte nombre y DNI con el alumno: se mantienen iguales.
  const student = await db.collection('alumnos').where('accountUserId', '==', uid).limit(1).get();
  if (!student.empty && changes.dni && changes.dni !== student.docs[0].data().dni) {
    const taken = await db.collection('alumnos').where('dni', '==', changes.dni).limit(1).get();
    if (!taken.empty) fail('already-exists', `Ya existe un alumno con DNI ${changes.dni}`);
  }
  await applyAccountChanges(db, uid, changes);
  if (!student.empty && Object.keys(changes).length) await student.docs[0].ref.update({ ...changes, updatedAt: Timestamp.now() });
  return { success: true };
});
