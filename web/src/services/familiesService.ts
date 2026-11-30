import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { db } from './firebaseConfig';
import { callFunction } from './cloudFunctions';
import type {
  CreateFamilyInput,
  CreateFamilyResult,
  PersonInput,
  Student,
  UpdateStudentInput,
} from '@/types/index';

/**
 * Alumnos y familias (espejo de src/services/firebase/families.ts de la app).
 * `alumnos` y las cuentas familiares solo se escriben desde Cloud Functions.
 */

const toStudent = (id: string, data: any): Student => ({
  id,
  dni: data.dni ?? '',
  displayName: data.displayName ?? '',
  level: data.level,
  cursoId: data.cursoId ?? '',
  tutorIds: data.tutorIds || [],
  familyUserIds: data.familyUserIds || [],
  accountUserId: data.accountUserId ?? null,
});

const byName = (a: { displayName: string }, b: { displayName: string }) =>
  a.displayName.localeCompare(b.displayName, 'es');

/** Alumno + tutores (reutiliza tutores existentes por DNI) + cuenta propia opcional. */
export const createFamily = (input: CreateFamilyInput) =>
  callFunction<CreateFamilyResult>('createFamily', input);

export const updateStudent = (studentId: string, changes: UpdateStudentInput) =>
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

/** Contraseña de una cuenta familiar (queda con `passwordChanged: false`). */
export const setFamilyPassword = (userId: string, password: string) =>
  callFunction<{ success: boolean }>('setFamilyPassword', { userId, password });

/** Todos los alumnos (personal). */
export const getAllStudents = async (): Promise<Student[]> => {
  const snapshot = await getDocs(collection(db, 'alumnos'));
  return snapshot.docs.map(item => toStudent(item.id, item.data())).sort(byName);
};

/** `config/auth.forcePasswordChange`: pedir contraseña nueva a quien entra con una asignada. */
export const getForcePasswordChange = async (): Promise<boolean> => {
  const snapshot = await getDoc(doc(db, 'config', 'auth'));
  return snapshot.exists() && snapshot.data().forcePasswordChange === true;
};

export const setForcePasswordChange = (value: boolean) =>
  setDoc(doc(db, 'config', 'auth'), { forcePasswordChange: value }, { merge: true });
