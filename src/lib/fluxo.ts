/**
 * Fluxo de fases e passos dos criativos.
 * Regras completas em docs/01-dominio.md → "Fluxo: fases e passos".
 * Funções puras: sem banco, sem React. Cobrir com testes.
 */

export const FASES = ["planejamento", "captacao", "criacao", "entrega"] as const;
export type Fase = (typeof FASES)[number];

export const AREAS = ["planejamento", "captacao", "criacao", "atendimento", "trafego"] as const;
export type Area = (typeof AREAS)[number];

/** Formatos de criativo (o que aparece no "Novo criativo"). */
export const TIPOS_CRIATIVO = ["reels", "post", "carrossel", "stories", "anuncio"] as const;
export type FormatoCriativo = (typeof TIPOS_CRIATIVO)[number];
/** "tarefa": trabalho que não é peça de rede (marca, site…). Tem a mesma tela do criativo; muda o fluxo. */
export type TipoCriativo = FormatoCriativo | "tarefa";
export const ehTarefa = (tipo: TipoCriativo) => tipo === "tarefa";

type DefPasso = {
	fase: Fase;
	rotulo: string;
	/** Passo de bandeja: espera alguém da área puxar. */
	recebimento?: Area;
	/** Conta na carga da equipe (horas estimadas). */
	contaHoras: boolean;
};

export const PASSOS = {
	todo: { fase: "planejamento", rotulo: "ToDo", contaHoras: false },
	redacao: { fase: "planejamento", rotulo: "Redação", contaHoras: true },
	preparacao: { fase: "captacao", rotulo: "Preparação", recebimento: "captacao", contaHoras: false },
	captacao: { fase: "captacao", rotulo: "Captação", contaHoras: true },
	decupagem: { fase: "captacao", rotulo: "Decupagem", contaHoras: true },
	edicao: { fase: "captacao", rotulo: "Edição", contaHoras: true },
	organizacao: { fase: "criacao", rotulo: "Organização", recebimento: "criacao", contaHoras: false },
	design: { fase: "criacao", rotulo: "Design", contaHoras: true },
	producao: { fase: "criacao", rotulo: "Produção", contaHoras: true },
	revisao: { fase: "criacao", rotulo: "Revisão", contaHoras: true },
	aprovacao: { fase: "entrega", rotulo: "Aprovação (Portal)", contaHoras: false },
	entrega: { fase: "entrega", rotulo: "Entrega", contaHoras: true },
	agendamento: { fase: "entrega", rotulo: "Agendamento", contaHoras: true },
} as const satisfies Record<string, DefPasso>;

export type Passo = keyof typeof PASSOS;
/** Status do criativo: um passo, ou concluído depois de Agendamento. */
export type StatusCriativo = Passo | "concluido";

export const ORDEM_PASSOS = Object.keys(PASSOS) as Passo[];

export const ROTULO_FASE: Record<Fase, string> = {
	planejamento: "Planejamento",
	captacao: "Captação",
	criacao: "Criação",
	entrega: "Entrega",
};

export function faseDo(status: StatusCriativo): Fase {
	return status === "concluido" ? "entrega" : PASSOS[status].fase;
}

export function proximoStatus(status: StatusCriativo): StatusCriativo {
	if (status === "concluido") return "concluido";
	const i = ORDEM_PASSOS.indexOf(status);
	return ORDEM_PASSOS[i + 1] ?? "concluido";
}

export function areaDoRecebimento(status: StatusCriativo): Area | null {
	if (status === "concluido") return null;
	const def: DefPasso = PASSOS[status];
	return def.recebimento ?? null;
}

export const estaNaBandeja = (status: StatusCriativo) => areaDoRecebimento(status) !== null;

/**
 * Fase exibida na barra da pauta: a mais atrasada entre os criativos ativos.
 * Pauta sem criativos fica em Planejamento.
 */
export function faseDaPauta(statusCriativos: StatusCriativo[]): Fase {
	if (statusCriativos.length === 0) return "planejamento";
	return statusCriativos
		.map((s) => faseDo(s))
		.reduce((menor, f) => (FASES.indexOf(f) < FASES.indexOf(menor) ? f : menor), "entrega" as Fase);
}

