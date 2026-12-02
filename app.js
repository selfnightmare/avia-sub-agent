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
const promptOutput = document.querySelector("#generated-prompt");
const copyStatus = document.querySelector("#copy-status");
const swapButton = document.querySelector("#swap-route");

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readableDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

const today = localDateString(new Date());
departureInput.min = today;
returnInput.min = today;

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
    result.hidden = true;
  });
});

function syncReturnMinimum() {
  returnInput.min = departureInput.value || today;
  if (returnInput.value && returnInput.value < returnInput.min) {
    returnInput.value = "";
  }
}

departureInput.addEventListener("change", syncReturnMinimum);
flexibleDates.addEventListener("change", () => {
  flexibleDays.disabled = !flexibleDates.checked;
});
baggageInput.addEventListener("change", () => {
  baggageWeight.hidden = !baggageInput.checked;
});

swapButton.addEventListener("click", () => {
  const origin = document.querySelector("#origin");
  const destination = document.querySelector("#destination");
  const previousOrigin = origin.value;
  origin.value = destination.value;
  destination.value = previousOrigin;
  result.hidden = true;
});

function buildPrompt() {
  const origin = document.querySelector("#origin").value.trim();
  const destination = document.querySelector("#destination").value.trim();
  const departure = readableDate(departureInput.value);
  const roundTrip = tripTypeInput.value === "round-trip";
  const passengers = document.querySelector("#passengers").value;
  const cabin = document.querySelector("#cabin").value;
  const stops = document.querySelector("#stops").value;
  const lines = [
    `Найди авиабилеты ${roundTrip ? "туда-обратно" : "в одну сторону"}: ${origin} — ${destination}.`,
    `Дата вылета: ${departure}${roundTrip ? `, дата возвращения: ${readableDate(returnInput.value)}` : ""}.`,
    `Пассажиры: ${passengers} ${passengers === "1" ? "взрослый" : "взрослых"}, класс: ${cabin}.`,
    `Пересадки: ${stops}. Покажи актуальные варианты, полную цену, расписание, длительность и ссылки на проверенные источники.`
  ];

  if (baggageInput.checked) {
    lines.push(`Нужен регистрируемый багаж не менее ${document.querySelector("#bag-weight").value}.`);
  }
  if (flexibleDates.checked) {
    lines.push(`Даты гибкие в пределах ${flexibleDays.value} ${flexibleDays.value === "1" ? "дня" : "дней"}.`);
  }

  const budget = document.querySelector("#budget").value;
  if (budget) {
    lines.push(`Бюджет: до ${budget} ${document.querySelector("#currency").value}.`);
  }

  const priorities = [];
  if (document.querySelector("#priority-price").checked) priorities.push("минимальная цена");
  if (document.querySelector("#priority-speed").checked) priorities.push("короткое время в пути");
  if (document.querySelector("#priority-direct").checked) priorities.push("прямые рейсы");
  if (priorities.length) lines.push(`Приоритеты: ${priorities.join(", ")}.`);

  const airline = document.querySelector("#airline").value.trim();
  if (airline) lines.push(`Предпочтительная авиакомпания: ${airline}.`);

  lines.push("Не выдумывай цены и условия; отдельно отметь данные, которые не удалось подтвердить.");
  return lines.join("\n");
}

form.addEventListener("input", () => {
  result.hidden = true;
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  syncReturnMinimum();
  if (!form.reportValidity()) return;

  promptOutput.value = buildPrompt();
  result.hidden = false;
  copyStatus.textContent = "Скопируйте запрос и отправьте его агенту Airfare Finder в Copilot Chat.";
  result.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

document.querySelector("#copy-prompt").addEventListener("click", async () => {
  if (!promptOutput.value) return;

  if (!navigator.clipboard || !window.isSecureContext) {
    promptOutput.focus();
    promptOutput.select();
    copyStatus.textContent = "Автокопирование недоступно. Текст выделен — скопируйте его вручную.";
    return;
  }

  try {
    await navigator.clipboard.writeText(promptOutput.value);
    copyStatus.textContent = "Скопировано. Теперь вставьте запрос в Copilot Chat с агентом Airfare Finder.";
  } catch (error) {
    promptOutput.focus();
    promptOutput.select();
    copyStatus.textContent = "Не удалось скопировать автоматически. Текст выделен — скопируйте его вручную.";
  }
});
