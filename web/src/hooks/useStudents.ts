import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Student, StudentLevel, User } from '@/types/index';
import * as familiesService from '@/services/familiesService';
import { cleanDni, cursoLabel, DEFAULT_FAMILY_PASSWORD, getCursos, isValidDni } from '@/utils/cursos';

/**
 * Lógica de la vista Alumnos: listar, filtrar y gestionar alumnos y sus tutores.
 * `users` viene de useUsers (ya cargados) para mostrar nombres de tutores;
 * `reloadUsers` se llama cuando una acción crea o borra cuentas familiares.
 */

interface UseStudentsOptions {
  users: User[];
  reloadUsers: () => Promise<unknown>;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export type StudentPanel =
  | { type: 'edit'; student: Student }
  | { type: 'addTutor'; student: Student }
  | null;

export const useStudents = ({ users, reloadUsers, onSuccess, onError }: UseStudentsOptions) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [levelFilter, setLevelFilterState] = useState<StudentLevel | 'all'>('all');
  const [cursoFilter, setCursoFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState<StudentPanel>(null);

  // Formulario del panel (editar alumno / agregar tutor)
  const [formName, setFormName] = useState('');
  const [formDni, setFormDni] = useState('');
  const [formLevel, setFormLevel] = useState<StudentLevel>('inicial');
  const [formCursoId, setFormCursoId] = useState('');
  const [formPassword, setFormPassword] = useState(DEFAULT_FAMILY_PASSWORD);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const usersById = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);
  const userName = useCallback((id: string) => usersById.get(id)?.displayName ?? 'Cuenta no encontrada', [usersById]);

