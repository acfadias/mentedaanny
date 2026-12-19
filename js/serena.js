// Serena: mamadas, ordenhas (power pumping), sono, fraldas, medidas, vacinas e marcos.
import * as S from './store.js';
import { ymd, addDias, pad } from './rotina.js';

const MIN = 60000, HORA = 3600000, DIA = 86400000;

// ---------- Perfil ----------
const PERFIL_PADRAO = { nasc: null, peso: null, comp: null, intervaloMin: 210, intervaloMax: 240, ordenhaCada: 180, powerHora: '07:00', vitD: true };
export const perfil = () => ({ ...PERFIL_PADRAO, ...S.get('serena:perfil', {}) });
export const salvarPerfil = mud => S.update('serena:perfil', {}, p => ({ ...p, ...mud }));

export function idade(agora = Date.now()) {
  const p = perfil(); if (!p.nasc) return null;
  const nasc = new Date(p.nasc).getTime(), dias = Math.floor((agora - nasc) / DIA);
  const sem = Math.floor(dias / 7), meses = Math.floor(dias / 30.44);
  const txt = dias < 1 ? 'recém-nascida' : dias < 14 ? `${dias} ${dias === 1 ? 'dia' : 'dias'}` : dias < 90 ? `${sem} semanas${dias % 7 ? ` e ${dias % 7} ${dias % 7 === 1 ? 'dia' : 'dias'}` : ''}` : `${meses} meses`;
  return { dias, sem, meses, txt, nasc };
}

// ---------- Eventos (um mapa por dia; aparelhos diferentes se somam) ----------
// tipos: mamada, ordenha, sono, fralda, banho, remedio, medida, nota
const chaveDia = ms => 'serena:dia:' + ymd(new Date(ms));
export function salvarEvento(ev) {
  const e = { ...ev, id: ev.id || Math.random().toString(36).slice(2, 10), t: Date.now() };
  if (ev.id && ev._diaAntigo && ev._diaAntigo !== chaveDia(e.ini)) apagarEvento({ id: ev.id, ini: ev._iniAntigo });
  delete e._diaAntigo; delete e._iniAntigo;
  S.update(chaveDia(e.ini), {}, m => { m[e.id] = e; if (m._x) delete m._x[e.id]; });
  return e;
}
export function apagarEvento(ev) {
  S.update(chaveDia(ev.ini), {}, m => { delete m[ev.id]; m._x = { ...(m._x || {}), [ev.id]: Date.now() }; });
}
export function doDia(d) {
  const m = S.get('serena:dia:' + ymd(d), {}) || {};
  return Object.entries(m).filter(([k]) => k !== '_x').map(([, v]) => v).sort((a, b) => a.ini - b.ini);
}
export function ultimos(dias = 2, agora = new Date()) {
  const out = [];
  for (let i = dias - 1; i >= 0; i--) out.push(...doDia(addDias(agora, -i)));
  return out.sort((a, b) => a.ini - b.ini);
}

// ---------- Estado atual ----------
export function estado(agora = Date.now()) {
  const evs = ultimos(3, new Date(agora)), p = perfil();
  const mamadas = evs.filter(e => e.tipo === 'mamada');
  const ult = mamadas[mamadas.length - 1] || null;
  const proxMin = ult ? ult.ini + p.intervaloMin * MIN : null, proxMax = ult ? ult.ini + p.intervaloMax * MIN : null;
  const ordenhas = evs.filter(e => e.tipo === 'ordenha');
  const ultOrd = ordenhas[ordenhas.length - 1] || null;
  const proxOrd = ultOrd ? (ultOrd.fim || ultOrd.ini) + p.ordenhaCada * MIN : null;
  const sonos = evs.filter(e => e.tipo === 'sono');
  const dormindo = sonos.find(e => !e.fim) || null;
  const ultSono = sonos.filter(e => e.fim).pop() || null;
  return { ult, proxMin, proxMax, ultOrd, proxOrd, dormindo, acordadaDesde: !dormindo && ultSono ? ultSono.fim : null };
}

// ---------- Resumos ----------
export function resumoDia(d) {
  const evs = doDia(d);
  const mam = evs.filter(e => e.tipo === 'mamada');
  const ord = evs.filter(e => e.tipo === 'ordenha');
  const a0 = new Date(d); a0.setHours(0, 0, 0, 0); const a1 = a0.getTime() + DIA;
  // sono que cruza a meia-noite conta no dia certo
  const sonos = [...doDia(addDias(d, -1)), ...evs].filter(e => e.tipo === 'sono');
  const sonoMs = sonos.reduce((s, e) => s + Math.max(0, Math.min(e.fim || Date.now(), a1) - Math.max(e.ini, a0.getTime())), 0);
  const intervalos = mam.slice(1).map((e, i) => e.ini - mam[i].ini);
  return {
    mamadas: mam.length, ml: mam.reduce((s, e) => s + (Number(e.ml) || 0), 0),
    intervaloMedio: intervalos.length ? intervalos.reduce((a, b) => a + b, 0) / intervalos.length : null,
    sonoH: sonoMs / HORA, xixi: evs.filter(e => e.tipo === 'fralda' && /xixi|ambos/.test(e.fralda)).length,
    coco: evs.filter(e => e.tipo === 'fralda' && /coco|ambos/.test(e.fralda)).length,
    ordenhas: ord.length, mlOrdenha: ord.reduce((s, e) => s + (Number(e.ml) || 0), 0), power: ord.filter(e => e.power).length,
  };
}
export const semana = (agora = new Date()) => Array.from({ length: 7 }, (_, i) => { const d = addDias(agora, i - 6); return { d, ...resumoDia(d) }; });

