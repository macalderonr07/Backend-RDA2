// src/middlewares/ritmo.js
// Tope de peticiones por minuto y por IP, para las rutas que son un IMAN DE
// RASPADO: /tablas publica 121 endpoints de solo lectura que, juntos, son la
// base entera. Con un token valido —el de un empleado, o uno robado— se puede
// barrer todo tan rapido como el servidor conteste. El permiso dice QUE puede
// leer alguien; esto, a QUE RITMO.
//
// Por que aqui y no en toda la API: el sitio natural de un limitador es el
// proxy (Caddy, en despliegue/Caddyfile), que corta antes de que la peticion
// llegue a Node. Pero el modulo rate_limit de Caddy no viene en su build
// estandar: habria que armar una imagen propia. Hasta que eso pase se limita en
// la aplicacion la superficie que lo necesita de verdad, y no todas las rutas,
// porque un tope global que no estorbe al panel —que dispara varias peticiones
// por pantalla— seria tan alto que no limitaria nada.
//
// En memoria: alcanza para un solo proceso de la API. Con varios iria a Redis,
// igual que el resto del estado compartido.
const VENTANA_MS = 60 * 1000;

/**
 * maximo: peticiones por minuto y por IP. El valor por defecto es generoso a
 * proposito —una persona usando el panel no se le acerca— y aun asi corta en
 * seco a quien pida las 71 tablas pagina por pagina.
 */
export function limitarRitmo(maximo = Number.parseInt(process.env.RITMO_MAX_POR_MINUTO ?? "", 10) || 1000) {
    const visitas = new Map(); // ip -> [marcas de tiempo]
    return (req, res, next) => {
        const ip = req.ip ?? "sin-ip";
        const ahora = Date.now();
        const recientes = (visitas.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
        if (recientes.length >= maximo) {
            // Retry-After en segundos: le dice al cliente honesto cuanto esperar
            const esperar = Math.ceil((VENTANA_MS - (ahora - recientes[0])) / 1000);
            res.set("Retry-After", String(esperar));
            return res.status(429).json({
                status: "error",
                message: `Demasiadas consultas seguidas. Espera ${esperar} segundo(s) y vuelve a intentarlo.`,
            });
        }
        recientes.push(ahora);
        visitas.set(ip, recientes);
        // La limpieza va con el uso: sin esto, un servidor de meses acumula una
        // entrada por cada IP que paso alguna vez.
        if (visitas.size > 5000) {
            for (const [otra, marcas] of visitas) {
                if (marcas.every((t) => ahora - t >= VENTANA_MS)) visitas.delete(otra);
            }
        }
        next();
    };
}
