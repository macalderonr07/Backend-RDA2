// src/middlewares/cabeceras.js
// Cabeceras de seguridad de las respuestas. Esta API solo devuelve JSON, asi
// que no hace falta una politica de contenido completa (no sirve HTML ni
// ejecuta scripts); si hacen falta son estas cuatro, y cada una tapa algo
// concreto:
//
//  - X-Content-Type-Options: nosniff — el navegador respeta el
//    Content-Type que se declara y no adivina. Sin esto, una respuesta con
//    datos del usuario podria interpretarse como HTML o como script si alguien
//    consigue que se abra en una pestaña.
//  - Referrer-Policy: no-referrer — una URL de esta API puede llevar un id en
//    la ruta; sin esta cabecera ese id viaja en el Referer a cualquier sitio
//    externo al que se navegue despues.
//  - Cross-Origin-Resource-Policy: same-site — impide que otra pagina incruste
//    estas respuestas como recurso (lo que permitiria leerlas por canales
//    laterales). CORS decide quien puede PEDIR; esto, quien puede INCRUSTAR.
//  - Cache-Control: no-store en todo lo que no sea publico — las respuestas
//    llevan datos del negocio y van con un token; no deben quedar en la cache
//    del navegador ni en un proxy intermedio.
//
// X-Frame-Options y la CSP se quedan fuera a proposito: protegen paginas HTML,
// y las de esta aplicacion las sirve GitHub Pages, no esta API.
const PUBLICAS = ["/api/v1/salud"];

export function cabecerasSeguridad(req, res, next) {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "no-referrer");
    res.set("Cross-Origin-Resource-Policy", "same-site");
    if (!PUBLICAS.includes(req.path)) res.set("Cache-Control", "no-store");
    next();
}
