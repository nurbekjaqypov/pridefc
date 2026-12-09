// PRIDE FC — общая логика бронирования.
// Один и тот же код работает на сервере (Netlify Function + Netlify Blobs)
// и в браузере в демо-режиме (localStorage).

export const DEFAULT_CONFIG = {
  name: "PRIDE FC",
  address: "Алматы",
  locations: [
    { id: "zh", name: "Жарокова 18б", address: "ул. Жарокова, 18б", kaspiLink: "https://pay.kaspi.kz/pay/myid5iv0", features: ["s77", "indoor", "heat", "shower", "locker"], map: "https://2gis.kz/almaty/search/pride%20fc/firm/70000001061219138?m=76.898251%2C43.243251%2F16.21" },
    { id: "mm", name: "Мамыр-1, 21б", address: "мкр. Мамыр-1, 21б", kaspiLink: "https://pay.kaspi.kz/pay/uezigz5s", features: ["s77", "indoor", "heat", "shower", "locker"], map: "https://2gis.kz/almaty/search/pride%20fc/firm/70000001061337855/76.845982%2C43.212012?m=76.845982%2C43.212012%2F16.21" },
    { id: "ut", name: "Утемисова 2/6", address: "ул. Утемисова, 2/6", features: ["s77", "indoor", "heat", "shower", "locker"], map: "https://go.2gis.com/EnEQT" },
    { id: "za", name: "Жарокова 18а", address: "ул. Жарокова, 18а", kaspiLink: "https://pay.kaspi.kz/pay/myid5iv0", features: ["indoor", "parquet", "futsal", "volley", "shower", "locker"], map: "https://go.2gis.com/dCg7N" },
  ],
  phone: "+7 700 000 00 00",
  open: 0,            // первый час работы (0 = круглосуточно с полуночи)
  close: 24,          // час закрытия (24 = полночь)
  daysAhead: 14,      // на сколько дней вперёд можно бронировать
  prepayPercent: 50,  // предоплата, % от суммы (0 = без предоплаты)
  holdMinutes: 15,    // сколько минут держим слот, пока клиент оплачивает
  kaspiLink: "",      // ссылка Kaspi Pay / Kaspi QR для оплаты
  kaspiPhone: "+7 700 000 00 00",
  kaspiName: "",       // получатель как в чеке Kaspi, напр. «Нурбек Ж.» — сверяется с чеком
  discounts: [],      // скидки: {id,title,percent,dateFrom,dateTo,days[],from,to,fields[],active}
  // priceDay — цена ДО часа eveningFrom, priceEvening — С этого часа.
  // units — какие части арены занимает поле: у футзала все три волейбольные площадки,
  // поэтому бронь футзала закрывает волейбол на это время, и наоборот.
  fields: [
    { id: "zbf", locationId: "zh", kind: "football", name: "Поле 1", note: "6×6", priceDay: 20000, priceEvening: 30000, eveningFrom: 9, priceWeekend: 0, active: true },
    { id: "zbf2", locationId: "zh", kind: "football", name: "Поле 2", note: "6×6", priceDay: 20000, priceEvening: 30000, eveningFrom: 9, priceWeekend: 0, active: true },
    { id: "mmf", locationId: "mm", kind: "football", name: "Поле 1", note: "6×6", priceDay: 20000, priceEvening: 30000, eveningFrom: 9, priceWeekend: 0, active: true },
    { id: "mmf2", locationId: "mm", kind: "football", name: "Поле 2", note: "6×6", priceDay: 20000, priceEvening: 30000, eveningFrom: 9, priceWeekend: 0, active: true },
    { id: "utf", locationId: "ut", kind: "football", name: "Поле 1", note: "6×6", priceDay: 20000, priceEvening: 25000, eveningFrom: 9, priceWeekend: 0, active: false },
    { id: "utf2", locationId: "ut", kind: "football", name: "Поле 2", note: "6×6", priceDay: 20000, priceEvening: 25000, eveningFrom: 9, priceWeekend: 0, active: false },
    { id: "zafs", locationId: "za", kind: "futsal", name: "Футзал", note: "Вся арена, паркет", priceDay: 30000, priceEvening: 30000, eveningFrom: 9, priceWeekend: 0, active: true, units: ["zav1", "zav2", "zav3"] },
    { id: "zav1", locationId: "za", kind: "volleyball", name: "Волейбол 1", priceDay: 15000, priceEvening: 15000, eveningFrom: 9, priceWeekend: 0, active: true },
    { id: "zav2", locationId: "za", kind: "volleyball", name: "Волейбол 2", priceDay: 15000, priceEvening: 15000, eveningFrom: 9, priceWeekend: 0, active: true },
    { id: "zav3", locationId: "za", kind: "volleyball", name: "Волейбол 3", priceDay: 15000, priceEvening: 15000, eveningFrom: 9, priceWeekend: 0, active: true },
  ],
  v: 7,
};

const TZ = 5 * 3600e3; // Алматы, UTC+5

export const CONFIG_V = 7;

