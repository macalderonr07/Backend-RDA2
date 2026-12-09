// src/controllers/tablas/comprobante_compra.controller.js
// Tabla produccion.comprobante_compra — controlador de LECTURA.
// Se escribe desde compras (POST /compras/comprobantes, fn_registrar_comprobante_compra).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "comprobante_compra", modelo: m.ComprobanteCompra });
