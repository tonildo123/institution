import React from 'react';
import { Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { cursoDisplayLabel } from '@/utils/cursoDisplayLabel';
import { StudentLevel } from '@/types';
import { LEVEL_LABELS, useFamilyFormLogic } from './useFamilyFormLogic';
import { styles } from './styles';

interface Props {
  /** Nivel fijo (por ejemplo, al agregar desde un curso). */
  presetLevel?: StudentLevel;
  /** Curso fijo; requiere `presetLevel`. */
  presetCursoId?: string;
  onCreated: (studentId: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

const LEVELS: StudentLevel[] = ['inicial', 'primario', 'secundario'];

/** Alta de familia: alumno + tutores (+ cuenta propia del alumno en secundario). */
export const FamilyForm = (props: Props) => {
  const {
    studentName, studentDni, level, cursoId, cursos, studentAccess, canHaveOwnAccess, tutors, password, showPassword,
    saving, levelLocked, cursoLocked, tutorsRequired, canAddTutor,
    handleStudentNameChange, handleStudentDniChange, handleLevelChange, handleCursoChange, handleStudentAccessChange,
    handleTutorChange, handleAddTutor, handleRemoveTutor, handlePasswordChange, toggleShowPassword, handleSubmit,
  } = useFamilyFormLogic(props);

  const selectedCurso = cursos.find(curso => curso.id === cursoId);

  return (
    <View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Alumno</Text>
        <Text style={styles.label}>Nombre y apellido</Text>
        <TextInput style={styles.input} value={studentName} onChangeText={handleStudentNameChange} editable={!saving}
          placeholder="Ej: Juana Pérez" placeholderTextColor="#999" autoCapitalize="words" accessibilityLabel="Nombre y apellido del alumno" />
        <Text style={styles.label}>DNI</Text>
        <TextInput style={styles.input} value={studentDni} onChangeText={handleStudentDniChange} editable={!saving}
          placeholder="12345678" placeholderTextColor="#999" keyboardType="number-pad" maxLength={8} accessibilityLabel="DNI del alumno" />

        <Text style={styles.label}>Nivel</Text>
        {levelLocked ? <Text style={styles.hint}>{level ? LEVEL_LABELS[level] : ''}</Text> : (
          <View style={styles.options}>
            {LEVELS.map(option => (
              <TouchableOpacity key={option} disabled={saving} onPress={() => handleLevelChange(option)}
                style={[styles.option, level === option && styles.optionSelected]}
                accessibilityRole="radio" accessibilityState={{ checked: level === option }}>
                <Text style={[styles.optionText, level === option && styles.optionTextSelected]}>{LEVEL_LABELS[option]}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {level && <Text style={styles.label}>Curso</Text>}
        {cursoLocked ? <Text style={styles.hint}>{selectedCurso ? cursoDisplayLabel(selectedCurso.label) : ''}</Text> : level && (
          <View style={styles.options}>
            {cursos.map(curso => (
              <TouchableOpacity key={curso.id} disabled={saving} onPress={() => handleCursoChange(curso.id)}
                style={[styles.option, cursoId === curso.id && styles.optionSelected]}
                accessibilityRole="radio" accessibilityState={{ checked: cursoId === curso.id }}>
                <Text style={[styles.optionText, cursoId === curso.id && styles.optionTextSelected]}>{cursoDisplayLabel(curso.label)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {canHaveOwnAccess && (
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Alumno de secundario con acceso propio</Text>
            <Switch value={studentAccess} onValueChange={handleStudentAccessChange} disabled={saving}
              trackColor={{ true: '#0c6b58', false: '#ccc' }} accessibilityLabel="Alumno de secundario con acceso propio" />
          </View>
        )}
        {studentAccess && <Text style={styles.hint}>El alumno ingresará con su DNI y la contraseña inicial.</Text>}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Tutores{tutorsRequired ? '' : ' (opcional)'}</Text>
        <Text style={styles.hint}>
          Cada tutor ingresa con su propio DNI. Si ya tiene cuenta (por otro hijo), se vincula y conserva su contraseña.
        </Text>
        {tutors.map((tutor, index) => (
          <View key={tutor.key} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Tutor {index + 1}</Text>
              {(tutors.length > 1 || !tutorsRequired) && (
                <TouchableOpacity style={styles.linkButton} disabled={saving} onPress={() => handleRemoveTutor(tutor.key)}
                  accessibilityRole="button" accessibilityLabel={`Quitar tutor ${index + 1}`}>
                  <Text style={styles.dangerText}>Quitar</Text>
                </TouchableOpacity>
              )}
            </View>
            <TextInput style={styles.input} value={tutor.displayName} onChangeText={value => handleTutorChange(tutor.key, 'displayName', value)}
              editable={!saving} placeholder="Nombre y apellido" placeholderTextColor="#999" autoCapitalize="words"
              accessibilityLabel={`Nombre y apellido del tutor ${index + 1}`} />
            <TextInput style={styles.input} value={tutor.dni} onChangeText={value => handleTutorChange(tutor.key, 'dni', value)}
              editable={!saving} placeholder="DNI" placeholderTextColor="#999" keyboardType="number-pad" maxLength={8}
              accessibilityLabel={`DNI del tutor ${index + 1}`} />
          </View>
        ))}
        {canAddTutor && (
          <TouchableOpacity style={styles.secondaryButton} disabled={saving} onPress={handleAddTutor} accessibilityRole="button">
            <Text style={styles.secondaryButtonText}>+ Agregar tutor</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Contraseña inicial</Text>
        <TextInput style={styles.input} value={password} onChangeText={handlePasswordChange} editable={!saving}
          secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Contraseña inicial" />
        <TouchableOpacity style={styles.linkButton} onPress={toggleShowPassword} disabled={saving} accessibilityRole="button">
          <Text style={styles.linkText}>{showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}</Text>
        </TouchableOpacity>
        <Text style={styles.hint}>Se usa solo para las cuentas nuevas. Las cuentas que ya existían conservan su contraseña.</Text>
      </View>

      <TouchableOpacity style={[styles.primaryButton, saving && styles.disabled]} onPress={handleSubmit} disabled={saving} accessibilityRole="button">
        <Text style={styles.primaryButtonText}>{saving ? 'Guardando...' : 'Crear familia'}</Text>
      </TouchableOpacity>
    </View>
  );
};
