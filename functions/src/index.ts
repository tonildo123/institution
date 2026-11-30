/**
 * Cloud Functions para Institución App
 * v1 gen 1 con onRequest
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getMessaging } from 'firebase-admin/messaging';
import { hasRole, MANAGER_ROLES, STAFF_ROLES } from './roles.js';

// Inicializar Firebase Admin
const app = initializeApp();
const db = getFirestore(app);
const messaging = getMessaging(app);

/** Plazo por defecto para entregar una tarea de Classroom. */
const CLASSROOM_TASK_DAYS = 7;

const COLLECTIONS = {
  USERS: 'users',
  COMMUNICATIONS: 'communications',
  CLASSROOM: 'classroom',
};

/**
 * Utilidad: Configurar CORS
 */
function setCORS(res: any) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

/** El emisor se obtiene del token verificado, nunca de un ID proporcionado por el cliente. */
async function authenticatedSender(req: functions.https.Request, res: functions.Response): Promise<string | null> {
  const match = req.headers.authorization?.match(/^Bearer (.+)$/);
  if (!match) { res.status(401).json({ error: 'Ingresá con una cuenta autenticada' }); return null; }
  let uid: string;
  try { uid = (await getAuth().verifyIdToken(match[1], true)).uid; }
  catch { res.status(401).json({ error: 'Sesión inválida' }); return null; }
  const profile = await db.collection(COLLECTIONS.USERS).doc(uid).get();
  if (!profile.exists || profile.data()?.isEnabled !== true ||
    !hasRole(profile.data(), STAFF_ROLES)) {
    res.status(403).json({ error: 'No tenés permiso para enviar mensajes' }); return null;
  }
  return uid;
}


/** Alumnos alcanzados por un envío: los que tienen alguna cuenta familiar entre los destinatarios. */
async function targetStudentIdsFor(targetUserIds: string[] | null): Promise<string[]> {
  const alumnos = await db.collection('alumnos').get();
  if (!targetUserIds) return alumnos.docs.map(item => item.id);
  const targets = new Set(targetUserIds);
  return alumnos.docs
    .filter(item => ((item.data().familyUserIds || []) as string[]).some(uid => targets.has(uid)))
    .map(item => item.id);
}

/**
 * Enviar comunicación a TODOS los usuarios
 */
export const sendCommunicationToAll = functions.https.onRequest(
  async (req, res) => {
    setCORS(res);
    if (req.method === 'OPTIONS') {
      res.status(200).send('OK');
      return;
    }

    try {
      const { title, body, description, data: additionalData } = req.body;
      const userId = await authenticatedSender(req, res);
      if (!userId) return;
      const actor = await db.collection(COLLECTIONS.USERS).doc(userId).get();
      if (!hasRole(actor.data(), MANAGER_ROLES)) {
        res.status(403).json({ error: 'Los docentes solo pueden enviar a sus cursos asignados' });
        return;
      }

      if (!title || !body || !userId) {
        res.status(400).json({ error: 'title, body y userId requeridos' });
        return;
      }

      console.log(`📤 Enviando comunicación a TODOS los usuarios...`);

      const communicationRef = db.collection(COLLECTIONS.COMMUNICATIONS).doc();
      const now = new Date().toISOString();

      const usersSnapshot = await db.collection(COLLECTIONS.USERS).get();

      await communicationRef.set({
        level: 'todos',
        cursoId: null,
        cursoLabel: null,
        targetUserIds: usersSnapshot.docs.map(user => user.id),
        targetStudentIds: await targetStudentIdsFor(null),
        id: communicationRef.id,
        title,
        description: description || body,
        body,
        sentBy: userId,
        sentAt: now,
        status: 'enviado',
        totalUsers: 0,
        deliveredCount: 0,
        failedCount: 0,
        data: additionalData || {},
        createdAt: now,
        updatedAt: now,
      });

      console.log('✅ Total de usuarios:', usersSnapshot.size);

      let successCount = 0;
      let failCount = 0;
      const invalidTokens: any[] = [];

      for (const userDoc of usersSnapshot.docs) {
        const userData = userDoc.data();
        const pushTokens = userData?.pushTokens || [];

        if (pushTokens.length === 0) {
          failCount++;
          continue;
        }

        for (const tokenObj of pushTokens) {
          const token = typeof tokenObj === 'string' ? tokenObj : tokenObj.token;
          if (!token) continue;

          try {
            await messaging.send({
              token,
              notification: {
                title,
                body,
              },
              data: {
                type: 'communication',
                communicationId: communicationRef.id,
              },
              android: {
                priority: 'high',
              },
            });

            successCount++;
          } catch (error: any) {
            if (
              error.code === 'messaging/invalid-registration-token' ||
              error.code === 'messaging/registration-token-not-registered'
            ) {
              invalidTokens.push({ userId: userDoc.id, token });
            }
            failCount++;
          }
        }
      }

      if (invalidTokens.length > 0) {
        for (const { userId: docUserId, token } of invalidTokens) {
          const userRef = db.collection(COLLECTIONS.USERS).doc(docUserId);
          const userDoc = await userRef.get();
          const userData = userDoc.data();
          const pushTokens = (userData?.pushTokens || []).filter(
            (t: any) => (typeof t === 'string' ? t : t.token) !== token
          );
          await userRef.update({ pushTokens });
        }
      }

      await communicationRef.update({
        totalUsers: usersSnapshot.size,
        deliveredCount: successCount,
        failedCount: failCount,
        updatedAt: now,
      });

      res.json({
        success: true,
        communicationId: communicationRef.id,
        totalUsers: usersSnapshot.size,
        delivered: successCount,
        failed: failCount,
        message: `✅ Comunicación enviada a ${successCount}/${usersSnapshot.size} usuarios`,
      });
    } catch (error: any) {
      console.error('❌ Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Error enviando comunicación',
      });
    }
  }
);

