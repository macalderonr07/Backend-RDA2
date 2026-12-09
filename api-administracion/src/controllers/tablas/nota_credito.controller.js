// src/controllers/tablas/nota_credito.controller.js
// Tabla produccion.nota_credito — controlador de LECTURA.
// Se escribe desde facturacion (notas de credito al cliente).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "nota_credito", modelo: m.NotaCredito });
