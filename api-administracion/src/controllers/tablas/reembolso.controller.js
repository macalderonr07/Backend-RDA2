// src/controllers/tablas/reembolso.controller.js
// Tabla produccion.reembolso — controlador de LECTURA.
// Se escribe desde facturacion, al devolver un pago.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "reembolso", modelo: m.Reembolso });
