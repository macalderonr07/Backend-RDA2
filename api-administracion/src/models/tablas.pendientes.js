// src/models/tablas.pendientes.js
// Modelos de las tablas de PRODUCCION que el archivo generado todavía no tiene,
// porque se generó antes de las migraciones que las crearon (18 y 25) y
// `npm run modelos` necesita una base en marcha para volver a correr.
//
// Están escritos a mano, con los tipos y las claves copiados del DDL de esas
// migraciones y comprobados contra el diccionario de datos de la base en
// producción (all_tab_columns). Cuando se vuelva a correr el generador, estas
// cuatro aparecerán en tablas.generado.js y este archivo se puede borrar.
//
// Se mantienen aparte y no dentro del archivo generado a propósito: ese dice
// "no editar a mano" y lo próximo que haga el generador lo reescribe entero.
import { DataTypes } from "sequelize";

/** Define las tablas que faltan en el generado y las agrega al mismo objeto. */
export function definirPendientes(sequelize) {
    const m = {};

    // Cotizaciones de la tienda (migración 25): ventas por confirmar, que no
    // reservan stock. El personal las ajusta y las confirma como pedido.
    m.Cotizacion = sequelize.define(
        "Cotizacion",
        {
            idCotizacion: { type: DataTypes.INTEGER, field: "ID_COTIZACION", primaryKey: true, autoIncrement: true },
            idCliente: { type: DataTypes.INTEGER, field: "ID_CLIENTE", allowNull: false },
            idCanalVenta: { type: DataTypes.STRING(3), field: "ID_CANAL_VENTA", allowNull: false },
            observacion: { type: DataTypes.STRING(300), field: "COT_OBSERVACION" },
            fecha: { type: DataTypes.DATE, field: "COT_FECHA", allowNull: false },
            vence: { type: DataTypes.DATE, field: "COT_VENCE", allowNull: false },
            estado: { type: DataTypes.STRING(12), field: "COT_ESTADO", allowNull: false },
            idPedido: { type: DataTypes.INTEGER, field: "ID_PEDIDO" },
            idUsuarioConfirma: { type: DataTypes.INTEGER, field: "ID_USUARIO_CONFIRMA" },
            confirmada: { type: DataTypes.DATE, field: "COT_CONFIRMADA" },
        },
        { tableName: "COTIZACION" }
    );

    m.CotizacionLinea = sequelize.define(
        "CotizacionLinea",
        {
            idCotizacionLinea: { type: DataTypes.INTEGER, field: "ID_COTIZACION_LINEA", primaryKey: true, autoIncrement: true },
            idCotizacion: { type: DataTypes.INTEGER, field: "ID_COTIZACION", allowNull: false },
            idPresentacion: { type: DataTypes.INTEGER, field: "ID_PRESENTACION", allowNull: false },
            cantidad: { type: DataTypes.DECIMAL(12, 3), field: "COL_CANTIDAD", get() { const v = this.getDataValue("cantidad"); return v == null ? null : Number(v); }, allowNull: false },
            idLote: { type: DataTypes.INTEGER, field: "ID_LOTE" },
        },
        { tableName: "COTIZACION_LINEA" }
    );

    // Buzón de salida del catálogo (migración 18): qué productos hay que
    // reconstruir en la caché de Redis. Lo escriben disparadores de la base y lo
    // consume (y vacía) el worker de la API de la tienda.
    m.CatalogoCambio = sequelize.define(
        "CatalogoCambio",
        {
            idCambio: { type: DataTypes.INTEGER, field: "ID_CAMBIO", primaryKey: true, autoIncrement: true },
            idProducto: { type: DataTypes.INTEGER, field: "ID_PRODUCTO", allowNull: false },
            origen: { type: DataTypes.STRING(30), field: "CAM_ORIGEN", allowNull: false },
            fecha: { type: DataTypes.DATE, field: "CAM_FECHA", allowNull: false },
        },
        { tableName: "CATALOGO_CAMBIO" }
    );

    // Reloj del buzón: una sola fila (id_reloj = 1) con la marca del último
    // barrido, para no releer cambios ya procesados.
    m.CatalogoReloj = sequelize.define(
        "CatalogoReloj",
        {
            idReloj: { type: DataTypes.INTEGER, field: "ID_RELOJ", primaryKey: true },
            ultimo: { type: DataTypes.DATE, field: "ULTIMO", allowNull: false },
        },
        { tableName: "CATALOGO_RELOJ" }
    );

    return m;
}
