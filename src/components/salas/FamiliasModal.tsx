import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { getAllUsers } from '@/services/firebase/users';
import { getCursos, getSalaTeachers, setTeacherInSala, SalaLevel } from '@/services/firebase/salas';
import { Student, User } from '@/types';
import { hasRole } from '@/utils/roles';
import { cursoDisplayLabel } from '@/utils/cursoDisplayLabel';
import { FamilyForm } from '@/components/families/FamilyForm';
import { StudentDetail } from '@/components/families/StudentDetail';
import { useCursoStudents } from '@/components/families/useCursoStudents';
import { styles } from '@/screens/private/salas/styles';

interface Props {
  level: SalaLevel;
  cursoId?: string;
  label: string;
  onClose: () => void;
}

export const FamiliasModal = ({ level, cursoId, label, onClose }: Props) => {
  const { students, accounts, loading, error, reload, isRealCurso, cursoIds } = useCursoStudents(level, cursoId);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [teacherIds, setTeacherIds] = useState<string[]>([]);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const selected = selectedId ? students.find(student => student.id === selectedId) || null : null;
  const blocked = saving || busy;

  // Si el alumno dejó de estar en este curso (movido o eliminado), se vuelve a la lista.
  useEffect(() => {
    if (selectedId && !loading && !selected) { setSelectedId(null); setBusy(false); }
  }, [selectedId, selected, loading]);

  useEffect(() => {
    let active = true;
    Promise.all([getAllUsers(), isRealCurso && cursoId ? getSalaTeachers(level, cursoId) : Promise.resolve([])])
      .then(([users, docentes]) => {
        if (!active) return;
        setTeachers(users.filter(user => hasRole(user, ['preceptor'])));
        setTeacherIds(docentes);
      })
      .catch(() => { if (active) Alert.alert('Error', 'No se pudieron cargar los docentes del curso.'); });
    return () => { active = false; };
  }, [level, cursoId, isRealCurso]);

  const assignTeacher = async (user: User, assigned: boolean) => {
    if (blocked || !cursoId || !isRealCurso) return;
    setSaving(true);
    try {
      await setTeacherInSala(level, cursoId, user.id, assigned);
      setTeacherIds(current => assigned ? [...new Set([...current, user.id])] : current.filter(id => id !== user.id));
      setTeacherSearch('');
    } catch {
      Alert.alert('Error', 'No se pudo actualizar la asignación del docente.');
    } finally { setSaving(false); }
  };

  const removeTeacher = (user: User) => Alert.alert('Quitar docente', `¿Querés quitar a ${user.displayName} de ${label}? Perderá el permiso para enviar a este curso.`, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Quitar', style: 'destructive', onPress: () => { void assignTeacher(user, false); } },
  ]);

  const back = () => {
    setSelectedId(null);
    setCreating(false);
    setBusy(false);
  };

  const tutorNames = (student: Student) => student.tutorIds.map(id => accounts[id]?.displayName).filter(Boolean).join(', ');

  const term = search.trim().toLowerCase();
  const visible = term ? students.filter(student => [student.displayName, student.dni, ...student.familyUserIds.flatMap(id => [accounts[id]?.displayName, accounts[id]?.dni])]
    .some(value => value?.toLowerCase().includes(term))) : students;
  const cursoLabels = Object.fromEntries(getCursos(level).map(curso => [curso.id, cursoDisplayLabel(curso.label)]));
  const groups = cursoIds.map(id => ({ id, label: cursoLabels[id] || id, students: visible.filter(student => student.cursoId === id) }))
    .filter(group => isRealCurso || group.students.length > 0);

  const title = creating ? 'Agregar alumno' : selected ? selected.displayName : label;

  const renderStudent = (student: Student) => (
    <TouchableOpacity key={student.id} style={styles.userItem} onPress={() => setSelectedId(student.id)} disabled={blocked}
      accessibilityRole="button" accessibilityLabel={`Ver ${student.displayName}`}>
      <View style={styles.assignedUserInfo}>
        <Text style={styles.userName}>{student.displayName}</Text>
        <Text style={styles.userDni}>DNI: {student.dni}</Text>
        <Text style={styles.userEmail}>{student.tutorIds.length ? `Tutores: ${tutorNames(student) || student.tutorIds.length}` : 'Sin tutores'}</Text>
        {student.accountUserId && <Text style={styles.userEmail}>Con acceso propio</Text>}
      </View>
      <View style={styles.userActionButton}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#007AFF" strokeWidth={1.8}><Path d="m15 4 5 5M4 20l5-1L21 7a3.5 3.5 0 0 0-5-5L4 14Z" /></Svg>
      </View>
    </TouchableOpacity>
  );

  return (
    <Modal visible animationType="slide" transparent onRequestClose={() => { if (!blocked) { if (selected || creating) back(); else onClose(); } }}>
      <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{title}</Text>
            <TouchableOpacity onPress={() => (selected || creating) ? back() : onClose()} disabled={blocked} accessibilityLabel="Cerrar">
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>
          {creating ? (
            <ScrollView keyboardShouldPersistTaps="handled">
              <FamilyForm presetLevel={level} presetCursoId={isRealCurso ? cursoId : undefined} onBusyChange={setBusy}
                onCreated={() => { setCreating(false); setBusy(false); reload(); }} />
              <TouchableOpacity style={styles.backButton} onPress={back} disabled={blocked} accessibilityRole="button">
                <Text style={styles.fieldLabel}>Volver al curso</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : selected ? (
            <ScrollView keyboardShouldPersistTaps="handled">
              <StudentDetail student={selected} accounts={accounts} onChanged={reload} onBusyChange={setBusy}
                onDeleted={() => { back(); reload(); }} />
              <TouchableOpacity style={styles.backButton} onPress={back} disabled={blocked} accessibilityRole="button">
                <Text style={styles.fieldLabel}>Volver al curso</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : loading ? <ActivityIndicator size="large" /> : error ? (
            <Text style={styles.noResultsText}>No se pudieron cargar los alumnos. Cerrá y volvé a abrir el curso.</Text>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled">
              {isRealCurso && <View style={styles.usersInSalaContainer}>
                <Text style={styles.usersInSalaTitle}>Docentes asignados ({teacherIds.length})</Text>
                {teachers.filter(user => teacherIds.includes(user.id)).map(user => (
                  <View key={user.id} style={styles.userSearchItem}>
                    <View style={styles.assignedUserInfo}><Text style={styles.userName}>{user.displayName}</Text><Text style={styles.userEmail}>{user.email}</Text></View>
                    <TouchableOpacity disabled={blocked} accessibilityRole="button" accessibilityLabel={`Quitar docente ${user.displayName}`} onPress={() => removeTeacher(user)}><Text style={styles.addButton}>Quitar</Text></TouchableOpacity>
                  </View>
                ))}
                {teacherIds.length === 0 && <Text style={styles.userEmail}>No hay docentes asignados a este curso.</Text>}
                <TextInput style={styles.searchInput} value={teacherSearch} onChangeText={setTeacherSearch} editable={!blocked}
                  placeholder="Buscar docente por nombre o email..." accessibilityLabel="Buscar docente" />
                {teacherSearch.trim() !== '' && teachers.filter(user => !teacherIds.includes(user.id) && user.isEnabled &&
                  [user.displayName, user.email].some(value => value?.toLowerCase().includes(teacherSearch.trim().toLowerCase()))).map(user => (
                  <TouchableOpacity key={user.id} style={styles.userSearchItem} disabled={blocked} onPress={() => { void assignTeacher(user, true); }} accessibilityRole="button" accessibilityLabel={`Asignar docente ${user.displayName}`}>
                    <View style={styles.assignedUserInfo}><Text style={styles.userName}>{user.displayName}</Text><Text style={styles.userEmail}>{user.email}</Text></View><Text style={styles.addButton}>+</Text>
                  </TouchableOpacity>
                ))}
              </View>}
              <TouchableOpacity style={[styles.saveButton, styles.addStudentButton]} onPress={() => setCreating(true)} disabled={blocked} accessibilityRole="button">
                <Text style={styles.saveButtonText}>+ Agregar alumno</Text>
              </TouchableOpacity>
              <Text style={styles.usersInSalaTitle}>{isRealCurso ? `Alumnos del curso (${students.length})` : `Alumnos de ${label} (${students.length})`}</Text>
              {students.length > 0 && (
                <TextInput style={styles.searchInput} placeholder="Buscar por alumno, tutor o DNI..." placeholderTextColor="#999"
                  value={search} onChangeText={setSearch} editable={!blocked} accessibilityLabel="Buscar alumno" />
              )}
              {saving && <ActivityIndicator />}
              {visible.length === 0 && <Text style={styles.noResultsText}>{term ? 'No hay resultados' : 'Todavía no hay alumnos en este curso'}</Text>}
              {groups.map(group => (
                <View key={group.id}>
                  {!isRealCurso && <Text style={styles.searchResultsTitle}>{group.label} ({group.students.length})</Text>}
                  <View style={[styles.usersList, styles.studentGroup]}>{group.students.map(renderStudent)}</View>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
