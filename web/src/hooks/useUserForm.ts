import { useState, type FormEvent } from 'react';
import type { CreateUserCredentials, UpdateUserData, User, UserRole } from '@/types/index';
import { isFamily, rolesOf, STAFF_ROLES } from '@/utils/roles';
import { cleanDni, isValidDni } from '@/utils/cursos';

/** Lógica del formulario de usuario: alta de personal y edición (personal o familia). */

/** Roles de personal que se eligen en el formulario (`familia` se agrega sola al vincularlo como tutor). */
export const STAFF_ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'admin', label: 'Administrador' },
  { value: 'equipo directivo', label: 'Equipo directivo' },
  { value: 'representante legal', label: 'Representante legal' },
  { value: 'preceptor', label: 'Docente' },
];

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export const useUserForm = (
  user: User | null | undefined,
  onSubmit: (data: CreateUserCredentials | UpdateUserData) => Promise<boolean>,
) => {
  const isEditMode = !!user;
  /** Cuenta solo familiar (sin email, ingresa con DNI): no tiene roles de personal. */
  const editingFamily = isEditMode && isFamily(user) && !user?.email;
  /** Familia como tutor (cuenta con email que además es familia): chip de solo lectura. */
  const familyChildren = isEditMode && isFamily(user) ? (user?.studentIds?.length ?? 0) : 0;
  const showFamilyChip = isEditMode && !editingFamily && isFamily(user);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  /** Alta: true muestra FamilyForm (excluyente con los roles de personal). */
  const [familyMode, setFamilyMode] = useState(!isEditMode);
  const [staffRoles, setStaffRoles] = useState<UserRole[]>(
    rolesOf(user).filter(role => STAFF_ROLES.includes(role)),
  );
  const [email, setEmail] = useState(user?.email || '');
  const [dni, setDni] = useState(user?.dni || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isEnabled, setIsEnabled] = useState(user?.isEnabled ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState(false);

  /** Alta de familia: se muestra FamilyForm en lugar de este formulario. */
  const showFamilyForm = !isEditMode && familyMode;

  const toggleStaffRole = (role: UserRole) => {
    setFamilyMode(false);
    setStaffRoles(current => (current.includes(role) ? current.filter(r => r !== role) : [...current, role]));
  };

  const chooseFamily = () => {
    setFamilyMode(true);
    setStaffRoles([]);
    setErrors({});
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!displayName.trim()) next.displayName = 'Nombre requerido';

    if (editingFamily) {
      if (!isValidDni(dni)) next.dni = 'El DNI debe tener 7 u 8 dígitos';
      if (password && (password.length < 6 || password.length > 128)) next.password = 'Entre 6 y 128 caracteres';
    } else {
      // Una cuenta con email que solo es familia (tutor) puede quedar sin roles de personal.
      if (staffRoles.length === 0 && !showFamilyChip) next.roles = 'Elegí al menos un rol';
      if (!isEditMode && dni && !isValidDni(dni)) next.dni = 'El DNI debe tener 7 u 8 dígitos';
      if (!email.trim()) next.email = 'Email requerido';
      else if (!isValidEmail(email.trim())) next.email = 'Email inválido';
      if (!isEditMode) {
        if (password.length < 6 || password.length > 128) next.password = 'Entre 6 y 128 caracteres';
        if (password !== confirmPassword) next.confirmPassword = 'Las contraseñas no coinciden';
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (editingFamily) {
      await onSubmit({ displayName: displayName.trim(), dni, ...(password ? { password } : {}) });
      return;
    }
    if (isEditMode) {
      await onSubmit({
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        isEnabled,
        roles: staffRoles,
      });
      return;
    }
    const ok = await onSubmit({
      displayName: displayName.trim(),
      roles: staffRoles,
      email: email.trim().toLowerCase(),
      ...(dni ? { dni } : {}),
      password,
      isEnabled,
    });
    if (ok) {
      setDisplayName('');
      setEmail('');
      setDni('');
      setPassword('');
      setConfirmPassword('');
      setIsEnabled(true);
    }
  };

  return {
    isEditMode,
    editingFamily,
    showFamilyForm,
    displayName, setDisplayName,
    familyMode, chooseFamily,
    staffRoles, toggleStaffRole,
    showFamilyChip, familyChildren,
    email, setEmail,
    dni, setDni: (value: string) => setDni(cleanDni(value)),
    password, setPassword,
    confirmPassword, setConfirmPassword,
    isEnabled, setIsEnabled,
    showPassword, toggleShowPassword: () => setShowPassword(value => !value),
    errors,
    handleSubmit,
  };
};
