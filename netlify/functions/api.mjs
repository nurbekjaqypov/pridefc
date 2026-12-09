import { getStore } from "@netlify/blobs";
import { createApi, SHEET_HEAD, SHEET_TEXT_COLS, toRow } from "../../public/core.js";

// Google Таблица: веб-приложение Apps Script, адрес в переменной SHEET_URL
async function sendToSheet(url, bookings) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ head: SHEET_HEAD, text: SHEET_TEXT_COLS, rows: bookings.map(toRow) }),
      redirect: "follow",
      signal: ctrl.signal,
    });
    const j = await r.json().catch(() => null);
    if (!j?.ok) throw new Error(j?.error || "HTTP " + r.status);
  } finally {
    clearTimeout(t);
  }
}

export default async (req) => {
  const store = getStore({ name: "pride-fc", consistency: "strong" });
  const adapter = {
    get: (k) => store.get(k, { type: "json" }),
    getE: async (k) => {
      const r = await store.getWithMetadata(k, { type: "json" });
      return r ? { data: r.data, etag: r.etag } : null;
    },
    set: (k, v, o = {}) => store.setJSON(k, v, o),
    del: (k) => store.delete(k),
    list: async (prefix) => (await store.list({ prefix })).blobs.map((b) => b.key),
  };
  const sheetUrl = Netlify.env.get("SHEET_URL");
  const api = createApi(adapter, {
    adminPassword: Netlify.env.get("ADMIN_PASSWORD"),
    sheet: sheetUrl ? (list) => sendToSheet(sheetUrl, list) : null,
  });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "") || "/";
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const r = await api.handle(req.method, path, Object.fromEntries(url.searchParams), body, {
    admin: req.headers.get("x-admin") || "",
  });
  return Response.json(r.body, { status: r.status, headers: { "cache-control": "no-store" } });
};

export const config = { path: "/api/*" };
