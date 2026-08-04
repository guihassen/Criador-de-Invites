/* global chrono */

/**
 * Extrai candidatos de evento (título, data/hora, local, descrição) de um
 * texto livre, 100% localmente (sem chamadas de rede). Os resultados são
 * sempre um ponto de partida — o usuário revisa e corrige na tela do editor.
 */

// Reconhece um único horário em qualquer um destes formatos:
//   20h        20h00        20hs       20hrs
//   20:00      20:00h
//   20 horas   20 horas e 30 (minutos)
//   meio-dia   meia-noite
//   8pm / 8 am (suporte solto a am/pm, caso o texto venha em inglês)
// Cada alternativa exige um marcador explícito (h/hs/hrs/horas/:/am/pm) —
// nunca casa um número solto, pra não confundir preço, ano etc. com hora.
const TIME_TOKEN_RE = new RegExp(
  "(?<ch>\\d{1,2}):(?<cm>\\d{2})\\s*h?(?:\\s*(?<cap>am|pm))?\\b" +
    "|(?<eh>\\d{1,2})h\\s+e\\s+(?<em>\\d{1,2})\\b" +
    "|(?<hh>\\d{1,2})\\s*h\\s*(?<hm>\\d{2})?(?:\\s*(?<hap>am|pm))?\\b" +
    "|(?<xh>\\d{1,2})\\s*(?:hs|hrs)\\b" +
    "|(?<oh>\\d{1,2})\\s*horas(?:\\s+e\\s+(?<om>\\d{1,2})\\s*(?:min(?:utos)?)?)?\\b" +
    "|(?<oap>\\d{1,2})\\s*(?<oapv>am|pm)\\b" +
    "|(?<noon>meio[\\s-]?dia)" +
    "|(?<midnight>meia[\\s-]?noite)",
  "gi"
);

// Palavras/símbolos aceitos entre dois horários pra formar um intervalo
// (ex: "das 14h às 15h", "14h-15h", "entre 14h e 15h", "de 14h a 15h").
const RANGE_CONNECTOR_RE = /^(?:às|as|a|e|-|–|até)$/i;

const LOCATION_RE =
  /\b(?:no|na|em)\s+([A-ZÀ-Ú][^,.;\n]{2,60})/;

function toHoursMinutes(h, m, ampm) {
  let hour = Math.min(23, Math.max(0, parseInt(h, 10)));
  const minute = m ? Math.min(59, parseInt(m, 10)) : 0;
  if (ampm) {
    const isPm = ampm.toLowerCase() === "pm";
    if (isPm && hour < 12) hour += 12;
    if (!isPm && hour === 12) hour = 0;
  }
  return { hour, minute };
}

function timeFromTokenMatch(match) {
  const g = match.groups;
  if (g.ch !== undefined) return toHoursMinutes(g.ch, g.cm, g.cap);
  if (g.eh !== undefined) return toHoursMinutes(g.eh, g.em);
  if (g.hh !== undefined) return toHoursMinutes(g.hh, g.hm, g.hap);
  if (g.xh !== undefined) return toHoursMinutes(g.xh, undefined);
  if (g.oh !== undefined) return toHoursMinutes(g.oh, g.om);
  if (g.oap !== undefined) return toHoursMinutes(g.oap, undefined, g.oapv);
  if (g.noon !== undefined) return { hour: 12, minute: 0 };
  if (g.midnight !== undefined) return { hour: 0, minute: 0 };
  return null;
}

function findTimeTokens(text) {
  const tokens = [];
  TIME_TOKEN_RE.lastIndex = 0;
  let match;
  while ((match = TIME_TOKEN_RE.exec(text)) !== null) {
    const time = timeFromTokenMatch(match);
    if (time) {
      tokens.push({
        time,
        index: match.index,
        end: match.index + match[0].length,
        raw: match[0]
      });
    }
    if (match[0].length === 0) TIME_TOKEN_RE.lastIndex++;
  }
  return tokens;
}

function extractTimeRange(text) {
  const tokens = findTimeTokens(text);
  if (tokens.length === 0) return null;

  if (tokens.length >= 2) {
    const between = text.slice(tokens[0].end, tokens[1].index).trim();
    if (RANGE_CONNECTOR_RE.test(between)) {
      return {
        start: tokens[0].time,
        end: tokens[1].time,
        matchedText: text.slice(tokens[0].index, tokens[1].end)
      };
    }
  }

  return { start: tokens[0].time, end: null, matchedText: tokens[0].raw };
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

  // Descarta matches de baixa confiança: o chrono às vezes "acha" uma data em
  // palavras comuns dentro de textos longos e ruidosos (ex: "Noite" de um
  // título, ou "de 10" de "10 anos"). Só aceita o match se ele tiver uma data
  // explícita (dia+mês certos) ou um dia da semana explícito (ex: "sábado").
  const confidentResults = chronoResults.filter((result) => {
    const start = result.start;
    const hasExplicitDate = start.isCertain("day") && start.isCertain("month");
    const hasExplicitWeekday = start.isCertain("weekday");
    return hasExplicitDate || hasExplicitWeekday;
  });

  // Deduplica por dia de calendário (vários matches podem cair no mesmo dia).
  const seenDays = new Map();
  for (const result of confidentResults) {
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

  // Limita o número de cards gerados: textos longos e ruidosos podem produzir
  // vários "dias" candidatos, e mais que isso vira ruído em vez de ajuda.
  const MAX_EVENTS = 5;
  const sortedDays = [...seenDays.values()].sort((a, b) => a - b).slice(0, MAX_EVENTS);

  const events = [];
  for (const day of sortedDays) {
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
