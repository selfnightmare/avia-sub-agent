const form = document.querySelector("#trip-form");
const tripTypeInput = document.querySelector("#trip-type");
const tripButtons = document.querySelectorAll(".trip-option");
const departureInput = document.querySelector("#departure");
const returnInput = document.querySelector("#return");
const returnField = document.querySelector("#return-field");
const flexibleDates = document.querySelector("#flexible-dates");
const flexibleDays = document.querySelector("#flexible-days");
const baggageInput = document.querySelector("#baggage");
const baggageWeight = document.querySelector("#baggage-weight");
const result = document.querySelector("#result");
const resultCount = document.querySelector("#result-count");
const searchStatus = document.querySelector("#search-status");
const flightResults = document.querySelector("#flight-results");
const searchButton = document.querySelector("#search-button");
const serviceStatus = document.querySelector("#service-status");
const serviceStatusDot = document.querySelector("#service-status-dot");
let activeSearch;

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const today = localDateString(new Date());
departureInput.min = today;
returnInput.min = today;

function syncReturnMinimum() {
  returnInput.min = departureInput.value || today;
  if (returnInput.value && returnInput.value < returnInput.min) {
    returnInput.value = "";
  }
}

function hideResults() {
  if (activeSearch) activeSearch.abort();
  activeSearch = null;
  result.hidden = true;
  result.setAttribute("aria-busy", "false");
  flightResults.replaceChildren();
  resultCount.hidden = true;
  searchButton.disabled = false;
  searchButton.querySelector("span").textContent = "Найти билеты";
}

tripButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const roundTrip = button.dataset.trip === "round-trip";
    tripTypeInput.value = roundTrip ? "round-trip" : "one-way";
    tripButtons.forEach((option) => {
      const active = option === button;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-pressed", String(active));
    });
    returnField.hidden = !roundTrip;
    returnInput.disabled = !roundTrip;
    returnInput.required = roundTrip;
    if (!roundTrip) returnInput.value = "";
    syncReturnMinimum();
    hideResults();
  });
});

departureInput.addEventListener("change", syncReturnMinimum);
flexibleDates.addEventListener("change", () => {
  flexibleDays.disabled = !flexibleDates.checked;
});
baggageInput.addEventListener("change", () => {
  baggageWeight.hidden = !baggageInput.checked;
});

document.querySelector("#swap-route").addEventListener("click", () => {
  const origin = document.querySelector("#origin");
  const destination = document.querySelector("#destination");
  const previousOrigin = origin.value;
  origin.value = destination.value;
  destination.value = previousOrigin;
  hideResults();
});

form.addEventListener("input", hideResults);

function buildCriteria() {
  const budgetValue = document.querySelector("#budget").value;
  const maxStops = document.querySelector("#stops").value;

  return {
    tripType: tripTypeInput.value,
    origin: document.querySelector("#origin").value.trim(),
    destination: document.querySelector("#destination").value.trim(),
    departureDate: departureInput.value,
    returnDate: tripTypeInput.value === "round-trip" ? returnInput.value : null,
    passengers: Number(document.querySelector("#passengers").value),
    cabin: document.querySelector("#cabin").value,
    maxStops: maxStops === "any" ? null : Number(maxStops),
    flexibleDays: flexibleDates.checked ? Number(flexibleDays.value) : null,
    baggage: {
      included: baggageInput.checked,
      minimumWeightKg: baggageInput.checked ? Number.parseInt(document.querySelector("#bag-weight").value, 10) : null
    },
    budget: budgetValue ? {
      amount: Number(budgetValue),
      currency: document.querySelector("#currency").value
    } : null,
    currency: document.querySelector("#currency").value,
    priorities: {
      price: document.querySelector("#priority-price").checked,
      shorterDuration: document.querySelector("#priority-speed").checked,
      direct: document.querySelector("#priority-direct").checked
    },
    preferredAirline: document.querySelector("#airline").value.trim() || null
  };
}

