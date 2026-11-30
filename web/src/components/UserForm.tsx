import React from 'react';
import type { User, CreateUserCredentials, CreateFamilyInput, UpdateUserData } from '@/types/index';
import { useUserForm, STAFF_ROLE_OPTIONS } from '@/hooks/useUserForm';
import FamilyForm from './FamilyForm';
import './UserForm.css';

interface UserFormProps {
  user?: User | null;
  onSubmit: (data: CreateUserCredentials | UpdateUserData) => Promise<boolean>;
  onCreateFamily: (input: CreateFamilyInput) => Promise<boolean>;
  onCancel: () => void;
  isLoading?: boolean;
}

/**
 * Formulario para crear/editar usuarios
 * - Personal: alta vía `createManagedUser` con uno o varios roles; edición de nombre, email, estado y roles (`setUserRoles`).
 * - Familia: el alta se hace con FamilyForm (alumno + tutores); en edición solo nombre, DNI y contraseña.
 */
const UserForm: React.FC<UserFormProps> = ({
  user,
  onSubmit,
  onCreateFamily,
  onCancel,
  isLoading = false,
}) => {
  const form = useUserForm(user, onSubmit);
  const title = form.isEditMode
    ? (form.editingFamily ? 'Editar cuenta familiar' : 'Editar usuario')
    : (form.showFamilyForm ? 'Nueva familia' : 'Crear nuevo usuario');

  return (
    <div className="user-form-container">
      <div className="user-form-card">
        <h2 className="user-form-title">{title}</h2>

        {/* Roles: en alta, Familia (FamilyForm) o uno o varios roles de personal; en edición de familia solo se muestra */}
        <div className="form-group role-group">
          <span className="role-group-label">
            {form.editingFamily ? 'Rol' : 'Roles'} <span className="required">*</span>
          </span>
          <div className="role-chips" role="group" aria-label="Roles">
            {form.editingFamily ? (
              <span className="role-chip selected readonly">Familia</span>
            ) : (
              <>
                {!form.isEditMode && (
                  <button
                    type="button"
                    className={`role-chip ${form.familyMode ? 'selected' : ''}`}
                    aria-pressed={form.familyMode}
                    onClick={form.chooseFamily}
                    disabled={isLoading}
                  >
                    Familia (alumno + tutores)
                  </button>
                )}
                {STAFF_ROLE_OPTIONS.map(option => {
                  const selected = form.staffRoles.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`role-chip ${selected ? 'selected' : ''}`}
                      aria-pressed={selected}
                      onClick={() => form.toggleStaffRole(option.value)}
                      disabled={isLoading}
                    >
                      {selected ? '✓ ' : ''}{option.label}
                    </button>
                  );
                })}
                {form.showFamilyChip && (
                  <span
                    className="role-chip readonly"
                    title="Se asigna sola al vincularlo como tutor; se quita desde Alumnos"
                  >
                    Familia (tutor de {form.familyChildren} alumno/s)
                  </span>
                )}
              </>
            )}
          </div>
          {form.errors.roles && <span className="error-message">{form.errors.roles}</span>}
          {!form.isEditMode && !form.familyMode && (
            <span className="form-hint">
              Podés elegir varios roles. Ingresa con su email. El rol Familia se agrega solo si lo vinculás como tutor de un alumno.
            </span>
          )}
        </div>

        {form.showFamilyForm ? (
          <FamilyForm onSubmit={onCreateFamily} onCancel={onCancel} isLoading={isLoading} />
        ) : (
          <form onSubmit={form.handleSubmit} className="user-form">
            <div className="form-group">
              <label htmlFor="displayName">
                Nombre completo <span className="required">*</span>
              </label>
              <input
                id="displayName"
                type="text"
                value={form.displayName}
                onChange={e => form.setDisplayName(e.target.value)}
                placeholder="Juan Pérez"
                disabled={isLoading}
                className={form.errors.displayName ? 'error' : ''}
              />
              {form.errors.displayName && <span className="error-message">{form.errors.displayName}</span>}
            </div>

            {form.editingFamily ? (
              <>
                <div className="form-group">
                  <label htmlFor="dni">DNI <span className="required">*</span></label>
                  <input
                    id="dni"
                    type="text"
                    inputMode="numeric"
                    value={form.dni}
                    onChange={e => form.setDni(e.target.value)}
                    placeholder="Sin puntos"
                    disabled={isLoading}
                    className={form.errors.dni ? 'error' : ''}
                  />
                  {form.errors.dni && <span className="error-message">{form.errors.dni}</span>}
                  <span className="form-hint">Cambiar el DNI cambia con qué DNI ingresa.</span>
                </div>
                <div className="form-group">
                  <label htmlFor="password">Nueva contraseña</label>
                  <input
                    id="password"
                    type="text"
                    value={form.password}
                    onChange={e => form.setPassword(e.target.value)}
                    placeholder="Dejalo vacío para no cambiarla"
                    disabled={isLoading}
                    className={form.errors.password ? 'error' : ''}
                  />
                  {form.errors.password && <span className="error-message">{form.errors.password}</span>}
                </div>
              </>
            ) : (
              <div className="form-group">
                <label htmlFor="email">Email <span className="required">*</span></label>
                <input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={e => form.setEmail(e.target.value)}
                  placeholder="usuario@ejemplo.com"
                  disabled={isLoading}
                  className={form.errors.email ? 'error' : ''}
                />
                {form.errors.email && <span className="error-message">{form.errors.email}</span>}
              </div>
            )}

            {/* DNI opcional: solo en alta de personal */}
            {!form.isEditMode && (
              <div className="form-group">
                <label htmlFor="dni">DNI (opcional, para vincularlo como tutor)</label>
                <input
                  id="dni"
                  type="text"
                  inputMode="numeric"
                  value={form.dni}
                  onChange={e => form.setDni(e.target.value)}
                  placeholder="Sin puntos"
                  disabled={isLoading}
                  className={form.errors.dni ? 'error' : ''}
                />
                {form.errors.dni && <span className="error-message">{form.errors.dni}</span>}
              </div>
            )}

            {/* Contraseña: solo en alta de personal */}
            {!form.isEditMode && (
              <>
                <div className="form-group">
                  <label htmlFor="password">Contraseña <span className="required">*</span></label>
                  <div className="password-input-wrapper">
                    <input
                      id="password"
                      type={form.showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={e => form.setPassword(e.target.value)}
                      placeholder="••••••••"
                      disabled={isLoading}
                      className={form.errors.password ? 'error' : ''}
                    />
                    <button
                      type="button"
                      onClick={form.toggleShowPassword}
                      className="password-toggle"
                      disabled={isLoading}
                    >
                      {form.showPassword ? '🙈' : '👁'}
                    </button>
                  </div>
                  {form.errors.password && <span className="error-message">{form.errors.password}</span>}
                </div>

                <div className="form-group">
                  <label htmlFor="confirmPassword">Confirmar contraseña <span className="required">*</span></label>
                  <input
                    id="confirmPassword"
                    type={form.showPassword ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={e => form.setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={isLoading}
                    className={form.errors.confirmPassword ? 'error' : ''}
                  />
                  {form.errors.confirmPassword && <span className="error-message">{form.errors.confirmPassword}</span>}
                </div>
              </>
            )}

            {/* Estado: las cuentas familiares no se editan directo */}
            {!form.editingFamily && (
              <div className="form-group checkbox">
                <label htmlFor="isEnabled">
                  <input
                    id="isEnabled"
                    type="checkbox"
                    checked={form.isEnabled}
                    onChange={e => form.setIsEnabled(e.target.checked)}
                    disabled={isLoading}
                  />
                  <span>Cuenta habilitada</span>
                </label>
              </div>
            )}

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={isLoading}>
                {isLoading ? '⏳ Guardando...' : form.isEditMode ? 'Actualizar usuario' : 'Crear usuario'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={isLoading}>
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default UserForm;
