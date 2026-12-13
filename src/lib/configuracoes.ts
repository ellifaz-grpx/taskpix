import "server-only";
import { and, asc, eq, inArray, max } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { auditoria, configuracao, horasEstimadas, lista } from "@/db/schema";
import { OPCOES_PORTAL, REGRAS, TIPOS_DE_LISTA, type TipoLista } from "@/lib/configuracoes-comum";
import { ErroDeRegra } from "@/lib/erros";
import { EVENTOS, type Evento } from "@/lib/eventos";
import { type Ator, PASSOS, type Passo, type TipoCriativo } from "@/lib/fluxo";
import { garantir } from "@/lib/permissoes";

const SO_DIRECAO = "Só a Direção muda as configurações.";

// ── Leitura ────────────────────────────────────────────────────────────

async function lerTudo() {
	const linhas = await db.select({ chave: configuracao.chave, valor: configuracao.valor }).from(configuracao);
	return new Map(linhas.map((l) => [l.chave, l.valor as unknown]));
}

/** Um valor numérico de Metas e regras (com o padrão do catálogo). */
export async function regra(chave: keyof typeof REGRAS | string): Promise<number> {
	const [c] = await db.select({ valor: configuracao.valor }).from(configuracao).where(eq(configuracao.chave, chave));
	const n = Number(c?.valor);
	const r = REGRAS[chave];
	return Number.isFinite(n) && (!r || (n >= r.min && n <= r.max)) ? n : (r?.padrao ?? 0);
}

export async function opcaoDoPortal(chave: keyof typeof OPCOES_PORTAL | string): Promise<boolean> {
	const [c] = await db.select({ valor: configuracao.valor }).from(configuracao).where(eq(configuracao.chave, chave));
	return typeof c?.valor === "boolean" ? c.valor : (OPCOES_PORTAL[chave]?.padrao ?? true);
}

export type PadraoNotificacao = Record<Evento, { sistema: boolean; email: boolean }>;

/** Padrão da equipe para cada evento (Configurações → Notificações); cada pessoa ainda pode mudar o seu. */
export const padraoDeNotificacoes = cache(async (): Promise<PadraoNotificacao> => {
	const [c] = await db
		.select({ valor: configuracao.valor })
		.from(configuracao)
		.where(eq(configuracao.chave, "notificacao.padrao"));
	const gravado = (c?.valor ?? {}) as Partial<Record<string, { sistema?: boolean; email?: boolean }>>;
	return Object.fromEntries(
		(Object.keys(EVENTOS) as Evento[]).map((e) => [
			e,
			{
				sistema: gravado[e]?.sistema ?? EVENTOS[e].sistema,
				email: gravado[e]?.email ?? EVENTOS[e].email,
			},
		]),
	) as PadraoNotificacao;
});

/** Tudo o que a tela de Configurações mostra. */
export async function configuracoesCompletas() {
	const [m, horas, listas, padrao] = await Promise.all([
		lerTudo(),
		db.select().from(horasEstimadas),
		db.select().from(lista).orderBy(asc(lista.tipo), asc(lista.ordem), asc(lista.valor)),
		padraoDeNotificacoes(),
	]);
	const regras = Object.fromEntries(
		Object.entries(REGRAS).map(([k, r]) => {
			const n = Number(m.get(k));
			return [k, Number.isFinite(n) ? n : r.padrao];
		}),
	);
	const portal = Object.fromEntries(
		Object.entries(OPCOES_PORTAL).map(([k, o]) => {
			const v = m.get(k);
			return [k, typeof v === "boolean" ? v : o.padrao];
		}),
	);
	const empresa = (m.get("empresa") ?? {}) as { nome?: string; cnpj?: string; email?: string };
	return {
		regras,
		portal,
		empresa: { nome: empresa.nome ?? "Girapix", cnpj: empresa.cnpj ?? "", email: empresa.email ?? "" },
		horas: horas.map((h) => ({ passo: h.passo as Passo, tipo: h.tipo as TipoCriativo, horas: Number(h.horas) })),
		listas: listas.map((l) => ({
			id: l.id,
			tipo: l.tipo as TipoLista,
			valor: l.valor,
			ordem: l.ordem,
			ativo: l.ativo,
		})),
		notificacoes: padrao,
	};
}

