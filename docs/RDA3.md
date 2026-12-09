# RDA 3 — Comercial Elite

Este documento explica el proyecto y señala, criterio por criterio, **dónde está
cada cosa que pide el RDA 3** y **cómo comprobarla**. Todo lo que se afirma aquí
se puede verificar con un comando o abriendo un archivo; donde algo no cumple la
letra del enunciado, se dice y se explica qué falta (ver §5).

---

## 1. Qué es

Un sistema para una zapatería y marroquinería que vende al público y además
fabrica. No es un CRUD de ejemplo: el inventario se maneja por **piezas de
cuero** (cada pieza tiene su área y se corta), por **pares** y por **unidades**,
y el precio puede variar por variante. Esas reglas son el motivo de casi todas
las decisiones técnicas.

Son **tres repositorios**:

| Repositorio | Qué es | Tecnología |
|---|---|---|
| **Backend-RDA2** | Dos APIs REST + la base de datos | Node 20+, Express 5, Sequelize, Oracle 23 Free |
| **frontend-RDA2** | Panel de administración | **Vue 3** + Vite |
| **frontend-e-commerce-RDA2** | Tienda pública | Sitio estático: HTML + Tailwind + módulos ES6 |

Dos APIs y no una, a propósito: la de administración maneja el negocio (compras,
producción, ventas, usuarios) y la de la tienda solo publica el catálogo y
atiende el carrito. Separarlas significa que **la tienda no tiene credenciales
para tocar el negocio**: ni siquiera tiene permiso de lectura sobre las tablas de
los empleados, y la de administración no lo tiene sobre los datos personales de
los clientes. Está verificado en [TABLAS.md](TABLAS.md) con los permisos reales
de la base.

### Las reglas viven en la base

Las reglas que no se pueden confiar al cliente —stock, precios, estados de un
pedido, permisos por usuario— son funciones `produccion.fn_*` y **disparadores
dentro de Oracle**, no condicionales en JavaScript. Dos razones: si mañana entra
otro cliente (un lector de códigos, un script), la regla sigue valiendo; y no
hay dos versiones de la misma regla esperando a desincronizarse.

---

## 2. Cómo verlo funcionando

| Qué | Dónde |
|---|---|
| Panel de administración | `https://macalderonr07.github.io/frontend-RDA2/` |
| Tienda | GitHub Pages del repositorio de la tienda |
| Las dos APIs | Máquina virtual en Azure (`vm-elite`, región `chilecentral`), detrás de Caddy con HTTPS |
| Estado de una API | `GET /api/v1/salud` |

El panel pide usuario y clave. La dirección de la API **no está escrita en el
código**: la inyecta el workflow de publicación desde una variable del
repositorio (`ADMIN_API_URL`), y si no está definida el panel lo dice en pantalla
en vez de fallar en silencio — ver `js/core/api.js`.

---

## 3. Los requisitos del enunciado, uno por uno

### Frontend en Angular, React o **Vue** ✔ (el panel) / ⚠ (la tienda)

**El panel de administración es Vue 3**, con `<script setup>` y componentes de un
archivo (`.vue`), compilado con Vite: **34 pantallas** y **16 componentes**
reutilizables. No queda nada de la versión anterior hecha a mano —
`js/controllers/` tiene **0 archivos** — y cada ruta monta Vue.

Es el panel el que cumple este requisito, y es el que tiene lo que se evalúa
alrededor: sesión, roles, formularios, los procesos del negocio.

**La tienda pública no es Vue**: son 5 páginas HTML con Tailwind y módulos ES6,
sin paso de compilación. Está explicado en §5, porque la letra del enunciado
pide un framework y conviene no esconderlo.

### Consumo de la API con Fetch ✔

`js/core/api.js` es un cliente `fetch` único: agrega el token, aplica un tiempo
límite de 15 s con `AbortController`, y convierte cualquier fallo en un `ErrorApi`
con mensaje en español y los errores por campo (`detalles`) para marcarlos en el
formulario. Ninguna pantalla llama a `fetch` por su cuenta.

