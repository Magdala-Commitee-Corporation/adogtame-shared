import { z } from "zod";
export declare const EstadoPerroSchema: z.ZodEnum<{
    adoptado: "adoptado";
    disponible: "disponible";
}>;
export declare const TamanoSchema: z.ZodEnum<{
    grande: "grande";
    mediano: "mediano";
    pequeno: "pequeno";
}>;
export declare const PelajeSchema: z.ZodEnum<{
    corto: "corto";
    largo: "largo";
    mediano: "mediano";
}>;
export declare const SexoSchema: z.ZodEnum<{
    hembra: "hembra";
    macho: "macho";
}>;
/** Resumen de un perro para otros servicios. Nunca incluye perros eliminados. */
export declare const PerroResumenSchema: z.ZodObject<{
    idPerro: z.ZodUUID;
    nombre: z.ZodString;
    estado: z.ZodEnum<{
        adoptado: "adoptado";
        disponible: "disponible";
    }>;
    idPublicador: z.ZodUUID;
    publicadorEliminado: z.ZodBoolean;
    fotoPrincipal: z.ZodNullable<z.ZodString>;
    fechaPublicacion: z.ZodISODateTime;
}, z.core.$strip>;
export type PerroResumen = z.infer<typeof PerroResumenSchema>;
/** Resumen con los campos de la tarjeta de perro de la web (perfil público): `PerroResumen` de `adogtame-web`. */
export declare const PerroTarjetaSchema: z.ZodObject<{
    idPerro: z.ZodUUID;
    nombre: z.ZodString;
    estado: z.ZodEnum<{
        adoptado: "adoptado";
        disponible: "disponible";
    }>;
    idPublicador: z.ZodUUID;
    publicadorEliminado: z.ZodBoolean;
    fotoPrincipal: z.ZodNullable<z.ZodString>;
    fechaPublicacion: z.ZodISODateTime;
    fechaNacimiento: z.ZodISODate;
    tamano: z.ZodEnum<{
        grande: "grande";
        mediano: "mediano";
        pequeno: "pequeno";
    }>;
    sexo: z.ZodEnum<{
        hembra: "hembra";
        macho: "macho";
    }>;
}, z.core.$strip>;
export type PerroTarjeta = z.infer<typeof PerroTarjetaSchema>;
/** Atributos que usa la fórmula de afinidad (adog_REC.md §5). Sin ubicación. */
export declare const PerroCandidatoSchema: z.ZodObject<{
    idPerro: z.ZodUUID;
    nombre: z.ZodString;
    fechaNacimiento: z.ZodISODate;
    tamano: z.ZodEnum<{
        grande: "grande";
        mediano: "mediano";
        pequeno: "pequeno";
    }>;
    pesoKg: z.ZodNumber;
    pelaje: z.ZodEnum<{
        corto: "corto";
        largo: "largo";
        mediano: "mediano";
    }>;
    sexo: z.ZodEnum<{
        hembra: "hembra";
        macho: "macho";
    }>;
    razaNombre: z.ZodString;
    colorNombre: z.ZodString;
    vacunasAlDia: z.ZodBoolean;
    esterilizado: z.ZodBoolean;
    caracteristicas: z.ZodNullable<z.ZodString>;
    descripcion: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    necesidadesEspeciales: z.ZodNullable<z.ZodString>;
    fechaPublicacion: z.ZodISODateTime;
    fotoPrincipal: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PerroCandidato = z.infer<typeof PerroCandidatoSchema>;
/** Operaciones internas de `Dogs` (adog_MS.md §4.4). */
export declare const operacionesDogs: {
    /** Lote de perros por id; los eliminados o inexistentes no aparecen. */
    readonly consultarPerros: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            ids: z.ZodArray<z.ZodUUID>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            perros: z.ZodArray<z.ZodObject<{
                idPerro: z.ZodUUID;
                nombre: z.ZodString;
                estado: z.ZodEnum<{
                    adoptado: "adoptado";
                    disponible: "disponible";
                }>;
                idPublicador: z.ZodUUID;
                publicadorEliminado: z.ZodBoolean;
                fotoPrincipal: z.ZodNullable<z.ZodString>;
                fechaPublicacion: z.ZodISODateTime;
            }, z.core.$strip>>;
        }, z.core.$strip>;
    };
    /**
     * Perros disponibles, no eliminados, de publicadores no eliminados y que no
     * publicó `excluirPublicador` (RN-43), sin las exclusiones que pida el filtro.
     */
    readonly candidatos: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            excluirPublicador: z.ZodUUID;
            excluirCachorros: z.ZodDefault<z.ZodBoolean>;
            excluirNecesidadesEspeciales: z.ZodDefault<z.ZodBoolean>;
            limite: z.ZodDefault<z.ZodNumber>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            perros: z.ZodArray<z.ZodObject<{
                idPerro: z.ZodUUID;
                nombre: z.ZodString;
                fechaNacimiento: z.ZodISODate;
                tamano: z.ZodEnum<{
                    grande: "grande";
                    mediano: "mediano";
                    pequeno: "pequeno";
                }>;
                pesoKg: z.ZodNumber;
                pelaje: z.ZodEnum<{
                    corto: "corto";
                    largo: "largo";
                    mediano: "mediano";
                }>;
                sexo: z.ZodEnum<{
                    hembra: "hembra";
                    macho: "macho";
                }>;
                razaNombre: z.ZodString;
                colorNombre: z.ZodString;
                vacunasAlDia: z.ZodBoolean;
                esterilizado: z.ZodBoolean;
                caracteristicas: z.ZodNullable<z.ZodString>;
                descripcion: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                necesidadesEspeciales: z.ZodNullable<z.ZodString>;
                fechaPublicacion: z.ZodISODateTime;
                fotoPrincipal: z.ZodNullable<z.ZodString>;
            }, z.core.$strip>>;
        }, z.core.$strip>;
    };
    /** Idempotente. `origen: "requests"` evita volver a avisar a `Requests`. */
    readonly marcarAdoptado: {
        readonly lectura: false;
        readonly args: z.ZodObject<{
            idPerro: z.ZodUUID;
            origen: z.ZodDefault<z.ZodEnum<{
                publicador: "publicador";
                requests: "requests";
            }>>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            idPerro: z.ZodUUID;
            estado: z.ZodEnum<{
                adoptado: "adoptado";
                disponible: "disponible";
            }>;
            cambio: z.ZodBoolean;
        }, z.core.$strip>;
    };
    /** Perros visibles de un perfil público (RF-03). No llama de vuelta a `Auth`. */
    readonly listarPerrosDePublicador: {
        readonly lectura: true;
        readonly args: z.ZodObject<{
            idPublicador: z.ZodUUID;
            limite: z.ZodDefault<z.ZodNumber>;
        }, z.core.$strip>;
        readonly resultado: z.ZodObject<{
            perros: z.ZodArray<z.ZodObject<{
                idPerro: z.ZodUUID;
                nombre: z.ZodString;
                estado: z.ZodEnum<{
                    adoptado: "adoptado";
                    disponible: "disponible";
                }>;
                idPublicador: z.ZodUUID;
                publicadorEliminado: z.ZodBoolean;
                fotoPrincipal: z.ZodNullable<z.ZodString>;
                fechaPublicacion: z.ZodISODateTime;
                fechaNacimiento: z.ZodISODate;
                tamano: z.ZodEnum<{
                    grande: "grande";
                    mediano: "mediano";
                    pequeno: "pequeno";
                }>;
                sexo: z.ZodEnum<{
                    hembra: "hembra";
                    macho: "macho";
                }>;
            }, z.core.$strip>>;
        }, z.core.$strip>;
    };
};
