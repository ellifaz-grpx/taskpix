/**
 * Validação dos formulários (zod). Usada no servidor e, quando ajuda, no navegador.
 * Mensagens em pt-BR, prontas para a tela.
 */
import { z } from "zod";
import { ORDEM_PASSOS, TIPOS_CRIATIVO } from "@/lib/fluxo";

export const TAMANHOS = ["MEI", "Microempresa", "Pequena", "Média", "Grande"] as const;
export const STATUS_CLIENTE = ["ativo", "inadimplente", "bloqueado", "alerta", "arquivado"] as const;

export const soDigitos = (v: string) => v.replace(/\D/g, "");

const texto = (max = 200) =>
	z
		.string()
		.trim()
		.max(max, `Use até ${max} caracteres.`)
		.transform((v) => v || null)
		.nullable()
		.optional();

const dia = z.iso.date("Data inválida.");
const diaOpcional = z
	.union([dia, z.literal("")])
	.nullable()
	.optional()
	.transform((v) => v || null);

export function cpfValido(cpf: string) {
	if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
	const dv = (n: number) => {
		let s = 0;
		for (let i = 0; i < n; i++) s += Number(cpf[i]) * (n + 1 - i);
		const r = (s * 10) % 11;
		return r === 10 ? 0 : r;
	};
	return dv(9) === Number(cpf[9]) && dv(10) === Number(cpf[10]);
}

export function cnpjValido(cnpj: string) {
	if (!/^\d{14}$/.test(cnpj) || /^(\d)\1+$/.test(cnpj)) return false;
	const dv = (n: number) => {
		const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
		const s = pesos.reduce((a, p, i) => a + Number(cnpj[i]) * p, 0);
		const r = s % 11;
		return r < 2 ? 0 : 11 - r;
	};
	return dv(12) === Number(cnpj[12]) && dv(13) === Number(cnpj[13]);
}

/** "12345678000190" → "12.345.678/0001-90"; "12345678901" → "123.456.789-01" */
export function formatarDocumento(d: string | null | undefined) {
	if (!d) return "";
	if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
	if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
	return d;
}

export const Documento = z
	.string()
	.optional()
	.transform((v) => soDigitos(v ?? ""))
	.refine((d) => d === "" || d.length === 11 || d.length === 14, "CNPJ tem 14 números e CPF tem 11.")
	.refine((d) => d === "" || (d.length === 11 ? cpfValido(d) : cnpjValido(d)), "Confira o número: ele não é válido.")
	.transform((d) => d || null);

export const Contato = z.object({
	id: z.uuid().optional(),
	nome: z.string().trim().min(2, "Escreva o nome do contato."),
	cargo: texto(),
	email: z
		.union([z.email("Confira o e-mail do contato."), z.literal("")])
		.optional()
		.transform((v) => v || null),
	telefone: texto(30),
	principal: z.boolean().default(false),
});

export const Cliente = z.object({
	nome: z.string().trim().min(2, "Escreva o nome do cliente.").max(120),
	documento: Documento,
	razaoSocial: texto(),
	inscricaoMunicipal: texto(40),
	nicho: texto(60),
	tamanho: z
		.string()
		.optional()
		.refine((v) => !v || (TAMANHOS as readonly string[]).includes(v), "Escolha um tamanho da lista.")
		.transform((v) => v || null),
	endereco: z
		.object({
			cep: z.string().transform(soDigitos).optional(),
			logradouro: z.string().trim().optional(),
			numero: z.string().trim().optional(),
			complemento: z.string().trim().optional(),
			bairro: z.string().trim().optional(),
			cidade: z.string().trim().optional(),
			uf: z.string().trim().toUpperCase().max(2).optional(),
		})
		.default({}),
	telefone: texto(30),
	email: z
		.union([z.email("Confira o e-mail."), z.literal("")])
		.optional()
		.transform((v) => v || null),
	site: texto(),
	instagram: texto(),
	linkedin: texto(),
	responsavelId: z
		.union([z.uuid(), z.literal("")])
		.optional()
		.transform((v) => v || null),
	logoUrl: z.string().max(400_000).nullable().optional(),
	capaUrl: z.string().max(1_500_000).nullable().optional(),
	contatos: z.array(Contato).max(30).default([]),
	/** Só vale quando quem salva é a Direção. */
	status: z.enum(STATUS_CLIENTE).optional(),
	motivoStatus: texto(300),
});
export type DadosCliente = z.input<typeof Cliente>;

