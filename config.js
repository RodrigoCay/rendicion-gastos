// =====================================================================
//  CONFIGURACIÓN — este es el único archivo que necesitas editar.
// =====================================================================

window.APP_CONFIG = {
  // 1) Pega aquí los datos de tu proyecto Supabase
  //    (Supabase > Project Settings > API: "Project URL" y la clave "anon public").
  //    La clave "anon" es pública por diseño: la seguridad la dan las reglas del archivo schema.sql.
  SUPABASE_URL: "https://qcpivkykxzznzyvvbfuy.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjcGl2a3lreHp6bnp5dnZiZnV5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0NDI4MjQsImV4cCI6MjExMzAxODgyNH0.sZ823dgyaeHLZPnuj1-CSepWs315kMz0EG5Bq-k8kjc",

  // 2) Listas de opciones del formulario (puedes agregar o quitar valores).
  EMPRESAS: ["Apoyo Activo", "Ingecaf"],

  AREAS: [
    "Administración",
    "BackOffice (BBOO)",
    "Construcción y Mantenimiento (CYM)",
    "Control de Pérdida (BBPP)",
    "Flota",
    "Multipropósito",
    "Prevención de Riesgo",
    "Recursos Humanos",
    "Servicio Atención Emergencia (SAE)",
  ],

  ZONAS: [
    "01 Arica-Iquique",
    "06 Metropolitana Oriente",
    "07 Rancagua",
    "08 Colchagua-Cardenal Caro",
    "09 Maule Norte",
    "Maule",
    "Talca",
    "12 Araucanía",
    "Villarrica",
  ],

  TIPOS_RENDICION: ["Rendición de gastos", "Fondos por rendir", "Caja chica"],

  CONCEPTOS: [
    "Peajes",
    "Combustible",
    "Colación",
    "Estacionamiento",
    "Encomienda",
    "Pasajes",
    "Materiales y repuestos",
    "Mantención de vehículo",
    "Otros",
  ],

  TIPOS_DOCUMENTO: ["Boleta", "Factura", "Ticket / comprobante peaje", "Otro"],

  BANCOS: [
    "Banco de Chile", "BancoEstado", "Santander", "BCI", "Scotiabank", "Itaú",
    "BICE", "Security", "Banco Falabella", "Banco Ripley", "Banco Internacional",
    "Banco Consorcio", "Coopeuch", "MACHBANK", "Mercado Pago", "Tenpo", "Copec Pay", "Otro",
  ],

  TIPOS_CUENTA: ["Cuenta Corriente", "Cuenta Vista", "CuentaRUT", "Chequera Electrónica", "Cuenta de Ahorro"],
};
