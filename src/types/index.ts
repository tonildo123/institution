// Global Types

export type UserRole = 'admin' | 'familia' | 'preceptor' | 'equipo directivo' | 'representante legal';

/**
 * Credenciales requeridas por rol:
 * - admin: email + password
 * - familia: dni + password
 * - preceptor: email + password
 * - equipo directivo: email + password
 * - representante legal: email + password
 */
export interface User {
  id: string;
  /** En la sesión de la app: el rol activo. En Firestore puede ser un texto o una lista. */
  role: UserRole;
  /** Sesión: todos los roles de la cuenta. */
  roles?: UserRole[];
  /** Sesión: `role` tal como está guardado en Firestore. */
  storedRole?: UserRole | UserRole[];

  // Credenciales (varían según el rol)
  email?: string;        // admin, preceptor
  dni?: string;          // familia
  password?: string;     // (nunca enviado desde el cliente)

  // Información personal
  displayName: string;
  photoURL?: string;

  // Timestamps (pueden ser Date o string ISO cuando vienen de Redux)
  createdAt: Date | string;
  updatedAt: Date | string;
  enabledAt?: Date | string;      // Cuándo se habilitó la cuenta

  // Tokens para notificaciones push
  pushTokens: Array<{
    token: string;           // Token FCM
    savedAt: string;         // Fecha en ISO string (cuándo se registró)
  }>;

  // Familias: alumnos que puede ver (tutor o cuenta propia del alumno).
  studentIds?: string[];
  studentAccount?: boolean;
  // false: se creó o se le asignó una contraseña desde administración y todavía no la cambió.
  passwordChanged?: boolean;

  assignedLevels?: Array<'inicial' | 'primario' | 'secundario'>;
  assignedCursos?: string[];

  // Metadata
  isEnabled: boolean;    // Cuenta habilitada/deshabilitada
  lastLogin?: Date | string;
}

export interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignUpCredentials extends LoginCredentials {
  displayName: string;
}

/**
 * Credenciales para crear usuario desde el admin panel
 */
export interface CreateUserCredentials {
  displayName: string;
  role: UserRole;
  email?: string;      // Requerido para admin, preceptor, equipo directivo, representante legal
  dni?: string;        // Requerido para familia
  password: string;
  isEnabled?: boolean;
}

/**
 * Datos de usuario para actualizar (sin password)
 */
export interface UpdateUserData {
  displayName?: string;
  email?: string;
  dni?: string;
  photoURL?: string;
  isEnabled?: boolean;
  enabledAt?: Date;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export type StudentLevel = 'inicial' | 'primario' | 'secundario';

/** Alumno (colección `alumnos`). Lo ven todas las cuentas de su familia. */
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

/** Alta de familia: alumno + tutores (al menos uno, salvo secundario con cuenta propia). */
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

/** Contraseña inicial de las cuentas familiares creadas por administración. */
export const DEFAULT_FAMILY_PASSWORD = 'Pass1234';
