import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { auth } from '@/services/firebase/firebaseConfig';
import { setFamilyPassword, setUserPassword } from '@/services/firebase/createAccount';
import { getAllUsers, updateUser, deleteUser } from '@/services/firebase/users';
import { updateFamilyAccount } from '@/services/firebase/families';
import { User, UserRole } from '@/types';
import { hasRole, MANAGER_ROLES, rolesOf, STAFF_ROLES } from '@/utils/roles';
import { isValidDni, onlyDigits } from '@/components/families/familyValidation';

/**
 * Lógica de la pantalla de gestión de usuarios.
 * Los usuarios cargados de Firestore traen `role` crudo (texto o lista): usar siempre `rolesOf` / `hasRole`.
 * - Personal: uno o varios roles (`createManagedUser`, `setUserRoles`).
 * - Familia: se agrega sola al vincularlo como tutor; las cuentas solo familiares (sin email) ingresan con DNI.
 */

export type RoleFilter = 'all' | 'admins' | 'preceptor' | 'familia';

/** Roles de personal que se eligen en el formulario (`familia` nunca se elige acá). */
export const STAFF_ROLE_OPTIONS: UserRole[] = ['admin', 'equipo directivo', 'representante legal', 'preceptor'];

export const ROLE_FILTERS: { id: RoleFilter; label: string }[] = [
  { id: 'all', label: 'Total' }, { id: 'admins', label: 'Admins' },
  { id: 'preceptor', label: 'Docentes' }, { id: 'familia', label: 'Familias' },
];

export const getRoleColor = (role: string) => {
  switch (role) {
    case 'admin':
      return '#FF3B30';
    case 'preceptor':
      return '#007AFF';
    case 'familia':
      return '#188334';
    case 'equipo directivo':
      return '#5856D6';
    case 'representante legal':
      return '#FF9500';
    default:
      return '#999';
  }
};

export const getRoleLabel = (role: string) => {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'preceptor':
      return 'Docente';
    case 'familia':
      return 'Familia';
    case 'equipo directivo':
      return 'Equipo Dir.';
    case 'representante legal':
      return 'Rep. Legal';
    default:
      return role;
  }
};

