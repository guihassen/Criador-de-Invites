/**
 * Geração de arquivo .ics (RFC 5545) a partir de um evento revisado pelo usuário.
 */

function pad(n) {
  return String(n).padStart(2, "0");
}

// Formato "floating time" (sem Z, sem TZID): a maioria dos clientes de
// calendário interpreta como horário local do dispositivo que importa.
function formatLocalDateTime(date) {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function formatLocalDate(date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

function escapeText(str) {
  return String(str || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function foldLine(line) {
  // RFC 5545 recomenda quebrar linhas com mais de 75 octetos.
  if (line.length <= 75) return line;
  let result = "";
  let remaining = line;
  while (remaining.length > 75) {
    result += `${remaining.slice(0, 75)}\r\n `;
    remaining = remaining.slice(75);
  }
  return result + remaining;
}

/**
 * @param {{title:string, location:string, description:string, start:Date, end:Date, allDay:boolean}} event
 * @returns {string} conteúdo do arquivo .ics
 */
function buildIcsContent(event) {
  const uid = `${crypto.randomUUID()}@criador-de-invites`;
  const dtstamp = formatLocalDateTime(new Date()).replace(/T.*/, "T000000Z");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Criador de Invites//PT-BR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`
  ];

  if (event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${formatLocalDate(event.start)}`);
    lines.push(`DTEND;VALUE=DATE:${formatLocalDate(event.end)}`);
  } else {
    lines.push(`DTSTART:${formatLocalDateTime(event.start)}`);
    lines.push(`DTEND:${formatLocalDateTime(event.end)}`);
  }

  lines.push(`SUMMARY:${escapeText(event.title)}`);
  if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
  if (event.description) {
    lines.push(`DESCRIPTION:${escapeText(event.description)}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR");

  return lines.map(foldLine).join("\r\n");
}

function slugify(str) {
  return String(str || "evento")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 50) || "evento";
}

/**
 * Gera o .ics e dispara o download no navegador.
 * @param {{title:string, location:string, description:string, start:Date, end:Date, allDay:boolean}} event
 */
function downloadIcs(event) {
  const content = buildIcsContent(event);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slugify(event.title)}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

if (typeof window !== "undefined") {
  window.InviteIcs = { buildIcsContent, downloadIcs };
}
