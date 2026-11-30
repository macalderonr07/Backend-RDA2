// src/middlewares/cors.js
// CORS con origen explicito por entorno. Sin CLIENT_ORIGIN no se habilita ningun
// origen cruzado (seguro por defecto); "*" solo si se pide a proposito, y env.js
// lo rechaza cuando NODE_ENV=production.
//
// Los origenes loopback (localhost/127.0.0.1 en cualquier puerto) se permiten
// SOLO fuera de produccion, para que el front funcione desde cualquier servidor
// local (http.server, Live Server...) sin tocar el .env. En produccion no: el
// Origin lo elige quien hace la peticion, no el servidor, asi que aceptarlo
// habilitaria a cualquier pagina servida en el localhost de un visitante.
import cors from "cors";

const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function setupCors(origenes, permitirLoopback = false) {
    const lista = (origenes ?? "")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);

    return cors({
        origin: lista.includes("*")
            ? "*"
            : (origen, listo) =>
                  // Sin cabecera Origin no hay peticion cruzada que proteger (curl, otro
                  // servidor): CORS solo gobierna al navegador, y el navegador siempre la manda.
                  listo(null, !origen || lista.includes(origen) || (permitirLoopback && LOOPBACK.test(origen))),
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        // Authorization: la administracion se autentica con Bearer (JWT)
        allowedHeaders: ["Content-Type", "Authorization", "X-Correlation-Id"],
        exposedHeaders: ["X-Correlation-Id"],
    });
}