export const Contrato = z
	.object({
		id: z.uuid().optional(),
		inicio: dia,
		fim: dia,
		valorMensal: z
			.union([z.coerce.number().min(0), z.literal("")])
			.optional()
			.transform((v) => (v === "" || v === undefined ? null : v)),
		observacao: texto(500),
	})
	.refine((c) => c.fim > c.inicio, { message: "O término precisa ser depois do início.", path: ["fim"] });
export type DadosContrato = z.input<typeof Contrato>;

export const Projeto = z
	.object({
		clienteId: z.uuid("Escolha o cliente."),
		nome: z.string().trim().min(2, "Escreva o nome do projeto.").max(120),
		descricao: texto(1000),
		inicio: diaOpcional,
		prazo: diaOpcional,
		gestorId: z
			.union([z.uuid(), z.literal("")])
			.optional()
			.transform((v) => v || null),
		status: z.enum(["ativo", "pausado", "concluido"]).optional(),
	})
	.refine((p) => !p.inicio || !p.prazo || p.prazo >= p.inicio, {
		message: "O prazo de entrega precisa ser depois do início.",
		path: ["prazo"],
	});
export type DadosProjeto = z.input<typeof Projeto>;

export const Briefing = z.object({
	objetivo: texto(2000),
	publico: texto(2000),
	entregaveis: texto(2000),
	aprendizados: texto(2000),
});

export const Pauta = z.object({
	titulo: z.string().trim().min(2, "Escreva o título da pauta.").max(140),
	prazo: diaOpcional,
	briefing: texto(4000),
	/** Pedido de liberação (cliente Inadimplente). */
	motivoLiberacao: texto(500),
	/** Cliente Inadimplente: false = salva como rascunho sem pedir o ok ainda. */
	pedirLiberacao: z.boolean().optional(),
});
export type DadosPauta = z.input<typeof Pauta>;

export const Acesso = z.object({
	id: z.uuid().optional(),
	servico: z.string().trim().min(2, "Escreva o serviço (ex.: Instagram).").max(80),
	login: texto(200),
	/** Vazio ao editar = mantém a senha atual. */
	senha: z.string().max(500).optional(),
	url: texto(400),
	nota: texto(1000),
});
export type DadosAcesso = z.input<typeof Acesso>;

// ── Etapa 3: pautas e criativos ────────────────────────────────────────

const urlWeb = z
	.string()
	.trim()
	.refine((v) => {
		try {
			const u = new URL(v);
			return u.protocol === "https:" || u.protocol === "http:";
		} catch {
			return false;
		}
	}, "Cole um link completo, começando com https://");

/** Textos da pauta (Visão geral): briefing, referências em link, roteiro e legenda. */
export const ConteudoPauta = z.object({
	briefing: texto(8000).optional(),
	roteiro: texto(8000).optional(),
	legenda: texto(2200).optional(),
	checklist: z
		.array(z.object({ item: z.string().trim().min(1).max(140), feito: z.boolean() }))
		.max(40)
		.optional(),
	referencias: z
		.array(z.object({ titulo: z.string().trim().max(120), url: urlWeb }))
		.max(30)
		.optional(),
});
export type DadosConteudoPauta = z.input<typeof ConteudoPauta>;

export const NovoCriativo = z.object({
	tipo: z.enum([...TIPOS_CRIATIVO, "tarefa"], "Escolha o formato."),
	tema: z.string().trim().min(2, "Escreva o tema (ex.: Natal) ou o título da tarefa.").max(120),
	responsavelId: z.uuid().nullish(),
	prazo: diaOpcional,
	editoria: texto(80),
	objetivo: texto(300),
	publicoAlvo: texto(300),
});
export type DadosNovoCriativo = z.input<typeof NovoCriativo>;

