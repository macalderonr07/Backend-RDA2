// pruebas/unitarias.test.mjs — pruebas UNITARIAS de la API de la tienda
// (npm test)
//
// Con node:test + node:assert, el ejecutor que trae Node: estas piezas no
// necesitan Oracle ni Redis. Lo que sí los necesita (catálogo, carrito, stock)
// se prueba en scripts/humo.mjs contra la base de verdad, porque simular la
// caché probaría el simulador.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { caracteristicasDe, colorDe, tallaDe } from "../src/utils/caracteristicas.js";
import { crearHashClave, HASH_SENUELO, verificarClave } from "../src/utils/clave.js";
import { AppError } from "../src/utils/AppError.js";
import { RespuestaFactory } from "../src/factories/respuesta.factory.js";
import { cabecerasSeguridad } from "../src/middlewares/cabeceras.js";
import { LIMITE_MAXIMO, LIMITE_POR_DEFECTO, paginacion, reglasPaginacion } from "../src/middlewares/paginacion.js";

describe("caracteristicasDe: leer lo que LISTAGG armó en la vista", () => {
    it("convierte el texto de la vista en datos", () => {
        assert.deepEqual(caracteristicasDe("Color: Negro, Grosor: 1.2 mm"), {
            Color: "Negro",
            Grosor: "1.2 mm",
        });
    });

    it("un atributo cuyo valor lleva coma no parte el siguiente", () => {
        // El separador es ", " y el de atributo ": ", así que "1,2 mm" aguanta.
        assert.deepEqual(caracteristicasDe("Color: Negro, Grosor: 1,2 mm"), {
            Color: "Negro",
            Grosor: "1,2 mm",
        });
    });

    it("sin características (producto sin atributos) devuelve un objeto vacío", () => {
        assert.deepEqual(caracteristicasDe(null), {});
        assert.deepEqual(caracteristicasDe(undefined), {});
        assert.deepEqual(caracteristicasDe(""), {});
    });

    it("ignora los pedazos que no tienen la forma 'Atributo: valor'", () => {
        assert.deepEqual(caracteristicasDe("Negro, Color: Azul"), { Color: "Azul" });
    });

    it("colorDe y tallaDe devuelven null cuando ese atributo no está", () => {
        assert.equal(colorDe("Color: Café"), "Café");
        assert.equal(colorDe("Grosor: 1.2 mm"), null);
        assert.equal(tallaDe("Talla: 38"), "38");
        assert.equal(tallaDe("Color: Negro"), null);
    });

    it("el frontend puede filtrar por un atributo que se agregue mañana", () => {
        // Es el motivo de que esto sea genérico: la base manda los atributos.
        const c = caracteristicasDe("Color: Negro, Acabado: Mate, Origen: Nacional");
        assert.deepEqual(Object.keys(c), ["Color", "Acabado", "Origen"]);
    });
});

describe("clave: el cliente de la tienda se autentica igual que el panel", () => {
    it("la clave correcta verifica y una parecida no", async () => {
        const hash = await crearHashClave("Clave-Cliente-1");
        assert.equal(await verificarClave("Clave-Cliente-1", hash), true);
        assert.equal(await verificarClave("clave-cliente-1", hash), false);
    });

    it("el señuelo es un hash de un valor aleatorio: ninguna clave lo abre", async () => {
        // Se compara contra él cuando el correo no tiene cuenta, para que el
        // login tarde lo mismo y no se puedan descubrir correos por tiempos.
        assert.match(HASH_SENUELO, /^scrypt\$/);
        assert.equal(await verificarClave("", HASH_SENUELO), false);
        assert.equal(await verificarClave("cliente", HASH_SENUELO), false);
    });

    it("un hash corrupto o de otro algoritmo no verifica, y no revienta", async () => {
        assert.equal(await verificarClave("x", "bcrypt$10$sal$hash"), false);
        assert.equal(await verificarClave("x", "no-es-un-hash"), false);
        assert.equal(await verificarClave("x", null), false);
    });
});