### JWT ✔

`src/middlewares/autenticacion.js`. Se firma con **HS256** y dura **8 h**
(`JWT_DURACION`). El payload lleva `sub`, `correo` y **`hc`: una huella de la
clave**. Eso último resuelve un problema real: si alguien cambia su clave —o se
la cambian porque se filtró—, los tokens que ya estaban emitidos dejan de
funcionar al instante, sin necesidad de una lista negra de tokens.

### Roles y permisos ✔

Dos niveles, y el de abajo es el que manda:

1. **En la API**: `exigirPermiso("VENTA_CREAR", ...)` en las rutas.
2. **En la base**: `fn_exigir_permiso` dentro de las funciones de negocio.

El segundo existe porque el primero se puede olvidar en una ruta nueva. Si eso
pasa, la base rechaza la operación igual. Además hay dos roles de base de datos
distintos (`ELITE_PRODUCCION` y `ELITE_ECOMMERCE`), uno por API, con permisos
distintos sobre tablas distintas.

### CORS ✔

`src/middlewares/cors.js` con lista explícita de orígenes. **`"*"` no se acepta**:
`config/env.js` lanza un error y la API **no arranca** si `CLIENT_ORIGIN` lo
contiene. Es mejor no levantar que levantar abierto al mundo.

### Manejo de contraseñas ✔

`scrypt` del módulo `node:crypto`, con **sal por clave** y el costo guardado
dentro del propio hash (`scrypt$N$r$p$sal$hash`), para poder subirlo en el futuro
sin invalidar las claves existentes. Nunca se guardan ni se registran en claro.

Detalle que vale contar: cuando el correo **no** tiene cuenta, el login compara
contra un **hash señuelo** en vez de responder de inmediato. Si no, la respuesta
sería notablemente más rápida para un correo inexistente y se podría averiguar
qué correos están registrados midiendo tiempos.

### Validación y sanitización ✔

`express-validator` en cada recurso (`src/middlewares/validar<Recurso>.js`), y los
mismos patrones los publica `GET /api/v1/meta` para que **el navegador valide con
la misma regla que el servidor** y no haya dos criterios distintos. Lo que llega
mal formado se rechaza con 422 y los errores por campo, antes de tocar la base.

### OWASP Top 10 — más de tres riesgos ✔

Repaso completo en [SEGURIDAD-OWASP.md](SEGURIDAD-OWASP.md): **4 hallazgos
arreglados**, cada uno con una prueba que falla contra el código anterior, y 2
observaciones documentadas con su severidad real.

| Riesgo | Qué se encontró | Qué se hizo |
|---|---|---|
| **A07** Fallos de identificación | El login no tenía tope de intentos | Tope de 5 por IP cada 15 min, con 429 y espera de 1 s antes de responder |
| **A01** Control de acceso | Las tablas de auditoría se podían listar sin permiso específico | `exigirPermiso("AUDITORIA_CONSULTAR")` |
| **A02** Fallos criptográficos | El token del carrito usaba `SYS_GUID()`, que es único pero **predecible** | `randomUUID()` |
| **A05** Mala configuración | Faltaban cabeceras en las respuestas de las APIs | `src/middlewares/cabeceras.js` |

Las cuatro cabeceras y por qué cada una están explicadas en ese archivo. Y hay
una prueba que comprueba que **`X-Frame-Options` y la CSP NO se mandan**: no se
olvidaron, es que protegen páginas HTML y las de este proyecto las sirve GitHub
Pages, no la API. Quedó escrito para que nadie las agregue creyendo que faltan.

### Variables de entorno ✔

`config/env.js` lee **y valida** al arrancar: sin `JWT_SECRETO` no levanta. Hay
`.env.example` en las dos APIs, y el `.env` real nunca se sube (está en
`.gitignore`, y el CI corre `gitleaks` por si acaso). En el panel, la dirección de
la API entra como variable del repositorio en el workflow.

