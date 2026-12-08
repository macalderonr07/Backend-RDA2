// src/controllers/tablas/detalle_movimiento.controller.js
// Tabla produccion.detalle_movimiento — controlador de LECTURA.
// Se escribe desde SOLO INSERCION: las lineas del movimiento, por la misma razon.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "detalle_movimiento", modelo: m.DetalleMovimiento });
