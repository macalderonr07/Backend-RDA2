// src/controllers/tablas/auditoria.controller.js
// Tabla produccion.auditoria — controlador de LECTURA.
// Se escribe desde SOLO INSERCION: la escriben los disparadores de auditoria. No se edita ni se borra.
//
// De solo lectura a proposito: escribir por aca saltearia las funciones de
// negocio de la base. No conoce Sequelize —eso es del Repository
// (ARQUITECTURA.md 1.2)—: solo dice QUE tabla y QUE columnas publica.
import { RespuestaFactory } from "../../factories/respuesta.factory.js";
import * as repo from "../../repositories/tabla.repository.js";
import { AppError } from "../../utils/AppError.js";

/** Nombre de la tabla en la base. */
const TABLA = "AUDITORIA";

/** Columnas que se publican, en el orden de la tabla.
 *  Fuera: valoresAnteriores, valoresNuevos (CLOB: un listado no es lugar para un texto largo). */
const COLUMNAS = [
    "idAuditoria",
    "fechahora",
    "tabla",
    "operacion",
    "idRegistro",
    "idUsuario",
    "usuarioBd",
];

/** Clave primaria. */
const CLAVE = "idAuditoria";

/** GET /api/v1/tablas/auditoria — listado paginado (?page, ?limit, ?orden, ?dir). */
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

/** GET /api/v1/tablas/auditoria/:id — un registro por su clave. */
export async function obtener(req, res, next) {
    try {
        const id = Number(req.params.id);
        const fila = await repo.obtener({ tabla: TABLA, columnas: COLUMNAS, id });
        if (!fila) throw new AppError(`No existe el registro de auditoria con identificador ${req.params.id}`, 404);
        res.status(200).json(RespuestaFactory.exito(fila));
    } catch (err) {
        next(err);
    }
}