### Registro (logging) ✔

Tres capas:

- **Id de correlación por petición** (`correlation.js`): cada respuesta lleva su
  id y el error del servidor se registra con él, así que un reporte de "me salió
  error" se puede rastrear hasta la línea exacta.
- **Auditoría en la base**: los disparadores escriben quién cambió qué y cuándo.
  Por eso `db.js` fija **siempre** el usuario de la sesión al abrir la
  transacción: las conexiones del pool se reutilizan entre peticiones y no se
  puede asumir.
- **Eventos de seguridad** en `log_evento` (por ejemplo `LOGIN_BLOQUEADO`).

### Análisis estático (ESLint) ✔

`npm run lint` en los tres proyectos, y corre en el CI. En el panel, con
`eslint-plugin-vue`: la regla más útil es la de las directivas, porque un `v-fi`
en vez de `v-if` **no rompe el build, se ignora en silencio**.

Encontró 120 cosas entre los tres (74 panel + 46 backend). La mayoría eran
formato o convenciones propias del proyecto; de las reales, varias eran restos de
la migración a Vue, y dos ya las había marcado CodeQL. Dos que vale contar:

- un "espacio irregular" era un **BOM (U+FEFF)** puesto a propósito al inicio de
  un CSV para que Excel lo abra como UTF-8 y no rompa las tildes. Escrito como
  escape (`﻿`) hace lo mismo y se entiende al leerlo;
- el patrón `let d; ... d = dialogo(...)`: ESLint pide `const` y **tiene razón**,
  porque la clausura que usa `d` se *define* antes pero se *ejecuta* después.

### Pruebas unitarias (Jest o equivalente) ✔

**75 pruebas** con `node:test`, el ejecutor que trae Node: estas son funciones
puras, no hace falta Jest ni un DOM simulado.

| Proyecto | Pruebas | Qué cubren |
|---|---|---|
| Panel | 33 | dígito verificador de la cédula, el producto cartesiano que decide cuántas variantes se crean, formas de venta, equivalencia con la unidad del proveedor, qué opción del menú se marca, validación compartida, orden de una tabla |
| API administración | 24 | hash de claves y señuelo, cédula y tipos del SRI, patrones compartidos, forma de las respuestas, tope de peticiones por IP |
| API tienda | 18 | lectura de características del catálogo, cabeceras de seguridad, paginación |

Escribirlas tumbó **cinco suposiciones mías**, que es justo para lo que sirven.
Las cinco quedaron documentadas *en las pruebas*:

1. `normalizar()` **no** convierte la coma decimal en punto; eso pasa en otra capa.
2. `cargarPatrones()` espera la **fuente** de la regex, no la regex. Mi primera
   versión compilaba un `RegExp(undefined)` que **aceptaba hasta `<script>`**.
3. `textoDe()` pregunta `instanceof Node`, que en Node.js no existe.
4. `identificacionValida()` devuelve `null` cuando la identificación es **válida**
   y el mensaje de error cuando no: se lee al revés de lo que sugiere el nombre.
5. `cabecerasSeguridad` no manda `X-Frame-Options` *a propósito* (ver OWASP).

### Optimización de rendimiento ✔

- **Caché del catálogo en Redis con patrón _outbox_** (`src/cache/`): el cambio se
  escribe en Oracle y en la outbox **en la misma transacción**; el sincronizador
  lo lleva a Redis. Si el proceso cae a mitad, al volver reprocesa: escribir dos
  veces el mismo documento no hace daño. Nunca se pierde un cambio, porque la
  outbox vive en la base. Hay dos scripts para medirlo: `npm run medir-cache` y
  `npm run comparar-cache`.
- **Paginación obligatoria** con techo de 100 (`LIMITE_MAXIMO`): nadie puede pedir
  una tabla entera en una petición.
- **Vite** compila el panel: un paquete por pantalla, no todo el panel en cada
  carga.
- **Índices** en las columnas por las que realmente se busca, creados en las
  migraciones.

