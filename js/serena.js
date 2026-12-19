// Serena: mamadas, ordenhas (power pumping), sono, fraldas, medidas, vacinas e marcos.
import * as S from './store.js';
import { ymd, addDias, pad } from './rotina.js';

const MIN = 60000, HORA = 3600000, DIA = 86400000;

// ---------- Perfil ----------
const PERFIL_PADRAO = { nasc: null, peso: null, comp: null, intervaloMin: 210, intervaloMax: 240, ordenhaCada: 180, powerHora: '07:00', vitD: true };
export const perfil = () => ({ ...PERFIL_PADRAO, ...S.get('serena:perfil', {}) });
export const salvarPerfil = mud => S.update('serena:perfil', {}, p => ({ ...p, ...mud }));

export const NASCIMENTO = '2026-12-14'; // segunda-feira, 14/12/2026
const inicioDia = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export function idade(agora = Date.now()) {
  const p = perfil(); const nascTxt = p.nasc || NASCIMENTO + 'T00:00';
  const nasc = new Date(nascTxt).getTime(), dias = Math.round((inicioDia(agora) - inicioDia(nasc)) / DIA); // dias de vida pelo calendário
  const sem = Math.floor(dias / 7), meses = Math.floor(dias / 30.44);
  const txt = dias < 1 ? 'recém-nascida' : dias < 14 ? `${dias} ${dias === 1 ? 'dia' : 'dias'}` : dias < 90 ? `${sem} semanas${dias % 7 ? ` e ${dias % 7} ${dias % 7 === 1 ? 'dia' : 'dias'}` : ''}` : `${meses} meses`;
  return { dias, sem, meses, txt, nasc, semanaVida: Math.floor(dias / 7) + 1 };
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


// ================= ACOMPANHAMENTO =================
// Referências gerais para recém-nascidos (servem de guia; a pediatra é quem acompanha a Serena)
export function referencia(dias) {
  const mlMamada = dias <= 0 ? [5, 15] : dias === 1 ? [10, 20] : dias === 2 ? [15, 30] : dias === 3 ? [20, 40] : dias < 7 ? [30, 60] : dias < 14 ? [45, 75] : dias < 30 ? [60, 90] : dias < 60 ? [90, 120] : [120, 150];
  return {
    mamadas: [8, 12], sono: dias < 90 ? [14, 17] : [12, 15],
    xixi: dias < 5 ? Math.max(1, dias + 1) : 6, coco: dias < 4 ? 1 : 3, mlMamada,
  };
}

export const FASES = [
  { ate: 6, t: 'Primeira semana', d: 'Ela está aprendendo tudo: mamar, respirar, se acalmar fora da barriga. Sono picado e muitas mamadas são o esperado. O peso cai um pouco (até cerca de 10%) e volta até 10 a 14 dias.' },
  { ate: 13, t: 'Segunda semana', d: 'As mamadas ficam um pouco maiores. Ela deve voltar ao peso de nascimento até o fim desta semana. Fraldas bem molhadas (6 ou mais por dia) mostram que está bem hidratada.' },
  { ate: 20, t: 'Terceira semana', d: 'Pode aparecer um estirão de crescimento: mais fome, mais choro, mamadas mais próximas por 2 ou 3 dias. Gases e desconforto começam a aparecer mais.' },
  { ate: 34, t: 'Quarta e quinta semanas', d: 'Fica mais tempo acordada e alerta. Se houver cólica, costuma piorar por volta de 6 semanas e melhorar até 3 a 4 meses.' },
  { ate: 60, t: 'Segundo mês', d: 'Vem o sorriso social! O sono começa a se organizar melhor à noite. Vacinas de 2 meses no fim desta fase.' },
  { ate: 120, t: 'Terceiro e quarto meses', d: 'Sustenta a cabeça, ri, descobre as mãos. A cólica tende a passar. Períodos de sono noturno mais longos.' },
  { ate: 9999, t: 'A partir de 4 meses', d: 'Rola, interage muito, pode ter regressão do sono por volta de 4 meses. Converse com a pediatra sobre a introdução alimentar perto de 6 meses.' },
];
export const faseAtual = dias => FASES.find(f => dias <= f.ate);

export const SINTOMAS = { gases: 'Gases', colica: 'Cólica', choro: 'Choro forte', soluco: 'Soluço', golfo: 'Golfou', nariz: 'Nariz entupido', assadura: 'Assadura', irritada: 'Irritada' };
export const AJUDOU = { colo: 'Colo', arroto: 'Arrotar', bicicleta: 'Bicicletinha', massagem: 'Massagem na barriga', compressa: 'Compressa morna', charutinho: 'Charutinho', ruido: 'Ruído branco', banho: 'Banho', mamar: 'Mamar', nada: 'Nada ajudou' };
export const COMO_MAMOU = { tranquila: 'Tranquila', demorou: 'Demorou para pegar', sonolenta: 'Sonolenta', recusou: 'Recusou', chorou: 'Chorou', engasgou: 'Engasgou', golfou: 'Golfou' };

// Junta os registros de um período
export function periodo(ini, fim) {
  const out = []; for (let d = new Date(ini); d <= fim; d = addDias(d, 1)) out.push(...doDia(d));
  return out.filter(e => e.ini >= ini.getTime() && e.ini <= fim.getTime() + DIA);
}
function metricas(evs, dias) {
  const mam = evs.filter(e => e.tipo === 'mamada'), son = evs.filter(e => e.tipo === 'sono' && e.fim), sint = evs.filter(e => e.tipo === 'sintoma');
  const fr = evs.filter(e => e.tipo === 'fralda');
  const n = Math.max(1, dias);
  return {
    mamadas: mam.length / n, ml: mam.reduce((s, e) => s + (Number(e.ml) || 0), 0) / n, mlMamada: mam.filter(e => e.ml).length ? mam.reduce((s, e) => s + (Number(e.ml) || 0), 0) / mam.filter(e => e.ml).length : 0,
    sono: son.reduce((s, e) => s + (e.fim - e.ini), 0) / HORA / n, maiorSono: son.length ? Math.max(...son.map(e => e.fim - e.ini)) / HORA : 0,
    xixi: fr.filter(e => /xixi|ambos/.test(e.fralda)).length / n, coco: fr.filter(e => /coco|ambos/.test(e.fralda)).length / n,
    desconforto: sint.length / n, choroMin: sint.reduce((s, e) => s + (Number(e.minutos) || 0), 0) / n,
    dificeis: mam.filter(e => (e.como || []).some(c => c !== 'tranquila')).length / n,
    duracao: mam.filter(e => e.minutos).length ? mam.filter(e => e.minutos).reduce((s, e) => s + e.minutos, 0) / mam.filter(e => e.minutos).length : 0,
    ordenhaMl: evs.filter(e => e.tipo === 'ordenha').reduce((s, e) => s + (Number(e.ml) || 0), 0) / n,
  };
}
// Evolução: 'dia' (últimos 7 dias), 'semana' (semanas de vida), 'mes' (meses de vida)
export function evolucao(modo, agora = new Date()) {
  const id = idade(+agora), nasc = new Date(id.nasc); nasc.setHours(0, 0, 0, 0);
  if (modo === 'dia') return Array.from({ length: 7 }, (_, i) => { const d = addDias(agora, i - 6); d.setHours(0, 0, 0, 0); const dv = Math.round((d - nasc) / DIA); return dv < 0 ? null : { rot: `${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getDay()]} ${d.getDate()}`, sub: `dia ${dv}`, ...metricas(periodo(d, d), 1), atual: i === 6 }; }).filter(Boolean);
  const passo = modo === 'semana' ? 7 : 30, total = Math.floor(id.dias / passo) + 1;
  return Array.from({ length: total }, (_, i) => { const a = addDias(nasc, i * passo), b = new Date(Math.min(addDias(a, passo - 1).getTime(), new Date(agora).setHours(0, 0, 0, 0))); const evs = periodo(a, b), n = new Set(evs.map(e => ymd(new Date(e.ini)))).size || 1; // média só dos dias com registros
    return { rot: modo === 'semana' ? `${i + 1}ª semana` : `${i + 1}º mês`, sub: `${a.getDate()}/${a.getMonth() + 1}–${b.getDate()}/${b.getMonth() + 1}`, ...metricas(evs, n), atual: i === total - 1 }; }).slice(-8);
}

// Insights automáticos a partir dos registros
export function insights(agora = Date.now()) {
  const id = idade(agora), ref = referencia(id.dias), out = [];
  const ini = new Date(agora - DIA), evs = periodo(new Date(agora - 2 * DIA), new Date(agora)).filter(e => e.ini >= ini.getTime());
  const m = metricas(evs, 1), tem = t => evs.some(e => e.tipo === t);
  if (!evs.length) return [{ tom: 'info', txt: 'Registre mamadas, sono, fraldas e desconfortos ao longo do dia: com isso eu acompanho a Serena e aponto o que merece atenção.' }];
  if (tem('mamada')) {
    if (m.mamadas < ref.mamadas[0]) out.push({ tom: 'atencao', txt: `${m.mamadas} mamadas nas últimas 24 horas. Recém-nascidos costumam mamar de ${ref.mamadas[0]} a ${ref.mamadas[1]} vezes por dia. Se ela estiver dormindo muito e mamando pouco, vale falar com a pediatra.` });
    else out.push({ tom: 'ok', txt: `${m.mamadas} mamadas nas últimas 24 horas, dentro do esperado.` });
    if (m.mlMamada && m.mlMamada < ref.mlMamada[0]) out.push({ tom: 'atencao', txt: `Média de ${Math.round(m.mlMamada)} ml por mamada. Para ${id.txt}, a referência aproximada é de ${ref.mlMamada[0]} a ${ref.mlMamada[1]} ml. Observe fraldas e disposição dela.` });
    const dif = evs.filter(e => e.tipo === 'mamada' && (e.como || []).includes('demorou')).length;
    if (dif >= 2) out.push({ tom: 'atencao', txt: `Ela demorou para pegar em ${dif} mamadas. Ajuda: oferecer antes do choro forte (sinais de fome: levar a mão à boca, procurar com a boca), bico de fluxo lento, pausas para arrotar e posição mais sentadinha.` });
    const mamd = evs.filter(e => e.tipo === 'mamada' && e.metodo !== 'peito' && e.minutos);
    if (mamd.length >= 2) { const med = mamd.reduce((a2, e) => a2 + e.minutos, 0) / mamd.length; if (med > 30) out.push({ tom: 'atencao', txt: `A mamadeira está levando em média ${Math.round(med)} minutos. O ideal costuma ser entre 15 e 30: mais que isso pode indicar bico lento demais, cansaço ou dificuldade de sucção. Vale mostrar para a pediatra.` }); else if (med < 8) out.push({ tom: 'atencao', txt: `A mamadeira está acabando em média em ${Math.round(med)} minutos. Muito rápido pode trazer gases e golfadas: experimente bico de fluxo mais lento e pausas para arrotar.` }); else out.push({ tom: 'ok', txt: `Mamadeira em média em ${Math.round(med)} minutos, um bom ritmo.` }); }
    const pt = evs.filter(e => e.tipo === 'mamada' && e.metodo === 'peito' && (e.minE != null || e.minD != null));
    if (pt.length) { const E = pt.reduce((a2, e) => a2 + (e.minE || 0), 0), D = pt.reduce((a2, e) => a2 + (e.minD || 0), 0); if (E + D && Math.abs(E - D) / (E + D) > 0.35) out.push({ tom: 'info', txt: `No peito, o ${E > D ? 'esquerdo' : 'direito'} está sendo bem mais usado (${E} min esquerdo, ${D} min direito). Comece pelo outro lado na próxima: o app já sugere.` }); }
    const tempo = evs.filter(e => e.tipo === 'mamada' && e.minutos).map(e => e.minutos);
    if (tempo.length && tempo.reduce((a, b) => a + b, 0) / tempo.length > 40) out.push({ tom: 'atencao', txt: `As mamadas estão levando em média ${Math.round(tempo.reduce((a, b) => a + b, 0) / tempo.length)} minutos. Mamadas muito longas cansam o bebê; vale conversar com a pediatra sobre o bico e o fluxo.` });
  }
  if (tem('sono')) {
    if (m.sono < ref.sono[0] - 2) out.push({ tom: 'atencao', txt: `Dormiu cerca de ${m.sono.toFixed(1).replace('.', ',')} h nas últimas 24 horas registradas (referência: ${ref.sono[0]} a ${ref.sono[1]} h). Recém-nascidos cansados choram mais: tente ambiente calmo e escuro, charutinho, ruído branco e colocar para dormir aos primeiros sinais de sono (bocejo, olhar parado).` });
    else out.push({ tom: 'ok', txt: `Sono de ${m.sono.toFixed(1).replace('.', ',')} h nas últimas 24 horas. Maior soneca: ${m.maiorSono.toFixed(1).replace('.', ',')} h.` });
  }
  if (tem('fralda') && id.dias >= 4) {
    if (m.xixi < ref.xixi) out.push({ tom: 'alerta', txt: `Só ${m.xixi} fraldas de xixi nas últimas 24 horas. A partir do 5º dia, o esperado é 6 ou mais. Pouco xixi pode ser sinal de que está mamando pouco: ligue para a pediatra.` });
    if (m.coco === 0) out.push({ tom: 'atencao', txt: 'Nenhum cocô nas últimas 24 horas. Nas primeiras semanas é comum fazer várias vezes por dia; com fórmula pode ser menos. Se ficar com a barriga dura ou desconfortável, fale com a pediatra.' });
  }
  const sint = evs.filter(e => e.tipo === 'sintoma');
  if (sint.length) {
    const cont = {}; sint.forEach(e => (e.tags || []).forEach(t => cont[t] = (cont[t] || 0) + 1));
    const top = Object.entries(cont).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${SINTOMAS[k].toLowerCase()} (${v}x)`).join(', ');
    out.push({ tom: 'info', txt: `Desconfortos nas últimas 24 horas: ${top}${m.choroMin ? `, cerca de ${Math.round(m.choroMin)} minutos de choro` : ''}.` });
    // padrão de horário e relação com mamada (olhando 7 dias)
    const semana = periodo(new Date(agora - 7 * DIA), new Date(agora)), s7 = semana.filter(e => e.tipo === 'sintoma'), mam7 = semana.filter(e => e.tipo === 'mamada');
    if (s7.length >= 3) {
      const noite = s7.filter(e => { const h = new Date(e.ini).getHours(); return h >= 17 && h <= 23; }).length;
      if (noite / s7.length >= 0.6) out.push({ tom: 'info', txt: `A maior parte dos desconfortos acontece no fim da tarde e à noite (${noite} de ${s7.length}). Esse é o padrão típico da cólica do bebê: rotina calma nesse horário, luz baixa, colo e charutinho costumam ajudar.` });
      const depois = s7.filter(e => mam7.some(m2 => e.ini - m2.ini > 0 && e.ini - m2.ini < HORA)).length;
      if (depois / s7.length >= 0.6) out.push({ tom: 'info', txt: `${depois} de ${s7.length} desconfortos começaram até 1 hora depois de uma mamada. Capriche no arroto (no meio e no fim), mantenha ela mais em pé por 15 a 20 minutos e confira se o bico não está rápido demais.` });
      const aj = {}; s7.forEach(e => (e.ajudou || []).forEach(a => a !== 'nada' && (aj[a] = (aj[a] || 0) + 1)));
      const melhor = Object.entries(aj).sort((a, b) => b[1] - a[1])[0];
      if (melhor) out.push({ tom: 'ok', txt: `O que mais tem acalmado a Serena: ${AJUDOU[melhor[0]].toLowerCase()} (${melhor[1]} vezes). Vale começar por ele na próxima crise.` });
      const choroDias = new Set(s7.filter(e => (e.minutos || 0) >= 60 || (e.tags || []).includes('colica')).map(e => ymd(new Date(e.ini)))).size;
      if (choroDias >= 3) out.push({ tom: 'atencao', txt: `Choro longo ou cólica em ${choroDias} dos últimos 7 dias. Conte para a pediatra na próxima consulta, com os horários registrados aqui.` });
    }
  }
  const med = medidas(), p = perfil();
  if (p.peso && med.length) { const u = med[med.length - 1]; if (u.peso) { const dif = u.peso - p.peso, diasU = Math.round((new Date(u.data + 'T12:00') - new Date(id.nasc)) / DIA); out.push({ tom: dif < 0 && diasU > 14 ? 'atencao' : 'ok', txt: dif >= 0 ? `Já recuperou o peso de nascimento: ${u.peso} g (+${dif} g).` : `Está ${-dif} g abaixo do peso de nascimento (${Math.round(-dif / p.peso * 100)}%). ${diasU <= 14 ? 'Normal nas primeiras 2 semanas; costuma recuperar até 10 a 14 dias.' : 'Fale com a pediatra.'}` }); } }
  return out;
}

export const ALERTAS = [
  'Febre: 37,8 °C ou mais no termômetro de axila. Antes dos 3 meses, febre é sempre motivo para procurar atendimento.',
  'Recusa mamar várias vezes seguidas ou fica muito molinha e difícil de acordar.',
  'Menos de 6 fraldas de xixi por dia depois do 5º dia, boca seca ou moleira afundada.',
  'Vômito em jato, vômito verde ou com sangue, ou sangue no cocô.',
  'Pele ou olhos amarelando cada vez mais, principalmente na barriga e nas pernas.',
  'Respiração muito rápida, gemência ou pele arroxeada.',
  'Choro inconsolável por mais de 3 horas ou choro diferente do normal dela.',
];
