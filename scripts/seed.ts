/**
 * Seed de desenvolvimento com os dados das telas (docs/02-modelo-de-dados.md → Seed).
 * APAGA todos os dados antes. Uso: `pnpm db:seed`. Bloqueado em produção.
 * Senha de todas as pessoas do seed: girapix2026
 */
import "dotenv/config";
import { sql } from "drizzle-orm";

if (process.env.NODE_ENV === "production") {
	console.error("O seed apaga tudo: não roda em produção.");
	process.exit(1);
}

const { db } = await import("@/db");
const s = await import("@/db/schema");
const { criarConta } = await import("@/lib/contas");
const { cifrar, gerarToken, hashDoToken } = await import("@/lib/cifra");
const { CHECKLIST_PADRAO, HORAS_PADRAO, ORDEM_PASSOS, nomeDoCriativo, proximoStatus, estaNaBandeja } = await import(
	"@/lib/fluxo"
);
type StatusCriativo = import("@/lib/fluxo").StatusCriativo;
type TipoCriativo = import("@/lib/fluxo").TipoCriativo;
type FormatoCriativo = import("@/lib/fluxo").FormatoCriativo;

const SENHA = "girapix2026";
const hoje = new Date();
const dia = (n: number) => {
	const d = new Date(hoje);
	d.setDate(d.getDate() + n);
	return d.toISOString().slice(0, 10);
};
const momento = (n: number, hora = 10) => {
	const d = new Date(`${dia(n)}T${String(hora).padStart(2, "0")}:00:00-03:00`);
	return d;
};

// ── Limpa ──────────────────────────────────────────────────────────────
const tabelas = await db.execute<{ tablename: string }>(
	sql`select tablename from pg_tables where schemaname = 'public' and tablename not like '__drizzle%'`,
);
const nomes = tabelas.rows.map((t) => `"${t.tablename}"`).join(", ");
if (nomes) await db.execute(sql.raw(`truncate ${nomes} restart identity cascade`));

// ── Configuração ───────────────────────────────────────────────────────
await db.insert(s.configuracao).values(
	Object.entries({
		"meta.pontualidade": 90,
		"meta.refacao": 10,
		"meta.atraso_medio_dias": 1,
		"prazo.producao_dias_uteis": 5,
		"aviso.contrato_dias": 60,
		"portal.lembrete_dias": 2,
		"portal.validade_dias": 30,
		"convite.validade_dias": 7,
		"lixeira.dias": 30,
		"capacidade.alerta_pct": 100,
		"capacidade.horas_padrao": 40,
		"saude.risco_pontualidade": 70,
		"saude.risco_atraso_dias": 3,
	}).map(([chave, valor]) => ({ chave, valor })),
);

const LISTAS = {
	editoria: ["Institucional", "Bastidores", "Educativo", "Datas comemorativas", "Promocional", "Prova social"],
	objetivo: ["Alcance", "Engajamento", "Relacionamento", "Conversão", "Branding"],
	motivo_refacao: [
		"Texto ou legenda",
		"Cores ou identidade visual",
		"Corte ou ritmo do vídeo",
		"Falta de timing",
		"Informação errada no briefing",
	],
	nicho: [
		"Educação",
		"Varejo",
		"Indústria",
		"Saúde",
		"Alimentação",
		"Serviços",
		"Beleza e estética",
		"Imobiliário",
		"Tecnologia",
		"Turismo e hotelaria",
		"Moda",
		"Construção",
		"Agronegócio",
		"Esporte e academia",
		"Jurídico",
		"Financeiro",
		"Automotivo",
		"Pet",
		"Terceiro setor",
	],
} as const;
await db
	.insert(s.lista)
	.values(
		Object.entries(LISTAS).flatMap(([tipo, valores]) =>
			valores.map((valor, ordem) => ({ tipo: tipo as keyof typeof LISTAS, valor, ordem })),
		),
	);

await db.insert(s.horasEstimadas).values(
	Object.entries(HORAS_PADRAO).flatMap(([passo, porTipo]) =>
		Object.entries(porTipo ?? {}).map(([tipo, horas]) => ({
			passo: passo as StatusCriativo,
			tipo: tipo as TipoCriativo,
			horas,
		})),
	),
);

