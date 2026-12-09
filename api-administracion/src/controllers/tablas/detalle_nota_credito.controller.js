// src/controllers/tablas/detalle_nota_credito.controller.js
// Tabla produccion.detalle_nota_credito — controlador de LECTURA.
// Se escribe desde facturacion, al emitir la nota de credito.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "detalle_nota_credito", modelo: m.DetalleNotaCredito });
