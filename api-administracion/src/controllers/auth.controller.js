// src/controllers/auth.controller.js
import { RespuestaFactory } from "../factories/respuesta.factory.js";
import { emitirToken } from "../middlewares/autenticacion.js";
import { cambiarClave, perfil, registrarAcceso, usuarioParaIngreso } from "../repositories/auth.repository.js";
import { AppError } from "../utils/AppError.js";
import { crearHashClave, HASH_SENUELO, verificarClave } from "../utils/clave.js";

// Mismo mensaje para correo inexistente, clave errada o usuario inactivo: no
// se revela que correos existen. El tiempo tambien es el mismo (senuelo).
const INGRESO_INVALIDO = "Correo o clave incorrectos";

// Contador de fallos con ventana de tiempo, compartido por los dos topes de
// abajo. En memoria: basta para un solo proceso de la API (con varios, iria a
// la base o a un almacen compartido, como Redis).
const VENTANA_MS = 15 * 60 * 1000;
function contador() {
    const fallos = new Map(); // clave -> [marcas de tiempo]
    return (clave) => {
        const ahora = Date.now();
        const lista = (fallos.get(clave) ?? []).filter((t) => ahora - t < VENTANA_MS);
        fallos.set(clave, lista);
        return {
            cuantos: lista.length,
            sumar: () => lista.push(ahora),
            limpiar: () => fallos.delete(clave),
        };
    };
}

// Cambio de clave: con una sesion abierta (un equipo sin bloquear) alguien
// podria probar claves actuales. Tras 5 fallos en 15 minutos se bloquea el
// cambio y se cierra la sesion.
const INTENTOS = { maximo: 5 };
const fallosCambio = contador();

/**
 * Fuerza bruta en el INGRESO. Dos decisiones que no son obvias:
 *
 * 1. Se cuenta por IP y NO por correo. Contar por correo permitiria bloquear a
 *    una persona real fallando su correo adrede: una denegacion de servicio
 *    contra ella. Por IP, el que se frena es quien esta probando.
 *
 * 2. Pasado el tope NO se le cierra la puerta a la clave CORRECTA: se la frena.
 *    En este negocio todo el personal sale por la misma IP publica, asi que
 *    bloquear la IP dejaria a la tienda entera afuera por los errores de una
 *    persona —y eso es exactamente lo que buscaria alguien que quiera hacer
 *    daño sin saber ninguna clave—. Con el freno, probar claves al azar se
 *    vuelve inviable (una por segundo y pico, contra un hash scrypt que ya
 *    cuesta) y quien sabe su clave entra igual, solo un segundo mas tarde.
 */
const INGRESO = { maximo: Number.parseInt(process.env.INGRESO_MAX_FALLOS ?? "", 10) || 10, frenoMs: 1000 };
const fallosIngreso = contador();
const DEMASIADOS_INGRESOS = "Demasiados intentos fallidos desde esta conexión. Espera unos minutos y vuelve a intentarlo.";

export async function ingresar(req, res, next) {
    try {
        const { correo, clave } = req.body;
        const porIp = fallosIngreso(req.ip ?? "sin-ip");
        const frenado = porIp.cuantos >= INGRESO.maximo;
        if (frenado) await new Promise((listo) => setTimeout(listo, INGRESO.frenoMs));
        const usuario = await usuarioParaIngreso(correo);
        const claveOk = await verificarClave(clave, usuario?.hashClave ?? HASH_SENUELO);
        const exito = Boolean(usuario && usuario.activo && claveOk);
        // queda en la bitacora de la base (pr_log SEGURIDAD/LOGIN_FALLIDO con la IP)
        await registrarAcceso(correo, exito, req.ip);
        if (!exito) {
            porIp.sumar();
            // 429 en vez de 401 cuando ya hay demasiados: le dice al que lo
            // intenta que el problema es el ritmo, sin revelar nada de la cuenta
            throw new AppError(frenado ? DEMASIADOS_INGRESOS : INGRESO_INVALIDO, frenado ? 429 : 401);
        }
        porIp.limpiar();
        const datos = await perfil(usuario.idUsuario);
        if (!datos) throw new AppError(INGRESO_INVALIDO, 401);
        res.status(200).json(RespuestaFactory.exito({ token: emitirToken(datos), usuario: datos }));
    } catch (err) {
        next(err);
    }
}

export function yo(req, res) {
    res.status(200).json(RespuestaFactory.exito(req.usuario));
}

export async function cambiarMiClave(req, res, next) {
    try {
        const { claveActual, claveNueva } = req.body;
        const id = req.usuario.idUsuario;
        if (fallosCambio(id).cuantos >= INTENTOS.maximo) {
            throw new AppError("Demasiados intentos con una clave actual incorrecta. Vuelve a iniciar sesión y espera 15 minutos.", 429);
        }
        const usuario = await usuarioParaIngreso(req.usuario.correo);
        if (!(await verificarClave(claveActual, usuario?.hashClave ?? HASH_SENUELO))) {
            fallosCambio(id).sumar();
            await registrarAcceso(req.usuario.correo, false, req.ip); // queda en la bitacora como intento fallido
            const quedan = INTENTOS.maximo - fallosCambio(id).cuantos;
            if (quedan <= 0) throw new AppError("Demasiados intentos con una clave actual incorrecta. Vuelve a iniciar sesión y espera 15 minutos.", 429);
            throw new AppError("La clave actual no es correcta", 422, [
                { campo: "claveActual", mensaje: `La clave actual no es correcta (te quedan ${quedan} intento${quedan === 1 ? "" : "s"})` },
            ]);
        }
        if (claveNueva === claveActual) {
            throw new AppError("La clave nueva debe ser distinta de la actual", 422, [{ campo: "claveNueva", mensaje: "La clave nueva debe ser distinta de la actual" }]);
        }
        const local = req.usuario.correo.split("@")[0].toLowerCase();
        if (local.length >= 4 && claveNueva.toLowerCase().includes(local)) {
            throw new AppError("La clave no debe contener tu correo", 422, [{ campo: "claveNueva", mensaje: "La clave no debe contener tu correo" }]);
        }
        await cambiarClave(id, await crearHashClave(claveNueva));
        fallosCambio(id).limpiar();
        // 204: el token con el que se pidio el cambio ya no vale (huella vieja);
        // el usuario vuelve a ingresar con la clave nueva, igual que sus otros equipos
        res.status(204).send();
    } catch (err) {
        next(err);
    }
}
