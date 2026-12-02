const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const ROOT = __dirname;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const CABIN_CLASSES = new Set(["эконом", "премиум-эконом", "бизнес", "первый"]);
const FLEXIBLE_DAYS = new Set([1, 2, 3, 7]);

function loadEnvironmentFile() {
  const filePath = path.join(ROOT, ".env");
  if (!fs.existsSync(filePath)) return;

  const contents = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (!/^[A-Z_][A-Z0-9_]*$/.test(key) || process.env[key]) continue;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateCriteria(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Укажите параметры поиска.");
  }
  const textFields = ["origin", "destination"];
  for (const field of textFields) {
    if (typeof value[field] !== "string" || !value[field].trim() || value[field].trim().length > 120) {
      throw new Error("Заполните города отправления и назначения.");
    }
  }
  if (value.origin.trim().toLocaleLowerCase("ru") === value.destination.trim().toLocaleLowerCase("ru")) {
    throw new Error("Города отправления и назначения должны различаться.");
  }
  if (value.tripType !== "one-way" && value.tripType !== "round-trip") {
    throw new Error("Выберите тип поездки.");
  }
  if (!isIsoDate(value.departureDate)) throw new Error("Укажите корректную дату вылета.");
  if (value.tripType === "round-trip") {
    if (!isIsoDate(value.returnDate) || value.returnDate < value.departureDate) {
      throw new Error("Дата возвращения должна быть не раньше даты вылета.");
    }
  } else if (value.returnDate !== null) {
    throw new Error("Для поездки в одну сторону не указывайте дату возвращения.");
  }
  if (!Number.isInteger(value.passengers) || value.passengers < 1 || value.passengers > 9) {
    throw new Error("Количество пассажиров должно быть от 1 до 9.");
  }
  if (!CABIN_CLASSES.has(value.cabin)) throw new Error("Выберите корректный класс обслуживания.");
  if (value.maxStops !== null && (!Number.isInteger(value.maxStops) || value.maxStops < 0 || value.maxStops > 2)) {
    throw new Error("Укажите допустимое количество пересадок.");
  }
  if (value.flexibleDays !== null && !FLEXIBLE_DAYS.has(value.flexibleDays)) {
    throw new Error("Укажите допустимую гибкость дат.");
  }
  if (!value.baggage || typeof value.baggage.included !== "boolean") {
    throw new Error("Укажите предпочтения по багажу.");
  }
  if (value.baggage.included) {
    if (!Number.isInteger(value.baggage.minimumWeightKg) || value.baggage.minimumWeightKg < 1 || value.baggage.minimumWeightKg > 100) {
      throw new Error("Укажите корректный вес багажа.");
    }
  } else if (value.baggage.minimumWeightKg !== null) {
    throw new Error("Вес багажа можно указать, только если он нужен.");
  }
  if (value.budget !== null) {
    if (!value.budget || !Number.isFinite(value.budget.amount) || value.budget.amount <= 0 ||
      typeof value.budget.currency !== "string" || !/^[A-Z]{3}$/.test(value.budget.currency)) {
      throw new Error("Проверьте сумму и валюту бюджета.");
    }
  }
  if (typeof value.currency !== "string" || !/^[A-Z]{3}$/.test(value.currency)) {
    throw new Error("Укажите трёхбуквенный код валюты.");
  }
  if (!value.priorities || ["price", "shorterDuration", "direct"].some((key) => typeof value.priorities[key] !== "boolean")) {
    throw new Error("Проверьте предпочтения по поиску.");
  }
  if (value.preferredAirline !== null &&
    (typeof value.preferredAirline !== "string" || value.preferredAirline.length > 100)) {
    throw new Error("Название авиакомпании слишком длинное.");
  }
  return {
    tripType: value.tripType,
    origin: value.origin.trim(),
    destination: value.destination.trim(),
    departureDate: value.departureDate,
    returnDate: value.returnDate,
    passengers: value.passengers,
    cabin: value.cabin,
    maxStops: value.maxStops,
    flexibleDays: value.flexibleDays,
    baggage: {
      included: value.baggage.included,
      minimumWeightKg: value.baggage.minimumWeightKg
    },
    budget: value.budget ? {
      amount: value.budget.amount,
      currency: value.budget.currency
    } : null,
    currency: value.currency,
    priorities: {
      price: value.priorities.price,
      shorterDuration: value.priorities.shorterDuration,
      direct: value.priorities.direct
    },
    preferredAirline: value.preferredAirline ? value.preferredAirline.trim() : null
  };
}

