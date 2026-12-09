// src/controllers/tablas/empresa.controller.js
// Tabla produccion.empresa — controlador de LECTURA.
// Se escribe desde datos de la empresa emisora (se cargan al instalar la base).
//
// De solo lectura a proposito: escribir por aca saltearia las funciones de
// negocio de la base. No conoce Sequelize —eso es del Repository
// (ARQUITECTURA.md 1.2)—: solo dice QUE tabla y QUE columnas publica.
import { RespuestaFactory } from "../../factories/respuesta.factory.js";
import * as repo from "../../repositories/tabla.repository.js";
import { AppError } from "../../utils/AppError.js";

/** Nombre de la tabla en la base. */
const TABLA = "EMPRESA";

/** Columnas que se publican, en el orden de la tabla. */
const COLUMNAS = [
    "idEmpresa",
    "ruc",
    "razonSocial",
    "nombreComercial",
    "eslogan",
    "correo",
    "telefono",
    "idDireccionMatriz",
    "diasDevolucion",
    "ambienteSri",
    "maxConsumidorFinal",
];

/** Clave primaria. */
const CLAVE = "idEmpresa";

/** GET /api/v1/tablas/empresa — listado paginado (?page, ?limit, ?orden, ?dir). */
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

/** GET /api/v1/tablas/empresa/:id — un registro por su clave. */
export async function obtener(req, res, next) {
    try {
        const id = Number(req.params.id);
        const fila = await repo.obtener({ tabla: TABLA, columnas: COLUMNAS, id });
        if (!fila) throw new AppError(`No existe el registro de empresa con identificador ${req.params.id}`, 404);
        res.status(200).json(RespuestaFactory.exito(fila));
    } catch (err) {
        next(err);
    }
}
