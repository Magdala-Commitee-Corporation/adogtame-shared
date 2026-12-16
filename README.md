# @adogtame/shared

Librería compartida de Adogtame (TypeScript, ESM). La usan los cuatro microservicios; no es un servicio. Contiene el contrato de errores, la identidad de la petición, el cliente y el manejador de llamadas internas, los eventos, el *outbox*, los adaptadores (correo, almacenamiento, IA), la validación, el registro y los **contratos** (esquemas de zod y tipos) de todas las operaciones internas y los eventos.

## Instalación

```bash
npm install github:Magdala-Commitee-Corporation/adogtame-shared#v0.2.0
```

`dist/` está versionado, así que no hace falta compilar. Cada versión lleva una etiqueta (`v0.x.y`); se actualiza cambiando la etiqueta. Requiere en el servicio: `hono`, `zod` y, si usa Drizzle, `drizzle-orm` (son *peer dependencies*; `zod` y `hono` deben ser **una sola copia**, por eso no se duplican). Para las pruebas locales con otra copia de la librería, instala con `npm install ../adogtame-shared --install-links` (sin enlace simbólico).

## Módulos

| Importación | Contenido |
|---|---|
| `@adogtame/shared` | Errores, identidad y guardas, cookie de sesión, `verificarOrigen`, `crearApp`, validación, registro, `parsear`/`parsearCampos` y todos los contratos. |
| `@adogtame/shared/contracts` | Solo los contratos (zod): operaciones internas, eventos, identidad. |
| `@adogtame/shared/internal` | `crearClienteInterno`, `crearManejadorInterno`. |
| `@adogtame/shared/events` | `crearPublicadorSns`, `crearConsumidorEventos` (SNS directo y SQS). |
| `@adogtame/shared/idempotencia-dynamo` | `crearIdempotenciaDynamo`: `EVENT#<id>` con TTL en una tabla de DynamoDB. |
| `@adogtame/shared/sst` | `suscribirFuncionASns`: función suscrita a temas SNS con filtro, reintentos y DLQ (para `sst.config.ts`). |
| `@adogtame/shared/outbox` | Outbox con Drizzle (Auth, Dogs). |
| `@adogtame/shared/outbox-dynamo` | Outbox con DynamoDB (Requests). |
| `@adogtame/shared/email` | Adaptador SES y plantillas. |
| `@adogtame/shared/storage` | Adaptador S3 y validación de imágenes. |
| `@adogtame/shared/ai` | Tipos del Servicio de IA (solo la interfaz). |
| `@adogtame/shared/testing` | `entornoConIdentidad` para pruebas. |

## Contrato de errores

Todo error responde `{ codigo, mensaje, detalles? }` con un mensaje en español.

| Estado | Código | Función |
|---|---|---|
| 400 | `VALIDACION` | `validacion(mensaje?, detalles?)` |
| 401 | `NO_AUTENTICADO` | `noAutenticado(mensaje?)` |
| 403 | `SIN_PERMISO` | `sinPermiso(mensaje?)` |
| 404 | `NO_ENCONTRADO` | `noEncontrado(mensaje?)` |
| 409 | `CONFLICTO` (o un código de negocio) | `conflicto(mensaje, codigo = "CONFLICTO")` |
| 429 | `LIMITE_EXCEDIDO` | `limiteExcedido()` |
| 502/503/504 | `DEPENDENCIA_NO_DISPONIBLE` | `dependenciaNoDisponible(estado = 503)` |
| 500 | `ERROR_INTERNO` | `errorInterno()` |

```ts
import { ApiError, conflicto, noEncontrado, parsear } from "@adogtame/shared";

throw noEncontrado();                                  // 404
throw conflicto("La solicitud ya fue resuelta.");      // 409 CONFLICTO
throw conflicto("El correo ya pertenece a una cuenta.", "CORREO_EN_USO"); // 409 con código de negocio
const datos = parsear(esquema, await c.req.json());    // 400 VALIDACION con detalles por campo
```

