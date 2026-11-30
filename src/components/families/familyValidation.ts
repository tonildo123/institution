/** Validaciones compartidas por los formularios de alumnos y tutores (las mismas que aplica el servidor). */

export const onlyDigits = (value: string) => value.replace(/\D/g, '');

export const isValidDni = (dni: string) => /^\d{7,8}$/.test(dni);

export const cleanPersonName = (value: string) => value.trim().replace(/\s+/g, ' ');

export const isValidPersonName = (name: string) => name.length > 0 && name.length <= 120;

export const isValidPassword = (password: string) => password.length >= 6 && password.length <= 128;

/** Devuelve un mensaje de error o null si la persona es válida. */
export const validatePerson = (person: { displayName: string; dni: string }, who: string): string | null => {
  if (!isValidPersonName(cleanPersonName(person.displayName))) return `Ingresá el nombre y apellido de ${who} (hasta 120 caracteres).`;
  if (!isValidDni(onlyDigits(person.dni))) return `El DNI de ${who} debe tener 7 u 8 dígitos.`;
  return null;
};

export const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : (error as { message?: string })?.message || fallback;
