/*==============================================================*/
/* Migracion: EDITAR UN PEDIDO PENDIENTE (antes de cobrarlo)    */
/*                                                              */
/* Un pedido en PEN ya reservo stock, asi que corregir una      */
/* cantidad no era un UPDATE a detalle_pedido: habia que        */
/* liberar la reserva vieja, validar de nuevo y volver a        */
/* reservar. Hasta ahora no se podia, y la unica salida era     */
/* cancelar el pedido y rehacerlo con otro numero.              */
/*                                                              */
/* Como la reserva es IMPLICITA (v_stock_variante resta lo      */
/* pendiente y v_pieza_libre resta las piezas reservadas; no    */
/* hay tabla de reservas), borrar las lineas ya la libera. Lo   */
/* que faltaba era poder rearmarlas con las MISMAS reglas que   */
/* al crear: precio y oferta vigentes, minimos, incrementos,    */
/* descuento por volumen, piezas de cuero y cortes de fibra.    */
/*                                                              */
/* Para no tener dos copias de esas reglas, el cuerpo que       */
/* llenaba las lineas sale de fn_crear_pedido a un              */
/* procedimiento (pr_armar_lineas_pedido) que ahora usan las    */
/* dos funciones. fn_crear_pedido conserva su firma y su        */
/* comportamiento: solo delega.                                 */
/*                                                              */
/* Lo que fn_editar_pedido NO hace:                             */
/*  - no toca pedidos que ya salieron de PEN (pagados,          */
/*    facturados, despachados, entregados o cancelados);        */
/*  - no toca pedidos con algun pago registrado, aunque sea     */
/*    parcial: ahi ya hay dinero de por medio y corresponde una */
/*    devolucion, no una edicion;                               */
/*  - no deshace un corte de fibra ya hecho. Cortar es fisico:  */
/*    si una linea de cortes estandar se quita, la pieza no se  */
/*    vuelve a pegar, queda libre en inventario con su medida.  */
/*                                                              */
/* Se puede correr mas de una vez.                              */
/*==============================================================*/
SET DEFINE OFF
SET SERVEROUTPUT ON
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
ALTER SESSION SET CURRENT_SCHEMA = produccion;

/* Bloquea en orden las variantes que toca un juego de lineas: serializa las
   reservas (que dos cajeros no vendan dos veces el mismo stock).
   Oracle no admite FOR UPDATE cuando el filtro usa JSON_TABLE (ORA-01786), asi
   que primero se resuelven los ids y despues se bloquean uno por uno. */
CREATE OR REPLACE PROCEDURE pr_bloquear_variantes(p_lineas IN CLOB) IS
    v_variantes SYS.ODCINUMBERLIST;
    v_dummy     NUMBER;
BEGIN
    SELECT DISTINCT v.id_variante BULK COLLECT INTO v_variantes
    FROM variante v
    WHERE v.id_variante IN (SELECT pr.id_variante
                            FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (id_presentacion NUMBER PATH '$.id_presentacion')) j
                            JOIN presentacion pr ON pr.id_presentacion = j.id_presentacion)
    ORDER BY v.id_variante;
    FOR i IN 1 .. v_variantes.COUNT LOOP
        SELECT id_variante INTO v_dummy FROM variante WHERE id_variante = v_variantes(i) FOR UPDATE;
    END LOOP;
END pr_bloquear_variantes;
/

/* Llena las lineas de un pedido que YA existe y valida que el stock alcance.
   Es el cuerpo que tenia fn_crear_pedido despues de crear la cabecera: vive
   aqui para que crear y editar apliquen exactamente las mismas reglas.
   El pedido debe venir sin lineas (al editar se borran antes). */
CREATE OR REPLACE PROCEDURE pr_armar_lineas_pedido(p_pedido IN NUMBER, p_canal IN VARCHAR2, p_lineas IN CLOB,
                                                   p_vendedor IN NUMBER DEFAULT NULL) IS
    v_n          NUMBER;
    v_desc       NUMBER;
    v_lista      NUMBER;
    v_base       NUMBER;
    v_desc_pre   presentacion.pre_descripcion%TYPE;
    v_minima     NUMBER;
    v_incremento NUMBER;
    v_regla      NUMBER;
    v_pieza      NUMBER;
    v_sku        variante.var_sku%TYPE;
    v_tarifa     producto.id_tarifa_iva%TYPE;
    v_precio     NUMBER;
    v_pct_iva    NUMBER;
    v_pct_ofe    NUMBER;
    v_desc_corte NUMBER;
