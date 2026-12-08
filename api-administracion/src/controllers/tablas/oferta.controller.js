// src/controllers/tablas/oferta.controller.js
// Tabla produccion.oferta — controlador de LECTURA.
// Se escribe desde catalogo (ofertas por producto o presentacion).
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "oferta", modelo: m.Oferta });
