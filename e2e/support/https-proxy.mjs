/**
 * Proxy HTTPS para las pruebas en WebKit.
 *
 * WebKit no guarda cookies `Secure` en http://localhost, y la cookie de sesión del panel siempre es `Secure`
 * en producción. Este proxy termina TLS con un certificado autofirmado para localhost y reenvía todo al
 * servidor de la app, sin tocar las cabeceras: las pruebas mandan su propia X-Forwarded-For para aislar
 * los límites de intentos entre tests (el manejo real de esa cabecera se prueba sin proxy).
 *
 * Uso: node e2e/support/https-proxy.mjs <puerto https> <puerto de la app>
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";

const [listenPort, targetPort] = process.argv.slice(2).map(Number);
if (!listenPort || !targetPort) {
  console.error("Uso: node e2e/support/https-proxy.mjs <puerto https> <puerto de la app>");
  process.exit(1);
}

const dir = path.resolve("e2e/.tls");
const keyFile = path.join(dir, "localhost.key");
const certFile = path.join(dir, "localhost.crt");
if (!existsSync(keyFile) || !existsSync(certFile)) {
  mkdirSync(dir, { recursive: true });
  execFileSync(
    "openssl",
    ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30", "-subj", "/CN=localhost",
      "-addext", "subjectAltName=DNS:localhost", "-keyout", keyFile, "-out", certFile],
    { stdio: "ignore" },
  );
}

const server = https.createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, (req, res) => {
  const upstream = http.request(
    { host: "127.0.0.1", port: targetPort, method: req.method, path: req.url, headers: req.headers },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.rawHeaders);
      up.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.pipe(upstream);
});

server.listen(listenPort, "127.0.0.1", () => console.log(`Proxy HTTPS en https://localhost:${listenPort} → :${targetPort}`));
