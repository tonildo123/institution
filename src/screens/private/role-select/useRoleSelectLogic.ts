import { useDispatch, useSelector } from 'react-redux';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logout } from '@/services/firebase/auth';
import { setActiveRole, setUser } from '@/redux/slices/authSlice';
import { RootState } from '@/redux/store';
import { UserRole } from '@/types';

export const ROLE_LABELS: Record<string, { title: string; detail: string }> = {
  admin: { title: 'Administración', detail: 'Usuarios, salas, comunicados y reportes' },
  'equipo directivo': { title: 'Equipo directivo', detail: 'Gestión institucional y comunicados' },
  'representante legal': { title: 'Representante legal', detail: 'Gestión institucional y comunicados' },
  preceptor: { title: 'Docente', detail: 'Tus cursos, mensajes y tareas' },
  familia: { title: 'Familia', detail: 'Mensajes y tareas de tus hijos' },
};

/** Elección del rol con el que se usa la app cuando la cuenta tiene varios. */
export const useRoleSelectLogic = () => {
  const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.auth.user);
  const roles: UserRole[] = user?.roles || [];

  const chooseRole = (role: UserRole) => dispatch(setActiveRole(role));

  const handleLogout = async () => {
    await logout();
    dispatch(setUser(null));
    await AsyncStorage.removeItem('user');
    await AsyncStorage.removeItem('activeRole');
  };

  return {
    displayName: user?.displayName || '',
    options: roles.map(role => ({ role, ...(ROLE_LABELS[role] || { title: role, detail: '' }) })),
    chooseRole,
    handleLogout,
  };
};