// Особенности площадок — показываются клиенту иконками в карточке адреса.
export const FEATURES = {
  s77: "Футбол 6×6",
  indoor: "Крытое",
  heat: "Отопление",
  shower: "Душ",
  locker: "Раздевалка",
  parquet: "Паркет",
  futsal: "Футзал",
  volley: "3 волейбольные площадки",
  parking: "Парковка",
  light: "Освещение",
};
// Какие «части» площадки занимает поле. Пересекаются — значит, нельзя бронировать одновременно.
export const unitsOf = (cfg, fieldId) => {
  const f = cfg.fields.find((x) => x.id === fieldId);
  return f?.units?.length ? f.units : [fieldId];
};
export const clash = (a, b) => a.some((u) => b.includes(u));

export const dayKey = (ms) => new Date(ms + TZ).toISOString().slice(0, 10);
export function addDays(date, n) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const weekday = (date) => new Date(date + "T00:00:00Z").getUTCDay(); // 0 = вс
export const slotStart = (date, h) => Date.parse(date + "T00:00:00Z") - TZ + h * 3600e3;
export const hourLabel = (h) => String(h % 24).padStart(2, "0") + ":00";
export const rangeLabel = (hours) => {
  const s = [...hours].sort((a, b) => a - b);
  const parts = [];
  let a = s[0], b = s[0];
  for (let i = 1; i <= s.length; i++) {
    if (s[i] === b + 1) { b = s[i]; continue; }
    parts.push(hourLabel(a) + "–" + hourLabel(b + 1));
    a = b = s[i];
  }
  return parts.join(", ");
};
export const money = (n) => Math.round(n || 0).toLocaleString("ru-RU").replace(/,/g, " ") + " ₸";

// Час 24, 25… — это 00:00, 01:00 следующего дня (бронь через полночь).
export const norm = (date, h) => (h >= 24 ? [addDays(date, 1), h - 24] : [date, h]);

export function priceFor(field, date, h) {
  if (h >= 24) [date, h] = norm(date, h);
  const wd = weekday(date);
  if ((wd === 0 || wd === 6) && field.priceWeekend) return +field.priceWeekend;
  return h >= +field.eveningFrom ? +field.priceEvening : +field.priceDay;
}

export function discountFor(cfg, fieldId, date, h) {
  let best = null;
  const wd = weekday(date);
  for (const d of cfg.discounts || []) {
    if (d.active === false || !(d.percent > 0)) continue;
    if (d.dateFrom && date < d.dateFrom) continue;
    if (d.dateTo && date > d.dateTo) continue;
    if (d.days?.length && !d.days.includes(wd)) continue;
    if (h < d.from || h >= d.to) continue;
    if (d.fields?.length && !d.fields.includes(fieldId)) continue;
    if (!best || d.percent > best.percent) best = d;
  }
  return best;
}

export function priceInfo(cfg, field, date, h) {
  if (h >= 24) [date, h] = norm(date, h);
  const base = priceFor(field, date, h);
  const d = discountFor(cfg, field.id, date, h);
  const price = d ? Math.round((base * (100 - d.percent)) / 100 / 100) * 100 : base;
  return { base, price, pct: d ? d.percent : 0, promo: d ? d.title : "" };
}

export const promosForDay = (cfg, date) => {
  const wd = weekday(date);
  return (cfg.discounts || []).filter((d) => d.active !== false && d.percent > 0 &&
    (!d.dateFrom || date >= d.dateFrom) && (!d.dateTo || date <= d.dateTo) && (!d.days?.length || d.days.includes(wd)));
};

export function normPhone(p) {
  let d = String(p || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "8") d = "7" + d.slice(1);
  if (d.length === 10) d = "7" + d;
  return d.length === 11 ? "+" + d : "";
}

const rid = (n = 10) => {
  const a = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  const r = (globalThis.crypto?.getRandomValues?.(new Uint8Array(n))) || Array.from({ length: n }, () => Math.random() * 256);
  for (let i = 0; i < n; i++) s += a[r[i] % a.length];
  return s;
};

const ok = (body) => ({ status: 200, body });
const err = (status, error) => ({ status, body: { error } });
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");

// ---------- Google Таблица: одна строка на бронь ----------
export const SHEET_HEAD = ["ID", "Дата", "Время", "Адрес", "Поле", "Имя", "Телефон", "Сумма", "Предоплата", "Статус", "Источник",
  "Постоянник", "Заметка", "Создано", "Код поля", "Часы", "Код статуса", "Сумма без скидки", "Серия", "Код адреса", "Части арены"];
