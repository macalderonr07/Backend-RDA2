// src/controllers/tablas/detalle_orden_compra.controller.js
// Tabla produccion.detalle_orden_compra — controlador de LECTURA.
// Se escribe desde compras: las lineas nacen con la orden y se reemplazan
// desde ella misma (ver el modulo de compras), nunca fila por fila.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "detalle_orden_compra", modelo: m.DetalleOrdenCompra });
