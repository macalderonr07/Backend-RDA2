// src/controllers/tablas/usuario_rol.controller.js
// Tabla produccion.usuario_rol — controlador de LECTURA.
// Se escribe desde seguridad, al asignar roles a un usuario.
//
// De solo lectura a proposito: escribir por aca saltearia las funciones de
// negocio de la base. No conoce Sequelize —eso es del Repository
// (ARQUITECTURA.md 1.2)—: solo dice QUE tabla y QUE columnas publica.
import { RespuestaFactory } from "../../factories/respuesta.factory.js";
import * as repo from "../../repositories/tabla.repository.js";

/** Nombre de la tabla en la base. */
const TABLA = "USUARIO_ROL";

/** Columnas que se publican, en el orden de la tabla. */
const COLUMNAS = [
    "idUsuario",
    "idRol",
];

/** Clave primaria (COMPUESTA: idUsuario + idRol). */
const CLAVE = "idUsuario";

/** GET /api/v1/tablas/usuario_rol — listado paginado (?page, ?limit, ?orden, ?dir). */
export async function listar(req, res, next) {
    try {
        const { filas, total } = await repo.listar({
            tabla: TABLA,
            columnas: COLUMNAS,
            clave: CLAVE,
            limit: req.paginacion.limit,
            offset: req.paginacion.offset,
            orden: req.paginacion.orden,
            dir: req.paginacion.dir,
        });
        res.status(200).json(RespuestaFactory.exito(filas, RespuestaFactory.paginacion(req.paginacion, total)));
    } catch (err) {
        next(err);
    }
}

// Sin /:id a proposito: la clave de esta tabla es compuesta
// (idUsuario + idRol), asi que un solo valor en la ruta no
// identifica una fila. Se consulta por el listado.