// ── Gravação ───────────────────────────────────────────────────────────

async function gravar(ator: Ator, valores: Record<string, unknown>) {
	const entradas = Object.entries(valores);
	if (!entradas.length) return;
	await db.transaction(async (tx) => {
		for (const [chave, valor] of entradas) {
			await tx
				.insert(configuracao)
				.values({ chave, valor, atualizadoPor: ator.membroId })
				.onConflictDoUpdate({ target: configuracao.chave, set: { valor, atualizadoPor: ator.membroId } });
		}
		await tx.insert(auditoria).values({
			membroId: ator.membroId,
			entidade: "configuracao",
			entidadeId: ator.membroId,
			acao: "configuracoes_alteradas",
			dados: valores,
		});
	});
}

export async function salvarRegras(ator: Ator, valores: Record<string, number>) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const limpo: Record<string, number> = {};
	for (const [k, v] of Object.entries(valores)) {
		const r = REGRAS[k];
		if (!r) continue;
		const n = Number(v);
		if (!Number.isFinite(n)) throw new ErroDeRegra(`${r.nome}: digite um número.`);
		if (!r.decimal && !Number.isInteger(n)) throw new ErroDeRegra(`${r.nome}: use um número inteiro.`);
		if (n < r.min || n > r.max) throw new ErroDeRegra(`${r.nome}: use um valor entre ${r.min} e ${r.max}.`);
		limpo[k] = n;
	}
	await gravar(ator, limpo);
}

export async function salvarPortal(ator: Ator, valores: Record<string, boolean>) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const limpo = Object.fromEntries(
		Object.entries(valores).filter(([k, v]) => k in OPCOES_PORTAL && typeof v === "boolean"),
	);
	await gravar(ator, limpo);
}

export async function salvarEmpresa(ator: Ator, dados: { nome: string; cnpj: string; email: string }) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const nome = String(dados.nome ?? "")
		.trim()
		.slice(0, 80);
	if (!nome) throw new ErroDeRegra("Digite o nome da agência.");
	const cnpj = String(dados.cnpj ?? "").replace(/\D/g, "");
	if (cnpj && cnpj.length !== 14) throw new ErroDeRegra("CNPJ tem 14 números.");
	const email = String(dados.email ?? "")
		.trim()
		.toLowerCase();
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroDeRegra("E-mail de contato inválido.");
	await gravar(ator, { empresa: { nome, cnpj, email } });
}

export async function salvarPadraoNotificacoes(ator: Ator, valores: Partial<PadraoNotificacao>) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const limpo: Partial<PadraoNotificacao> = {};
	for (const e of Object.keys(EVENTOS) as Evento[]) {
		const v = valores[e];
		if (!v) continue;
		limpo[e] = { sistema: e === "resumo_dia" ? false : !!v.sistema, email: !!v.email };
	}
	await gravar(ator, { "notificacao.padrao": limpo });
}

