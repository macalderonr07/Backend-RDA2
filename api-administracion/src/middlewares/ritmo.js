// src/middlewares/ritmo.js
// Tope de peticiones por minuto y por IP, para las rutas que son un IMAN DE
// RASPADO: /tablas publica 121 endpoints de solo lectura que, juntos, son la
// base entera. Con un token valido —el de un empleado, o uno robado— se puede
// barrer todo tan rapido como el servidor conteste. El permiso dice QUE puede
// leer alguien; esto, a QUE RITMO.
//
// POR QUE express-rate-limit Y NO UN CONTADOR PROPIO. Habia uno escrito a mano,
// de treinta lineas, y funcionaba. Se cambio por tres razones concretas:
//
//  1. CodeQL marca como vulnerabilidad ALTA una ruta que autoriza sin limitar,
//     y su regla reconoce las librerias conocidas, no un middleware propio. Con
//     el contador a mano la alerta quedaba roja para siempre, y un check rojo
//     permanente enseña a ignorar los checks.
//  2. El contador propio vivia en la memoria de UN proceso: con dos procesos de
//     la API el tope real era el doble. Esta libreria admite un almacen
//     compartido (Redis, que el proyecto ya usa) cambiando una linea.
//  3. Manda las cabeceras RateLimit-* del borrador de la IETF, asi que un
//     cliente honesto sabe cuanto le queda antes de que se le corte. Y de paso
//     hacen comprobable que la ruta ESTE limitada: basta una peticion y mirar
//     la cabecera. El contador propio solo se podia probar por dentro, asi que
//     si alguien quitaba el router.use() ninguna prueba se enteraba.
//
// No trae dependencias propias, que era el reparo para meterla.
//
// Donde deberia estar, a futuro: en el proxy (Caddy, despliegue/Caddyfile), que
// corta antes de que la peticion llegue a Node. Su modulo rate_limit no viene en
// el build estandar, asi que habria que armar una imagen propia.
import { rateLimit } from "express-rate-limit";
import { RespuestaFactory } from "../factories/respuesta.factory.js";

/**
 * maximo: peticiones por minuto y por IP. El valor por defecto es generoso a
 * proposito —una persona usando el panel no se le acerca— y aun asi corta en
 * seco a quien pida las 71 tablas pagina por pagina.
 */
export function limitarRitmo(maximo = Number.parseInt(process.env.RITMO_MAX_POR_MINUTO ?? "", 10) || 1000) {
    return rateLimit({
        windowMs: 60 * 1000,
        limit: maximo,
        // draft-6: cabeceras separadas (RateLimit-Limit, -Remaining, -Reset).
        // Las de los borradores 7 y 8 juntan todo en una sola cabecera, mas
        // dificil de leer de un vistazo y de comprobar.
        standardHeaders: "draft-6",
        legacyHeaders: false,
        // La respuesta sigue el mismo contrato que el resto de la API
        // ({ status, message }), para que el panel la muestre como cualquier otro
        // error y no como un caso aparte.
        handler: (req, res) => {
            const esperar = Math.ceil((res.getHeader("RateLimit-Reset") ?? 60) / 1);
            res.status(429).json(
                RespuestaFactory.error(`Demasiadas consultas seguidas. Espera ${esperar} segundo(s) y vuelve a intentarlo.`)
            );
        },
    });
}