// ── Modelos de pauta (design/Modelos) ──────────────────────────────────
{
	type It = [FormatoCriativo, string, string, number];
	const MODELOS: {
		nome: string;
		recorrencia: "mensal" | "trimestral" | "sob_demanda";
		descricao: string;
		briefing: string;
		checklist: string[];
		itens: It[];
	}[] = [
		{
			nome: "Plano de mídia mensal",
			recorrencia: "mensal",
			descricao:
				"Pauta padrão de redes sociais: 8 criativos por mês, distribuídos nas 4 semanas, com mistura de formatos e editorias.",
			briefing:
				"Pauta do cliente para [MÊS]: [temas enviados]. Datas importantes do mês: [datas]. Aprendizados do mês anterior: [o que funcionou].",
			checklist: [
				"Pauta do cliente recebida",
				"Datas comemorativas revisadas",
				"Relatório do mês anterior anexado",
				"Calendário aprovado pelo cliente",
			],
			itens: [
				["reels", "[data do mês]", "Datas comemorativas", 1],
				["post", "Venda · [produto]", "Promocional", 1],
				["carrossel", "Educativo · [tema]", "Educativo", 2],
				["reels", "Bastidores", "Bastidores", 2],
				["post", "Institucional · [tema]", "Institucional", 3],
				["reels", "Dica · [tema]", "Educativo", 3],
				["carrossel", "Oferta · [produto]", "Promocional", 4],
				["post", "[data do mês]", "Datas comemorativas", 4],
			],
		},
		{
			nome: "Campanha sazonal",
			recorrencia: "sob_demanda",
			descricao: "Para datas fortes como Natal, Dia das Mães e Black Friday: aquecimento, campanha e encerramento.",
			briefing: "Data da campanha: [data]. Oferta ou mensagem principal: [oferta]. Público prioritário: [público].",
			checklist: ["Oferta confirmada com o cliente", "Verba de mídia definida", "Landing ou link de destino pronto"],
			itens: [
				["reels", "Aquecimento · [data]", "Promocional", 1],
				["carrossel", "Oferta · [data]", "Promocional", 2],
				["post", "Contagem regressiva", "Promocional", 2],
				["reels", "Campanha · [data]", "Promocional", 3],
				["post", "Último dia", "Promocional", 3],
				["post", "Agradecimento", "Institucional", 4],
			],
		},
		{
			nome: "Lançamento de produto",
			recorrencia: "sob_demanda",
			descricao: "Teaser, revelação e prova social para apresentar um produto ou serviço novo.",
			briefing: "Produto: [nome]. Diferenciais: [3 diferenciais]. Data de lançamento: [data].",
			checklist: ["Fotos do produto recebidas", "Preço e condições confirmados"],
			itens: [
				["post", "Teaser · [produto]", "Promocional", 1],
				["reels", "Revelação · [produto]", "Promocional", 2],
				["carrossel", "Lançamento · [produto]", "Promocional", 2],
				["reels", "Depoimento", "Prova social", 3],
				["post", "Oferta de lançamento", "Promocional", 4],
			],
		},
		{
			nome: "Tráfego pago mensal",
			recorrencia: "mensal",
			descricao: "Criativos para campanhas de anúncios do mês, com variações para teste.",
			briefing: "Objetivo da campanha: [objetivo]. Verba: [verba]. Público: [público].",
			checklist: ["Pixel e conversões conferidos", "Verba aprovada"],
			itens: [
				["anuncio", "Oferta · versão A", "Promocional", 1],
				["anuncio", "Oferta · versão B", "Promocional", 1],
				["reels", "Anúncio · [oferta]", "Promocional", 2],
				["carrossel", "Remarketing", "Promocional", 3],
			],
		},
		{
			nome: "Institucional trimestral",
			recorrencia: "trimestral",
			descricao: "Conteúdos de marca: quem somos, equipe e resultados do período.",
			briefing: "Mensagem institucional do trimestre: [mensagem]. Números para destacar: [números].",
			checklist: ["Fotos da equipe atualizadas"],
			itens: [
				["reels", "Equipe", "Bastidores", 1],
				["carrossel", "Resultados · [trimestre]", "Institucional", 2],
				["post", "Institucional · [valor da marca]", "Institucional", 3],
			],
		},
	];
	for (const m of MODELOS) {
		const [novo] = await db
			.insert(s.modeloPauta)
			.values({
				nome: m.nome,
				recorrencia: m.recorrencia,
				descricao: m.descricao,
				briefing: m.briefing,
				checklist: m.checklist,
			})
			.returning({ id: s.modeloPauta.id });
		await db.insert(s.modeloCriativo).values(
			m.itens.map(([tipo, tema, editoria, semana], ordem) => ({
				modeloId: (novo as { id: string }).id,
				tipo,
				tema,
				editoria,
				semana,
				ordem,
			})),
		);
	}
}

// ── Pessoas ────────────────────────────────────────────────────────────
// A pessoa da Direção pode vir do .env (SEED_DIRECAO_*), para entrar com o próprio login no ambiente local.
const debora = await criarConta({
	nome: process.env.SEED_DIRECAO_NOME || "Débora Girardi",
	apelido: process.env.SEED_DIRECAO_NOME?.split(" ")[0] || "Débora",
	email: process.env.SEED_DIRECAO_EMAIL || "debora@girapix.com.br",
	senha: process.env.SEED_DIRECAO_SENHA || SENHA,
	perfil: "direcao",
});
const marcos = await criarConta({
	nome: "Marcos Prado",
	apelido: "Marcos",
	email: "marcos@girapix.com.br",
	senha: SENHA,
	perfil: "gestor",
	areas: ["atendimento", "planejamento"],
});
const ursula = await criarConta({
	nome: "Ursula Reis",
	apelido: "Ursula",
	email: "ursula@girapix.com.br",
	senha: SENHA,
	perfil: "colaborador",
	areas: ["criacao"],
});
const carla = await criarConta({
	nome: "Carla Souza",
	apelido: "Carla",
	email: "carla@girapix.com.br",
	senha: SENHA,
	perfil: "colaborador",
	areas: ["captacao"],
});
const bruno = await criarConta({
	nome: "Bruno Lima",
	apelido: "Bruno",
	email: "bruno@girapix.com.br",
	senha: SENHA,
	perfil: "colaborador",
	areas: ["captacao"],
	horasSemana: 30,
});

