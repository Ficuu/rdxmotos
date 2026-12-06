import { ADMIN, ADMIN_LOCKOUT } from "./support/data";
import { expect, login, loginFormReady, sql, test } from "./support/fixtures";

const COOKIE = "__Host-rdx_session";

test.describe("acceso al panel", () => {
  test("sin sesión, toda ruta /admin lleva al login y no hay registro", async ({ page, request }) => {
    for (const path of ["/admin", "/admin/pedidos", "/admin/productos/nuevo", "/admin/configuracion", "/admin/no-existe"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(new RegExp(`/admin/login\\?next=${encodeURIComponent(path).replace(/[/]/g, "%2F")}$`));
    }
    await expect(page.getByRole("link", { name: /registr|crear cuenta/i })).toHaveCount(0);
    const csv = await request.get("/admin/suscriptores/csv", { maxRedirects: 0 });
    expect([302, 307, 401]).toContain(csv.status());
  });

  test("credenciales incorrectas dan un mensaje genérico", async ({ page }) => {
    await page.goto("/admin/login");
    await loginFormReady(page);
    await page.getByLabel("Usuario").fill(ADMIN.username);
    await page.getByLabel("Contraseña").fill("incorrecta-123456");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator(".alert[role=alert]")).toHaveText("Usuario o contraseña incorrectos.");
    await page.getByLabel("Usuario").fill("no-existe");
    await page.getByLabel("Contraseña").fill(ADMIN.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator(".alert[role=alert]")).toHaveText("Usuario o contraseña incorrectos.");
  });

  test("el login vuelve a la ruta pedida y la cookie es httpOnly, secure y sameSite", async ({ page, context }) => {
    await page.goto("/admin/pedidos");
    await loginFormReady(page);
    await page.getByLabel("Usuario").fill(ADMIN.username);
    await page.getByLabel("Contraseña").fill(ADMIN.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await page.waitForURL("**/admin/pedidos");
    const cookie = (await context.cookies()).find((c) => c.name === COOKIE);
    expect(cookie).toBeDefined();
    expect(cookie!.httpOnly).toBe(true);
    expect(cookie!.secure).toBe(true);
    expect(cookie!.sameSite).toBe("Lax");
    expect(cookie!.path).toBe("/");
    expect(await page.evaluate(() => document.cookie)).not.toContain(COOKIE);
  });

  test("el parámetro next no permite redirigir fuera del panel", async ({ page, baseURL }) => {
    await page.goto("/admin/login?next=https://example.com/");
    await loginFormReady(page);
    await page.getByLabel("Usuario").fill(ADMIN.username);
    await page.getByLabel("Contraseña").fill(ADMIN.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await page.waitForURL((url) => url.pathname.startsWith("/admin") && !url.pathname.startsWith("/admin/login"));
    expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  });

  test("tras 5 intentos fallidos el usuario se bloquea, aun con la clave correcta", async ({ page }) => {
    await page.goto("/admin/login");
    await loginFormReady(page);
    for (let i = 0; i < 5; i++) {
      await page.getByLabel("Usuario").fill(ADMIN_LOCKOUT.username);
      await page.getByLabel("Contraseña").fill(`incorrecta-${i}-123456`);
      await page.getByRole("button", { name: "Ingresar" }).click();
      await expect(page.locator(".alert[role=alert]")).toHaveText("Usuario o contraseña incorrectos.");
    }
    await page.getByLabel("Usuario").fill(ADMIN_LOCKOUT.username);
    await page.getByLabel("Contraseña").fill(ADMIN_LOCKOUT.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator(".alert[role=alert]")).toHaveText(/^Demasiados intentos\. Probá de nuevo en \d+ minutos\.$/);
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("el bloqueo no se evita agregando IPs falsas en X-Forwarded-For", async ({ page, clientIp }) => {
    await page.goto("/admin/login");
    await loginFormReady(page);
    for (let i = 0; i < 5; i++) {
      // Lo que manda el cliente queda a la izquierda; el proxy propio agrega la IP real al final.
      await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${i + 1}, ${clientIp}` });
      await page.getByLabel("Usuario").fill(ADMIN_LOCKOUT.username);
      await page.getByLabel("Contraseña").fill(`incorrecta-${i}-123456`);
      await page.getByRole("button", { name: "Ingresar" }).click();
      await expect(page.locator(".alert[role=alert]")).toHaveText("Usuario o contraseña incorrectos.");
    }
    await page.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.99, ${clientIp}` });
    await page.getByLabel("Usuario").fill(ADMIN_LOCKOUT.username);
    await page.getByLabel("Contraseña").fill(ADMIN_LOCKOUT.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator(".alert[role=alert]")).toHaveText(/^Demasiados intentos\./);
  });

  test("la sesión se cierra tras el tiempo sin uso", async ({ page }) => {
    await login(page);
    await page.goto("/admin/pedidos");
    await expect(page.getByRole("heading", { level: 1, name: "Pedidos" })).toBeVisible();
    // Se simula que pasaron más de 2 horas (el valor por defecto) desde el último uso.
    await sql("UPDATE admin_sessions SET last_used_at = now() - interval '121 minutes'");
    await page.goto("/admin/pedidos");
    await page.waitForURL(/\/admin\/login/);
    expect(await sql("SELECT id FROM admin_sessions")).toHaveLength(0);
  });

  test("la sesión se cierra al llegar a la duración máxima aunque se use", async ({ page }) => {
    await login(page);
    await sql("UPDATE admin_sessions SET expires_at = now() - interval '1 second', last_used_at = now()");
    await page.goto("/admin");
    await page.waitForURL(/\/admin\/login/);
  });

  test("después del logout, la cookie anterior no da acceso", async ({ page, browser, baseURL }) => {
    await login(page);
    const cookie = (await page.context().cookies()).find((c) => c.name === COOKIE)!;
    await page.getByRole("button", { name: "Salir" }).click();
    await page.waitForURL("**/admin/login");
    expect((await page.context().cookies()).find((c) => c.name === COOKIE)).toBeUndefined();

    const other = await browser.newContext({ baseURL });
    await other.addCookies([cookie]);
    const p2 = await other.newPage();
    await p2.goto("/admin/pedidos");
    await expect(p2).toHaveURL(/\/admin\/login/);
    await expect(p2.getByRole("heading", { name: "Pedidos" })).toHaveCount(0);
    await other.close();
  });
});