export type Perfil = "direcao" | "gestor" | "colaborador";
export type Ator = { membroId: string; perfil: Perfil; areas: Area[] };
export type StatusCliente = "ativo" | "inadimplente" | "bloqueado" | "alerta" | "arquivado";
export type CriativoParaRegra = {
	status: StatusCriativo;
	responsavelId: string | null;
	statusCliente: StatusCliente;
	/** Pauta de cliente Inadimplente fica "aguardando_direcao" até o ok; nada se move enquanto isso. */
	statusPauta: "aguardando_direcao" | "ativa" | "concluida";
	/** A pauta teve o ok da Direção (cliente Inadimplente). Ver docs/01-dominio.md → Liberação. */
	pautaLiberada: boolean;
};

export type Acao = { tipo: "puxar" } | { tipo: "avancar" } | { tipo: "atalho"; para: StatusCriativo };

/** Retorna null se pode, ou o motivo (texto para a interface) se não pode. */
export function motivoParaNaoPermitir(ator: Ator, c: CriativoParaRegra, acao: Acao): string | null {
	const gestao = ator.perfil === "direcao" || ator.perfil === "gestor";
	const area = areaDoRecebimento(c.status);

	if (c.statusCliente === "arquivado") return "Cliente arquivado: projeto só para consulta.";
	if (c.statusPauta === "aguardando_direcao") return "Esta pauta aguarda o ok da Direção para começar.";

	if (acao.tipo === "puxar") {
		if (!area) return "Este passo não é de bandeja.";
		// Só quem é da área puxa. Gestor e Direção de fora da área usam o atalho.
		if (!ator.areas.includes(area)) return "Só quem é da área pode puxar.";
		return null;
	}

	const destino = acao.tipo === "avancar" ? proximoStatus(c.status) : acao.para;

	if (acao.tipo === "atalho" && destino === c.status) return "O criativo já está neste passo.";

	// Cliente bloqueado: pode avançar o que já está em produção, mas não enviar ao portal nem agendar.
	if (
		c.statusCliente === "bloqueado" &&
		(destino === "aprovacao" || destino === "agendamento" || destino === "concluido")
	) {
		return "Cliente bloqueado: não dá para enviar ao portal, agendar nem publicar.";
	}

	// Cliente inadimplente: enviar ao portal exige o ok da Direção para esta pauta.
	if (c.statusCliente === "inadimplente" && destino === "aprovacao" && !c.pautaLiberada) {
		return "Cliente inadimplente: peça o ok da Direção para enviar esta pauta ao portal.";
	}

	if (acao.tipo === "avancar") {
		if (area) return "Puxe para você antes de avançar.";
		// Só o cliente tira o criativo da Aprovação. Gestor e Direção podem usar o atalho (ex.: cliente aprovou por fora).
		if (c.status === "aprovacao") return "Aguardando a decisão do cliente no portal.";
		if (!gestao && c.responsavelId !== ator.membroId) return "Só o responsável pode avançar.";
		return null;
	}

	// atalho
	if (!gestao && c.responsavelId !== ator.membroId) return "Só o responsável, gestores ou a Direção usam o atalho.";
	return null;
}

/** Tipo de registro em criativo_transicao para cada ação interna. */
export type TipoTransicao =
	| "criar"
	| "puxar"
	| "avancar"
	| "atalho"
	| "ajuste_cliente"
	| "aprovado_cliente"
	| "reatribuir"
	| "formato";

export type Movimento = { para: StatusCriativo; responsavelId: string | null; tipo: TipoTransicao };

/**
 * Calcula o resultado de uma ação já permitida (chamar depois de motivoParaNaoPermitir).
 * Puxar: quem puxou vira responsável. Entrar num passo de recebimento limpa o responsável (vai para a bandeja).
 */
export function aplicarAcao(ator: Ator, c: Pick<CriativoParaRegra, "status" | "responsavelId">, acao: Acao): Movimento {
	if (acao.tipo === "puxar") {
		return { para: proximoStatus(c.status), responsavelId: ator.membroId, tipo: "puxar" };
	}
	const para = acao.tipo === "avancar" ? proximoStatus(c.status) : acao.para;
	return { para, responsavelId: estaNaBandeja(para) ? null : c.responsavelId, tipo: acao.tipo };
}

