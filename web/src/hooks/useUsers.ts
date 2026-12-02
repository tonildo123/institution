import { useState, useEffect, useCallback } from 'react';
import type {
  User,
  CreateUserCredentials,
  CreateFamilyInput,
  UserRole,
  UpdateUserData,
} from '@/types/index';
import * as usersService from '@/services/usersService';
import * as familiesService from '@/services/familiesService';
import { hasRole, isFamily, rolesOf, STAFF_ROLES } from '@/utils/roles';

/**
 * Hook de lógica para gestión de usuarios
 * Maneja: listar, crear (personal y familias), editar, eliminar usuarios.
 * Las acciones devuelven true si se completaron, para que la página cierre el formulario.
 */

interface UseUsersReturn {
  users: User[];
  filteredUsers: User[];
  selectedUser: User | null;
  isLoading: boolean;
  error: string | null;
  success: string | null;
  filter: UserRole | 'all';

  // Acciones
  loadUsers: () => Promise<User[]>;
  createUser: (credentials: CreateUserCredentials) => Promise<boolean>;
  createFamily: (input: CreateFamilyInput) => Promise<boolean>;
  updateUserData: (userId: string, data: UpdateUserData) => Promise<boolean>;
  deleteUserData: (userId: string) => Promise<boolean>;
  toggleUserEnabled: (userId: string) => Promise<boolean>;
  selectUser: (user: User | null) => void;
  setFilter: (filter: UserRole | 'all') => void;
  setError: (message: string | null) => void;
  setSuccess: (message: string | null) => void;
  clearError: () => void;
  clearSuccess: () => void;
}

const namesOf = (ids: string[], users: User[]): string =>
  ids.map(id => users.find(u => u.id === id)?.displayName ?? id).join(', ');