### Pruebas en producción ✔

`npm run humo` corre contra la API desplegada, no contra una copia local, y es
la batería que cubre el bloqueo del login, las cabeceras y el contrato del 429.

Después del último despliegue se comprobó además **desde fuera** de la máquina,
sin credenciales: las cuatro cabeceras llegan en las respuestas, `no-store` está
solo donde hay datos (no en `/salud`) y el catálogo de la tienda responde 200.

### Despliegue ⚠ (cumple el fondo, no la letra — ver §5)

Las dos APIs y Oracle corren en una **máquina virtual de Azure** con Caddy
delante (HTTPS, HSTS); los dos frontends se publican en **GitHub Pages** desde su
workflow. El enunciado nombra Render, Vercel o Netlify. Está explicado abajo.

---

## 4. La rúbrica, ítem por ítem

| # | Ítem (10 pts) | Dónde está | Evidencia concreta |
|---|---|---|---|
| 1 | **MVC en el frontend** | `frontend-RDA2/js/vue/` | 34 pantallas `.vue` (vista), 4 composables `*-acciones.js` (controlador), `js/models/` (modelo), 4 módulos de dominio. Explicado archivo por archivo en [MVC-EN-VUE.md](https://github.com/macalderonr07/frontend-RDA2/blob/main/docs/MVC-EN-VUE.md) |
| 2 | **MVC / capas en el backend** | `src/` | Rutas → middlewares → controladores → repositorios → modelos ORM → Oracle. **Solo los repositorios conocen el ORM**: 77 controladores en administración y ninguno importa Sequelize ([ARQUITECTURA.md](ARQUITECTURA.md) §1.2) |
| 3 | **Persistencia / ORM** | Sequelize + Oracle | 31 migraciones `.sql` numeradas e idempotentes, con registro `migracion_aplicada` para no reaplicarlas; 71 tablas; Singleton explícito de la conexión (`config/db.js`) |
| 4 | **API REST** | `src/routes/v1/` | Sustantivos en plural, el verbo expresa la acción, sin estado entre peticiones, respuestas con forma única (`RespuestaFactory`), versionada en `/api/v1`. 129 rutas solo en el módulo de tablas |
| 5 | **JWT** | `middlewares/autenticacion.js` | HS256, 8 h, huella de clave que invalida tokens viejos al cambiar la contraseña |
| 6 | **Roles** | API **y** base | `exigirPermiso(...)` en las rutas y `fn_exigir_permiso` dentro de las funciones de negocio; dos roles de base de datos, uno por API |
| 7 | **OWASP** | [SEGURIDAD-OWASP.md](SEGURIDAD-OWASP.md) | 4 riesgos arreglados con prueba que falla contra el código anterior, 2 observaciones con severidad honesta |
| 8 | **Frontend + consumo de la API** | `js/core/api.js` | Un cliente `fetch` con token, tiempo límite y errores por campo; 34 pantallas consumiéndolo |
| 9 | **Pruebas, depuración y optimización** | `pruebas/`, `scripts/` | 75 unitarias + 670 comprobaciones de navegador + ~1 646 aserciones de flujo + humo y contrato; ESLint; caché con outbox |
| 10 | **Documentación técnica** | `docs/`, READMEs | Este documento, ARQUITECTURA, SEGURIDAD-OWASP, TABLAS, MVC-EN-VUE, despliegue-azure |

### Sobre el MVC del frontend

Vue no "es" MVC, así que el reparto se hizo explícito y está en
[MVC-EN-VUE.md](https://github.com/macalderonr07/frontend-RDA2/blob/main/docs/MVC-EN-VUE.md)
con fragmentos reales:

- **Vista**: el `.vue`. Pinta y recibe eventos; no sabe de HTTP.
- **Controlador**: `*-acciones.js`, composables que orquestan (pedir, validar,
  avisar, redirigir). Son las que llaman al modelo.
- **Modelo**: `js/models/` y `js/core/api.js`. Lo único que habla con la API.
- **Dominio**: `js/vue/{productos,compras,ventas,inventario}.js`, las reglas que
  no dependen de la pantalla (cuántas variantes genera una combinación, cómo se
  calcula una equivalencia). Son las que están cubiertas por pruebas unitarias,
  precisamente porque son puras.

---

## 5. Lo que no cumple la letra del enunciado

Son dos cosas, y las dos están dichas aquí antes de que las encuentre alguien
más. Ninguna afecta a los diez ítems de la rúbrica, pero las dos afectan a una
lectura literal del enunciado.

### 5.1 La tienda pública no usa un framework

El requisito dice que el frontend debe estar hecho en Angular, React o Vue. **El
panel lo está** (Vue 3), y es el frontend donde vive la aplicación: sesión,
roles, formularios, los procesos del negocio. La tienda, en cambio, son 5
páginas estáticas con Tailwind y módulos ES6.

Cuando se hizo así, la razón era razonable: es un catálogo público, se quería que
cargara rápido y que lo indexaran los buscadores sin depender de JavaScript, y no
tiene formularios complejos ni sesión. Hoy, con el panel ya migrado, ese
argumento es más débil: las piezas que harían falta (componentes, el cliente de
la API, las pruebas de navegador) ya existen y se podrían reutilizar.

| Opción | Esfuerzo | Qué implica |
|---|---|---|
| **Dejarlo así y sustentarlo** | Ninguno | El requisito se cumple con el panel, que es la aplicación. La tienda se presenta como lo que es: un sitio estático de catálogo. |
| **Migrar la tienda a Vue 3 + Vite** | Alto | Las 5 páginas y sus 10 módulos, más su propia batería de verificación. Es repetir el trabajo que ya se hizo en el panel, con el patrón ya conocido. |

Mi recomendación: decidirlo según cómo lea el profesor el requisito. Si lo lee
como "la aplicación debe estar hecha en un framework", ya está cumplido. Si lo
lee como "todo lo que se entregue debe estarlo", hay que migrar la tienda, y
conviene saberlo con tiempo porque no es un cambio pequeño.

### 5.2 El despliegue no está en Render, Vercel ni Netlify

**El enunciado los nombra. Este proyecto está en una máquina virtual de Azure
(las APIs y la base) y en GitHub Pages (los dos frontends).**

No es un descuido: Render, Vercel y Netlify **no corren Oracle**. Las tres
ofrecen PostgreSQL o MySQL administrado; ninguna, Oracle 23 Free. Y Oracle no es
un capricho aquí: las reglas del negocio son funciones PL/SQL y disparadores
dentro de la base (§1), con roles y permisos de base de datos. Migrar a Postgres
para cumplir la letra del requisito significaría reescribir esa capa entera y
perder justamente lo que se está evaluando en los ítems 3 y 6.

Lo que sí se puede hacer, si el profesor pide la plataforma textual:

| Opción | Esfuerzo | Qué implica |
|---|---|---|
| **Publicar los dos frontends también en Netlify** | Minutos, y ya está preparado | Cada repositorio tiene su `netlify.toml`: conectar el repositorio y definir una variable (`ADMIN_API_URL` en el panel, `CE_API_URL` en la tienda, y esta última es opcional). Las APIs se quedan en Azure. Cumple la letra para el frontend sin tocar nada del backend. |
| Mover las APIs a Render apuntando a la misma base en Azure | Medio | Posible (Render corre Node), pero la base sigue fuera de Render y se agrega latencia entre el servicio y Oracle. |
| Migrar todo a Postgres | Alto | Reescribir las funciones y disparadores PL/SQL. **No recomendado**: destruye los ítems 3 y 6 de la rúbrica para ganar el de despliegue. |

Mi recomendación es la primera, y conviene decirlo en la sustentación en estos
términos: *el requisito pide demostrar que se sabe desplegar y manejar variables
de entorno en producción; eso está demostrado —con HTTPS, proxy inverso, secretos
fuera del repositorio y pruebas de humo contra el servidor real— en una
plataforma que además soporta la base que el proyecto necesita.*

---

## 6. Cómo verificar todo esto desde cero

```bash
# --- las dos APIs (en Backend-RDA2)
cd api-administracion
npm ci
npm run lint          # análisis estático: sin hallazgos
npm test              # 24 pruebas unitarias
npm run contrato      # la forma de las respuestas no cambió
npm run flujos        # ~1 646 aserciones de flujo (necesita Oracle)
npm run humo          # pruebas contra la API desplegada

cd ../api-tienda
npm ci && npm run lint && npm test    # 18 pruebas unitarias

# --- el panel (en frontend-RDA2)
npm ci
npm run lint          # ESLint + eslint-plugin-vue
npm test              # 33 pruebas unitarias
npm run build         # Vite
npm run verificar     # 670 comprobaciones en Chromium (necesita la API)
npm run verificar:sin-api   # las 16 que no la necesitan (son las del CI)
```

Lo que el CI puede correr sin base de datos lo corre en cada *pull request*:
ESLint, pruebas unitarias, el build, la sintaxis de todos los módulos, CodeQL y
gitleaks. Lo que necesita Oracle se corre a mano, y por eso existen `flujos`,
`contrato` y `humo` como guiones y no como pruebas del CI: simular Oracle
probaría el simulador, no el sistema.

### Qué prueba cada cosa, y por qué son distintas

- **Unitarias** (75): funciones puras, en milisegundos, sin base. Dicen **dónde**
  está roto.
- **De flujo** (~1 646 aserciones): recorren procesos completos contra Oracle de
  verdad —comprar, producir, vender, cobrar, corregir un pedido—. Dicen que el
  sistema **funciona**.
- **De navegador** (670): Chromium real con axe-core. Foco, ARIA, teclado,
  repintado. Se hacen así porque simular el DOM probaría el simulador: un error
  de foco o de orden de pintado solo aparece en un navegador.
- **De contrato**: que la forma de las respuestas no cambie sin que nos demos
  cuenta, porque el panel depende de ella.
- **De humo**: contra el servidor desplegado.

---

## 7. Mapa de las clases 12 a 16

| Clase | Tema | Dónde está en el proyecto |
|---|---|---|
| 12 | Framework de frontend | Vue 3 + Vite en el panel (34 pantallas, 16 componentes); la tienda es estática — ver §5.1 |
| 13 | Consumo de API y manejo de estado | `js/core/api.js` (fetch, token, tiempo límite) y los composables `*-acciones.js` |
| 14 | Seguridad en aplicaciones web | JWT con huella de clave, CORS sin comodín, `scrypt` con señuelo, permisos en dos niveles, OWASP Top 10, tope de peticiones, cabeceras |
| 15 | Pruebas, calidad y despliegue | 75 unitarias, ESLint en los tres proyectos, CI en cada *pull request*, despliegue con HTTPS y secretos fuera del repositorio |
| 16 | Documentación y sustentación | `docs/` completo; este documento es el índice |

---

## 8. Documentos del proyecto

| Documento | Para qué |
|---|---|
| [ARQUITECTURA.md](ARQUITECTURA.md) | Estilos, capas, patrones (Repository, Singleton, Factory) y convenciones |
| [SEGURIDAD-OWASP.md](SEGURIDAD-OWASP.md) | El Top 10 riesgo por riesgo, con lo que se encontró y lo que se arregló |
| [TABLAS.md](TABLAS.md) | Las 71 tablas, qué API lee cada una y por qué 4 no las lee ninguna |
| [despliegue-azure.md](despliegue-azure.md) | Cómo levantar todo en una máquina virtual desde cero |
| [MVC-EN-VUE.md](https://github.com/macalderonr07/frontend-RDA2/blob/main/docs/MVC-EN-VUE.md) | Cómo se reparte el MVC en un proyecto Vue, con código del repositorio (otro repositorio) |
