// src/repositories/tabla.repository.js
// Repository de LECTURA de una tabla cualquiera del esquema.
//
// Es el unico lugar que conoce Sequelize para esto, y por eso existe: la
// arquitectura del proyecto dice que ni los controladores ni las rutas tocan
// los modelos (ARQUITECTURA.md 1.2). Los controladores por tabla le dicen QUE
// tabla y QUE columnas publican; de aqui en adelante es cosa del ORM.
//
// Solo lee. No hay crear, actualizar ni eliminar, y no es que falten: escribir
// una fila sin pasar por la funcion de negocio de la base (un pago sin
// fn_registrar_pago) dejaria el dato sin validar el saldo y sin bitacora. Las
// escrituras entran por el modulo de cada documento.
import { m } from "../models/index.js";
import { AppError } from "../utils/AppError.js";

// Mapa nombre de tabla -> modelo, armado de los modelos mismos: cuando se
// agrega una tabla al modelo, aparece aqui sola.
//
// Se usa modelo.tableName y NO getTableName(): con un esquema configurado
// —y aqui lo esta, define.schema = PRODUCCION— getTableName() devuelve un
// objeto { tableName, schema, delimiter }, asi que el mapa quedaba con claves
// inservibles y TODAS las tablas respondian "no tiene modelo". tableName es
// siempre la cadena.
const POR_TABLA = new Map(Object.values(m).map((modelo) => [modelo.tableName, modelo]));

function modeloDe(tabla) {
    const modelo = POR_TABLA.get(tabla);
    // Si pasa esto es un error de programacion, no del cliente: un controlador
    // nombro una tabla que el modelo no tiene.
    if (!modelo) throw new AppError(`La tabla ${tabla} no tiene modelo de Sequelize`, 500);
    return modelo;
}

/**
 * Orden pedido por el cliente, si es una de las columnas que la tabla publica;
 * si no, por su clave. Un ?orden= con cualquier cosa no es un error: se ignora
 * y se devuelve el orden estable, igual que en el resto de los listados.
 */
function ordenDe(columnas, clave, orden, dir) {
    const sentido = dir === "desc" ? "DESC" : "ASC";
    return columnas.includes(orden) ? [[orden, sentido]] : [[clave, "ASC"]];
}

/** Listado paginado. Devuelve las filas planas y el total para la paginacion. */
export async function listar({ tabla, columnas, clave, limit, offset, orden, dir }) {
    const { rows, count } = await modeloDe(tabla).findAndCountAll({
        attributes: columnas,
        order: ordenDe(columnas, clave, orden, dir),
        limit,
        offset,
    });
    return { filas: rows.map((fila) => fila.get({ plain: true })), total: count };
}

/** Una fila por su clave primaria, o null si no existe. */
export async function obtener({ tabla, columnas, id }) {
    const fila = await modeloDe(tabla).findByPk(id, { attributes: columnas });
    return fila ? fila.get({ plain: true }) : null;
}
