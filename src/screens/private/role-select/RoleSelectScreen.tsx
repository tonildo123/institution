import React from 'react';
import { ScrollView, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoleSelectLogic } from './useRoleSelectLogic';
import { styles } from './styles';

/** Se muestra después del login cuando la cuenta tiene más de un rol. */
const RoleSelectScreen = () => {
  const { displayName, options, chooseRole, handleLogout } = useRoleSelectLogic();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>¿Cómo querés ingresar?</Text>
        <Text style={styles.subtitle}>
          {displayName ? `${displayName}, tu` : 'Tu'} cuenta tiene más de un rol. Podés cambiarlo después desde tu perfil.
        </Text>
        {options.map(option => (
          <TouchableOpacity key={option.role} style={styles.option} onPress={() => chooseRole(option.role)}
            accessibilityRole="button" accessibilityLabel={`Ingresar como ${option.title}`}>
            <Text style={styles.optionTitle}>{option.title}</Text>
            {Boolean(option.detail) && <Text style={styles.optionDetail}>{option.detail}</Text>}
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.logout} onPress={handleLogout}>
          <Text style={styles.logoutText}>Cerrar sesión</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

export default RoleSelectScreen;
