# Comercial Elite: backend

Backend del e-commerce de insumos para calzado y marroquinería **Comercial
Elite** (Quito). Las reglas de negocio viven en la base Oracle (funciones y
disparadores). Encima hay dos APIs REST en Express:

| Carpeta | Qué es | Puerto |
|---|---|---|
| [`api-tienda/`](api-tienda/) | API pública de la tienda: catálogo con **Redis como principal y Oracle de respaldo** (outbox + sincronizador), carrito, pedidos y clientes web. Usuario de base `app_web` (rol `ELITE_ECOMMERCE`) | 5050 |
| [`api-administracion/`](api-administracion/) | API del sistema de administración: productos, inventario, compras, ventas, cobros, usuarios, roles y reportes. Express + **Sequelize**, JWT y permisos por rol, que la base vuelve a exigir. Usuario de base `app_admin` (rol `ELITE_PRODUCCION`) | 5070 |
| [`base-de-datos/`](base-de-datos/) | Scripts de la base: Oracle (esquema, lógica y su suite de pruebas), la versión PostgreSQL del modelo y `instalar.sh` | — |

Las migraciones de cada API están en su carpeta `db/` (`01`–`31`; la `11` es
de la administración). `instalar.sh` las corre en orden numérico.

> **Para la evaluación del RDA 3:** [`docs/RDA3.md`](docs/RDA3.md) explica el
> proyecto completo y señala, criterio por criterio, dónde está cada cosa y cómo
> comprobarla — incluidos los dos puntos donde **no** cumple la letra del
> enunciado y qué haría falta para cumplirla.

## Requisitos

- Node.js 20 o 22.
- Oracle 23 Free. En desarrollo se usa el contenedor `gvenzl/oracle-free`, con la PDB `FREEPDB1`.
- Redis 7. Es opcional: sin Redis, la tienda lee todo de Oracle.

## Instalar la base desde cero

```bash
docker run -d --name ce_oracle -p 1521:1521 -e ORACLE_RANDOM_PASSWORD=true gvenzl/oracle-free:slim-faststart
docker run -d --name ce_redis  -p 6379:6379 redis:7.4-alpine

# Claves de 8 a 30 caracteres (letra al inicio; letras, números y _). No se guardan en ningún archivo.
CONTENEDOR=ce_oracle CLAVE_PRODUCCION=... CLAVE_ECOMMERCE=... CLAVE_APP_WEB=... CLAVE_APP_ADMIN=... \
  ./base-de-datos/instalar.sh
```

El script corre, como SYSDBA dentro de la PDB:

1. El esquema.
2. La lógica.
3. La suite de pruebas de la base, que se deshace al terminar.
4. Las 31 migraciones.

Se detiene ante cualquier error de SQL, objeto que no compile o prueba
fallida, y nunca muestra las claves. Con Podman: `MOTOR=podman`.

## Levantar las APIs

Cada API tiene su `.env.example`. Se copia a `.env` (nunca se versiona) y se
completa:

```bash
cd api-tienda && npm ci && npm start                  # http://localhost:5050/api/v1
cd api-administracion && npm ci && npm run semilla && npm start   # http://localhost:5070/api/v1
```

`npm run semilla` crea el primer administrador con `ADMIN_CORREO` y `ADMIN_CLAVE`.

## Pruebas

Las dos primeras corren en **las dos APIs** y no necesitan base de datos ni
Redis: son segundos, y las corre el CI en cada *pull request*.

| Comando | Qué prueba | ¿Necesita la base? |
|---|---|---|
| `npm run lint` | Análisis estático con ESLint | No |
| `npm test` | Pruebas unitarias (`node:test`): hash de claves, cédula, patrones compartidos, forma de las respuestas, tope de peticiones, características del catálogo, cabeceras, paginación | No |
| `api-administracion`: `npm run contrato` | Que la forma de las respuestas no cambie sin que nos demos cuenta: el panel depende de ella | Sí |
| `api-administracion`: `npm run flujos` | Procesos completos contra Oracle: comprar, producir, vender, cobrar, corregir un pedido. Es la batería más grande del proyecto | Sí |
| `api-administracion`: `npm run humo` | Contra la API **ya levantada**: autenticación, permisos, productos, inventario, compras en unidad del proveedor, ventas, cobros, reportes, seguridad | Sí |
| `api-tienda`: `npm run humo` | Contra la API levantada: catálogo, caché, carrito por pieza, pedidos | Sí |
| `api-tienda`: `npm run comparar-cache` | Que la caché (memoria + Redis) responda **idéntico** a Oracle | Sí |
| `api-tienda`: `npm run medir-cache` | Rendimiento con 32 clientes simultáneos | Sí |

Cada guion informa su propio total al terminar. Lo que necesita Oracle se corre
a mano a propósito: simular la base probaría el simulador, no el sistema.

## Despliegue

[`despliegue/`](despliegue/) levanta todo en un servidor con Docker:

- Oracle 23 Free (volumen persistente);
- Redis;
- las dos APIs (con su `Dockerfile`, usuario sin privilegios);
- Caddy, con HTTPS automático.

Para la primera instalación y cada actualización se usa `./primera-vez.sh`.
Guía paso a paso para Azure, con el porqué de cada decisión:
**[docs/despliegue-azure.md](docs/despliegue-azure.md)**.

## Integración continua (GitHub Actions)

[`ci.yml`](.github/workflows/ci.yml) tiene tres jobs:

- **calidad:** se ejecuta por API y en Node 20 y 22. Revisa:
  - el lockfile exacto (`npm ci`);
  - el árbol de dependencias;
  - que la versión de Node cumpla `engines`;
  - **ESLint** (`npm run lint`);
  - **las pruebas unitarias** (`npm test`);
  - la sintaxis de todo el código;
  - que Express y `oracledb` carguen.
- **seguridad:** `npm audit` de las dependencias de producción (severidad
  alta o más) y gitleaks sobre todo el historial.
- **contenedores:** construye las dos imágenes (sin root) y valida
  `docker-compose.yml` y el `Caddyfile`.
- **integración:** Oracle y Redis corren como servicios. Instala la base
  desde cero con `instalar.sh`, siembra el administrador, levanta las dos APIs
  y corre los dos humos y la comparación de caché. Las claves se generan al azar
  en cada corrida y se enmascaran en el log.

[`codeql.yml`](.github/workflows/codeql.yml) hace el análisis estático de
seguridad del JavaScript. Dependabot propone las actualizaciones cada semana.

> La alerta moderada de `uuid` que llegaba por Sequelize (GHSA-w5hq-g745-h8pq)
> ya no aparece: `npm audit --omit=dev` informa **0 vulnerabilidades** en las dos
> APIs.

## Frontends

- Administración: <https://github.com/macalderonr07/frontend-RDA2>
- Tienda: <https://github.com/macalderonr07/frontend-e-commerce-RDA2>

Para que un front publicado use la API, la API necesita su dominio en
`CLIENT_ORIGIN` (CORS) y el front necesita la URL de la API. En la tienda es la
variable `CE_API_URL` del repositorio; en la administración, `ADMIN_API_URL`.
