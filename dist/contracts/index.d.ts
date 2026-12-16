export * from "./comun.js";
export * from "./auth.js";
export * from "./dogs.js";
export * from "./requests.js";
export * from "./recommendation.js";
export * from "./eventos.js";
/** Catálogo de operaciones internas por servicio (adog_MS.md §7). */
export declare const contratos: {
    readonly auth: {
        readonly validarSesion: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                token: import("zod").ZodString;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                identidad: import("zod").ZodNullable<import("zod").ZodObject<{
                    idUsuario: import("zod").ZodUUID;
                    rol: import("zod").ZodEnum<{
                        ADMINISTRADOR: "ADMINISTRADOR";
                        MIEMBRO: "MIEMBRO";
                        REFUGIO: "REFUGIO";
                        RESCATISTA: "RESCATISTA";
                    }>;
                    idPersona: import("zod").ZodNullable<import("zod").ZodUUID>;
                    idRefugio: import("zod").ZodNullable<import("zod").ZodUUID>;
                }, import("zod/v4/core").$strip>>;
            }, import("zod/v4/core").$strip>;
        };
        readonly obtenerPublicadores: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                ids: import("zod").ZodArray<import("zod").ZodUUID>;
                conContacto: import("zod").ZodDefault<import("zod").ZodBoolean>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                publicadores: import("zod").ZodArray<import("zod").ZodObject<{
                    idUsuario: import("zod").ZodUUID;
                    nombre: import("zod").ZodString;
                    fotoPerfilUrl: import("zod").ZodNullable<import("zod").ZodString>;
                    tipoCuenta: import("zod").ZodEnum<{
                        ADMINISTRADOR: "ADMINISTRADOR";
                        MIEMBRO: "MIEMBRO";
                        REFUGIO: "REFUGIO";
                        RESCATISTA: "RESCATISTA";
                    }>;
                    verificado: import("zod").ZodBoolean;
                    eliminado: import("zod").ZodBoolean;
                    contacto: import("zod").ZodOptional<import("zod").ZodObject<{
                        correo: import("zod").ZodString;
                        telefono: import("zod").ZodString;
                    }, import("zod/v4/core").$strip>>;
                }, import("zod/v4/core").$strip>>;
            }, import("zod/v4/core").$strip>;
        };
        readonly obtenerContactoSolicitante: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                ids: import("zod").ZodArray<import("zod").ZodUUID>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                solicitantes: import("zod").ZodArray<import("zod").ZodObject<{
                    idUsuario: import("zod").ZodUUID;
                    nombre: import("zod").ZodString;
                    fotoPerfilUrl: import("zod").ZodNullable<import("zod").ZodString>;
                    telefono: import("zod").ZodString;
                    correo: import("zod").ZodString;
                    eliminado: import("zod").ZodBoolean;
                }, import("zod/v4/core").$strip>>;
            }, import("zod/v4/core").$strip>;
        };
        readonly existeCuentaConCorreo: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                correo: import("zod").ZodPipe<import("zod").ZodString, import("zod").ZodEmail>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                existe: import("zod").ZodBoolean;
            }, import("zod/v4/core").$strip>;
        };
        readonly crearCuentaRefugio: {
            readonly lectura: false;
            readonly args: import("zod").ZodObject<{
                idSolicitud: import("zod").ZodUUID;
                correo: import("zod").ZodPipe<import("zod").ZodString, import("zod").ZodEmail>;
                refugio: import("zod").ZodObject<{
                    nombreInstitucion: import("zod").ZodString;
                    ubicacion: import("zod").ZodString;
                    telefono: import("zod").ZodString;
                    descripcion: import("zod").ZodOptional<import("zod").ZodNullable<import("zod").ZodString>>;
                    fotoPerfilUrl: import("zod").ZodOptional<import("zod").ZodNullable<import("zod").ZodString>>;
                    fechaCreacion: import("zod").ZodOptional<import("zod").ZodNullable<import("zod").ZodISODate>>;
                    paginaWeb: import("zod").ZodOptional<import("zod").ZodNullable<import("zod").ZodString>>;
                }, import("zod/v4/core").$strip>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                idUsuario: import("zod").ZodUUID;
                idRefugio: import("zod").ZodUUID;
                creada: import("zod").ZodBoolean;
            }, import("zod/v4/core").$strip>;
        };
    };
    readonly dogs: {
        readonly consultarPerros: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                ids: import("zod").ZodArray<import("zod").ZodUUID>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                perros: import("zod").ZodArray<import("zod").ZodObject<{
                    idPerro: import("zod").ZodUUID;
                    nombre: import("zod").ZodString;
                    estado: import("zod").ZodEnum<{
                        adoptado: "adoptado";
                        disponible: "disponible";
                    }>;
                    idPublicador: import("zod").ZodUUID;
                    publicadorEliminado: import("zod").ZodBoolean;
                    fotoPrincipal: import("zod").ZodNullable<import("zod").ZodString>;
                    fechaPublicacion: import("zod").ZodISODateTime;
                }, import("zod/v4/core").$strip>>;
            }, import("zod/v4/core").$strip>;
        };
        readonly candidatos: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                excluirPublicador: import("zod").ZodUUID;
                excluirCachorros: import("zod").ZodDefault<import("zod").ZodBoolean>;
                excluirNecesidadesEspeciales: import("zod").ZodDefault<import("zod").ZodBoolean>;
                limite: import("zod").ZodDefault<import("zod").ZodNumber>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                perros: import("zod").ZodArray<import("zod").ZodObject<{
                    idPerro: import("zod").ZodUUID;
                    nombre: import("zod").ZodString;
                    fechaNacimiento: import("zod").ZodISODate;
                    tamano: import("zod").ZodEnum<{
                        grande: "grande";
                        mediano: "mediano";
                        pequeno: "pequeno";
                    }>;
                    pesoKg: import("zod").ZodNumber;
                    pelaje: import("zod").ZodEnum<{
                        corto: "corto";
                        largo: "largo";
                        mediano: "mediano";
                    }>;
                    sexo: import("zod").ZodEnum<{
                        hembra: "hembra";
                        macho: "macho";
                    }>;
                    razaNombre: import("zod").ZodString;
                    colorNombre: import("zod").ZodString;
                    vacunasAlDia: import("zod").ZodBoolean;
                    esterilizado: import("zod").ZodBoolean;
                    caracteristicas: import("zod").ZodNullable<import("zod").ZodString>;
                    descripcion: import("zod").ZodOptional<import("zod").ZodNullable<import("zod").ZodString>>;
                    necesidadesEspeciales: import("zod").ZodNullable<import("zod").ZodString>;
                    fechaPublicacion: import("zod").ZodISODateTime;
                    fotoPrincipal: import("zod").ZodNullable<import("zod").ZodString>;
                }, import("zod/v4/core").$strip>>;
            }, import("zod/v4/core").$strip>;
        };
        readonly marcarAdoptado: {
            readonly lectura: false;
            readonly args: import("zod").ZodObject<{
                idPerro: import("zod").ZodUUID;
                origen: import("zod").ZodDefault<import("zod").ZodEnum<{
                    publicador: "publicador";
                    requests: "requests";
                }>>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                idPerro: import("zod").ZodUUID;
                estado: import("zod").ZodEnum<{
                    adoptado: "adoptado";
                    disponible: "disponible";
                }>;
                cambio: import("zod").ZodBoolean;
            }, import("zod/v4/core").$strip>;
        };
        readonly listarPerrosDePublicador: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                idPublicador: import("zod").ZodUUID;
                limite: import("zod").ZodDefault<import("zod").ZodNumber>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                perros: import("zod").ZodArray<import("zod").ZodObject<{
                    idPerro: import("zod").ZodUUID;
                    nombre: import("zod").ZodString;
                    estado: import("zod").ZodEnum<{
                        adoptado: "adoptado";
                        disponible: "disponible";
                    }>;
                    idPublicador: import("zod").ZodUUID;
                    publicadorEliminado: import("zod").ZodBoolean;
                    fotoPrincipal: import("zod").ZodNullable<import("zod").ZodString>;
                    fechaPublicacion: import("zod").ZodISODateTime;
                    fechaNacimiento: import("zod").ZodISODate;
                    tamano: import("zod").ZodEnum<{
                        grande: "grande";
                        mediano: "mediano";
                        pequeno: "pequeno";
                    }>;
                    sexo: import("zod").ZodEnum<{
                        hembra: "hembra";
                        macho: "macho";
                    }>;
                }, import("zod/v4/core").$strip>>;
            }, import("zod/v4/core").$strip>;
        };
    };
    readonly requests: {
        readonly rechazarPendientesDelPerro: {
            readonly lectura: false;
            readonly args: import("zod").ZodObject<{
                idPerro: import("zod").ZodUUID;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                rechazadas: import("zod").ZodNumber;
            }, import("zod/v4/core").$strip>;
        };
        readonly existeSolicitudRefugioPendiente: {
            readonly lectura: true;
            readonly args: import("zod").ZodObject<{
                correo: import("zod").ZodPipe<import("zod").ZodString, import("zod").ZodEmail>;
            }, import("zod/v4/core").$strip>;
            readonly resultado: import("zod").ZodObject<{
                existe: import("zod").ZodBoolean;
            }, import("zod/v4/core").$strip>;
        };
    };
    readonly recommendation: {};
};
export type Contratos = typeof contratos;