BEGIN
    -- Cada línea puede traer un descuento en monto o, mejor, el valor final
    -- pactado con el cliente (con IVA): la base calcula el descuento
    FOR r IN (SELECT j.id_presentacion, j.cantidad, NVL(j.descuento, 0) AS descuento, j.valor_final, j.id_lote
              FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (
                       id_presentacion NUMBER PATH '$.id_presentacion',
                       cantidad        NUMBER PATH '$.cantidad',
                       descuento       NUMBER PATH '$.descuento',
                       valor_final     NUMBER PATH '$.valor_final',
                       id_lote         NUMBER PATH '$.id_lote')) j) LOOP
        BEGIN
            SELECT pre.pre_descripcion, pre.pre_cantidad_minima, pre.pre_incremento, v.var_sku, p.id_tarifa_iva, pv.precio, t.tiv_porcentaje,
                   NVL(ov.ofe_porcentaje, 0)
              INTO v_desc_pre, v_minima, v_incremento, v_sku, v_tarifa, v_precio, v_pct_iva, v_pct_ofe
            FROM presentacion pre
            JOIN variante v   ON v.id_variante = pre.id_variante
            JOIN producto p   ON p.id_producto = v.id_producto
            JOIN tarifa_iva t ON t.id_tarifa_iva = p.id_tarifa_iva
            JOIN v_precio_vigente pv ON pv.id_presentacion = pre.id_presentacion
            LEFT JOIN v_oferta_vigente ov ON ov.id_producto = p.id_producto
            WHERE pre.id_presentacion = r.id_presentacion
              AND pre.pre_activa = 1 AND v.var_activa = 1;
        EXCEPTION WHEN NO_DATA_FOUND THEN
            pr_error('La presentación ' || r.id_presentacion || ' no está disponible para la venta');
        END;
        IF r.cantidad < v_minima THEN
            pr_error('La compra mínima de ' || v_sku || ' (' || v_desc_pre || ') es ' || v_minima);
        END IF;
        -- Incremento de venta: el cuero por pie2 va de 0.25 en 0.25, lo demás en enteros
        IF MOD(r.cantidad, v_incremento) <> 0 THEN
            pr_error(v_sku || ' (' || v_desc_pre || ') se vende en múltiplos de '
                     || RTRIM(TO_CHAR(v_incremento, 'FM9999990.999'), '.')
                     || ': ' || RTRIM(TO_CHAR(r.cantidad, 'FM9999990.999'), '.') || ' no es válido');
        END IF;
        v_desc := r.descuento;
        IF r.valor_final IS NOT NULL THEN
            -- se negocia desde el precio que ya tiene la oferta
            v_lista := ROUND(r.cantidad * v_precio, 2) - ROUND(r.cantidad * v_precio * v_pct_ofe / 100, 2);
            v_base  := fn_base_desde_final(r.valor_final, v_pct_iva, 1);
            IF v_base > v_lista THEN
                pr_error('El valor pactado (' || r.valor_final || ') supera el precio de lista de ' || v_sku || ' ('
                         || (v_lista + ROUND(v_lista * v_pct_iva / 100, 2)) || '); la negociación solo baja el precio');
            END IF;
            v_desc := v_lista - v_base;
        END IF;
        IF v_desc > 0 AND p_canal = 'WEB' THEN
            pr_error('Los descuentos negociados solo se permiten en tienda o WhatsApp, no en el e-commerce');
        END IF;
        INSERT INTO detalle_pedido (id_pedido, id_presentacion, dpe_cantidad, dpe_precio_unitario, dpe_descuento,
                                    id_tarifa_iva, id_usuario_descuento, id_lote_reservado)
        VALUES (p_pedido, r.id_presentacion, r.cantidad, v_precio, v_desc, v_tarifa,
                CASE WHEN v_desc > 0 THEN p_vendedor END, r.id_lote);
    END LOOP;

    -- Descuento por volumen: como la oferta, lo asigna la base, nunca el cliente.
    -- Se mide lo que lleva el pedido de cada PRODUCTO (todas sus tallas y
    -- colores, en unidad base) y se toma el escalón más alto alcanzado. Las
    -- líneas negociadas no lo reciben: el valor pactado lo reemplaza.
    FOR r IN (SELECT d.id_detalle_pedido, v.id_producto
              FROM detalle_pedido d
              JOIN presentacion pr ON pr.id_presentacion = d.id_presentacion
              JOIN variante v      ON v.id_variante      = pr.id_variante
              WHERE d.id_pedido = p_pedido AND d.dpe_descuento = 0) LOOP
        SELECT MAX(dv.id_descuento_volumen) KEEP (DENSE_RANK LAST ORDER BY dv.dvo_cantidad_minima)
          INTO v_regla
        FROM descuento_volumen dv
        WHERE dv.id_producto = r.id_producto
          AND dv.dvo_activo = 1
          AND dv.dvo_cantidad_minima <= (SELECT SUM(x.dpe_cantidad * px.pre_factor)
                                         FROM detalle_pedido x
                                         JOIN presentacion px ON px.id_presentacion = x.id_presentacion
                                         JOIN variante vx     ON vx.id_variante     = px.id_variante
                                         WHERE x.id_pedido = p_pedido AND vx.id_producto = r.id_producto);
        IF v_regla IS NOT NULL THEN
            UPDATE detalle_pedido SET id_descuento_volumen = v_regla
            WHERE id_detalle_pedido = r.id_detalle_pedido;
        END IF;
    END LOOP;

    -- Una pieza solo tiene sentido en productos por pieza: en el resto se ignora
    UPDATE detalle_pedido d SET d.id_lote_reservado = NULL
    WHERE d.id_pedido = p_pedido AND d.id_lote_reservado IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM presentacion pr
                      JOIN variante v ON v.id_variante = pr.id_variante
                      JOIN producto p ON p.id_producto = v.id_producto
                      WHERE pr.id_presentacion = d.id_presentacion AND p.prd_venta_por_pieza = 1);

    -- Cortes estándar (fibra de caucho en planchas): cada unidad pedida es UNA
    -- pieza física de la medida exacta de la presentación. Una línea de N
    -- unidades se separa en N líneas de 1, y cada una reserva su pieza; si no
    -- hay una suelta de esa medida, fn_cortar_estandar corta en cascada la
    -- pieza libre más pequeña que alcanza (24 -> 12 -> 6 -> 2 -> 1), con kárdex.
    FOR r IN (SELECT d.*, pr.pre_factor, pr.id_variante, v.var_sku, p.id_unidad_medida AS unidad
              FROM detalle_pedido d
              JOIN presentacion pr ON pr.id_presentacion = d.id_presentacion
              JOIN variante v      ON v.id_variante      = pr.id_variante
              JOIN producto p      ON p.id_producto      = v.id_producto
              WHERE d.id_pedido = p_pedido AND p.prd_cortes_estandar = 1
              ORDER BY pr.pre_factor DESC, d.id_detalle_pedido) LOOP
        IF r.dpe_cantidad <> TRUNC(r.dpe_cantidad) THEN
            pr_error(r.var_sku || ' se vende por piezas enteras: ' || r.dpe_cantidad || ' no es válido');
        END IF;
        IF r.id_lote_reservado IS NOT NULL AND r.dpe_cantidad > 1 THEN
            pr_error('Una pieza elegida de ' || r.var_sku || ' es una sola unidad: pida cantidad 1 por pieza');
        END IF;
        v_desc_corte := TRUNC(r.dpe_descuento / r.dpe_cantidad, 2);
        -- la pieza elegida aun no cuenta como reservada por esta misma linea
        -- (si no, fn_cortar_estandar la veria ocupada y no podria cortarla)
        UPDATE detalle_pedido SET id_lote_reservado = NULL WHERE id_detalle_pedido = r.id_detalle_pedido;
        FOR k IN 1 .. r.dpe_cantidad LOOP
            v_pieza := fn_cortar_estandar(r.id_variante, r.pre_factor, 'Corte para el pedido ' || p_pedido,
                                          CASE WHEN k = 1 THEN r.id_lote_reservado END);
            IF v_pieza IS NULL THEN
                pr_error('No hay fibra suficiente de ' || r.var_sku || ' para ' || r.dpe_cantidad || ' pieza(s) de '
                         || r.pre_factor || ' ' || r.unidad || ' (ninguna pieza libre alcanza para cortarla)');
            END IF;
            IF k = 1 THEN
                UPDATE detalle_pedido
                   SET dpe_cantidad = 1,
                       dpe_descuento = r.dpe_descuento - v_desc_corte * (r.dpe_cantidad - 1),
                       id_lote_reservado = v_pieza
                WHERE id_detalle_pedido = r.id_detalle_pedido;
            ELSE
                INSERT INTO detalle_pedido (id_pedido, id_presentacion, dpe_cantidad, dpe_precio_unitario, dpe_descuento,
                                            id_tarifa_iva, id_usuario_descuento, id_oferta, id_descuento_volumen,
                                            id_lote_reservado)
                VALUES (p_pedido, r.id_presentacion, 1, r.dpe_precio_unitario, v_desc_corte,
                        r.id_tarifa_iva, r.id_usuario_descuento, r.id_oferta, r.id_descuento_volumen, v_pieza);
            END IF;
        END LOOP;
    END LOOP;

    -- Productos que se venden por pieza (cuero): cada línea sale de UNA pieza
    -- y esa pieza queda RESERVADA para el pedido (detalle_pedido.id_lote_reservado),
    -- así nadie más puede comprar la misma banda mientras el pedido esté pendiente.
    -- Si el cliente eligió la banda, se valida; si no, la base toma la más pequeña
    -- LIBRE que alcanza (las líneas grandes primero, para que quepan).
    FOR r IN (SELECT d.id_detalle_pedido, d.id_lote_reservado, dv.id_variante, dv.cantidad_base,
                     v.var_sku, p.id_unidad_medida AS unidad
              FROM detalle_pedido d
              JOIN v_detalle_pedido_valor dv ON dv.id_detalle_pedido = d.id_detalle_pedido
              JOIN variante v ON v.id_variante = dv.id_variante
              JOIN producto p ON p.id_producto = v.id_producto
              WHERE d.id_pedido = p_pedido AND p.prd_venta_por_pieza = 1
              ORDER BY CASE WHEN d.id_lote_reservado IS NULL THEN 1 ELSE 0 END, dv.cantidad_base DESC) LOOP
        IF r.id_lote_reservado IS NOT NULL THEN
            SELECT COUNT(*) INTO v_n FROM lote WHERE id_lote = r.id_lote_reservado AND id_variante = r.id_variante;
            IF v_n = 0 THEN
                pr_error('La pieza ' || r.id_lote_reservado || ' no es de ' || r.var_sku);
            END IF;
        ELSE
            SELECT MIN(pl.id_lote) KEEP (DENSE_RANK FIRST ORDER BY pl.libre, pl.fecha_ingreso, pl.id_lote)
              INTO v_pieza
            FROM v_pieza_libre pl
            WHERE pl.id_variante = r.id_variante AND pl.libre >= r.cantidad_base;
            IF v_pieza IS NULL THEN
                pr_error('Ninguna pieza libre de ' || r.var_sku || ' alcanza para ' || r.cantidad_base || ' ' || r.unidad
                         || ' (los retazos no se juntan y las bandas de otros pedidos pendientes están reservadas)');
            END IF;
            UPDATE detalle_pedido SET id_lote_reservado = v_pieza WHERE id_detalle_pedido = r.id_detalle_pedido;
        END IF;
    END LOOP;
    -- Ninguna pieza puede quedar reservada por encima de lo que mide
    FOR r IN (SELECT pl.id_lote, pl.lot_codigo_proveedor, pl.saldo, pl.libre, v.var_sku
              FROM v_pieza_libre pl
              JOIN variante v ON v.id_variante = pl.id_variante
              WHERE pl.libre < 0
                AND pl.id_lote IN (SELECT id_lote_reservado FROM detalle_pedido WHERE id_pedido = p_pedido)) LOOP
        pr_error('La pieza ' || NVL(r.lot_codigo_proveedor, TO_CHAR(r.id_lote)) || ' de ' || r.var_sku
                 || ' no alcanza: mide ' || RTRIM(TO_CHAR(r.saldo, 'FM9999990.999'), '.')
                 || ' y otros pedidos pendientes ya tienen reservada parte o toda la pieza');
    END LOOP;

    -- Con este pedido ya reservado, ninguna variante puede quedar con disponible negativo
    FOR r IN (SELECT s.var_sku, s.disponible, s.unidad
              FROM v_stock_variante s
              WHERE s.disponible < 0
                AND s.id_variante IN (SELECT id_variante FROM v_detalle_pedido_valor WHERE id_pedido = p_pedido)) LOOP
        pr_error('Stock insuficiente para ' || r.var_sku || ': faltan ' || (-r.disponible) || ' ' || r.unidad);
    END LOOP;