function isDateTime(value) {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value) &&
    Number.isFinite(Date.parse(value));
}

function optionalText(value, field, maxLength) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > maxLength) {
    throw new Error(`Некорректное поле результата: ${field}.`);
  }
  return value;
}

function normalizeFlight(value, tripType) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Поисковый API вернул некорректный рейс.");
  }
  const requiredText = ["id", "airline", "origin", "destination"];
  for (const field of requiredText) {
    if (typeof value[field] !== "string" || !value[field].trim() || value[field].length > 160) {
      throw new Error(`В рейсе отсутствует корректное поле ${field}.`);
    }
  }
  if (!isDateTime(value.departureAt) || !isDateTime(value.arrivalAt)) {
    throw new Error("Поисковый API вернул некорректное время рейса.");
  }
  if (!Number.isInteger(value.stops) || value.stops < 0 || value.stops > 10 ||
    !Number.isInteger(value.durationMinutes) || value.durationMinutes < 1 || value.durationMinutes > 10000) {
    throw new Error("Поисковый API вернул некорректную длительность или число пересадок.");
  }
  if (!Number.isFinite(value.price) || value.price < 0 ||
    typeof value.currency !== "string" || !/^[A-Z]{3}$/.test(value.currency)) {
    throw new Error("Поисковый API вернул некорректную цену.");
  }
  if (typeof value.bookingUrl !== "string") throw new Error("В результате отсутствует ссылка на предложение.");
  let bookingUrl;
  try {
    bookingUrl = new URL(value.bookingUrl);
  } catch {
    throw new Error("Поисковый API вернул некорректную ссылку.");
  }
  if (bookingUrl.protocol !== "https:") throw new Error("Ссылка на предложение должна использовать HTTPS.");

  const returnDepartureAt = optionalText(value.returnDepartureAt, "returnDepartureAt", 64);
  const returnArrivalAt = optionalText(value.returnArrivalAt, "returnArrivalAt", 64);
  if ((returnDepartureAt === null) !== (returnArrivalAt === null) ||
    (returnDepartureAt && (!isDateTime(returnDepartureAt) || !isDateTime(returnArrivalAt)))) {
    throw new Error("Поисковый API вернул некорректное время обратного рейса.");
  }
  if (tripType === "round-trip" && !returnDepartureAt) {
    throw new Error("В результатах для поездки туда-обратно нет обратного рейса.");
  }
  const returnDurationMinutes = value.returnDurationMinutes ?? null;
  if (returnDurationMinutes !== null &&
    (!Number.isInteger(returnDurationMinutes) || returnDurationMinutes < 1 || returnDurationMinutes > 10000)) {
    throw new Error("Поисковый API вернул некорректную длительность обратного рейса.");
  }
  if (returnDurationMinutes !== null && !returnDepartureAt) {
    throw new Error("Указана длительность без данных обратного рейса.");
  }

  return {
    id: value.id,
    airline: value.airline,
    flightNumber: optionalText(value.flightNumber, "flightNumber", 40),
    origin: value.origin,
    destination: value.destination,
    departureAt: value.departureAt,
    arrivalAt: value.arrivalAt,
    returnDepartureAt,
    returnArrivalAt,
    stops: value.stops,
    durationMinutes: value.durationMinutes,
    returnDurationMinutes,
    price: value.price,
    currency: value.currency,
    priceNote: optionalText(value.priceNote, "priceNote", 120),
    baggage: optionalText(value.baggage, "baggage", 200),
    bookingUrl: bookingUrl.toString(),
    sourceName: optionalText(value.sourceName, "sourceName", 100)
  };
}

