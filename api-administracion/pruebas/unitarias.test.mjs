// pruebas/unitarias.test.mjs — pruebas UNITARIAS de la API de administración
// (npm test)
//
// Corren con el ejecutor que trae Node (node:test + node:assert): no hace falta
// Jest ni una base de datos. Solo se prueba aquí lo que NO necesita Oracle; lo
// demás vive en los guiones de integración (humo, flujos, contrato), porque
// simular Oracle probaría el simulador y no el sistema.
//
// Qué se cubre y por qué: el hash de las claves (si se rompe, nadie entra o
// entra cualquiera), el dígito verificador de la cédula, las expresiones que
// comparte con el frontend, la forma de las respuestas —que es el contrato que
// lee el panel— y el tope de peticiones.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { crearHashClave, HASH_SENUELO, verificarClave } from "../src/utils/clave.js";
import { cedulaValida, identificacionValida, PATRONES, regex } from "../src/utils/patrones.js";
import { AppError } from "../src/utils/AppError.js";
import { RespuestaFactory } from "../src/factories/respuesta.factory.js";
import { limitarRitmo } from "../src/middlewares/ritmo.js";

describe("clave: hash con scrypt", () => {
    it("la clave correcta verifica y una parecida no", async () => {
        const hash = await crearHashClave("Clave-De-Prueba-1");
        assert.equal(await verificarClave("Clave-De-Prueba-1", hash), true);
        assert.equal(await verificarClave("clave-de-prueba-1", hash), false);
        assert.equal(await verificarClave("Clave-De-Prueba-2", hash), false);
        assert.equal(await verificarClave("", hash), false);
    });

    it("dos hashes de la MISMA clave son distintos (sal por clave)", async () => {
        const a = await crearHashClave("La-Misma-Clave-1");
        const b = await crearHashClave("La-Misma-Clave-1");
        assert.notEqual(a, b);
        // y los dos verifican: la sal va dentro del hash
        assert.equal(await verificarClave("La-Misma-Clave-1", a), true);
        assert.equal(await verificarClave("La-Misma-Clave-1", b), true);
    });

    it("el hash es autodescriptivo: algoritmo y costo, para poder subirlo luego", async () => {
        const [algoritmo, n, r, p] = (await crearHashClave("Otra-Clave-Mas-1")).split("$");
        assert.equal(algoritmo, "scrypt");
        assert.equal(Number(n) >= 16384, true);
        assert.equal(Number(r), 8);
        assert.equal(Number(p), 1);
    });

    it("un hash con otro algoritmo o corrupto no verifica, y no revienta", async () => {
        assert.equal(await verificarClave("x", "bcrypt$10$sal$hash"), false);
        assert.equal(await verificarClave("x", "no-es-un-hash"), false);
        assert.equal(await verificarClave("x", ""), false);
        assert.equal(await verificarClave("x", null), false);
    });

    it("el señuelo es un hash válido que ninguna clave abre", async () => {
        // Se usa cuando el correo no tiene cuenta, para que el login tarde lo
        // mismo y no se pueda averiguar qué correos existen midiendo tiempos.
        assert.match(HASH_SENUELO, /^scrypt\$/);
        assert.equal(await verificarClave("", HASH_SENUELO), false);
        assert.equal(await verificarClave("admin", HASH_SENUELO), false);
    });
});

describe("cedulaValida: dígito verificador ecuatoriano", () => {
    it("acepta una cédula correcta y rechaza la misma con otro verificador", () => {
        assert.equal(cedulaValida("1710034065"), true);
        assert.equal(cedulaValida("1710034064"), false);
    });

    it("rechaza provincias inexistentes y tercer dígito >= 6", () => {
        assert.equal(cedulaValida("0010034065"), false);
        assert.equal(cedulaValida("2510034065"), false);
        assert.equal(cedulaValida("1760034065"), false);
    });

    it("rechaza lo que no son diez dígitos", () => {
        assert.equal(cedulaValida("171003406"), false);
        assert.equal(cedulaValida("17100340651"), false);
        assert.equal(cedulaValida("17100340A5"), false);
    });
});

describe("identificacionValida: segun el tipo del SRI", () => {
    // OJO con el contrato: devuelve null cuando la identificacion es VALIDA y
    // el mensaje de error cuando no. Es lo que el controlador necesita (el
    // mensaje ya viene listo para el usuario), pero se lee al revés de lo que
    // sugiere el nombre, asi que conviene tenerlo escrito en una prueba.
    const valida = (tipo, valor) => identificacionValida(tipo, valor) === null;

    it("05 es cedula: se le exige el digito verificador", () => {
        assert.equal(valida("05", "1710034065"), true);
        assert.match(identificacionValida("05", "1710034064"), /digito verificador|dígito verificador/);
    });

    it("04 es RUC: trece digitos que terminan en 001", () => {
        assert.equal(valida("04", "1710034065001"), true);
        assert.equal(valida("04", "1710034065002"), false);
        assert.equal(valida("04", "1710034065"), false);
    });

    it("06 es pasaporte: de 5 a 20 mayusculas o digitos, sin verificador", () => {
        assert.equal(valida("06", "AB1234567"), true);
        assert.equal(valida("06", "ab12345"), false, "las minusculas no pasan");
        assert.equal(valida("06", "AB12"), false, "menos de cinco tampoco");
    });

    it("07 (consumidor final) solo admite los trece nueves", () => {
        assert.equal(valida("07", "9999999999999"), true);
        assert.equal(valida("07", "1710034065"), false);
    });

    it("un tipo que no se conoce no se da por bueno: 3 a 20 y sin rarezas", () => {
        assert.equal(valida("08", "ABC-123"), true);
        assert.equal(valida("08", "AB"), false);
        assert.equal(valida("08", "con minusculas"), false);
    });
});

