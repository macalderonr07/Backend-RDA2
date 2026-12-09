# Revisión OWASP Top 10 (2021)

Revisión de las dos APIs (`api-administracion`, `api-tienda`), la base y el
panel, categoría por categoría. Dice qué se revisó, con qué se comprobó y qué
se cambió. Lo que ya estaba bien también está anotado: en seguridad, saber qué
**no** hay que tocar vale tanto como la lista de arreglos.

Se encontraron **cuatro huecos**. Los cuatro están corregidos y con pruebas que
fallan si vuelven.

| | Hallazgo | Estado |
|---|---|---|
| A01 | El token del carrito lo generaba `SYS_GUID()`: único, pero predecible | Corregido |
| A05 | Las APIs no mandaban cabeceras de seguridad por sí mismas (el proxy ponía dos) | Corregido |
| A05 | Las 121 rutas de `/tablas` no tenían tope de ritmo — lo encontró CodeQL | Corregido |
| A07 | El cambio de clave tenía tope de intentos; el **ingreso** no tenía ninguno | Corregido |

Y una que no es hallazgo: `npm audit` da **cero vulnerabilidades conocidas** en
los tres paquetes, así que los PRs de dependabot abiertos son mantenimiento, no
riesgo (A06).

---

## A01 · Control de acceso roto

**Lo que ya estaba bien: doble barrera.** Cada endpoint exige su permiso
(`exigirPermiso`) y, además, cada función de negocio de la base lo vuelve a
exigir (`fn_exigir_permiso`). Si un endpoint se olvidara de pedirlo, la
operación falla igual en la base. Y el usuario se recarga de la base en cada
petición, no se confía en lo que diga el token: desactivar a alguien o quitarle
un rol surte efecto en la siguiente petición, sin esperar a que venza su sesión.

**El hueco.** En la tienda, el carrito se identifica con un token en la URL
(`/carritos/:token`). No hay sesión detrás: **el token es el permiso**. Con él
se puede leer el carrito, los datos con que el cliente se identificó (nombre,
correo, teléfono), el pedido que salga de ahí, y también modificarlo o borrarlo.

Ese token lo generaba el `DEFAULT` de la columna:

```sql
car_token VARCHAR2(36 CHAR) DEFAULT LOWER(REGEXP_REPLACE(RAWTOHEX(SYS_GUID()), ...))
```

Oracle solo promete que `SYS_GUID()` es **único**, nunca que sea impredecible:
es identificador de host + proceso + un contador. Dos llamadas seguidas se
parecen, así que con un token a la vista se pueden tantear los vecinos. Dicho
sin rodeos: se podían leer los datos personales de otros clientes.

**Lo que se hizo.** El token ahora lo genera la API con `randomUUID()`: 122 bits
de un generador criptográfico. El formato sigue siendo UUID v4 —el mismo que ya
validaba la ruta, y cabe igual en `VARCHAR2(36)`— así que no cambió nada más. El
`DEFAULT` de la tabla se deja para quien inserte directo en la base.

Dos pruebas que **fallan con el código viejo**, que es la única forma de saber
que esto no vuelve:

- el token es un UUID v4 de verdad (nibble de versión `4` y variante `10xx`): un
  hex de `SYS_GUID` no los cumple;
- dos carritos seguidos no comparten prefijo. Dos UUID al azar comparten cinco
  caracteres una vez entre un millón; dos `SYS_GUID` seguidos comparten casi
  todo.

## A02 · Fallos criptográficos

**Nada que cambiar, y vale explicar por qué.** Las claves se guardan con
**scrypt** (`node:crypto`, sin dependencias nuevas) con los parámetros que
recomienda OWASP para uso interactivo (N=16384, r=8, p=1), sal de 16 bytes por
clave y comparación con `timingSafeEqual`. El hash se guarda
autodescriptivo —`scrypt$N$r$p$sal$hash`— para poder subir el costo más adelante
sin invalidar los hashes viejos.

`JWT_SECRETO` se exige al arrancar y se rechaza si tiene menos de 32 caracteres:
mejor que la API no levante que quedarse con una firma débil sin que nadie se
entere.

## A03 · Inyección

