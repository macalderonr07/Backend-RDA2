// src/controllers/tablas/movimiento_inventario.controller.js
// Tabla produccion.movimiento_inventario — controlador de LECTURA.
// Se escribe desde SOLO INSERCION: cada movimiento es un hecho del karde (recepcion, venta, ajuste). No se edita.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "movimiento_inventario", modelo: m.MovimientoInventario });
