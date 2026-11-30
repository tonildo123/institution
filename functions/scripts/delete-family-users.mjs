// Borra TODAS las cuentas de rol `familia` (datos de prueba) y los alumnos, y limpia los cursos.
// No toca cuentas que además tengan otro rol, ni mensajes, tareas o entregas.
//
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/delete-family-users.mjs            # solo lista
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/delete-family-users.mjs --apply    # borra (irreversible)
//
// Requiere credenciales administrativas locales (gcloud auth application-default login).
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error('Definí GOOGLE_CLOUD_PROJECT explícitamente');
initializeApp({ credential: applicationDefault(), projectId });
const apply = process.argv.includes('--apply');
const db = getFirestore();
const auth = getAuth();

const rolesOf = data => Array.isArray(data.role) ? data.role : [data.role];
const users = await db.collection('users').get();
const families = users.docs.filter(item => {
  const roles = rolesOf(item.data());
  return roles.includes('familia') && roles.every(role => role === 'familia');
});
const multiRole = users.docs.filter(item => rolesOf(item.data()).includes('familia') && !families.includes(item));
const alumnos = await db.collection('alumnos').get();

console.log(`Cuentas familia a borrar: ${families.length}`);
for (const item of families) console.log('  -', item.id, item.data().displayName, item.data().dni || item.data().email || '');
if (multiRole.length) console.log(`Se conservan ${multiRole.length} cuentas con familia + otro rol.`);
console.log(`Alumnos a borrar: ${alumnos.size}`);

if (!apply) {
  console.log('\nNada se modificó. Agregá --apply para borrar (no se puede deshacer).');
  process.exit(0);
}

const ids = families.map(item => item.id);
for (let i = 0; i < ids.length; i += 1000) {
  const result = await auth.deleteUsers(ids.slice(i, i + 1000));
  console.log(`Accesos borrados: ${result.successCount} · errores: ${result.failureCount}`);
}
const refs = [...families.map(item => item.ref), ...alumnos.docs.map(item => item.ref)];
for (let i = 0; i < refs.length; i += 400) {
  const batch = db.batch();
  refs.slice(i, i + 400).forEach(ref => batch.delete(ref));
  await batch.commit();
}
console.log(`Documentos borrados: ${refs.length}`);

// Quitar las cuentas borradas de los niveles y cursos.
const removed = new Set(ids);
let cleaned = 0;
for (const level of ['inicial', 'primario', 'secundario']) {
  const levelRef = db.collection('salas').doc(level);
  const levelDoc = await levelRef.get();
  if (levelDoc.exists) {
    await levelRef.update({ users: (levelDoc.data().users || []).filter(id => !removed.has(id)) });
  }
  const cursos = await levelRef.collection('cursos').get();
  for (const curso of cursos.docs) {
    await curso.ref.update({
      users: (curso.data().users || []).filter(id => !removed.has(id)),
      familyMemberIds: [],
      studentIds: [],
    });
    cleaned++;
  }
}
console.log(`Cursos limpiados: ${cleaned}`);