export const useUsers = (): UseUsersReturn => {
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [filter, setFilter] = useState<UserRole | 'all'>('all');

  // Filtrar usuarios según el rol seleccionado (role puede ser texto o lista)
  const filteredUsers = filter === 'all'
    ? users
    : users.filter(u => hasRole(u, [filter]));

  const clearError = useCallback(() => setError(null), []);
  const clearSuccess = useCallback(() => setSuccess(null), []);

  const loadUsers = useCallback(async (): Promise<User[]> => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await usersService.getAllUsers();
      setUsers(data);
      return data;
    } catch (err: any) {
      setError(err.message || 'No se pudieron cargar los usuarios');
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Cargar usuarios al montar el componente
  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  /** Personal (admin, equipo directivo, representante legal, preceptor) vía `createManagedUser`. */
  const createUser = useCallback(async (credentials: CreateUserCredentials): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);

      if (credentials.email) {
        const existingByEmail = await usersService.getUserByEmail(credentials.email.trim().toLowerCase());
        if (existingByEmail) throw new Error('Ya existe un usuario con ese email');
      }

      const newUser = await usersService.createUser(credentials);
      setUsers(current => [...current, newUser]);
      setSuccess(`Usuario "${credentials.displayName}" creado`);
      return true;
    } catch (err: any) {
      setError(err.message || 'No se pudo crear el usuario');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /** Alumno + tutores vía `createFamily`. Los tutores existentes (por DNI) se reutilizan. */
  const createFamily = useCallback(async (input: CreateFamilyInput): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);
      const result = await familiesService.createFamily(input);
      const fresh = await usersService.getAllUsers();
      setUsers(fresh);

      const parts = [`Alumno "${input.student.displayName}" creado.`];
      if (result.createdUserIds.length > 0) {
        parts.push(`Cuentas nuevas: ${namesOf(result.createdUserIds, fresh)}.`);
      }
      if (result.linkedUserIds.length > 0) {
        parts.push(`Tutores que ya tenían cuenta (se vincularon, conservan su contraseña): ${namesOf(result.linkedUserIds, fresh)}.`);
      }
      setSuccess(parts.join(' '));
      return true;
    } catch (err: any) {
      setError(err.message || 'No se pudo crear la familia');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateUserData = useCallback(async (userId: string, data: UpdateUserData): Promise<boolean> => {
    const target = users.find(u => u.id === userId);
    try {
      setIsLoading(true);
      setError(null);

      if (isFamily(target) && !target?.email) {
        // Familias (sin email): nunca escribir el perfil directo; nombre/DNI y contraseña van por Cloud Functions.
        const changes: { displayName?: string; dni?: string } = {};
        if (data.displayName !== undefined && data.displayName.trim() !== target?.displayName) {
          changes.displayName = data.displayName.trim();
        }
        if (data.dni !== undefined && data.dni !== target?.dni) changes.dni = data.dni;
        if (Object.keys(changes).length > 0) {
          await familiesService.updateFamilyAccount(userId, changes);
        }
        if (data.password) {
          await familiesService.setFamilyPassword(userId, data.password);
        }
        setUsers(current => current.map(u => (u.id === userId
          ? { ...u, ...changes, ...(data.password ? { passwordChanged: false } : {}) }
          : u)));
      } else {
        if (data.email) {
          const existingByEmail = await usersService.getUserByEmail(data.email);
          if (existingByEmail && existingByEmail.id !== userId) {
            throw new Error('Ya existe un usuario con ese email');
          }
        }
        const { password: _password, roles, ...profile } = data;
        await usersService.updateUser(userId, profile);
        setUsers(current => current.map(u => (u.id === userId ? { ...u, ...profile } : u)));

        // Roles de personal: solo si cambiaron (el servidor conserva `familia`).
        const currentStaff: UserRole[] = rolesOf(target).filter(role => STAFF_ROLES.includes(role));
        const changed = roles !== undefined &&
          (roles.length !== currentStaff.length || roles.some(role => !currentStaff.includes(role)));
        if (changed) {
          const next = await usersService.setUserRoles(userId, roles);
          setUsers(current => current.map(u => (u.id === userId
            ? { ...u, role: next.length === 1 ? next[0] : next }
            : u)));
        }
      }

      setSelectedUser(null);
      setSuccess('Usuario actualizado');
      return true;
    } catch (err: any) {
      setError(err.message || 'No se pudo actualizar el usuario');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [users]);

  const deleteUserData = useCallback(async (userId: string): Promise<boolean> => {
    const userToDelete = users.find(u => u.id === userId);
    if (isFamily(userToDelete)) {
      setError('Las cuentas familiares se quitan desde Alumnos: desvinculá el tutor o eliminá el alumno.');
      return false;
    }
    try {
      setIsLoading(true);
      setError(null);
      await usersService.deleteUser(userId);
      setUsers(current => current.filter(u => u.id !== userId));
      setSelectedUser(null);
      setSuccess(`Usuario "${userToDelete?.displayName}" eliminado`);
      return true;
    } catch (err: any) {
      setError(err.message || 'No se pudo eliminar el usuario');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [users]);

  const toggleUserEnabled = useCallback(async (userId: string): Promise<boolean> => {
    const target = users.find(u => u.id === userId);
    if (!target) return false;
    const enabled = !target.isEnabled;
    try {
      setIsLoading(true);
      setError(null);
      await usersService.setUserEnabled(userId, enabled);
      setUsers(current => current.map(u => (u.id === userId ? { ...u, isEnabled: enabled, updatedAt: new Date() } : u)));
      setSelectedUser(current => (current?.id === userId ? { ...current, isEnabled: enabled } : current));
      setSuccess(`Usuario "${target.displayName}" ${enabled ? 'habilitado' : 'deshabilitado'}`);
      return true;
    } catch (err: any) {
      setError(err.message || 'No se pudo cambiar el estado del usuario');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [users]);

  const selectUser = useCallback((user: User | null) => {
    setSelectedUser(user);
  }, []);

  return {
    users,
    filteredUsers,
    selectedUser,
    isLoading,
    error,
    success,
    filter,
    loadUsers,
    createUser,
    createFamily,
    updateUserData,
    deleteUserData,
    toggleUserEnabled,
    selectUser,
    setFilter,
    setError,
    setSuccess,
    clearError,
    clearSuccess,
  };
};