// колонки, которые таблица должна хранить как текст (номера с 1)
export const SHEET_TEXT_COLS = [1, 2, 3, 7, 14, 15, 16, 17, 19, 20, 21];
const ST_RU = { hold: "Ждёт оплаты", claimed: "Ждёт проверки", prelim: "Чек прикреплён", paid: "Предоплата получена", unpaid: "Без предоплаты", cancelled: "Отменена", done: "Завершена" };
const stamp = (ms) => (ms ? new Date(ms + TZ).toISOString().slice(0, 16).replace("T", " ") : "");
export function toRow(b) {
  const expired = b.status === "hold" && b.exp && b.exp <= Date.now();
  return [b.id, b.date, rangeLabel(b.hours), b.locationName || "", b.fieldName || "", b.name || "", b.phone || "",
    b.total || 0, b.prepay || 0, expired ? "Не оплатил вовремя" : ST_RU[b.status] || b.status, b.source === "site" ? "сайт" : "админ",
    b.regular ? "да" : "", b.note || "", stamp(b.createdAt), b.fieldId, b.hours.join(","), b.status,
    b.fullTotal || b.total || 0, b.series || "", b.locationId || "", (b.units || []).join(",")];
}
// строка таблицы (объект «заголовок → значение») обратно в бронь
export function fromRow(o) {
  const g = (k) => String(o[k] ?? "").trim();
  let date = g("Дата");
  const m = date.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) date = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const hours = g("Часы").split(/[^0-9]+/).filter(Boolean).map(Number);
  const num = (k) => Math.round(+g(k).replace(/[^0-9.]/g, "") || 0);
  const created = g("Создано") ? Date.parse(g("Создано").replace(" ", "T") + ":00Z") - TZ : NaN;
  const st = g("Код статуса");
  const b = {
    id: g("ID"), date, hours, fieldId: g("Код поля"), fieldName: g("Поле"), locationId: g("Код адреса"), locationName: g("Адрес"),
    name: g("Имя"), phone: normPhone(g("Телефон")) || g("Телефон"), total: num("Сумма"), prepay: num("Предоплата"),
    fullTotal: num("Сумма без скидки") || num("Сумма"), status: ST_RU[st] ? st : "unpaid", exp: null,
    source: g("Источник") === "сайт" ? "site" : "admin", regular: g("Постоянник") === "да", note: g("Заметка"),
    createdAt: Number.isFinite(created) ? created : Date.now(),
    ...(g("Серия") ? { series: g("Серия") } : {}), ...(g("Части арены") ? { units: g("Части арены").split(",").filter(Boolean) } : {}),
  };
  if (st === "hold") b.exp = b.createdAt; // неоплаченная «держалка» из прошлого — сразу просрочена
  return /^[a-z0-9]{4,16}$/.test(b.id) && isDate(date) && hours.length && b.fieldId ? b : null;
}

