// Web App Types (shared with mobile types)

/** Roles de la app móvil. Un usuario puede tener uno o varios (multirol, pendiente). */
export type UserRole = 'admin' | 'equipo directivo' | 'representante legal' | 'preceptor' | 'familia' | 'user';

export interface User {
  id: string;
  /** Un rol o varios (multirol). Usar `rolesOf` / `hasRole` de `@/utils/roles`. */
  role: UserRole | UserRole[];
  email?: string;
  dni?: string;
  displayName: string;
  photoURL?: string;
  createdAt: Date;
  updatedAt: Date;
  enabledAt?: Date;
  pushTokens: string[];
  isEnabled: boolean;
  lastLogin?: Date;
  /** Familia: alumnos que puede ver (sus hijos, o el propio alumno). */
  studentIds?: string[];
  /** Familia: cuenta propia de un alumno de secundario. */
  studentAccount?: boolean;
  /** false: se creó o se le asignó una contraseña desde administración y todavía no la cambió. */
  passwordChanged?: boolean;
}

/** Alta de personal (`createManagedUser`). `familia` nunca va acá: se agrega al vincularlo como tutor. */
export interface CreateUserCredentials {
  displayName: string;
  /** Roles de personal (al menos uno). */
  roles: UserRole[];
  email?: string;
  /** Opcional: permite vincularlo como tutor de un alumno más adelante. */
  dni?: string;
  password: string;
  isEnabled?: boolean;
}

export interface UpdateUserData {
  /** Solo familias: nueva contraseña (vacío = no cambiarla). */
  password?: string;
  displayName?: string;
  email?: string;
  dni?: string;
  photoURL?: string;
  isEnabled?: boolean;
  enabledAt?: Date;
  /** Solo cuentas con email: roles de personal (sin `familia`). Si cambian se usa `setUserRoles`. */
  roles?: UserRole[];
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

// ==================== Alumnos y familias ====================

export type StudentLevel = 'inicial' | 'primario' | 'secundario';

/** Alumno (colección `alumnos`). Solo lo escriben las Cloud Functions. */
export interface Student {
  id: string;
  dni: string;
  displayName: string;
  level: StudentLevel;
  cursoId: string;
  tutorIds: string[];
  familyUserIds: string[];
  accountUserId: string | null;
}

export interface PersonInput {
  dni: string;
  displayName: string;
}

export interface CreateFamilyInput {
  student: PersonInput & { level: StudentLevel; cursoId: string };
  tutors: PersonInput[];
  studentAccess?: boolean;
  password: string;
  isEnabled?: boolean;
}

export interface CreateFamilyResult {
  studentId: string;
  createdUserIds: string[];
  linkedUserIds: string[];
}

export type UpdateStudentInput = Partial<PersonInput> & { level?: StudentLevel; cursoId?: string };