/** Campos que quem produz edita no dia a dia. */
export const ConteudoCriativo = z.object({
	tema: z.string().trim().min(2, "Escreva o tema.").max(120).optional(),
	roteiro: texto(8000).optional(),
	blocos: z
		.array(
			z.object({
				rotulo: z.string().trim().max(40),
				texto: z.string().max(1000),
				nota: z.string().max(500),
				gravado: z.boolean().optional(),
			}),
		)
		.max(40)
		.optional(),
	legenda: z.string().max(2200, "A legenda passa de 2.200 caracteres.").optional(),
	checklist: z
		.array(z.object({ item: z.string().trim().min(1).max(200), feito: z.boolean() }))
		.max(30)
		.optional(),
	editoria: texto(80).optional(),
	objetivo: texto(300).optional(),
	publicoAlvo: texto(300).optional(),
	/** "AAAA-MM-DDTHH:mm" no fuso de São Paulo, ou vazio. */
	publicacao: z
		.string()
		.regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Data ou horário inválido.")
		.optional(),
});
export type DadosConteudoCriativo = z.input<typeof ConteudoCriativo>;

/** Campos de gestão: só Direção e Gestor. */
export const GestaoCriativo = z.object({
	responsavelId: z.uuid().nullable().optional(),
	prazo: diaOpcional.optional(),
});
export type DadosGestaoCriativo = z.input<typeof GestaoCriativo>;

/** Lápis do criativo: o cadastro inteiro. Sem `tipo`, o formato fica como está. */
export const EditarCriativo = z.object({
	tipo: z.enum(TIPOS_CRIATIVO, "Escolha o formato.").optional(),
	tema: z.string().trim().min(2, "Escreva o tema (ex.: Natal).").max(120),
	responsavelId: z.uuid().nullish(),
	prazo: diaOpcional,
	editoria: texto(80),
	objetivo: texto(300),
	publicoAlvo: texto(300),
});
export type DadosEditarCriativo = z.input<typeof EditarCriativo>;

export const EtapasTarefa = z
	.array(
		z.object({
			id: z.string().max(40).default(""),
			nome: z.string().trim().min(1, "Dê um nome a cada etapa.").max(40, "Nome de etapa com até 40 letras."),
			aprovacao: z.boolean().default(false),
		}),
	)
	.min(1, "A tarefa precisa de pelo menos uma etapa.")
	.max(15, "No máximo 15 etapas.");

export const AcaoFluxo = z.discriminatedUnion("tipo", [
	z.object({ tipo: z.literal("puxar") }),
	z.object({ tipo: z.literal("avancar") }),
	z.object({ tipo: z.literal("atalho"), para: z.enum([...ORDEM_PASSOS, "concluido"]) }),
]);

export const Ancora = z
	.object({
		segundo: z.number().min(0).max(36000).optional(),
		x: z.number().min(0).max(100).optional(),
		y: z.number().min(0).max(100).optional(),
		tela: z.number().int().min(0).max(40).optional(),
		legenda: z.boolean().optional(),
	})
	.nullish();

export const Comentario = z.object({
	texto: z.string().trim().min(1, "Escreva o comentário.").max(4000),
	ancora: Ancora,
	mencoes: z.array(z.uuid()).max(20).default([]),
	versaoId: z.uuid().nullish(),
});
export type DadosComentario = z.input<typeof Comentario>;

export const Horas = z.object({
	minutos: z
		.number()
		.int()
		.min(1, "Registre pelo menos 1 minuto.")
		.max(16 * 60, "No máximo 16 horas por registro."),
	dia: dia.optional(),
});
export type DadosHoras = z.input<typeof Horas>;

export const primeiraMensagem = (e: z.ZodError) => e.issues[0]?.message ?? "Confira os dados.";
