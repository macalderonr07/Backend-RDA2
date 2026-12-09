// scripts/flujos.mjs — banco de pruebas de FLUJO de la API de administracion
// (npm run flujos, con la API corriendo contra la base real).
//
// Diferencia con humo.mjs: humo recorre UNA vez cada flujo de negocio para
// avisar si algo se rompio. Esto es mas ancho y pensado para correr muchas
// pruebas de una sentada (~1000 por defecto):
//
//   1. Contrato de los recursos genericos (los que publica GET /meta, mas los
//      dos que solo dan /opciones): matriz de token, paginacion, ids y
//      busqueda. No escribe nada. Lo que de esto se puede comprobar SIN base
//      de datos esta aparte, en npm run contrato (contrato-recursos.mjs).
//   2. Contrato de los modulos de negocio: lo mismo sobre ventas, compras,
//      inventario, catalogo, reportes y seguridad. No escribe nada.
//   3. Validacion de cuerpos: POST/PUT/PATCH con datos malos. No escribe nada
//      (todo tiene que ser rechazado; si algo pasa, ESO es el hallazgo).
//   4. Permisos: un usuario de bodega contra lo que no le toca -> 403.
//   5. Flujos completos de punta a punta, repetidos: venta de mostrador con
//      correccion, cotizacion de la tienda con sus dos formas de entrega,
//      compra con su pago al proveedor y alta de usuarios.
//
// OJO: el bloque 5 ESCRIBE en la base (clientes, pedidos, ordenes, usuarios),
// igual que humo.mjs. Los bloques 1 a 4 solo leen o esperan rechazos, asi que
// se pueden correr solos:
//
//   npm run flujos                 ~1000 pruebas (REPETICIONES=10)
//   REPETICIONES=0 npm run flujos  solo contrato, validacion y permisos
//   REPETICIONES=20 npm run flujos mas vueltas de los flujos completos
//
// Termina con codigo != 0 si algo no responde como el contrato promete.
import "../src/config/env.js"; // carga .env (ADMIN_CORREO / ADMIN_CLAVE)
import { cedulaValida } from "../src/utils/patrones.js";

const BASE = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 5070}/api/v1`;
const REPETICIONES = Number.parseInt(process.env.REPETICIONES ?? "10", 10);
// API de la tienda: solo para SEMBRAR cotizaciones pendientes (una cotizacion
// nace en la tienda, no en la administracion). Si no responde, el flujo de
// cotizaciones se salta como antes.
const TIENDA = process.env.TIENDA_URL ?? `http://localhost:${process.env.PORT_TIENDA ?? 5050}/api/v1`;

let pruebas = 0;
let fallos = 0;
let token = null;
const fallidas = [];

function ok(condicion, nombre, extra = "") {
    pruebas += 1;
    if (condicion) return true;
    fallos += 1;
    fallidas.push(nombre);
    console.error(`  ✖ ${nombre}${extra ? ` — ${typeof extra === "string" ? extra : JSON.stringify(extra).slice(0, 300)}` : ""}`);
    return false;
}

