# Convenciones de pruebas de Adogtame (ADO-11)

Aplican a los cuatro microservicios y a la librería compartida. Lo que sigue describe lo que el código ya hace.

## Herramientas

- **Ejecutor:** `node:test` con `tsx`, sin dependencias de pruebas adicionales. Comando único en todos los repos: `npm test`, que equivale a `node --import tsx --test test/*.test.ts`.
- **Tipos:** `npm run typecheck` (`tsc --noEmit`) debe quedar limpio. La web usa `npm run lint` y `npm run build`.
- **Entorno:** Node 20, sin Docker y sin credenciales de AWS. Las pruebas no deben tocar la red.
- **CI:** GitHub Actions corre `npm ci`, `typecheck` y `npm test` en cada *push* y *pull request* (`.github/workflows/ci.yml`). Un PR no se une si el CI está en rojo.

## Qué se usa para cada dependencia

| Dependencia real | En las pruebas | Dónde hay ejemplo |
|---|---|---|
| PostgreSQL (Aurora, Drizzle) | **PGlite** en proceso, con las migraciones y el *seed* reales (`createTestDb`) | `adogtame-auth-ms/test/helpers.ts`, `adogtame-dogs-ms/test/helpers.ts` |
| DynamoDB | **Almacén en memoria** con la misma semántica (transacciones, condiciones, índices dispersos, orden por clave), detrás de una interfaz pequeña | `adogtame-requests-ms/test/almacen-memoria.ts` |
| Otros microservicios (llamadas internas) | **Fakes** que implementan el mismo tipo (`VerificadorRequests`, `ListadorDogs`); también se simula la falla para comprobar `DEPENDENCIA_NO_DISPONIBLE` | `adogtame-auth-ms/test/helpers.ts` |
| SNS, SES, S3, IA (Gemini) | Fakes de los adaptadores de `@adogtame/shared` (`/email`, `/storage`, `/ai`) | `adogtame-shared/test/adapters.test.ts` |
| Identidad (autorizador) | `entornoConIdentidad(identidad)` de `@adogtame/shared/testing`; sin argumento simula a un visitante | cualquier prueba de rutas |

Regla: el acceso a datos va detrás de funciones pequeñas para poder probar la lógica con un fake. Lo que un fake no demuestra (consistencia, índices reales, permisos de IAM) se verifica con una prueba de humo.

## Pruebas de humo contra `dev`

Son scripts, no parte de `npm test`: usan AWS real y se corren a mano después de desplegar.

- Se guardan en `scripts/` (por ejemplo `npm run smoke` en Requests).
- Escriben solo elementos con un prefijo aleatorio y los borran al terminar.
- Las pruebas de extremo a extremo por HTTP usan `https://dev.adogtame.vieerr.xyz/api/<servicio>` con la sesión del administrador de `dev`. Nunca se imprimen contraseñas ni *tokens*.
- Nada de esto corre en el CI de los *pull requests*.

## Nombres y estructura

- Archivos `test/<tema>.test.ts` (uno por módulo o flujo: `users.test.ts`, `dogs-create.test.ts`). Utilidades compartidas del repo en `test/helpers.ts`; no llevan `.test.` para que el ejecutor no las tome como pruebas.
- Un `describe` por funcionalidad y un `test` por regla de negocio, con nombre que diga el comportamiento esperado (`"rechaza un teléfono que no empieza con 09"`).
- Cada regla de la sección "Pruebas clave" de la especificación del servicio tiene al menos una prueba.
- Cada prueba arma su propio estado (base nueva o `crear...` fresco) y no depende del orden ni de otras pruebas.
- Se prueban las rutas con `app.request(...)` de Hono, sin levantar un servidor.
- Las comprobaciones de errores verifican `status` y `codigo` (`VALIDACION`, `NO_ENCONTRADO`, `SIN_PERMISO`, ...), no el texto del mensaje.

## Datos de prueba

- **Por servicio:** cada repo crea sus datos en el propio `test/helpers.ts` (usuarios, perros, solicitudes) con identificadores fijos y reconocibles (`00000000-0000-4000-8000-0000000000aa` para el administrador).
- **Catálogos y roles** salen del *seed* real de cada servicio (`src/db/seed.ts`), así las pruebas usan los mismos valores que `dev`.
- Los datos son ficticios: correos `@example.com`, teléfonos `09xxxxxxxx` inventados, ninguna persona real.
- En `dev`, el administrador se crea con `npm run db:seed-admin` en Auth; la credencial vive en un archivo local fuera del repositorio.

## Registro y datos sensibles

Las pruebas que verifican el registro (`crearLogger`) comprueban que no salen contraseñas, *tokens* ni datos personales completos. El único enlace en claro es el de correo en `dev` (`EMAIL_LOG_LINKS=true`), a propósito mientras SES está en *sandbox*.

## Cómo agregar pruebas

1. Escribe `test/<tema>.test.ts` con `node:test` y los helpers del repo.
2. Corre `npm test` y `npm run typecheck`.
3. Haz el *push*: el CI repite ambos pasos con una instalación limpia (`npm ci`).
