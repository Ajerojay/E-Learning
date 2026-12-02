import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const android = path.join(root, "android");
const windows = process.platform === "win32";
const localProperties = path.join(android, "local.properties");
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  (existsSync(localProperties) && readFileSync(localProperties, "utf8")
    .match(/^sdk\.dir=(.+)$/m)?.[1].trim().replaceAll("\\\\", "\\").replaceAll("\\:", ":"));
const adbName = windows ? "adb.exe" : "adb";
const adb = sdk ? path.join(sdk, "platform-tools", adbName) : adbName;
const apk = path.join(android, "app", "build", "outputs", "apk", "debug", "app-debug.apk");

let serial = process.env.ANDROID_SERIAL;
let pendingInstall = false;
let lastInstallState = "";
let building = false;
let rebuild = true;
let debounce;

function run(command, args, cwd, shell = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, shell, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with code ${code}`)));
  });
}

function installIfConnected() {
  if (!pendingInstall || building || rebuild) return;
  try {
    const output = execFileSync(adb, ["devices"], { encoding: "utf8", timeout: 10000 });
    const devices = [...output.matchAll(/^(\S+)\s+device\s*$/gm)].map((match) => match[1]);
    if (!serial && devices.length === 1) [serial] = devices;
    const state = devices.includes(serial) ? serial : "waiting";
    if (state === lastInstallState) return;
    lastInstallState = state;
    if (state === "waiting") {
      console.log("[android-watch] APK ready. Waiting for one authorized Android device.");
      return;
    }
    execFileSync(adb, ["-s", serial, "install", "-r", apk], { stdio: "inherit", timeout: 120000 });
    pendingInstall = false;
    console.log("[android-watch] Installed the packaged update.");
  } catch (error) {
    console.error(`[android-watch] Install failed: ${error.message}`);
    if (!serial) lastInstallState = "waiting";
  }
}

async function build() {
  if (building || !rebuild) return;
  building = true;
  rebuild = false;
  pendingInstall = false;
  try {
    console.log("[android-watch] Rebuilding the packaged APK.");
    await run(process.execPath, ["scripts/android-offline.mjs"], root);
    await run(windows ? "gradlew.bat" : "./gradlew", [":app:assembleDebug"], android, windows);
    pendingInstall = true;
    lastInstallState = "";
  } catch (error) {
    console.error(`[android-watch] Build failed: ${error.message}`);
  } finally {
    building = false;
    if (rebuild && !debounce) void build();
    else installIfConnected();
  }
}

function onChange() {
  rebuild = true;
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    debounce = undefined;
    void build();
  }, 750);
}

for (const directory of ["src", "public", "images", "android/app/src/main/java", "android/app/src/main/res"]) {
  const target = path.join(root, directory);
  if (!existsSync(target)) continue;
  watch(target, { recursive: true }, (_event, filename) => {
    // Capacitor sync rewrites this file, and Windows reports its parent changing too.
    const changed = filename?.replaceAll("\\", "/");
    if (!changed || (directory.endsWith("/res") && (changed === "xml" || changed === "xml/config.xml"))) return;
    onChange();
  });
}

for (const [directory, inputs] of [
  [root, /^(?:\.env(?:\..+)?|index\.html|package(?:-lock)?\.json|(?:vite|capacitor)\.config\.ts|offlineBuildPlugin\.ts|tsconfig(?:\.[^.]+)?\.json)$/],
  [android, /^(?:build\.gradle|settings\.gradle|variables\.gradle|gradle\.properties)$/],
  [path.join(android, "app"), /^build\.gradle$/],
  [path.join(android, "app", "src", "main"), /^AndroidManifest\.xml$/],
]) {
  watch(directory, (_event, filename) => {
    if (filename && inputs.test(filename)) onChange();
  });
}

setInterval(installIfConnected, 5000);
void build();
