// Carga alumnos y tutores desde el JSON de scripts/excel-to-families.py.
// Usa la misma lógica que la Cloud Function createFamily (compilar antes: cd functions && npx tsc).
//
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/import-families.mjs /ruta/familias.json            # solo muestra
//   GOOGLE_CLOUD_PROJECT=institucion-59d9a node scripts/import-families.mjs /ruta/familias.json --apply    # carga
//
// Requiere credenciales administrativas locales (gcloud auth application-default login).
// Es repetible: los alumnos que ya existen se saltean y los tutores se reutilizan por DNI.
import { readFileSync, writeFileSync } from 'node:fs';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error('Definí GOOGLE_CLOUD_PROJECT explícitamente');
const file = process.argv[2];
if (!file || file.startsWith('--')) throw new Error('Indicá la ruta del JSON generado por excel-to-families.py');
const apply = process.argv.includes('--apply');
const password = process.env.FAMILY_PASSWORD || 'Pass1234';

initializeApp({ credential: applicationDefault(), projectId });
const { cleanFamilyInput, createFamilyCore } = await import('../lib/families.js');
const db = getFirestore();
db.settings({ preferRest: true }); // gRPC a veces queda colgado con credenciales locales
// Evita que Node termine si una llamada queda colgada sin sockets activos.
const keepAlive = setInterval(() => {}, 1000);
const withTimeout = (promise, ms) => Promise.race([
  promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`Sin respuesta en ${ms / 1000}s`)), ms)),
]);
const studentExists = async dni => !(await db.collection('alumnos').where('dni', '==', dni).limit(1).get()).empty;
const RETRYABLE = /Sin respuesta|DEADLINE|UNAVAILABLE|UNAUTHENTICATED|Invalid Credentials|Invalid transaction|ECONNRESET|ETIMEDOUT|socket hang up/i;
const { families } = JSON.parse(readFileSync(file, 'utf8'));

const report = { created: 0, skipped: 0, failed: 0, accounts: 0, reusedTutors: 0, errors: [] };
for (const [index, family] of families.entries()) {
  const label = `${index + 1}/${families.length} ${family.student.displayName} (${family.source})`;
  try {
    const input = cleanFamilyInput({ ...family, password });
    const existing = await db.collection('alumnos').where('dni', '==', input.student.dni).limit(1).get();
    if (!existing.empty) { report.skipped++; console.log('YA EXISTE', label); continue; }
    if (!apply) { report.created++; console.log('CREARÍA', label, `· ${input.tutors.length} tutor(es)${input.studentAccess ? ' + cuenta propia' : ''}`); continue; }
    let result = null;
    for (let attempt = 1; !result; attempt++) {
      try {
        result = await withTimeout(createFamilyCore(db, input), 90000);
      } catch (error) {
        // Si el alta llegó a guardarse antes del error, no repetirla (la reparación completa los cursos).
        if (await studentExists(input.student.dni)) { result = { createdUserIds: [], linkedUserIds: [], recovered: true }; break; }
        if (attempt >= 3 || !RETRYABLE.test(error.message)) throw error;
        console.log(`REINTENTO ${attempt}`, label, '-', error.message.slice(0, 80));
      }
    }
    report.created++;
    report.accounts += result.createdUserIds.length;
    report.reusedTutors += result.linkedUserIds.length;
    console.log('CREADO', label);
  } catch (error) {
    report.failed++;
    report.errors.push({ source: family.source, student: family.student.displayName, error: error.message });
    console.error('ERROR', label, '-', error.message);
  }
}

clearInterval(keepAlive);
console.log(`\n${apply ? 'Creados' : 'A crear'}: ${report.created} · ya existentes: ${report.skipped} · con error: ${report.failed}`);
if (apply) console.log(`Cuentas nuevas: ${report.accounts} · tutores reutilizados (hermanos): ${report.reusedTutors}`);
if (!apply) console.log('Nada se modificó. Agregá --apply para cargar.');
const reportFile = file.replace(/\.json$/, '') + `-reporte-${apply ? 'carga' : 'prueba'}.json`;
writeFileSync(reportFile, JSON.stringify(report, null, 1));
console.log('Reporte:', reportFile);