Otros ayudantes: `esViolacionUnica(error)` (PostgreSQL 23505, también a través de Drizzle y la Data API), `esBaseNoDisponible(error)` (Aurora reanudándose; el manejador lo convierte en 503), `estadoDeCodigo(codigo)`.

## Crear la app de Hono

`crearApp(servicio)` devuelve un `Hono` con el middleware `identidad()` en todas las rutas, `onError` (contrato de errores: `ApiError`, `ZodError`, base no disponible, error interno sin detalles) y `notFound` (404 con el contrato).

```ts
import { type EntornoIdentidad, crearApp } from "@adogtame/shared";
import { handle } from "hono/aws-lambda";

type Env = { Variables: EntornoIdentidad["Variables"] & { db: Db } };
const app = crearApp<Env>("dogs");
app.get("/health", (c) => c.json({ status: "ok" }));
export const handler = handle(app);
```

Si prefieres tu propio `Hono`, usa `app.use("*", identidad())`, `app.onError(manejarErrores("dogs"))` y `app.notFound(rutaNoEncontrada)`.

## Pasos para un servicio

### 1. Conectar el autorizador (en `sst.config.ts`)

`Auth` despliega el autorizador de sesión y publica su ARN en SSM `/adogtame/<stage>/auth/authorizer-arn` (despliega `adogtame-auth-ms` antes). El autorizador **siempre autoriza** (HTTP API, payload 2.0, respuesta simple, sin caché) y entrega la identidad; para un visitante o una sesión inválida entrega cadenas vacías, de modo que las rutas públicas siguen funcionando y cada ruta decide con las guardas. No usa fuente de identidad (`identitySources: []`): API Gateway lo ejecuta en cada petición, con o sin *cookie*. Verificado en `dev`.

```ts
const authorizerArn = aws.ssm.getParameterOutput({
  name: `/adogtame/${$app.stage}/auth/authorizer-arn`,
}).value;

const session = api.addAuthorizer({
  name: "Session",
  lambda: { function: authorizerArn, identitySources: [], ttl: "0 seconds", payload: "2.0", response: "simple" },
});

// Todas las rutas de la API llevan el autorizador (aquí, la ruta por defecto con Hono).
api.route("$default", { handler: "src/handlers/api.handler", timeout: "30 seconds" /* ... */ }, { auth: { lambda: session.id } });
```

Si defines rutas sueltas en vez de `$default`, pasa `{ auth: { lambda: session.id } }` en **cada** `api.route(...)`. SST crea el permiso para que API Gateway invoque la función de `Auth`.

### 2. Leer la identidad

La identidad solo viene de `event.requestContext.authorizer.lambda`; nunca de cabeceras ni del cuerpo.

```ts
import { crearApp, exigirIdentidad, requiereAdoptante, requiereRol, requiereSesion, esAdoptante } from "@adogtame/shared";

const app = crearApp("dogs");

app.get("/dogs", (c) => {
  const ident = c.var.identidad;          // Identidad | null (null = visitante)
  return c.json({ visitante: ident === null });
});
app.post("/dogs", requiereAdoptante(), async (c) => {   // 401 sin sesión, 403 SIN_PERMISO si es REFUGIO
  const { idUsuario } = exigirIdentidad(c);
  /* ... */
});
app.get("/mine", requiereSesion(), (c) => c.json({ yo: c.var.identidad }));
app.delete("/catalogs/breeds/:id", requiereRol("ADMINISTRADOR"), (c) => c.body(null, 204));
```

Forma exacta de `c.var.identidad` (tipo `Identidad`):

```ts
{
  idUsuario: string;                                   // UUID
  rol: "MIEMBRO" | "RESCATISTA" | "REFUGIO" | "ADMINISTRADOR";
  idPersona: string | null;                            // MIEMBRO, RESCATISTA, ADMINISTRADOR
  idRefugio: string | null;                            // REFUGIO
}
```

