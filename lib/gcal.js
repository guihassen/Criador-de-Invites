/**
 * Monta a URL de template do Google Agenda para abrir o evento revisado
 * em uma nova aba (sem nenhuma chamada de API).
 */

function pad(n) {
  return String(n).padStart(2, "0");
}

function toUtcStamp(date) {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function toDateOnly(date) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;
}

/**
 * @param {{title:string, location:string, description:string, start:Date, end:Date, allDay:boolean}} event
 * @returns {string} URL pronta para abrir em nova aba
 */
function buildGoogleCalendarUrl(event) {
  const params = new URLSearchParams();
  params.set("action", "TEMPLATE");
  params.set("text", event.title || "Novo evento");
  if (event.description) params.set("details", event.description);
  if (event.location) params.set("location", event.location);

  const dates = event.allDay
    ? `${toDateOnly(event.start)}/${toDateOnly(event.end)}`
    : `${toUtcStamp(event.start)}/${toUtcStamp(event.end)}`;
  params.set("dates", dates);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

if (typeof window !== "undefined") {
  window.InviteGcal = { buildGoogleCalendarUrl };
}
