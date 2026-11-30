import { useCallback, useEffect, useRef, useState } from 'react';
import { getFamilyAccounts, getStudentsInCurso } from '@/services/firebase/families';
import { getCursos } from '@/services/firebase/salas';
import { Student, StudentLevel, User } from '@/types';

/**
 * Alumnos de un curso con sus cuentas familiares.
 * Sin curso concreto (nivel completo o `turno-tm`/`turno-tt`) carga todos los cursos que correspondan.
 */
export const useCursoStudents = (level: StudentLevel, cursoId?: string) => {
  const allCursos = getCursos(level);
  const isRealCurso = Boolean(cursoId && allCursos.some(curso => curso.id === cursoId));
  const turno = cursoId?.startsWith('turno-') ? cursoId.slice(-2) : null;
  const cursoIds = isRealCurso ? [cursoId!] : allCursos.filter(curso => !turno || curso.id.endsWith(`-${turno}`)).map(curso => curso.id);
  const cursoKey = cursoIds.join(',');

  const [students, setStudents] = useState<Student[]>([]);
  const [accounts, setAccounts] = useState<Record<string, User>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const active = useRef(true);

  const reload = useCallback(async () => {
    try {
      const ids = cursoKey.split(',').filter(Boolean);
      const lists = await Promise.all(ids.map(id => getStudentsInCurso(level, id)));
      const loaded = lists.flat();
      const familyIds = [...new Set(loaded.flatMap(student => student.familyUserIds))];
      const profiles = await getFamilyAccounts(familyIds);
      if (!active.current) return;
      setStudents(loaded);
      setAccounts(Object.fromEntries(profiles.map(user => [user.id, user])));
      setError(false);
    } catch {
      if (active.current) setError(true);
    } finally {
      if (active.current) setLoading(false);
    }
  }, [level, cursoKey]);

  useEffect(() => {
    active.current = true;
    setLoading(true);
    reload();
    return () => { active.current = false; };
  }, [reload]);

  return { students, accounts, loading, error, reload, isRealCurso, cursoIds };
};