// ── Clientes ───────────────────────────────────────────────────────────
type NovoCliente = typeof s.cliente.$inferInsert;
const C = (dados: NovoCliente) =>
	db
		.insert(s.cliente)
		.values(dados)
		.returning()
		.then((r) => r[0]);
const esb = await C({
	nome: "Educação Sul Brasil",
	responsavelId: marcos.id,
	razaoSocial: "Educação Sul Brasil Ltda.",
	tipoDocumento: "cnpj",
	documento: "12345678000195",
	nicho: "Educação",
	tamanho: "Média",
	instagram: "@educacaosulbrasil",
	endereco: { cidade: "Porto Alegre", uf: "RS" },
});
const serra = await C({
	nome: "Móveis Serra",
	responsavelId: marcos.id,
	razaoSocial: "Móveis Serra Comércio Ltda.",
	tipoDocumento: "cnpj",
	documento: "23456789000195",
	nicho: "Varejo",
	tamanho: "Pequena",
	status: "bloqueado",
	endereco: { cidade: "Caxias do Sul", uf: "RS" },
});
const vitta = await C({
	nome: "Clínica Vitta",
	responsavelId: debora.id,
	razaoSocial: "Clínica Vitta Saúde Integrada Ltda.",
	tipoDocumento: "cnpj",
	documento: "34567890000130",
	nicho: "Saúde",
	tamanho: "Pequena",
	status: "inadimplente",
	valorEmAberto: "9600.00",
	inadimplenteDesde: dia(-38),
});
const cafe = await C({
	nome: "Café Aroma",
	responsavelId: debora.id,
	tipoDocumento: "cnpj",
	documento: "45678901000175",
	nicho: "Alimentação",
	tamanho: "Microempresa",
});
const otica = await C({
	nome: "Ótica Visão",
	responsavelId: ursula.id,
	tipoDocumento: "cnpj",
	documento: "56789012000100",
	nicho: "Varejo",
	tamanho: "Microempresa",
});
const pilates = await C({
	nome: "Studio Pilates Leve",
	responsavelId: ursula.id,
	tipoDocumento: "cpf",
	documento: "12345678909",
	nicho: "Saúde",
	tamanho: "Microempresa",
});
await C({
	nome: "Construtora Horizonte",
	responsavelId: marcos.id,
	tipoDocumento: "cnpj",
	documento: "67890123000116",
	nicho: "Serviços",
	tamanho: "Média",
	status: "arquivado",
});

await db.insert(s.clienteContato).values([
	{
		clienteId: esb.id,
		nome: "Mariana Costa",
		cargo: "Gerente de marketing",
		email: "mariana@exemplo.com.br",
		principal: true,
	},
	{ clienteId: serra.id, nome: "Contato Móveis Serra", cargo: "Sócio", principal: true },
	{ clienteId: vitta.id, nome: "Contato Clínica Vitta", cargo: "Coordenadora", principal: true },
	{ clienteId: cafe.id, nome: "Contato Café Aroma", cargo: "Proprietária", principal: true },
]);

const contratosCriados = await db
	.insert(s.contrato)
	.values([
		{ clienteId: esb.id, inicio: dia(-345), fim: dia(21), valorMensal: "4800.00" }, // vence em 21 dias: aviso de 60 dias
		{ clienteId: serra.id, inicio: dia(-160), fim: dia(200), valorMensal: "3200.00" },
		{ clienteId: vitta.id, inicio: dia(-280), fim: dia(80), valorMensal: "3200.00" },
		{ clienteId: cafe.id, inicio: dia(-340), fim: dia(26), valorMensal: "1800.00" },
		{ clienteId: otica.id, inicio: dia(-320), fim: dia(41), valorMensal: "1500.00" },
		{ clienteId: pilates.id, inicio: dia(-100), fim: dia(265), valorMensal: "1200.00" },
	])
	.returning({ id: s.contrato.id, clienteId: s.contrato.clienteId });

await db.insert(s.clienteStatusHistorico).values([
	{
		clienteId: serra.id,
		de: "ativo",
		para: "bloqueado",
		motivo: "Contrato suspenso até acerto de pagamentos.",
		por: debora.id,
		em: momento(-6),
	},
	{
		clienteId: vitta.id,
		de: "ativo",
		para: "inadimplente",
		motivo: "Mensalidade de outubro em aberto.",
		por: debora.id,
		em: momento(-8),
	},
]);