// ---------- Power pumping e ordenha ----------
export const POWER = [
  { t: 'Massagem', min: 3, d: 'Movimentos circulares da base para o mamilo, compressa morna se ajudar.' },
  { t: 'Bomba', min: 20, d: 'Sucção no nível confortável (nunca no máximo). Comprima o seio enquanto bombeia.' },
  { t: 'Descanso', min: 10, d: 'Água, respiração, olhe uma foto da Serena.' },
  { t: 'Bomba', min: 10, d: 'Mesmo nível de sucção. Massageie as áreas mais cheias.' },
  { t: 'Descanso', min: 10, d: 'Mais água. Pode comer algo.' },
  { t: 'Bomba', min: 10, d: 'Última rodada. Termine 2 min depois da última gota.' },
  { t: 'Ordenha manual', min: 3, d: 'Alguns minutos à mão ajudam a esvaziar melhor.' },
];
export const SIMPLES = [
  { t: 'Massagem', min: 2, d: 'Da base para o mamilo, nos dois seios.' },
  { t: 'Bomba', min: 15, d: 'Até 2 minutos depois da última gota. Comprima o seio enquanto bombeia.' },
  { t: 'Ordenha manual', min: 3, d: 'Finalize à mão para esvaziar bem.' },
];
export const SEU_METODO = [
  { t: 'Massagem', min: 3, d: 'Movimentos circulares nos seios.' },
  { t: 'Bomba', min: 10, d: 'Sucção confortável.' }, { t: 'Descanso', min: 5, d: 'Água e respiração.' },
  { t: 'Bomba', min: 10, d: 'Sucção confortável.' }, { t: 'Descanso', min: 5, d: 'Água e respiração.' },
  { t: 'Bomba', min: 8, d: 'Finalize entre 5 e 10 minutos.' },
];

// Agenda sugerida de ordenhas do dia: a cada N horas a partir das 6h, com uma de madrugada, e o power pumping no horário escolhido
export function agendaOrdenhas(d = new Date()) {
  const p = perfil(), out = [];
  for (let m = 6 * 60; m < 24 * 60; m += p.ordenhaCada) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  out.push('03:00');
  return [...new Set(out)].sort();
}

// ---------- Vacinas e consultas (calendário do SUS; confirme na caderneta) ----------
export const AGENDA_SAUDE = [
  { id: 'bcg', dias: 0, t: 'BCG e Hepatite B', tipo: 'vacina', obs: 'Normalmente feitas na maternidade.' },
  { id: 'pezinho', dias: 3, t: 'Teste do pezinho', tipo: 'exame', obs: 'Entre o 3º e o 5º dia de vida.' },
  { id: 'consulta1', dias: 5, t: 'Primeira consulta com a pediatra', tipo: 'consulta', obs: 'Na primeira semana.' },
  { id: 'consulta-mae', dias: 7, t: 'Consulta pós-parto da mamãe', tipo: 'mae', obs: 'Entre 7 e 10 dias, e de novo até 42 dias.' },
  { id: 'consulta30', dias: 30, t: 'Consulta de 1 mês', tipo: 'consulta' },
  { id: 'v2', dias: 61, t: 'Vacinas de 2 meses: Penta, VIP, Pneumo e Rotavírus', tipo: 'vacina' },
  { id: 'v3', dias: 91, t: 'Vacina de 3 meses: Meningocócica', tipo: 'vacina' },
  { id: 'v4', dias: 122, t: 'Vacinas de 4 meses: Penta, VIP, Pneumo e Rotavírus', tipo: 'vacina' },
  { id: 'v5', dias: 152, t: 'Vacina de 5 meses: Meningocócica', tipo: 'vacina' },
  { id: 'v6', dias: 183, t: 'Vacinas de 6 meses: Penta, VIP, Influenza e COVID-19', tipo: 'vacina' },
];
export const MARCOS = [
  { mes: 0, t: 'Fixa o olhar no seu rosto' }, { mes: 0, t: 'Se acalma com a sua voz' },
  { mes: 1, t: 'Reage a sons' }, { mes: 1, t: 'Levanta a cabeça por instantes de bruços' },
  { mes: 2, t: 'Primeiro sorriso social' }, { mes: 2, t: 'Acompanha objetos com os olhos' },
  { mes: 3, t: 'Sustenta a cabeça' }, { mes: 3, t: 'Leva as mãos à boca' },
  { mes: 4, t: 'Ri alto' }, { mes: 4, t: 'Rola de bruços' },
  { mes: 6, t: 'Senta com apoio' }, { mes: 6, t: 'Balbucia (“ba”, “ma”)' },
];
export const feitos = () => S.get('serena:feitos', {});
export const marcar = (id, on) => S.update('serena:feitos', {}, m => { if (on) m[id] = Date.now(); else delete m[id]; });
export const medidas = () => (S.get('serena:medidas', []) || []).slice().sort((a, b) => a.data.localeCompare(b.data));
export const addMedida = m => S.update('serena:medidas', [], l => { l.push({ id: Math.random().toString(36).slice(2, 9), ...m }); });

// ---------- Formatos ----------
export const hm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dur = ms => { const m = Math.round(Math.abs(ms) / MIN); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ''}`; };
