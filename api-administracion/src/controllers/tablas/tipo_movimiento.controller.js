// src/controllers/tablas/tipo_movimiento.controller.js
// Tabla produccion.tipo_movimiento — controlador de LECTURA.
// Se escribe desde catalogo fijo de la base (COM, VEN, AJP, AJN, INI...).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "tipo_movimiento", modelo: m.TipoMovimiento });
