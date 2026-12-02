// Valida las reglas de alumnos, familias y perfiles con Firebase Rules API, sin modificar datos ni publicar reglas.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const cli = fs.realpathSync(execFileSync('which', ['firebase'], { encoding: 'utf8' }).trim());
const auth = require(path.resolve(path.dirname(cli), '../auth.js'));
const projectId = process.env.FIREBASE_PROJECT || 'institucion-59d9a';

const cases = [];
/**
 * `actor` es lo que devuelve cualquier get() de las reglas (perfil del que llama, alumno o tarea):
 * por eso combina rol, estado, familyUserIds y sentBy.
 */
function add(name, { uid, actor = {}, method = 'get', path: docPath, data, after, expectation }) {
  cases.push({ name, test: {
    expectation,
    request: { path: `/databases/(default)/documents/${docPath}`, method, auth: uid ? { uid, token: {} } : null, ...(after ? { resource: { data: after } } : {}) },
    ...(data ? { resource: { data } } : {}),
    functionMocks: [{ function: 'get', args: [{ anyValue: {} }], result: { value: { data: { isEnabled: true, ...actor } } } }],
  } });
}

const family = { role: 'familia' };
const self = { id: 'tutor', role: 'familia', displayName: 'Tutor', isEnabled: true, passwordChanged: false };

// Perfiles: sin lectura pública.
add('sin sesión no lee perfiles', { path: 'users/tutor', data: self, expectation: 'DENY' });
add('familia lee su perfil', { uid: 'tutor', actor: family, path: 'users/tutor', data: self, expectation: 'ALLOW' });
add('familia no lee otro perfil', { uid: 'otro', actor: family, path: 'users/tutor', data: self, expectation: 'DENY' });
add('familia no lista perfiles ajenos', { uid: 'tutor', actor: family, method: 'list', path: 'users/otro', data: self, expectation: 'DENY' });
add('docente lee perfiles', { uid: 'doc', actor: { role: 'preceptor' }, path: 'users/tutor', data: self, expectation: 'ALLOW' });
add('rol como lista con docente lee perfiles', { uid: 'doc', actor: { role: ['familia', 'preceptor'] }, path: 'users/tutor', data: self, expectation: 'ALLOW' });
add('admin lista perfiles', { uid: 'adm', actor: { role: 'admin' }, method: 'list', path: 'users/tutor', data: self, expectation: 'ALLOW' });
add('deshabilitado no lee perfiles ajenos', { uid: 'adm', actor: { role: 'admin', isEnabled: false }, path: 'users/tutor', data: self, expectation: 'DENY' });

// Altas solo desde Cloud Functions.
add('nadie crea perfiles desde el cliente (admin)', { uid: 'adm', actor: { role: 'admin' }, method: 'create', path: 'users/nuevo', after: self, expectation: 'DENY' });
add('nadie crea perfiles desde el cliente (propio)', { uid: 'nuevo', actor: family, method: 'create', path: 'users/nuevo', after: { ...self, role: 'user' }, expectation: 'DENY' });

// Edición propia.
add('marca contraseña cambiada', { uid: 'tutor', actor: family, method: 'update', path: 'users/tutor', data: self, after: { ...self, passwordChanged: true }, expectation: 'ALLOW' });
add('no vuelve a pedir el cambio por su cuenta', { uid: 'tutor', actor: family, method: 'update', path: 'users/tutor', data: { ...self, passwordChanged: true }, after: self, expectation: 'DENY' });
add('con clave inicial guarda su token push', { uid: 'tutor', actor: family, method: 'update', path: 'users/tutor', data: self, after: { ...self, pushTokens: [{ token: 't', savedAt: 'x' }] }, expectation: 'ALLOW' });
add('con clave inicial cambia su foto', { uid: 'tutor', actor: family, method: 'update', path: 'users/tutor', data: self, after: { ...self, photoURL: 'https://x' }, expectation: 'ALLOW' });
add('no cambia su rol', { uid: 'tutor', actor: family, method: 'update', path: 'users/tutor', data: self, after: { ...self, role: 'admin' }, expectation: 'DENY' });
add('no cambia su DNI', { uid: 'tutor', actor: family, method: 'update', path: 'users/tutor', data: self, after: { ...self, dni: '1' }, expectation: 'DENY' });
add('no se agrega alumnos', { uid: 'tutor', actor: family, method: 'update', path: 'users/tutor', data: self, after: { ...self, studentIds: ['x'] }, expectation: 'DENY' });

