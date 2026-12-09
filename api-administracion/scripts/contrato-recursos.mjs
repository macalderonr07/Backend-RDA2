// scripts/contrato-recursos.mjs — contrato de ENTRADA de los recursos
// genericos (npm run contrato). A diferencia de humo.mjs y flujos.mjs, esto NO
// necesita Oracle: monta solo las cadenas de validacion de cada recurso —las
// MISMAS que usa src/routes/v1/recursos.routes.js— en un Express local y
// comprueba que un identificador o una busqueda mal formados se rechacen ANTES
// de llegar al controlador. Por eso corre en cualquier maquina y en el job de
// calidad del CI, en segundos y sin servicios.
//
// Lo que promete el contrato, segun como se describe el recurso:
//   - PK numerica: /abc, /0, /-1, /1.5 -> 422. Nunca un 500 de la base (el id
//     llegaba como NaN) ni un 404 que haga pensar que el registro existio.
//   - PK de texto (codigos del SRI, "WEB", "cm"): se valida la FORMA. Un codigo
//     bien formado pasa; que exista o no lo dice la base (404), y "0" puede ser
//     un codigo real: es el del IVA 0%.
//   - soloOpciones (productos, usuarios): solo publican /opciones; el listado y
//     el /:id no existen y tienen que caer en el 404 del router.
//
// Lo que NO se puede comprobar sin base y queda para flujos.mjs: que ?q= en un
// recurso sin campos de busqueda devuelva lista vacia (eso lo decide el
// Repository) y todo lo que dependa de datos reales.
import express from "express";

// El registro define los modelos sobre la instancia de Sequelize, que NO abre
// ninguna conexion hasta la primera consulta: basta con que las variables
// existan para que src/config/env.js no se queje.
process.env.ORACLE_USER ??= "contrato";
process.env.ORACLE_PASSWORD ??= "contrato";
process.env.ORACLE_CONNECT_STRING ??= "localhost/freepdb1";
process.env.JWT_SECRETO ??= "contrato-de-recursos-sin-base-de-datos-32";

const { RECURSOS } = await import("../src/recursos/registro.js");
const { reglasIdDe, reglasListado } = await import("../src/middlewares/validarRecurso.js");
const { claveNumerica } = await import("../src/recursos/registro.js");
const { manejarValidacion } = await import("../src/middlewares/validacion.js");
const { reglasPaginacion, paginacion } = await import("../src/middlewares/paginacion.js");
const { errorHandler, notFoundHandler } = await import("../src/middlewares/errorHandler.js");

let pruebas = 0;
let fallos = 0;
const fallidas = [];

function ok(condicion, nombre, extra = "") {
    pruebas += 1;
    if (condicion) return true;
    fallos += 1;
    fallidas.push(nombre);
    console.error(`  ✖ ${nombre}${extra ? ` — ${typeof extra === "string" ? extra : JSON.stringify(extra).slice(0, 200)}` : ""}`);
    return false;
}

const seccion = (t) => console.log(`\n── ${t}`);

// Las mismas condiciones de montaje que src/routes/v1/recursos.routes.js, pero
// sin autenticar (pide la base) ni controlador: el handler final solo dice "la
// validacion me dejo pasar". Si el montaje cambia alla, cambia aqui.
const app = express();
for (const recurso of RECURSOS) {
    const router = express.Router();
    if (!recurso.soloOpciones) {
        router.get("/", reglasPaginacion, reglasListado, manejarValidacion, paginacion, (_req, res) => res.status(200).json({ paso: true }));
        router.get("/:id", reglasIdDe(recurso), manejarValidacion, (req, res) => res.status(200).json({ paso: true, id: req.params.id }));
    }
    app.use(`/api/v1/${recurso.ruta}`, router);
}
app.use(notFoundHandler);
app.use(errorHandler);

const servidor = app.listen(0);
await new Promise((listo) => servidor.once("listening", listo));
const BASE = `http://127.0.0.1:${servidor.address().port}/api/v1`;

