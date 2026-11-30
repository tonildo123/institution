import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useChangePasswordLogic } from './useChangePasswordLogic';
import { styles } from './styles';

/** Se muestra en lugar de la app cuando administración pide cambiar la contraseña asignada. */
const ChangePasswordScreen = () => {
  const {
    displayName, current, next, confirm, showPasswords, saving, error,
    setCurrent, setNext, setConfirm, setShowPasswords, handleSave, handleLogout,
  } = useChangePasswordLogic();

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>Elegí una contraseña nueva</Text>
            <Text style={styles.subtitle}>
              {displayName ? `${displayName}, ` : ''}para continuar tenés que reemplazar la contraseña que te dio la institución.
            </Text>

            <Text style={styles.label}>Contraseña actual</Text>
            <TextInput style={styles.input} value={current} onChangeText={setCurrent} secureTextEntry={!showPasswords}
              autoCapitalize="none" autoCorrect={false} textContentType="password" editable={!saving} />

            <Text style={styles.label}>Contraseña nueva</Text>
            <TextInput style={styles.input} value={next} onChangeText={setNext} secureTextEntry={!showPasswords}
              autoCapitalize="none" autoCorrect={false} textContentType="newPassword" editable={!saving} />

            <Text style={styles.label}>Repetí la contraseña nueva</Text>
            <TextInput style={styles.input} value={confirm} onChangeText={setConfirm} secureTextEntry={!showPasswords}
              autoCapitalize="none" autoCorrect={false} textContentType="newPassword" editable={!saving}
              onSubmitEditing={handleSave} returnKeyType="done" />

            <TouchableOpacity style={styles.toggle} onPress={() => setShowPasswords(!showPasswords)}>
              <Text style={styles.toggleText}>{showPasswords ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}</Text>
            </TouchableOpacity>

            {Boolean(error) && <Text style={styles.error}>{error}</Text>}

            <TouchableOpacity style={[styles.button, saving && styles.buttonDisabled]} onPress={handleSave} disabled={saving}>
              {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Guardar y continuar</Text>}
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.logout} onPress={handleLogout} disabled={saving}>
            <Text style={styles.logoutText}>Cerrar sesión</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default ChangePasswordScreen;
