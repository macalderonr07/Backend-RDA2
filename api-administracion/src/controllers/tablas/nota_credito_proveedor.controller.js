// src/controllers/tablas/nota_credito_proveedor.controller.js
// Tabla produccion.nota_credito_proveedor — controlador de LECTURA.
// Se escribe desde compras (notas de credito del proveedor).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "nota_credito_proveedor", modelo: m.NotaCreditoProveedor });
