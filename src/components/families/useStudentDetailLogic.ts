import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { deleteStudent, linkTutor, unlinkTutor, updateStudent } from '@/services/firebase/families';
import { setFamilyPassword } from '@/services/firebase/createAccount';
import { getCursos, getTransferCursos } from '@/services/firebase/salas';
import { DEFAULT_FAMILY_PASSWORD, Student, StudentLevel, User } from '@/types';
import { cursoDisplayLabel } from '@/utils/cursoDisplayLabel';
import { cleanPersonName, errorMessage, isValidPassword, onlyDigits, validatePerson } from './familyValidation';

interface Options {
  student: Student;
  accounts: Record<string, User>;
  /** Recarga los alumnos del curso después de un cambio. */
  onChanged: () => Promise<void>;
  onDeleted: () => void;
  onBusyChange?: (busy: boolean) => void;
}

const cursoLabel = (level: StudentLevel, cursoId: string) =>
  cursoDisplayLabel(getCursos(level).find(curso => curso.id === cursoId)?.label || cursoId);

export const useStudentDetailLogic = ({ student, accounts, onChanged, onDeleted, onBusyChange }: Options) => {
  const [displayName, setDisplayName] = useState(student.displayName);
  const [dni, setDni] = useState(student.dni);
  const [targetLevel, setTargetLevel] = useState<StudentLevel>(student.level);
  const [targetCurso, setTargetCurso] = useState(student.cursoId);
  const [newTutor, setNewTutor] = useState({ displayName: '', dni: '', password: DEFAULT_FAMILY_PASSWORD });
  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const [passwordValue, setPasswordValue] = useState(DEFAULT_FAMILY_PASSWORD);
  const [saving, setSaving] = useState(false);

  useEffect(() => { onBusyChange?.(saving); }, [saving, onBusyChange]);

  // Al recargar el alumno (por ejemplo, tras guardar) se vuelven a tomar sus datos.
  useEffect(() => {
    setDisplayName(student.displayName);
    setDni(student.dni);
    setTargetLevel(student.level);
    setTargetCurso(student.cursoId);
  }, [student.displayName, student.dni, student.level, student.cursoId]);

  const tutors = student.tutorIds.map(id => accounts[id]).filter((user): user is User => Boolean(user));
  const ownAccount = student.accountUserId ? accounts[student.accountUserId] || null : null;

  // Con cuenta propia el alumno solo puede estar en secundario.
  const transferCursos = getTransferCursos(student.level, student.cursoId)
    .filter(curso => !student.accountUserId || curso.level === 'secundario');
  const transferLevels = [...new Set(transferCursos.map(curso => curso.level))];

  const run = async (task: () => Promise<void>, failure: string) => {
    if (saving) return;
    setSaving(true);
    try {
      await task();
    } catch (err) {
      Alert.alert('Error', errorMessage(err, failure));
    } finally {
      setSaving(false);
    }
  };

  const selectLevel = (level: StudentLevel) => {
    setTargetLevel(level);
    setTargetCurso(level === student.level ? student.cursoId : transferCursos.find(curso => curso.level === level)?.id || '');
  };

  const saveStudent = () => {
    const error = validatePerson({ displayName, dni }, 'el alumno');
    if (error) { Alert.alert('Revisá los datos', error); return; }
    if (!targetCurso) { Alert.alert('Curso requerido', 'Elegí el curso del alumno.'); return; }
    const changes: Parameters<typeof updateStudent>[1] = {};
    const name = cleanPersonName(displayName);
    const cleanDni = onlyDigits(dni);
    if (name !== student.displayName) changes.displayName = name;
    if (cleanDni !== student.dni) changes.dni = cleanDni;
    const moved = targetLevel !== student.level || targetCurso !== student.cursoId;
    if (moved) { changes.level = targetLevel; changes.cursoId = targetCurso; }
    if (Object.keys(changes).length === 0) { Alert.alert('Sin cambios', 'No modificaste los datos del alumno.'); return; }
    run(async () => {
      await updateStudent(student.id, changes);
      await onChanged();
      Alert.alert('Alumno actualizado', moved
        ? `${name} pasó a ${cursoLabel(targetLevel, targetCurso)}. Sus tutores reciben los envíos del curso nuevo.`
        : 'Los datos del alumno se guardaron.');
    }, 'No se pudieron guardar los cambios del alumno.');
  };

  const addTutor = () => {
    const error = validatePerson(newTutor, 'el tutor');
    if (error) { Alert.alert('Revisá los datos', error); return; }
    const tutorDni = onlyDigits(newTutor.dni);
    if (tutorDni === student.dni) { Alert.alert('Revisá los datos', 'El DNI del tutor no puede ser el del alumno.'); return; }
    if (tutors.some(tutor => tutor.dni === tutorDni)) { Alert.alert('Tutor ya vinculado', 'Ese DNI ya es tutor de este alumno.'); return; }
    if (!isValidPassword(newTutor.password)) { Alert.alert('Contraseña inválida', 'Usá entre 6 y 128 caracteres.'); return; }
    const name = cleanPersonName(newTutor.displayName);
    run(async () => {
      const result = await linkTutor(student.id, { displayName: name, dni: tutorDni }, newTutor.password);
      setNewTutor({ displayName: '', dni: '', password: DEFAULT_FAMILY_PASSWORD });
      await onChanged();
      Alert.alert('Tutor agregado', result.created
        ? `Se creó la cuenta de ${name}. Ingresa con su DNI y la contraseña indicada.`
        : `${name} ya tenía cuenta: se vinculó al alumno y conserva su contraseña.`);
    }, 'No se pudo agregar el tutor.');
  };

  const removeTutor = (tutor: User) => {
    if (student.tutorIds.length <= 1 && !student.accountUserId) {
      Alert.alert('No se puede quitar', 'El alumno debe tener al menos un tutor. Agregá otro antes de quitar a este.');
      return;
    }
    Alert.alert('Quitar tutor',
      `¿Querés quitar a ${tutor.displayName} como tutor de ${student.displayName}? Si no tiene otros alumnos a cargo, su cuenta se eliminará y ya no podrá ingresar.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Quitar', style: 'destructive', onPress: () => run(async () => {
          const result = await unlinkTutor(student.id, tutor.id);
          await onChanged();
          Alert.alert('Tutor quitado', result.deletedAccount
            ? `La cuenta de ${tutor.displayName} se eliminó porque no tenía otros alumnos.`
            : `${tutor.displayName} conserva su cuenta por sus otros alumnos.`);
        }, 'No se pudo quitar el tutor.') },
      ]);
  };

  const openPassword = (userId: string) => {
    setPasswordFor(current => current === userId ? null : userId);
    setPasswordValue(DEFAULT_FAMILY_PASSWORD);
  };

  const savePassword = (account: User) => {
    if (!isValidPassword(passwordValue)) { Alert.alert('Contraseña inválida', 'Usá entre 6 y 128 caracteres.'); return; }
    run(async () => {
      await setFamilyPassword(account.id, passwordValue);
      setPasswordFor(null);
      Alert.alert('Contraseña establecida', `${account.displayName} ya puede ingresar con su DNI y esta contraseña.`);
    }, 'No se pudo establecer la contraseña.');
  };

  const removeStudent = () => {
    Alert.alert('Eliminar alumno',
      `¿Querés eliminar a ${student.displayName}? También se eliminarán su cuenta propia (si tiene) y las cuentas de tutores que no tengan otros alumnos. Esta acción no se puede deshacer.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => run(async () => {
          const result = await deleteStudent(student.id);
          onDeleted();
          Alert.alert('Alumno eliminado', result.deletedAccounts.length
            ? `También se eliminaron ${result.deletedAccounts.length} cuenta(s) familiar(es) que quedaron sin alumnos.`
            : 'Las cuentas de sus tutores se conservan por sus otros alumnos.');
        }, 'No se pudo eliminar el alumno.') },
      ]);
  };

  return {
    displayName,
    dni,
    targetLevel,
    targetCurso,
    transferCursos,
    transferLevels,
    currentCursoLabel: cursoLabel(student.level, student.cursoId),
    tutors,
    ownAccount,
    hasOwnAccess: Boolean(student.accountUserId),
    newTutor,
    passwordFor,
    passwordValue,
    saving,
    handleDisplayNameChange: setDisplayName,
    handleDniChange: (value: string) => setDni(onlyDigits(value)),
    handleLevelChange: selectLevel,
    handleCursoChange: setTargetCurso,
    handleNewTutorChange: (field: 'displayName' | 'dni' | 'password', value: string) =>
      setNewTutor(current => ({ ...current, [field]: field === 'dni' ? onlyDigits(value) : value })),
    handlePasswordValueChange: setPasswordValue,
    handleSaveStudent: saveStudent,
    handleAddTutor: addTutor,
    handleRemoveTutor: removeTutor,
    handleOpenPassword: openPassword,
    handleSavePassword: savePassword,
    handleDeleteStudent: removeStudent,
  };
};
