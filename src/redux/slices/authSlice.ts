import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User, UserRole } from '@/types';
import { rolesOf } from '@/utils/roles';

/**
 * Auth Redux Slice
 * Maneja el estado de autenticación global
 */

interface AuthState {
  /**
   * Usuario de la sesión. `role` es el ROL ACTIVO (el que eligió al entrar), `roles` son todos sus roles
   * y `storedRole` es el valor tal como está en Firestore. Así las pantallas que comparan `user.role`
   * responden al rol elegido.
   */
  user: User | null;
  /** Rol elegido; null si la cuenta tiene varios roles y todavía no eligió. */
  activeRole: UserRole | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  activeRole: null,
  isLoading: false,
  isAuthenticated: false,
  error: null,
};

/**
 * Convierte fechas de Date a ISO strings para que sean serializables en Redux
 * Maneja tanto Date objects como strings que ya vienen serializados
 */
const serializeUser = (user: any): User => {
  if (!user) return user;

  const dateToString = (date: any): string | undefined => {
    if (!date) return undefined;
    if (date instanceof Date) return date.toISOString();
    if (typeof date === 'string') return date;
    return undefined;
  };

  return {
    ...user,
    createdAt: dateToString(user.createdAt) || user.createdAt,
    updatedAt: dateToString(user.updatedAt) || user.updatedAt,
    enabledAt: user.enabledAt ? dateToString(user.enabledAt) : undefined,
  } as User;
};

/** Aplica el rol activo al usuario de la sesión (acepta perfiles de Firestore o ya normalizados). */
const withActiveRole = (state: AuthState, payload: User): User => {
  const user = serializeUser(payload);
  const roles = user.roles?.length ? user.roles : rolesOf(user);
  const storedRole = user.storedRole !== undefined ? user.storedRole : (user.role as UserRole | UserRole[]);
  const active = state.activeRole && roles.includes(state.activeRole) ? state.activeRole
    : roles.length === 1 ? roles[0] : null;
  state.activeRole = active;
  return { ...user, roles, storedRole, role: active ?? roles[0] };
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    // Recuperar usuario del almacenamiento
    setUser: (state, action: PayloadAction<User | null>) => {
      if (!action.payload || (state.user && state.user.id !== action.payload.id)) state.activeRole = null;
      state.user = action.payload ? withActiveRole(state, action.payload) : null;
      state.isAuthenticated = !!action.payload;
    },

    // Elegir con qué rol usar la app (null vuelve a la pantalla de elección).
    setActiveRole: (state, action: PayloadAction<UserRole | null>) => {
      state.activeRole = action.payload;
      if (state.user) {
        const roles = state.user.roles?.length ? state.user.roles : rolesOf(state.user);
        state.activeRole = action.payload && roles.includes(action.payload) ? action.payload : null;
        state.user = { ...state.user, roles, role: state.activeRole ?? roles[0] };
      }
    },

    // Establecer estado de carga
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },

    // Establecer error
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },

    // Login exitoso
    loginSuccess: (state, action: PayloadAction<User>) => {
      if (!state.user || state.user.id !== action.payload.id) state.activeRole = null;
      state.user = withActiveRole(state, action.payload);
      state.isAuthenticated = true;
      state.isLoading = false;
      state.error = null;
    },

    // Login fallido
    loginFailure: (state, action: PayloadAction<string>) => {
      state.user = null;
      state.activeRole = null;
      state.isAuthenticated = false;
      state.isLoading = false;
      state.error = action.payload;
    },

    // Logout
    logout: (state) => {
      state.user = null;
      state.activeRole = null;
      state.isAuthenticated = false;
      state.isLoading = false;
      state.error = null;
    },

    // Limpiar error
    clearError: (state) => {
      state.error = null;
    },
  },
});

export const {
  setUser,
  setActiveRole,
  setLoading,
  setError,
  loginSuccess,
  loginFailure,
  logout,
  clearError,
} = authSlice.actions;

export default authSlice.reducer;
