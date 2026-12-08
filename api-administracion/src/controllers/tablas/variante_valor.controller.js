// src/controllers/tablas/variante_valor.controller.js
// Tabla produccion.variante_valor — controlador de LECTURA.
// Se escribe desde catalogo, al definir color y talla de una variante.//
// Clave compuesta (idVariante + idAtributo): no hay un :id que identifique una
// fila, asi que esta tabla solo publica el listado.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "variante_valor", modelo: m.VarianteValor });