END pr_armar_lineas_pedido;
/

/* Misma firma y mismo comportamiento de siempre: ahora delega el armado de las
   lineas en pr_armar_lineas_pedido, que comparte con fn_editar_pedido. */
CREATE OR REPLACE FUNCTION fn_crear_pedido(p_cliente IN NUMBER, p_canal IN VARCHAR2, p_lineas IN CLOB,
                                           p_vendedor IN NUMBER DEFAULT NULL,
                                           p_observacion IN VARCHAR2 DEFAULT NULL)
RETURN NUMBER IS
    v_pedido  NUMBER;
    v_usuario NUMBER;
    v_n       NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_n
    FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (id_presentacion NUMBER PATH '$.id_presentacion'));
    IF p_lineas IS NULL OR v_n = 0 THEN
        pr_error('El pedido no tiene líneas');
    END IF;

    -- Quién registra: el vendedor en tienda/WhatsApp. En la web no hay usuario
    -- interno: el pedido lo pide el nodo e-commerce, que ya validó la cuenta
    -- del cliente (en el historial queda sin usuario)
    IF p_canal = 'WEB' THEN
        SELECT COUNT(*) INTO v_n FROM cliente WHERE id_cliente = p_cliente;
        IF v_n = 0 THEN
            pr_error('El cliente ' || p_cliente || ' no existe');
        END IF;
    ELSE
        IF p_vendedor IS NULL THEN
            pr_error('Las ventas del canal ' || p_canal || ' requieren vendedor');
        END IF;
        fn_exigir_permiso(p_vendedor, 'VENTA_REGISTRAR');
        v_usuario := p_vendedor;
    END IF;

    pr_bloquear_variantes(p_lineas);

    INSERT INTO pedido (id_cliente, id_canal_venta, id_empleado_vendedor, ped_observacion)
    VALUES (p_cliente, p_canal, CASE WHEN p_canal = 'WEB' THEN NULL ELSE p_vendedor END, p_observacion)
    RETURNING id_pedido INTO v_pedido;

    INSERT INTO historial_estado_pedido (id_pedido, id_estado_pedido, id_usuario, hep_observacion)
    VALUES (v_pedido, 'PEN', v_usuario, 'Pedido creado');

    pr_armar_lineas_pedido(v_pedido, p_canal, p_lineas, p_vendedor);
    RETURN v_pedido;