function addTextElement(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function formatPrice(price, currency) {
  try {
    return new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency,
      maximumFractionDigits: 2
    }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

function formatDateTime(value) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return value;
  const [, year, month, day, hour, minute] = match;
  const localDate = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const dateLabel = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC"
  }).format(localDate);
  return `${dateLabel}, ${hour}:${minute}`;
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} ч ${remainingMinutes} мин` : `${hours} ч`;
}

function formatFlightCount(count) {
  const lastTwoDigits = count % 100;
  const lastDigit = count % 10;
  const label = lastTwoDigits >= 11 && lastTwoDigits <= 14
    ? "вариантов"
    : lastDigit === 1
      ? "вариант"
      : lastDigit >= 2 && lastDigit <= 4
        ? "варианта"
        : "вариантов";
  return `${count} ${label}`;
}

function appendLeg(card, label, departure, arrival) {
  const leg = document.createElement("div");
  leg.className = "flight-leg";
  addTextElement(leg, "span", "leg-label", label);
  const times = document.createElement("div");
  times.className = "leg-times";
  addTextElement(times, "strong", "", formatDateTime(departure));
  addTextElement(times, "span", "leg-arrow", "→");
  addTextElement(times, "strong", "", formatDateTime(arrival));
  leg.append(times);
  card.append(leg);
}

function createFlightCard(flight) {
  const card = document.createElement("article");
  card.className = "flight-card";

  const top = document.createElement("div");
  top.className = "flight-card-top";
  const airline = flight.flightNumber ? `${flight.airline} · ${flight.flightNumber}` : flight.airline;
  addTextElement(top, "strong", "airline-name", airline);
  addTextElement(top, "span", "flight-stops", flight.stops === 0 ? "Прямой рейс" : `${flight.stops} пересадки`);
  card.append(top);

  const route = document.createElement("p");
  route.className = "flight-route";
  addTextElement(route, "span", "", flight.origin);
  addTextElement(route, "span", "route-arrow", "→");
  addTextElement(route, "span", "", flight.destination);
  card.append(route);
  appendLeg(card, "Вылет", flight.departureAt, flight.arrivalAt);
  if (flight.returnDepartureAt) {
    appendLeg(card, "Обратно", flight.returnDepartureAt, flight.returnArrivalAt);
  }

  const details = document.createElement("div");
  details.className = "flight-details";
  const durationLabel = flight.returnDurationMinutes
    ? `В пути: ${formatDuration(flight.durationMinutes)} · обратно ${formatDuration(flight.returnDurationMinutes)}`
    : `В пути: ${formatDuration(flight.durationMinutes)}`;
  addTextElement(details, "span", "", durationLabel);
  addTextElement(details, "span", "", flight.baggage || "Условия багажа уточняйте у продавца");
  card.append(details);

  const footer = document.createElement("div");
  footer.className = "flight-card-footer";
  const price = document.createElement("div");
  price.className = "flight-price";
  addTextElement(price, "strong", "", formatPrice(flight.price, flight.currency));
  addTextElement(price, "span", "", flight.priceNote || (flight.sourceName ? `Источник: ${flight.sourceName}` : "цена по данным источника"));
  footer.append(price);

  const link = document.createElement("a");
  link.className = "flight-link";
  link.href = flight.bookingUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "К предложению";
  footer.append(link);
  card.append(footer);
  return card;
}

function setSearchError(message) {
  resultCount.hidden = true;
  searchStatus.className = "search-status is-error";
  searchStatus.textContent = message;
}

async function searchFlights(criteria, signal) {
  let response;
  try {
    response = await fetch("/api/flights/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(criteria),
      signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Не удалось подключиться к серверу поиска. Запустите приложение и попробуйте ещё раз.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Сервер поиска вернул некорректный ответ.");
  }
  if (!response.ok) {
    throw new Error(payload.error || `Поиск не выполнен (ошибка ${response.status}).`);
  }
  if (!payload || !Array.isArray(payload.flights)) {
    throw new Error("Сервер поиска вернул данные в неподдерживаемом формате.");
  }
  return payload.flights;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  syncReturnMinimum();
  if (!form.reportValidity()) return;

  hideResults();
  const controller = new AbortController();
  activeSearch = controller;
  result.hidden = false;
  result.setAttribute("aria-busy", "true");
  resultCount.hidden = true;
  flightResults.replaceChildren();
  searchStatus.className = "search-status is-loading";
  searchStatus.textContent = "Ищем подходящие рейсы…";
  searchButton.disabled = true;
  searchButton.querySelector("span").textContent = "Идёт поиск…";
  result.scrollIntoView({ behavior: "smooth", block: "nearest" });

  try {
    const flights = await searchFlights(buildCriteria(), controller.signal);
    if (activeSearch !== controller) return;
    result.setAttribute("aria-busy", "false");
    searchButton.disabled = false;
    searchButton.querySelector("span").textContent = "Найти билеты";

    if (flights.length === 0) {
      resultCount.hidden = true;
      searchStatus.className = "search-status is-empty";
      searchStatus.textContent = "По этим параметрам рейсы не найдены. Попробуйте изменить даты или условия.";
      return;
    }

    searchStatus.className = "search-status";
    searchStatus.textContent = "Цены и наличие мест предоставлены поисковым источником и могут измениться.";
    resultCount.textContent = formatFlightCount(flights.length);
    resultCount.hidden = false;
    flightResults.replaceChildren(...flights.map(createFlightCard));
  } catch (error) {
    if (error.name === "AbortError" || activeSearch !== controller) return;
    result.setAttribute("aria-busy", "false");
    searchButton.disabled = false;
    searchButton.querySelector("span").textContent = "Найти билеты";
    setSearchError(error.message);
  }
});

async function checkSearchService() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) throw new Error("Health check failed");
    const status = await response.json();
    serviceStatus.textContent = status.configured ? "Источник поиска настроен" : "Требуется настроить поисковый API";
    serviceStatusDot.classList.toggle("is-offline", !status.configured);
  } catch {
    serviceStatus.textContent = "Запустите сервер для поиска";
    serviceStatusDot.classList.add("is-offline");
  }
}

checkSearchService();
