/* global chrono */

/**
 * Extrai candidatos de evento (título, data/hora, local, descrição) de um
 * texto livre, 100% localmente (sem chamadas de rede). Os resultados são
 * sempre um ponto de partida — o usuário revisa e corrige na tela do editor.
 */

const TIME_RANGE_RE =
  /(\d{1,2})[h:](\d{2})?\s*(?:h)?\s*(?:às|as|-|–|até)\s*(\d{1,2})[h:](\d{2})?/i;
const TIME_SINGLE_RE = /\b(\d{1,2})h(\d{2})?\b/i;

const LOCATION_RE =
  /\b(?:no|na|em)\s+([A-ZÀ-Ú][^,.;\n]{2,60})/;

function toHoursMinutes(h, m) {
  const hour = Math.min(23, Math.max(0, parseInt(h, 10)));
  const minute = m ? Math.min(59, parseInt(m, 10)) : 0;
  return { hour, minute };
}

function extractTimeRange(text) {
  const rangeMatch = text.match(TIME_RANGE_RE);
  if (rangeMatch) {
    const start = toHoursMinutes(rangeMatch[1], rangeMatch[2]);
    const end = toHoursMinutes(rangeMatch[3], rangeMatch[4]);
    return { start, end, matchedText: rangeMatch[0] };
  }
  const singleMatch = text.match(TIME_SINGLE_RE);
  if (singleMatch) {
    const start = toHoursMinutes(singleMatch[1], singleMatch[2]);
    return { start, end: null, matchedText: singleMatch[0] };
  }
  return null;
}

function extractLocation(text) {
  const match = text.match(LOCATION_RE);
  if (!match) return "";
  return match[1].trim().replace(/\s+/g, " ");
}

function extractTitle(text) {
  const firstLine = text.split(/\r?\n/)[0] || text;
  const cut = firstLine.split(/[.;]/)[0];
  const title = cut.trim();
  if (!title) return "Novo evento";
  return title.length > 100 ? `${title.slice(0, 97)}...` : title;
}

function dateKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function applyTime(date, hourMinute) {
  const result = new Date(date);
  result.setHours(hourMinute.hour, hourMinute.minute, 0, 0);
  return result;
}

/**
 * @param {string} text - texto selecionado pelo usuário
 * @param {Date} [referenceDate] - data de referência para expressões relativas
 * @returns {Array<{title:string, location:string, description:string, start:Date|null, end:Date|null, allDay:boolean}>}
 */
function parseSelection(text, referenceDate = new Date()) {
  const cleanText = text.trim();
  const description = cleanText;
  const location = extractLocation(cleanText);
  const title = extractTitle(cleanText);

  let chronoResults = [];
  try {
    chronoResults = chrono.pt.parse(cleanText, referenceDate, {
      forwardDate: true
    });
  } catch (e) {
    chronoResults = [];
  }
  if (chronoResults.length === 0) {
    try {
      chronoResults = chrono.en.parse(cleanText, referenceDate, {
        forwardDate: true
      });
    } catch (e) {
      chronoResults = [];
    }
  }

  const timeInfo = extractTimeRange(cleanText);

  // Deduplica por dia de calendário (vários matches podem cair no mesmo dia).
  const seenDays = new Map();
  for (const result of chronoResults) {
    const day = result.start.date();
    const key = dateKey(day);
    if (!seenDays.has(key)) seenDays.set(key, day);
  }

  if (seenDays.size === 0) {
    if (timeInfo) {
      // Achou horário mas nenhuma data explícita (ex: "reunião às 17h40"):
      // assume o dia de referência (hoje), já que é o caso mais comum em
      // mensagens de chat/e-mail sobre algo acontecendo no mesmo dia.
      const start = applyTime(referenceDate, timeInfo.start);
      const end = timeInfo.end
        ? applyTime(referenceDate, timeInfo.end)
        : new Date(start.getTime() + 60 * 60 * 1000);
      return [{ title, location, description, start, end, allDay: false }];
    }
    // Nenhuma data nem horário encontrado: devolve um único candidato vazio para edição manual.
    return [
      {
        title,
        location,
        description,
        start: null,
        end: null,
        allDay: false
      }
    ];
  }

  const events = [];
  for (const day of seenDays.values()) {
    if (timeInfo) {
      const start = applyTime(day, timeInfo.start);
      const end = timeInfo.end
        ? applyTime(day, timeInfo.end)
        : new Date(start.getTime() + 60 * 60 * 1000);
      events.push({ title, location, description, start, end, allDay: false });
    } else {
      // Sem horário detectado: evento de dia inteiro.
      const start = new Date(day);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      events.push({ title, location, description, start, end, allDay: true });
    }
  }

  return events;
}

if (typeof window !== "undefined") {
  window.InviteParser = { parseSelection };
}