/** Llama a una Cloud Function `onCall` con la sesión actual (`{ data }` → `{ result }` o `{ error }`). */
async function callFunction<T>(name: string, data: unknown): Promise<T> {
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error('Ingresá con una cuenta administrativa.');
  const token = await auth.currentUser.getIdToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 70000);
  let response: Response;
  try {
    response = await fetch(`https://us-central1-${auth.app.options.projectId}.cloudfunctions.net/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data }),
      signal: controller.signal,
    });
  } catch {
    throw new Error('No se pudo obtener respuesta de Firebase. Revisá la conexión y actualizá la lista antes de reintentar.');
  } finally {
    clearTimeout(timeout);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message || `No se pudo completar la operación (HTTP ${response.status})`);
  }
  return (payload.result ?? payload.data) as T;
}

interface CreateStaffInput {
  displayName: string;
  email: string;
  password: string;
  roles: UserRole[];
  dni?: string;
  isEnabled: boolean;
}

const createStaffUser = async (input: CreateStaffInput): Promise<User> => {
  const user = await callFunction<User>('createManagedUser', input);
  if (!user?.id) throw new Error('Firebase devolvió una respuesta inesperada. Revisá la lista antes de reintentar.');
  return user;
};

const setUserRoles = async (userId: string, roles: UserRole[]): Promise<UserRole[]> => {
  const result = await callFunction<{ roles: UserRole[] }>('setUserRoles', { userId, roles });
  return Array.isArray(result?.roles) ? result.roles : roles;
};

/** `role` tal como lo guarda Firestore (texto si es uno, lista si son varios). */
const storedRole = (roles: UserRole[]) => (roles.length === 1 ? roles[0] : roles) as unknown as UserRole;

const staffRolesOf = (user: User | null): UserRole[] => rolesOf(user).filter(role => STAFF_ROLES.includes(role));

const isEmailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emptyForm = {
  displayName: '',
  email: '',
  dni: '',
  password: '',
  isEnabled: true,
};

export const useUsersManagementLogic = () => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [familyBusy, setFamilyBusy] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  /** Alta: true muestra el formulario de familia (excluyente con los roles de personal). */
  const [familyMode, setFamilyMode] = useState(true);
  const [staffRoles, setStaffRoles] = useState<UserRole[]>([]);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const allUsers = await getAllUsers();
      setUsers(allUsers);
      setError('');
    } catch (err: any) {
      console.error('❌ Error loading users:', err);
      setError('Error al cargar usuarios');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const updateField = <K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) =>
    setFormData(current => ({ ...current, [key]: value }));

  const openCreate = () => {
    setSelectedUser(null);
    setShowPassword(false);
    setFormData(emptyForm);
    setFamilyMode(true);
    setStaffRoles([]);
    setShowModal(true);
  };

  const handleEdit = (user: User) => {
    setShowPassword(false);
    setSelectedUser(user);
    setFormData({
      displayName: user.displayName,
      email: user.email || '',
      dni: user.dni || '',
      password: '',
      isEnabled: user.isEnabled,
    });
    setFamilyMode(false);
    setStaffRoles(staffRolesOf(user));
    setShowModal(true);
  };

  const closeModal = () => setShowModal(false);

  const chooseFamily = () => {
    setFamilyMode(true);
    setStaffRoles([]);
  };

  const toggleStaffRole = (role: UserRole) => {
    setFamilyMode(false);
    setStaffRoles(current => (current.includes(role) ? current.filter(r => r !== role) : [...current, role]));
  };

  const handleDelete = (user: User) => {
    if (hasRole(user, ['familia'])) {
      Alert.alert('Cuenta familiar', 'Las cuentas familiares se eliminan desde Salas: quitá el tutor del alumno o eliminá el alumno. La cuenta se borra cuando queda sin alumnos.');
      return;
    }
    const userId = user.id;
    Alert.alert('Eliminar usuario', '¿Estás seguro?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            setSaving(true);
            await deleteUser(userId);
            setUsers(current => current.filter((u) => u.id !== userId));
            Alert.alert('Éxito', 'Usuario eliminado');
          } catch {
            Alert.alert('Error', 'No se pudo eliminar el usuario');
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  };

  /** Habilita o deshabilita la cuenta (Auth + perfil) sin borrarla. No aplica a cuentas administrativas. */
  const handleToggleEnabled = (user: User) => {
    const enabled = !user.isEnabled;
    Alert.alert(
      enabled ? 'Habilitar cuenta' : 'Deshabilitar cuenta',
      enabled
        ? `¿Habilitar a ${user.displayName}?`
        : `¿Deshabilitar a ${user.displayName}? No podrá ingresar a la app hasta que la habilites de nuevo. No se borra nada.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: enabled ? 'Habilitar' : 'Deshabilitar',
          style: enabled ? 'default' : 'destructive',
          onPress: async () => {
            try {
              setSaving(true);
              await callFunction('adminSetUserEnabled', { uid: user.id, enabled });
              setUsers(current => current.map(u => (u.id === user.id ? { ...u, isEnabled: enabled } : u)));
            } catch (error: any) {
              Alert.alert('Error', error?.message || 'No se pudo cambiar el estado de la cuenta');
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
  };

  /** Cuentas solo familiares: nunca se escribe el perfil desde el cliente; todo pasa por Cloud Functions. */
  const handleSaveFamilyAccount = async (user: User) => {
    const displayName = formData.displayName.trim().replace(/\s+/g, ' ');
    const dni = onlyDigits(formData.dni);
    if (!displayName || displayName.length > 120) {
      Alert.alert('Error', 'Ingresá el nombre y apellido (hasta 120 caracteres)');
      return;
    }
    if (!isValidDni(dni)) {
      Alert.alert('Error', 'El DNI debe tener 7 u 8 dígitos');
      return;
    }
    if (formData.password !== '' && (formData.password.length < 6 || formData.password.length > 128)) {
      Alert.alert('Error', 'La contraseña debe tener entre 6 y 128 caracteres');
      return;
    }
    const changes = {
      ...(displayName !== user.displayName ? { displayName } : {}),
      ...(dni !== user.dni ? { dni } : {}),
    };
    try {
      setSaving(true);
      if (Object.keys(changes).length > 0) {
        await updateFamilyAccount(user.id, changes);
        setUsers(current => current.map(item => item.id === user.id ? { ...item, ...changes } : item));
      }
      if (formData.password !== '') {
        try {
          await setFamilyPassword(user.id, formData.password);
        } catch (err: any) {
          Alert.alert('Contraseña sin actualizar', `Los datos se guardaron, pero no se pudo cambiar la contraseña. ${err.message || 'Intentá nuevamente.'}`);
          return;
        }
      }
      Alert.alert('Éxito', changes.dni ? 'Cuenta actualizada. Desde ahora ingresa con el DNI nuevo.' : 'Cuenta actualizada');
      setShowModal(false);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'No se pudo actualizar la cuenta familiar');
    } finally {
      setSaving(false);
    }
  };

  /** Personal (cuentas con email): alta con roles o edición de datos, contraseña y roles. */
  const handleSaveStaff = async () => {
    const displayName = formData.displayName.trim();
    const email = formData.email.trim().toLowerCase();
    const dni = onlyDigits(formData.dni);
    const keepsFamily = Boolean(selectedUser && hasRole(selectedUser, ['familia']));

    if (!displayName) {
      Alert.alert('Error', 'Nombre requerido');
      return;
    }
    if (!isEmailRegex.test(email)) {
      Alert.alert('Error', 'Ingresá un email válido');
      return;
    }
    // Una cuenta con email que solo es familia (tutor) puede quedar sin roles de personal.
    if (staffRoles.length === 0 && !keepsFamily) {
      Alert.alert('Error', 'Elegí al menos un rol');
      return;
    }
    if (!selectedUser && dni && !isValidDni(dni)) {
      Alert.alert('Error', 'El DNI debe tener 7 u 8 dígitos');
      return;
    }
    if ((!selectedUser || formData.password !== '') && (formData.password.length < 6 || formData.password.length > 128)) {
      Alert.alert('Error', 'La contraseña debe tener entre 6 y 128 caracteres');
      return;
    }

    try {
      setSaving(true);

      if (selectedUser) {
        await updateUser(selectedUser.id, { displayName, email, isEnabled: formData.isEnabled });
        setUsers(current => current.map(u => (u.id === selectedUser.id
          ? { ...u, displayName, email, isEnabled: formData.isEnabled }
          : u)));

        const currentStaff = staffRolesOf(selectedUser);
        const rolesChanged = staffRoles.length !== currentStaff.length ||
          staffRoles.some(role => !currentStaff.includes(role));
        if (rolesChanged) {
          try {
            const next = await setUserRoles(selectedUser.id, staffRoles);
            setUsers(current => current.map(u => (u.id === selectedUser.id ? { ...u, role: storedRole(next) } : u)));
          } catch (err: any) {
            Alert.alert('Roles sin actualizar', `Los datos del usuario se guardaron, pero no se pudieron cambiar los roles. ${err.message || 'Intentá nuevamente.'}`);
            return;
          }
        }

        if (formData.password !== '') {
          try {
            await setUserPassword(selectedUser.id, formData.password);
          } catch (err: any) {
            Alert.alert('Contraseña sin actualizar', `Los datos del usuario se guardaron, pero no se pudo cambiar la contraseña. ${err.message || 'Intentá nuevamente.'}`);
            return;
          }
        }
        Alert.alert('Éxito', 'Usuario actualizado');
      } else {
        const newUser = await createStaffUser({
          displayName,
          email,
          password: formData.password,
          roles: staffRoles,
          ...(dni ? { dni } : {}),
          isEnabled: formData.isEnabled,
        });
        setUsers(current => [newUser, ...current]);
        Alert.alert('Éxito', 'Usuario creado');
      }

      setShowModal(false);
      setFormData(emptyForm);
      setStaffRoles([]);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Error al guardar usuario');
    } finally {
      setSaving(false);
    }
  };

  /** Cuenta solo familiar: tiene `familia` y no tiene email (ingresa con DNI). */
  const isFamilyEdit = Boolean(selectedUser && hasRole(selectedUser, ['familia']) && !selectedUser.email);
  const isFamilyCreate = !selectedUser && familyMode;
  /** Chip de solo lectura en la edición de personal que además es tutor. */
  const familyChildren = selectedUser && !isFamilyEdit && hasRole(selectedUser, ['familia'])
    ? (selectedUser.studentIds?.length ?? 0)
    : null;

  const handleSaveUser = async () => {
    if (saving) return;
    if (selectedUser && isFamilyEdit) {
      await handleSaveFamilyAccount(selectedUser);
      return;
    }
    await handleSaveStaff();
  };

  const onFamilyCreated = () => {
    setFamilyBusy(false);
    setShowModal(false);
    loadUsers();
  };

  const term = search.trim().toLocaleLowerCase();
  const matchesRole = (user: User, filter: RoleFilter) => filter === 'all' ||
    hasRole(user, filter === 'admins' ? MANAGER_ROLES : [filter]);
  const filteredUsers = users.filter(user => matchesRole(user, roleFilter) &&
    [user.displayName, user.email, user.dni].some(value => value?.toLocaleLowerCase().includes(term)),
  );
  const countFor = (filter: RoleFilter) => users.filter(user => matchesRole(user, filter)).length;

  return {
    // Lista
    users,
    filteredUsers,
    loading,
    error,
    search, setSearch,
    term,
    roleFilter, setRoleFilter,
    countFor,
    handleEdit,
    handleDelete,
    handleToggleEnabled,
    canToggleEnabled: (user: User) => !hasRole(user, MANAGER_ROLES),

    // Modal / formulario
    showModal,
    openCreate,
    closeModal,
    selectedUser,
    formData,
    updateField,
    showPassword,
    toggleShowPassword: () => setShowPassword(visible => !visible),
    familyMode,
    chooseFamily,
    staffRoles,
    toggleStaffRole,
    familyChildren,
    isFamilyEdit,
    isFamilyCreate,
    saving,
    blocked: saving || familyBusy,
    setFamilyBusy,
    onFamilyCreated,
    handleSaveUser,
  };
};
