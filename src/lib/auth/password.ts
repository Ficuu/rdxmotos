import bcrypt from "bcryptjs";

const COST = 12;
export const MIN_PASSWORD_LENGTH = 12;

// Hash de una contraseña aleatoria: se compara contra él cuando el usuario no existe,
// para que la respuesta tarde lo mismo y no revele qué usuarios existen.
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", COST);

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export async function verifyPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  const ok = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return Boolean(hash) && ok;
}