// Alumnos.
const alumno = { dni: '50000000', displayName: 'Alumno', familyUserIds: ['tutor', 'tutor2'] };
add('tutor lee a su hijo', { uid: 'tutor', actor: family, path: 'alumnos/a1', data: alumno, expectation: 'ALLOW' });
add('segundo tutor lee a su hijo', { uid: 'tutor2', actor: family, path: 'alumnos/a1', data: alumno, expectation: 'ALLOW' });
add('otra familia no lee al alumno', { uid: 'otro', actor: family, path: 'alumnos/a1', data: alumno, expectation: 'DENY' });
add('docente lee alumnos', { uid: 'doc', actor: { role: 'preceptor' }, path: 'alumnos/a1', data: alumno, expectation: 'ALLOW' });
add('admin no escribe alumnos desde el cliente', { uid: 'adm', actor: { role: 'admin' }, method: 'update', path: 'alumnos/a1', data: alumno, after: { ...alumno, familyUserIds: [] }, expectation: 'DENY' });

// Entregas por alumno.
const entrega = { studentId: 'a1', body: 'Respuesta' };
add('tutor del alumno lee la entrega', { uid: 'tutor', actor: { ...family, familyUserIds: ['tutor'], sentBy: 'doc' }, path: 'classroom/t1/submissions/a1', data: entrega, expectation: 'ALLOW' });
add('otra familia no lee la entrega', { uid: 'otro', actor: { ...family, familyUserIds: ['tutor'], sentBy: 'doc' }, path: 'classroom/t1/submissions/a1', data: entrega, expectation: 'DENY' });
add('docente que publicó lee la entrega', { uid: 'doc', actor: { role: 'preceptor', familyUserIds: [], sentBy: 'doc' }, path: 'classroom/t1/submissions/a1', data: entrega, expectation: 'ALLOW' });
add('otro docente no lee la entrega', { uid: 'doc2', actor: { role: 'preceptor', familyUserIds: [], sentBy: 'doc' }, path: 'classroom/t1/submissions/a1', data: entrega, expectation: 'DENY' });
add('familia no crea entregas directamente', { uid: 'tutor', actor: { ...family, familyUserIds: ['tutor'] }, method: 'create', path: 'classroom/t1/submissions/a1', after: entrega, expectation: 'DENY' });

// Configuración.
add('familia lee configuración', { uid: 'tutor', actor: family, path: 'config/auth', data: { forcePasswordChange: true }, expectation: 'ALLOW' });
add('familia no cambia configuración', { uid: 'tutor', actor: family, method: 'update', path: 'config/auth', data: { forcePasswordChange: true }, after: { forcePasswordChange: false }, expectation: 'DENY' });
add('admin cambia configuración', { uid: 'adm', actor: { role: 'admin' }, method: 'update', path: 'config/auth', data: { forcePasswordChange: true }, after: { forcePasswordChange: false }, expectation: 'ALLOW' });

// Mensajes: los tutores agregados por las funciones leen; el resto no.
const message = { sentBy: 'doc', targetUserIds: ['tutor'], targetStudentIds: ['a1'], title: 'Hola', body: 'x' };
add('tutor destinatario lee el mensaje', { uid: 'tutor', actor: family, path: 'communications/m1', data: message, expectation: 'ALLOW' });
add('familia ajena no lee el mensaje', { uid: 'otro', actor: family, path: 'communications/m1', data: message, expectation: 'DENY' });
add('docente con rol en lista elimina su mensaje', { uid: 'doc', actor: { role: ['preceptor'] }, method: 'delete', path: 'communications/m1', data: message, expectation: 'ALLOW' });

(async () => {
  const account = auth.getGlobalDefaultAccount();
  if (!account) throw new Error('Iniciá sesión con firebase login');
  const token = await auth.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  const response = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projectId}:test`, {
    method: 'POST', headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8') }] }, testSuite: { testCases: cases.map(item => item.test) } }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(result));
  if (result.issues?.some(issue => issue.severity === 'ERROR')) throw new Error(JSON.stringify(result.issues));
  const failed = (result.testResults || []).flatMap((test, index) => test.state === 'SUCCESS' ? [] : [{ name: cases[index].name, state: test.state, debug: test.debugMessages }]);
  if (!result.testResults?.length || failed.length) throw new Error(JSON.stringify(failed.length ? failed : result, null, 1));
  console.log(`${result.testResults.length} pruebas de reglas aprobadas.`);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