**Nada que cambiar.** Todo valor va por *bind* (`:q`, `:c`); no hay una sola
concatenación de datos en SQL. Lo único interpolado en las consultas es el
nombre del esquema (`${ESQUEMA}`), que Oracle no permite pasar como bind: viene
del `.env` del servidor —no de nadie de fuera— y aun así se valida con
`/^[A-Za-z][A-Za-z0-9_]{0,127}$/` antes de usarse.

En el panel: no se arma HTML con datos (nada de `innerHTML` con contenido del
usuario), se construyen nodos. Los componentes Vue interpolan con `{{ }}`, que
escapa.

## A04 · Diseño inseguro

**Lo que ya estaba bien.** Las reglas del negocio viven en la base, no en el
cliente ni en la API: estados que solo avanzan en un sentido, stock que no queda
negativo, una banda que no se vende dos veces, el permiso exigido otra vez en
cada función. Un cliente malicioso no puede inventarse un precio ni saltarse un
estado, porque no es quien los decide.

**Una corrección a este informe.** Una versión anterior decía que a
`cotizacion_linea` le faltaba el disparador que impide editar una cotización ya
confirmada, y que la defensa estaba solo en la API. **Era falso.** El disparador
existe desde la migración 25, se llama `tr_cotizacion_linea_editable`, está
`ENABLED` en producción y da el mismo mensaje que devuelve la API:

```sql
-- Una cotizacion confirmada ya es un pedido: sus lineas no se tocan.
CREATE OR REPLACE TRIGGER tr_cotizacion_linea_editable
BEFORE INSERT OR UPDATE OR DELETE ON cotizacion_linea
```

Incluso maneja el caso difícil: al borrar una cotización pendiente sus líneas se
van en cascada y la tabla padre está mutando (ORA-04091), así que ahí no hay
nada que proteger y la excepción se ignora a propósito.

Así que la defensa es doble, como en el resto del sistema: la API valida con
`SELECT ... FOR UPDATE` y devuelve 409 —el bloqueo de fila evita además la
carrera de dos ediciones a la vez— y la base lo impide igual si alguien escribe
SQL directo.

El error fue de alcance al revisar: busqué disparadores solo en el archivo de
lógica base y no en las migraciones, donde estaba. Queda anotado porque un
informe de seguridad que reporta un hueco inexistente hace perder tiempo
arreglando lo que ya funciona.

## A05 · Configuración de seguridad

**Lo que ya estaba bien.** CORS enumera los orígenes y **rechaza `"*"` al
arrancar**, en cualquier entorno, para que no quede una API abierta sin que
nadie lo note; los orígenes de loopback solo se habilitan con
`NODE_ENV=development` explícito. El cuerpo JSON está limitado a 200 kB.
`x-powered-by` apagado. `trust proxy` no confía en nadie si no se le dice en
quién, así que nadie falsifica su IP. Los errores no filtran tablas ni
restricciones: solo los mensajes de negocio que escribe la base a propósito, y
los 500 se quedan en el log del servidor con un id de correlación.

**El hueco, con su matiz.** Ninguna de las dos APIs mandaba cabeceras de
seguridad **por sí misma**. En producción el proxy ya ponía dos —el `Caddyfile`
manda `Strict-Transport-Security`, `X-Content-Type-Options` y
`Referrer-Policy`—, así que el hueco real era menor de lo que parecía: faltaban
dos cabeceras, y las otras dos dependían de que la petición pasara por el proxy.
Ahora las manda la propia API, así que también están cuando se la consulta
directo (desarrollo, otro despliegue, o alguien que llegue al puerto sin pasar
por Caddy).

Se agregaron cuatro, y cada una tapa algo concreto:

- `X-Content-Type-Options: nosniff` — el navegador respeta el `Content-Type`
  declarado en vez de adivinarlo;
- `Referrer-Policy: no-referrer` — una URL de esta API lleva ids en la ruta, y
  viajaban en el `Referer` a cualquier sitio externo al que se navegara después;
- `Cross-Origin-Resource-Policy: same-site` — CORS decide quién puede **pedir**;
  esto, quién puede **incrustar** la respuesta;
- `Cache-Control: no-store` en todo lo que no sea público — las respuestas
  llevan datos del negocio y van con un token: no deben quedar en la caché del
  navegador ni en un proxy intermedio.

`X-Frame-Options` y la CSP quedaron fuera **a propósito**: protegen páginas HTML,
y las de esta aplicación las sirve GitHub Pages, no estas APIs.

