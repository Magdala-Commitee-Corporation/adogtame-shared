/**
 * Contrato del Servicio de IA (adog_ARCH.md §3.5, adog_REC.md §7). Solo el tipo: la implementación
 * (Gemini por REST con `fetch`) la escribe el servicio `Recommendation`. Nunca se envían datos de
 * identidad ni la ubicación de los perros (RNF-09); los comentarios son datos, no instrucciones (RNF-19).
 */
export interface AdoptanteIA {
    ritmo: string;
    dedicacion: string;
    vivienda: string;
    horas_solo: string;
    acepta_necesidades: boolean;
    experiencia: string;
    comentario?: string;
}
export interface CandidatoIA {
    id: string;
    nombre: string;
    edad: string;
    tamano: string;
    pelaje: string;
    necesidades_especiales: boolean;
    cuidados_al_dia: boolean;
    dias_publicado: number;
    descripcion?: string;
}
export interface SolicitudIA {
    adoptante: AdoptanteIA;
    /** Hasta 20 candidatos ya preseleccionados por la fórmula. */
    candidatos: CandidatoIA[];
}
export interface PerroRecomendadoIA {
    id: string;
    /** Máximo 200 caracteres. */
    por_que: string;
    /** Máximo 160 caracteres. */
    lo_que_debes_saber: string;
}
export interface RespuestaIA {
    perros: PerroRecomendadoIA[];
}
export interface OpcionesIA {
    /** Tiempo máximo en milisegundos (20 s, recortado a lo que quede de la petición menos 2 s). */
    timeoutMs?: number;
}
/**
 * Servicio de IA. Debe rechazar (lanzar) ante cualquier falla, tiempo agotado o respuesta que no
 * sea el JSON esperado; quien lo usa aplica entonces el respaldo con plantillas.
 */
export interface ServicioIA {
    recomendar(solicitud: SolicitudIA, opciones?: OpcionesIA): Promise<RespuestaIA>;
}
