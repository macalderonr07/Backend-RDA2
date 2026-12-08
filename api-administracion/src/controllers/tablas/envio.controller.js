// src/controllers/tablas/envio.controller.js
// Tabla produccion.envio — controlador de LECTURA.
// Se escribe desde ventas, al elegir entrega a domicilio en el pedido o la cotizacion.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "envio", modelo: m.Envio });