async function pedir(ruta, { metodo = "GET", cuerpo, conToken = token } = {}) {
    const respuesta = await fetch(`${BASE}${ruta}`, {
        method: metodo,
        headers: {
            ...(cuerpo ? { "Content-Type": "application/json" } : {}),
            ...(conToken ? { Authorization: `Bearer ${conToken}` } : {}),
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const json = respuesta.status === 204 ? null : await respuesta.json().catch(() => null);
    return { status: respuesta.status, json, data: json?.data };
}

/** Pide y comprueba el status. `esperado` puede ser un numero o una lista. */
async function esperarStatus(ruta, opciones, esperado, nombre) {
    const lista = Array.isArray(esperado) ? esperado : [esperado];
    const r = await pedir(ruta, opciones);
    ok(lista.includes(r.status), `${nombre} -> ${lista.join(" o ")}`, { status: r.status, cuerpo: r.json });
    return r;
}

const seccion = (t) => console.log(`\n▶ ${t}`);
const unico = Date.now().toString(36).toUpperCase().slice(-6);
const cedula = (base) => [...Array(10).keys()].map((d) => base + d).find(cedulaValida);
// cedula distinta en cada vuelta (el tercer digito va de 0 a 5)
let contadorCedula = 0;
const cedulaNueva = () => cedula(`170${String((Date.now() + contadorCedula++ * 7919) % 1000000).padStart(6, "0")}`);
// apellido solo con letras: el codigo de corrida tiene digitos, 0-9 -> a-j
const soloLetras = (s) => s.toLowerCase().replace(/\d/g, (d) => "abcdefghij"[d]);

console.log(`Pruebas de flujo contra ${BASE} (corrida ${unico}, ${REPETICIONES} repeticiones de los flujos completos)`);

// ============================================================ Sesión
seccion("Sesión");
let r = await pedir("/auth/ingresar", {
    metodo: "POST",
    cuerpo: { correo: process.env.ADMIN_CORREO, clave: process.env.ADMIN_CLAVE },
    conToken: null,
});
if (!ok(r.status === 200 && r.data?.token, "login de ADMIN", r.json)) {
    console.error("\nSin sesión no se puede seguir. Revisa ADMIN_CORREO y ADMIN_CLAVE en .env y que la API esté arriba.");
    process.exit(1);
}
token = r.data.token;

// ============================================================ 1. Contrato de los recursos genéricos
// Los CRUD de src/recursos/registro.js comparten middleware (autenticar,
// paginacion, validarRecurso): si uno se desalinea, se ve aqui. La lista y la
// FORMA de cada recurso salen de GET /meta —lo mismo que ve el panel—, asi un
// recurso nuevo entra solo a estas pruebas y nadie tiene que acordarse de si su
// clave es un entero o un codigo de texto. Lo que se puede comprobar sin base
// esta aparte, en npm run contrato.
seccion("1. Contrato de los recursos genéricos (token, paginación, ids, búsqueda)");
const metaR = await pedir("/meta");
ok(metaR.status === 200 && Array.isArray(metaR.data?.recursos), "GET /meta publica el registro de recursos", metaR.json);
const RECURSOS = metaR.data?.recursos ?? [];
ok(RECURSOS.length >= 20, `/meta publica los recursos con CRUD (dio ${RECURSOS.length})`);
// Estos no hacen CRUD generico: solo alimentan listas de seleccion con
// /opciones (su alta y edicion viven en su modulo de negocio), y por eso /meta
// no los publica.
const SOLO_OPCIONES = ["productos", "usuarios"];
ok(!RECURSOS.some((x) => SOLO_OPCIONES.includes(x.ruta)), "/meta no publica los recursos que solo dan opciones");

for (const { ruta, idNumerico, buscable } of RECURSOS) {
    await esperarStatus(`/${ruta}`, { conToken: null }, 401, `${ruta}: sin token`);
    const lista = await pedir(`/${ruta}?limit=5`);
    ok(lista.status === 200 && Array.isArray(lista.data), `${ruta}: GET devuelve una lista`, lista.json);
    ok(lista.json?.meta?.totalItems !== undefined, `${ruta}: la lista trae meta de paginación`, lista.json?.meta);
    await esperarStatus(`/${ruta}/opciones`, {}, 200, `${ruta}: /opciones responde`);
    await esperarStatus(`/${ruta}?page=0`, {}, 422, `${ruta}: page=0`);
    await esperarStatus(`/${ruta}?limit=0`, {}, 422, `${ruta}: limit=0`);
    await esperarStatus(`/${ruta}?limit=1000`, {}, 422, `${ruta}: limit por encima del máximo`);
    await esperarStatus(`/${ruta}?page=abc`, {}, 422, `${ruta}: page no numérico`);
    // Con PK numerica un id asi no tiene forma de id: 422, y jamas el 500 que
    // daba antes (llegaba a Oracle como NaN). Con PK de texto ('05', 'WEB',
    // 'cm') son codigos con forma valida: puede ser 404 si no existe, o incluso
    // 200 si existe —"0" es el codigo del IVA 0%—. Lo que nunca se acepta es un
    // 500. npm run contrato prueba la misma matriz sin base de datos.
    const idMalo = idNumerico ? 422 : [200, 404, 422];
    await esperarStatus(`/${ruta}/abc`, {}, idMalo, `${ruta}: id no numérico`);
    await esperarStatus(`/${ruta}/0`, {}, idMalo, `${ruta}: id 0`);
    await esperarStatus(`/${ruta}/-1`, {}, idMalo, `${ruta}: id negativo`);
    await esperarStatus(`/${ruta}/999999999`, {}, [404, 422], `${ruta}: id inexistente`);
    // una busqueda sin resultados es una lista vacia, no un error; y en un
    // recurso sin campos de busqueda tampoco puede coincidir nada (antes
    // devolvia la lista completa, o sea el filtro mentia)
    const sinNada = await pedir(`/${ruta}?q=zzz-no-existe-${unico}`);
    ok(sinNada.status === 200 && sinNada.data?.length === 0,
        `${ruta}: búsqueda sin resultados devuelve lista vacía${buscable ? "" : " (no es buscable)"}`, sinNada.json);
    // texto raro en el filtro: la API puede rechazarlo, pero nunca romperse
    await esperarStatus(`/${ruta}?q=${encodeURIComponent("<script>'\"%_")}`, {}, [200, 422], `${ruta}: filtro con caracteres raros`);
    // el orden es lista blanca: una clave desconocida cae al orden por defecto
    await esperarStatus(`/${ruta}?orden=noExisteEsteCampo&limit=5`, {}, [200, 422], `${ruta}: orden por clave desconocida`);
    await esperarStatus(`/${ruta}`, { metodo: "POST", cuerpo: {}, conToken: null }, 401, `${ruta}: POST sin token`);
    await esperarStatus(`/${ruta}/999999999`, { metodo: "PATCH", cuerpo: { nombre: `Flujos ${unico}` } }, [403, 404, 422], `${ruta}: PATCH a un id inexistente`);
    await esperarStatus(`/${ruta}/999999999`, { metodo: "DELETE" }, [403, 404, 409, 422], `${ruta}: DELETE a un id inexistente`);
}
// Los que solo alimentan listas de seleccion: /opciones y nada mas.
for (const ruta of SOLO_OPCIONES) {
    await esperarStatus(`/${ruta}/opciones`, { conToken: null }, 401, `${ruta}: /opciones sin token`);
    const op = await pedir(`/${ruta}/opciones`);
    ok(op.status === 200 && Array.isArray(op.data), `${ruta}: /opciones devuelve una lista`, op.json);
    await esperarStatus(`/${ruta}`, {}, 404, `${ruta}: no publica listado (su CRUD vive en su módulo)`);
    await esperarStatus(`/${ruta}/1`, {}, 404, `${ruta}: no publica /:id`);
}

// ============================================================ 1b. Un controlador por tabla
// El trabajo pide un controlador por cada tabla del esquema. Estan en
// src/controllers/tablas/ y se montan en /api/v1/tablas; el indice del propio
// endpoint dice cuales hay, asi que esta prueba recorre LO QUE LA API DECLARA y
// no una lista escrita aparte que se desactualizaria.
seccion("1b. Un controlador por tabla (/api/v1/tablas, solo lectura)");
await esperarStatus("/tablas", { conToken: null }, 401, "/tablas: sin token");
const indiceTablas = await pedir("/tablas");
ok(indiceTablas.status === 200 && Array.isArray(indiceTablas.data), "GET /tablas publica el índice de tablas", indiceTablas.json);
const TABLAS = indiceTablas.data ?? [];
ok(TABLAS.length >= 60, `el índice cubre las tablas del esquema (declara ${TABLAS.length})`);
for (const { tabla, detalle } of TABLAS) {
    const r = await pedir(`/tablas/${tabla}?limit=3`);
    ok(r.status === 200 && Array.isArray(r.data), `${tabla}: el listado responde`, r.json);
    ok(r.json?.meta?.totalItems !== undefined, `${tabla}: el listado trae meta de paginación`, r.json?.meta);
    await esperarStatus(`/tablas/${tabla}?page=0`, {}, 422, `${tabla}: page=0`);
    // de SOLO LECTURA: escribir por aca saltearia las funciones de la base
    await esperarStatus(`/tablas/${tabla}`, { metodo: "POST", cuerpo: {} }, 404, `${tabla}: POST no existe`);
    await esperarStatus(`/tablas/${tabla}/1`, { metodo: "DELETE" }, 404, `${tabla}: DELETE no existe`);
    if (detalle) await esperarStatus(`/tablas/${tabla}/abc`, {}, [404, 422], `${tabla}: id mal formado`);
    else await esperarStatus(`/tablas/${tabla}/1`, {}, 404, `${tabla}: clave compuesta, no publica /:id`);
}

// ============================================================ 2. Contrato de los módulos de negocio
seccion("2. Contrato de los módulos de negocio");
// [ruta de lista, ruta con :id (o null), si acepta paginacion]
const MODULOS = [
    ["/catalogo/productos", "/catalogo/productos/:id", true],
    ["/catalogo/ofertas", null, false],
    ["/catalogo/combos", null, false],
    ["/compras/ordenes", "/compras/ordenes/:id", true],
    ["/compras/comprobantes", null, true],
    ["/compras/por-facturar", null, false],
    ["/inventario/stock", null, false],
    ["/inventario/tipos-movimiento", null, false],
    ["/ventas/pedidos", "/ventas/pedidos/:id", true],
    ["/ventas/cotizaciones", "/ventas/cotizaciones/:id", true],
    ["/ventas/cuentas-por-cobrar", null, false],
    ["/ventas/presentaciones", null, false],
    ["/ventas/productos", "/ventas/productos/:id", false],
    ["/ventas/clientes", "/ventas/clientes/:id", false],
    ["/seguridad/usuarios", "/seguridad/usuarios/:id", true],
    ["/seguridad/roles", null, false],
    ["/seguridad/permisos", null, false],
    ["/reportes/indicadores", null, false],
    ["/reportes/tableros", null, false],
];
for (const [lista, conId, pagina] of MODULOS) {
    await esperarStatus(lista, { conToken: null }, 401, `${lista}: sin token`);
    await esperarStatus(lista, {}, 200, `${lista}: responde`);
    if (pagina) {
        await esperarStatus(`${lista}?page=0`, {}, 422, `${lista}: page=0`);
        await esperarStatus(`${lista}?limit=1000`, {}, 422, `${lista}: limit por encima del máximo`);
    }
    if (conId) {
        await esperarStatus(conId.replace(":id", "abc"), {}, 422, `${conId}: id no numérico`);
        await esperarStatus(conId.replace(":id", "0"), {}, 422, `${conId}: id 0`);
        await esperarStatus(conId.replace(":id", "999999999"), {}, [404, 422], `${conId}: id inexistente`);
    }
}
// Verbos que esas rutas no ofrecen: tienen que caer en el 404 del router, no
// en un handler equivocado.
const VERBOS_QUE_NO_VAN = [
    ["DELETE", "/ventas/pedidos"], ["PUT", "/ventas/pedidos"], ["PATCH", "/ventas/pedidos"],
    ["DELETE", "/compras/ordenes"], ["PUT", "/compras/ordenes"],
    ["DELETE", "/compras/comprobantes"], ["PUT", "/compras/comprobantes"],
    ["PUT", "/catalogo/productos"], ["DELETE", "/catalogo/productos"],
    ["PUT", "/seguridad/usuarios"], ["DELETE", "/seguridad/usuarios"],
    ["POST", "/reportes/indicadores"], ["DELETE", "/reportes/indicadores"],
    ["POST", "/inventario/stock"], ["DELETE", "/inventario/stock"],
    ["POST", "/ventas/cuentas-por-cobrar"], ["PUT", "/ventas/presentaciones"],
    ["POST", "/seguridad/permisos"], ["DELETE", "/ventas/cotizaciones"],
    ["PUT", "/compras/por-facturar"],
];
for (const [metodo, ruta] of VERBOS_QUE_NO_VAN) {
    await esperarStatus(ruta, { metodo, cuerpo: {} }, [404, 405], `${metodo} ${ruta} no existe`);
}

// Rutas que no existen y métodos que no corresponden
await esperarStatus("/no-existe-esta-ruta", {}, 404, "ruta inventada");
await esperarStatus("/ventas/pedidos/1/no-existe", {}, 404, "subruta inventada");
await esperarStatus("/salud", { conToken: null }, 200, "GET /salud es público");
await esperarStatus("/meta", {}, 200, "GET /meta publica el contrato de los formularios");

// ============================================================ 3. Validación de cuerpos
// Todo este bloque espera RECHAZOS: si alguno pasa, se creó algo que no debía.
seccion("3. Validación de cuerpos (todo esto se tiene que rechazar)");
const CUERPOS_MALOS = [
    ["POST", "/provincias", {}, "provincia sin nombre"],
    ["POST", "/provincias", { nombre: "<script>alert(1)</script>" }, "provincia con < >"],
    ["POST", "/provincias", { nombre: "A" }, "provincia con nombre de 1 letra"],
    ["POST", "/provincias", { nombre: "x".repeat(300) }, "provincia con nombre larguísimo"],
    ["POST", "/clientes", {}, "cliente sin nombres"],
    ["POST", "/clientes", { nombres: "Ana", correo: "no-es-correo" }, "cliente con correo inválido"],
    ["POST", "/datos-facturacion", { idCliente: 1, idTipoIdentificacion: "05", identificacion: "1234567890", razonSocial: "X Y" }, "cédula con verificador malo"],
    ["POST", "/datos-facturacion", { idCliente: 1, idTipoIdentificacion: "04", identificacion: "1790012345", razonSocial: "X Y" }, "RUC que no termina en 001"],
    ["POST", "/catalogo/productos", {}, "producto sin nada"],
    ["POST", "/catalogo/productos", { nombre: "Solo nombre" }, "producto sin categoría ni variantes"],
    ["POST", "/catalogo/ofertas", { idProducto: 1, porcentaje: 150 }, "oferta de 150 %"],
    ["POST", "/catalogo/ofertas", { idProducto: 1, porcentaje: -5 }, "oferta negativa"],
    ["POST", "/compras/ordenes", {}, "orden de compra vacía"],
    ["POST", "/compras/ordenes", { idProveedor: 1, lineas: [] }, "orden de compra sin líneas"],
    ["POST", "/compras/ordenes", { idProveedor: 1, fechaEntregaEsperada: "no-es-fecha", lineas: [{ idVariante: 1, cantidad: 1, costoUnitario: 1 }] }, "orden con fecha inválida"],
    ["POST", "/compras/ordenes", { idProveedor: 1, lineas: [{ idVariante: 1, cantidad: -3, costoUnitario: 1 }] }, "orden con cantidad negativa"],
    ["POST", "/compras/comprobantes", {}, "comprobante de compra vacío"],
    ["POST", "/compras/comprobantes", { idProveedor: 1, tipo: "99", numero: "001-001-000000001", fechaEmision: "2026-01-01", fechaVencimiento: "2026-02-01" }, "comprobante con tipo inventado"],
    ["POST", "/compras/comprobantes/1/pagos", {}, "pago al proveedor sin monto ni método"],
    ["POST", "/compras/comprobantes/1/pagos", { idMetodoPago: 1, monto: -10 }, "pago al proveedor negativo"],
    ["POST", "/compras/comprobantes/abc/pagos", { idMetodoPago: 1, monto: 10 }, "pago al proveedor con id no numérico"],
    ["POST", "/ventas/pedidos", {}, "pedido vacío"],
    ["POST", "/ventas/pedidos", { idCliente: 1, canal: "WEB", lineas: [{ idPresentacion: 1, cantidad: 1 }] }, "pedido WEB desde la administración"],
    ["POST", "/ventas/pedidos", { idCliente: 1, canal: "TDA", lineas: [] }, "pedido sin líneas"],
    ["POST", "/ventas/pedidos", { idCliente: 1, canal: "TDA", lineas: [{ idPresentacion: 1, cantidad: 0 }] }, "pedido con cantidad 0"],
    ["POST", "/ventas/pedidos", { idCliente: 1, canal: "TDA", lineas: [{ idPresentacion: 1, cantidad: 1 }], envio: {} }, "envío sin dirección"],
    ["PUT", "/ventas/pedidos/1/lineas", {}, "corrección de pedido sin líneas"],
    ["PUT", "/ventas/pedidos/1/lineas", { lineas: [] }, "corrección con lista vacía"],
    ["PUT", "/ventas/pedidos/abc/lineas", { lineas: [{ idPresentacion: 1, cantidad: 1 }] }, "corrección con id no numérico"],
    ["POST", "/ventas/pedidos/1/pagos", {}, "pago sin monto ni método"],
    ["POST", "/ventas/pedidos/1/pagos", { idMetodoPago: 1, monto: -5 }, "pago negativo"],
    ["POST", "/ventas/pedidos/1/pagos", { idMetodoPago: 1, monto: 5, referencia: "con <script>" }, "referencia con caracteres raros"],
    ["POST", "/ventas/pedidos/1/factura", { idPuntoEmision: 1, tipo: "01" }, "factura sin datos de facturación"],
    ["POST", "/ventas/pedidos/1/factura", { idPuntoEmision: 1, tipo: "77" }, "comprobante de tipo inventado"],
    ["POST", "/ventas/pedidos/1/estado", { estado: "XXX" }, "estado inventado"],
    ["POST", "/ventas/cotizaciones/1/confirmar", { envio: { idDireccion: "abc" } }, "confirmar con dirección no numérica"],
    ["POST", "/ventas/cotizaciones/1/confirmar", { envio: { idDireccion: 1, costo: -2 } }, "confirmar con costo de envío negativo"],
    ["POST", "/ventas/abonos", {}, "abono vacío"],
    ["POST", "/ventas/abonos", { idCliente: 1, monto: 0, idMetodoPago: 1 }, "abono de 0"],
    ["POST", "/seguridad/usuarios", {}, "usuario vacío"],
    ["POST", "/seguridad/usuarios", { nombres: "Ana", apellidos: "Perez", idTipoIdentificacion: "05", identificacion: "1234567890", clave: "Clave12345x", roles: ["ADMIN"] }, "usuario con cédula inválida"],
    ["POST", "/seguridad/usuarios", { nombres: "Ana", apellidos: "Perez", idTipoIdentificacion: "05", identificacion: cedula("171765432"), clave: "corta", roles: ["ADMIN"] }, "usuario con clave débil"],
    ["POST", "/seguridad/usuarios", { nombres: "Ana", apellidos: "Perez", idTipoIdentificacion: "05", identificacion: cedula("171765432"), clave: "ClaveLarga1x", roles: ["NO_EXISTE"] }, "usuario con rol inventado"],
    ["POST", "/seguridad/roles", {}, "rol sin nombre"],
    ["POST", "/seguridad/roles", { nombre: "Rol raro", permisos: ["NO_EXISTE"] }, "rol con permiso inventado"],
    ["POST", "/inventario/ajustes", {}, "ajuste de inventario vacío"],
    ["POST", "/inventario/ajustes", { idVariante: 1, tipo: "XXX", cantidad: 1, motivo: "x" }, "ajuste con tipo inventado"],
];
for (const [metodo, ruta, cuerpo, nombre] of CUERPOS_MALOS) {
    await esperarStatus(ruta, { metodo, cuerpo }, [400, 403, 404, 409, 422], `rechaza: ${nombre}`);
}
// El cuerpo tiene que ser JSON válido
{
    const respuesta = await fetch(`${BASE}/provincias`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: "{esto no es json",
    });
    ok(respuesta.status === 400, "rechaza: cuerpo que no es JSON -> 400", { status: respuesta.status });
}

// ============================================================ 4. Permisos
seccion("4. Permisos: un usuario de bodega solo hace lo suyo");
const apellidoBodega = `Flujos${soloLetras(unico)}`;
const fichaBodega = {
    nombres: "Bodeguero",
    apellidos: `${apellidoBodega} Prueba`,
    idTipoIdentificacion: "05",
    identificacion: cedulaNueva(),
};
const claveBodega = `Bodega${unico}x9`;
r = await pedir("/seguridad/usuarios", { metodo: "POST", cuerpo: { ...fichaBodega, clave: claveBodega, roles: ["BODEGA"] } });
ok(r.status === 201, "usuario de bodega creado para probar permisos", r.json);
const tokenBodega = (await pedir("/auth/ingresar", { metodo: "POST", cuerpo: { correo: r.data?.correo, clave: claveBodega }, conToken: null })).data?.token;
ok(Boolean(tokenBodega), "el usuario de bodega puede iniciar sesión");

const PROHIBIDO_A_BODEGA = [
    ["POST", "/catalogo/productos", { nombre: "X" }, "crear productos"],
    ["POST", "/catalogo/ofertas", { idProducto: 1, porcentaje: 10 }, "crear ofertas"],
    ["POST", "/compras/ordenes", { idProveedor: 1, lineas: [{ idVariante: 1, cantidad: 1, costoUnitario: 1 }] }, "crear órdenes de compra"],
    ["POST", "/compras/comprobantes/1/pagos", { idMetodoPago: 1, monto: 1 }, "pagar al proveedor"],
    ["POST", "/ventas/pedidos", { idCliente: 1, canal: "TDA", lineas: [{ idPresentacion: 1, cantidad: 1 }] }, "registrar ventas"],
    ["PUT", "/ventas/pedidos/1/lineas", { lineas: [{ idPresentacion: 1, cantidad: 1 }] }, "corregir pedidos"],
    ["POST", "/ventas/pedidos/1/pagos", { idMetodoPago: 1, monto: 1 }, "cobrar"],
    ["POST", "/ventas/pedidos/1/factura", { idDatosFacturacion: 1, idPuntoEmision: 1, tipo: "01" }, "facturar"],
    ["POST", "/ventas/cotizaciones/1/confirmar", {}, "confirmar cotizaciones"],
    ["POST", "/ventas/abonos", { idCliente: 1, monto: 1, idMetodoPago: 1 }, "registrar abonos"],
    ["POST", "/seguridad/usuarios", { nombres: "X", apellidos: "Y", idTipoIdentificacion: "05", identificacion: cedula("171765432"), clave: "ClaveLarga1x", roles: ["ADMIN"] }, "crear usuarios"],
    ["POST", "/seguridad/roles", { nombre: "Rol", permisos: [] }, "crear roles"],
];
if (tokenBodega) {
    for (const [metodo, ruta, cuerpo, nombre] of PROHIBIDO_A_BODEGA) {
        await esperarStatus(ruta, { metodo, cuerpo, conToken: tokenBodega }, 403, `bodega NO puede ${nombre}`);
    }
    // lo que sí le toca
    await esperarStatus("/inventario/stock", { conToken: tokenBodega }, 200, "bodega sí puede ver el stock");
    await esperarStatus("/catalogo/productos", { conToken: tokenBodega }, 200, "bodega sí puede ver el catálogo");
    // un token inventado nunca entra
    await esperarStatus("/inventario/stock", { conToken: "no.es.un.token" }, 401, "token inventado");
    await esperarStatus("/inventario/stock", { conToken: `${tokenBodega}x` }, 401, "token manipulado");
}

// ============================================================ 5. Flujos completos
// Datos de apoyo (se buscan una sola vez y se reusan en cada vuelta)
const metodoPago = (await pedir("/metodos-pago?q=efectivo")).data?.[0]?.idMetodoPago;
const puntoEmision = (await pedir("/puntos-emision")).data?.[0]?.idPuntoEmision;
const idSector = (await pedir("/sectores?limit=1")).data?.[0]?.idSector;
const idCiudadSector = (await pedir("/sectores?limit=1")).data?.[0]?.idCiudad;
const idProveedor = (await pedir("/proveedores?limit=1")).data?.[0]?.idProveedor;
// una presentacion vendible con stock de sobra y sin piezas (para no pelear
// con las bandas de cuero ni los cortes de fibra en un flujo repetido)
const vendibles = (await pedir("/ventas/presentaciones")).data ?? [];
const vendible = vendibles.find((p) => p.disponible >= 50 && p.venta_por_pieza !== 1 && Number(p.incremento) === 1 && Number(p.cantidad_minima) <= 1);
ok(Boolean(metodoPago && puntoEmision && idSector && idProveedor), "datos de apoyo para los flujos (método de pago, punto de emisión, sector, proveedor)");
ok(Boolean(vendible), "hay una presentación con stock suficiente para repetir los flujos", { candidatas: vendibles.length });
// /ventas/presentaciones no trae el id del producto: se resuelve por su nombre
// para poder comprarle mas stock a ese mismo producto en el flujo de compras.
let idVarianteCompra = null;
if (vendible) {
    const candidatos = (await pedir(`/ventas/productos?q=${encodeURIComponent(String(vendible.prd_nombre).toLowerCase())}`)).data ?? [];
    const elProducto = candidatos.find((x) => x.prd_codigo === vendible.prd_codigo) ?? candidatos[0];
    const detalle = elProducto ? (await pedir(`/ventas/productos/${elProducto.id_producto}`)).data : null;
    idVarianteCompra = detalle?.variantes?.find((v) => v.sku === vendible.var_sku)?.idVariante ?? detalle?.variantes?.[0]?.idVariante ?? null;
    ok(Boolean(idVarianteCompra), "se resolvió la variante que usarán los flujos de compra", { producto: elProducto?.prd_codigo });
}

/** Venta de mostrador: cliente -> pedido -> corregir -> pagar -> facturar -> entregar. */
async function flujoVentaMostrador(vuelta) {
    if (!vendible) return;
    const etiqueta = `venta ${vuelta}`;
    let p = await pedir("/clientes", { metodo: "POST", cuerpo: { nombres: `Taller Flujos ${unico}-${vuelta}`, correo: `flujos.${unico.toLowerCase()}.${vuelta}@taller.ec` } });
    ok(p.status === 201 && p.data?.idCliente, `${etiqueta}: cliente creado`, p.json);
    const idCliente = p.data?.idCliente;
    if (!idCliente) return;

    p = await pedir("/datos-facturacion", {
        metodo: "POST",
        cuerpo: { idCliente, idTipoIdentificacion: "05", identificacion: cedulaNueva(), razonSocial: `TALLER FLUJOS ${unico}-${vuelta}`, idSector },
    });
    ok(p.status === 201, `${etiqueta}: datos de facturación con sector`, p.json);
    const idDatos = p.data?.idDatosFacturacion;

    p = await pedir("/ventas/pedidos", { metodo: "POST", cuerpo: { idCliente, canal: "TDA", lineas: [{ idPresentacion: vendible.id_presentacion, cantidad: 3 }] } });
    ok(p.status === 201 && p.data?.estado === "PEN", `${etiqueta}: pedido en PEN`, p.json);
    const idPedido = p.data?.id ?? p.data?.id_pedido;
    const totalInicial = p.data?.total;
    if (!idPedido) return;

    // --- corregir el pedido antes de cobrarlo (fn_editar_pedido)
    p = await pedir(`/ventas/pedidos/${idPedido}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idPresentacion: vendible.id_presentacion, cantidad: 5 }] } });
    ok(p.status === 200 && p.data?.lineas?.length === 1 && Number(p.data.lineas[0].cantidad) === 5,
        `${etiqueta}: corregir sube la cantidad de 3 a 5`, p.json);
    ok(p.status === 200 && Number(p.data?.total) > Number(totalInicial), `${etiqueta}: al corregir, el total sube`, { antes: totalInicial, ahora: p.data?.total });
    p = await pedir(`/ventas/pedidos/${idPedido}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idPresentacion: vendible.id_presentacion, cantidad: 2 }] } });
    ok(p.status === 200 && Number(p.data?.lineas?.[0]?.cantidad) === 2, `${etiqueta}: corregir también baja la cantidad`, p.json);
    p = await pedir(`/ventas/pedidos/${idPedido}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idPresentacion: vendible.id_presentacion, cantidad: 999999 }] } });
    ok(p.status === 409, `${etiqueta}: corregir por encima del stock -> 409`, p.json);
    p = await pedir(`/ventas/pedidos/${idPedido}`);
    ok(p.status === 200 && Number(p.data?.lineas?.[0]?.cantidad) === 2,
        `${etiqueta}: la corrección rechazada no dejó el pedido a medias`, p.json);
    const total = p.data?.total;

    // --- cobrar
    p = await pedir(`/ventas/pedidos/${idPedido}/pagos`, { metodo: "POST", cuerpo: { idMetodoPago: metodoPago, monto: total } });
    ok(p.status === 201 && p.data?.estado === "PAG", `${etiqueta}: pago completo deja el pedido en PAG`, p.json);
    p = await pedir(`/ventas/pedidos/${idPedido}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idPresentacion: vendible.id_presentacion, cantidad: 1 }] } });
    ok(p.status === 409, `${etiqueta}: un pedido ya pagado no se corrige -> 409`, p.json);

    // --- facturar y entregar
    p = await pedir(`/ventas/pedidos/${idPedido}/factura`, { metodo: "POST", cuerpo: { idDatosFacturacion: idDatos, idPuntoEmision: puntoEmision, tipo: "01" } });
    ok(p.status === 201 && p.data?.pedido?.estado === "FAC", `${etiqueta}: factura emitida`, p.json);
    p = await pedir(`/ventas/pedidos/${idPedido}/estado`, { metodo: "POST", cuerpo: { estado: "ENT" } });
    ok(p.status === 200 && p.data?.estado === "ENT", `${etiqueta}: pedido entregado`, p.json);
}