// ── Projetos, pautas e criativos ───────────────────────────────────────
type NovoProjeto = typeof s.projeto.$inferInsert;
const P = async (dados: NovoProjeto, membros: string[]) => {
	const [p] = await db.insert(s.projeto).values(dados).returning();
	await db.insert(s.projetoMembro).values(membros.map((membroId) => ({ projetoId: p.id, membroId })));
	return p;
};
const volta = await P(
	{
		clienteId: esb.id,
		nome: "Campanha de Volta às Aulas",
		inicio: dia(-9),
		prazo: dia(11),
		gestorId: marcos.id,
		briefing: {
			objetivo: "Captar matrículas para o 1º semestre.",
			publico: "Pais de alunos do ensino fundamental e médio da região metropolitana.",
			entregaveis: "Reels, posts de feed, stories e anúncios.",
		},
	},
	[marcos.id, carla.id, ursula.id],
);
const esbDez = await P(
	{ clienteId: esb.id, nome: "Redes Sociais · Dezembro", inicio: dia(-7), prazo: dia(21), gestorId: marcos.id },
	[carla.id, ursula.id],
);
const serraDez = await P(
	{ clienteId: serra.id, nome: "Redes Sociais · Dezembro", inicio: dia(-15), prazo: dia(21), gestorId: marcos.id },
	[marcos.id, ursula.id],
);
const bf = await P(
	{
		clienteId: serra.id,
		nome: "Black Friday",
		inicio: dia(-37),
		prazo: dia(-10),
		status: "concluido",
		gestorId: marcos.id,
	},
	[marcos.id, carla.id, ursula.id],
);
const vittaMensal = await P(
	{ clienteId: vitta.id, nome: "Conteúdo mensal", inicio: dia(-9), prazo: dia(21), gestorId: marcos.id },
	[bruno.id, ursula.id],
);
await P(
	{ clienteId: cafe.id, nome: "Redes Sociais · Dezembro", inicio: dia(-9), prazo: dia(21), gestorId: marcos.id },
	[bruno.id, ursula.id],
);

await db.insert(s.projetoAcesso).values([
	{
		projetoId: volta.id,
		servico: "Instagram",
		login: "@educacaosulbrasil",
		url: "https://instagram.com",
		senhaCifrada: cifrar("senha-de-exemplo-1"),
		criadoPor: marcos.id,
	},
	{
		projetoId: volta.id,
		servico: "Meta Business",
		login: "[usuário ou e-mail]",
		url: "https://business.facebook.com",
		senhaCifrada: cifrar("senha-de-exemplo-2"),
		criadoPor: marcos.id,
	},
]);

type NovaPauta = typeof s.pauta.$inferInsert;
const Pt = (dados: Omit<NovaPauta, "criadoPor"> & { criadoPor?: string }) =>
	db
		.insert(s.pauta)
		.values({ criadoPor: marcos.id, ...dados })
		.returning()
		.then((r) => r[0]);

/** Quem trabalha em cada passo (para responsável e histórico). */
const quemFaz = (status: StatusCriativo) =>
	["todo", "redacao"].includes(status)
		? marcos.id
		: ["captacao", "decupagem", "edicao"].includes(status)
			? carla.id
			: ursula.id;

const HORA_PUBLICACAO: Record<FormatoCriativo, number> = { reels: 18, post: 12, carrossel: 10, stories: 9, anuncio: 8 };

const Cr = async (
	pautaId: string,
	tipo: FormatoCriativo,
	tema: string,
	status: StatusCriativo,
	prazo: number,
	extra: Partial<typeof s.criativo.$inferInsert> = {},
) => {
	const [c] = await db
		.insert(s.criativo)
		.values({
			pautaId,
			tipo,
			tema,
			nome: nomeDoCriativo(tipo, tema),
			status,
			responsavelId: estaNaBandeja(status) ? null : quemFaz(status === "concluido" ? "agendamento" : status),
			prazo: dia(prazo),
			// Publicação 2 dias depois do prazo de produção, no horário típico do formato.
			publicacaoEm: momento(prazo + 2, HORA_PUBLICACAO[tipo]),
			editoria: "Institucional",
			objetivo: "Engajamento",
			publicoAlvo: "Seguidores da marca",
			// Passos depois da redação já têm checklist; parte dele marcada conforme o avanço.
			checklist: CHECKLIST_PADRAO[tipo].map((item, i) => ({
				item,
				feito: ORDEM_PASSOS.indexOf(status === "concluido" ? "agendamento" : status) > 6 + i,
			})),
			...extra,
		})
		.returning();
	// Histórico: cria em ToDo e anda passo a passo até o status atual.
	const alvo = status === "concluido" ? ORDEM_PASSOS.length : ORDEM_PASSOS.indexOf(status);
	const transicoes: (typeof s.criativoTransicao.$inferInsert)[] = [
		{ criativoId: c.id, de: null, para: "todo", tipo: "criar", por: marcos.id, em: momento(prazo - 14) },
	];
	let atual: StatusCriativo = "todo";
	for (let i = 0; i < alvo; i++) {
		const para = proximoStatus(atual);
		const tipoT =
			atual === "preparacao" || atual === "organizacao"
				? "puxar"
				: atual === "aprovacao"
					? "aprovado_cliente"
					: "avancar";
		transicoes.push({
			criativoId: c.id,
			de: atual,
			para,
			tipo: tipoT,
			por: tipoT === "aprovado_cliente" ? null : quemFaz(atual),
			em: momento(prazo - 13 + i),
		});
		atual = para;
	}
	await db.insert(s.criativoTransicao).values(transicoes);
	return c;
};

