// src/controllers/tablas/pago_proveedor.controller.js
// Tabla produccion.pago_proveedor — controlador de LECTURA.
// Se escribe desde compras (POST /compras/comprobantes/:id/pagos, fn_registrar_pago_proveedor).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "pago_proveedor", modelo: m.PagoProveedor });