/** Decisão do cliente no portal: ajuste volta para Revisão, aprovação vai para Entrega. */
export function movimentoDoPortal(decisao: "aprovado" | "ajuste"): { para: StatusCriativo; tipo: TipoTransicao } {
	return decisao === "ajuste"
		? { para: "revisao", tipo: "ajuste_cliente" }
		: { para: "entrega", tipo: "aprovado_cliente" };
}

/** Horas estimadas iniciais (seed de horas_estimadas). Ordem: reels, post, carrossel, stories, anuncio. */
export const HORAS_PADRAO: Partial<Record<Passo, Record<FormatoCriativo, number>>> = {
	redacao: { reels: 1, post: 0.5, carrossel: 1, stories: 0.25, anuncio: 1 },
	captacao: { reels: 2, post: 0.5, carrossel: 0.5, stories: 0.5, anuncio: 1 },
	decupagem: { reels: 1, post: 0.25, carrossel: 0.25, stories: 0.25, anuncio: 0.5 },
	edicao: { reels: 3, post: 0.5, carrossel: 0.5, stories: 0.5, anuncio: 1 },
	design: { reels: 0.5, post: 1.5, carrossel: 3, stories: 0.5, anuncio: 1 },
	producao: { reels: 0.5, post: 0.5, carrossel: 1, stories: 0.25, anuncio: 0.5 },
	revisao: { reels: 0.5, post: 0.25, carrossel: 0.5, stories: 0.25, anuncio: 0.5 },
	entrega: { reels: 0.25, post: 0.25, carrossel: 0.25, stories: 0.25, anuncio: 0.25 },
	agendamento: { reels: 0.25, post: 0.25, carrossel: 0.25, stories: 0, anuncio: 0.25 },
};

export function nomeDoCriativo(tipo: TipoCriativo, tema: string): string {
	const rotulo: Record<TipoCriativo, string> = {
		reels: "Reels",
		post: "Post",
		carrossel: "Carrossel",
		stories: "Stories",
		anuncio: "Anúncio",
		tarefa: "Tarefa",
	};
	const t = tema.trim();
	if (tipo === "tarefa") return t || "Tarefa"; // a tarefa leva só o título
	// "Reels de Natal" quando o tema é curto e simples; "Post de Venda · Fim de ano" quando o tema já vem composto.
	return t ? `${rotulo[tipo]} ${/^(de|da|do|das|dos)\s/i.test(t) ? t : `de ${t}`}` : rotulo[tipo];
}

export const ROTULO_TIPO: Record<TipoCriativo, string> = {
	reels: "Reels",
	post: "Post",
	carrossel: "Carrossel",
	stories: "Stories",
	anuncio: "Anúncio",
	tarefa: "Tarefa",
};

/** Proporção da prévia: vídeo vertical (9:16) ou arte de feed (4:5). */
export const PROPORCAO: Record<TipoCriativo, "9:16" | "4:5"> = {
	reels: "9:16",
	stories: "9:16",
	post: "4:5",
	carrossel: "4:5",
	anuncio: "4:5",
	tarefa: "4:5",
};

export const rotuloDoStatus = (s: StatusCriativo) => (s === "concluido" ? "Publicado" : PASSOS[s].rotulo);

export const passosDaFase = (f: Fase) => ORDEM_PASSOS.filter((p) => PASSOS[p].fase === f);

export const primeiroPassoDaFase = (f: Fase) => passosDaFase(f)[0] as Passo;

/** Abas do criativo por formato (design/Criativo: Roteiro/Edição/Legenda, Copy/Design/Legenda). */
export function abasDoTipo(tipo: TipoCriativo): { roteiro: string; edicao: string; legenda: string } {
	if (tipo === "reels" || tipo === "stories") return { roteiro: "Roteiro", edicao: "Edição", legenda: "Legenda" };
	if (tipo === "carrossel") return { roteiro: "Copy das telas", edicao: "Design", legenda: "Legenda" };
	if (tipo === "tarefa") return { roteiro: "Briefing e textos", edicao: "Versões", legenda: "" };
	return { roteiro: "Copy da arte", edicao: "Design", legenda: "Legenda" };
}

