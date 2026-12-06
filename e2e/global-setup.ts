import { closeDb, resetData } from "./support/data";

export default async function globalSetup(): Promise<void> {
  // Genera las imágenes de prueba y verifica que la base tenga el esquema antes de arrancar.
  await resetData();
  await closeDb();
}