`c.var.requestId` trae el identificador de la petición (cabecera `x-request-id` o el de API Gateway). Guardas: `requiereSesion()` (401 `NO_AUTENTICADO`), `requiereRol(...roles)` (401 sin sesión, 403 `SIN_PERMISO` con otro rol), `requiereAdoptante()` (MIEMBRO, RESCATISTA o ADMINISTRADOR) y la función `esAdoptante(identidad)`. **Cookie de sesión** (`cookieDeSesion`, `cookieCerrada`, `leerTokenDeCookies`, `COOKIE_SESION`): `adog_sesion; HttpOnly; Secure; SameSite=Strict; Path=/`. Con `Strict` el navegador no envía la cookie en la primera navegación que llega desde otro sitio (por ejemplo, al abrir el enlace de un correo): la web se abre sin sesión y el usuario la ve al navegar dentro del sitio. Los flujos de correo van con *token*, así que no les afecta.

**CSRF** (`verificarOrigen`, que `crearApp` ya aplica a todas las rutas; `crearApp(servicio, logger, { origenes: false })` lo desactiva): en `POST`, `PUT`, `PATCH` y `DELETE` (todo menos `GET`, `HEAD` y `OPTIONS`):
- con `Origin`, debe ser uno de `https://dev.adogtame.vieerr.xyz`, `https://adogtame.vieerr.xyz` o `http://localhost:5173`; si no, 403 `SIN_PERMISO`;
- sin `Origin`, pasa solo si la petición **no trae la cookie de sesión** (un navegador siempre envía `Origin` en estas peticiones; quien trae cookie y no `Origin` no es la web). Las llamadas sin cookie (`curl`, inicio de sesión, registro) siguen funcionando porque no hay sesión que abusar. Un cliente que no es navegador y quiere usar la cookie debe enviar `Origin` con un valor permitido.

En el contexto del autorizador todo son cadenas (`idUsuario`, `rol`, `idPersona`, `idRefugio`, vacías para un visitante); `identidadDeContexto` y `contextoDeIdentidad` convierten en ambos sentidos. Ante un contexto sin rol válido, la petición se trata como visitante.

**Pruebas:** simula al autorizador con `app.request(ruta, init, entornoConIdentidad(identidad))`; sin identidad (o `null`) simula un visitante.

```ts
import { entornoConIdentidad } from "@adogtame/shared/testing";
const res = await app.request("/mine", {}, entornoConIdentidad({ idUsuario, rol: "MIEMBRO", idPersona, idRefugio: null }));
```

### 3. Exponer operaciones internas

Cada servicio con operaciones internas despliega una función `Internal` (sin API Gateway) con el manejador. Las operaciones y sus esquemas están en `contratos.<servicio>`; `crearManejadorInterno` valida `caller`, valida `args` con el contrato (los defaults de zod se aplican) y convierte `ApiError` en `{ ok: false, error }`. Los errores no previstos responden `ERROR_INTERNO` sin detalles.

```ts
// src/handlers/internal.ts
import { crearManejadorInterno } from "@adogtame/shared/internal";
import { noEncontrado } from "@adogtame/shared";

export const handler = crearManejadorInterno("dogs", {
  consultarPerros: async ({ ids }, { caller, requestId }) => ({ perros: await buscarPerros(ids) }),
  candidatos: async (args) => ({ perros: [] }),
  marcarAdoptado: async ({ idPerro }) => ({ idPerro, estado: "adoptado", cambio: true }),
  listarPerrosDePublicador: async ({ idPublicador }) => ({ perros: [] }),
});
```

TypeScript exige implementar **todas** las operaciones del servicio y comprueba el tipo del resultado. En `sst.config.ts`:

```ts
const internal = new sst.aws.Function("Internal", { handler: "src/handlers/internal.handler", timeout: "30 seconds" /* , vínculos y permisos de la base */ });
new aws.ssm.Parameter("InternalFunctionName", { name: `/adogtame/${$app.stage}/dogs/internal-fn`, type: "String", value: internal.name });
new aws.ssm.Parameter("InternalFunctionArn", { name: `/adogtame/${$app.stage}/dogs/internal-fn-arn`, type: "String", value: internal.arn });
```

