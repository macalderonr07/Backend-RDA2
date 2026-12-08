// src/controllers/tablas/combo_componente.controller.js
// Tabla produccion.combo_componente — controlador de LECTURA.
// Se escribe desde catalogo, al armar los componentes de un combo.//
// Clave compuesta (idCombo + idProducto): no hay un :id que identifique una
// fila, asi que esta tabla solo publica el listado.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "combo_componente", modelo: m.ComboComponente });