async function esperar(ruta, esperados, nombre) {
    const lista = Array.isArray(esperados) ? esperados : [esperados];
    // Con timeout: son cientos de peticiones seguidas y una que se cuelgue
    // dejaria el script esperando para siempre. En el CI eso se vio como el job
    // de calidad cancelado por su timeout-minutes, sin ninguna pista de por que.
    const r = await fetch(`${BASE}${ruta}`, { signal: AbortSignal.timeout(10_000) });
    const json = await r.json().catch(() => null);
    return ok(lista.includes(r.status), `${nombre} -> ${lista.join(" o ")} (dio ${r.status})`, json?.message ?? json);
}

console.log(`Contrato de entrada de ${RECURSOS.length} recursos genéricos (sin base de datos)`);

// ============================================================ 1. Identificadores
seccion("1. Identificador en la ruta (/:id)");
for (const recurso of RECURSOS) {
    const { ruta } = recurso;
    if (recurso.soloOpciones) {
        await esperar(`/${ruta}/1`, 404, `${ruta}: no publica /:id (solo /opciones)`);
        continue;
    }
    if (claveNumerica(recurso)) {
        await esperar(`/${ruta}/abc`, 422, `${ruta}: id no numérico`);
        await esperar(`/${ruta}/0`, 422, `${ruta}: id 0`);
        await esperar(`/${ruta}/-1`, 422, `${ruta}: id negativo`);
        await esperar(`/${ruta}/1.5`, 422, `${ruta}: id decimal`);
        await esperar(`/${ruta}/${encodeURIComponent(" 1")}`, 422, `${ruta}: id con espacio`);
        await esperar(`/${ruta}/1`, 200, `${ruta}: id 1 es válido`);
        await esperar(`/${ruta}/999999999`, 200, `${ruta}: id grande es válido`);
    } else {
        // con PK de texto la validacion comprueba la FORMA; si el codigo existe
        // o no lo dice la base
        await esperar(`/${ruta}/05`, 200, `${ruta}: código con forma válida pasa`);
        await esperar(`/${ruta}/0`, 200, `${ruta}: "0" es un código posible (IVA 0%)`);
        await esperar(`/${ruta}/${"A".repeat(31)}`, 422, `${ruta}: código de más de 30 caracteres`);
        await esperar(`/${ruta}/${encodeURIComponent("a b")}`, 422, `${ruta}: código con espacio`);
        await esperar(`/${ruta}/${encodeURIComponent("<x>")}`, 422, `${ruta}: código con < >`);
    }
}

// ============================================================ 2. Listado
seccion("2. Listado: búsqueda y paginación");
for (const recurso of RECURSOS) {
    const { ruta } = recurso;
    if (recurso.soloOpciones) {
        await esperar(`/${ruta}`, 404, `${ruta}: no publica listado (su CRUD vive en su módulo)`);
        continue;
    }
    await esperar(`/${ruta}?q=hola`, 200, `${ruta}: ?q= con texto normal pasa la validación`);
    await esperar(`/${ruta}?q=`, 200, `${ruta}: ?q= vacío no es una búsqueda`);
    await esperar(`/${ruta}?q=${"a".repeat(81)}`, 422, `${ruta}: ?q= de más de 80 caracteres`);
    await esperar(`/${ruta}?page=0`, 422, `${ruta}: page=0`);
    await esperar(`/${ruta}?limit=0`, 422, `${ruta}: limit=0`);
    await esperar(`/${ruta}?limit=1000`, 422, `${ruta}: limit sobre el máximo`);
    await esperar(`/${ruta}?page=abc`, 422, `${ruta}: page no numérico`);
    await esperar(`/${ruta}?dir=arriba`, 422, `${ruta}: dir distinto de asc/desc`);
    await esperar(`/${ruta}?limit=5&page=2&orden=nombre&dir=desc`, 200, `${ruta}: listado válido`);
}

servidor.close();

console.log(`\n${fallos === 0 ? "✔" : "✖"} ${pruebas - fallos} de ${pruebas} comprobaciones del contrato en orden.`);
if (fallos > 0) {
    console.error(`\n${fallos} fallo(s):`);
    for (const f of fallidas) console.error(`  ✖ ${f}`);
}
process.exit(fallos === 0 ? 0 : 1);