Protocolo: petición `{ op, args, caller, requestId }`; respuesta `{ ok: true, data } | { ok: false, error: { codigo, mensaje, detalles? } }`. `caller` debe ser `auth`, `dogs`, `requests`, `recommendation` o `authorizer`; otro valor da `SIN_PERMISO`.

| Servicio | Operaciones (`contratos.<servicio>`) |
|---|---|
| `auth` | `validarSesion`, `obtenerPublicadores`, `obtenerContactoSolicitante`, `existeCuentaConCorreo`, `crearCuentaRefugio` |
| `dogs` | `consultarPerros`, `candidatos`, `marcarAdoptado`, `listarPerrosDePublicador` |
| `requests` | `rechazarPendientesDelPerro`, `existeSolicitudRefugioPendiente` |
| `recommendation` | ninguna |

Cada una tiene `{ lectura, args, resultado }` (esquemas de zod). Los lotes aceptan hasta 100 ids (`MAX_LOTE`); los ids desconocidos o eliminados no aparecen en la respuesta.

### 4. Llamar a otro servicio

El cliente invoca la función Lambda de forma síncrona, con tiempo límite de 25 s, propaga `requestId` y reintenta **una vez** solo las operaciones con `lectura: true`. Si el destino falla o no responde lanza `DEPENDENCIA_NO_DISPONIBLE` (502, o 504 al agotar el tiempo); si responde con error de negocio lanza un `ApiError` con ese código (por ejemplo 404 `NO_ENCONTRADO`).

En `sst.config.ts` del **llamante** (el servicio llamado debe estar desplegado antes):

```ts
const authFn = aws.ssm.getParameterOutput({ name: `/adogtame/${$app.stage}/auth/internal-fn` }).value;
const authFnArn = aws.ssm.getParameterOutput({ name: `/adogtame/${$app.stage}/auth/internal-fn-arn` }).value;

api.route("$default", {
  handler: "src/handlers/api.handler",
  environment: { INTERNAL_FN_AUTH: authFn },          // INTERNAL_FN_<SERVICIO> en mayúsculas
  permissions: [{ actions: ["lambda:InvokeFunction"], resources: [authFnArn] }],
}, { auth: { lambda: session.id } });
```

En el código (el `Internal` de otro servicio que también llama usa el mismo entorno y permiso):

```ts
import { crearClienteInterno } from "@adogtame/shared/internal";

const auth = crearClienteInterno("auth", { llamante: "dogs" });
const { publicadores } = await auth.llamar("obtenerPublicadores", { ids, conContacto: false }, { requestId: c.var.requestId });
```

Los argumentos y el resultado están tipados con el contrato. Máximo dos saltos por petición y una consulta interna no vuelve a llamar al invocante.

### 5. Publicar un evento

Se publica siempre por el *outbox*: el evento se guarda en la **misma transacción** que el cambio y se envía a SNS después de responder. No hay tarea programada; lo que no salió lo reenvía la siguiente petición (hasta 10 por invocación). El cuerpo del mensaje es `{ idEvento, tipo, fecha, datos }` y el atributo de mensaje `tipo` sirve para el filtro de las colas.

**PostgreSQL (Auth, Dogs).** Declara la tabla en tu esquema de Drizzle con estas columnas (nombres de propiedad exactos) y genera la migración:

```ts
import { jsonb, pgTable, timestamp, uuid, varchar, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const outbox = pgTable("outbox", {
  idEvento: uuid("id_evento").primaryKey().defaultRandom(),
  tipo: varchar("tipo", { length: 50 }).notNull(),
  datos: jsonb("datos").notNull(),
  fechaCambio: timestamp("fecha_cambio", { withTimezone: true }).notNull().defaultNow(),
  fechaEnvio: timestamp("fecha_envio", { withTimezone: true }),
}, (t) => [index("outbox_pendientes_idx").on(t.fechaCambio).where(sql`${t.fechaEnvio} IS NULL`)]);
```

