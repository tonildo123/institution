import type { UserRole } from '@/types/index';

/** Roles con acceso al panel de administración. */
export const MANAGER_ROLES: UserRole[] = ['admin', 'equipo directivo', 'representante legal'];
export const STAFF_ROLES: UserRole[] = [...MANAGER_ROLES, 'preceptor'];

/** `role` puede ser un texto o una lista de textos. */
export const rolesOf = (user?: { role?: unknown } | null): UserRole[] => {
  const role = user?.role;
  if (Array.isArray(role)) return role.filter((item): item is UserRole => typeof item === 'string');
  return typeof role === 'string' ? [role as UserRole] : [];
};

export const hasRole = (user: { role?: unknown } | null | undefined, roles: UserRole[]): boolean =>
  rolesOf(user).some(role => roles.includes(role));

export const isFamily = (user: { role?: unknown } | null | undefined): boolean => hasRole(user, ['familia']);
