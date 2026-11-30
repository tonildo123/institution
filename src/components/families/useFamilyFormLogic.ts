import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { createFamily, getFamilyAccounts } from '@/services/firebase/families';
import { getCursos } from '@/services/firebase/salas';
import { DEFAULT_FAMILY_PASSWORD, StudentLevel } from '@/types';
import { cleanPersonName, errorMessage, isValidPassword, onlyDigits, validatePerson } from './familyValidation';

export interface TutorDraft {
  key: string;
  displayName: string;
  dni: string;
}

export const MAX_TUTORS = 6;

interface Options {
  presetLevel?: StudentLevel;
  presetCursoId?: string;
  onCreated: (studentId: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

export const LEVEL_LABELS: Record<StudentLevel, string> = { inicial: 'Inicial', primario: 'Primario', secundario: 'Secundario' };

export const useFamilyFormLogic = ({ presetLevel, presetCursoId, onCreated, onBusyChange }: Options) => {
  const nextKey = useRef(1);
  const newTutor = (): TutorDraft => ({ key: `tutor-${nextKey.current++}`, displayName: '', dni: '' });

  const [studentName, setStudentName] = useState('');
  const [studentDni, setStudentDni] = useState('');
  const [level, setLevelState] = useState<StudentLevel | null>(presetLevel ?? null);
  const [cursoId, setCursoId] = useState(presetCursoId ?? '');
  const [studentAccess, setStudentAccessState] = useState(false);
  const [tutors, setTutors] = useState<TutorDraft[]>(() => [newTutor()]);
  const [password, setPassword] = useState(DEFAULT_FAMILY_PASSWORD);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { onBusyChange?.(saving); }, [saving, onBusyChange]);

  const cursos = level ? getCursos(level) : [];
  const canHaveOwnAccess = level === 'secundario';

  const setLevel = (value: StudentLevel) => {
    if (presetLevel) return;
    setLevelState(value);
    setCursoId('');
    if (value !== 'secundario') setStudentAccessState(false);
  };

  const setStudentAccess = (value: boolean) => setStudentAccessState(canHaveOwnAccess && value);

  const updateTutor = (key: string, field: 'displayName' | 'dni', value: string) =>
    setTutors(current => current.map(tutor => tutor.key === key ? { ...tutor, [field]: field === 'dni' ? onlyDigits(value) : value } : tutor));

  const addTutor = () => setTutors(current => current.length >= MAX_TUTORS ? current : [...current, newTutor()]);

  const removeTutor = (key: string) => setTutors(current => current.filter(tutor => tutor.key !== key));

  const reset = () => {
    setStudentName('');
    setStudentDni('');
    setLevelState(presetLevel ?? null);
    setCursoId(presetCursoId ?? '');
    setStudentAccessState(false);
    setTutors([newTutor()]);
    setPassword(DEFAULT_FAMILY_PASSWORD);
    setShowPassword(false);
  };

  /** Filas de tutor completamente vacías se ignoran. */
  const filledTutors = () => tutors.filter(tutor => tutor.displayName.trim() || tutor.dni.trim());

  const validate = (): string | null => {
    const studentError = validatePerson({ displayName: studentName, dni: studentDni }, 'el alumno');
    if (studentError) return studentError;
    if (!level) return 'Elegí el nivel del alumno.';
    if (!cursos.some(curso => curso.id === cursoId)) return 'Elegí el curso del alumno.';
    const list = filledTutors();
    if (list.length === 0 && !studentAccess) return 'Cargá al menos un tutor.';
    if (list.length > MAX_TUTORS) return `Podés cargar hasta ${MAX_TUTORS} tutores por alumno.`;
    const dnis = new Set<string>();
    for (const [index, tutor] of list.entries()) {
      const tutorError = validatePerson(tutor, `el tutor ${index + 1}`);
      if (tutorError) return tutorError;
      const dni = onlyDigits(tutor.dni);
      if (dni === onlyDigits(studentDni)) return `El DNI del tutor ${index + 1} no puede ser el del alumno.`;
      if (dnis.has(dni)) return `El DNI ${dni} está repetido entre los tutores.`;
      dnis.add(dni);
    }
    if (!isValidPassword(password)) return 'La contraseña inicial debe tener entre 6 y 128 caracteres.';
    return null;
  };

  const submit = async () => {
    if (saving) return;
    const error = validate();
    if (error) {
      Alert.alert('Revisá los datos', error);
      return;
    }
    const tutorInputs = filledTutors().map(tutor => ({ displayName: cleanPersonName(tutor.displayName), dni: onlyDigits(tutor.dni) }));
    const student = { displayName: cleanPersonName(studentName), dni: onlyDigits(studentDni), level: level!, cursoId };
    setSaving(true);
    try {
      const result = await createFamily({ student, tutors: tutorInputs, studentAccess, password });
      // Los tutores reutilizados conservan su contraseña: se identifican por DNI.
      const reused = await getFamilyAccounts(result.linkedUserIds).catch(() => null);
      const lines = [`Se creó el alumno ${student.displayName}.`];
      if (reused) {
        const reusedDnis = new Set(reused.map(user => user.dni));
        const created = tutorInputs.filter(tutor => !reusedDnis.has(tutor.dni)).map(tutor => tutor.displayName);
        const linked = tutorInputs.filter(tutor => reusedDnis.has(tutor.dni))
          .map(tutor => reused.find(user => user.dni === tutor.dni)?.displayName || tutor.displayName);
        if (created.length) lines.push(`Tutores con cuenta nueva: ${created.join(', ')}. Ingresan con su DNI y la contraseña inicial.`);
        if (linked.length) lines.push(`Tutores que ya tenían cuenta (se vincularon y conservan su contraseña): ${linked.join(', ')}.`);
      } else {
        const createdTutors = result.createdUserIds.length - (studentAccess ? 1 : 0);
        lines.push(`Tutores con cuenta nueva: ${createdTutors}. Tutores que ya tenían cuenta: ${result.linkedUserIds.length}.`);
      }
      if (studentAccess) lines.push('El alumno ingresa con su propio DNI y la contraseña inicial.');
      Alert.alert('Familia creada', lines.join('\n\n'));
      reset();
      onCreated(result.studentId);
    } catch (err) {
      Alert.alert('Error', errorMessage(err, 'No se pudo crear la familia. Actualizá la lista antes de reintentar.'));
    } finally {
      setSaving(false);
    }
  };

  return {
    studentName,
    studentDni,
    level,
    cursoId,
    cursos,
    studentAccess,
    canHaveOwnAccess,
    tutors,
    password,
    showPassword,
    saving,
    levelLocked: Boolean(presetLevel),
    cursoLocked: Boolean(presetCursoId),
    tutorsRequired: !studentAccess,
    canAddTutor: tutors.length < MAX_TUTORS,
    handleStudentNameChange: setStudentName,
    handleStudentDniChange: (value: string) => setStudentDni(onlyDigits(value)),
    handleLevelChange: setLevel,
    handleCursoChange: (value: string) => { if (!presetCursoId) setCursoId(value); },
    handleStudentAccessChange: setStudentAccess,
    handleTutorChange: updateTutor,
    handleAddTutor: addTutor,
    handleRemoveTutor: removeTutor,
    handlePasswordChange: setPassword,
    toggleShowPassword: () => setShowPassword(visible => !visible),
    handleSubmit: submit,
  };
};
