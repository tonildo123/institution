import { collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebaseConfig';
import { messageForError } from '@/utils/connectionErrors';
import { CreateFamilyInput, CreateFamilyResult, PersonInput, Student, StudentLevel, User } from '@/types';

/** Llama a una Cloud Function `onCall` con la sesión actual. */
async function callFunction<T>(name: string, data: unknown): Promise<T> {
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error('Ingresá con una cuenta administrativa.');
  const token = await auth.currentUser.getIdToken();
  let response: Response;
  try {
    response = await fetch(`https://us-central1-${auth.app.options.projectId}.cloudfunctions.net/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data }),
    });
  } catch (error) {
    throw new Error(messageForError(error, 'No se pudo conectar. Revisá la conexión y actualizá la lista antes de reintentar.'));
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) throw new Error(payload.error?.message || `No se pudo completar la operación (HTTP ${response.status})`);
  return (payload.result ?? payload.data) as T;
}

const toStudent = (id: string, data: any): Student => ({
  id,
  dni: data.dni,
  displayName: data.displayName,
  level: data.level,
  cursoId: data.cursoId,
  tutorIds: data.tutorIds || [],
  familyUserIds: data.familyUserIds || [],
  accountUserId: data.accountUserId ?? null,
});

const byName = (a: { displayName: string }, b: { displayName: string }) => a.displayName.localeCompare(b.displayName, 'es');

/** Alumno + tutores (reutiliza tutores existentes por DNI) + cuenta propia opcional. */
export const createFamily = (input: CreateFamilyInput) => callFunction<CreateFamilyResult>('createFamily', input);

export const updateStudent = (studentId: string, changes: Partial<PersonInput> & { level?: StudentLevel; cursoId?: string }) =>
  callFunction<{ success: boolean }>('updateStudent', { studentId, ...changes });

/** Vincula un tutor por DNI. Si no tiene cuenta, se crea con `password`. */
export const linkTutor = (studentId: string, tutor: PersonInput, password: string) =>
  callFunction<{ userId: string; created: boolean }>('linkTutor', { studentId, tutor, password });

/** Desvincula un tutor; si queda sin alumnos, su cuenta se borra. */
export const unlinkTutor = (studentId: string, userId: string) =>
  callFunction<{ success: boolean; deletedAccount: boolean }>('unlinkTutor', { studentId, userId });

/** Borra el alumno y las cuentas familiares que queden sin alumnos. */
export const deleteStudent = (studentId: string) =>
  callFunction<{ success: boolean; deletedAccounts: string[] }>('deleteStudent', { studentId });

/** Nombre o DNI de una cuenta familiar (el DNI también cambia el acceso). */
export const updateFamilyAccount = (userId: string, changes: Partial<PersonInput>) =>
  callFunction<{ success: boolean }>('updateFamilyAccount', { userId, ...changes });

/** Alumnos de un curso (administración y docentes). */
export const getStudentsInCurso = async (level: StudentLevel, cursoId: string): Promise<Student[]> => {
  const snapshot = await getDocs(query(collection(db, 'alumnos'), where('level', '==', level), where('cursoId', '==', cursoId)));
  return snapshot.docs.map(item => toStudent(item.id, item.data())).sort(byName);
};

/** Todos los alumnos (administración y docentes). */
export const getAllStudents = async (): Promise<Student[]> => {
  const snapshot = await getDocs(collection(db, 'alumnos'));
  return snapshot.docs.map(item => toStudent(item.id, item.data())).sort(byName);
};

/** Alumnos vinculados a una cuenta familiar (sus hijos, o el propio alumno). */
export const getMyStudents = async (userId: string): Promise<Student[]> => {
  const snapshot = await getDocs(query(collection(db, 'alumnos'), where('familyUserIds', 'array-contains', userId)));
  return snapshot.docs.map(item => toStudent(item.id, item.data())).sort(byName);
};

/** Perfiles de las cuentas familiares de un alumno (solo personal). */
export const getFamilyAccounts = async (userIds: string[]): Promise<User[]> => {
  const profiles = await Promise.all(userIds.map(id => getDoc(doc(db, 'users', id))));
  return profiles.filter(item => item.exists()).map(item => ({ ...(item.data() as User), id: item.id }));
};

/** `config/auth.forcePasswordChange`: pedir contraseña nueva a quien entra con una asignada. */
export const getForcePasswordChange = async (): Promise<boolean> => {
  const snapshot = await getDoc(doc(db, 'config', 'auth'));
  return snapshot.exists() && snapshot.data().forcePasswordChange === true;
};

export const markPasswordChanged = (userId: string) =>
  updateDoc(doc(db, 'users', userId), { passwordChanged: true });