```ts
import { crearOutboxDrizzle } from "@adogtame/shared/outbox";
import { crearPublicadorSns } from "@adogtame/shared/events";

const { encolar, publicarPendientes } = crearOutboxDrizzle(outbox, { servicio: "dogs" });
const publicar = crearPublicadorSns(process.env.DOGS_EVENTS_TOPIC_ARN!);   // SSM /adogtame/<stage>/topics/dogs-events-arn

await db.transaction(async (tx) => {
  await tx.update(perro).set({ estado: "adoptado" }).where(eq(perro.idPerro, id));
  await encolar(tx, "PerroAdoptado", { idPerro: id, motivo: "marcado por el publicador" });
});
// Al final de cada petición que usó la base (middleware):
await publicarPendientes(db, publicar).catch((e) => console.error(String(e)));
```

El `ARN` del tema se lee de SSM en `sst.config.ts`, junto con el permiso `sns:Publish` (ver `adogtame-auth-ms/sst.config.ts`).

**DynamoDB (Requests).** `elemento(tipo, datos)` devuelve el `Put` del evento para añadirlo a los `TransactItems` del cambio; la tabla necesita el índice global `Pendientes` (hash `pendiente` string, range `fecha` string).

```ts
import { accesoDynamoDocumentClient, crearOutboxDynamo } from "@adogtame/shared/outbox-dynamo";

const outbox = crearOutboxDynamo(accesoDynamoDocumentClient(docClient), tabla, { servicio: "requests" });
await docClient.send(new TransactWriteCommand({ TransactItems: [cambio1, cambio2, outbox.elemento("AdopcionAceptada", { idSolicitud, idPerro })] }));
await outbox.publicarPendientes(publicar);   // tras responder la petición
```

### 6. Consumir eventos

Cada servicio tiene **una Lambda suscrita directamente a los temas SNS** de los publicadores, con filtro por `tipo`; no hay colas intermedias ni *event source mappings* (sin sondeo, sin costo en reposo). Lambda reintenta la invocación asíncrona 2 veces y, agotados, deja el evento en una cola SQS de fallos (DLQ sin consumidor, gratis). En `sst.config.ts`:

```ts
const { suscribirFuncionASns } = await import("@adogtame/shared/sst");
suscribirFuncionASns({
  sst, aws,   // los globales de sst.config.ts
  nombre: "Events",
  funcion: { handler: "src/handlers/events.handler", timeout: "60 seconds", environment: { /* ... */ }, permissions: [/* ... */] },
  suscripciones: [{ nombre: "Requests", topicArn: topicArn("requests"), tipos: ["RescatistaAprobado"] }],
});
```

`crearConsumidorEventos` devuelve el manejador de esa Lambda y acepta tanto SNS (`Records[].Sns`) como SQS (`crearConsumidorSqs` es el nombre anterior):

```ts
import { crearConsumidorEventos } from "@adogtame/shared/events";

export const handler = crearConsumidorEventos({
  servicio: "dogs",
  idempotencia: {                        // opcional: guarda los idEvento ya procesados
    yaProcesado: async (idEvento) => /* SELECT */ false,
    marcarProcesado: async (idEvento) => { /* INSERT ... ON CONFLICT DO NOTHING */ },
  },
  orden: {                               // opcional: última fecha aplicada por entidad
    ultimaFecha: async (clave) => /* string ISO | undefined */ undefined,
    guardarFecha: async (clave, fecha) => { /* UPSERT */ },
  },
  manejadores: {
    AdopcionAceptada: async (evento) => { await marcarAdoptado(evento.datos.idPerro); },   // `datos` tipado
    CuentaEliminada: { entidad: (e) => e.datos.idUsuario, aplicar: async (e) => { /* ... */ } },
  },
});
```

