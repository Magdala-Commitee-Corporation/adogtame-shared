import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
/**
 * Idempotencia por `idEvento` en una tabla de DynamoDB con clave `pk` y TTL `expiraEn`: guarda `EVENT#<id>`.
 * Sirve cuando el consumidor no debe despertar Aurora solo para saber si ya procesó un evento (Auth).
 */
export const crearIdempotenciaDynamo = (cliente, tabla, opciones = {}) => {
    const prefijo = opciones.prefijo ?? "EVENT#";
    const segundos = (opciones.dias ?? 7) * 24 * 60 * 60;
    const ahora = opciones.ahora ?? (() => new Date());
    return {
        async yaProcesado(idEvento) {
            const r = (await cliente.send(new GetCommand({ TableName: tabla, Key: { pk: `${prefijo}${idEvento}` }, ConsistentRead: true })));
            return !!r.Item;
        },
        async marcarProcesado(idEvento) {
            await cliente.send(new PutCommand({ TableName: tabla, Item: { pk: `${prefijo}${idEvento}`, expiraEn: Math.floor(ahora().getTime() / 1000) + segundos } }));
        },
    };
};