// Volta às Aulas: um criativo em cada passo, para ver bandejas e barra de fases.
const conteudoVolta = await Pt({
	projetoId: volta.id,
	titulo: "Conteúdo de lançamento",
	briefing: "Campanha de matrículas 2027 com foco em famílias da região.",
	prazo: dia(11),
});
const passosVolta: [FormatoCriativo, string, StatusCriativo, number][] = [
	["post", "Ano Novo", "todo", 20],
	["carrossel", "Matrículas", "redacao", 10],
	["reels", "Bastidores", "preparacao", 12],
	["reels", "Equipe", "captacao", 13],
	["reels", "Campus", "decupagem", 9],
	["reels", "Dica · Volta às aulas", "edicao", 8],
	["carrossel", "Educativo · 5 motivos", "organizacao", 9],
	["post", "Matrículas", "design", 7],
	["stories", "Contagem regressiva", "producao", 6],
	["anuncio", "Matrículas abertas", "revisao", 5],
	["reels", "Natal", "aprovacao", 4],
	["post", "Boas-vindas · Dezembro", "entrega", 2],
	["stories", "Bastidores", "agendamento", 1],
	["carrossel", "Vestibular", "concluido", -5],
];
const blocosReels = [
	{ rotulo: "0:00 – 0:03", texto: "Gancho: aluno abrindo a mochila nova", nota: "Texto na tela: Começou!" },
	{ rotulo: "0:03 – 0:10", texto: "Corredor cheio, professores recebendo as famílias", nota: "" },
	{ rotulo: "0:10 – 0:15", texto: "Chamada para matrícula", nota: "Texto na tela: Matrículas abertas" },
];
const blocosCarrossel = [
	{ rotulo: "Tela 1", texto: "5 motivos para estudar aqui", nota: "Visual: capa com foto da fachada" },
	{ rotulo: "Tela 2", texto: "Professores que acompanham de perto", nota: "" },
	{ rotulo: "Tela 3", texto: "Estrutura nova de laboratórios", nota: "" },
];
const legendaVolta =
	"Volta às aulas com cara de reencontro. 💛\n\nMatrículas abertas para 2027: link na bio.\n\n#voltaasaulas #matriculas2027 #educacao";
for (const [tipo, tema, status, prazo] of passosVolta) {
	const avancado = ORDEM_PASSOS.indexOf(status === "concluido" ? "agendamento" : status) >= 1;
	await Cr(conteudoVolta.id, tipo, tema, status, prazo, {
		blocos: !avancado
			? []
			: tipo === "carrossel"
				? blocosCarrossel
				: tipo === "reels" || tipo === "stories"
					? blocosReels
					: [],
		legenda: avancado && status !== "redacao" ? legendaVolta : null,
		// Captação em campo: o que aparece no celular de quem capta.
		...(status === "captacao"
			? {
					captacaoEm: momento(0, 14),
					captacaoLocal: "Colégio Educação Sul Brasil · Rua das Acácias, 120, Porto Alegre",
					captacaoContato: "Profa. Helena (coordenação) · (51) 99876-5432",
				}
			: {}),
	});
}

const natalEsb = await Pt({
	projetoId: esbDez.id,
	titulo: "Natal",
	prazo: dia(14),
	briefing: "Grave na vertical, com luz natural. Abertura forte nos primeiros 3 segundos.",
	referencias: [{ titulo: "Reels de Natal do ano passado", url: "https://www.instagram.com/" }],
});
await Cr(natalEsb.id, "reels", "Natal · Ceia", "todo", 14, { editoria: "Datas comemorativas" });
await Cr(natalEsb.id, "post", "Feliz Natal", "redacao", 12, { editoria: "Datas comemorativas" });
await Cr(natalEsb.id, "reels", "Natal · Coral", "captacao", 10, {
	editoria: "Datas comemorativas",
	blocos: [
		{ rotulo: "0:00 – 0:03", texto: "Abertura: coral entrando no pátio", nota: "Gravar na vertical" },
		{ rotulo: "0:03 – 0:12", texto: "Trecho da música com as crianças", nota: "Som direto, sem música por cima" },
		{ rotulo: "0:12 – 0:15", texto: "Plano aberto da árvore iluminada", nota: "Texto na tela: Feliz Natal" },
	],
	captacaoEm: momento(0, 17),
	captacaoLocal: "Colégio Educação Sul Brasil · Pátio central",
	captacaoContato: "Prof. Rafael (música)",
});

