// src/controllers/tablas/tipo_comprobante.controller.js
// Tabla produccion.tipo_comprobante — controlador de LECTURA.
// Se escribe desde catalogo fijo del SRI.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "tipo_comprobante", modelo: m.TipoComprobante });
