import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { configSchema, envSchema, type DashboardConfig, type DashboardEnv } from "@home/shared";

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): DashboardEnv {
  return envSchema.parse(raw);
}

export function loadConfig(path = process.env.CONFIG_PATH): DashboardConfig {
  const candidates = [
    path,
    resolve(process.cwd(), "config.json"),
    resolve(process.cwd(), "../../config.json"),
  ].filter((candidate): candidate is string => Boolean(candidate));
  for (const candidate of candidates) {
    try {
      return configSchema.parse(JSON.parse(readFileSync(candidate, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  throw new Error("No se encontró config.json");
}