  const loadStudents = useCallback(async () => {
    setIsLoading(true);
    try {
      setStudents(await familiesService.getAllStudents());
    } catch (err: any) {
      onError(err.message || 'No se pudieron cargar los alumnos');
    } finally {
      setIsLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const setLevelFilter = (value: StudentLevel | 'all') => {
    setLevelFilterState(value);
    setCursoFilter('all');
  };

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter(student => {
      if (levelFilter !== 'all' && student.level !== levelFilter) return false;
      if (cursoFilter !== 'all' && student.cursoId !== cursoFilter) return false;
      if (!term) return true;
      const haystack = [
        student.displayName,
        student.dni,
        ...student.tutorIds.map(id => usersById.get(id)?.displayName ?? ''),
        ...student.tutorIds.map(id => usersById.get(id)?.dni ?? ''),
      ].join(' ').toLowerCase();
      return haystack.includes(term);
    });
  }, [students, levelFilter, cursoFilter, search, usersById]);

  const openEdit = (student: Student) => {
    setPanel({ type: 'edit', student });
    setFormName(student.displayName);
    setFormDni(student.dni);
    setFormLevel(student.level);
    setFormCursoId(student.cursoId);
    setFormErrors({});
  };

  const openAddTutor = (student: Student) => {
    setPanel({ type: 'addTutor', student });
    setFormName('');
    setFormDni('');
    setFormPassword(DEFAULT_FAMILY_PASSWORD);
    setFormErrors({});
  };

  const closePanel = () => setPanel(null);

  const changeFormLevel = (value: StudentLevel) => {
    setFormLevel(value);
    setFormCursoId('');
  };

  /** Ejecuta una acción remota mostrando el resultado y recargando listas. */
  const run = async (action: () => Promise<string>, reloadAccounts: boolean): Promise<boolean> => {
    setIsLoading(true);
    try {
      const message = await action();
      await Promise.all([loadStudents(), reloadAccounts ? reloadUsers() : Promise.resolve()]);
      onSuccess(message);
      return true;
    } catch (err: any) {
      onError(err.message || 'No se pudo completar la operación');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const submitPanel = async (e: FormEvent) => {
    e.preventDefault();
    if (!panel) return;
    const errors: Record<string, string> = {};
    if (!formName.trim()) errors.name = 'Nombre y apellido requerido';
    if (!isValidDni(formDni)) errors.dni = 'El DNI debe tener 7 u 8 dígitos';

    if (panel.type === 'edit') {
      if (!formCursoId) errors.cursoId = 'Elegí un curso';
      if (panel.student.accountUserId && formLevel !== 'secundario') {
        errors.cursoId = 'El alumno tiene cuenta propia: solo puede estar en secundario';
      }
      setFormErrors(errors);
      if (Object.keys(errors).length > 0) return;

      const { student } = panel;
      const changes = {
        ...(formName.trim() !== student.displayName ? { displayName: formName.trim() } : {}),
        ...(formDni !== student.dni ? { dni: formDni } : {}),
        ...(formLevel !== student.level || formCursoId !== student.cursoId ? { level: formLevel, cursoId: formCursoId } : {}),
      };
      if (Object.keys(changes).length === 0) {
        closePanel();
        return;
      }
      const ok = await run(async () => {
        await familiesService.updateStudent(student.id, changes);
        return `Alumno "${formName.trim()}" actualizado`;
      }, Boolean(student.accountUserId));
      if (ok) closePanel();
      return;
    }

    // Agregar tutor
    const { student } = panel;
    if (formDni === student.dni) errors.dni = 'No puede ser el DNI del alumno';
    if (student.familyUserIds.some(id => usersById.get(id)?.dni === formDni)) errors.dni = 'Ese DNI ya está vinculado a este alumno';
    if (formPassword.length < 6 || formPassword.length > 128) errors.password = 'Entre 6 y 128 caracteres';
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const ok = await run(async () => {
      const result = await familiesService.linkTutor(student.id, { dni: formDni, displayName: formName.trim() }, formPassword);
      return result.created
        ? `Tutor "${formName.trim()}" creado y vinculado a ${student.displayName}`
        : `El DNI ${formDni} ya tenía cuenta: se vinculó a ${student.displayName} y conserva su contraseña`;
    }, true);
    if (ok) closePanel();
  };

  const removeTutor = async (student: Student, userId: string) => {
    const name = userName(userId);
    const confirmed = window.confirm(
      `¿Quitar a ${name} como tutor de ${student.displayName}?\n\n` +
      'Si no tiene otros alumnos vinculados, su cuenta se elimina y ya no va a poder ingresar.',
    );
    if (!confirmed) return;
    await run(async () => {
      const result = await familiesService.unlinkTutor(student.id, userId);
      return result.deletedAccount
        ? `${name} se desvinculó y su cuenta se eliminó (no tenía otros alumnos)`
        : `${name} se desvinculó de ${student.displayName}`;
    }, true);
  };

  const removeStudent = async (student: Student) => {
    const confirmed = window.confirm(
      `¿Eliminar al alumno ${student.displayName} (DNI ${student.dni})?\n\n` +
      'También se eliminan las cuentas familiares que queden sin alumnos vinculados. No se puede deshacer.',
    );
    if (!confirmed) return;
    await run(async () => {
      const result = await familiesService.deleteStudent(student.id);
      const removed = result.deletedAccounts.length;
      return `Alumno "${student.displayName}" eliminado` +
        (removed > 0 ? `. Cuentas familiares eliminadas: ${removed}` : '');
    }, true);
  };

  return {
    students,
    filteredStudents,
    isLoading,
    loadStudents,
    levelFilter, setLevelFilter,
    cursoFilter, setCursoFilter,
    cursoOptions: levelFilter === 'all' ? [] : getCursos(levelFilter),
    search, setSearch,
    userName,
    cursoLabel,
    panel, openEdit, openAddTutor, closePanel, submitPanel,
    form: {
      name: formName, setName: setFormName,
      dni: formDni, setDni: (value: string) => setFormDni(cleanDni(value)),
      level: formLevel, setLevel: changeFormLevel,
      cursoId: formCursoId, setCursoId: setFormCursoId,
      cursos: getCursos(formLevel),
      password: formPassword, setPassword: setFormPassword,
      errors: formErrors,
    },
    removeTutor,
    removeStudent,
  };
};