Las pruebas comprueban las cabeceras en una ruta pública **y en un 404**: si
solo estuvieran donde la ruta existe, la que se escapa es justo la que importa.

### Tope de peticiones en `/tablas`

Esto lo encontró **CodeQL** en el propio CI, con la regla
`js/missing-rate-limiting`, sobre código que se había agregado en esta misma
rama: las 121 rutas de `/api/v1/tablas` hacen autorización y no tenían tope de
ritmo.

Era un hallazgo real. Juntas, esas rutas son la base entera: con un token
válido —el de un empleado, o uno robado— se puede barrer todo tan rápido como
el servidor contente. El permiso dice **qué** puede leer alguien; faltaba decir
**a qué ritmo**.

Se agregó un tope por IP y por minuto, solo en esas rutas, con dos decisiones
explicadas en el archivo:

- **Solo ahí, no en toda la API.** El sitio natural de un limitador es el proxy,
  que corta antes de llegar a Node; pero el módulo `rate_limit` de Caddy no
  viene en su build estándar y haría falta una imagen propia. Y un tope global
  que no estorbe al panel —que dispara varias peticiones por pantalla— sería tan
  alto que no limitaría nada.
- **El valor por defecto es generoso** (1000 por minuto): una persona usando el
  panel no se le acerca, y aun así corta en seco a quien pida las 71 tablas
  página por página.

La prueba ejercita el middleware **directo**, con peticiones de juguete, en vez
de disparar mil peticiones de verdad: comprueba que corta al llegar al tope, que
responde `Retry-After` con los segundos que faltan, y que una IP no arrastra a
otra.

**Queda pendiente, y es la mejor versión de esto:** mover el límite al proxy
cuando se arme una imagen de Caddy con su módulo. Ahí protegería todas las
rutas y no solo las de tablas.

### Por qué el tope usa una librería y no un contador propio

El primer arreglo fue un contador escrito a mano, de treinta líneas, y
funcionaba. Se cambió por **`express-rate-limit`** por tres razones, y la
primera es la menos importante:

1. CodeQL **seguía marcando la alerta** después del arreglo, porque su regla
   reconoce las librerías conocidas y no un middleware propio. Un check rojo
   permanente enseña a ignorar los checks.
2. El contador propio vivía en la memoria de **un** proceso: con dos procesos de
   la API el tope real era el doble. La librería admite un almacén compartido
   (Redis, que el proyecto ya usa) cambiando una línea.
3. Manda las cabeceras `RateLimit-*` del borrador de la IETF. Eso sirve al
   cliente honesto, que sabe cuánto le queda — **y hace comprobable que la ruta
   esté limitada**: basta una petición y mirar la cabecera.

El punto 3 tapó un hueco de la prueba anterior que conviene confesar: ejercitaba
el contador por dentro, así que demostraba que *el limitador funcionaba*, no que
*la ruta lo usara*. Si alguien borraba el `router.use(limitarRitmo())`, la prueba
seguía verde. Ahora hay dos: una pide `/tablas` y exige la cabecera (el cableado)
y otra monta una app de juguete con tope 2 y comprueba que corta con 429,
`Retry-After` y el mismo contrato de respuesta que el resto de la API.

El reparo para meter la dependencia era no sumar superficie a un proyecto que
evitó incluso `bcrypt`. Pesa poco: `express-rate-limit` **no tiene dependencias
propias**.

## A06 · Componentes vulnerables

Dependencias mínimas y sin sorpresas: la API de administración usa `cors`,
`dotenv`, `express`, `express-validator`, `jsonwebtoken`, `morgan`, `oracledb` y
`sequelize`; la tienda, las mismas menos JWT y Sequelize, más `redis`. El hash
de claves no trajo dependencia nueva (es `node:crypto`).

**`npm audit` da cero vulnerabilidades conocidas** en los tres paquetes (panel,
API de administración y API de la tienda), contando también las de desarrollo.
Así que los PRs de dependabot que quedan abiertos —4 en el backend, 7 en el
panel— son **mantenimiento, no riesgo**: bumps de versión de acciones del CI y
de herramientas de prueba, no parches de seguridad.

Vale decir por qué no se mergearon de una: cinco son saltos de **versión mayor**
de acciones del CI (`checkout` 5→7, `setup-node` 5→7, `gitleaks-action` 2→3,
`codeql-action` 3→4). Un salto mayor puede cambiar entradas o requisitos y
dejar el pipeline rojo, y conviene mergearlos de a uno mirando la corrida, no
en bloque.