END fn_crear_pedido;
/

/* Reemplaza las lineas de un pedido PENDIENTE y sin pagos: libera la reserva
   vieja (borrar las lineas basta, la reserva es implicita) y rearma con las
   mismas reglas que al crear. Devuelve el id del pedido.
   Si el stock ya no alcanza, la transaccion se deshace entera y el pedido
   queda como estaba: no se pierde la reserva por intentar editarlo. */
CREATE OR REPLACE FUNCTION fn_editar_pedido(p_pedido IN NUMBER, p_lineas IN CLOB, p_usuario IN NUMBER)
RETURN NUMBER IS
    v_estado  VARCHAR2(3);
    v_pagado  NUMBER;
    v_canal   pedido.id_canal_venta%TYPE;
    v_n       NUMBER;
    v_dummy   NUMBER;
    v_cortes  NUMBER;
BEGIN
    fn_exigir_permiso(p_usuario, 'VENTA_REGISTRAR');
    SELECT COUNT(*) INTO v_n
    FROM JSON_TABLE(p_lineas, '$[*]' COLUMNS (id_presentacion NUMBER PATH '$.id_presentacion'));
    IF p_lineas IS NULL OR v_n = 0 THEN
        pr_error('El pedido no puede quedar sin líneas: si ya no se quiere, cancélalo');
    END IF;

    BEGIN
        SELECT id_canal_venta INTO v_canal FROM pedido WHERE id_pedido = p_pedido FOR UPDATE;
    EXCEPTION WHEN NO_DATA_FOUND THEN
        pr_error('El pedido ' || p_pedido || ' no existe');
    END;

    -- NVL a propósito: sin NVL, un pedido sin historial daría v_estado NULL,
    -- la comparación sería NULL (ni verdadera ni falsa), el IF no entraría y
    -- se editaría un pedido cuyo estado no se pudo comprobar.
    SELECT NVL(MAX(id_estado_pedido), 'SIN') INTO v_estado FROM v_pedido_estado_actual WHERE id_pedido = p_pedido;
    IF v_estado <> 'PEN' THEN
        pr_error('Solo se edita un pedido pendiente: el ' || p_pedido || ' está en estado ' || v_estado);
    END IF;

    SELECT NVL(MAX(pagado), 0) INTO v_pagado FROM v_pedido_pagos WHERE id_pedido = p_pedido;
    IF v_pagado > 0 THEN
        pr_error('El pedido ' || p_pedido || ' ya tiene ' || TO_CHAR(v_pagado, 'FM999G999G990D00')
                 || ' pagado: para cambiarlo hay que devolver el pago, no editarlo');
    END IF;

    SELECT COUNT(*) INTO v_n FROM v_comprobante_venta WHERE id_pedido = p_pedido;
    IF v_n > 0 THEN
        pr_error('El pedido ' || p_pedido || ' ya tiene comprobante emitido: no se edita');
    END IF;

    -- Se bloquean las variantes de las lineas NUEVAS y tambien las de las
    -- viejas: liberar una reserva es tan sensible como tomarla.
    pr_bloquear_variantes(p_lineas);
    FOR r IN (SELECT DISTINCT pr.id_variante
              FROM detalle_pedido d JOIN presentacion pr ON pr.id_presentacion = d.id_presentacion
              WHERE d.id_pedido = p_pedido ORDER BY 1) LOOP
        SELECT id_variante INTO v_dummy FROM variante WHERE id_variante = r.id_variante FOR UPDATE;
    END LOOP;

    -- Aviso, no error: un corte de fibra ya hecho no se deshace. La pieza
    -- cortada vuelve a inventario LIBRE con su medida, que es lo que de verdad
    -- paso en la bodega; no se vuelve a pegar a la plancha de la que salio.
    SELECT COUNT(*) INTO v_cortes
    FROM detalle_pedido d
    JOIN presentacion pr ON pr.id_presentacion = d.id_presentacion
    JOIN variante v      ON v.id_variante      = pr.id_variante
    JOIN producto p      ON p.id_producto      = v.id_producto
    WHERE d.id_pedido = p_pedido AND p.prd_cortes_estandar = 1;

    DELETE FROM detalle_pedido WHERE id_pedido = p_pedido;
    pr_armar_lineas_pedido(p_pedido, v_canal, p_lineas, p_usuario);

    INSERT INTO historial_estado_pedido (id_pedido, id_estado_pedido, id_usuario, hep_observacion)
    VALUES (p_pedido, 'PEN', p_usuario,
            'Pedido editado antes de cobrarlo' || CASE WHEN v_cortes > 0 THEN ' (las piezas de fibra ya cortadas quedaron libres en inventario)' END);

    pr_log(CASE WHEN v_cortes > 0 THEN 'AVISO' ELSE 'INFO' END, 'VENTAS', 'PEDIDO_EDITADO',
           'Se reemplazaron las líneas del pedido ' || p_pedido || ' (pendiente, sin pagos)',
           p_usuario, '{"id_pedido": ' || p_pedido || ', "lineas_cortadas_liberadas": ' || v_cortes || '}');
    RETURN p_pedido;
END fn_editar_pedido;
/

GRANT EXECUTE ON fn_editar_pedido TO elite_produccion;

BEGIN
    DBMS_UTILITY.COMPILE_SCHEMA(schema => 'PRODUCCION', compile_all => FALSE);
    DBMS_UTILITY.COMPILE_SCHEMA(schema => 'ECOMMERCE', compile_all => FALSE);
END;
/
SELECT object_name, object_type, status FROM dba_objects
WHERE owner = 'PRODUCCION'
  AND object_name IN ('PR_BLOQUEAR_VARIANTES', 'PR_ARMAR_LINEAS_PEDIDO', 'FN_CREAR_PEDIDO', 'FN_EDITAR_PEDIDO');
SELECT owner, object_name, object_type FROM dba_objects WHERE owner IN ('PRODUCCION', 'ECOMMERCE') AND status <> 'VALID';
PROMPT (si la ultima consulta no devolvio filas, todo quedo valido)
EXIT
