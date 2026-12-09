// src/controllers/tablas/lote.controller.js
// Tabla produccion.lote — controlador de LECTURA.
// Se escribe desde inventario: los crea la recepcion de compra (fn_recepcionar_compra) con su costo real.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "lote", modelo: m.Lote });
