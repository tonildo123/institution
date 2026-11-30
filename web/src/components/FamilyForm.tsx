import React from 'react';
import type { CreateFamilyInput, StudentLevel } from '@/types/index';
import { useFamilyForm } from '@/hooks/useFamilyForm';
import { LEVELS, LEVEL_LABELS } from '@/utils/cursos';
import './UserForm.css';

interface FamilyFormProps {
  onSubmit: (input: CreateFamilyInput) => Promise<boolean>;
  onCancel: () => void;
  isLoading?: boolean;
}

/**
 * Alta de familia: alumno + tutores. Se muestra dentro de UserForm cuando el rol es "familia".
 * Los tutores que ya tienen cuenta (mismo DNI) se vinculan sin crear otra.
 */
const FamilyForm: React.FC<FamilyFormProps> = ({ onSubmit, onCancel, isLoading = false }) => {
  const f = useFamilyForm(onSubmit);
  const fieldError = (key: string) => f.errors[key] && <span className="error-message">{f.errors[key]}</span>;

  return (
    <form onSubmit={f.handleSubmit} className="user-form">
      <h3 className="form-section-title">Alumno</h3>

      <div className="form-group">
        <label htmlFor="studentName">Nombre y apellido <span className="required">*</span></label>
        <input
          id="studentName"
          type="text"
          value={f.studentName}
          onChange={e => f.setStudentName(e.target.value)}
          disabled={isLoading}
          className={f.errors.studentName ? 'error' : ''}
        />
        {fieldError('studentName')}
      </div>

      <div className="form-group">
        <label htmlFor="studentDni">DNI <span className="required">*</span></label>
        <input
          id="studentDni"
          type="text"
          inputMode="numeric"
          value={f.studentDni}
          onChange={e => f.setStudentDni(e.target.value)}
          placeholder="Sin puntos"
          disabled={isLoading}
          className={f.errors.studentDni ? 'error' : ''}
        />
        {fieldError('studentDni')}
      </div>

      <div className="form-group">
        <label htmlFor="studentLevel">Nivel <span className="required">*</span></label>
        <select
          id="studentLevel"
          value={f.level}
          onChange={e => f.setLevel(e.target.value as StudentLevel)}
          disabled={isLoading}
        >
          {LEVELS.map(level => <option key={level} value={level}>{LEVEL_LABELS[level]}</option>)}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="studentCurso">Curso <span className="required">*</span></label>
        <select
          id="studentCurso"
          value={f.cursoId}
          onChange={e => f.setCursoId(e.target.value)}
          disabled={isLoading}
          className={f.errors.cursoId ? 'error' : ''}
        >
          <option value="">Elegí un curso</option>
          {f.cursos.map(curso => <option key={curso.id} value={curso.id}>{curso.label}</option>)}
        </select>
        {fieldError('cursoId')}
      </div>

      {f.level === 'secundario' && (
        <div className="form-group checkbox">
          <label htmlFor="studentAccess">
            <input
              id="studentAccess"
              type="checkbox"
              checked={f.studentAccess}
              onChange={e => f.setStudentAccess(e.target.checked)}
              disabled={isLoading}
            />
            <span>Alumno de secundario con acceso propio (ingresa con su DNI)</span>
          </label>
        </div>
      )}

      <h3 className="form-section-title">
        Tutores {!f.studentAccess && <span className="required">*</span>}
      </h3>
      <p className="form-hint">
        Cada tutor ingresa con su propio DNI. Si ya tiene cuenta (por ejemplo, por un hermano), se vincula a la existente
        y conserva su contraseña.
      </p>

      {f.tutors.map((tutor, index) => (
        <div className="tutor-row" key={tutor.key}>
          <div className="form-group">
            <label htmlFor={`tutorName-${tutor.key}`}>Tutor {index + 1}: nombre y apellido</label>
            <input
              id={`tutorName-${tutor.key}`}
              type="text"
              value={tutor.displayName}
              onChange={e => f.updateTutor(tutor.key, 'displayName', e.target.value)}
              disabled={isLoading}
              className={f.errors[`tutorName-${tutor.key}`] ? 'error' : ''}
            />
            {fieldError(`tutorName-${tutor.key}`)}
          </div>
          <div className="form-group">
            <label htmlFor={`tutorDni-${tutor.key}`}>DNI</label>
            <input
              id={`tutorDni-${tutor.key}`}
              type="text"
              inputMode="numeric"
              value={tutor.dni}
              onChange={e => f.updateTutor(tutor.key, 'dni', e.target.value)}
              placeholder="Sin puntos"
              disabled={isLoading}
              className={f.errors[`tutorDni-${tutor.key}`] ? 'error' : ''}
            />
            {fieldError(`tutorDni-${tutor.key}`)}
          </div>
          <button
            type="button"
            className="btn btn-secondary tutor-remove"
            onClick={() => f.removeTutor(tutor.key)}
            disabled={isLoading}
            title="Quitar tutor"
          >
            Quitar
          </button>
        </div>
      ))}
      {f.errors.tutors && <span className="error-message form-full">{f.errors.tutors}</span>}
      <div className="form-full">
        <button type="button" className="btn btn-secondary" onClick={f.addTutor} disabled={isLoading || !f.canAddTutor}>
          + Agregar tutor
        </button>
      </div>

      <h3 className="form-section-title">Acceso</h3>
      <div className="form-group">
        <label htmlFor="familyPassword">Contraseña inicial <span className="required">*</span></label>
        <input
          id="familyPassword"
          type="text"
          value={f.password}
          onChange={e => f.setPassword(e.target.value)}
          disabled={isLoading}
          className={f.errors.password ? 'error' : ''}
        />
        {fieldError('password')}
        <span className="form-hint">Solo para las cuentas nuevas. Compartila con la familia.</span>
      </div>

      <div className="form-group checkbox">
        <label htmlFor="familyEnabled">
          <input
            id="familyEnabled"
            type="checkbox"
            checked={f.isEnabled}
            onChange={e => f.setIsEnabled(e.target.checked)}
            disabled={isLoading}
          />
          <span>Cuentas habilitadas</span>
        </label>
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? 'Guardando…' : 'Crear familia'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={isLoading}>
          Cancelar
        </button>
      </div>
    </form>
  );
};

export default FamilyForm;