/**
 * Enviar comunicación a usuarios específicos (por sala/nivel)
 */
export const sendCommunicationToUsers = functions.https.onRequest(
  async (req, res) => {
    setCORS(res);
    if (req.method === 'OPTIONS') {
      res.status(200).send('OK');
      return;
    }

    try {
      const { title, body, description, data: additionalData, userIds } = req.body;
      const userId = await authenticatedSender(req, res);
      if (!userId) return;

      if (!title || !body || !userId || !userIds || !Array.isArray(userIds) || userIds.length === 0) {
        res.status(400).json({ error: 'title, body, userId y userIds (array no vacío) requeridos' });
        return;
      }

      const level = req.body.level ?? additionalData?.level;
      const cursoId = req.body.cursoId !== undefined ? req.body.cursoId : additionalData?.cursoId || null;
      const cursoLabel = req.body.cursoLabel !== undefined ? req.body.cursoLabel : additionalData?.cursoLabel || null;
      if (!['inicial', 'primario', 'secundario', 'todos'].includes(level) ||
          userIds.some((id: unknown) => typeof id !== 'string' || !id || id.includes('/')) ||
          (cursoId !== null && typeof cursoId !== 'string') ||
          (cursoLabel !== null && typeof cursoLabel !== 'string')) {
        res.status(400).json({ error: 'Segmentación o destinatarios inválidos' });
        return;
      }
      const actor = await db.collection(COLLECTIONS.USERS).doc(userId).get();
      if (!hasRole(actor.data(), MANAGER_ROLES)) {
        if (!['inicial', 'primario', 'secundario'].includes(level) || !cursoId || cursoId.includes('/') || cursoId.startsWith('turno-')) {
          res.status(403).json({ error: 'Elegí uno de tus cursos asignados' }); return;
        }
        const course = await db.collection('salas').doc(level).collection('cursos').doc(cursoId).get();
        if (!course.exists || !(course.data()?.teacherIds || []).includes(userId)) {
          res.status(403).json({ error: 'No tenés permiso para enviar a este curso' }); return;
        }
        const members: string[] = course.data()?.users || [];
        if (userIds.some((id: string) => !members.includes(id))) {
          res.status(403).json({ error: 'Los destinatarios deben pertenecer al curso asignado' }); return;
        }
      }
      const targetUserIds = [...new Set<string>(userIds)];
      // getAll evita el límite de IDs de una consulta con "in".
      const users = await db.getAll(...targetUserIds.map(id => db.collection(COLLECTIONS.USERS).doc(id)));
      const docs = users.filter(user => user.exists);
      const usersSnapshot = { docs, size: docs.length };

      console.log(`📤 Enviando comunicación a ${userIds.length} usuarios específicos...`);
      console.log('👥 IDs:', JSON.stringify(userIds));

      const communicationRef = db.collection(COLLECTIONS.COMMUNICATIONS).doc();
      const now = new Date().toISOString();

      console.log('📝 Creando documento de comunicación...');

      await communicationRef.set({
        level,
        cursoId,
        cursoLabel,
        targetUserIds: docs.map(user => user.id),
        targetStudentIds: await targetStudentIdsFor(docs.map(user => user.id)),
        id: communicationRef.id,
        title,
        description: description || body,
        body,
        sentBy: userId,
        sentAt: now,
        status: 'enviado',
        totalUsers: 0,
        deliveredCount: 0,
        failedCount: 0,
        data: additionalData || {},
        createdAt: now,
        updatedAt: now,
      });

      console.log(`✅ Usuarios encontrados: ${usersSnapshot.size}/${userIds.length}`);

      let successCount = 0;
      let failCount = 0;
      const invalidTokens: any[] = [];

      for (const userDoc of usersSnapshot.docs) {
        const userData = userDoc.data();
        const pushTokens = userData?.pushTokens || [];

        if (pushTokens.length === 0) {
          failCount++;
          continue;
        }

        for (const tokenObj of pushTokens) {
          const token = typeof tokenObj === 'string' ? tokenObj : tokenObj.token;
          if (!token) continue;

          try {
            await messaging.send({
              token,
              notification: {
                title,
                body,
              },
              data: {
                type: 'communication',
                communicationId: communicationRef.id,
              },
              android: {
                priority: 'high',
              },
            });

            successCount++;
          } catch (error: any) {
            if (
              error.code === 'messaging/invalid-registration-token' ||
              error.code === 'messaging/registration-token-not-registered'
            ) {
              invalidTokens.push({ userId: userDoc.id, token });
            }
            failCount++;
          }
        }
      }

      if (invalidTokens.length > 0) {
        for (const { userId: docUserId, token } of invalidTokens) {
          const userRef = db.collection(COLLECTIONS.USERS).doc(docUserId);
          const userDoc = await userRef.get();
          const userData = userDoc.data();
          const pushTokens = (userData?.pushTokens || []).filter(
            (t: any) => (typeof t === 'string' ? t : t.token) !== token
          );
          await userRef.update({ pushTokens });
        }
      }

      await communicationRef.update({
        totalUsers: usersSnapshot.size,
        deliveredCount: successCount,
        failedCount: failCount,
        updatedAt: now,
      });

      res.json({
        success: true,
        communicationId: communicationRef.id,
        totalUsers: usersSnapshot.size,
        delivered: successCount,
        failed: failCount,
        message: `✅ Comunicación enviada a ${successCount}/${usersSnapshot.size} usuarios`,
      });
    } catch (error: any) {
      console.error('❌ Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Error enviando comunicación',
      });
    }
  }
);

