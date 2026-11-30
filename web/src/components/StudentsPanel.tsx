import React from 'react';
import type { StudentLevel, User } from '@/types/index';
import { useStudents } from '@/hooks/useStudents';
import { LEVELS, LEVEL_LABELS } from '@/utils/cursos';
import './UserForm.css';
import './UsersList.css';
import './StudentsPanel.css';

interface StudentsPanelProps {
  users: User[];
  reloadUsers: () => Promise<unknown>;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

/**
 * Vista Alumnos: lista con nivel/curso y tutores, filtros y acciones
 * (editar alumno, agregar/quitar tutor, eliminar alumno). Todo pasa por Cloud Functions.
 */
const StudentsPanel: React.FC<StudentsPanelProps> = props => {
  const s = useStudents(props);
  const { form, panel } = s;
  const busy = s.isLoading;

  return (
    <div className="users-list-container">
      {/* Filtros */}
      <div className="users-filters students-filters">
        <div className="filter-buttons">
          <select
            aria-label="Filtrar por nivel"
            value={s.levelFilter}
            onChange={e => s.setLevelFilter(e.target.value as StudentLevel | 'all')}
          >
            <option value="all">Todos los niveles</option>
            {LEVELS.map(level => <option key={level} value={level}>{LEVEL_LABELS[level]}</option>)}
          </select>
          <select
            aria-label="Filtrar por curso"
            value={s.cursoFilter}
            onChange={e => s.setCursoFilter(e.target.value)}
            disabled={s.levelFilter === 'all'}
          >
            <option value="all">{s.levelFilter === 'all' ? 'Elegí un nivel para ver cursos' : 'Todos los cursos'}</option>
            {s.cursoOptions.map(curso => <option key={curso.id} value={curso.id}>{curso.label}</option>)}
          </select>
          <input
            type="search"
            aria-label="Buscar alumno"
            placeholder="Buscar por alumno, tutor o DNI"
            value={s.search}
            onChange={e => s.setSearch(e.target.value)}
          />
          <button type="button" className="filter-btn" onClick={s.loadStudents} disabled={busy}>
            Actualizar
          </button>
        </div>
        <div className="filter-info">
          {busy ? 'Cargando…' : `${s.filteredStudents.length} de ${s.students.length} alumno(s)`}
        </div>
      </div>

      {/* Editar alumno / agregar tutor */}
      {panel && (
        <div className="user-form-card students-panel-card">
          <h3 className="user-form-title">
            {panel.type === 'edit'
              ? `Editar alumno: ${panel.student.displayName}`
              : `Agregar tutor a ${panel.student.displayName}`}
          </h3>
          <form className="user-form" onSubmit={s.submitPanel}>
            <div className="form-group">
              <label htmlFor="panelName">Nombre y apellido <span className="required">*</span></label>
              <input
                id="panelName"
                type="text"
                value={form.name}
                onChange={e => form.setName(e.target.value)}
                disabled={busy}
                className={form.errors.name ? 'error' : ''}
              />
              {form.errors.name && <span className="error-message">{form.errors.name}</span>}
            </div>
            <div className="form-group">
              <label htmlFor="panelDni">DNI <span className="required">*</span></label>
              <input
                id="panelDni"
                type="text"
                inputMode="numeric"
                value={form.dni}
                onChange={e => form.setDni(e.target.value)}
                placeholder="Sin puntos"
                disabled={busy}
                className={form.errors.dni ? 'error' : ''}
              />
              {form.errors.dni && <span className="error-message">{form.errors.dni}</span>}
            </div>

            {panel.type === 'edit' ? (
              <>
                <div className="form-group">
                  <label htmlFor="panelLevel">Nivel</label>
                  <select
                    id="panelLevel"
                    value={form.level}
                    onChange={e => form.setLevel(e.target.value as StudentLevel)}
                    disabled={busy}
                  >
                    {LEVELS.map(level => <option key={level} value={level}>{LEVEL_LABELS[level]}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="panelCurso">Curso <span className="required">*</span></label>
                  <select
                    id="panelCurso"
                    value={form.cursoId}
                    onChange={e => form.setCursoId(e.target.value)}
                    disabled={busy}
                    className={form.errors.cursoId ? 'error' : ''}
                  >
                    <option value="">Elegí un curso</option>
                    {form.cursos.map(curso => <option key={curso.id} value={curso.id}>{curso.label}</option>)}
                  </select>
                  {form.errors.cursoId && <span className="error-message">{form.errors.cursoId}</span>}
                </div>
                {panel.student.accountUserId && (
                  <p className="form-hint">El alumno tiene cuenta propia: el nombre y el DNI también se cambian en su acceso.</p>
                )}
              </>
            ) : (
              <>
                <div className="form-group">
                  <label htmlFor="panelPassword">Contraseña inicial <span className="required">*</span></label>
                  <input
                    id="panelPassword"
                    type="text"
                    value={form.password}
                    onChange={e => form.setPassword(e.target.value)}
                    disabled={busy}
                    className={form.errors.password ? 'error' : ''}
                  />
                  {form.errors.password && <span className="error-message">{form.errors.password}</span>}
                </div>
                <p className="form-hint">
                  Si el DNI ya tiene cuenta (por ejemplo, por un hermano), se vincula a esa cuenta y conserva su contraseña.
                </p>
              </>
            )}

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Guardando…' : panel.type === 'edit' ? 'Guardar cambios' : 'Agregar tutor'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={s.closePanel} disabled={busy}>
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tabla */}
      {s.filteredStudents.length > 0 ? (
        <div className="table-wrapper">
          <table className="users-table">
            <thead>
              <tr>
                <th>Alumno</th>
                <th>Nivel</th>
                <th>Curso</th>
                <th>Tutores</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {s.filteredStudents.map(student => (
                <tr key={student.id} className="user-row">
                  <td>
                    <div className="user-name">{student.displayName}</div>
                    <div className="user-id">DNI {student.dni}</div>
                    {student.accountUserId && <span className="badge badge-muted">Con acceso propio</span>}
                  </td>
                  <td>{LEVEL_LABELS[student.level] ?? student.level}</td>
                  <td>{s.cursoLabel(student.level, student.cursoId)}</td>
                  <td>
                    {student.tutorIds.length === 0 && <span className="user-id">Sin tutores</span>}
                    <ul className="tutor-list">
                      {student.tutorIds.map(id => (
                        <li key={id}>
                          <span>{s.userName(id)}</span>
                          <button
                            type="button"
                            className="tutor-unlink"
                            onClick={() => s.removeTutor(student, id)}
                            disabled={busy}
                            title="Quitar tutor"
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="actions-cell students-actions">
                    <button type="button" className="filter-btn" onClick={() => s.openEdit(student)} disabled={busy}>
                      Editar
                    </button>
                    <button type="button" className="filter-btn" onClick={() => s.openAddTutor(student)} disabled={busy}>
                      + Tutor
                    </button>
                    <button
                      type="button"
                      className="action-btn delete-btn"
                      onClick={() => s.removeStudent(student)}
                      disabled={busy}
                      title="Eliminar alumno"
                    >
                      🗑️
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-icon">🎒</div>
          <h3>No hay alumnos</h3>
          <p>{s.students.length === 0 ? 'Creá una familia desde "Nuevo usuario" eligiendo el rol Familia.' : 'Ningún alumno coincide con los filtros.'}</p>
        </div>
      )}
    </div>
  );
};

export default StudentsPanel;
