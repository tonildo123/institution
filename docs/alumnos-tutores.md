# Alumnos y tutores

Un alumno no inicia sesión por sí mismo (salvo en secundario, opcional). Lo que le llega al alumno lo ven
todas las cuentas de su familia: sus tutores y, si la tiene, su propia cuenta.

## Modelo de datos

### `alumnos/{studentId}` (nuevo)
```ts
{
  id: string;
  dni: string;                 // 7–8 dígitos, único
  displayName: string;
  level: 'inicial' | 'primario' | 'secundario';
  cursoId: string;             // ids de getCursos(level): sala-4-tm, grado-1-tt, sec-3…
  familyUserIds: string[];     // tutores + la cuenta propia del alumno (si tiene)
  tutorIds: string[];          // solo tutores
  accountUserId: string | null;// cuenta propia del alumno (secundario)
  createdAt, updatedAt: Timestamp;
}
```
Se escribe **solo desde Cloud Functions**.

### `users/{uid}` con rol `familia`
- Cada tutor es un usuario `familia` con **su propio DNI**. Un tutor con varios hijos es un único usuario.
- La cuenta propia de un alumno de secundario también es `familia`, con `studentAccount: true`.
- `studentIds: string[]` — alumnos que puede ver.
- `passwordChanged: false` al crearse con contraseña inicial (ver "Cambio de contraseña").

### Login por DNI
Firebase Auth usa un email interno que la app arma por detrás: `{dni}@familias.imep.invalid`.
El usuario solo escribe DNI y contraseña. El dominio `.invalid` es reservado: nunca se envían correos.

### Cursos
`salas/{level}/cursos/{cursoId}`:
- `studentIds`: alumnos del curso.
- `users`: cuentas que reciben los envíos al curso. Las cuentas familiares se **derivan** de los alumnos
  (`familyMemberIds` guarda cuáles se agregaron así, para poder recalcular sin tocar otras).
- `teacherIds`: sin cambios.

Equivalencia de los Excel: división **A = turno mañana (TM)**, **B = turno tarde (TT)**.
Secundario: `N° Año` → `sec-N`.

## Envíos (mensajes y tareas)
Las funciones de envío guardan, además de `targetUserIds`, `targetStudentIds` (alumnos alcanzados).
Cuando se vincula un tutor nuevo a un alumno, se le agrega a `targetUserIds` de los envíos anteriores de ese
alumno, así ve el historial. La regla de lectura (`participant()`) no cambia.

## Entregas de Aula Kit / Classroom
- `classroom/{taskId}/submissions/{studentId}` — una entrega **por alumno**.
- Puede entregarla cualquier cuenta de su familia; la ven solo esa familia, administración y la docente que
  publicó la tarea. Una familia nunca ve entregas de otros alumnos.
- Archivos: `classroom-submissions/{studentId}/{taskId}/…`.

## Roles (multirol)
- `role` puede ser un texto o una lista de textos. Las reglas y las functions usan `hasRole([...])`, que acepta ambos.
- Roles de personal (admin, equipo directivo, representante legal, preceptor): se eligen en el formulario
  (`createManagedUser` con `roles[]`, `setUserRoles` para editar). Entran con email.
- `familia` no se elige: se agrega al vincular a la persona como tutor por DNI (el personal puede cargar un DNI
  opcional para eso) y se quita cuando se queda sin alumnos. Un docente que además es tutor sigue entrando con email.
- En la app, si la cuenta tiene varios roles, después del login se elige con cuál entrar (`RoleSelectScreen`) y se
  puede cambiar desde el perfil. En la sesión (Redux) `user.role` es el rol activo, `user.roles` todos y
  `user.storedRole` el valor de Firestore. Los permisos reales son la suma de todos los roles.

## Cambio de contraseña en el primer ingreso
- `config/auth.forcePasswordChange` (se cambia desde el panel web).
- Si está activo y el usuario tiene `passwordChanged == false`, la app pide una contraseña nueva antes de entrar.
- Las cuentas creadas con la contraseña inicial (`Pass1234`) y las que reciben una contraseña nueva desde
  administración quedan con `passwordChanged: false`.

## Deshabilitar cuentas
Cualquier cuenta que no sea administrativa (familia, alumno con acceso propio, docente) se puede deshabilitar
sin borrarla desde la lista de usuarios (panel web 🔒/🔓 y app). Usa `adminSetUserEnabled`: desactiva el acceso
en Auth y marca `isEnabled: false`; se revierte igual. Las cuentas administrativas no se bloquean desde ahí.

## Cloud Functions
| Función | Qué hace |
|---|---|
| `createFamily` | Crea alumno + tutores (reutiliza tutores existentes por DNI) + cuenta propia opcional. Todo o nada. |
| `updateStudent` | Nombre, DNI y curso del alumno. Recalcula los cursos afectados. |
| `linkTutor` / `unlinkTutor` | Agrega (creando o reutilizando por DNI) o quita un tutor. |
| `deleteStudent` | Borra el alumno y las cuentas familiares que queden sin alumnos. |
| `updateFamilyAccount` | Nombre y DNI de un tutor (actualiza el email interno de Auth). |

## Scripts
- `scripts/excel-to-families.py` — convierte los Excel a JSON (fuera del repo: contiene DNIs).
- `functions/scripts/import-families.mjs` — carga el JSON. Sin `--apply` solo muestra lo que haría.
- `functions/scripts/delete-family-users.mjs` — borra todas las cuentas `familia`. Sin `--apply` solo lista.
- `functions/scripts/repair-families.mjs` — después de una carga cortada: borra accesos huérfanos y recalcula cursos y cuentas.