Qué hace por cada registro: lee el evento (con o sin envoltorio de SNS), lo valida con su esquema (un evento inválido se descarta con error en el registro), omite los tipos sin manejador, omite el `idEvento` ya procesado, y si el manejador declara `entidad` omite el evento **más antiguo** que el último aplicado a esa entidad (los eventos pueden llegar desordenados). Dentro de un lote ordena por `fecha`. Si un manejador lanza: con SNS el resto del lote se procesa y se lanza el error (Lambda reintenta y, agotados los intentos, va a la DLQ); con SQS solo ese registro vuelve a la cola (`batchItemFailures`). Los manejadores deben ser idempotentes de todos modos (la clave de negocio está en el catálogo: id de la solicitud, del usuario...). `timeout` de la función: 60 s.

#### Eventos (`datos` por tipo)

| Evento | Publica | `datos` |
|---|---|---|
| `CuentaEliminada` / `CuentaRestaurada` | Auth | `{ idUsuario, fechaCambio }` |
| `RescatistaAprobado` | Requests | `{ idSolicitud, idUsuario }` |
| `AdopcionAceptada` | Requests | `{ idSolicitud, idPerro }` |
| `PerroAdoptado` / `PerroEliminado` | Dogs | `{ idPerro, motivo }` |
| `CorreoSolicitado` | Auth, Requests | `{ plantilla, para, datos }` |

Esquemas: `eventosSchemas.<Tipo>`; tipos: `EventoDe<"Tipo">`, `DatosDe<"Tipo">`, `Evento`.

## Correo (SES)

```ts
import { construirEnlace, crearCorreoSes } from "@adogtame/shared/email";

const correo = crearCorreoSes({
  remitente: process.env.EMAIL_SENDER!,                       // SSM /adogtame/<stage>/email/sender
  registrarEnlaces: process.env.EMAIL_LOG_LINKS === "true",   // solo en dev
});
await correo.enviar({
  plantilla: "confirmarCorreo",
  para: "ana@example.com",
  datos: { nombre: "Ana", enlace: construirEnlace("https://dev.adogtame.vieerr.xyz", "confirmarCorreo", token) },
});
```

Plantillas (en español, asunto + HTML + texto, con las variables escapadas):

| Plantilla | Variables | Ruta del enlace |
|---|---|---|
| `confirmarCorreo` | `nombre?`, `enlace` | `/confirmar-correo` |
| `restablecerContrasena` | `nombre?`, `enlace` | `/restablecer-contrasena` |
| `definirContrasena` | `nombre?`, `enlace` | `/definir-contrasena` |
| `confirmarCambioCorreo` | `nombre?`, `enlace` | `/confirmar-cambio-correo` |
| `verificacionAprobada` | `nombre?`, `tipo` (`rescatista` o `refugio`) | sin enlace |
| `verificacionRechazada` | `nombre?`, `tipo`, `motivo?` | sin enlace |

`renderizarCorreo(plantilla, datos)` devuelve `{ asunto, html, texto }` sin enviar. Con `registrarEnlaces` el enlace se escribe en el registro (correo enmascarado) y un rechazo de SES por el *sandbox* (`MessageRejected`) no hace fallar el consumidor. El `EMAIL_LOG_LINKS=true` va solo en `dev`. El SES está en *sandbox*: solo entrega a direcciones verificadas. Identidad y remitente los crea `adogtame-infra`; la función necesita `ses:SendEmail` sobre `/adogtame/<stage>/email/identity-arn`. El envío sale de la cola del propio servicio con el evento `CorreoSolicitado`.

## Almacenamiento (S3)

```ts
import { crearAlmacenamientoS3 } from "@adogtame/shared/storage";

const fotos = crearAlmacenamientoS3({ bucket: process.env.PHOTOS_BUCKET!, dominio: "dev.adogtame.vieerr.xyz" });
const { clave } = await fotos.subirTemporal(bytes);              // tmp/<uuid>.<jpg|png|webp>
const final = await fotos.promover(clave, `perros/${idPerro}`);  // perros/<id>/<uuid>.<ext>; borra la temporal
fotos.urlPublica(final);                                         // https://dev.adogtame.vieerr.xyz/fotos/perros/...
```

