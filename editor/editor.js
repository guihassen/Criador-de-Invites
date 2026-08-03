/* global chrono, InviteParser, InviteIcs, InviteGcal */

function pad(n) {
  return String(n).padStart(2, "0");
}

function toDateTimeLocalValue(date) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

function toDateOnlyValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateTimeLocalValue(value, allDay) {
  if (!value) return null;
  if (allDay) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  const [datePart, timePart] = value.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm] = (timePart || "00:00").split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

function getJobId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("job");
}

function renderCard(event, template, container) {
  const node = template.content.firstElementChild.cloneNode(true);

  const titleInput = node.querySelector(".field-title");
  const alldayInput = node.querySelector(".field-allday");
  const startInput = node.querySelector(".field-start");
  const endInput = node.querySelector(".field-end");
  const locationInput = node.querySelector(".field-location");
  const descriptionInput = node.querySelector(".field-description");
  const exportBtn = node.querySelector(".btn-export-ics");
  const gcalBtn = node.querySelector(".btn-open-gcal");

  const now = new Date();
  const defaultStart = event.start || now;
  const defaultEnd =
    event.end || new Date(defaultStart.getTime() + 60 * 60 * 1000);

  titleInput.value = event.title || "";
  alldayInput.checked = Boolean(event.allDay);
  locationInput.value = event.location || "";
  descriptionInput.value = event.description || "";

  function applyDateInputType() {
    const type = alldayInput.checked ? "date" : "datetime-local";
    startInput.type = type;
    endInput.type = type;
    startInput.value = alldayInput.checked
      ? toDateOnlyValue(defaultStart)
      : toDateTimeLocalValue(defaultStart);
    endInput.value = alldayInput.checked
      ? toDateOnlyValue(defaultEnd)
      : toDateTimeLocalValue(defaultEnd);
  }
  applyDateInputType();

  alldayInput.addEventListener("change", () => {
    const type = alldayInput.checked ? "date" : "datetime-local";
    const currentStart = parseDateTimeLocalValue(startInput.value, !alldayInput.checked) || defaultStart;
    const currentEnd = parseDateTimeLocalValue(endInput.value, !alldayInput.checked) || defaultEnd;
    startInput.type = type;
    endInput.type = type;
    startInput.value = alldayInput.checked
      ? toDateOnlyValue(currentStart)
      : toDateTimeLocalValue(currentStart);
    endInput.value = alldayInput.checked
      ? toDateOnlyValue(currentEnd)
      : toDateTimeLocalValue(currentEnd);
  });

  function collectEvent() {
    const allDay = alldayInput.checked;
    const start = parseDateTimeLocalValue(startInput.value, allDay);
    const end = parseDateTimeLocalValue(endInput.value, allDay);
    return {
      title: titleInput.value.trim() || "Novo evento",
      location: locationInput.value.trim(),
      description: descriptionInput.value,
      start,
      end,
      allDay
    };
  }

  exportBtn.addEventListener("click", () => {
    const current = collectEvent();
    if (!current.start || !current.end) {
      alert("Preencha data de início e fim antes de exportar.");
      return;
    }
    InviteIcs.downloadIcs(current);
  });

  gcalBtn.addEventListener("click", () => {
    const current = collectEvent();
    if (!current.start || !current.end) {
      alert("Preencha data de início e fim antes de abrir no Google Agenda.");
      return;
    }
    const url = InviteGcal.buildGoogleCalendarUrl(current);
    window.open(url, "_blank", "noopener,noreferrer");
  });

  container.appendChild(node);
}

async function main() {
  const app = document.getElementById("app");
  const jobId = getJobId();

  if (!jobId) {
    app.innerHTML = '<p id="error-state">Nenhum job informado na URL.</p>';
    return;
  }

  const key = `job:${jobId}`;
  const stored = await chrome.storage.local.get(key);
  const job = stored[key];

  if (!job || !job.text) {
    app.innerHTML =
      '<p id="error-state">Seleção não encontrada (a janela pode ter expirado). Selecione o texto novamente e use o menu de contexto.</p>';
    return;
  }

  // Libera o storage: o texto já está carregado na tela.
  chrome.storage.local.remove(key);

  const events = InviteParser.parseSelection(job.text, new Date());

  app.innerHTML = "";
  const template = document.getElementById("event-card-template");
  for (const event of events) {
    renderCard(event, template, app);
  }
}

document.addEventListener("DOMContentLoaded", main);