/** Grade de horas estimadas: só passos que contam na carga. */
export async function salvarHoras(ator: Ator, celulas: { passo: Passo; tipo: TipoCriativo; horas: number }[]) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const tipos: TipoCriativo[] = ["reels", "post", "carrossel", "stories", "anuncio"];
	const limpo = celulas.map((c) => {
		if (!(c.passo in PASSOS) || !PASSOS[c.passo].contaHoras || !tipos.includes(c.tipo))
			throw new ErroDeRegra("Passo ou formato inválido.");
		const h = Math.round(Number(c.horas) * 4) / 4;
		if (!Number.isFinite(h) || h < 0 || h > 40) throw new ErroDeRegra("Use horas entre 0 e 40 (0,25 = 15 min).");
		return { passo: c.passo, tipo: c.tipo, horas: h };
	});
	if (!limpo.length) return;
	await db.transaction(async (tx) => {
		for (const c of limpo) {
			await tx
				.insert(horasEstimadas)
				.values(c)
				.onConflictDoUpdate({ target: [horasEstimadas.passo, horasEstimadas.tipo], set: { horas: c.horas } });
		}
		await tx.insert(auditoria).values({
			membroId: ator.membroId,
			entidade: "configuracao",
			entidadeId: ator.membroId,
			acao: "horas_estimadas_alteradas",
			dados: { celulas: limpo.length },
		});
	});
}

// ── Listas ─────────────────────────────────────────────────────────────

const limparValor = (v: string) =>
	String(v ?? "")
		.trim()
		.replace(/\s+/g, " ")
		.slice(0, 60);

async function exigirUnico(tipo: TipoLista, valor: string, menosId?: string) {
	const iguais = await db.select({ id: lista.id, valor: lista.valor }).from(lista).where(eq(lista.tipo, tipo));
	const n = valor.toLocaleLowerCase("pt-BR");
	if (iguais.some((x) => x.id !== menosId && x.valor.toLocaleLowerCase("pt-BR") === n))
		throw new ErroDeRegra(`“${valor}” já está na lista.`);
}

export async function adicionarItem(ator: Ator, tipo: TipoLista, valorBruto: string) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	if (!(tipo in TIPOS_DE_LISTA)) throw new ErroDeRegra("Lista inválida.");
	const valor = limparValor(valorBruto);
	if (!valor) throw new ErroDeRegra("Digite o nome do item.");
	await exigirUnico(tipo, valor);
	const [m] = await db
		.select({ m: max(lista.ordem) })
		.from(lista)
		.where(eq(lista.tipo, tipo));
	const [novo] = await db
		.insert(lista)
		.values({ tipo, valor, ordem: (m?.m ?? 0) + 1 })
		.returning({ id: lista.id });
	return novo;
}

export async function renomearItem(ator: Ator, id: string, valorBruto: string) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const valor = limparValor(valorBruto);
	if (!valor) throw new ErroDeRegra("Digite o nome do item.");
	const [x] = await db.select().from(lista).where(eq(lista.id, id));
	if (!x) throw new ErroDeRegra("Item não encontrado.");
	await exigirUnico(x.tipo as TipoLista, valor, id);
	await db.update(lista).set({ valor }).where(eq(lista.id, id));
}

/** Desativar some das escolhas novas; o que já usa o item continua com o nome. */
export async function ativarItem(ator: Ator, id: string, ativo: boolean) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const [x] = await db.select().from(lista).where(eq(lista.id, id));
	if (!x) throw new ErroDeRegra("Item não encontrado.");
	if (!ativo) {
		const ativos = await db
			.select({ id: lista.id })
			.from(lista)
			.where(and(eq(lista.tipo, x.tipo), eq(lista.ativo, true)));
		if (ativos.length <= 1) throw new ErroDeRegra("A lista precisa de pelo menos um item ativo.");
	}
	await db.update(lista).set({ ativo }).where(eq(lista.id, id));
}

export async function reordenarLista(ator: Ator, tipo: TipoLista, ids: string[]) {
	garantir(ator, "configuracoes.editar", SO_DIRECAO);
	const atuais = await db
		.select({ id: lista.id })
		.from(lista)
		.where(and(eq(lista.tipo, tipo), inArray(lista.id, ids)));
	if (atuais.length !== ids.length) throw new ErroDeRegra("Lista desatualizada. Recarregue a página.");
	await db.transaction(async (tx) => {
		for (const [i, id] of ids.entries())
			await tx
				.update(lista)
				.set({ ordem: i + 1 })
				.where(eq(lista.id, id));
	});
}