/** Rótulo do primeiro bloco novo do roteiro e do botão de adicionar. */
export function blocoNovo(tipo: TipoCriativo, quantos: number): { rotulo: string; botao: string } {
	if (tipo === "reels" || tipo === "stories") return { rotulo: "0:00–0:03", botao: "+ Cena" };
	if (tipo === "carrossel") return { rotulo: `Tela ${quantos + 1}`, botao: "+ Tela" };
	if (tipo === "tarefa") return { rotulo: `Texto ${quantos + 1}`, botao: "+ Texto" };
	return { rotulo: ["Título", "Apoio", "Chamada"][quantos] ?? "Texto", botao: "+ Texto" };
}

/** Checklist de entrega que o criativo recebe ao ser criado (design/Criativo). */
export const CHECKLIST_PADRAO: Record<TipoCriativo, string[]> = {
	reels: [
		"Formato 1080 × 1920",
		"Duração até 90 segundos",
		"Legendas no vídeo (sem som)",
		"Trilha licenciada",
		"Logo e chamada no final",
	],
	stories: ["Formato 1080 × 1920", "Texto dentro da área segura", "Link ou figurinha de ação", "Logo aplicado"],
	carrossel: [
		"1080 × 1350 (4:5) em todas as telas",
		"Capa com gancho claro",
		"Sequência visual entre as telas",
		"Última tela com chamada",
		"Revisão de texto",
	],
	post: [
		"1080 × 1350 (4:5)",
		"Texto curto e legível no celular",
		"Logo aplicado",
		"Contraste conferido",
		"Revisão de texto",
	],
	anuncio: [
		"Formato pedido pela plataforma",
		"Pouco texto na arte",
		"Chamada para ação clara",
		"Logo aplicado",
		"Revisão de texto",
	],
	tarefa: [],
};

/** Retorna null se pode trocar o formato para `para`, ou o motivo (docs/01-dominio.md → Pautas e criativos). */
export function motivoParaNaoMudarFormato(
	c: { tipo: TipoCriativo; status: StatusCriativo },
	para: TipoCriativo,
): string | null {
	if (para === c.tipo) return null;
	if (ehTarefa(c.tipo) || ehTarefa(para)) return "Tarefa e criativo têm fluxos diferentes: crie um item novo.";
	if (c.status === "aprovacao")
		return "O cliente está aprovando este criativo no portal. Tire da Aprovação antes de mudar o formato.";
	return null;
}

/**
 * Checklist depois de trocar o formato: saem os itens padrão do formato antigo, entram os do novo.
 * Item que vale nos dois mantém a marcação, e o que a equipe acrescentou continua no fim da lista.
 */
export function checklistNoFormato<T extends { item: string; feito: boolean }>(
	atual: T[],
	de: TipoCriativo,
	para: TipoCriativo,
): { item: string; feito: boolean }[] {
	const novos = CHECKLIST_PADRAO[para];
	const feitos = new Set(atual.filter((k) => k.feito).map((k) => k.item));
	return [
		...novos.map((item) => ({ item, feito: feitos.has(item) })),
		...atual.filter((k) => !CHECKLIST_PADRAO[de].includes(k.item) && !novos.includes(k.item)),
	];
}

/** Rótulos que o sistema sugere (ou o tempo da cena): só fazem sentido no formato em que nasceram. */
const ROTULO_DO_FORMATO = /^(|(tela|cena|texto) \d+|título|apoio|chamada|texto|\d+:\d{2}(\s*[–-]\s*\d+:\d{2})?)$/i;

/**
 * Roteiro/copy depois de trocar o formato: textos e notas ficam, só o rótulo acompanha
 * ("Tela 1" vira "Cena 1"). Rótulo escrito pela equipe não muda.
 */
export function blocosNoFormato<T extends { rotulo: string }>(blocos: T[], de: TipoCriativo, para: TipoCriativo): T[] {
	const aba = abasDoTipo(para).roteiro;
	if (abasDoTipo(de).roteiro === aba) return blocos;
	return blocos.map((b, i) =>
		ROTULO_DO_FORMATO.test(b.rotulo.trim())
			? { ...b, rotulo: aba === "Roteiro" ? `Cena ${i + 1}` : blocoNovo(para, i).rotulo }
			: b,
	);
}

