import { useState, useEffect } from 'react';
import { useUsers } from '@/hooks/useUsers';
import { usePasswordPolicy } from '@/hooks/usePasswordPolicy';
import UserForm from '@/components/UserForm';
import UsersList from '@/components/UsersList';
import StudentsPanel from '@/components/StudentsPanel';
import type { CreateUserCredentials, CreateFamilyInput, UpdateUserData, User, UserRole } from '@/types/index';
import { hasRole } from '@/utils/roles';
import './Users.css';

/**
 * Página de Gestión de Usuarios
 * - Usuarios: crear (personal o familia), listar con filtro por rol, editar, eliminar
 * - Alumnos: alumnos y sus tutores
 * - Cambio de contraseña obligatorio en el primer ingreso
 */

type Tab = 'usuarios' | 'alumnos';

const Users = () => {
  const {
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
  } = useUsers();
  const policy = usePasswordPolicy();

  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState<Tab>('usuarios');
  // Al crear una familia, la vista Alumnos se vuelve a montar para recargar la lista.
  const [studentsVersion, setStudentsVersion] = useState(0);

  // Los mensajes largos (familias) necesitan más tiempo de lectura
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => clearSuccess(), 8000);
      return () => clearTimeout(timer);
    }
  }, [success, clearSuccess]);

  const handleFormSubmit = async (data: CreateUserCredentials | UpdateUserData): Promise<boolean> => {
    const ok = selectedUser
      ? await updateUserData(selectedUser.id, data as UpdateUserData)
      : await createUser(data as CreateUserCredentials);
    if (ok) {
      setShowForm(false);
      selectUser(null);
    }
    return ok;
  };

  const handleCreateFamily = async (input: CreateFamilyInput): Promise<boolean> => {
    const ok = await createFamily(input);
    if (ok) {
      setShowForm(false);
      setStudentsVersion(v => v + 1);
    }
    return ok;
  };

  const handleCancelForm = () => {
    setShowForm(false);
    selectUser(null);
  };

  const handleSelectUser = (user: User) => {
    selectUser(user);
    setShowForm(true);
    setTab('usuarios');
  };

  const handleNewUser = () => {
    selectUser(null);
    setShowForm(true);
  };

  const count = (role: UserRole) => users.filter(u => hasRole(u, [role])).length;

  return (
    <div className="users-page">
      {/* Header */}
      <div className="users-header">
        <div className="header-content">
          <h1>👥 Gestión de Usuarios</h1>
          <p>Personal, familias y alumnos</p>
        </div>
        <button
          className="btn-new-user"
          onClick={handleNewUser}
          disabled={isLoading}
        >
          ➕ Nuevo Usuario
        </button>
      </div>

      {/* Cambio de contraseña obligatorio */}
      <div className="password-policy">
        <label className="switch-label">
          <input
            type="checkbox"
            role="switch"
            checked={policy.forcePasswordChange}
            onChange={e => policy.toggleForcePasswordChange(e.target.checked)}
            disabled={policy.isLoading || policy.isSaving}
          />
          <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
          <span className="switch-text">
            <strong>Pedir cambio de contraseña en el primer ingreso</strong>
            <small>
              {policy.isLoading ? 'Cargando…' : policy.isSaving ? 'Guardando…' : policy.forcePasswordChange
                ? 'Activo: quienes tengan "Clave inicial" deben elegir una contraseña nueva al ingresar a la app.'
                : 'Inactivo: pueden seguir usando la contraseña que les asignó administración.'}
            </small>
          </span>
        </label>
        {policy.error && <span className="policy-error">{policy.error}</span>}
      </div>

      {/* Mensajes */}
      {error && (
        <div className="alert alert-error">
          <span>❌ {error}</span>
          <button onClick={clearError} className="alert-close">✕</button>
        </div>
      )}

      {success && (
        <div className="alert alert-success">
          <span>✅ {success}</span>
          <button onClick={clearSuccess} className="alert-close">✕</button>
        </div>
      )}

      {/* Contenedor principal */}
      <div className="users-content">
        {/* Sección de formulario */}
        {showForm && (
          <div className="form-section">
            <UserForm
              key={selectedUser?.id ?? 'new'}
              user={selectedUser}
              onSubmit={handleFormSubmit}
              onCreateFamily={handleCreateFamily}
              onCancel={handleCancelForm}
              isLoading={isLoading}
            />
          </div>
        )}

        {/* Sección de lista */}
        <div className="list-section">
          <div className="users-tabs" role="tablist">
            <button
              role="tab"
              aria-selected={tab === 'usuarios'}
              className={`users-tab ${tab === 'usuarios' ? 'active' : ''}`}
              onClick={() => setTab('usuarios')}
            >
              Usuarios
            </button>
            <button
              role="tab"
              aria-selected={tab === 'alumnos'}
              className={`users-tab ${tab === 'alumnos' ? 'active' : ''}`}
              onClick={() => setTab('alumnos')}
            >
              Alumnos
            </button>
          </div>

          {tab === 'usuarios' ? (
            <UsersList
              users={filteredUsers}
              selectedUser={selectedUser}
              onSelectUser={handleSelectUser}
              onDeleteUser={deleteUserData}
              onToggleEnabled={toggleUserEnabled}
              isLoading={isLoading}
              filter={filter}
              onFilterChange={setFilter}
            />
          ) : (
            <StudentsPanel
              key={studentsVersion}
              users={users}
              reloadUsers={loadUsers}
              onSuccess={setSuccess}
              onError={setError}
            />
          )}
        </div>
      </div>

      {/* Footer con estadísticas */}
      <div className="users-footer">
        <div className="stats">
          <div className="stat">
            <div className="stat-value">{users.length}</div>
            <div className="stat-label">Total Usuarios</div>
          </div>
          <div className="stat">
            <div className="stat-value">{count('admin')}</div>
            <div className="stat-label">Administradores</div>
          </div>
          <div className="stat">
            <div className="stat-value">{count('familia')}</div>
            <div className="stat-label">Familias</div>
          </div>
          <div className="stat">
            <div className="stat-value">{count('preceptor')}</div>
            <div className="stat-label">Docentes</div>
          </div>
          <div className="stat">
            <div className="stat-value">
              {users.filter((u) => u.isEnabled).length}
            </div>
            <div className="stat-label">Activos</div>
          </div>
          <div className="stat">
            <div className="stat-value">
              {users.filter((u) => u.passwordChanged === false).length}
            </div>
            <div className="stat-label">Con clave inicial</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Users;
