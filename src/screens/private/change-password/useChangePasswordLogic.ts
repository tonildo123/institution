import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { auth } from '@/services/firebase/firebaseConfig';
import { logout } from '@/services/firebase/auth';
import { markPasswordChanged } from '@/services/firebase/families';
import { setUser } from '@/redux/slices/authSlice';
import { RootState } from '@/redux/store';
import { DEFAULT_FAMILY_PASSWORD } from '@/types';
import { VALIDATION } from '@/utils/constants';

/** Cambio obligatorio de la contraseña asignada por administración. */
export const useChangePasswordLogic = () => {
  const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.auth.user);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const validate = (): string => {
    if (!current) return 'Ingresá tu contraseña actual.';
    if (next.length < VALIDATION.MIN_PASSWORD_LENGTH || next.length > 128) return `La nueva contraseña debe tener entre ${VALIDATION.MIN_PASSWORD_LENGTH} y 128 caracteres.`;
    if (next === current || next === DEFAULT_FAMILY_PASSWORD) return 'Elegí una contraseña distinta a la que te dieron.';
    if (next !== confirm) return 'Las contraseñas nuevas no coinciden.';
    return '';
  };

  const handleSave = async () => {
    if (saving) return;
    const problem = validate();
    setError(problem);
    if (problem) return;
    const account = auth.currentUser;
    if (!account?.email || !user) {
      setError('La sesión venció. Volvé a ingresar.');
      return;
    }
    setSaving(true);
    try {
      // Reautenticar evita el error de "inicio de sesión reciente" cuando la sesión se restauró.
      await reauthenticateWithCredential(account, EmailAuthProvider.credential(account.email, current));
      await updatePassword(account, next);
      await markPasswordChanged(account.uid);
      const updated = { ...user, passwordChanged: true };
      dispatch(setUser(updated));
      await AsyncStorage.setItem('user', JSON.stringify(updated));
    } catch (err: any) {
      const code = err?.code || '';
      if (['auth/invalid-credential', 'auth/wrong-password'].includes(code)) setError('La contraseña actual no es correcta.');
      else if (code === 'auth/weak-password') setError('La nueva contraseña es demasiado débil.');
      else if (code === 'auth/network-request-failed') setError('Sin conexión. Intentá nuevamente.');
      else setError('No se pudo cambiar la contraseña. Intentá nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    dispatch(setUser(null));
    await AsyncStorage.removeItem('user');
  };

  return {
    displayName: user?.displayName || '',
    current, next, confirm, showPasswords, saving, error,
    setCurrent, setNext, setConfirm, setShowPasswords,
    handleSave, handleLogout,
  };
};