/** Compra: orden -> emisión -> recepción -> comprobante -> PAGO al proveedor. */
async function flujoCompraYPago(vuelta) {
    if (!vendible || !idProveedor) return;
    const etiqueta = `compra ${vuelta}`;
    if (!idVarianteCompra) {
        ok(false, `${etiqueta}: se pudo resolver la variante a comprar`, { vendible: vendible.var_sku });
        return;
    }
    const idVariante = idVarianteCompra;
    let p = await pedir("/compras/ordenes", { metodo: "POST", cuerpo: { idProveedor, observacion: `OC de flujos ${unico}-${vuelta}`, lineas: [{ idVariante, cantidad: 10, costoUnitario: 0.5 }] } });
    ok(p.status === 201 && p.data?.estado === "BORRADOR", `${etiqueta}: OC en borrador`, p.json);
    const oc = p.data;
    if (!oc?.idOrdenCompra) return;
    const url = `/compras/ordenes/${oc.idOrdenCompra}`;

    // --- Corregir la orden mientras es BORRADOR, como una cotización pendiente
    //     o un pedido sin cobrar. Quien lo exige es la base: migración 30.
    ok(oc.editable === true, `${etiqueta}: un borrador nace editable`, oc);
    p = await pedir(`${url}/recepciones`, { metodo: "POST", cuerpo: { lineas: [{ idDetalleOrdenCompra: oc.lineas[0].id_detalle_orden_compra, cantidad: 1 }] } });
    ok(p.status === 409, `${etiqueta}: no se recibe mercadería de un borrador -> 409`, p.json);
    p = await pedir(`${url}/lineas`, { metodo: "PUT", cuerpo: { lineas: [] } });
    ok(p.status === 422, `${etiqueta}: corregir sin líneas -> 422`, p.json);
    p = await pedir(`${url}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idVariante, cantidad: 2, costoUnitario: 0.5 }, { idVariante, cantidad: 3, costoUnitario: 0.5 }] } });
    ok(p.status === 422, `${etiqueta}: dos líneas de la misma variante -> 422`, p.json);
    p = await pedir(`${url}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idVariante: 999999999, cantidad: 1, costoUnitario: 1 }] } });
    ok(p.status === 409, `${etiqueta}: corregir con una variante que no existe -> 409`, p.json);
    p = await pedir(`${url}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idVariante, cantidad: 12, costoUnitario: 0.6 }] } });
    ok(p.status === 200 && Number(p.data?.lineas?.[0]?.cantidad_pedida) === 12 && Number(p.data?.lineas?.[0]?.costo_pactado) === 0.6,
        `${etiqueta}: borrador corregido (10 -> 12 unidades, 0.5 -> 0.6 de costo)`, p.json);
    // corregir reemplaza las líneas: la de antes ya no existe
    const linea = p.data?.lineas?.[0]?.id_detalle_orden_compra;
    ok(Boolean(linea) && linea !== oc.lineas[0].id_detalle_orden_compra, `${etiqueta}: la línea corregida es otra`, { antes: oc.lineas[0].id_detalle_orden_compra, ahora: linea });

    p = await pedir(`${url}/estado`, { metodo: "POST", cuerpo: { estado: "EMITIDA" } });
    ok(p.status === 200 && p.data?.estado === "EMITIDA", `${etiqueta}: OC emitida`, p.json);

    // --- Ya emitida: el proveedor la vio, así que no se corrige más
    p = await pedir(url);
    ok(p.data?.editable === false, `${etiqueta}: una orden emitida ya no es editable`, p.json);
    p = await pedir(`${url}/lineas`, { metodo: "PUT", cuerpo: { lineas: [{ idVariante, cantidad: 1, costoUnitario: 0.5 }] } });
    ok(p.status === 409, `${etiqueta}: corregir una orden emitida -> 409`, p.json);
    p = await pedir(`${url}/estado`, { metodo: "POST", cuerpo: { estado: "EMITIDA" } });
    ok(p.status === 409, `${etiqueta}: emitir dos veces -> 409`, p.json);
    p = await pedir(`${url}/estado`, { metodo: "POST", cuerpo: { estado: "BORRADOR" } });
    ok(p.status === 422, `${etiqueta}: volver a borrador no es un estado que se pueda pedir -> 422`, p.json);

    p = await pedir(`${url}/recepciones`, { metodo: "POST", cuerpo: { lineas: [{ idDetalleOrdenCompra: linea, cantidad: 12 }] } });
    ok(p.status === 201 && p.data?.orden?.lineas?.[0]?.cantidad_pendiente === 0, `${etiqueta}: recepción completa`, p.json);

    // --- Con mercadería dentro ya no se anula: se cierra. Y cerrada es final.
    p = await pedir(`${url}/estado`, { metodo: "POST", cuerpo: { estado: "ANULADA" } });
    ok(p.status === 409, `${etiqueta}: anular una orden con mercadería recibida -> 409`, p.json);
    p = await pedir(`${url}/estado`, { metodo: "POST", cuerpo: { estado: "CERRADA" } });
    ok(p.status === 200 && p.data?.estado === "CERRADA", `${etiqueta}: orden recibida -> CERRADA`, p.json);
    p = await pedir(`${url}/estado`, { metodo: "POST", cuerpo: { estado: "ANULADA" } });
    ok(p.status === 409, `${etiqueta}: una orden cerrada es final -> 409`, p.json);

    // comprobante del proveedor (recibo: el número lo genera el servidor)
    const hoy = new Date().toISOString().slice(0, 10);
    const enUnMes = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    p = await pedir("/compras/comprobantes", { metodo: "POST", cuerpo: { idProveedor, tipo: "00", fechaEmision: hoy, fechaVencimiento: enUnMes, subtotal0: 5 } });
    ok(p.status === 201 && p.data?.idComprobanteCompra, `${etiqueta}: recibo del proveedor registrado`, p.json);
    const idComprobante = p.data?.idComprobanteCompra;
    if (!idComprobante) return;

    // --- pagarlo (lo que no se podía hacer)
    let cuentas = (await pedir("/compras/comprobantes?limit=100")).data ?? [];
    const antes = cuentas.find((c) => c.id === idComprobante);
    ok(Number(antes?.saldo) === 5 && Number(antes?.pagado) === 0, `${etiqueta}: nace con saldo 5 y nada pagado`, antes);

    p = await pedir(`/compras/comprobantes/${idComprobante}/pagos`, { metodo: "POST", cuerpo: { idMetodoPago: metodoPago, monto: 100 } });
    ok(p.status === 409, `${etiqueta}: pagar más que el saldo -> 409`, p.json);
    p = await pedir(`/compras/comprobantes/${idComprobante}/pagos`, { metodo: "POST", cuerpo: { idMetodoPago: metodoPago, monto: 2, referencia: `REF-${vuelta}` } });
    ok(p.status === 201 && p.data?.idPagoProveedor, `${etiqueta}: pago parcial de 2`, p.json);
    cuentas = (await pedir("/compras/comprobantes?limit=100")).data ?? [];
    const medio = cuentas.find((c) => c.id === idComprobante);
    ok(Number(medio?.pagado) === 2 && Number(medio?.saldo) === 3, `${etiqueta}: queda pagado 2 y saldo 3`, medio);
    p = await pedir(`/compras/comprobantes/${idComprobante}/pagos`);
    ok(p.status === 200 && p.data?.length === 1 && p.data[0].referencia === `REF-${vuelta}`, `${etiqueta}: el pago queda listado con su referencia`, p.json);
    p = await pedir(`/compras/comprobantes/${idComprobante}/pagos`, { metodo: "POST", cuerpo: { idMetodoPago: metodoPago, monto: 3 } });
    ok(p.status === 201, `${etiqueta}: se cancela el saldo`, p.json);
    cuentas = (await pedir("/compras/comprobantes?limit=100")).data ?? [];
    const final = cuentas.find((c) => c.id === idComprobante);
    ok(Number(final?.saldo) === 0, `${etiqueta}: el comprobante queda pagado`, final);
    p = await pedir(`/compras/comprobantes/${idComprobante}/pagos`, { metodo: "POST", cuerpo: { idMetodoPago: metodoPago, monto: 1 } });
    ok(p.status === 409, `${etiqueta}: no se paga un comprobante sin saldo -> 409`, p.json);
}

/** Alta de usuarios: correo estándar y cédula repetida con mensaje que la nombra. */
async function flujoUsuarios(vuelta) {
    const etiqueta = `usuarios ${vuelta}`;
    const apellidos = `Flujos${soloLetras(unico)}${"abcdefghij"[vuelta % 10]}`;
    const identificacion = cedulaNueva();
    const clave = `Clave${unico}x${vuelta}Q`;
    let p = await pedir(`/seguridad/usuarios/correo-sugerido?nombres=Carla&apellidos=${encodeURIComponent(apellidos)}`);
    const correoEsperado = `ca${apellidos.toLowerCase()}@comercialelite.ec`;
    ok(p.status === 200 && p.data?.correo === correoEsperado, `${etiqueta}: correo estándar sugerido`, p.json);

    p = await pedir("/seguridad/usuarios", { metodo: "POST", cuerpo: { nombres: "Carla", apellidos, idTipoIdentificacion: "05", identificacion, clave, roles: ["BODEGA"] } });
    ok(p.status === 201 && p.data?.correo === correoEsperado, `${etiqueta}: usuario creado con el correo estándar`, p.json);
    const idUsuario = p.data?.idUsuario;

    // --- la cédula repetida tiene que decir de quién es, no "ya existe un registro"
    p = await pedir("/seguridad/usuarios", { metodo: "POST", cuerpo: { nombres: "Otra", apellidos: `Persona${soloLetras(unico)}`, idTipoIdentificacion: "05", identificacion, clave, roles: ["BODEGA"] } });
    ok(p.status === 409, `${etiqueta}: cédula repetida -> 409`, p.json);
    ok(p.json?.detalles?.some((d) => d.campo === "identificacion"), `${etiqueta}: el error apunta al campo identificacion`, p.json);
    ok(typeof p.json?.message === "string" && p.json.message.includes(identificacion) && /Carla/.test(JSON.stringify(p.json)),
        `${etiqueta}: el mensaje nombra la cédula y a su dueño`, p.json);

    // --- desactivar NO libera la cédula, y el mensaje lo dice
    if (idUsuario) {
        p = await pedir(`/seguridad/usuarios/${idUsuario}`, { metodo: "PATCH", cuerpo: { activo: 0 } });
        ok(p.status === 200 && p.data?.activo === false, `${etiqueta}: usuario desactivado`, p.json);
        p = await pedir("/seguridad/usuarios", { metodo: "POST", cuerpo: { nombres: "Tercera", apellidos: `Persona${soloLetras(unico)}`, idTipoIdentificacion: "05", identificacion, clave, roles: ["BODEGA"] } });
        ok(p.status === 409 && /desactivado/.test(JSON.stringify(p.json)), `${etiqueta}: avisa que el dueño está desactivado`, p.json);
    }
}

/** Cotización de la tienda: se edita, y al confirmar se elige la entrega. */
/**
 * Crea una cotizacion PENDIENTE pasando por la tienda igual que un cliente:
 * carrito -> items -> cliente (con apellidos, que es el campo nuevo) -> pedido.
 * Devuelve el id de la cotizacion, o null si la tienda no esta disponible o no
 * hay ninguna presentacion con stock suficiente.
 */
async function pedirTienda(ruta, { metodo = "GET", cuerpo } = {}) {
    try {
        const r = await fetch(`${TIENDA}${ruta}`, {
            method: metodo,
            headers: cuerpo ? { "Content-Type": "application/json" } : {},
            body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        });
        const json = await r.json().catch(() => null);
        return { status: r.status, json, data: json?.data };
    } catch {
        return { status: 0, json: null, data: null };
    }
}

async function sembrarCotizacion(vuelta) {
    const catalogo = await pedirTienda("/productos?limit=50");
    if (catalogo.status !== 200) return null;
    const pres = (catalogo.data ?? [])
        .filter((p) => !p.porPieza && !p.cortesEstandar)
        .flatMap((p) => p.presentaciones ?? [])
        .find((x) => x.disponible >= Math.max(1, x.cantidadMinima));
    if (!pres) return null;
    const carrito = await pedirTienda("/carritos", { metodo: "POST" });
    const t = carrito.data?.token;
    if (!t) return null;
    await pedirTienda(`/carritos/${t}/items`, {
        metodo: "POST",
        cuerpo: { idPresentacion: pres.idPresentacion, cantidad: Math.max(1, pres.cantidadMinima) },
    });
    await pedirTienda(`/carritos/${t}/cliente`, {
        metodo: "POST",
        cuerpo: {
            nombres: `Cotiza Flujos`,
            apellidos: `${soloLetras(unico)}${vuelta}`,
            correo: `flujos.cot.${unico.toLowerCase()}.${vuelta}@taller.ec`,
            telefono: "0999999999",
        },
    });
    const enviada = await pedirTienda(`/carritos/${t}/pedido`, {
        metodo: "POST",
        cuerpo: { observacion: `Sembrada por flujos ${unico} vuelta ${vuelta}` },
    });
    return enviada.data?.idCotizacion ?? null;
}

async function flujoCotizacion(vuelta, aDomicilio) {
    const etiqueta = `cotización ${vuelta}${aDomicilio ? " a domicilio" : " en el local"}`;
    let pendientes = (await pedir("/ventas/cotizaciones?estado=PENDIENTE&limit=50")).data ?? [];
    if (pendientes.length === 0) {
        // Sin cotizaciones pendientes este flujo se saltaba siempre, y con el
        // la eleccion de entrega (domicilio o retiro) quedaba sin probar. Se
        // siembra una desde la tienda, que es de donde nacen de verdad.
        const sembrada = await sembrarCotizacion(vuelta);
        if (!sembrada) {
            console.log(`  · ${etiqueta}: no hay cotizaciones pendientes y la tienda (${TIENDA}) no pudo sembrar una, se salta`);
            return;
        }
        pendientes = (await pedir("/ventas/cotizaciones?estado=PENDIENTE&limit=50")).data ?? [];
        ok(pendientes.length > 0, `${etiqueta}: la cotizacion sembrada en la tienda aparece como pendiente`, { sembrada });
        if (pendientes.length === 0) return;
    }
    const cot = pendientes[vuelta % pendientes.length];
    let p = await pedir(`/ventas/cotizaciones/${cot.id}`);
    ok(p.status === 200 && p.data?.editable === true, `${etiqueta}: la pendiente es editable`, p.json);
    const detalle = p.data;
    if (!detalle?.lineas?.length) return;

    // confirmar con una dirección que no es del cliente tiene que fallar
    p = await pedir(`/ventas/cotizaciones/${cot.id}/confirmar`, { metodo: "POST", cuerpo: { envio: { idDireccion: 999999999 } } });
    ok(p.status === 422, `${etiqueta}: dirección ajena -> 422`, p.json);
    p = await pedir(`/ventas/cotizaciones/${cot.id}`);
    ok(p.status === 200 && p.data?.estado === "PENDIENTE", `${etiqueta}: el rechazo no la confirmó igual`, p.json);

    let envio = null;
    if (aDomicilio) {
        const ficha = (await pedir(`/ventas/clientes/${detalle.id_cliente}`)).data;
        let idDireccion = ficha?.direcciones?.[0]?.id;
        if (!idDireccion && idCiudadSector) {
            const nueva = await pedir(`/ventas/clientes/${detalle.id_cliente}/direcciones`, {
                metodo: "POST",
                cuerpo: { idCiudad: idCiudadSector, sector: `Sector Flujos ${unico}`, callePrincipal: `Calle Flujos ${unico}` },
            });
            ok(nueva.status === 201, `${etiqueta}: dirección creada para poder enviar`, nueva.json);
            idDireccion = nueva.data?.idDireccion;
        }
        if (!idDireccion) return;
        envio = { idDireccion, costo: 3.5 };
    }
    p = await pedir(`/ventas/cotizaciones/${cot.id}/confirmar`, { metodo: "POST", cuerpo: envio ? { envio } : {} });
    ok(p.status === 201 && p.data?.idPedido, `${etiqueta}: confirmada como pedido`, p.json);
    const idPedido = p.data?.idPedido;
    if (!idPedido) return;
    p = await pedir(`/ventas/pedidos/${idPedido}`);
    ok(p.status === 200 && Boolean(p.data?.envio) === aDomicilio,
        `${etiqueta}: el pedido queda ${aDomicilio ? "con" : "sin"} envío`, p.data?.envio ?? null);
    if (aDomicilio) {
        ok(Number(p.data?.envio?.costo) === 3.5, `${etiqueta}: el costo del envío quedó registrado`, p.data?.envio);
    }
    p = await pedir(`/ventas/cotizaciones/${cot.id}/confirmar`, { metodo: "POST", cuerpo: {} });
    ok(p.status === 409, `${etiqueta}: no se confirma dos veces -> 409`, p.json);
}

if (REPETICIONES > 0) {
    seccion(`5. Flujos completos de punta a punta (${REPETICIONES} vueltas; esto SÍ escribe en la base)`);
    for (let vuelta = 1; vuelta <= REPETICIONES; vuelta++) {
        await flujoVentaMostrador(vuelta);
        await flujoCompraYPago(vuelta);
        await flujoUsuarios(vuelta);
        await flujoCotizacion(vuelta, vuelta % 2 === 0);
    }
} else {
    seccion("5. Flujos completos: omitidos (REPETICIONES=0)");
}


// ============================================================ 6. Campos que lee el panel
// Cada pantalla del panel lee nombres de campo CONCRETOS: la ficha de la orden
// de compra muestra cantidad_pendiente, la del pedido precio_final_con_iva, el
// kardex saldo_valorizado. Si la API renombra uno, el endpoint sigue
// respondiendo 200 y la pantalla se rompe en silencio: una columna vacia, un
// total en blanco. Esta seccion fija ese contrato campo por campo, para que un
// rename falle aqui y no en la cara del usuario.
//
// Se comprueba que la CLAVE exista, no que tenga valor: null y 0 son valores
// legitimos, y lo que rompe la pantalla es que la clave desaparezca.
seccion("6. Campos que lee el panel (contrato de nombres)");
{
    const primero = async (ruta) => {
        const r = await pedir(ruta);
        return Array.isArray(r.data) ? r.data[0] : r.data;
    };

    /** Comprueba, una por una, que esten las claves que la pantalla lee. */
    const tiene = (objeto, campos, etiqueta) => {
        if (!objeto) {
            console.log(`  · ${etiqueta}: sin datos para comprobar en esta corrida`);
            return;
        }
        for (const campo of campos) {
            let valor = objeto;
            let existe = true;
            for (const parte of campo.split(".")) {
                if (valor === null || valor === undefined || !Object.hasOwn(valor, parte)) {
                    existe = false;
                    break;
                }
                valor = valor[parte];
            }
            ok(existe, `${etiqueta}: ${campo}`, existe ? "" : `claves presentes: ${Object.keys(objeto).join(", ")}`);
        }
    };

    const prd = await primero("/catalogo/productos?limit=1");
    tiene(prd, ["idProducto", "codigo", "nombre", "categoria", "marca", "variantes", "formasDeVenta", "disponible", "unidad", "publicado", "requiereCompra"],
        "lista de productos");

    const ficha = prd ? await primero(`/catalogo/productos/${prd.idProducto}`) : null;
    tiene(ficha, ["idProducto", "codigo", "nombre", "categoria", "marca", "tarifaIva", "unidad", "porcentajeIva", "publicado", "ventaPorPieza",
        "cortesEstandar", "precioPorVariante", "variantes", "proveedores", "descuentosVolumen", "ofertas", "atributosDisponibles"],
        "ficha del producto");
    tiene(ficha?.variantes?.[0], ["idVariante", "sku", "caracteristicas", "stockMinimo", "activa", "stock", "presentaciones"], "variante de la ficha");
    tiene(ficha?.variantes?.[0]?.stock, ["disponible", "requiere_compra"], "stock de la variante");
    tiene(ficha?.variantes?.[0]?.presentaciones?.[0],
        ["idPresentacion", "descripcion", "factor", "cantidadMinima", "incremento", "precio", "precioConIva", "activa"], "forma de venta");

    const stock = await primero("/inventario/stock?limit=1");
    tiene(stock, ["id_variante", "id_producto", "var_sku", "caracteristicas", "unidad", "stock_fisico", "reservado", "disponible", "en_camino",
        "stock_minimo", "requiere_compra"], "inventario: stock");

    if (stock) {
        const kardex = await primero(`/inventario/variantes/${stock.id_variante}/kardex`);
        tiene(kardex, ["fecha", "movimiento", "entrada", "salida", "saldo", "saldo_valorizado", "usuario"], "inventario: kárdex");
        const lotes = await primero(`/inventario/variantes/${stock.id_variante}/lotes`);
        tiene(lotes, ["id_lote", "saldo", "reservado", "libre", "costo_unitario", "fecha_ingreso"], "inventario: lotes");
    }

    const oc = await primero("/compras/ordenes?limit=1");
    tiene(oc, ["id_orden_compra", "proveedor", "oc_fecha", "oc_fecha_entrega_esperada", "valor_pactado", "oc_estado", "estado_recepcion", "atrasada"],
        "lista de órdenes de compra");

    const fichaOc = oc ? await primero(`/compras/ordenes/${oc.id_orden_compra}`) : null;
    tiene(fichaOc, ["idOrdenCompra", "estado", "total", "fecha", "lineas", "proveedor"], "ficha de la orden");
    tiene(fichaOc?.lineas?.[0], ["id_detalle_orden_compra", "var_sku", "prd_nombre", "cantidad_pedida", "cantidad_recibida", "cantidad_pendiente",
        "costo_pactado", "unidad"], "línea de la orden");

    const comprobante = await primero("/compras/comprobantes?limit=1");
    tiene(comprobante, ["id", "numero", "proveedor", "emision", "vencimiento", "total", "saldo", "pagado", "vencida"], "facturas de proveedor");

    const prdCompra = await primero("/compras/productos?q=");
    tiene(prdCompra, ["id_producto", "prd_nombre", "prd_codigo", "categoria", "unidad", "variantes"], "buscador de productos (compra)");

    const pedido = await primero("/ventas/pedidos?limit=1");
    tiene(pedido, ["id_pedido", "fecha", "canal", "cliente", "total", "pagado", "estado"], "lista de pedidos");

    const fichaPedido = pedido ? await primero(`/ventas/pedidos/${pedido.id_pedido}`) : null;
    tiene(fichaPedido, ["id_pedido", "canal", "fecha", "cliente", "estado", "total", "cubierto", "pagado", "subtotal_0", "subtotal_gravado",
        "descuento", "iva", "lineas", "pagos", "historial", "cuentas", "comprobantes", "datosFacturacion", "id_cliente"], "ficha del pedido");
    tiene(fichaPedido?.lineas?.[0], ["prd_nombre", "var_sku", "presentacion", "cantidad", "precio_con_iva", "total_con_iva"], "línea del pedido");

    const cuenta = await primero("/ventas/cuentas-por-cobrar");
    tiene(cuenta, ["cliente", "vencimiento", "monto", "saldo", "dias_vencida"], "cuentas por cobrar");

    const prdVenta = await primero("/ventas/productos?q=");
    tiene(prdVenta, ["id_producto", "prd_nombre", "prd_codigo", "categoria", "precio_desde", "precio_hasta", "variantes", "variantes_con_stock", "formas"],
        "buscador de productos (venta)");

    const usuario = await primero("/seguridad/usuarios?limit=1");
    tiene(usuario, ["idUsuario", "correo", "empleado", "roles", "ultimoAcceso", "activo"], "lista de usuarios");

    const rol = await primero("/seguridad/roles");
    tiene(rol, ["codigo", "nombre", "permisos"], "roles");

    const permiso = await primero("/seguridad/permisos");
    tiene(permiso, ["codigo", "descripcion"], "permisos");

    const reporte = await primero("/reportes");
    tiene(reporte, ["id", "titulo"], "catálogo de reportes");
}

// ============================================================ Resumen
console.log(`\n${fallos === 0 ? "✔" : "✖"} ${pruebas - fallos} de ${pruebas} pruebas de flujo en orden.`);
if (fallos > 0) {
    console.error(`\n${fallos} fallo(s):`);
    for (const f of fallidas) console.error(`  ✖ ${f}`);
}
process.exit(fallos === 0 ? 0 : 1);