// Móveis Serra (Bloqueado): produção pode avançar; portal e agendamento travados.
const linhaAurora = await Pt({ projetoId: serraDez.id, titulo: "Lançamento Linha Aurora", prazo: dia(-2) });
await Cr(linhaAurora.id, "carrossel", "Lançamento · Linha Aurora", "revisao", 0, {
	editoria: "Promocional",
	objetivo: "Conversão",
});
await Cr(linhaAurora.id, "post", "Venda · Fim de ano", "design", -2, {
	editoria: "Promocional",
	objetivo: "Conversão",
});
await Cr(linhaAurora.id, "reels", "Bastidores", "captacao", 2, {
	editoria: "Bastidores",
	blocos: [
		{ rotulo: "0:00 – 0:04", texto: "Mãos lixando a madeira da poltrona Aurora", nota: "Close, luz da janela" },
		{ rotulo: "0:04 – 0:10", texto: "Marceneiro montando o encosto", nota: "" },
		{ rotulo: "0:10 – 0:15", texto: "Poltrona pronta no showroom", nota: "Texto na tela: Linha Aurora" },
	],
	captacaoEm: momento(1, 9),
	captacaoLocal: "Fábrica Móveis Serra · Av. Industrial, 455, Bento Gonçalves",
	captacaoContato: "Seu Ari (marcenaria)",
});

const bfPauta = await Pt({
	projetoId: bf.id,
	titulo: "Black Friday",
	prazo: dia(-12),
	status: "concluida",
	concluidaEm: momento(-12),
});
await Cr(bfPauta.id, "carrossel", "ofertas", "concluido", -16, { editoria: "Promocional", objetivo: "Conversão" });
await Cr(bfPauta.id, "reels", "contagem regressiva", "concluido", -13, { editoria: "Promocional" });

// Clínica Vitta (Inadimplente): uma pauta liberada e uma aguardando a Direção.
const dezVitta = await Pt({
	projetoId: vittaMensal.id,
	titulo: "Conteúdo de dezembro",
	prazo: dia(9),
	liberadaEm: momento(-8),
});
await db.insert(s.liberacao).values({
	pautaId: dezVitta.id,
	pedidoPor: marcos.id,
	motivo: "Conteúdo já combinado antes do atraso.",
	decisao: "liberado",
	decididoPor: debora.id,
	decididoEm: momento(-8),
	pedidoEm: momento(-9),
});
await Cr(dezVitta.id, "reels", "Dica · Verão", "aprovacao", 3, { editoria: "Educativo" });
await Cr(dezVitta.id, "post", "Dica · Hidratação", "producao", 6, { editoria: "Educativo" });
await Cr(dezVitta.id, "carrossel", "Retrospectiva", "organizacao", 7);

const janVitta = await Pt({
	projetoId: vittaMensal.id,
	titulo: "Campanha de check-up",
	prazo: dia(28),
	status: "aguardando_direcao",
});
await db.insert(s.liberacao).values({
	pautaId: janVitta.id,
	pedidoPor: marcos.id,
	motivo: "Reunião de acerto marcada para 6/jan com a equipe da clínica.",
	pedidoEm: momento(-1),
});