/**
 * Enviar comunicación de Classroom a TODOS los usuarios
 */
export const sendClassroomToAll = functions.https.onRequest(
  async (req, res) => {
    setCORS(res);
    if (req.method === 'OPTIONS') {
      res.status(200).send('OK');
      return;
    }

    try {
      const { title, body, description, data: additionalData } = req.body;
      const userId = await authenticatedSender(req, res);
      if (!userId) return;
      const actor = await db.collection(COLLECTIONS.USERS).doc(userId).get();
      if (!hasRole(actor.data(), MANAGER_ROLES)) {
        res.status(403).json({ error: 'Los docentes solo pueden enviar a sus cursos asignados' });
        return;
      }

      if (!title || !body || !userId) {
        res.status(400).json({ error: 'title, body y userId requeridos' });
        return;
      }

      console.log(`📤 Enviando comunicación a TODOS los usuarios...`);

      const classroomRef = db.collection(COLLECTIONS.CLASSROOM).doc();
      const now = new Date().toISOString();

      const usersSnapshot = await db.collection(COLLECTIONS.USERS).get();

      const studentIds = await targetStudentIdsFor(null);
      await classroomRef.set({
        level: 'todos',
        cursoId: null,
        cursoLabel: null,
        targetUserIds: usersSnapshot.docs.map(user => user.id),
        targetStudentIds: studentIds,
        id: classroomRef.id,
        dueDate: new Date(Date.now() + CLASSROOM_TASK_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        maxSubmissions: studentIds.length,
        submissionsCount: 0,
        title,
        description: description || body,
        body,
        sentBy: userId,
        sentAt: now,
        status: 'enviado',
        totalUsers: 0,
        deliveredCount: 0,
        failedCount: 0,
        data: additionalData || {},
        createdAt: now,
        updatedAt: now,
      });

      console.log('✅ Total de usuarios:', usersSnapshot.size);

      let successCount = 0;
      let failCount = 0;
      const invalidTokens: any[] = [];

      for (const userDoc of usersSnapshot.docs) {
        const userData = userDoc.data();
        const pushTokens = userData?.pushTokens || [];

        if (pushTokens.length === 0) {
          failCount++;
          continue;
        }

        for (const tokenObj of pushTokens) {
          const token = typeof tokenObj === 'string' ? tokenObj : tokenObj.token;
          if (!token) continue;

          try {
            await messaging.send({
              token,
              notification: {
                title,
                body,
              },
              data: {
                type: 'classroom',
                classroomId: classroomRef.id,
              },
              android: {
                priority: 'high',
              },
            });

            successCount++;
          } catch (error: any) {
            if (
              error.code === 'messaging/invalid-registration-token' ||
              error.code === 'messaging/registration-token-not-registered'
            ) {
              invalidTokens.push({ userId: userDoc.id, token });
            }
            failCount++;
          }
        }
      }

      if (invalidTokens.length > 0) {
        for (const { userId: docUserId, token } of invalidTokens) {
          const userRef = db.collection(COLLECTIONS.USERS).doc(docUserId);
          const userDoc = await userRef.get();
          const userData = userDoc.data();
          const pushTokens = (userData?.pushTokens || []).filter(
            (t: any) => (typeof t === 'string' ? t : t.token) !== token
          );
          await userRef.update({ pushTokens });
        }
      }

      await classroomRef.update({
        totalUsers: usersSnapshot.size,
        deliveredCount: successCount,
        failedCount: failCount,
        updatedAt: now,
      });

      res.json({
        success: true,
        classroomId: classroomRef.id,
        totalUsers: usersSnapshot.size,
        delivered: successCount,
        failed: failCount,
        message: `✅ Comunicación enviada a ${successCount}/${usersSnapshot.size} usuarios`,
      });
    } catch (error: any) {
      console.error('❌ Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Error enviando comunicación',
      });
    }
  }
);

