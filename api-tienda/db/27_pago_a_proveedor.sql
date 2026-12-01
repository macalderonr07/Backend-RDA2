/*==============================================================*/
/* Migracion: PAGAR LAS COMPRAS (pago a proveedor)              */
/*                                                              */
/* La tabla pago_proveedor y la vista v_cuentas_por_pagar ya    */
/* existian (la vista resta de cada comprobante sus notas de    */
/* credito y sus pagos para dar el saldo), pero NADA escribia   */
/* en la tabla: la pantalla de Cuentas por pagar era solo       */
/* lectura y todo comprobante se quedaba con saldo = total.     */
/*                                                              */
/* Igual que el cobro al cliente (fn_registrar_pago) y el abono */
/* (fn_abonar_cliente), el dinero que sale va por una funcion   */
/* de la base, no por el ORM: aqui estan las reglas que no      */
/* pueden depender de que el servidor las recuerde.             */
/*   - exige el permiso PAGO_REGISTRAR;                         */
/*   - bloquea el comprobante (FOR UPDATE) antes de leer su     */
/*     saldo: dos cajeros no pagan dos veces el mismo saldo;    */
/*   - no acepta montos <= 0 ni mayores que el saldo pendiente. */
/*                                                              */
/* Se puede correr mas de una vez.                              */
/*==============================================================*/
SET DEFINE OFF
SET SERVEROUTPUT ON
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
ALTER SESSION SET CURRENT_SCHEMA = produccion;

/* Registra un pago (total o parcial) de un comprobante de compra.
   Devuelve el id del pago. El saldo sale de v_cuentas_por_pagar, que es la
   misma cuenta que ve la administracion: asi no hay dos formas de calcularlo. */
CREATE OR REPLACE FUNCTION fn_registrar_pago_proveedor(p_comprobante IN NUMBER, p_metodo IN NUMBER, p_monto IN NUMBER,
                                                       p_usuario IN NUMBER, p_referencia IN VARCHAR2 DEFAULT NULL)
RETURN NUMBER IS
    v_pago  NUMBER;
    v_saldo NUMBER;
    v_n     NUMBER;
BEGIN
    fn_exigir_permiso(p_usuario, 'PAGO_REGISTRAR');
    IF NVL(p_monto, 0) <= 0 THEN
        pr_error('El monto del pago debe ser mayor que 0');
    END IF;
    SELECT COUNT(*) INTO v_n FROM metodo_pago WHERE id_metodo_pago = p_metodo;
    IF v_n = 0 THEN
        pr_error('La forma de pago indicada no existe');
    END IF;
    -- El bloqueo va ANTES de leer el saldo: si no, dos pagos simultaneos leen
    -- el mismo saldo y entre los dos pagan de mas.
    BEGIN
        SELECT 1 INTO v_n FROM comprobante_compra WHERE id_comprobante_compra = p_comprobante FOR UPDATE;
    EXCEPTION WHEN NO_DATA_FOUND THEN
        pr_error('El comprobante de compra ' || p_comprobante || ' no existe');
    END;
    SELECT saldo INTO v_saldo FROM v_cuentas_por_pagar WHERE id_comprobante_compra = p_comprobante;
    IF NVL(v_saldo, 0) <= 0 THEN
        pr_error('Ese comprobante ya está pagado: no tiene saldo pendiente');
    END IF;
    IF p_monto > v_saldo THEN
        pr_error('El pago de ' || TO_CHAR(p_monto, 'FM999G999G990D00') || ' supera el saldo pendiente de '
                 || TO_CHAR(v_saldo, 'FM999G999G990D00') || ': registra como máximo el saldo');
    END IF;

    INSERT INTO pago_proveedor (id_comprobante_compra, id_metodo_pago, ppr_monto, ppr_fecha, ppr_referencia, id_usuario_registra)
    VALUES (p_comprobante, p_metodo, p_monto, fn_ahora_ecuador, p_referencia, p_usuario)
    RETURNING id_pago_proveedor INTO v_pago;

    pr_log('INFO', 'COMPRAS', 'PAGO_PROVEEDOR',
           'Pago de ' || TO_CHAR(p_monto, 'FM999G999G990D00') || ' al comprobante de compra ' || p_comprobante,
           p_usuario,
           '{"id_pago_proveedor": ' || v_pago || ', "id_comprobante_compra": ' || p_comprobante || ', "monto": ' || p_monto || '}');
    RETURN v_pago;
END fn_registrar_pago_proveedor;
/

GRANT SELECT, INSERT ON pago_proveedor TO elite_produccion;
GRANT EXECUTE ON fn_registrar_pago_proveedor TO elite_produccion;

BEGIN
    DBMS_UTILITY.COMPILE_SCHEMA(schema => 'PRODUCCION', compile_all => FALSE);
END;
/
SELECT owner, object_name, object_type, status FROM dba_objects
WHERE owner = 'PRODUCCION' AND object_name = 'FN_REGISTRAR_PAGO_PROVEEDOR';
SELECT owner, object_name, object_type FROM dba_objects WHERE owner IN ('PRODUCCION', 'ECOMMERCE') AND status <> 'VALID';
PROMPT (si la ultima consulta no devolvio filas, todo quedo valido)
EXIT