/**
 * Arrastar no kanban para uma coluna (passo ou fase) vira uma ação normal:
 * - para o passo seguinte: "puxar" (se está na bandeja) ou "avançar";
 * - para qualquer outro passo: "atalho".
 * Quem decide se pode é motivoParaNaoPermitir, igual aos botões.
 */
export function acaoDoArraste(status: StatusCriativo, destino: StatusCriativo): Acao | null {
	if (destino === status) return null;
	if (destino === proximoStatus(status)) return estaNaBandeja(status) ? { tipo: "puxar" } : { tipo: "avancar" };
	return { tipo: "atalho", para: destino };
}

// ── Tarefas: etapas editáveis ───────────────────────────────────────────

export type EtapaTarefa = { id: string; nome: string; aprovacao: boolean };

/** Etapas com que toda tarefa nasce. Quem cria pode renomear, tirar ou incluir. */
export const ETAPAS_PADRAO: EtapaTarefa[] = [
	{ id: "a-fazer", nome: "A fazer", aprovacao: false },
	{ id: "fazendo", nome: "Fazendo", aprovacao: false },
	{ id: "revisao", nome: "Revisão", aprovacao: false },
	{ id: "aprovacao", nome: "Aprovação do cliente", aprovacao: true },
];

/**
 * O status que a tarefa mostra para o resto do sistema (kanban, fases, portal, indicadores):
 * primeira etapa = ToDo, etapa de aprovação = Aprovação (Portal), depois da última = concluída, o resto = Produção.
 */
export function statusDaEtapa(etapas: EtapaTarefa[], i: number): StatusCriativo {
	if (i >= etapas.length) return "concluido";
	if (etapas[i]?.aprovacao) return "aprovacao";
	return i === 0 ? "todo" : "producao";
}

export const rotuloDaEtapa = (etapas: EtapaTarefa[], i: number) =>
	i >= etapas.length ? "Concluída" : (etapas[i]?.nome ?? "—");

/** Nome do passo ou, na tarefa, da etapa em que está. */
export function rotuloDoItem(c: {
	tipo: TipoCriativo;
	status: StatusCriativo;
	etapas?: EtapaTarefa[] | null;
	etapa?: number | null;
}) {
	return c.tipo === "tarefa" && c.etapas ? rotuloDaEtapa(c.etapas, c.etapa ?? 0) : rotuloDoStatus(c.status);
}

/** Decisão do cliente numa tarefa: ajuste volta para a etapa de trabalho anterior; aprovado segue para a próxima. */
export function etapaDepoisDoPortal(etapas: EtapaTarefa[], i: number, decisao: "aprovado" | "ajuste"): number {
	if (decisao === "aprovado") return i + 1;
	for (let j = i - 1; j >= 0; j--) if (!etapas[j]?.aprovacao) return j;
	return 0;
}

/** Retorna null se pode levar a tarefa para a etapa `para`, ou o motivo. */
export function motivoParaNaoMoverTarefa(
	ator: Ator,
	c: CriativoParaRegra & { etapas: EtapaTarefa[]; etapa: number },
	para: number,
): string | null {
	const gestao = ator.perfil === "direcao" || ator.perfil === "gestor";
	if (c.statusCliente === "arquivado") return "Cliente arquivado: projeto só para consulta.";
	if (c.statusPauta === "aguardando_direcao") return "Esta pauta aguarda o ok da Direção para começar.";
	if (para < 0 || para > c.etapas.length) return "Etapa inválida.";
	if (para === c.etapa) return "A tarefa já está nesta etapa.";
	const destino = statusDaEtapa(c.etapas, para);
	if (c.statusCliente === "bloqueado" && (destino === "aprovacao" || destino === "concluido"))
		return "Cliente bloqueado: não dá para enviar ao portal nem concluir.";
	if (c.statusCliente === "inadimplente" && destino === "aprovacao" && !c.pautaLiberada)
		return "Cliente inadimplente: peça o ok da Direção para enviar ao portal.";
	if (!gestao && c.responsavelId !== ator.membroId) return "Só o responsável, gestores ou a Direção mudam a etapa.";
	if (!gestao && c.etapas[c.etapa]?.aprovacao) return "Aguardando a decisão do cliente no portal.";
	return null;
}