// Portal: as pautas com criativo em Aprovação já têm link (v1 enviada), para abrir o portal no ambiente local.
// ── Histórico dos últimos meses (Indicadores) ──────────────────────────
// Pautas mensais já entregues, com alguns atrasos e pedidos de ajuste no portal (com motivo de refação).
{
	let semente = 7;
	const sorte = () => {
		semente = (semente * 1103515245 + 12345) % 2147483648;
		return semente / 2147483648;
	};
	const motivosRefacao = await db
		.select({ id: s.lista.id, valor: s.lista.valor })
		.from(s.lista)
		.where(sql`${s.lista.tipo} = 'motivo_refacao'`);
	const pesoMotivo = [0.32, 0.2, 0.18, 0.16, 0.14];
	const escolherMotivo = () => {
		let r = sorte();
		for (let i = 0; i < pesoMotivo.length; i++) {
			r -= pesoMotivo[i] as number;
			if (r <= 0) return motivosRefacao[i]?.id ?? null;
		}
		return motivosRefacao[0]?.id ?? null;
	};
	const HORA = 3_600_000;
	const diaDe = (d: Date) => d.toISOString().slice(0, 10);
	const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
	const equipeDe = [
		{ cliente: esb, membros: [marcos.id, carla.id, ursula.id], qualidade: 0.8, faz: [marcos.id, carla.id, ursula.id] },
		{ cliente: serra, membros: [marcos.id, ursula.id], qualidade: 0.65, faz: [marcos.id, carla.id, ursula.id] },
		{ cliente: vitta, membros: [bruno.id, ursula.id], qualidade: 0.92, faz: [bruno.id, carla.id, ursula.id] },
		{ cliente: cafe, membros: [bruno.id, ursula.id], qualidade: 0.97, faz: [bruno.id, carla.id, bruno.id] },
	];
	const TIPOS: TipoCriativo[] = ["reels", "post", "carrossel", "post", "reels", "stories"];
	for (const e of equipeDe) {
		const proj = await P(
			{
				clienteId: e.cliente.id,
				nome: "Redes Sociais · meses anteriores",
				inicio: diaDe(new Date(inicioMes.getFullYear(), inicioMes.getMonth() - 6, 1)),
				prazo: diaDe(new Date(inicioMes.getTime() - 86_400_000)),
				status: "concluido",
				gestorId: marcos.id,
			},
			e.membros,
		);
		for (let m = -6; m <= -1; m++) {
			// Com o tempo a equipe melhora um pouco.
			const q = Math.min(0.99, e.qualidade + (m + 6) * 0.02);
			const base = new Date(inicioMes.getFullYear(), inicioMes.getMonth() + m, 1, 10);
			const nomeMes = base.toLocaleDateString("pt-BR", { month: "long" });
			const n = 4 + Math.floor(sorte() * 3);
			const pt = await Pt({
				projetoId: proj.id,
				titulo: `Pauta de ${nomeMes}`,
				prazo: diaDe(new Date(base.getTime() + 26 * 24 * HORA)),
				status: "concluida",
			});
			const token = gerarToken();
			const [link] = await db
				.insert(s.portalLink)
				.values({
					pautaId: pt.id,
					tokenHash: hashDoToken(token),
					tokenCifrado: cifrar(token),
					enviadoEm: new Date(base.getTime() + 10 * 24 * HORA),
					expiraEm: new Date(base.getTime() + 40 * 24 * HORA),
					criadoPor: marcos.id,
				})
				.returning();
			let fimDaPauta = base;
			for (let k = 0; k < n; k++) {
				const tipo = TIPOS[k % TIPOS.length] as TipoCriativo;
				const prazoDia = 5 + k * 5;
				const prazoEm = new Date(base.getTime() + prazoDia * 24 * HORA);
				const atraso = sorte() > q ? 1 + Math.floor(sorte() * 3) : 0;
				const enviado = new Date(prazoEm.getTime() - (atraso ? -atraso * 24 : 6) * HORA);
				const ajuste = sorte() > q + 0.05;
				const [c] = await db
					.insert(s.criativo)
					.values({
						pautaId: pt.id,
						tipo,
						tema: `Conteúdo ${k + 1} · ${nomeMes}`,
						nome: nomeDoCriativo(tipo, `Conteúdo ${k + 1} · ${nomeMes}`),
						status: "concluido",
						responsavelId: e.faz[2] as string,
						prazo: diaDe(prazoEm),
						publicacaoEm: new Date(prazoEm.getTime() + 2 * 24 * HORA),
						editoria: "Institucional",
						checklist: CHECKLIST_PADRAO[tipo].map((item) => ({ item, feito: true })),
						ordem: k,
					})
					.returning();
				const ts: (typeof s.criativoTransicao.$inferInsert)[] = [];
				// Produção: do ToDo até Revisão, espalhado nos dias antes do envio.
				const passos = ORDEM_PASSOS.slice(0, ORDEM_PASSOS.indexOf("aprovacao"));
				const inicio = enviado.getTime() - (8 + sorte() * 4) * 24 * HORA;
				ts.push({
					criativoId: c.id,
					de: null,
					para: "todo",
					tipo: "criar",
					por: e.faz[0] as string,
					em: new Date(inicio),
				});
				passos.forEach((de, i) => {
					const para = proximoStatus(de);
					const em = new Date(inicio + ((i + 1) / passos.length) * (enviado.getTime() - inicio));
					const tipoT = de === "preparacao" || de === "organizacao" ? "puxar" : "avancar";
					const fase = ["todo", "redacao"].includes(de)
						? 0
						: ["preparacao", "captacao", "decupagem", "edicao"].includes(de)
							? 1
							: 2;
					ts.push({ criativoId: c.id, de, para, tipo: tipoT, por: e.faz[fase] as string, em });
				});
				const [v1] = await db
					.insert(s.versao)
					.values({
						criativoId: c.id,
						numero: 1,
						oQueMudou: "Primeira versão",
						enviadaPor: ursula.id,
						enviadaEm: enviado,
					})
					.returning();
				if (link && v1) await db.insert(s.portalLinkVersao).values({ portalLinkId: link.id, versaoId: v1.id });
				let t = enviado.getTime() + (12 + sorte() * 60) * HORA;
				if (ajuste && v1 && link) {
					ts.push({
						criativoId: c.id,
						de: "aprovacao",
						para: "revisao",
						tipo: "ajuste_cliente",
						por: null,
						em: new Date(t),
					});
					await db.insert(s.portalDecisao).values({
						portalLinkId: link.id,
						versaoId: v1.id,
						nomeCliente: "Cliente",
						decisao: "ajuste",
						motivoRefacaoId: escolherMotivo(),
						em: new Date(t),
					});
					t += 20 * HORA;
					ts.push({
						criativoId: c.id,
						de: "revisao",
						para: "aprovacao",
						tipo: "avancar",
						por: e.faz[2] as string,
						em: new Date(t),
					});
					const [v2] = await db
						.insert(s.versao)
						.values({
							criativoId: c.id,
							numero: 2,
							oQueMudou: "Ajustes do cliente",
							enviadaPor: ursula.id,
							enviadaEm: new Date(t),
						})
						.returning();
					t += (8 + sorte() * 30) * HORA;
					if (v2) {
						await db.insert(s.portalLinkVersao).values({ portalLinkId: link.id, versaoId: v2.id });
						await db.insert(s.portalDecisao).values({
							portalLinkId: link.id,
							versaoId: v2.id,
							nomeCliente: "Cliente",
							decisao: "aprovado",
							em: new Date(t),
						});
					}
				} else if (v1 && link) {
					await db.insert(s.portalDecisao).values({
						portalLinkId: link.id,
						versaoId: v1.id,
						nomeCliente: "Cliente",
						decisao: "aprovado",
						em: new Date(t),
					});
				}
				ts.push({
					criativoId: c.id,
					de: "aprovacao",
					para: "entrega",
					tipo: "aprovado_cliente",
					por: null,
					em: new Date(t),
				});
				ts.push({
					criativoId: c.id,
					de: "entrega",
					para: "agendamento",
					tipo: "avancar",
					por: e.faz[2] as string,
					em: new Date(t + 4 * HORA),
				});
				ts.push({
					criativoId: c.id,
					de: "agendamento",
					para: "concluido",
					tipo: "avancar",
					por: e.faz[2] as string,
					em: new Date(t + 9 * HORA),
				});
				await db.insert(s.criativoTransicao).values(ts);
				if (t + 9 * HORA > fimDaPauta.getTime()) fimDaPauta = new Date(t + 9 * HORA);
			}
			await db.update(s.pauta).set({ concluidaEm: fimDaPauta }).where(sql`${s.pauta.id} = ${pt.id}`);
		}
	}
}