describe("PATRONES: las mismas expresiones que valida el navegador", () => {
    it("el patrón de clave exige largo, mayúscula, minúscula y número", () => {
        const p = regex("clave");
        assert.equal(p.test("Clave-Larga-1"), true);
        assert.equal(p.test("corta1A"), false);
        assert.equal(p.test("todaminuscula1"), false);
        assert.equal(p.test("TODAMAYUSCULA1"), false);
        assert.equal(p.test("SinNumerosAqui"), false);
    });

    it("el patrón de correo acepta uno normal y rechaza uno sin dominio", () => {
        const p = regex("correo");
        assert.equal(p.test("admin@comercialelite.ec"), true);
        assert.equal(p.test("admin@"), false);
        assert.equal(p.test("admin"), false);
    });

    it("cada patrón publica su mensaje, que es lo que ve el usuario", () => {
        for (const [nombre, p] of Object.entries(PATRONES)) {
            assert.equal(typeof p.mensaje, "string", `${nombre} sin mensaje`);
            assert.equal(p.mensaje.length > 0, true, `${nombre} con mensaje vacío`);
        }
    });

    it("pedir un patrón que no existe falla claro, no devuelve undefined", () => {
        assert.throws(() => regex("no-existe"));
    });
});

describe("RespuestaFactory: el contrato que lee el panel", () => {
    it("un éxito lleva status y data, y meta solo si hay", () => {
        assert.deepEqual(RespuestaFactory.exito({ id: 1 }), { status: "success", data: { id: 1 } });
        assert.deepEqual(RespuestaFactory.exito([], { totalItems: 0 }), {
            status: "success",
            data: [],
            meta: { totalItems: 0 },
        });
    });

    it("un error lleva el mensaje, y los detalles por campo solo si hay", () => {
        assert.deepEqual(RespuestaFactory.error("No se pudo"), { status: "error", message: "No se pudo" });
        const conDetalles = RespuestaFactory.error("Datos inválidos", [{ campo: "nombre", mensaje: "obligatorio" }]);
        assert.equal(conDetalles.detalles[0].campo, "nombre");
    });
});

describe("AppError: los errores que el manejador sabe traducir", () => {
    it("marca el error como operacional y guarda su status", () => {
        const e = new AppError("No existe", 404);
        assert.equal(e.statusCode, 404);
        assert.equal(e.isOperational, true);
        assert.equal(e.message, "No existe");
    });

    it("un Error cualquiera NO es operacional (se responde 500 sin filtrar nada)", () => {
        assert.notEqual(new Error("algo interno").isOperational, true);
    });
});

describe("limitarRitmo: tope de peticiones por IP", () => {
    const correr = (limitar, ip) =>
        new Promise((listo) => {
            const cabeceras = {};
            let status = 200;
            const res = {
                setHeader: (k, v) => (cabeceras[k] = v),
                set: (k, v) => (cabeceras[k] = v),
                getHeader: (k) => cabeceras[k],
                status(c) {
                    status = c;
                    return res;
                },
                json: (cuerpo) => listo({ status, cabeceras, cuerpo, paso: false }),
                end: () => listo({ status, cabeceras, paso: false }),
            };
            limitar({ ip, app: { get: () => false } }, res, () => listo({ status, cabeceras, paso: true }));
        });

    it("deja pasar lo que cabe en el tope y corta lo demás con 429", async () => {
        const limitar = limitarRitmo(2);
        assert.equal((await correr(limitar, "9.9.9.1")).paso, true);
        assert.equal((await correr(limitar, "9.9.9.1")).paso, true);
        const cortada = await correr(limitar, "9.9.9.1");
        assert.equal(cortada.paso, false);
        assert.equal(cortada.status, 429);
    });

    it("el tope es por IP: otra conexión no queda castigada", async () => {
        const limitar = limitarRitmo(1);
        await correr(limitar, "9.9.9.2");
        assert.equal((await correr(limitar, "9.9.9.2")).paso, false);
        assert.equal((await correr(limitar, "9.9.9.3")).paso, true);
    });

    it("el 429 responde con el mismo contrato que el resto de la API", async () => {
        const limitar = limitarRitmo(1);
        await correr(limitar, "9.9.9.4");
        const cortada = await correr(limitar, "9.9.9.4");
        assert.equal(cortada.cuerpo?.status, "error");
        assert.match(cortada.cuerpo?.message ?? "", /intentarlo/);
    });
});
