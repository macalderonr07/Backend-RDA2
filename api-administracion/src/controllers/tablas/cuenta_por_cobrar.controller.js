// src/controllers/tablas/cuenta_por_cobrar.controller.js
// Tabla produccion.cuenta_por_cobrar — controlador de LECTURA.
// Se escribe desde ventas: la crea la facturacion a credito; su saldo lo mueven los abonos.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "cuenta_por_cobrar", modelo: m.CuentaPorCobrar });
