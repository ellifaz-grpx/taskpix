import "server-only";
import { and, asc, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import {
	arquivo,
	auditoria,
	cliente,
	clienteContato,
	clienteStatusHistorico,
	contrato,
	lista,
	membro,
	projeto,
} from "@/db/schema";
import { regra } from "@/lib/configuracoes";
import { ErroDeRegra } from "@/lib/erros";
import { Cliente, Contrato, type DadosCliente, type DadosContrato, primeiraMensagem } from "@/lib/esquemas";
import type { Perfil, StatusCliente } from "@/lib/fluxo";
import { diasEntre, isoDoDia } from "@/lib/formato";
import { notificar, pessoasDosPerfis } from "@/lib/notificacoes";
import { garantir, pode } from "@/lib/permissoes";
import { saudesDosProjetos } from "@/lib/projetos";
import { type Saude, saudeDoCliente } from "@/lib/saude";
import { ROTULO_STATUS_CLIENTE } from "@/lib/status-cliente";

export type AtorRegra = { membroId: string; perfil: Perfil };

const ORDEM_STATUS: Record<StatusCliente, number> = {
	bloqueado: 0,
	inadimplente: 1,
	alerta: 2,
	ativo: 3,
	arquivado: 4,
};

/**
 * Só a Direção muda o status do cliente. Toda mudança vai para o histórico.
 * Avisa a Direção e os gestores (evento cliente_status).
 */
export async function mudarStatusCliente(
	ator: AtorRegra,
	clienteId: string,
	para: StatusCliente,
	motivo?: string | null,
) {
	garantir(ator, "cliente.mudar_status", "Só a Direção muda o status do cliente.");
	const r = await db.transaction(async (tx) => {
		const [atual] = await tx
			.select({ status: cliente.status, nome: cliente.nome })
			.from(cliente)
			.where(eq(cliente.id, clienteId))
			.for("update");
		if (!atual) throw new ErroDeRegra("Cliente não encontrado.");
		if (atual.status === para) return { mudou: false, nome: atual.nome };
		await tx
			.update(cliente)
			.set({ status: para, inadimplenteDesde: para === "inadimplente" ? isoDoDia(new Date()) : null })
			.where(eq(cliente.id, clienteId));
		await tx
			.insert(clienteStatusHistorico)
			.values({ clienteId, de: atual.status, para, motivo: motivo || null, por: ator.membroId });
		return { mudou: true, nome: atual.nome };
	});
	// Evento "Cliente mudou de status": Direção e gestores.
	if (r.mudou) {
		await notificar(
			await pessoasDosPerfis(["direcao", "gestor"]),
			{
				evento: "cliente_status",
				titulo: `${r.nome} agora está ${ROTULO_STATUS_CLIENTE[para]}`,
				href: `/clientes/${clienteId}`,
				onde: motivo ? `Motivo: ${motivo}` : "Clientes",
			},
			ator.membroId,
		);
	}
	return { mudou: r.mudou };
}

// ── Cadastro ───────────────────────────────────────────────────────────

function erroDeBanco(e: unknown): never {
	const causa = ((e as { cause?: unknown }).cause ?? e) as { code?: string };
	if (causa.code === "23505") throw new ErroDeRegra("Já existe um cliente com este CNPJ ou CPF.");
	throw e;
}

/** Cria ou edita o cliente com os contatos. Status: só a Direção escolhe (e fica no histórico). */
export async function salvarCliente(ator: AtorRegra, clienteId: string | null, dados: DadosCliente) {
	garantir(ator, "cadastro.criar", "Só Direção e Gestores cadastram clientes.");
	const r = Cliente.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const { contatos, status, motivoStatus, documento, ...campos } = r.data;
	const tipoDocumento = documento ? (documento.length === 14 ? "cnpj" : "cpf") : null;
	if (contatos.filter((c) => c.principal).length > 1) throw new ErroDeRegra("Escolha só um contato principal.");
	const querStatus = status && pode(ator.perfil, "cliente.mudar_status") ? status : undefined;

	const id = await db
		.transaction(async (tx) => {
			// Nicho digitado na hora ("+ Novo nicho…") entra na lista de Configurações.
			if (campos.nicho) {
				const nichoes = await tx
					.select({ valor: lista.valor, ordem: lista.ordem })
					.from(lista)
					.where(eq(lista.tipo, "nicho"));
				const igual = nichoes.find(
					(n) => n.valor.toLocaleLowerCase("pt-BR") === campos.nicho?.toLocaleLowerCase("pt-BR"),
				);
				if (igual) campos.nicho = igual.valor;
				else
					await tx.insert(lista).values({
						tipo: "nicho",
						valor: campos.nicho,
						ordem: Math.max(-1, ...nichoes.map((n) => n.ordem)) + 1,
					});
			}
			let id = clienteId;
			if (id) {
				const [existe] = await tx.select({ id: cliente.id }).from(cliente).where(eq(cliente.id, id));
				if (!existe) throw new ErroDeRegra("Cliente não encontrado.");
				await tx
					.update(cliente)
					.set({ ...campos, documento, tipoDocumento })
					.where(eq(cliente.id, id));
			} else {
				const [novo] = await tx
					.insert(cliente)
					.values({
						...campos,
						documento,
						tipoDocumento,
						status: querStatus ?? "ativo",
						inadimplenteDesde: querStatus === "inadimplente" ? isoDoDia(new Date()) : null,
					})
					.returning({ id: cliente.id });
				id = (novo as { id: string }).id;
				await tx.insert(clienteStatusHistorico).values({
					clienteId: id,
					de: null,
					para: querStatus ?? "ativo",
					motivo: motivoStatus ?? null,
					por: ator.membroId,
				});
			}

			// Contatos: atualiza os que vieram, cria os novos e tira (soft) os que sumiram do formulário.
			const atuais = await tx
				.select({ id: clienteContato.id })
				.from(clienteContato)
				.where(and(eq(clienteContato.clienteId, id), isNull(clienteContato.excluidoEm)));
			const mantidos = new Set(contatos.flatMap((c) => (c.id ? [c.id] : [])));
			const sairam = atuais.filter((a) => !mantidos.has(a.id)).map((a) => a.id);
			if (sairam.length)
				await tx
					.update(clienteContato)
					.set({ excluidoEm: new Date(), excluidoPor: ator.membroId })
					.where(and(eq(clienteContato.clienteId, id), inArray(clienteContato.id, sairam)));
			const principalPadrao = contatos.length > 0 && !contatos.some((c) => c.principal);
			for (const [i, c] of contatos.entries()) {
				const { id: cid, ...resto } = { ...c, principal: c.principal || (principalPadrao && i === 0) };
				if (cid && atuais.some((a) => a.id === cid)) {
					await tx
						.update(clienteContato)
						.set(resto)
						.where(and(eq(clienteContato.id, cid), eq(clienteContato.clienteId, id)));
				} else {
					await tx.insert(clienteContato).values({ ...resto, clienteId: id });
				}
			}
			return id;
		})
		.catch(erroDeBanco);

	if (clienteId && querStatus) await mudarStatusCliente(ator, id, querStatus, motivoStatus);
	return { id };
}

// ── Contratos (só Direção) ─────────────────────────────────────────────

export async function salvarContrato(ator: AtorRegra, clienteId: string, dados: DadosContrato) {
	garantir(ator, "contrato.ver_editar", "Só a Direção vê e edita contratos.");
	const r = Contrato.safeParse(dados);
	if (!r.success) throw new ErroDeRegra(primeiraMensagem(r.error));
	const { id, valorMensal, ...v } = r.data;
	const valores = { ...v, valorMensal: valorMensal === null ? null : String(valorMensal) };
	if (id) {
		const [c] = await db
			.update(contrato)
			.set(valores)
			.where(and(eq(contrato.id, id), eq(contrato.clienteId, clienteId), isNull(contrato.excluidoEm)))
			.returning({ id: contrato.id });
		if (!c) throw new ErroDeRegra("Contrato não encontrado.");
		return c;
	}
	const [existe] = await db.select({ id: cliente.id }).from(cliente).where(eq(cliente.id, clienteId));
	if (!existe) throw new ErroDeRegra("Cliente não encontrado.");
	const [c] = await db
		.insert(contrato)
		.values({ ...valores, clienteId })
		.returning({ id: contrato.id });
	const novo = c as { id: string };
	await db.insert(auditoria).values({
		membroId: ator.membroId,
		entidade: "contrato",
		entidadeId: novo.id,
		acao: "criar",
		dados: { clienteId, ...v },
	});
	return novo;
}

/** Contrato cadastrado por engano: sai da tela (e do aviso de vencimento) sem apagar de verdade. */
export async function excluirContrato(ator: AtorRegra, contratoId: string, excluir = true) {
	garantir(ator, "contrato.ver_editar", "Só a Direção vê e edita contratos.");
	const [c] = await db
		.update(contrato)
		.set({ excluidoEm: excluir ? new Date() : null, excluidoPor: excluir ? ator.membroId : null })
		.where(eq(contrato.id, contratoId))
		.returning({ id: contrato.id, clienteId: contrato.clienteId });
	if (!c) throw new ErroDeRegra("Contrato não encontrado.");
	await db.insert(auditoria).values({
		membroId: ator.membroId,
		entidade: "contrato",
		entidadeId: c.id,
		acao: excluir ? "excluir" : "restaurar",
		dados: { clienteId: c.clienteId },
	});
	return c;
}

// ── Lixeira ────────────────────────────────────────────────────────────

/** Manda o cliente e os projetos dele para a lixeira (30 dias). Os projetos levam o mesmo horário, para voltarem juntos. */
export async function excluirCliente(ator: AtorRegra, clienteId: string) {
	garantir(ator, "cliente.excluir", "Só a Direção exclui clientes.");
	const agora = new Date();
	await db.transaction(async (tx) => {
		const [c] = await tx
			.update(cliente)
			.set({ excluidoEm: agora, excluidoPor: ator.membroId })
			.where(and(eq(cliente.id, clienteId), isNull(cliente.excluidoEm)))
			.returning({ id: cliente.id });
		if (!c) throw new ErroDeRegra("Cliente não encontrado ou já está na lixeira.");
		await tx
			.update(projeto)
			.set({ excluidoEm: agora, excluidoPor: ator.membroId })
			.where(and(eq(projeto.clienteId, clienteId), isNull(projeto.excluidoEm)));
		await tx
			.insert(auditoria)
			.values({ membroId: ator.membroId, entidade: "cliente", entidadeId: clienteId, acao: "excluir" });
	});
}

/** Tira da lixeira o cliente e os projetos que foram junto com ele. */
export async function restaurarCliente(ator: AtorRegra, clienteId: string) {
	garantir(ator, "cliente.excluir", "Só a Direção restaura clientes.");
	await db.transaction(async (tx) => {
		const [c] = await tx
			.select({ excluidoEm: cliente.excluidoEm })
			.from(cliente)
			.where(eq(cliente.id, clienteId))
			.for("update");
		if (!c?.excluidoEm) throw new ErroDeRegra("Este cliente não está na lixeira.");
		await tx
			.update(projeto)
			.set({ excluidoEm: null, excluidoPor: null })
			.where(and(eq(projeto.clienteId, clienteId), eq(projeto.excluidoEm, c.excluidoEm)));
		await tx.update(cliente).set({ excluidoEm: null, excluidoPor: null }).where(eq(cliente.id, clienteId));
		await tx
			.insert(auditoria)
			.values({ membroId: ator.membroId, entidade: "cliente", entidadeId: clienteId, acao: "restaurar" });
	});
}

// ── Leitura ────────────────────────────────────────────────────────────

export type LinhaCliente = {
	id: string;
	nome: string;
	nicho: string | null;
	tamanho: string | null;
	logoUrl: string | null;
	status: StatusCliente;
	projetosAtivos: number;
	saude: Saude | null;
	/** Só para a Direção (contratos). */
	contratoFim: string | null;
	diasParaVencer: number | null;
	vencendo: boolean;
	responsavel: string | null;
	contato: { nome: string; cargo: string | null } | null;
	busca: string;
	/** Na lixeira desde (ISO). */
	excluidoEm: string | null;
};

/** Contrato vigente = o de término mais distante. */
async function contratosAtuais(clienteIds?: string[]) {
	const linhas = await db
		.select({ clienteId: contrato.clienteId, id: contrato.id, inicio: contrato.inicio, fim: contrato.fim })
		.from(contrato)
		.where(and(isNull(contrato.excluidoEm), clienteIds ? inArray(contrato.clienteId, clienteIds) : undefined))
		.orderBy(desc(contrato.fim));
	const m = new Map<string, (typeof linhas)[number]>();
	for (const l of linhas) if (!m.has(l.clienteId)) m.set(l.clienteId, l);
	return m;
}

export async function listarClientes(ator: AtorRegra): Promise<LinhaCliente[]> {
	const veContratos = pode(ator.perfil, "contrato.ver_editar");
	const hoje = isoDoDia(new Date());
	const [clientes, contatos, projetos, contratos] = await Promise.all([
		db
			.select({
				id: cliente.id,
				nome: cliente.nome,
				nicho: cliente.nicho,
				tamanho: cliente.tamanho,
				logoUrl: cliente.logoUrl,
				status: cliente.status,
				documento: cliente.documento,
				razaoSocial: cliente.razaoSocial,
				excluidoEm: cliente.excluidoEm,
				responsavel: membro.nome,
				apelido: membro.apelido,
			})
			.from(cliente)
			.leftJoin(membro, eq(membro.id, cliente.responsavelId)),
		db
			.select({ clienteId: clienteContato.clienteId, nome: clienteContato.nome, cargo: clienteContato.cargo })
			.from(clienteContato)
			.where(isNull(clienteContato.excluidoEm))
			.orderBy(desc(clienteContato.principal), asc(clienteContato.nome)),
		db
			.select({ id: projeto.id, clienteId: projeto.clienteId, prazo: projeto.prazo })
			.from(projeto)
			.where(and(isNull(projeto.excluidoEm), ne(projeto.status, "concluido"))),
		veContratos ? contratosAtuais() : Promise.resolve(new Map<string, { fim: string }>()),
	]);
	const [saudes, diasAviso] = await Promise.all([saudesDosProjetos(projetos), regra("aviso.contrato_dias")]);

	return clientes
		.map((c): LinhaCliente => {
			const meus = projetos.filter((p) => p.clienteId === c.id);
			const ct = contatos.filter((x) => x.clienteId === c.id);
			const k = contratos.get(c.id);
			const dias = k ? diasEntre(hoje, k.fim) : null;
			const arquivado = c.status === "arquivado";
			return {
				id: c.id,
				nome: c.nome,
				nicho: c.nicho,
				tamanho: c.tamanho,
				logoUrl: c.logoUrl,
				status: c.status,
				projetosAtivos: arquivado ? 0 : meus.length,
				saude: arquivado
					? null
					: saudeDoCliente(
							meus.flatMap((p) => {
								const s = saudes.get(p.id);
								return s ? [s.saude] : [];
							}),
						),
				contratoFim: k?.fim ?? null,
				diasParaVencer: dias,
				vencendo: !arquivado && !c.excluidoEm && dias !== null && dias >= 0 && dias <= diasAviso,
				responsavel: c.apelido || c.responsavel,
				contato: ct[0] ? { nome: ct[0].nome, cargo: ct[0].cargo } : null,
				busca: [c.nome, c.razaoSocial, c.documento, ...ct.map((x) => x.nome)].filter(Boolean).join(" ").toLowerCase(),
				excluidoEm: c.excluidoEm?.toISOString() ?? null,
			};
		})
		.sort((a, b) => ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status] || a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function nichos() {
	const l = await db
		.select({ valor: lista.valor })
		.from(lista)
		.where(and(eq(lista.tipo, "nicho"), eq(lista.ativo, true)))
		.orderBy(asc(lista.ordem), asc(lista.valor));
	return l.map((x) => x.valor);
}

export async function pessoasAtivas() {
	return db
		.select({ id: membro.id, nome: membro.nome, apelido: membro.apelido, perfil: membro.perfil, areas: membro.areas })
		.from(membro)
		.where(eq(membro.ativo, true))
		.orderBy(asc(membro.nome));
}

/** Clientes que podem receber projeto novo (sem arquivados). */
export async function clientesParaSelecao() {
	return db
		.select({ id: cliente.id, nome: cliente.nome, status: cliente.status })
		.from(cliente)
		.where(and(ne(cliente.status, "arquivado"), isNull(cliente.excluidoEm)))
		.orderBy(asc(cliente.nome));
}

export async function clienteCompleto(ator: AtorRegra, id: string) {
	const [c] = await db.select().from(cliente).where(eq(cliente.id, id));
	if (!c) return null;
	const veContratos = pode(ator.perfil, "contrato.ver_editar");
	const [contatos, historico, contratos, arquivosContrato] = await Promise.all([
		db
			.select()
			.from(clienteContato)
			.where(and(eq(clienteContato.clienteId, id), isNull(clienteContato.excluidoEm)))
			.orderBy(desc(clienteContato.principal), asc(clienteContato.nome)),
		db
			.select({
				id: clienteStatusHistorico.id,
				de: clienteStatusHistorico.de,
				para: clienteStatusHistorico.para,
				motivo: clienteStatusHistorico.motivo,
				em: clienteStatusHistorico.em,
				por: membro.nome,
			})
			.from(clienteStatusHistorico)
			.innerJoin(membro, eq(membro.id, clienteStatusHistorico.por))
			.where(eq(clienteStatusHistorico.clienteId, id))
			.orderBy(desc(clienteStatusHistorico.em)),
		veContratos
			? db
					.select()
					.from(contrato)
					.where(and(eq(contrato.clienteId, id), isNull(contrato.excluidoEm)))
					.orderBy(desc(contrato.fim))
			: Promise.resolve([]),
		veContratos
			? db
					.select({
						id: arquivo.id,
						nome: arquivo.nome,
						categoria: arquivo.categoria,
						tamanhoBytes: arquivo.tamanhoBytes,
						contratoId: arquivo.contratoId,
						criadoEm: arquivo.criadoEm,
					})
					.from(arquivo)
					.innerJoin(contrato, eq(contrato.id, arquivo.contratoId))
					.where(and(eq(contrato.clienteId, id), isNull(contrato.excluidoEm), isNull(arquivo.excluidoEm)))
					.orderBy(desc(arquivo.criadoEm))
			: Promise.resolve([]),
	]);
	return {
		cliente: veContratos ? c : { ...c, valorEmAberto: null },
		contatos,
		historico,
		contratos,
		arquivosContrato,
		veContratos,
	};
}
