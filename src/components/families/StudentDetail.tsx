import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Student, User } from '@/types';
import { cursoDisplayLabel } from '@/utils/cursoDisplayLabel';
import { LEVEL_LABELS } from './useFamilyFormLogic';
import { useStudentDetailLogic } from './useStudentDetailLogic';
import { styles } from './styles';

interface Props {
  student: Student;
  accounts: Record<string, User>;
  onChanged: () => Promise<void>;
  onDeleted: () => void;
  onBusyChange?: (busy: boolean) => void;
}

/** Edición de un alumno: datos, curso, tutores, contraseñas y baja. */
export const StudentDetail = (props: Props) => {
  const {
    displayName, dni, targetLevel, targetCurso, transferCursos, transferLevels, currentCursoLabel, tutors, ownAccount,
    hasOwnAccess, newTutor, passwordFor, passwordValue, saving,
    handleDisplayNameChange, handleDniChange, handleLevelChange, handleCursoChange, handleNewTutorChange,
    handlePasswordValueChange, handleSaveStudent, handleAddTutor, handleRemoveTutor, handleOpenPassword,
    handleSavePassword, handleDeleteStudent,
  } = useStudentDetailLogic(props);

  const passwordEditor = (account: User) => passwordFor === account.id && (
    <View style={styles.inlinePassword}>
      <TextInput style={styles.input} value={passwordValue} onChangeText={handlePasswordValueChange} editable={!saving}
        autoCapitalize="none" autoCorrect={false} placeholder="Nueva contraseña (mínimo 6 caracteres)" placeholderTextColor="#999"
        accessibilityLabel={`Nueva contraseña de ${account.displayName}`} />
      <TouchableOpacity style={[styles.primaryButton, saving && styles.disabled]} disabled={saving} onPress={() => handleSavePassword(account)} accessibilityRole="button">
        <Text style={styles.primaryButtonText}>Establecer contraseña</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Datos del alumno</Text>
        <Text style={styles.label}>Nombre y apellido</Text>
        <TextInput style={styles.input} value={displayName} onChangeText={handleDisplayNameChange} editable={!saving}
          autoCapitalize="words" accessibilityLabel="Nombre y apellido del alumno" />
        <Text style={styles.label}>DNI</Text>
        <TextInput style={styles.input} value={dni} onChangeText={handleDniChange} editable={!saving}
          keyboardType="number-pad" maxLength={8} accessibilityLabel="DNI del alumno" />
        {hasOwnAccess && <Text style={styles.hint}>Tiene acceso propio: si cambiás el DNI, también cambia el DNI con el que ingresa.</Text>}

        <Text style={styles.label}>Curso</Text>
        <Text style={styles.hint}>Actual: {currentCursoLabel}. Podés elegir el mismo año o el siguiente, en cualquiera de sus turnos.</Text>
        <View style={styles.options}>
          {transferLevels.map(option => (
            <TouchableOpacity key={option} disabled={saving} onPress={() => handleLevelChange(option)}
              style={[styles.option, targetLevel === option && styles.optionSelected]}
              accessibilityRole="radio" accessibilityState={{ checked: targetLevel === option }}>
              <Text style={[styles.optionText, targetLevel === option && styles.optionTextSelected]}>{LEVEL_LABELS[option]}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.options}>
          {transferCursos.filter(curso => curso.level === targetLevel).map(curso => (
            <TouchableOpacity key={curso.id} disabled={saving} onPress={() => handleCursoChange(curso.id)}
              style={[styles.option, targetCurso === curso.id && styles.optionSelected]}
              accessibilityRole="radio" accessibilityState={{ checked: targetCurso === curso.id }}>
              <Text style={[styles.optionText, targetCurso === curso.id && styles.optionTextSelected]}>{cursoDisplayLabel(curso.label)}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity style={[styles.primaryButton, saving && styles.disabled]} onPress={handleSaveStudent} disabled={saving} accessibilityRole="button">
          <Text style={styles.primaryButtonText}>{saving ? 'Guardando...' : 'Guardar cambios'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Acceso propio del alumno</Text>
        {ownAccount ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.personInfo}>
                <Text style={styles.personName}>{ownAccount.displayName}</Text>
                <Text style={styles.personMeta}>Ingresa con DNI {ownAccount.dni}</Text>
              </View>
              <TouchableOpacity style={styles.linkButton} disabled={saving} onPress={() => handleOpenPassword(ownAccount.id)}
                accessibilityRole="button" accessibilityLabel={`Contraseña de ${ownAccount.displayName}`}>
                <Text style={styles.linkText}>Contraseña</Text>
              </TouchableOpacity>
            </View>
            {passwordEditor(ownAccount)}
          </View>
        ) : <Text style={styles.hint}>{hasOwnAccess ? 'No se pudo cargar la cuenta del alumno.' : 'No tiene cuenta propia. Lo que recibe lo ven sus tutores.'}</Text>}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Tutores ({tutors.length})</Text>
        {tutors.length === 0 && <Text style={styles.hint}>No tiene tutores vinculados.</Text>}
        {tutors.map(tutor => (
          <View key={tutor.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.personInfo}>
                <Text style={styles.personName}>{tutor.displayName}</Text>
                <Text style={styles.personMeta}>DNI {tutor.dni}{(tutor.studentIds?.length || 0) > 1 ? ` · ${tutor.studentIds!.length} alumnos a cargo` : ''}</Text>
              </View>
              <TouchableOpacity style={styles.linkButton} disabled={saving} onPress={() => handleOpenPassword(tutor.id)}
                accessibilityRole="button" accessibilityLabel={`Contraseña de ${tutor.displayName}`}>
                <Text style={styles.linkText}>Contraseña</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.linkButton} disabled={saving} onPress={() => handleRemoveTutor(tutor)}
                accessibilityRole="button" accessibilityLabel={`Quitar tutor ${tutor.displayName}`}>
                <Text style={styles.dangerText}>Quitar</Text>
              </TouchableOpacity>
            </View>
            {passwordEditor(tutor)}
          </View>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Agregar tutor</Text>
        <Text style={styles.hint}>Si el DNI ya tiene cuenta (por otro hijo), se vincula y conserva su contraseña.</Text>
        <TextInput style={styles.input} value={newTutor.displayName} onChangeText={value => handleNewTutorChange('displayName', value)}
          editable={!saving} placeholder="Nombre y apellido" placeholderTextColor="#999" autoCapitalize="words" accessibilityLabel="Nombre y apellido del tutor nuevo" />
        <TextInput style={styles.input} value={newTutor.dni} onChangeText={value => handleNewTutorChange('dni', value)}
          editable={!saving} placeholder="DNI" placeholderTextColor="#999" keyboardType="number-pad" maxLength={8} accessibilityLabel="DNI del tutor nuevo" />
        <Text style={styles.label}>Contraseña inicial (solo si es una cuenta nueva)</Text>
        <TextInput style={styles.input} value={newTutor.password} onChangeText={value => handleNewTutorChange('password', value)}
          editable={!saving} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Contraseña inicial del tutor nuevo" />
        <TouchableOpacity style={[styles.secondaryButton, saving && styles.disabled]} disabled={saving} onPress={handleAddTutor} accessibilityRole="button">
          <Text style={styles.secondaryButtonText}>+ Agregar tutor</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={[styles.dangerButton, saving && styles.disabled]} disabled={saving} onPress={handleDeleteStudent} accessibilityRole="button">
        <Text style={styles.dangerButtonText}>Eliminar alumno</Text>
      </TouchableOpacity>
    </View>
  );
};