`subirTemporal` valida con `validarImagen`: máximo 2 MB, tipo real por los primeros bytes (JPEG, PNG o WebP; nunca por la extensión ni el `Content-Type`), estructura mínima, y **quita los metadatos** (EXIF, XMP, comentarios, bloques de texto). El nombre lo genera la librería. `promover` solo acepta claves `tmp/<uuid>.<ext>` y un prefijo seguro. Otros: `eliminar(clave)`, `detectarImagen(bytes)`, `esClaveTemporal(clave)`, `MAX_BYTES_IMAGEN`. Errores de archivo: `VALIDACION` (400). El bucket sale de SSM `/adogtame/<stage>/photos-bucket-name`; la función necesita `s3:PutObject`, `s3:GetObject` y `s3:DeleteObject` sobre el bucket (`GetObject` lo exige `CopyObject`). `tmp/` expira en 1 día por regla del bucket.

## IA

`@adogtame/shared/ai` exporta solo los tipos: `ServicioIA` (`recomendar(solicitud, { timeoutMs })`), `SolicitudIA`, `RespuestaIA`. La implementación con Gemini por REST es de `Recommendation`.

## Validación, registro y utilidades

- Validación: `telefonoSchema` / `esTelefonoValido` (`^09\d{8}$`), `correoSchema`, `textoSchema(max)`, `textoOpcionalSchema(max)`, `textoSeguroSchema(max)` (sanitiza), `sanitizarTexto`, `edadEnAnios`, `esMayorDeEdad`, `fechaNacimientoAdultaSchema`, `parsear(esquema, valor)`.
- Registro: `crearLogger("servicio")` escribe una línea JSON por entrada (`debug`, `info`, `warn`, `error`, `con({ requestId })`). Oculta por nombre de campo contraseñas, tokens, cookies, hashes y claves, y enmascara correos y teléfonos (`a***@example.com`, `******67`). Nivel con `LOG_LEVEL`.

```ts
const log = crearLogger("dogs").con({ requestId: c.var.requestId });
log.info("perro publicado", { idPerro, correo });   // el correo sale enmascarado
```

## Desarrollo de la librería

```bash
npm install
npm test         # node:test + PGlite
npm run build    # genera dist/ (se versiona)
```

Para publicar una versión: `npm run build`, commit con `dist/`, etiqueta `vX.Y.Z` y `git push --tags`. Commits en español, convencionales.

## Cambios de la v0.2.x

- Cookie `SameSite=Strict`, `verificarOrigen` nuevo (ver arriba) y aplicado por `crearApp`.
- `crearConsumidorEventos` acepta SNS directo; `suscribirFuncionASns` para `sst.config.ts`; `crearIdempotenciaDynamo`.
- `parsearCampos` / `detallesDeCampos` (claves desconocidas con su propio nombre) y `conErroresComoDependencia` (envoltorio del cliente interno), antes locales en Auth y Requests.
- Contratos: `PerroCandidato.descripcion` (opcional) y `PerroTarjeta` (resumen con `fechaNacimiento`, `tamano` y `sexo`) como resultado de `listarPerrosDePublicador`.
- v0.2.1 y v0.2.2: `suscribirFuncionASns` recibe `sst` y `aws` como argumento y suscribe la función por su ARN.
- v0.2.3: `conErroresComoDependencia` con `errores: "todos"` responde siempre 503 (o `estado`) con el mensaje dado.

## CI y pruebas

- Convenciones de pruebas de todos los repos: [`TESTING.md`](TESTING.md).
- **CI** (`.github/workflows/ci.yml`): en cada *push* y *pull request* corre `npm ci`, `typecheck`, `npm test` y comprueba que `dist/` esté al día (`npm run build` y `git diff --exit-code -- dist`). Si falla ese paso, ejecuta `npm run build` y sube `dist/`. Esta librería no se despliega.
