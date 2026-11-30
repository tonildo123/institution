import { useState, type FormEvent } from 'react';
import type { CreateFamilyInput, StudentLevel } from '@/types/index';
import { cleanDni, DEFAULT_FAMILY_PASSWORD, getCursos, isValidDni } from '@/utils/cursos';

/** Lógica del alta de familia: alumno + tutores (+ cuenta propia en secundario). */

export interface TutorRow {
  key: number;
  displayName: string;
  dni: string;
}

const MAX_TUTORS = 6;
let nextKey = 1;
const emptyTutor = (): TutorRow => ({ key: nextKey++, displayName: '', dni: '' });

export const useFamilyForm = (onSubmit: (input: CreateFamilyInput) => Promise<boolean>) => {
  const [studentName, setStudentName] = useState('');
  const [studentDni, setStudentDni] = useState('');
  const [level, setLevelState] = useState<StudentLevel>('inicial');
  const [cursoId, setCursoId] = useState('');
  const [studentAccess, setStudentAccess] = useState(false);
  const [tutors, setTutors] = useState<TutorRow[]>(() => [emptyTutor()]);
  const [password, setPassword] = useState(DEFAULT_FAMILY_PASSWORD);
  const [isEnabled, setIsEnabled] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const cursos = getCursos(level);

  const setLevel = (value: StudentLevel) => {
    setLevelState(value);
    setCursoId('');
    if (value !== 'secundario') setStudentAccess(false);
  };

  const addTutor = () => setTutors(current => (current.length >= MAX_TUTORS ? current : [...current, emptyTutor()]));
  const removeTutor = (key: number) => setTutors(current => current.filter(t => t.key !== key));
  const updateTutor = (key: number, field: 'displayName' | 'dni', value: string) =>
    setTutors(current => current.map(t => (t.key === key ? { ...t, [field]: field === 'dni' ? cleanDni(value) : value } : t)));

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!studentName.trim()) next.studentName = 'Nombre y apellido requerido';
    if (!isValidDni(studentDni)) next.studentDni = 'El DNI debe tener 7 u 8 dígitos';
    if (!cursoId) next.cursoId = 'Elegí un curso';

    // Filas totalmente vacías se ignoran; las incompletas se marcan.
    const filled = tutors.filter(t => t.displayName.trim() || t.dni);
    const seen = new Set<string>([studentDni]);
    filled.forEach(t => {
      if (!t.displayName.trim()) next[`tutorName-${t.key}`] = 'Nombre requerido';
      if (!isValidDni(t.dni)) next[`tutorDni-${t.key}`] = 'El DNI debe tener 7 u 8 dígitos';
      else if (t.dni === studentDni) next[`tutorDni-${t.key}`] = 'No puede ser el DNI del alumno';
      else if (seen.has(t.dni)) next[`tutorDni-${t.key}`] = 'DNI repetido';
      seen.add(t.dni);
    });
    if (filled.length === 0 && !studentAccess) {
      next.tutors = 'Cargá al menos un tutor (o marcá que el alumno de secundario tiene acceso propio)';
    }
    if (password.length < 6 || password.length > 128) next.password = 'Entre 6 y 128 caracteres';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const reset = () => {
    setStudentName('');
    setStudentDni('');
    setLevelState('inicial');
    setCursoId('');
    setStudentAccess(false);
    setTutors([emptyTutor()]);
    setPassword(DEFAULT_FAMILY_PASSWORD);
    setIsEnabled(true);
    setErrors({});
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    const ok = await onSubmit({
      student: { dni: studentDni, displayName: studentName.trim(), level, cursoId },
      tutors: tutors
        .filter(t => t.displayName.trim() || t.dni)
        .map(t => ({ dni: t.dni, displayName: t.displayName.trim() })),
      studentAccess: level === 'secundario' && studentAccess,
      password,
      isEnabled,
    });
    if (ok) reset();
  };

  return {
    studentName, setStudentName,
    studentDni, setStudentDni: (value: string) => setStudentDni(cleanDni(value)),
    level, setLevel,
    cursoId, setCursoId,
    cursos,
    studentAccess, setStudentAccess,
    tutors, addTutor, removeTutor, updateTutor,
    canAddTutor: tutors.length < MAX_TUTORS,
    password, setPassword,
    isEnabled, setIsEnabled,
    errors,
    handleSubmit,
  };
};
