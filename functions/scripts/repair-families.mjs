// Repara el estado después de una carga interrumpida (compilar antes: cd functions && npx tsc).
// 1. Accesos de familia (…@familias.imep.invalid) sin perfil en `users`: se borran.
// 2. Recalcula todos los cursos con alumnos y todas las cuentas familiares.
//
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/repair-families.mjs            # solo muestra
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/repair-families.mjs --apply    # repara
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error('Definí GOOGLE_CLOUD_PROJECT explícitamente');
initializeApp({ credential: applicationDefault(), projectId });
const apply = process.argv.includes('--apply');
const { FAMILY_DOMAIN, syncCurso, syncFamilyUser } = await import('../lib/families.js');
const db = getFirestore();
db.settings({ preferRest: true });
const auth = getAuth();
const keepAlive = setInterval(() => {}, 1000);
// La red puede cortar llamadas sueltas: reintentar cada paso.
const retry = async (fn, label) => {
  for (let attempt = 1; ; attempt++) {
    try { return await fn(); }
    catch (error) {
      if (attempt >= 4) throw error;
      console.log(`REINTENTO ${attempt} ${label} - ${String(error.message).slice(0, 80)}`);
      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
};

// 1. Accesos huérfanos.
const profiles = new Set((await db.collection('users').select().get()).docs.map(item => item.id));
const orphans = [];
let pageToken;
do {
  const page = await auth.listUsers(1000, pageToken);
  for (const account of page.users) {
    if (account.email?.endsWith(`@${FAMILY_DOMAIN}`) && !profiles.has(account.uid)) orphans.push(account);
  }
  pageToken = page.pageToken;
} while (pageToken);
console.log(`Accesos de familia sin perfil: ${orphans.length}`);
for (const account of orphans) console.log('  -', account.uid, account.email, account.displayName || '');
if (apply && orphans.length) {
  const result = await auth.deleteUsers(orphans.map(account => account.uid));
  console.log(`Borrados: ${result.successCount} · errores: ${result.failureCount}`);
}

// 2. Recalcular cursos y cuentas familiares.
const alumnos = await db.collection('alumnos').get();
const cursos = [...new Set(alumnos.docs.map(item => `${item.data().level}/${item.data().cursoId}`))];
const familyUsers = [...new Set(alumnos.docs.flatMap(item => item.data().familyUserIds || []))];
const missing = familyUsers.filter(uid => !profiles.has(uid));
console.log(`Alumnos: ${alumnos.size} · cursos: ${cursos.length} · cuentas familiares: ${familyUsers.length}`);
if (missing.length) console.log(`ATENCIÓN: ${missing.length} cuentas vinculadas a alumnos no tienen perfil:`, missing);
if (apply) {
  for (const key of cursos) {
    const [level, cursoId] = key.split('/');
    await retry(() => syncCurso(db, level, cursoId), key);
  }
  for (const uid of familyUsers) await retry(() => syncFamilyUser(db, uid), uid);
  console.log('Cursos y cuentas recalculados.');
} else {
  console.log('\nNada se modificó. Agregá --apply para reparar.');
}
clearInterval(keepAlive);
