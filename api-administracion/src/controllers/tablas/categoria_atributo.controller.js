// src/controllers/tablas/categoria_atributo.controller.js
// Tabla produccion.categoria_atributo — controlador de LECTURA.
// Se escribe desde catalogo, al decir que atributos usa una categoria.//
// Clave compuesta (idCategoria + idAtributo): no hay un :id que identifique una
// fila, asi que esta tabla solo publica el listado.
//
// Por aca no se escribe a proposito: saltearia las funciones de negocio de la
// base. Ver src/controllers/tablas/_fabrica.js.
import { m } from "../../models/index.js";
import { controladorTabla } from "./_fabrica.js";

export default controladorTabla({ tabla: "categoria_atributo", modelo: m.CategoriaAtributo });