## A07 · Fallos de identificación y autenticación

**Lo que ya estaba bien, y está bien pensado.** El mensaje de ingreso fallido es
el mismo para correo inexistente, clave errada y usuario inactivo, y **el tiempo
también**: cuando el correo no tiene cuenta se verifica contra un hash señuelo,
para que no se pueda averiguar qué correos existen midiendo cuánto tarda la
respuesta. Cada intento, bueno o malo, queda en la bitácora de la base con su
IP. El token lleva una huella de la clave: al cambiarla, **todas** las sesiones
dejan de valer, en este equipo y en los demás. El cambio de clave pide la clave
actual (una sesión abierta en un equipo ajeno no alcanza) y se corta a los 5
intentos en 15 minutos.

**El hueco.** El **ingreso** no tenía ningún tope: se podían probar claves sin
límite.

**Lo que se hizo**, con dos decisiones que no son obvias:

1. **Se cuenta por IP, no por correo.** Contar por correo permitiría bloquear a
   una persona real fallando su correo adrede: una denegación de servicio contra
   ella. Por IP, el que se frena es quien está probando.

2. **Pasado el tope no se le cierra la puerta a la clave correcta: se la frena un
   segundo.** En este negocio todo el personal sale por la misma IP pública, así
   que bloquear la IP dejaría a la tienda entera afuera por los errores de una
   persona — y eso es justo lo que buscaría alguien que quiera hacer daño sin
   saber ninguna clave. Con el freno, probar claves al azar es inviable (una por
   segundo y pico, contra un hash scrypt que ya cuesta) y quien sabe su clave
   entra igual.

Las pruebas comprueban las dos cosas: que llega el 429, que su mensaje no revela
nada de la cuenta, **que la clave correcta entra igual estando frenada**, y que
un ingreso correcto limpia el contador.

**Lo que queda, y es una decisión a tomar, no un error.** El panel cierra la
sesión a los 5 minutos de inactividad, pero eso lo hace el navegador: el token
sigue siendo válido 8 horas. Si alguien se lo roba (por ejemplo copiándolo del
`localStorage` en un equipo compartido), le sirve esas 8 horas aunque la pantalla
ya se haya cerrado. Cerrarlo de verdad pide una de dos: un token corto que se
renueva solo, o una lista de sesiones revocadas en la base. Las dos son trabajo,
y conviene decidirlo antes de ponerlo en producción con datos reales.

## A08 · Fallos de integridad de software y datos

Las acciones del CI están fijadas por versión mayor (`@v5`, `@v3`), no por SHA
—el compromiso habitual: se reciben parches sin revisar cada bump, a cambio de
confiar en el publicador—. Hay `package-lock.json` en los dos paquetes. El CI
corre **gitleaks** (secretos) y **CodeQL** (análisis estático) en cada vuelta, lo
que cubre buena parte de esta categoría sin que haya que hacer nada a mano.

## A09 · Fallos de registro y monitoreo

**Nada que cambiar.** Toda operación de negocio deja rastro en la base
(`pr_log` → `log_evento`) con quién, qué, cuándo y desde qué IP, y los accesos
—los buenos y los fallidos— también. Cada petición HTTP lleva un id de
correlación que aparece en el log de la API y en el del error, así que un 500 se
puede rastrear hasta la petición que lo causó. El panel expone esos registros en
`/r/log-evento` y `/r/auditoria`, y para verlos hace falta el permiso
`AUDITORIA_CONSULTAR`.

## A10 · Falsificación de petición del lado del servidor (SSRF)

**No aplica.** Ninguna de las dos APIs hace una sola petición de red a una URL
que venga de fuera: no hay `fetch`, `axios` ni equivalente en el código del
servidor. La URL de imagen de un producto se guarda y la pinta el navegador del
cliente en un `<img>`; el servidor nunca la abre.

---

## Cómo comprobarlo

```bash
cd api-administracion && npm run humo      # cabeceras, 429 del ingreso, la clave correcta entra
cd api-tienda        && npm run humo      # token del carrito UUID v4 y sin prefijo común
cd api-administracion && npm run flujos   # permisos, estados y el contrato de campos del panel
```
