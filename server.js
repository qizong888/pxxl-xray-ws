#!/usr/bin/env node
/**
 * Minimal XRay VLESS+WebSocket launcher for Pxxl (free tier).
 *
 * - Reads PORT (injected by Pxxl), UUID and WSPATH from the environment.
 * - Downloads the official XRay binary from GitHub releases at startup.
 * - Writes a VLESS+WS config listening on $PORT and spawns xray.
 * - Pxxl's edge terminates TLS; the container serves plain VLESS+WS.
 *
 * Environment variables (set in the Pxxl dashboard, never committed):
 *   UUID   - VLESS client id (a fresh UUIDv4)
 *   WSPATH - WebSocket path, must start with "/"
 *   PORT   - injected by Pxxl (do not set manually)
 */
const fs = require("fs");
const path = require("path");
const https = require("https");
const { spawn } = require("child_process");
const AdmZip = require("adm-zip");

const PORT = process.env.PORT || "8080";
const UUID = process.env.UUID || "";
const WSPATH = process.env.WSPATH || "/ws";

if (!UUID) {
  console.error("[xray] UUID env var is missing. Set UUID in the Pxxl dashboard.");
  process.exit(1);
}
if (!WSPATH.startsWith("/")) {
  console.error("[xray] WSPATH must start with '/'.");
  process.exit(1);
}

const WORKDIR = __dirname;
const XRAY_URL = "https://github.com/XTLS/Xray-core/releases/latest/download/Xray-linux-64.zip";
const ZIP_PATH = path.join(WORKDIR, "xray.zip");
const XRAY_BIN = path.join(WORKDIR, "xray");

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const req = https.get(url, { headers: { "User-Agent": "pxxl-xray-ws/1.0" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        // Follow redirect (GitHub releases redirect to the asset host).
        file.close();
        fs.unlink(dest, () => {});
        download(res.headers.location, dest).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error("download failed, HTTP " + res.statusCode));
        return;
      }
      res.pipe(file);
      file.on("finish", () => file.close(resolve));
    });
    req.on("error", (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function main() {
  console.log("[xray] downloading XRay from " + XRAY_URL);
  await download(XRAY_URL, ZIP_PATH);
  console.log("[xray] extracting xray binary");
  const zip = new AdmZip(ZIP_PATH);
  zip.extractEntryTo("xray", WORKDIR, false, true);
  fs.chmodSync(XRAY_BIN, 0o755);
  fs.unlinkSync(ZIP_PATH);

  const config = {
    log: { loglevel: "warning" },
    inbounds: [
      {
        port: parseInt(PORT, 10),
        protocol: "vless",
        settings: {
          clients: [{ id: UUID }],
          decryption: "none"
        },
        streamSettings: {
          network: "ws",
          wsSettings: { path: WSPATH }
        }
      }
    ],
    outbounds: [{ protocol: "freedom", settings: {} }]
  };
  fs.writeFileSync(path.join(WORKDIR, "config.json"), JSON.stringify(config, null, 2));
  console.log(`[xray] starting xray on port ${PORT}, ws path ${WSPATH}`);

  const child = spawn(XRAY_BIN, ["-c", path.join(WORKDIR, "config.json")], {
    stdio: "inherit"
  });
  child.on("exit", (code) => {
    console.error(`[xray] xray exited with code ${code}`);
    process.exit(code === null ? 1 : code);
  });
}

main().catch((err) => {
  console.error("[xray] fatal:", err && err.message ? err.message : err);
  process.exit(1);
});
