// Valida las reglas de Storage de entregas por alumno con Firebase Rules API (no publica nada).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const cli = fs.realpathSync(execFileSync('which', ['firebase'], { encoding: 'utf8' }).trim());
const auth = require(path.resolve(path.dirname(cli), '../auth.js'));
const projectId = process.env.FIREBASE_PROJECT || 'institucion-59d9a';

const cases = [];
function add(name, uid, actor, method, expectation, size = 1000) {
  cases.push({ name, test: {
    expectation,
    request: {
      path: '/b/bucket/o/classroom-submissions/a1/t1/foto.jpg', method,
      auth: uid ? { uid, token: {} } : null,
      ...(method === 'create' ? { resource: { size, contentType: 'image/jpeg', name: 'classroom-submissions/a1/t1/foto.jpg' } } : {}),
    },
    functionMocks: [{ function: 'firestore.get', args: [{ anyValue: {} }], result: { value: { data: { isEnabled: true, familyUserIds: ['tutor'], ...actor } } } }],
  } });
}
add('tutor del alumno sube', 'tutor', { role: 'familia' }, 'create', 'ALLOW');
add('otra familia no sube', 'otro', { role: 'familia' }, 'create', 'DENY');
add('archivo vacío no', 'tutor', { role: 'familia' }, 'create', 'DENY', 0);
add('tutor del alumno lee', 'tutor', { role: 'familia' }, 'get', 'ALLOW');
add('otra familia no lee', 'otro', { role: 'familia' }, 'get', 'DENY');
add('admin lee', 'adm', { role: ['admin'] }, 'get', 'ALLOW');
add('tutor deshabilitado no sube', 'tutor', { role: 'familia', isEnabled: false }, 'create', 'DENY');

(async () => {
  const account = auth.getGlobalDefaultAccount();
  const token = await auth.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  const response = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projectId}:test`, {
    method: 'POST', headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: { files: [{ name: 'storage.rules', content: fs.readFileSync(path.join(root, 'storage.rules'), 'utf8') }] }, testSuite: { testCases: cases.map(item => item.test) } }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(result));
  if (result.issues?.some(issue => issue.severity === 'ERROR')) throw new Error(JSON.stringify(result.issues));
  const failed = (result.testResults || []).flatMap((test, index) => test.state === 'SUCCESS' ? [] : [{ name: cases[index].name, state: test.state, debug: test.debugMessages }]);
  if (!result.testResults?.length || failed.length) throw new Error(JSON.stringify(failed.length ? failed : result, null, 1));
  console.log(`${result.testResults.length} pruebas de reglas de Storage aprobadas.`);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
