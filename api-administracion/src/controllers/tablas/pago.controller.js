// src/controllers/tablas/pago.controller.js
// Tabla produccion.pago — controlador de LECTURA.
// Se escribe desde ventas (POST /ventas/pedidos/:id/pagos, fn_registrar_pago): valida el saldo y deja bitacora.
//
// De solo lectura a proposito: escribir por aca saltearia las funciones de
// negocio de la base. No conoce Sequelize —eso es del Repository
// (ARQUITECTURA.md 1.2)—: solo dice QUE tabla y QUE columnas publica.
import { RespuestaFactory } from "../../factories/respuesta.factory.js";
import * as repo from "../../repositories/tabla.repository.js";
import { AppError } from "../../utils/AppError.js";

/** Nombre de la tabla en la base. */
const TABLA = "PAGO";

/** Columnas que se publican, en el orden de la tabla. */
const COLUMNAS = [
    "idPago",
    "idPedido",
    "idMetodoPago",
    "monto",
    "fechahora",
    "referencia",
    "estado",
    "idUsuarioRegistra",
];

/** Clave primaria. */
const CLAVE = "idPago";

/** GET /api/v1/tablas/pago — listado paginado (?page, ?limit, ?orden, ?dir). */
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

/** GET /api/v1/tablas/pago/:id — un registro por su clave. */
export async function obtener(req, res, next) {
    try {
        const id = Number(req.params.id);
        const fila = await repo.obtener({ tabla: TABLA, columnas: COLUMNAS, id });
        if (!fila) throw new AppError(`No existe el registro de pago con identificador ${req.params.id}`, 404);
        res.status(200).json(RespuestaFactory.exito(fila));
    } catch (err) {
        next(err);
    }
}
