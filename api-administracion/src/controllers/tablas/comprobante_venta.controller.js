// src/controllers/tablas/comprobante_venta.controller.js
// Tabla produccion.comprobante_venta — controlador de LECTURA.
// Se escribe desde facturacion (POST /ventas/pedidos/:id/factura, fn_emitir_comprobante).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "comprobante_venta", modelo: m.ComprobanteVenta });
