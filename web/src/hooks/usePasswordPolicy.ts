import { useCallback, useEffect, useState } from 'react';
import { getForcePasswordChange, setForcePasswordChange } from '@/services/familiesService';

/**
 * `config/auth.forcePasswordChange`: si está activo, la app pide una contraseña nueva
 * a quien todavía tiene la asignada por administración (`passwordChanged === false`).
 */
export const usePasswordPolicy = () => {
  const [forcePasswordChange, setForce] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getForcePasswordChange()
      .then(value => { if (active) setForce(value); })
      .catch(() => { if (active) setError('No se pudo leer la configuración de contraseñas'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  const toggleForcePasswordChange = useCallback(async (value: boolean) => {
    setIsSaving(true);
    setError(null);
    try {
      await setForcePasswordChange(value);
      setForce(value);
    } catch {
      setError('No se pudo guardar la configuración de contraseñas');
    } finally {
      setIsSaving(false);
    }
  }, []);

  return { forcePasswordChange, isLoading, isSaving, error, toggleForcePasswordChange };
};
