# Bloqueo de capturas de pantalla

Pedido: que la app no permita capturas de pantalla.

## Android — bloqueado por completo

`android/app/src/main/java/com/institucion/MainActivity.kt` activa `FLAG_SECURE` en la ventana.

- Las capturas y las grabaciones de pantalla salen en negro (el sistema avisa "No se puede capturar").
- El contenido se ve en negro en la lista de apps recientes.
- Aplica a toda la app, incluidos los modales de React Native.

## iOS — no se puede bloquear (limitación de Apple)

Apple **no ofrece ninguna API para impedir capturas de pantalla**. El sistema solo avisa *después* de que la captura ya se tomó (`userDidTakeScreenshotNotification`). Ninguna app de la App Store puede bloquearlas de forma confiable; el truco de meter la pantalla dentro de un campo de contraseña (`isSecureTextEntry`) es frágil, depende de detalles internos de iOS y se rompe entre versiones, por eso no se usa.

Lo que sí hace la app (`ios/institucion/AppDelegate.swift`, clase `ScreenProtection`):

| Situación | Comportamiento |
|---|---|
| Captura de pantalla | **Se toma igual** (no se puede impedir). |
| Grabación de pantalla, AirPlay o duplicado de pantalla | El contenido se tapa con la pantalla de inicio mientras dure (`UIScreen.isCaptured`). |
| Vista multitarea / app en segundo plano | El contenido se tapa con la pantalla de inicio. |

### Opcional, si lo piden más adelante
- Mostrar un aviso cuando el usuario hace una captura ("Las capturas de esta app no están permitidas"), usando `userDidTakeScreenshotNotification`.
- Registrar la captura (quién y en qué pantalla) para auditoría.

Ninguna de las dos impide la captura; solo disuaden.
