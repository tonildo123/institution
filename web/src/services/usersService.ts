import {
  collection,
  doc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { callFunction } from './cloudFunctions';
import type { User, CreateUserCredentials, UpdateUserData, UserRole } from '@/types/index';

/**
 * Servicio de Usuarios para Admin Panel
 * Gestión completa de usuarios en Firestore
 */

const USERS_COLLECTION = 'users';

/**
 * Crear una cuenta del personal (admin, equipo directivo, representante legal, preceptor).
 * Las reglas no permiten crear perfiles desde el cliente: la función `createManagedUser`
 * crea Auth + Firestore sin cambiar la sesión del administrador.
 * Las familias se crean con `createFamily` (familiesService).
 */
export const createUser = async (credentials: CreateUserCredentials): Promise<User> => {
  if (credentials.roles.includes('familia')) {
    throw new Error('Las familias se crean junto con su alumno.');
  }
  if (credentials.roles.length === 0) {
    throw new Error('Elegí al menos un rol');
  }
  try {
    const user = await callFunction<User>('createManagedUser', credentials);
    if (!user?.id) throw new Error('Firebase devolvió una respuesta inesperada. Revisá la lista antes de reintentar.');
    return {
      ...user,
      createdAt: new Date(),
      updatedAt: new Date(),
      pushTokens: user.pushTokens ?? [],
    };
  } catch (error: any) {
    console.error('❌ Error creating user:', error);
    throw new Error(error.message || 'Error creating user');
  }
};

/**
 * Cambiar los roles de personal de una cuenta con email (`setUserRoles`).
 * El servidor conserva `familia` si ya la tenía. Devuelve todos los roles resultantes.
 */
export const setUserRoles = async (userId: string, roles: UserRole[]): Promise<UserRole[]> => {
  const result = await callFunction<{ roles: UserRole[] }>('setUserRoles', { userId, roles });
  return Array.isArray(result?.roles) ? result.roles : roles;
};

/**
 * Obtener usuario por ID
 */
export const getUser = async (userId: string): Promise<User | null> => {
  try {
    const userDoc = await getDoc(doc(db, USERS_COLLECTION, userId));
    if (userDoc.exists()) {
      const data = userDoc.data();
      return {
        ...data,
        id: userDoc.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        enabledAt: data.enabledAt?.toDate(),
      } as User;
    }
    return null;
  } catch (error: any) {
    console.error('❌ Error getting user:', error);
    throw new Error(error.message || 'Error getting user');
  }
};

/**
 * Obtener todos los usuarios
 */
export const getAllUsers = async (): Promise<User[]> => {
  try {
    const snapshot = await getDocs(collection(db, USERS_COLLECTION));
    return snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        ...data,
        id: doc.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        enabledAt: data.enabledAt?.toDate(),
      } as User;
    });
  } catch (error: any) {
    console.error('❌ Error getting all users:', error);
    throw new Error(error.message || 'Error getting users');
  }
};

/**
 * Obtener usuarios por rol
 */
export const getUsersByRole = async (role: string): Promise<User[]> => {
  try {
    const q = query(
      collection(db, USERS_COLLECTION),
      where('role', '==', role)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        ...data,
        id: doc.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        enabledAt: data.enabledAt?.toDate(),
      } as User;
    });
  } catch (error: any) {
    console.error('❌ Error getting users by role:', error);
    throw new Error(error.message || 'Error getting users');
  }
};

/**
 * Obtener usuario por email
 */
export const getUserByEmail = async (email: string): Promise<User | null> => {
  try {
    const q = query(
      collection(db, USERS_COLLECTION),
      where('email', '==', email)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;

    const doc = snapshot.docs[0];
    const data = doc.data();
    return {
      ...data,
      id: doc.id,
      createdAt: data.createdAt?.toDate() || new Date(),
      updatedAt: data.updatedAt?.toDate() || new Date(),
      enabledAt: data.enabledAt?.toDate(),
    } as User;
  } catch (error: any) {
    console.error('❌ Error getting user by email:', error);
    throw new Error(error.message || 'Error getting user');
  }
};

/**
 * Obtener usuario por DNI
 */
export const getUserByDNI = async (dni: string): Promise<User | null> => {
  try {
    const q = query(
      collection(db, USERS_COLLECTION),
      where('dni', '==', dni)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;

    const doc = snapshot.docs[0];
    const data = doc.data();
    return {
      ...data,
      id: doc.id,
      createdAt: data.createdAt?.toDate() || new Date(),
      updatedAt: data.updatedAt?.toDate() || new Date(),
      enabledAt: data.enabledAt?.toDate(),
    } as User;
  } catch (error: any) {
    console.error('❌ Error getting user by DNI:', error);
    throw new Error(error.message || 'Error getting user');
  }
};

/**
 * Actualizar usuario
 */
export const updateUser = async (
  userId: string,
  data: UpdateUserData
): Promise<void> => {
  try {
    const updateData: any = {
      updatedAt: Timestamp.fromDate(new Date()),
    };

    // Agregar solo los campos que tienen valor
    if (data.displayName) {
      updateData.displayName = data.displayName;
    }
    if (data.email) {
      updateData.email = data.email;
    }
    if (data.dni) {
      updateData.dni = data.dni;
    }
    if (data.photoURL) {
      updateData.photoURL = data.photoURL;
    }
    if (data.isEnabled !== undefined) {
      updateData.isEnabled = data.isEnabled;
    }
    if (data.enabledAt) {
      updateData.enabledAt = Timestamp.fromDate(data.enabledAt);
    }

    await updateDoc(doc(db, USERS_COLLECTION, userId), updateData);
  } catch (error: any) {
    console.error('❌ Error updating user:', error);
    throw new Error(error.message || 'Error updating user');
  }
};

/**
 * Eliminar usuario
 */
export const deleteUser = async (userId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, USERS_COLLECTION, userId));
  } catch (error: any) {
    console.error('❌ Error deleting user:', error);
    throw new Error(error.message || 'Error deleting user');
  }
};

/**
 * Habilita o deshabilita una cuenta (Auth + perfil) sin borrarla.
 * Usa `adminSetUserEnabled`; no aplica a cuentas administrativas.
 */
export const setUserEnabled = async (userId: string, enabled: boolean): Promise<void> => {
  await callFunction('adminSetUserEnabled', { uid: userId, enabled });
};
