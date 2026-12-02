// Crea cuentas demo ficticias para capturas e instructivos (familia, docente y directivo) en Sala 3 TT (sin alumnos reales).
// Compilar antes: cd functions && npx tsc
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/create-demo-accounts.mjs            # solo muestra
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/create-demo-accounts.mjs --apply    # crea
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/create-demo-accounts.mjs --delete   # borra todo lo demo
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';

const projectId = process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error('Definí GOOGLE_CLOUD_PROJECT explícitamente');
initializeApp({ credential: applicationDefault(), projectId });
const { createFamilyCore, syncCurso, familyEmail } = await import('../lib/families.js');
const db = getFirestore();
db.settings({ preferRest: true });
const auth = getAuth();
const keepAlive = setInterval(() => {}, 1000);
const apply = process.argv.includes('--apply');
const remove = process.argv.includes('--delete');
const password = process.env.DEMO_PASSWORD || 'Pass1234';

const LEVEL = 'inicial';
const CURSO = 'sala-3-tt'; // sin alumnos reales: los envíos de prueba no llegan a familias reales
const STUDENT = { displayName: 'Alumno Demo', dni: '99000001' };
const TUTOR = { displayName: 'Tutor Demo', dni: '99000002' };
const STAFF = [
  { email: 'docente.demo@imep-demo.invalid', displayName: 'Docente Demo', role: 'preceptor' },
  { email: 'directivo.demo@imep-demo.invalid', displayName: 'Directivo Demo', role: 'equipo directivo' },
];

const findByEmail = email => auth.getUserByEmail(email).catch(e => (e.code === 'auth/user-not-found' ? null : Promise.reject(e)));
const studentSnap = async () => db.collection('alumnos').where('dni', '==', STUDENT.dni).limit(1).get();

if (remove) {
  const s = await studentSnap();
  for (const doc of s.docs) {
    for (const uid of doc.data().familyUserIds || []) {
      await auth.deleteUser(uid).catch(() => {});
      await db.collection('users').doc(uid).delete();
    }
    await doc.ref.delete();
  }
  await syncCurso(db, LEVEL, CURSO);
  for (const s of STAFF) {
    const account = await findByEmail(s.email);
    if (!account) continue;
    await db.collection('salas').doc(LEVEL).collection('cursos').doc(CURSO).set({ teacherIds: FieldValue.arrayRemove(account.uid) }, { merge: true });
    await auth.deleteUser(account.uid);
    await db.collection('users').doc(account.uid).delete();
  }
  console.log('Cuentas demo borradas.');
} else {
  console.log(`Familia: ${STUDENT.displayName} (DNI ${STUDENT.dni}) + ${TUTOR.displayName} (DNI ${TUTOR.dni}) en ${LEVEL}/${CURSO}`);
  for (const s of STAFF) console.log(`${s.role}: ${s.displayName} <${s.email}>`);
  if (!apply) console.log('\nNada se modificó. Agregá --apply para crear.');
  else {
    if ((await studentSnap()).empty) {
      await createFamilyCore(db, { student: { ...STUDENT, level: LEVEL, cursoId: CURSO }, tutors: [TUTOR], studentAccess: false, password, isEnabled: true });
      console.log('Familia demo creada.');
    } else console.log('Familia demo ya existía.');
    for (const s of STAFF) {
      let account = await findByEmail(s.email);
      if (!account) {
        account = await auth.createUser({ email: s.email, password, displayName: s.displayName });
        const now = Timestamp.now();
        await db.collection('users').doc(account.uid).set({
          id: account.uid, email: s.email, displayName: s.displayName, role: s.role, isEnabled: true,
          pushTokens: [], createdAt: now, updatedAt: now, enabledAt: now, demo: true,
        });
        console.log(`${s.displayName} creado.`);
      } else console.log(`${s.displayName} ya existía.`);
      if (s.role === 'preceptor') {
        await db.collection('salas').doc(LEVEL).collection('cursos').doc(CURSO).set({ level: LEVEL, teacherIds: FieldValue.arrayUnion(account.uid) }, { merge: true });
      }
    }
  }
}
clearInterval(keepAlive);