function getApiEndpoint() {
  const endpoint = process.env.FLIGHTS_API_URL;
  if (!endpoint) {
    const error = new Error("Поисковый API не настроен. Укажите FLIGHTS_API_URL в файле .env.");
    error.statusCode = 503;
    throw error;
  }

  let url;
  try {
    url = new URL(endpoint);
  } catch {
    const error = new Error("FLIGHTS_API_URL должен быть корректным URL.");
    error.statusCode = 500;
    throw error;
  }
  const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (url.protocol !== "https:" && !localHttp) {
    const error = new Error("Для FLIGHTS_API_URL требуется HTTPS (кроме localhost при разработке).");
    error.statusCode = 500;
    throw error;
  }
  if (url.username || url.password) {
    const error = new Error("Не указывайте логин и пароль внутри FLIGHTS_API_URL.");
    error.statusCode = 500;
    throw error;
  }
  return url;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      const error = new Error("Размер запроса слишком велик.");
      error.statusCode = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("Переданы некорректные данные поиска.");
    error.statusCode = 400;
    throw error;
  }
}

async function searchFlights(criteria) {
  const endpoint = getApiEndpoint();
  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  if (process.env.FLIGHTS_API_KEY) {
    headers.Authorization = `Bearer ${process.env.FLIGHTS_API_KEY}`;
  }

  let upstream;
  try {
    upstream = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(criteria),
      signal: AbortSignal.timeout(20000),
      redirect: "error"
    });
  } catch (error) {
    if (error.name === "TimeoutError") {
      const timeout = new Error("Поиск превысил время ожидания. Попробуйте ещё раз.");
      timeout.statusCode = 504;
      throw timeout;
    }
    const unavailable = new Error("Не удалось связаться с поисковым API.");
    unavailable.statusCode = 502;
    throw unavailable;
  }
  if (!upstream.ok) {
    const error = new Error(`Поисковый API вернул ошибку (HTTP ${upstream.status}).`);
    error.statusCode = 502;
    throw error;
  }
  const contentLength = Number(upstream.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
    const error = new Error("Ответ поискового API слишком велик.");
    error.statusCode = 502;
    throw error;
  }

  let payload;
  try {
    const body = await upstream.text();
    if (Buffer.byteLength(body) > MAX_RESPONSE_BYTES) throw new Error("response too large");
    payload = JSON.parse(body);
  } catch {
    const error = new Error("Поисковый API вернул некорректный JSON.");
    error.statusCode = 502;
    throw error;
  }
  if (!payload || !Array.isArray(payload.flights)) {
    const error = new Error("Ответ поискового API должен содержать массив flights.");
    error.statusCode = 502;
    throw error;
  }

  try {
    return payload.flights.map((flight) => normalizeFlight(flight, criteria.tripType));
  } catch (error) {
    error.statusCode = 502;
    throw error;
  }
}

function createServer() {
  return http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");
    if (request.method === "GET" && requestUrl.pathname === "/api/health") {
      let configured = false;
      try {
        getApiEndpoint();
        configured = true;
      } catch {
        configured = false;
      }
      sendJson(response, 200, { configured });
      return;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/flights/search") {
      try {
        const criteria = validateCriteria(await readJsonBody(request));
        const flights = await searchFlights(criteria);
        sendJson(response, 200, { flights });
      } catch (error) {
        sendJson(response, error.statusCode || 400, { error: error.message || "Не удалось выполнить поиск." });
      }
      return;
    }

    if (request.method !== "GET") {
      sendJson(response, 405, { error: "Метод не поддерживается." });
      return;
    }
    const staticFiles = {
      "/": ["index.html", "text/html; charset=utf-8"],
      "/index.html": ["index.html", "text/html; charset=utf-8"],
      "/styles.css": ["styles.css", "text/css; charset=utf-8"],
      "/app.js": ["app.js", "text/javascript; charset=utf-8"]
    };
    const file = staticFiles[requestUrl.pathname];
    if (!file) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
      response.end("Не найдено");
      return;
    }
    response.writeHead(200, {
      "Content-Type": file[1],
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    fs.createReadStream(path.join(ROOT, file[0])).pipe(response);
  });
}

loadEnvironmentFile();

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "127.0.0.1";
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`Airfare Finder запущен: http://localhost:${port}`);
    try {
      getApiEndpoint();
      console.log("Поисковый API настроен.");
    } catch (error) {
      console.log(error.message);
    }
  });
}

module.exports = { createServer, normalizeFlight, validateCriteria };