// store: { get(k), getE(k) -> {data, etag}, set(k, v, {onlyIfNew|onlyIfMatch}) -> {modified}, del(k), list(prefix) -> keys }
export function createApi(store, { adminPassword, now = () => Date.now(), sheet = null } = {}) {
  const changed = new Map(); // брони, изменённые за этот запрос — уйдут в Google Таблицу
  const getConfig = async () => {
    let saved = (await store.get("config")) || {};
    // Разовое обновление: реальные адреса, поля и цены PRIDE FC. Kaspi, предоплата, скидки и т.п. сохраняются.
    if (saved.fields && (saved.v || 1) < 2) {
      const { locations, fields, open, close } = DEFAULT_CONFIG;
      saved = { ...saved, locations, fields, open, close, v: 2 };
    }
    if (saved.fields && saved.v === 2) {
      // v3: второе поле 7×7 на трёх адресах, ссылки 2ГИС, особенности площадок. Правки админа не трогаем.
      const D = DEFAULT_CONFIG;
      const locations = saved.locations.map((l) => {
        const d = D.locations.find((x) => x.id === l.id);
        return d ? { ...l, map: l.map || d.map, features: l.features || d.features } : l;
      });
      const fields = saved.fields.map((f) =>
        ["zbf", "mmf", "utf"].includes(f.id) && f.name === "Футбольное поле" ? { ...f, name: "Поле 1", note: f.note || "7×7" } : f);
      for (const d of D.fields) if (!fields.some((f) => f.id === d.id)) fields.splice(fields.findIndex((f) => f.id === d.id.slice(0, -1)) + 1, 0, d);
      saved = { ...saved, locations, fields, v: 3 };
      await store.set("config", saved);
    }
    if (saved.fields && saved.v === 3) {
      // v4: на Жарокова 18а тоже есть душ и раздевалка
      const locations = saved.locations.map((l) => l.id === "za"
        ? { ...l, features: [...new Set([...(l.features || []), "shower", "locker"])] } : l);
      saved = { ...saved, locations, v: 4 };
      await store.set("config", saved);
    }
    if (saved.fields && saved.v === 4) {
      // v5: убрать все скидки (новые можно завести во вкладке «Скидки»)
      saved = { ...saved, discounts: [], v: 5 };
      await store.set("config", saved);
    }
    if (saved.fields && saved.v === 5) {
      // v6: поля 6×6 (не 7×7); кассы Kaspi Pay: Мамыр-1 — своя, Жарокова 18б и 18а — общая касса
      const links = { mm: "https://pay.kaspi.kz/pay/uezigz5s", zh: "https://pay.kaspi.kz/pay/myid5iv0", za: "https://pay.kaspi.kz/pay/myid5iv0" };
      saved = {
        ...saved, v: 6,
        locations: saved.locations.map((l) => (links[l.id] ? { ...l, kaspiLink: links[l.id] } : l)),
        fields: saved.fields.map((f) => (f.note === "7×7" ? { ...f, note: "6×6" } : f)),
      };
      await store.set("config", saved);
    }
    if (saved.fields && saved.v === 6) {
      // v7: Утемисова 2/6 временно отключена (включить — галочка «Вкл» у её полей в настройках)
      saved = { ...saved, v: 7, fields: saved.fields.map((f) => (f.locationId === "ut" ? { ...f, active: false } : f)) };
      await store.set("config", saved);
    }
    const c = { ...DEFAULT_CONFIG, ...saved, fields: saved.fields || DEFAULT_CONFIG.fields, locations: saved.locations?.length ? saved.locations : DEFAULT_CONFIG.locations };
    const first = c.locations[0].id;
    c.fields = c.fields.map((f) => (c.locations.some((l) => l.id === f.locationId) ? f : { ...f, locationId: first }));
    return c;
  };

  const live = (b) => b.status !== "cancelled" && !(b.status === "hold" && b.exp <= now());
  const view = (b) => ({ ...b, live: live(b), expired: b.status === "hold" && b.exp <= now() });

  async function dayBookings(date) {
    const keys = await store.list(`bk/${date}/`);
    const all = await Promise.all(keys.map((k) => store.get(k)));
    return all.filter(Boolean).map(view).sort((a, b) => a.hours[0] - b.hours[0]);
  }

  const slotKey = (date, f, h) => `slot/${date}/${f}/${h}`;

  async function lockOne(bdate, f, h0, id, exp) {
    const [date, h] = norm(bdate, h0);
    const key = slotKey(date, f, h);
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await store.set(key, { id, exp, d: bdate }, { onlyIfNew: true });
      if (r?.modified !== false) return true;
      const cur = await store.getE(key);
      if (!cur) continue;
      if (cur.data?.id === id) return true;
      let stale = cur.data?.exp && cur.data.exp <= now();
      if (!stale) {
        const other = await store.get(`bk/${cur.data?.d || date}/${cur.data?.id}`);
        stale = !other || !live(other);
      }
      if (!stale) return false;
      const r2 = await store.set(key, { id, exp, d: bdate }, { onlyIfMatch: cur.etag });
      if (r2?.modified !== false) return true;
    }
    return false;
  }

  // Замок ставится на каждую «часть» площадки, которую занимает поле (у футзала — на три волейбольные).
  const unitsB = (b) => (b.units?.length ? b.units : [b.fieldId]);
  async function lockSlots(b) {
    const got = [];
    for (const h of b.hours) {
      for (const u of unitsB(b)) {
        if (await lockOne(b.date, u, h, b.id, b.exp || null)) got.push([u, h]);
        else { await releasePairs(b, got); return h; }
      }
    }
    return null;
  }

  async function releasePairs(b, pairs) {
    for (const [u, h0] of pairs) {
      const [d, h] = norm(b.date, h0);
      const key = slotKey(d, u, h);
      const cur = await store.get(key);
      if (cur && cur.id === b.id) await store.del(key);
    }
  }
  const releaseSlots = (b) => releasePairs(b, b.hours.flatMap((h) => unitsB(b).map((u) => [u, h])));

  async function touchClient(phone, name, patch = {}) {
    const key = `client/${phone}`;
    const c = (await store.get(key)) || { phone, name, regular: false, count: 0, note: "", since: now() };
    const next = { ...c, name: name || c.name, ...patch };
    await store.set(key, next);
    return next;
  }

  function validateSlots(cfg, date, fieldId, hours, { publicSide }) {
    if (!isDate(date)) return "Неверная дата";
    const field = cfg.fields.find((f) => f.id === fieldId && f.active !== false);
    if (!field) return "Поле не найдено";
    if (!Array.isArray(hours) || !hours.length) return "Выберите время";
    if (new Set(hours).size !== hours.length) return "Повтор часов";
    const night = cfg.open === 0 && cfg.close === 24; // круглосуточно — можно продолжить бронь после полуночи
    for (const h of hours) {
      if (!Number.isInteger(h) || h < cfg.open || h >= (night ? 30 : cfg.close)) return "Время вне графика работы";
      if (publicSide && slotStart(date, h) <= now()) return "Это время уже прошло";
    }
    if (hours.some((h) => h >= 24)) {
      const s = [...hours].sort((a, b) => a - b);
      if (s[0] >= 24 || s.some((h, i) => i && h !== s[i - 1] + 1)) return "Ночные часы можно взять только подряд, продолжая бронь до 00:00";
    }
    if (publicSide) {
      const today = dayKey(now());
      if (date < today || date > addDays(today, cfg.daysAhead)) return "Эта дата недоступна";
      if (hours.length > 6) return "Не больше 6 часов за раз";
    }
    return null;
  }

  async function createBooking(b) {
    await store.set(`bk/${b.date}/${b.id}`, b);
    const fail = await lockSlots(b);
    if (fail !== null) {
      await store.del(`bk/${b.date}/${b.id}`);
      return fail;
    }
    changed.set(b.id, b);
    return null;
  }

  async function saveBooking(b) { await store.set(`bk/${b.date}/${b.id}`, b); changed.set(b.id, b); }

  async function pushSheet(list) {
    try {
      await sheet(list);
      await store.set("sheet-status", { at: now(), ok: true, n: list.length });
    } catch (e) {
      await store.set("sheet-status", { at: now(), ok: false, error: String(e?.message || e).slice(0, 200) });
      throw e;
    }
  }

  // ---------- публичные запросы ----------
  const pub = {
    "GET /config": async () => {
      const c = await getConfig();
      return ok({ ...c, fields: c.fields.filter((f) => f.active !== false), today: dayKey(now()) });
    },

    "GET /day": async (q) => {
      if (!isDate(q.date)) return err(400, "Неверная дата");
      const cfg = await getConfig();
      const next = addDays(q.date, 1);
      const [prevB, curB, nextB] = (await Promise.all([addDays(q.date, -1), q.date, next].map(dayBookings))).map((l) => l.filter((b) => b.live));
      const uB = (b) => (b.units?.length ? b.units : unitsOf(cfg, b.fieldId));
      // занятые часы конкретной даты: свои брони + «хвосты» вчерашних броней после полуночи
      const occ = (own, prev, mine) => new Set([
        ...own.filter((b) => clash(uB(b), mine)).flatMap((b) => b.hours.filter((h) => h < 24)),
        ...prev.filter((b) => clash(uB(b), mine)).flatMap((b) => b.hours.filter((h) => h >= 24).map((h) => h - 24)),
      ]);
      const nightOn = cfg.open === 0 && cfg.close === 24;
      const fields = cfg.fields.filter((f) => f.active !== false).map((f) => {
        const mine = unitsOf(cfg, f.id);
        const busy = occ(curB, prevB, mine);
        const slots = [];
        for (let h = cfg.open; h < cfg.close; h++) {
          slots.push({ h, ...priceInfo(cfg, f, q.date, h), state: slotStart(q.date, h) <= now() ? "past" : busy.has(h) ? "busy" : "free" });
        }
        const night = [];
        if (nightOn) {
          const nb = occ(nextB, curB, mine);
          for (let h = 0; h < 6; h++) night.push({ h: 24 + h, ...priceInfo(cfg, f, next, h), state: slotStart(next, h) <= now() ? "past" : nb.has(h) ? "busy" : "free" });
        }
        return { id: f.id, locationId: f.locationId, kind: f.kind || "football", shared: !!f.units?.length, name: f.name, note: f.note, slots, night };
      });
      const promos = promosForDay(cfg, q.date).map(({ title, percent, from, to, fields }) => ({ title, percent, from, to, fields }));
      return ok({ date: q.date, next, fields, promos });
    },

    "POST /book": async (_q, body) => {
      const cfg = await getConfig();
      const hours = (body.hours || []).map(Number).sort((a, b) => a - b);
      const bad = validateSlots(cfg, body.date, body.fieldId, hours, { publicSide: true });
      if (bad) return err(400, bad);
      const name = String(body.name || "").trim().slice(0, 60);
      const phone = normPhone(body.phone);
      if (name.length < 2) return err(400, "Укажите имя");
      if (!phone) return err(400, "Укажите номер телефона");
      const field = cfg.fields.find((f) => f.id === body.fieldId);
      const total = hours.reduce((s, h) => s + priceInfo(cfg, field, body.date, h).price, 0);
      const fullTotal = hours.reduce((s, h) => s + priceFor(field, body.date, h), 0);
      const pct = +cfg.prepayPercent || 0;
      const prepay = Math.round((total * pct) / 100);
      const client = await store.get(`client/${phone}`);
      const loc = cfg.locations.find((l) => l.id === field.locationId);
      const b = {
        id: rid(), date: body.date, fieldId: field.id, fieldName: field.name, units: unitsOf(cfg, field.id), locationId: loc?.id, locationName: loc?.name || "", hours, name, phone,
        total, fullTotal, prepay, status: pct > 0 ? "hold" : "unpaid", exp: pct > 0 ? now() + cfg.holdMinutes * 60e3 : null,
        source: "site", regular: !!client?.regular, note: "", createdAt: now(),
      };
      const fail = await createBooking(b);
      if (fail !== null) return err(409, `Время ${hourLabel(fail)} уже заняли — выберите другое`);
      await touchClient(phone, name, { count: (client?.count || 0) + 1, last: b.date });
      return ok({ booking: view(b) });
    },

    "GET /booking": async (q) => {
      if (!isDate(q.date)) return err(400, "Неверная дата");
      const b = await store.get(`bk/${q.date}/${q.id}`);
      if (!b) return err(404, "Бронь не найдена");
      const { phone, note, ...rest } = view(b);
      return ok({ booking: rest });
    },

    "POST /receipt": async (_q, body) => {
      if (!isDate(body.date)) return err(400, "Неверная дата");
      const b = await store.get(`bk/${body.date}/${body.id}`);
      if (!b) return err(404, "Бронь не найдена");
      if (b.status !== "hold") return ok({ booking: view(b) });
      const types = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
      if (!types.includes(body.type)) return err(400, "Прикрепите PDF или фото/скриншот чека");
      if (!body.b64 || body.b64.length > 5.6e6) return err(400, "Файл слишком большой (до 4 МБ)");
      await store.set(`file/${b.id}`, { type: body.type, b64: body.b64 });

      // Чек не распознаём: бронь сразу подтверждается, админ сверяет оплату в Kaspi сам.
      const next = { ...b, status: "prelim", exp: null, paidAt: now(), receipt: { type: body.type, at: now() } };
      if ((await lockSlots(next)) !== null) return err(409, "Время на оплату вышло, и слот уже заняли. Свяжитесь с администратором для возврата.");
      await saveBooking(next);
      return ok({ booking: view(next) });
    },

    "POST /claim": async (_q, body) => {
      if (!isDate(body.date)) return err(400, "Неверная дата");
      const b = await store.get(`bk/${body.date}/${body.id}`);
      if (!b) return err(404, "Бронь не найдена");
      if (b.status !== "hold") return ok({ booking: view(b) });
      if (!b.receipt) return err(400, "Сначала прикрепите чек");
      const next = { ...b, status: "claimed", exp: null, claimedAt: now() };
      const fail = await lockSlots(next); // обновит или вернёт слоты, если время на оплату вышло
      if (fail !== null) return err(409, "Время на оплату вышло, и слот уже заняли. Свяжитесь с администратором для возврата.");
      await saveBooking(next);
      return ok({ booking: view(next) });
    },
  };

  // ---------- админка ----------
  const admin = {
    "GET /admin/check": async () => ok({ ok: true }),

    "GET /admin/config": async () => ok(await getConfig()),

    "GET /admin/range": async (q) => {
      if (!isDate(q.from) || !isDate(q.to) || q.to < q.from) return err(400, "Неверный период");
      const days = Math.round((Date.parse(q.to) - Date.parse(q.from)) / 864e5) + 1;
      if (days > 93) return err(400, "Период не больше 3 месяцев");
      const all = await Promise.all(Array.from({ length: days }, (_, i) => dayBookings(addDays(q.from, i))));
      return ok({ bookings: all.flat() });
    },

    "GET /admin/sheet": async () => ok({ configured: !!sheet, last: await store.get("sheet-status") }),

    "POST /admin/sheet-push": async (_q, body) => {
      if (!sheet) return err(400, "Google Таблица не подключена: добавьте SHEET_URL в Netlify");
      const list = (body.bookings || []).filter((b) => b && b.id && b.date && Array.isArray(b.hours)).slice(0, 500);
      try { await pushSheet(list); } catch (e) { return err(502, "Таблица не ответила: " + (e?.message || e)); }
      return ok({ n: list.length });
    },

    // восстановление из таблицы: существующие брони не трогаем, недостающие возвращаем
    "POST /admin/restore": async (_q, body) => {
      const res = { restored: 0, skipped: 0, conflicts: 0, bad: 0 };
      const series = {};
      for (const o of (body.rows || []).slice(0, 200)) {
        const b = fromRow(o);
        if (!b) { res.bad++; continue; }
        if (await store.get(`bk/${b.date}/${b.id}`)) { res.skipped++; continue; }
        await store.set(`bk/${b.date}/${b.id}`, b);
        if (live(b) && (await lockSlots(b)) !== null) {
          await store.set(`bk/${b.date}/${b.id}`, { ...b, status: "cancelled", note: (b.note + " [при восстановлении время было занято]").trim() });
          res.conflicts++;
        } else res.restored++;
        if (b.series) (series[b.series] ||= []).push({ date: b.date, id: b.id });
        if (b.phone && normPhone(b.phone)) {
          const c = await store.get(`client/${b.phone}`);
          await touchClient(b.phone, b.name, { count: (c?.count || 0) + 1, last: b.date > (c?.last || "") ? b.date : c?.last, ...(b.regular ? { regular: true } : {}) });
        }
      }
      for (const [sid, list] of Object.entries(series)) {
        const old = (await store.get(`series/${sid}`)) || [];
        await store.set(`series/${sid}`, [...old, ...list.filter((x) => !old.some((y) => y.id === x.id))]);
      }
      return ok(res);
    },

    "GET /admin/receipt": async (q) => {
      const f = await store.get(`file/${q.id}`);
      return f ? ok(f) : err(404, "Чек не прикреплён");
    },

    "POST /admin/discounts": async (_q, body) => {
      const cfg = await getConfig();
      const ids = new Set(cfg.fields.map((f) => f.id));
      const discounts = (body.discounts || []).slice(0, 50).map((d) => ({
        id: /^[a-z0-9]{4,12}$/.test(d.id || "") ? d.id : rid(6),
        title: String(d.title || "Скидка").slice(0, 60),
        percent: Math.min(Math.max(parseInt(d.percent) || 0, 1), 90),
        dateFrom: isDate(d.dateFrom) ? d.dateFrom : "",
        dateTo: isDate(d.dateTo) ? d.dateTo : "",
        days: (d.days || []).map(Number).filter((x) => x >= 0 && x <= 6),
        from: Math.min(Math.max(parseInt(d.from) || 0, 0), 28),
        to: Math.min(Math.max(parseInt(d.to) || 24, 1), 28),
        fields: (d.fields || []).filter((x) => ids.has(x)),
        active: d.active !== false,
      })).filter((d) => d.to > d.from);
      const saved = (await store.get("config")) || {};
      await store.set("config", { ...DEFAULT_CONFIG, ...saved, fields: cfg.fields, discounts });
      return ok({ discounts });
    },

    "GET /admin/day": async (q) => {
      if (!isDate(q.date)) return err(400, "Неверная дата");
      // carry — вчерашние брони, которые продолжаются после полуночи на эту дату
      const carry = (await dayBookings(addDays(q.date, -1))).filter((b) => b.hours.some((h) => h >= 24));
      return ok({ bookings: await dayBookings(q.date), carry });
    },

    "GET /admin/pending": async () => {
      const cfg = await getConfig();
      const today = dayKey(now());
      const out = [];
      for (let i = -1; i <= cfg.daysAhead; i++) {
        const d = addDays(today, i);
        for (const b of await dayBookings(d)) if (b.live && ["hold", "claimed", "prelim"].includes(b.status)) out.push(b);
      }
      return ok({ bookings: out });
    },

    "POST /admin/book": async (_q, body) => {
      const cfg = await getConfig();
      const hours = (body.hours || []).map(Number).sort((a, b) => a - b);
      const bad = validateSlots(cfg, body.date, body.fieldId, hours, { publicSide: false });
      if (bad) return err(400, bad);
      const name = String(body.name || "").trim().slice(0, 60) || "Без имени";
      const phone = normPhone(body.phone);
      const field = cfg.fields.find((f) => f.id === body.fieldId);
      const weeks = Math.min(Math.max(parseInt(body.weeks) || 1, 1), 26);
      const series = weeks > 1 ? rid(8) : null;
      const made = [], skipped = [];
      for (let k = 0; k < weeks; k++) {
        const date = addDays(body.date, 7 * k);
        const auto = hours.reduce((s, h) => s + priceInfo(cfg, field, date, h).price, 0);
        const total = body.total ? Math.round(+body.total) : auto;
        const fullTotal = hours.reduce((sm, h) => sm + priceFor(field, date, h), 0);
        const loc = cfg.locations.find((l) => l.id === field.locationId);
        const b = {
          id: rid(), date, fieldId: field.id, fieldName: field.name, units: unitsOf(cfg, field.id), locationId: loc?.id, locationName: loc?.name || "", hours, name, phone,
          total, fullTotal: Math.max(total, fullTotal), prepay: body.status === "paid" ? Math.round((total * (+cfg.prepayPercent || 0)) / 100) : 0,
          status: body.status === "paid" ? "paid" : "unpaid", exp: null, source: "admin",
          regular: !!body.regular || weeks > 1, series, note: String(body.note || "").slice(0, 300), createdAt: now(),
        };
        if ((await createBooking(b)) === null) made.push({ date, id: b.id });
        else skipped.push(date);
      }
      if (series) await store.set(`series/${series}`, made);
      if (phone) {
        const c = await store.get(`client/${phone}`);
        await touchClient(phone, name, { count: (c?.count || 0) + made.length, last: body.date, ...(body.regular || weeks > 1 ? { regular: true } : {}) });
      }
      if (!made.length) return err(409, "Это время уже занято");
      return ok({ made, skipped });
    },

    "POST /admin/status": async (_q, body) => {
      const b = await store.get(`bk/${body.date}/${body.id}`);
      if (!b) return err(404, "Бронь не найдена");
      const st = body.status;
      if (!["paid", "unpaid", "cancelled", "done"].includes(st)) return err(400, "Неверный статус");
      let targets = [b];
      if (st === "cancelled" && body.all && b.series) {
        const list = (await store.get(`series/${b.series}`)) || [];
        targets = (await Promise.all(list.filter((x) => x.date >= b.date).map((x) => store.get(`bk/${x.date}/${x.id}`)))).filter(Boolean);
      }
      const pct = +(await getConfig()).prepayPercent || 0;
      for (const t of targets) {
        if (st === "cancelled") {
          await releaseSlots(t);
          await saveBooking({ ...t, status: "cancelled", cancelledAt: now() });
        } else {
          const next = { ...t, status: st, exp: null, prepay: st === "paid" && !t.prepay ? Math.round((t.total * pct) / 100) : t.prepay };
          if (["cancelled", "hold", "claimed", "prelim"].includes(t.status)) {
            if ((await lockSlots(next)) !== null) return err(409, "Это время уже занято другой бронью");
          }
          await saveBooking(next);
        }
      }
      return ok({ count: targets.length });
    },

    "POST /admin/update": async (_q, body) => {
      const b = await store.get(`bk/${body.date}/${body.id}`);
      if (!b) return err(404, "Бронь не найдена");
      const next = { ...b };
      if (body.name != null) next.name = String(body.name).slice(0, 60);
      if (body.phone != null) next.phone = normPhone(body.phone) || b.phone;
      if (body.note != null) next.note = String(body.note).slice(0, 300);
      if (body.total != null && +body.total >= 0) next.total = Math.round(+body.total);
      if (body.prepay != null && +body.prepay >= 0) next.prepay = Math.round(+body.prepay);
      await saveBooking(next);
      return ok({ booking: view(next) });
    },

    "POST /admin/config": async (_q, body) => {
      const c = body.config || {};
      const clean = {
        name: String(c.name || "PRIDE FC").slice(0, 60),
        address: String(c.address || "").slice(0, 120),
        phone: String(c.phone || "").slice(0, 30),
        open: Math.min(Math.max(parseInt(c.open) || 0, 0), 23),
        close: Math.min(Math.max(parseInt(c.close) || 24, 1), 28),
        daysAhead: Math.min(Math.max(parseInt(c.daysAhead) || 14, 1), 90),
        prepayPercent: Math.min(Math.max(parseInt(c.prepayPercent) || 0, 0), 100),
        holdMinutes: Math.min(Math.max(parseInt(c.holdMinutes) || 15, 5), 120),
        kaspiLink: String(c.kaspiLink || "").slice(0, 300),
        kaspiPhone: String(c.kaspiPhone || "").slice(0, 30),
        kaspiName: String(c.kaspiName || "").slice(0, 60),
        locations: (c.locations || []).slice(0, 10).map((l) => ({
          id: /^[a-z0-9]{2,12}$/.test(l.id || "") ? l.id : "l" + rid(5),
          name: String(l.name || "Адрес").slice(0, 40), address: String(l.address || "").slice(0, 120),
          map: /^https:\/\//.test(l.map || "") ? String(l.map).slice(0, 400) : "",
          features: (Array.isArray(l.features) ? l.features : []).filter((k) => FEATURES[k]),
          kaspiLink: /^https:\/\//.test(l.kaspiLink || "") ? String(l.kaspiLink).trim().slice(0, 300) : "", // своя касса Kaspi Pay у адреса
        })),
        fields: (c.fields || []).slice(0, 24).map((f) => ({
          id: /^[a-z0-9]{2,12}$/.test(f.id || "") ? f.id : "f" + rid(5),
          locationId: String(f.locationId || ""),
          name: String(f.name || "Поле").slice(0, 40), note: String(f.note || "").slice(0, 80),
          priceDay: Math.max(0, +f.priceDay || 0), priceEvening: Math.max(0, +f.priceEvening || 0),
          eveningFrom: Math.min(Math.max(Number.isFinite(parseInt(f.eveningFrom)) ? parseInt(f.eveningFrom) : 18, 0), 28), priceWeekend: Math.max(0, +f.priceWeekend || 0),
          active: f.active !== false,
          kind: ["football", "futsal", "volleyball"].includes(f.kind) ? f.kind : "football",
          ...(Array.isArray(f.units) && f.units.length ? { units: f.units.filter((u) => /^[a-z0-9]{2,12}$/.test(u)).slice(0, 6) } : {}),
        })),
      };
      if (clean.close <= clean.open) return err(400, "Время закрытия должно быть позже открытия");
      if (!clean.fields.length) return err(400, "Добавьте хотя бы одно поле");
      if (!clean.locations.length) return err(400, "Добавьте хотя бы один адрес");
      clean.v = CONFIG_V;
      clean.fields = clean.fields.map((f) => (clean.locations.some((l) => l.id === f.locationId) ? f : { ...f, locationId: clean.locations[0].id }));
      clean.discounts = (await getConfig()).discounts || [];
      await store.set("config", clean);
      return ok({ config: clean });
    },

    "GET /admin/clients": async () => {
      const keys = await store.list("client/");
      const all = (await Promise.all(keys.map((k) => store.get(k)))).filter(Boolean);
      return ok({ clients: all.sort((a, b) => (b.regular - a.regular) || (b.count - a.count)) });
    },

    "POST /admin/client": async (_q, body) => {
      const phone = normPhone(body.phone);
      if (!phone) return err(400, "Неверный номер");
      const patch = {};
      if (body.regular != null) patch.regular = !!body.regular;
      if (body.note != null) patch.note = String(body.note).slice(0, 300);
      return ok({ client: await touchClient(phone, body.name ? String(body.name).slice(0, 60) : "", patch) });
    },
  };

  return {
    async handle(method, path, query = {}, body = {}, { admin: pass } = {}) {
      const key = `${method} ${path.replace(/\/+$/, "")}`;
      try {
        let r;
        if (pub[key]) r = await pub[key](query, body);
        else if (admin[key]) {
          if (!adminPassword || pass !== adminPassword) return err(401, "Неверный пароль");
          r = await admin[key](query, body);
        } else return err(404, "Не найдено");
        // после любого изменения броней — обновить их строки в Google Таблице (ошибка таблицы бронь не ломает)
        if (sheet && changed.size) {
          const list = [...changed.values()];
          changed.clear();
          await pushSheet(list).catch(() => {});
        }
        return r;
      } catch (e) {
        return err(500, "Ошибка сервера: " + (e?.message || e));
      }
    },
  };
}