const linksDoPortal: string[] = [];
for (const pautaId of [conteudoVolta.id, dezVitta.id]) {
	const emAprovacao = await db
		.select({ id: s.criativo.id })
		.from(s.criativo)
		.where(sql`${s.criativo.pautaId} = ${pautaId} and ${s.criativo.status} = 'aprovacao'`);
	if (!emAprovacao.length) continue;
	const token = gerarToken();
	const [link] = await db
		.insert(s.portalLink)
		.values({
			pautaId,
			tokenHash: hashDoToken(token),
			tokenCifrado: cifrar(token),
			enviadoEm: momento(-1),
			expiraEm: momento(29),
			criadoPor: marcos.id,
		})
		.returning();
	for (const c of emAprovacao) {
		const [v] = await db
			.insert(s.versao)
			.values({
				criativoId: c.id,
				numero: 1,
				oQueMudou: "Primeira versão",
				enviadaPor: ursula.id,
				enviadaEm: momento(-1),
			})
			.returning();
		if (link && v) await db.insert(s.portalLinkVersao).values({ portalLinkId: link.id, versaoId: v.id });
	}
	linksDoPortal.push(`${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/p/${token}`);
}

// Notificações de exemplo para o sininho e o Início.
const algunsCriativos = await db
	.select({ id: s.criativo.id, nome: s.criativo.nome })
	.from(s.criativo)
	.where(sql`${s.criativo.responsavelId} = ${ursula.id}`)
	.limit(3);
const [c1, c2, c3] = algunsCriativos;
const avisosExemplo = [
	c1 && {
		membroId: ursula.id,
		evento: "mencao" as const,
		titulo: `Marcos mencionou você em ${c1.nome}`,
		href: `/criativos/${c1.id}`,
		criadoEm: momento(0, 9),
		dados: { onde: "“@Ursula, dá para trocar a trilha?”" },
	},
	c2 && {
		membroId: ursula.id,
		evento: "ajuste_cliente" as const,
		titulo: `Mariana pediu ajuste em ${c2.nome}`,
		href: `/criativos/${c2.id}`,
		criadoEm: momento(-1, 16),
		dados: { onde: "Educação Sul Brasil · pelo portal" },
	},
	c3 && {
		membroId: ursula.id,
		evento: "criativo_atribuido" as const,
		titulo: `Você é responsável por ${c3.nome}`,
		href: `/criativos/${c3.id}`,
		criadoEm: momento(-2, 11),
		lidaEm: momento(-2, 12),
	},
	c2 && {
		membroId: marcos.id,
		evento: "aprovado_cliente" as const,
		titulo: `Mariana aprovou ${c2.nome}`,
		href: `/criativos/${c2.id}`,
		criadoEm: momento(0, 8),
	},
	{
		membroId: debora.id,
		evento: "contrato_vencendo" as const,
		titulo: "Contrato de Educação Sul Brasil vence em 21 dias",
		href: `/clientes/${esb.id}`,
		dados: { contratoId: contratosCriados.find((c) => c.clienteId === esb.id)?.id },
		criadoEm: momento(0, 8),
	},
].filter((x) => !!x);
if (avisosExemplo.length) await db.insert(s.notificacao).values(avisosExemplo);
await db
	.insert(s.preferenciaNotificacao)
	.values({ membroId: ursula.id, evento: "resumo_dia", sistema: false, email: true });

console.log("Seed pronto. Pessoas (senha girapix2026, menos a Direção vinda do .env):");
for (const p of [debora, marcos, ursula, carla, bruno]) console.log(`  ${p.perfil.padEnd(11)} ${p.nome}`);
console.log(`  Direção entra com ${process.env.SEED_DIRECAO_EMAIL || "debora@girapix.com.br"}`);
for (const l of linksDoPortal) console.log(`  Portal: ${l}`);
await db.$client.end();
