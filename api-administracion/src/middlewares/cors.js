// src/middlewares/cors.js
// CORS con origen explicito por entorno: solo los origenes de CLIENT_ORIGIN
// (separados por coma). Sin CLIENT_ORIGIN no se habilita ningun origen cruzado.
//
// No existe comodin: "*" no es un origen y se descarta de la lista. env.js
// ademas falla al arrancar si CLIENT_ORIGIN lo trae, en cualquier entorno, para
// que el error se vea en el arranque y no quede una API abierta por descuido.
//
// Los origenes loopback (localhost/127.0.0.1 en cualquier puerto) se permiten
// SOLO con NODE_ENV=development explicito, para que el front funcione desde
// cualquier servidor local (http.server, Live Server...) sin tocar el .env.
// Cualquier otro valor, incluido NODE_ENV sin definir, los rechaza: el Origin
// lo elige quien hace la peticion, no el servidor, asi que aceptarlo en un
// servidor publico habilitaria a cualquier pagina servida en el localhost de
// un visitante. Un control de seguridad tiene que fallar cerrado.
import cors from "cors";

const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function setupCors(origenes, permitirLoopback = false) {
    const lista = (origenes ?? "")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean)
        .filter((o) => o !== "*");

    return cors({
        // Sin cabecera Origin no hay peticion cruzada que proteger (curl, otro
        // servidor): CORS solo gobierna al navegador, y el navegador siempre la manda.
        origin: (origen, listo) =>
            listo(null, !origen || lista.includes(origen) || (permitirLoopback && LOOPBACK.test(origen))),
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization", "X-Correlation-Id"],
        exposedHeaders: ["X-Correlation-Id"],
    });
}
