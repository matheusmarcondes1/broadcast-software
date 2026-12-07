// Baixa o adb do Windows (Android SDK Platform-Tools, do Google) para vendor/platform-tools,
// que o instalador leva junto. Roda no CI e no "npm run dist:win".
import { mkdirSync, existsSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const vendor = join(root, "vendor");
const dest = join(vendor, "platform-tools");
if (existsSync(join(dest, "adb.exe"))) { console.log("adb já está em", dest); process.exit(0); }
mkdirSync(vendor, { recursive: true });
mkdirSync(join(vendor, "apk"), { recursive: true });
const url = "https://dl.google.com/android/repository/platform-tools-latest-windows.zip";
console.log("Baixando", url);
const r = await fetch(url);
if (!r.ok) throw new Error("Download falhou: " + r.status);
const zip = join(vendor, "platform-tools.zip");
writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
// o zip já tem a pasta platform-tools/
if (process.platform === "win32") {
  // o tar.exe do próprio Windows abre zip (o do Git, que pode vir antes no PATH, não);
  // o Expand-Archive falha em alguns PowerShell, então o .NET fica de reserva
  const tar = join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
  try {
    execFileSync(tar, ["-xf", zip, "-C", vendor], { stdio: "inherit" });
  } catch (e) {
    console.log("tar.exe falhou (" + e.message + "); usando o .NET");
    execFileSync("powershell", ["-NoProfile", "-Command",
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${zip}', '${vendor}')`], { stdio: "inherit" });
  }
} else execFileSync("unzip", ["-q", "-o", zip, "-d", vendor], { stdio: "inherit" });
rmSync(zip);
if (!existsSync(join(dest, "adb.exe"))) throw new Error("adb.exe não apareceu em " + dest);
console.log("adb pronto em", dest);