describe("RespuestaFactory y AppError: el contrato que lee la tienda", () => {
    it("un éxito lleva status y data, y meta solo si hay", () => {
        assert.deepEqual(RespuestaFactory.exito({ codigo: "CE-1" }), {
            status: "success",
            data: { codigo: "CE-1" },
        });
        assert.equal(RespuestaFactory.exito([], { totalItems: 0 }).meta.totalItems, 0);
    });

    it("AppError marca el error como operacional y guarda su status", () => {
        const e = new AppError("No hay stock", 409);
        assert.equal(e.statusCode, 409);
        assert.equal(e.isOperational, true);
    });
});

describe("cabecerasSeguridad: las cuatro cabeceras y la excepcion de salud", () => {
    const correr = (ruta) => {
        const puestas = {};
        const res = { set: (k, v) => (puestas[k] = v) };
        let siguio = false;
        cabecerasSeguridad({ path: ruta }, res, () => (siguio = true));
        return { puestas, siguio };
    };

    it("una ruta con datos lleva las cuatro, incluida no-store", () => {
        const { puestas, siguio } = correr("/api/v1/productos");
        assert.equal(siguio, true);
        assert.equal(puestas["X-Content-Type-Options"], "nosniff");
        assert.equal(puestas["Referrer-Policy"], "no-referrer");
        assert.equal(puestas["Cross-Origin-Resource-Policy"], "same-site");
        assert.equal(puestas["Cache-Control"], "no-store");
    });

    it("salud NO lleva no-store: no hay datos que proteger y se consulta mucho", () => {
        const { puestas } = correr("/api/v1/salud");
        assert.equal(puestas["X-Content-Type-Options"], "nosniff");
        assert.equal(puestas["Cache-Control"], undefined);
    });

    it("X-Frame-Options y la CSP se quedan fuera a proposito", () => {
        // Protegen paginas HTML; las de esta aplicacion las sirve GitHub Pages,
        // no esta API, que solo devuelve JSON. Queda escrito para que nadie las
        // agregue "por completar la lista" creyendo que faltan.
        const { puestas } = correr("/api/v1/productos");
        assert.equal(puestas["X-Frame-Options"], undefined);
        assert.equal(puestas["Content-Security-Policy"], undefined);
    });
});

describe("paginacion: ?page y ?limit se validan y se convierten", () => {
    // Las reglas son de express-validator; correrlas aquí prueba de paso la
    // sutileza que explica el comentario del middleware: en Express 5 req.query
    // se vuelve a parsear en cada acceso, así que los toInt() NO quedan ahí y
    // hay que leerlos con matchedData().
    const correr = async (query) => {
        const req = { query, body: {}, params: {}, headers: {}, cookies: {} };
        const errores = [];
        for (const regla of reglasPaginacion) {
            const r = await regla.run(req);
            errores.push(...r.array());
        }
        if (errores.length) return { errores };
        paginacion(req, {}, () => {});
        return { paginacion: req.paginacion };
    };

    it("sin parámetros usa la primera página y el límite por defecto", async () => {
        const { paginacion: p } = await correr({});
        assert.deepEqual(p, { page: 1, limit: LIMITE_POR_DEFECTO, offset: 0 });
    });

    it("el offset se calcula a partir de la página, y son números, no textos", async () => {
        const { paginacion: p } = await correr({ page: "3", limit: "10" });
        assert.deepEqual(p, { page: 3, limit: 10, offset: 20 });
        assert.equal(typeof p.page, "number");
        assert.equal(typeof p.limit, "number");
    });

    it("hay un techo: nadie puede pedir la tabla entera en una petición", async () => {
        assert.equal((await correr({ limit: String(LIMITE_MAXIMO) })).paginacion.limit, LIMITE_MAXIMO);
        assert.equal((await correr({ limit: String(LIMITE_MAXIMO + 1) })).errores.length, 1);
    });

    it("una página inválida se rechaza en vez de llegar a la consulta", async () => {
        for (const page of ["0", "-1", "abc", "1; DROP TABLE"]) {
            assert.equal((await correr({ page })).errores.length, 1, `pasó page=${page}`);
        }
    });
});