/**
 * Enviar comunicación de Classroom a usuarios específicos (por sala/nivel)
 */
export const sendClassroomToUsers = functions.https.onRequest(
  async (req, res) => {
    setCORS(res);
    if (req.method === 'OPTIONS') {
      res.status(200).send('OK');
      return;
    }

    try {
      const { title, body, description, data: additionalData, userIds } = req.body;
      const userId = await authenticatedSender(req, res);
      if (!userId) return;

      if (!title || !body || !userId || !userIds || !Array.isArray(userIds) || userIds.length === 0) {
        res.status(400).json({ error: 'title, body, userId y userIds (array no vacío) requeridos' });
        return;
      }

      const level = req.body.level ?? additionalData?.level;
      const cursoId = req.body.cursoId !== undefined ? req.body.cursoId : additionalData?.cursoId || null;
      const cursoLabel = req.body.cursoLabel !== undefined ? req.body.cursoLabel : additionalData?.cursoLabel || null;
      if (!['inicial', 'primario', 'secundario', 'todos'].includes(level) ||
          userIds.some((id: unknown) => typeof id !== 'string' || !id || id.includes('/')) ||
          (cursoId !== null && typeof cursoId !== 'string') ||
          (cursoLabel !== null && typeof cursoLabel !== 'string')) {
        res.status(400).json({ error: 'Segmentación o destinatarios inválidos' });
        return;
      }
      const actor = await db.collection(COLLECTIONS.USERS).doc(userId).get();
      if (!hasRole(actor.data(), MANAGER_ROLES)) {
        if (!['inicial', 'primario', 'secundario'].includes(level) || !cursoId || cursoId.includes('/') || cursoId.startsWith('turno-')) {
          res.status(403).json({ error: 'Elegí uno de tus cursos asignados' }); return;
        }
        const course = await db.collection('salas').doc(level).collection('cursos').doc(cursoId).get();
        if (!course.exists || !(course.data()?.teacherIds || []).includes(userId)) {
          res.status(403).json({ error: 'No tenés permiso para enviar a este curso' }); return;
        }
        const members: string[] = course.data()?.users || [];
        if (userIds.some((id: string) => !members.includes(id))) {
          res.status(403).json({ error: 'Los destinatarios deben pertenecer al curso asignado' }); return;
        }
      }
      const targetUserIds = [...new Set<string>(userIds)];
      // getAll evita el límite de IDs de una consulta con "in".
      const users = await db.getAll(...targetUserIds.map(id => db.collection(COLLECTIONS.USERS).doc(id)));
      const docs = users.filter(user => user.exists);
      const usersSnapshot = { docs, size: docs.length };

      console.log(`📤 Enviando comunicación a ${userIds.length} usuarios específicos...`);
      console.log('👥 IDs:', JSON.stringify(userIds));

      const classroomRef = db.collection(COLLECTIONS.CLASSROOM).doc();
      const now = new Date().toISOString();

      console.log('📝 Creando documento de comunicación...');

      const studentIds = await targetStudentIdsFor(docs.map(user => user.id));
      await classroomRef.set({
        level,
        cursoId,
        cursoLabel,
        targetUserIds: docs.map(user => user.id),
        targetStudentIds: studentIds,
        id: classroomRef.id,
        dueDate: new Date(Date.now() + CLASSROOM_TASK_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        maxSubmissions: studentIds.length,
        submissionsCount: 0,
        title,
        description: description || body,
        body,
        sentBy: userId,
        sentAt: now,
        status: 'enviado',
        totalUsers: 0,
        deliveredCount: 0,
        failedCount: 0,
        data: additionalData || {},
        createdAt: now,
        updatedAt: now,
      });

      console.log(`✅ Usuarios encontrados: ${usersSnapshot.size}/${userIds.length}`);

      let successCount = 0;
      let failCount = 0;
      const invalidTokens: any[] = [];

      for (const userDoc of usersSnapshot.docs) {
        const userData = userDoc.data();
        const pushTokens = userData?.pushTokens || [];

        if (pushTokens.length === 0) {
          failCount++;
          continue;
        }

        for (const tokenObj of pushTokens) {
          const token = typeof tokenObj === 'string' ? tokenObj : tokenObj.token;
          if (!token) continue;

          try {
            await messaging.send({
              token,
              notification: {
                title,
                body,
              },
              data: {
                type: 'classroom',
                classroomId: classroomRef.id,
              },
              android: {
                priority: 'high',
              },
            });

            successCount++;
          } catch (error: any) {
            if (
              error.code === 'messaging/invalid-registration-token' ||
              error.code === 'messaging/registration-token-not-registered'
            ) {
              invalidTokens.push({ userId: userDoc.id, token });
            }
            failCount++;
          }
        }
      }

      if (invalidTokens.length > 0) {
        for (const { userId: docUserId, token } of invalidTokens) {
          const userRef = db.collection(COLLECTIONS.USERS).doc(docUserId);
          const userDoc = await userRef.get();
          const userData = userDoc.data();
          const pushTokens = (userData?.pushTokens || []).filter(
            (t: any) => (typeof t === 'string' ? t : t.token) !== token
          );
          await userRef.update({ pushTokens });
        }
      }

      await classroomRef.update({
        totalUsers: usersSnapshot.size,
        deliveredCount: successCount,
        failedCount: failCount,
        updatedAt: now,
      });

      res.json({
        success: true,
        classroomId: classroomRef.id,
        totalUsers: usersSnapshot.size,
        delivered: successCount,
        failed: failCount,
        message: `✅ Comunicación enviada a ${successCount}/${usersSnapshot.size} usuarios`,
      });
    } catch (error: any) {
      console.error('❌ Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Error enviando comunicación',
      });
    }
  }
);

/**
 * Health check
 */
export const healthCheck = functions.https.onRequest(
  async (req, res) => {
    setCORS(res);

    if (req.method === 'OPTIONS') {
      res.status(200).send('OK');
      return;
    }

    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      message: 'Cloud Functions activas ✅',
    });
  }
);

export { createManagedUser } from './createManagedUser.js';
export { setUserRoles } from './setUserRoles.js';
export { createFamily, updateStudent, linkTutor, unlinkTutor, deleteStudent, updateFamilyAccount } from './families.js';

export { getLinkPreview } from "./getLinkPreview.js";

export { setFamilyPassword, setUserPassword } from './setFamilyPassword.js';
export { updateOwnProfile } from './updateOwnProfile.js';
export { cleanupOrphanFiles } from './cleanupOrphanFiles.js';
export { submitClassroomTask } from './submitClassroomTask.js';
export { deactivateOwnAccount } from './deactivateOwnAccount.js';
export { adminDeleteReportedImage, adminSetUserEnabled } from './imageReports.js';

export { enrollBiometrics, disableBiometrics, biometricChallenge, verifyBiometricLogin, verifyBiometricUnlock } from './biometrics.js';
