import Svg, { Path, Circle, Line } from 'react-native-svg';
// @refresh reset
import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { rolesOf } from '@/utils/roles';
import { FamilyForm } from '@/components/families/FamilyForm';
import { onlyDigits } from '@/components/families/familyValidation';
import {
  getRoleColor,
  getRoleLabel,
  ROLE_FILTERS,
  STAFF_ROLE_OPTIONS,
  useUsersManagementLogic,
} from './useUsersManagementLogic';
import { styles } from './styles';

/**
 * Pantalla de Gestión de Usuarios (CRUD)
 * Solo disponible para Admin. La lógica está en `useUsersManagementLogic`.
 */

export const UsersManagementScreen = () => {
  const {
    filteredUsers,
    loading,
    error,
    search, setSearch,
    term,
    roleFilter, setRoleFilter,
    countFor,
    handleEdit,
    handleDelete,
    handleToggleEnabled,
    canToggleEnabled,
    showModal,
    openCreate,
    closeModal,
    selectedUser,
    formData,
    updateField,
    showPassword,
    toggleShowPassword,
    familyMode,
    chooseFamily,
    staffRoles,
    toggleStaffRole,
    familyChildren,
    isFamilyEdit,
    isFamilyCreate,
    saving,
    blocked,
    setFamilyBusy,
    onFamilyCreated,
    handleSaveUser,
  } = useUsersManagementLogic();

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#FF3B30" />
        <Text style={{ marginTop: 10, color: '#666' }}>Cargando usuarios...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header con botón agregar */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Gestión de Usuarios</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={openCreate}
        >
          <Text style={styles.addButtonText}>+ Agregar</Text>
        </TouchableOpacity>
      </View>

      {error && (
        <View style={{ backgroundColor: '#ffebee', padding: 10, margin: 10, borderRadius: 4 }}>
          <Text style={{ color: '#c62828' }}>❌ {error}</Text>
        </View>
      )}

      {/* Contadores y filtros por rol */}
      <View style={styles.statsContainer}>
        {ROLE_FILTERS.map(filter => (
          <TouchableOpacity key={filter.id} onPress={() => setRoleFilter(filter.id)}
            style={[styles.statItem, roleFilter === filter.id && styles.statItemSelected]}
            accessibilityRole="button" accessibilityLabel={`Filtrar ${filter.label}`}
            accessibilityState={{ selected: roleFilter === filter.id }}>
            <Text style={styles.statNumber}>{countFor(filter.id)}</Text>
            <Text style={[styles.statLabel, roleFilter === filter.id && styles.statLabelSelected]}>{filter.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchIcon} accessible={false}>
          <View style={styles.searchCircle} /><View style={styles.searchHandle} />
        </View>
        <TextInput style={styles.searchInput} placeholder="Buscar usuario" placeholderTextColor="#949BA5"
          accessibilityLabel="Buscar usuario" value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} />
      </View>

      {/* Lista de usuarios */}
      <FlatList
        data={filteredUsers}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.userCard}>
            <View style={styles.userInfo}>
              <View style={styles.avatar}>
                <View style={styles.avatarHead} /><View style={styles.avatarShoulders} />
              </View>
              <View style={styles.userDetails}>
                <Text style={styles.userName}>{item.displayName}</Text>
                <View style={styles.badgeContainer}>
                  {rolesOf(item).map(role => (
                    <View key={role} style={[styles.roleBadge, { backgroundColor: getRoleColor(role) + '20' }]}>
                      <Text style={[styles.roleBadgeText, { color: getRoleColor(role) }]}>{getRoleLabel(role)}</Text>
                    </View>
                  ))}
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: item.isEnabled ? '#f0f8f0' : '#fff0f0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        {
                          color: item.isEnabled ? '#188334' : '#FF3B30',
                        },
                      ]}
                    >
                      {item.isEnabled ? '✓ Activo' : '✗ Inactivo'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.actionButton}
                disabled={saving}
                accessibilityLabel={`Editar ${item.displayName}`}
                accessibilityRole="button"
                onPress={() => handleEdit(item)}
              >
                <Text style={styles.actionButtonText}>✎</Text>
              </TouchableOpacity>
              {canToggleEnabled(item) && (
                <TouchableOpacity
                  style={styles.actionButton}
                  disabled={saving}
                  accessibilityLabel={`${item.isEnabled ? 'Deshabilitar' : 'Habilitar'} ${item.displayName}`}
                  accessibilityRole="button"
                  onPress={() => handleToggleEnabled(item)}
                >
                  <Text style={styles.toggleIcon}>{item.isEnabled ? '🔒' : '🔓'}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.actionButton, styles.deleteButton]}
                disabled={saving}
                accessibilityLabel={`Eliminar ${item.displayName}`}
                accessibilityRole="button"
                onPress={() => handleDelete(item)}
              >
                <View accessible={false}><View style={styles.trashLid} /><View style={styles.trashBody} /></View>
              </TouchableOpacity>
            </View>
          </View>
        )}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={{ padding: 20, alignItems: 'center' }}>
            <Text style={{ color: '#999' }}>{term || roleFilter !== 'all' ? 'No se encontraron usuarios' : 'No hay usuarios'}</Text>
          </View>
        }
      />

      {/* Modal para crear/editar */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent
        onRequestClose={() => { if (!blocked) closeModal(); }}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalOverlay} edges={['top', 'left', 'right']}>
            <KeyboardAvoidingView
              style={styles.modalKeyboardContainer}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
              <SafeAreaView style={styles.modalContent} edges={['bottom']}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>
                    {selectedUser ? (isFamilyEdit ? 'Editar cuenta familiar' : 'Editar Usuario') : isFamilyCreate ? 'Nueva familia' : 'Nuevo Usuario'}
                  </Text>
                  <TouchableOpacity onPress={closeModal} disabled={blocked}>
                    <Text style={styles.closeButton}>✕</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.formContainer}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                >
                  {!isFamilyCreate && <View style={styles.inputGroup}>
                    <Text style={styles.label}>Nombre Completo</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Ej: Juan Pérez"
                      placeholderTextColor="#999"
                      value={formData.displayName}
                      onChangeText={text => updateField('displayName', text)}
                      editable={!saving}
                    />
                  </View>}

                  {/* Roles: en alta, Familia o uno o varios roles de personal; en edición de cuentas con email, roles de personal */}
                  {!isFamilyEdit && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.label}>Roles</Text>
                      {!selectedUser && (
                        <>
                          <View style={styles.roleButtons}>
                            <TouchableOpacity
                              style={[styles.roleButton, familyMode && styles.roleButtonActive]}
                              disabled={blocked}
                              onPress={chooseFamily}
                              accessibilityRole="button"
                              accessibilityState={{ selected: familyMode }}
                            >
                              <Text style={[styles.roleButtonText, familyMode && styles.roleButtonActiveText]}>
                                Familia
                              </Text>
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.roleDivider}>o personal (podés elegir varios):</Text>
                        </>
                      )}
                      <View style={styles.roleButtons}>
                        {STAFF_ROLE_OPTIONS.map(role => {
                          const selected = staffRoles.includes(role);
                          return (
                            <TouchableOpacity
                              key={role}
                              style={[styles.roleButton, selected && styles.roleButtonActive]}
                              disabled={blocked}
                              onPress={() => toggleStaffRole(role)}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}
                            >
                              <Text style={[styles.roleButtonText, selected && styles.roleButtonActiveText]}>
                                {selected ? '✓ ' : ''}{getRoleLabel(role)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                        {familyChildren !== null && (
                          <View style={[styles.roleButton, styles.roleButtonReadonly]} accessible accessibilityLabel={`Familia, tutor de ${familyChildren} alumnos`}>
                            <Text style={[styles.roleButtonText, styles.roleButtonReadonlyText]}>
                              Familia (tutor de {familyChildren} alumno/s)
                            </Text>
                          </View>
                        )}
                      </View>
                      {!isFamilyCreate && (
                        <Text style={styles.roleHint}>
                          {familyChildren !== null
                            ? 'Familia se asigna sola al vincularlo como tutor; se quita desde Salas.'
                            : 'Ingresa con su email. Familia se agrega sola si lo vinculás como tutor de un alumno.'}
                        </Text>
                      )}
                    </View>
                  )}

                  {isFamilyCreate && (
                    <FamilyForm
                      onBusyChange={setFamilyBusy}
                      onCreated={onFamilyCreated}
                    />
                  )}

                  {isFamilyEdit && (
                    <Text style={styles.familyNote}>
                      Los alumnos y tutores vinculados se gestionan desde Salas. Si cambiás el DNI, la familia ingresa con el DNI nuevo.
                    </Text>
                  )}

                  {!isFamilyCreate && !isFamilyEdit && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.label}>Email</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="usuario@institucion.com"
                        placeholderTextColor="#999"
                        value={formData.email}
                        onChangeText={text => updateField('email', text)}
                        editable={!saving}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>
                  )}

                  {/* DNI opcional: solo en alta de personal */}
                  {!selectedUser && !isFamilyCreate && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.label}>DNI (opcional, para vincularlo como tutor)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Sin puntos"
                        placeholderTextColor="#999"
                        value={formData.dni}
                        onChangeText={text => updateField('dni', onlyDigits(text))}
                        editable={!saving}
                        maxLength={8}
                        keyboardType="number-pad"
                      />
                    </View>
                  )}

                  {isFamilyEdit && (
                    <View style={styles.inputGroup}>
                      <Text style={styles.label}>DNI</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="12345678"
                        placeholderTextColor="#999"
                        value={formData.dni}
                        onChangeText={text => updateField('dni', onlyDigits(text))}
                        editable={!saving}
                        maxLength={8}
                        keyboardType="number-pad"
                      />
                    </View>
                  )}

                  {!isFamilyCreate && <View style={styles.inputGroup}>
                      <Text style={styles.label}>{selectedUser ? 'Nueva contraseña' : 'Contraseña'}</Text>
                      <View style={styles.passwordWrapper}>
                        <TextInput
                          style={[styles.input, styles.passwordInput]}
                          placeholder={selectedUser ? 'Ingresá una nueva contraseña' : '••••••••'}
                          placeholderTextColor="#999"
                          value={formData.password}
                          onChangeText={text => updateField('password', text)}
                          editable={!saving}
                          secureTextEntry={!showPassword}
                          autoCapitalize="none"
                          autoCorrect={false}
                        />
                        <TouchableOpacity
                          style={styles.passwordToggle}
                          onPress={toggleShowPassword}
                          disabled={saving}
                          accessibilityRole="button"
                          accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        >
                          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#536073" strokeWidth={1.8}>
                            <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                            <Circle cx={12} cy={12} r={3} />
                            {showPassword && <Line x1={3} y1={3} x2={21} y2={21} />}
                          </Svg>
                        </TouchableOpacity>
                      </View>
                      {selectedUser && <Text style={{ color: '#666', marginTop: 8 }}>Dejá este campo vacío para conservar la contraseña actual.</Text>}
                    </View>}

                  {!isFamilyCreate && !isFamilyEdit && <View
                    style={[
                      styles.inputGroup,
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      },
                    ]}
                  >
                    <Text style={styles.label}>Estado</Text>
                    <TouchableOpacity
                      style={[
                        styles.toggleButton,
                        {
                          backgroundColor: formData.isEnabled
                            ? '#25D366'
                            : '#ccc',
                        },
                      ]}
                      onPress={() => updateField('isEnabled', !formData.isEnabled)}
                      disabled={saving}
                    >
                      <Text style={styles.toggleButtonText}>
                        {formData.isEnabled ? 'Activo' : 'Inactivo'}
                      </Text>
                    </TouchableOpacity>
                  </View>}

                </ScrollView>

                {!isFamilyCreate && (
                  <TouchableOpacity
                    style={[styles.saveButton, saving && { opacity: 0.6 }]}
                    onPress={handleSaveUser}
                    disabled={saving}
                  >
                    <Text style={styles.saveButtonText}>
                      {saving ? 'Guardando...' : 'Guardar'}
                    </Text>
                  </TouchableOpacity>
                )}
              </SafeAreaView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
};
