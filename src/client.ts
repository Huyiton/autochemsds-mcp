import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { version?: string };
export const PKG_VERSION = pkg.version || "1.0.3";

export type SdsLang = "zh" | "en";

export interface ApiResult<T> {
  data: T;
  cached: boolean;
  remainingQuota: string | null;
  sourceUrl: string;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
  sourceUrl: string;
}

const DEFAULT_BASE_URL = "https://autochemsds.com";
const DEFAULT_TTL_MS = 30 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_CACHE_ENTRIES = 200;

export class AutoChemSdsError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = "AutoChemSdsError";
  }
}

export class AutoChemSdsClient {
  public readonly baseUrl: string;
  private readonly ttlMs: number;
  private readonly timeoutMs: number;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(options?: { baseUrl?: string; ttlMs?: number; timeoutMs?: number }) {
    const envBase = process.env.AUTOCHEMSDS_BASE_URL?.trim();
    this.baseUrl = (options?.baseUrl || envBase || DEFAULT_BASE_URL).replace(/\/+$/, "");
    const envTtl = Number(process.env.AUTOCHEMSDS_CACHE_TTL_MS);
    this.ttlMs = options?.ttlMs ?? (Number.isFinite(envTtl) && envTtl > 0 ? envTtl : DEFAULT_TTL_MS);
    const envTimeout = Number(process.env.AUTOCHEMSDS_TIMEOUT_MS);
    this.timeoutMs = options?.timeoutMs ?? (Number.isFinite(envTimeout) && envTimeout > 0 ? envTimeout : DEFAULT_TIMEOUT_MS);
  }

  private getCached<T>(key: string): ApiResult<T> | null {
    const hit = this.cache.get(key);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    // Refresh LRU order
    this.cache.delete(key);
    this.cache.set(key, hit);
    return {
      data: hit.value as T,
      cached: true,
      remainingQuota: null,
      sourceUrl: hit.sourceUrl,
    };
  }

  private setCached(key: string, value: unknown, sourceUrl: string): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
      sourceUrl,
    });
  }

  private async request(path: string, expectJson: boolean): Promise<{ body: unknown; remaining: string | null; url: string }> {
    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(url, {
        method: "GET",
        headers: {
          "User-Agent": `AutoChemSDS-MCP/${PKG_VERSION} (+https://autochemsds.com)`,
          Accept: expectJson ? "application/json" : "text/markdown, text/plain;q=0.9, */*;q=0.8",
        },
        signal: controller.signal,
      });

      const remaining = res.headers.get("x-ratelimit-remaining");

      if (!res.ok) {
        let detail = "";
        try {
          const text = await res.text();
          try {
            const parsed = JSON.parse(text) as Record<string, unknown>;
            detail = String(parsed.detail_en || parsed.detail || text);
          } catch {
            detail = text;
          }
        } catch {
          detail = res.statusText;
        }

        if (res.status === 404) {
          throw new AutoChemSdsError(
            `Chemical not found (404): ${detail || "Try providing a standard CAS number (e.g. 64-17-5) or English/Chinese name."}`,
            404,
          );
        }
        if (res.status === 429) {
          throw new AutoChemSdsError(
            `Rate limit reached (429): ${detail || "Daily limit of 35 calls/IP/day exceeded. Check https://autochemsds.com/api-docs_en.html for details."}`,
            429,
          );
        }
        throw new AutoChemSdsError(`AutoChemSDS API error (${res.status}): ${detail || res.statusText}`, res.status);
      }

      const body = expectJson ? await res.json() : await res.text();
      return { body, remaining, url };
    } catch (err) {
      if (err instanceof AutoChemSdsError) throw err;
      if (err instanceof Error && err.name === "AbortError") {
        throw new AutoChemSdsError(`Request timed out after ${this.timeoutMs}ms when calling ${url}`);
      }
      throw new AutoChemSdsError(`Network error calling AutoChemSDS (${url}): ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  public async getSdsMarkdown(identifier: string, lang: SdsLang = "en"): Promise<ApiResult<string>> {
    const id = identifier.trim();
    if (!id) throw new AutoChemSdsError("Chemical identifier (CAS number or name) is required.");
    const key = `md:${lang}:${id.toLowerCase()}`;
    const hit = this.getCached<string>(key);
    if (hit) return hit;

    const path = `/api/v1/chemical/${encodeURIComponent(id)}/markdown?lang=${lang}`;
    const { body, remaining, url } = await this.request(path, false);
    const text = String(body);
    this.setCached(key, text, url);
    return { data: text, cached: false, remainingQuota: remaining, sourceUrl: url };
  }

  public async getSdsStructured(identifier: string, lang: SdsLang = "en"): Promise<ApiResult<Record<string, unknown>>> {
    const id = identifier.trim();
    if (!id) throw new AutoChemSdsError("Chemical identifier (CAS number or name) is required.");
    const key = `json:${lang}:${id.toLowerCase()}`;
    const hit = this.getCached<Record<string, unknown>>(key);
    if (hit) return hit;

    const path = `/api/v1/chemical/${encodeURIComponent(id)}?lang=${lang}`;
    const { body, remaining, url } = await this.request(path, true);
    const payload = body as { data?: Record<string, unknown> };
    const data = payload?.data ?? (body as Record<string, unknown>);
    this.setCached(key, data, url);
    return { data, cached: false, remainingQuota: remaining, sourceUrl: url };
  }

  public async checkChinaRegulations(identifier: string): Promise<ApiResult<Record<string, unknown>>> {
    const id = identifier.trim();
    if (!id) throw new AutoChemSdsError("Chemical identifier (CAS number or name) is required.");
    const key = `comp:${id.toLowerCase()}`;
    const hit = this.getCached<Record<string, unknown>>(key);
    if (hit) return hit;

    const path = `/api/v1/compliance/${encodeURIComponent(id)}`;
    const { body, remaining, url } = await this.request(path, true);
    const payload = body as { data?: Record<string, unknown> };
    const data = payload?.data ?? (body as Record<string, unknown>);
    this.setCached(key, data, url);
    return { data, cached: false, remainingQuota: remaining, sourceUrl: url };
  }

  public async resolveCas(query: string): Promise<ApiResult<{ cas: string }>> {
    const q = query.trim();
    if (!q) throw new AutoChemSdsError("Chemical name query is required.");
    const key = `cas:${q.toLowerCase()}`;
    const hit = this.getCached<{ cas: string }>(key);
    if (hit) return hit;

    const path = `/api/v1/get_cas?q=${encodeURIComponent(q)}`;
    const { body, remaining, url } = await this.request(path, true);
    const data = body as { cas: string };
    this.setCached(key, data, url);
    return { data, cached: false, remainingQuota: remaining, sourceUrl: url };
  }
}
