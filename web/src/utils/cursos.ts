import type { StudentLevel } from '@/types/index';

/** Misma lista que `getCursos` de la app (src/services/firebase/salas.ts) y que valida `createFamily`. */
export interface Curso {
  id: string;
  label: string;
}

export const LEVELS: StudentLevel[] = ['inicial', 'primario', 'secundario'];

export const LEVEL_LABELS: Record<StudentLevel, string> = {
  inicial: 'Inicial',
  primario: 'Primario',
  secundario: 'Secundario',
};

export const getCursos = (level: StudentLevel): Curso[] => {
  if (level === 'inicial') {
    return [3, 4, 5].flatMap(edad =>
      ['TM', 'TT'].map(turno => ({
        id: `sala-${edad}-${turno.toLowerCase()}`,
        label: `INICIAL SALA DE ${edad} AÑOS ${turno}`,
      })),
    );
  }
  if (level === 'primario') {
    return Array.from({ length: 6 }, (_, i) => i + 1).flatMap(grado =>
      ['TM', 'TT'].map(turno => ({
        id: `grado-${grado}-${turno.toLowerCase()}`,
        label: `${grado}° GRADO ${turno}`,
      })),
    );
  }
  return Array.from({ length: 6 }, (_, i) => ({ id: `sec-${i + 1}`, label: `SEC ${i + 1}° AÑO` }));
};

export const cursoLabel = (level: StudentLevel, cursoId: string): string =>
  getCursos(level).find(curso => curso.id === cursoId)?.label ?? cursoId;

/** DNI: solo dígitos, 7 u 8 (igual que la validación de las Cloud Functions). */
export const cleanDni = (value: string): string => value.replace(/\D/g, '');
export const isValidDni = (value: string): boolean => /^\d{7,8}$/.test(cleanDni(value));

export const DEFAULT_FAMILY_PASSWORD = 'Pass1234';
