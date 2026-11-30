import { auth } from './firebaseConfig';

/**
 * Llama a una Cloud Function `onCall` con la sesión del administrador
 * (POST con `{ data }`, respuesta `{ result }` o `{ error: { message } }`).
 */
export async function callFunction<T>(name: string, data: unknown): Promise<T> {
  await auth.authStateReady();
  if (!auth.currentUser) {
    throw new Error('Ingresá con una cuenta administrativa de Firebase Auth para continuar.');
  }
  const token = await auth.currentUser.getIdToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 70000);
  let response: Response;
  try {
    response = await fetch(`https://us-central1-${auth.app.options.projectId}.cloudfunctions.net/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data }),
      signal: controller.signal,
    });
  } catch {
    throw new Error('No se pudo obtener respuesta de Firebase. Revisá la conexión y actualizá la lista antes de reintentar.');
  } finally {
    clearTimeout(timeout);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message || `No se pudo completar la operación (HTTP ${response.status})`);
  }
  return (payload.result ?? payload.data) as T;
}
