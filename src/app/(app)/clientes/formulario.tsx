"use client";

import { ChevronRight, FileText, Paperclip, Pencil, Trash2, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { DialogoArquivo, useExcluirArquivo } from "@/components/arquivos/editar";
import { type Enviado, enviarArquivo, tamanhoLegivel } from "@/components/arquivos/enviar";
import { reduzirImagem } from "@/components/arquivos/imagem";
import { EtiquetaStatus, Iniciais, LogoCliente, TextoSaude } from "@/components/clientes/visual";
import { BotaoLixeira } from "@/components/estados";
import { PastaNoDrive } from "@/components/pasta-drive";
import { Button } from "@/components/ui/button";
import { Campo, Select, Textarea } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatarDocumento, STATUS_CLIENTE, soDigitos, TAMANHOS } from "@/lib/esquemas";
import type { StatusCliente } from "@/lib/fluxo";
import {
	dataComAno,
	dataCurta,
	deIso,
	diasEntre,
	isoDoDia,
	mesesEntre,
	plural,
	quandoPassado,
	somarMeses,
} from "@/lib/formato";
import type { Saude } from "@/lib/saude";
import { DIAS_AVISO_CONTRATO, DICA_STATUS_CLIENTE, ROTULO_STATUS_CLIENTE } from "@/lib/status-cliente";
import { cn } from "@/lib/utils";
import * as acoes from "./acoes";

const NOVO_NICHO = "__novo__";

type Contato = { id?: string; nome: string; cargo: string; email: string; telefone: string; principal: boolean };
type Endereco = {
	cep?: string;
	logradouro?: string;
	numero?: string;
	complemento?: string;
	bairro?: string;
	cidade?: string;
	uf?: string;
};

export type ClienteInicial = {
	id: string;
	nome: string;
	documento: string;
	razaoSocial: string;
	inscricaoMunicipal: string;
	nicho: string;
	tamanho: string;
	endereco: Endereco;
	telefone: string;
	email: string;
	site: string;
	instagram: string;
	linkedin: string;
	responsavelId: string;
	logoUrl: string | null;
	capaUrl: string | null;
	driveUrl?: string | null;
	status: StatusCliente;
	excluidoEm: string | null;
	contatos: Contato[];
	contratos: { id: string; inicio: string; fim: string }[];
	arquivosContrato: { id: string; nome: string; categoria: string; tamanhoBytes: number | null; criadoEm: string }[];
	historico: {
		id: string;
		de: StatusCliente | null;
		para: StatusCliente;
		motivo: string | null;
		em: string;
		por: string;
	}[];
};

type ProjetoResumo = {
	id: string;
	nome: string;
	status: "ativo" | "pausado" | "concluido";
	prazo: string | null;
	total: number;
	entregues: number;
	saude: Saude;
};

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const PONTO: Record<StatusCliente, string> = {
	ativo: "bg-cliente-ativo-ponto",
	inadimplente: "bg-cliente-inadimplente-ponto",
	bloqueado: "bg-cliente-bloqueado-ponto",
	alerta: "bg-cliente-alerta-ponto",
	arquivado: "bg-cliente-arquivado-ponto",
};
const ROTULO_PROJETO = { ativo: "Em andamento", pausado: "Pausado", concluido: "Concluído" } as const;

const mascaraDoc = (v: string) => {
	const d = soDigitos(v).slice(0, 14);
	if (d.length <= 11)
		return d
			.replace(/^(\d{3})(\d)/, "$1.$2")
			.replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
			.replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
	return d
		.replace(/^(\d{2})(\d)/, "$1.$2")
		.replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
		.replace(/\.(\d{3})(\d)/, ".$1/$2")
		.replace(/(\d{4})(\d)/, "$1-$2");
};
const mascaraCep = (v: string) =>
	soDigitos(v)
		.slice(0, 8)
		.replace(/^(\d{5})(\d)/, "$1-$2");
const mascaraTel = (v: string) => {
	const d = soDigitos(v).slice(0, 11);
	if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
	return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
};

function Secao({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-4 rounded-2xl border border-borda bg-cartao p-5 md:p-6">
			<div className="flex items-center justify-between gap-3">
				<h2 className="font-semibold text-base">{titulo}</h2>
				{acao}
			</div>
			{children}
		</section>
	);
}

export function FormularioCliente({
	inicial,
	nichos,
	pessoas,
	ehDirecao,
	podeEditar,
	podeExcluir = false,
	projetos,
	diasAviso = DIAS_AVISO_CONTRATO,
}: {
	inicial: ClienteInicial | null;
	podeExcluir?: boolean;
	nichos: string[];
	pessoas: { id: string; nome: string }[];
	ehDirecao: boolean;
	podeEditar: boolean;
	projetos: ProjetoResumo[];
	diasAviso?: number;
}) {
	const router = useRouter();
	const uid = useId();
	const [salvando, iniciar] = useTransition();
	const [buscando, setBuscando] = useState(false);
	const [nichoNovo, setNichoNovo] = useState(false);
	const [c, setC] = useState(() => ({
		nome: inicial?.nome ?? "",
		documento: formatarDocumento(inicial?.documento),
		razaoSocial: inicial?.razaoSocial ?? "",
		inscricaoMunicipal: inicial?.inscricaoMunicipal ?? "",
		nicho: inicial?.nicho ?? "",
		tamanho: inicial?.tamanho ?? "",
		endereco: { ...inicial?.endereco, cep: mascaraCep(inicial?.endereco.cep ?? "") } as Endereco,
		telefone: mascaraTel(inicial?.telefone ?? ""),
		email: inicial?.email ?? "",
		site: inicial?.site ?? "",
		instagram: inicial?.instagram ?? "",
		linkedin: inicial?.linkedin ?? "",
		responsavelId: inicial?.responsavelId ?? "",
		logoUrl: inicial?.logoUrl ?? null,
		capaUrl: inicial?.capaUrl ?? null,
	}));
	const [contatos, setContatos] = useState<Contato[]>(inicial?.contatos ?? []);
	const [editandoContato, setEditandoContato] = useState<{ indice: number | null; dados: Contato } | null>(null);
	const [status, setStatus] = useState<StatusCliente>(inicial?.status ?? "ativo");
	const [motivoStatus, setMotivoStatus] = useState("");
	const atual = inicial?.contratos[0];
	const [contrato, setContrato] = useState<{ id?: string; inicio: string; fim: string }>({
		id: atual?.id,
		inicio: atual?.inicio ?? "",
		fim: atual?.fim ?? "",
	});
	// Contrato excluído ou restaurado: o cartão passa a mostrar o vigente de novo.
	useEffect(() => {
		setContrato({ id: atual?.id, inicio: atual?.inicio ?? "", fim: atual?.fim ?? "" });
	}, [atual?.id, atual?.inicio, atual?.fim]);
	const [erro, setErro] = useState<string | null>(null);

	const muda = <K extends keyof typeof c>(k: K, v: (typeof c)[K]) => setC((x) => ({ ...x, [k]: v }));
	const mudaEnd = (k: keyof Endereco, v: string) => setC((x) => ({ ...x, endereco: { ...x.endereco, [k]: v } }));
	const somenteLeitura = !podeEditar;
	const titulo = inicial ? inicial.nome : "Novo cliente";

	async function buscarDocumento() {
		const d = soDigitos(c.documento);
		if (d.length !== 14) {
			toast(d.length === 11 ? "Para CPF, preencha os dados à mão." : "Digite o CNPJ completo, com 14 números.");
			return;
		}
		setBuscando(true);
		const r = await acoes.buscarCnpj(d);
		setBuscando(false);
		if (!r.ok) return void toast.error(r.erro);
		const x = r.dados;
		setC((v) => ({
			...v,
			nome: v.nome || x.nomeFantasia || x.razaoSocial,
			razaoSocial: x.razaoSocial,
			tamanho: v.tamanho || x.tamanho,
			telefone: v.telefone || mascaraTel(x.telefone),
			email: v.email || x.email,
			endereco: { ...x.endereco, cep: mascaraCep(x.endereco.cep) },
		}));
		toast("Dados do CNPJ preenchidos");
	}

	async function buscarCep() {
		const d = soDigitos(c.endereco.cep ?? "");
		if (d.length !== 8) return;
		const r = await acoes.buscarCep(d);
		if (!r.ok) return void toast.error(r.erro);
		setC((v) => ({
			...v,
			endereco: {
				...v.endereco,
				logradouro: v.endereco.logradouro || r.dados.logradouro,
				bairro: v.endereco.bairro || r.dados.bairro,
				cidade: r.dados.cidade,
				uf: r.dados.uf,
			},
		}));
	}

	async function trocarImagem(tipo: "logo" | "capa", arquivo: File | undefined) {
		if (!arquivo) return;
		try {
			const url = await reduzirImagem(arquivo, tipo);
			muda(tipo === "logo" ? "logoUrl" : "capaUrl", url);
		} catch (e) {
			toast.error((e as Error).message);
		}
	}

	function salvar(e: React.FormEvent) {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r = await acoes.salvarCliente(inicial?.id ?? null, {
				...c,
				documento: c.documento,
				telefone: soDigitos(c.telefone),
				contatos: contatos.map((x) => ({ ...x, telefone: soDigitos(x.telefone) })),
				status: ehDirecao ? status : undefined,
				motivoStatus: motivoStatus || undefined,
			});
			if (!r.ok) {
				setErro(r.erro);
				return;
			}
			const id = r.dados.id;
			if (ehDirecao && contrato.inicio && contrato.fim) {
				const mudou = !atual || atual.inicio !== contrato.inicio || atual.fim !== contrato.fim || !contrato.id;
				if (mudou) {
					const k = await acoes.salvarContrato(id, { id: contrato.id, inicio: contrato.inicio, fim: contrato.fim });
					if (!k.ok) {
						setErro(k.erro);
						if (!inicial) router.replace(`/clientes/${id}`);
						return;
					}
				}
			}
			toast(inicial ? "Cliente salvo" : "Cliente cadastrado");
			if (inicial) router.refresh();
			else router.replace(`/clientes/${id}`);
		});
	}

	return (
		<form onSubmit={salvar} className="mx-auto flex max-w-[1240px] flex-col gap-5 pb-24 lg:pb-0">
			<div className="flex flex-col gap-1.5 md:px-2">
				<div className="flex items-center justify-between gap-3">
					<nav aria-label="Caminho" className="text-[13px] text-suave">
						<Link href="/clientes" className="font-medium text-destaque">
							Clientes
						</Link>{" "}
						· {inicial ? inicial.nome : "Novo cliente"}
					</nav>
					<span className="flex items-center gap-1">
						{inicial && podeExcluir && !inicial.excluidoEm && (
							<BotaoLixeira
								rotulo={`Excluir ${inicial.nome}`}
								titulo={`Excluir ${inicial.nome}?`}
								descricao={
									projetos.length
										? `O cliente e ${plural(projetos.length, "projeto", "projetos")} dele vão para a lixeira. Dá para restaurar por 30 dias.`
										: "O cliente vai para a lixeira. Dá para restaurar por 30 dias."
								}
								aviso={`${inicial.nome} foi para a lixeira.`}
								excluir={() => acoes.excluirCliente(inicial.id)}
								restaurar={() => acoes.restaurarCliente(inicial.id)}
								depois="/clientes"
							/>
						)}
						<Link href="/clientes" aria-label="Fechar" className="rounded-lg p-1.5 text-suave hover:bg-secondary">
							<X className="size-5" />
						</Link>
					</span>
				</div>
				<h1 className="font-bold text-2xl tracking-tight lg:text-[32px]">{titulo}</h1>
				{inicial && (
					<PastaNoDrive
						nivel="cliente"
						id={inicial.id}
						proprio={inicial.driveUrl ?? null}
						editavel={podeEditar && !inicial.excluidoEm && inicial.status !== "arquivado"}
						className="-ml-0.5"
					/>
				)}
				{!inicial && (
					<p className="text-sm text-texto-3">
						Comece pelo CNPJ ou CPF: preenchemos razão social e endereço automaticamente.
					</p>
				)}
			</div>

			{inicial?.excluidoEm && (
				<div
					role="status"
					className="flex flex-wrap items-center gap-3 rounded-[14px] border border-borda-forte bg-secondary px-4 py-3 text-sm text-texto-2"
				>
					<span className="flex-1">
						<strong className="font-semibold">Cliente na lixeira.</strong> Os projetos dele foram junto. Depois de 30
						dias, tudo é apagado de vez.
					</span>
					{podeExcluir && (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={async () => {
								const r = await acoes.restaurarCliente(inicial.id);
								if (!r.ok) return void toast.error(r.erro);
								toast("Cliente restaurado");
								router.refresh();
							}}
						>
							Restaurar
						</Button>
					)}
				</div>
			)}

			{erro && (
				<p role="alert" className="rounded-xl border border-erro-borda bg-erro-bg px-4 py-3 text-erro text-sm">
					{erro}
				</p>
			)}

			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
				<fieldset disabled={somenteLeitura} className="order-2 flex min-w-0 flex-col gap-5 lg:order-1">
					<Secao titulo="Identificação">
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
								<label htmlFor={`${uid}doc`} className="font-medium text-[13px] text-texto-2">
									CNPJ ou CPF
								</label>
								<div className="flex gap-2">
									<Input
										id={`${uid}doc`}
										inputMode="numeric"
										placeholder="00.000.000/0000-00"
										value={c.documento}
										onChange={(e) => muda("documento", mascaraDoc(e.target.value))}
										onKeyDown={(e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												void buscarDocumento();
											}
										}}
									/>
									<Button
										type="button"
										variant="outline"
										className="h-11"
										onClick={buscarDocumento}
										disabled={buscando}
									>
										{buscando ? "Buscando…" : "Buscar"}
									</Button>
								</div>
							</div>
							<Campo
								rotulo={
									<>
										Cliente <span className="font-normal text-suave">nome que aparece nas pautas</span>
									</>
								}
								htmlFor={`${uid}nome`}
							>
								<Input id={`${uid}nome`} required value={c.nome} onChange={(e) => muda("nome", e.target.value)} />
							</Campo>
							<Campo rotulo="Razão social" htmlFor={`${uid}razao`}>
								<Input
									id={`${uid}razao`}
									placeholder="Preenchida pelo CNPJ"
									value={c.razaoSocial}
									onChange={(e) => muda("razaoSocial", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Inscrição municipal" htmlFor={`${uid}im`}>
								<Input
									id={`${uid}im`}
									placeholder="Opcional"
									value={c.inscricaoMunicipal}
									onChange={(e) => muda("inscricaoMunicipal", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Responsável na agência" htmlFor={`${uid}resp`}>
								<Select
									id={`${uid}resp`}
									value={c.responsavelId}
									onChange={(e) => muda("responsavelId", e.target.value)}
								>
									<option value="">Ninguém ainda</option>
									{pessoas.map((p) => (
										<option key={p.id} value={p.id}>
											{p.nome}
										</option>
									))}
								</Select>
							</Campo>
							<Campo rotulo="Nicho da empresa" htmlFor={`${uid}nicho`}>
								{nichoNovo ? (
									<div className="flex gap-2">
										<Input
											id={`${uid}nicho`}
											value={c.nicho}
											maxLength={60}
											autoFocus
											placeholder="Nome do nicho"
											onChange={(e) => muda("nicho", e.target.value)}
										/>
										<Button
											type="button"
											variant="ghost"
											onClick={() => {
												setNichoNovo(false);
												muda("nicho", "");
											}}
										>
											Cancelar
										</Button>
									</div>
								) : (
									<Select
										id={`${uid}nicho`}
										value={c.nicho}
										onChange={(e) => {
											if (e.target.value === NOVO_NICHO) {
												setNichoNovo(true);
												muda("nicho", "");
											} else muda("nicho", e.target.value);
										}}
									>
										<option value="">Selecione</option>
										{[...new Set([...nichos, ...(c.nicho ? [c.nicho] : [])])].map((n) => (
											<option key={n}>{n}</option>
										))}
										<option value={NOVO_NICHO}>+ Novo nicho…</option>
									</Select>
								)}
								{nichoNovo && (
									<p className="mt-1 text-suave text-xs">Ao salvar, o nicho entra na lista (Configurações → Listas).</p>
								)}
							</Campo>
							<Campo rotulo="Tamanho da empresa" htmlFor={`${uid}tam`}>
								<Select id={`${uid}tam`} value={c.tamanho} onChange={(e) => muda("tamanho", e.target.value)}>
									<option value="">Selecione</option>
									{TAMANHOS.map((t) => (
										<option key={t}>{t}</option>
									))}
								</Select>
							</Campo>
						</div>
					</Secao>

					<Secao titulo="Endereço">
						<div className="grid grid-cols-2 gap-4 md:grid-cols-6">
							<Campo rotulo="CEP" htmlFor={`${uid}cep`} className="col-span-1 md:col-span-2">
								<Input
									id={`${uid}cep`}
									inputMode="numeric"
									placeholder="00000-000"
									value={c.endereco.cep ?? ""}
									onChange={(e) => mudaEnd("cep", mascaraCep(e.target.value))}
									onBlur={buscarCep}
								/>
							</Campo>
							<Campo rotulo="Logradouro" htmlFor={`${uid}log`} className="col-span-2 md:col-span-4">
								<Input
									id={`${uid}log`}
									placeholder="Rua, avenida…"
									value={c.endereco.logradouro ?? ""}
									onChange={(e) => mudaEnd("logradouro", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Número" htmlFor={`${uid}num`} className="md:col-span-2">
								<Input
									id={`${uid}num`}
									placeholder="Nº"
									value={c.endereco.numero ?? ""}
									onChange={(e) => mudaEnd("numero", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Complemento" htmlFor={`${uid}comp`} className="md:col-span-4">
								<Input
									id={`${uid}comp`}
									placeholder="Sala, andar…"
									value={c.endereco.complemento ?? ""}
									onChange={(e) => mudaEnd("complemento", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Bairro" htmlFor={`${uid}bai`} className="col-span-2 md:col-span-2">
								<Input
									id={`${uid}bai`}
									value={c.endereco.bairro ?? ""}
									onChange={(e) => mudaEnd("bairro", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Cidade" htmlFor={`${uid}cid`} className="md:col-span-3">
								<Input
									id={`${uid}cid`}
									value={c.endereco.cidade ?? ""}
									onChange={(e) => mudaEnd("cidade", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Estado" htmlFor={`${uid}uf`} className="md:col-span-1">
								<Select id={`${uid}uf`} value={c.endereco.uf ?? ""} onChange={(e) => mudaEnd("uf", e.target.value)}>
									<option value="">UF</option>
									{UFS.map((u) => (
										<option key={u}>{u}</option>
									))}
								</Select>
							</Campo>
						</div>
					</Secao>

					<Secao titulo="Contato e redes">
						<div className="grid gap-4 sm:grid-cols-2">
							<Campo rotulo="Telefone" htmlFor={`${uid}tel`}>
								<Input
									id={`${uid}tel`}
									type="tel"
									placeholder="(00) 00000-0000"
									value={c.telefone}
									onChange={(e) => muda("telefone", mascaraTel(e.target.value))}
								/>
							</Campo>
							<Campo rotulo="E-mail" htmlFor={`${uid}email`}>
								<Input
									id={`${uid}email`}
									type="email"
									placeholder="contato@empresa.com.br"
									value={c.email}
									onChange={(e) => muda("email", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Site" htmlFor={`${uid}site`}>
								<Input
									id={`${uid}site`}
									placeholder="www.empresa.com.br"
									value={c.site}
									onChange={(e) => muda("site", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="Instagram" htmlFor={`${uid}ig`}>
								<Input
									id={`${uid}ig`}
									placeholder="@perfil"
									value={c.instagram}
									onChange={(e) => muda("instagram", e.target.value)}
								/>
							</Campo>
							<Campo rotulo="LinkedIn" htmlFor={`${uid}li`}>
								<Input
									id={`${uid}li`}
									placeholder="linkedin.com/company/…"
									value={c.linkedin}
									onChange={(e) => muda("linkedin", e.target.value)}
								/>
							</Campo>
						</div>
					</Secao>

					<Secao
						titulo={`Contatos · ${contatos.length}`}
						acao={
							podeEditar && (
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() =>
										setEditandoContato({
											indice: null,
											dados: { nome: "", cargo: "", email: "", telefone: "", principal: contatos.length === 0 },
										})
									}
								>
									<UserPlus className="size-4" />
									Adicionar pessoa
								</Button>
							)
						}
					>
						{contatos.length === 0 ? (
							<p className="text-sm text-suave">Nenhum contato ainda. Adicione quem fala com a agência.</p>
						) : (
							<ul className="flex flex-col gap-2">
								{contatos.map((p, i) => (
									<li
										key={p.id ?? `novo-${i}`}
										className="grid grid-cols-[36px_minmax(0,1fr)_32px] items-center gap-3 rounded-xl border border-[#F0EFEC] px-3 py-2.5 text-sm md:grid-cols-[36px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_32px]"
									>
										<Iniciais nome={p.nome} className="size-9 text-xs" />
										<span className="flex min-w-0 flex-col">
											<span className="truncate font-semibold">
												{p.nome}
												{p.principal && <span className="ml-2 font-normal text-destaque text-xs">principal</span>}
											</span>
											<span className="truncate text-suave text-xs">{p.cargo || "—"}</span>
										</span>
										<span className="hidden truncate text-texto-2 md:block">{p.email || "—"}</span>
										<span className="hidden truncate text-texto-2 md:block">{mascaraTel(p.telefone) || "—"}</span>
										{podeEditar && (
											<button
												type="button"
												aria-label={`Editar contato ${p.nome}`}
												onClick={() => setEditandoContato({ indice: i, dados: { ...p } })}
												className="col-start-3 row-start-1 rounded-lg p-1.5 text-suave hover:bg-secondary md:col-start-5"
											>
												<Pencil className="size-4" />
											</button>
										)}
									</li>
								))}
							</ul>
						)}
					</Secao>

					{inicial && inicial.historico.length > 0 && (
						<Secao titulo="Histórico de status">
							<ol className="flex flex-col gap-2.5 text-sm">
								{inicial.historico.map((h) => (
									<li key={h.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
										<EtiquetaStatus status={h.para} />
										<span className="text-texto-2">
											{h.de ? `de ${ROTULO_STATUS_CLIENTE[h.de]} · ` : "Cadastro · "}
											{h.por} · {quandoPassado(new Date(h.em))}
										</span>
										{h.motivo && <span className="w-full text-suave text-xs">“{h.motivo}”</span>}
									</li>
								))}
							</ol>
						</Secao>
					)}
				</fieldset>

				<aside className="order-1 flex min-w-0 flex-col gap-4 lg:order-2">
					{podeEditar && (
						<div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 flex gap-2 border-borda border-t bg-cartao/95 p-3 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
							<Button type="button" variant="outline" className="flex-1" asChild>
								<Link href="/clientes">Cancelar</Link>
							</Button>
							<Button type="submit" className="flex-1" disabled={salvando}>
								{salvando ? "Salvando…" : "Salvar cliente"}
							</Button>
						</div>
					)}

					<div className="overflow-hidden rounded-2xl border border-borda bg-cartao">
						<div className="relative aspect-[3/1] bg-secondary">
							{c.capaUrl ? (
								// biome-ignore lint/performance/noImgElement: capa vem como data URL redimensionada
								<img src={c.capaUrl} alt="" className="size-full object-cover" />
							) : (
								<span className="flex size-full items-center justify-center text-[13px] text-suave">
									Capa do cliente
								</span>
							)}
						</div>
						<div className="flex flex-col gap-3 p-4">
							<div className="-mt-10 flex items-end gap-3">
								<LogoCliente
									nome={c.nome || "?"}
									logoUrl={c.logoUrl}
									tamanho={64}
									className="border-2 border-cartao bg-cartao"
								/>
								<span className="truncate pb-1 font-semibold">{c.nome || "Novo cliente"}</span>
							</div>
							{podeEditar && (
								<div className="flex flex-wrap gap-2">
									<EnviarImagem
										rotulo="Enviar logotipo"
										aceita="image/png,image/svg+xml,image/webp,image/jpeg"
										enviar={(f) => trocarImagem("logo", f)}
									/>
									<EnviarImagem rotulo="Enviar capa" aceita="image/*" enviar={(f) => trocarImagem("capa", f)} />
								</div>
							)}
							<p className="text-suave text-xs">Logo em PNG ou SVG com fundo transparente · capa em 1500 × 500 px</p>
						</div>
					</div>

					<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
						<h2 className="font-semibold text-base">
							Status {!ehDirecao && <span className="font-normal text-suave text-xs">· só Direção</span>}
						</h2>
						{ehDirecao ? (
							<div role="radiogroup" aria-label="Status do cliente" className="flex flex-wrap gap-2">
								{STATUS_CLIENTE.map((s) => (
									<label
										key={s}
										className={cn(
											"flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 font-semibold text-[13px] has-focus-visible:ring-[3px] has-focus-visible:ring-ring/30",
											status === s ? "border-texto bg-texto text-white" : "border-borda-forte bg-cartao text-texto-2",
										)}
									>
										<input
											type="radio"
											name="status"
											value={s}
											checked={status === s}
											onChange={() => setStatus(s)}
											className="sr-only"
										/>
										<span className={cn("size-2 rounded-full", PONTO[s])} aria-hidden />
										{ROTULO_STATUS_CLIENTE[s]}
									</label>
								))}
							</div>
						) : (
							<EtiquetaStatus status={status} className="self-start" />
						)}
						<p className="text-[13px] text-texto-3 leading-relaxed">{DICA_STATUS_CLIENTE[status]}</p>
						{ehDirecao && inicial && status !== inicial.status && (
							<Campo rotulo="Motivo da mudança (opcional)" htmlFor={`${uid}motivo`}>
								<Textarea
									id={`${uid}motivo`}
									className="min-h-16 text-sm"
									value={motivoStatus}
									onChange={(e) => setMotivoStatus(e.target.value)}
									placeholder="Fica no histórico do cliente"
								/>
							</Campo>
						)}
					</div>

					{ehDirecao && (
						<CartaoContrato
							clienteId={inicial?.id ?? null}
							contrato={contrato}
							mudar={setContrato}
							salvo={atual ?? null}
							arquivos={inicial?.arquivosContrato ?? []}
							diasAviso={diasAviso}
						/>
					)}

					{inicial && (
						<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
							<div className="flex items-center justify-between gap-2">
								<h2 className="font-semibold text-base">Projetos · {projetos.length}</h2>
								{podeEditar && inicial.status !== "arquivado" && (
									<Button type="button" variant="outline" size="sm" asChild>
										<Link href={`/clientes/${inicial.id}/projetos?novo=1`}>+ Novo projeto</Link>
									</Button>
								)}
							</div>
							<Link
								href={`/clientes/${inicial.id}/projetos`}
								className="flex items-center gap-1 font-medium text-[13px] text-destaque"
							>
								Ver todos os projetos
								<ChevronRight className="size-4" />
							</Link>
							{projetos.slice(0, 4).map((p) => (
								<Link
									key={p.id}
									href={`/projetos/${p.id}`}
									className="flex flex-col gap-2 rounded-xl border border-[#F0EFEC] p-3 hover:bg-fundo"
								>
									<span className="flex items-center justify-between gap-2">
										<span className="truncate font-semibold text-sm">{p.nome}</span>
										<TextoSaude saude={p.status === "concluido" ? "concluido" : p.saude} />
									</span>
									<span className="h-1.5 overflow-hidden rounded-full bg-secondary">
										<span
											className="block h-full rounded-full bg-destaque"
											style={{ width: `${p.total ? Math.round((p.entregues / p.total) * 100) : 0}%` }}
										/>
									</span>
									<span className="flex justify-between text-suave text-xs">
										<span>
											{p.entregues} de {plural(p.total, "pauta", "pautas")} · {ROTULO_PROJETO[p.status]}
										</span>
										{p.prazo && <span>Entrega {dataCurta(deIso(p.prazo))}</span>}
									</span>
								</Link>
							))}
						</div>
					)}
				</aside>
			</div>

			<DialogoContato
				estado={editandoContato}
				fechar={() => setEditandoContato(null)}
				salvar={(dados) => {
					setContatos((lista) => {
						let nova = [...lista];
						if (editandoContato?.indice === null || editandoContato?.indice === undefined) nova.push(dados);
						else nova[editandoContato.indice] = dados;
						if (dados.principal) nova = nova.map((x) => (x === dados ? x : { ...x, principal: false }));
						return nova;
					});
					setEditandoContato(null);
				}}
				remover={
					editandoContato?.indice !== null && editandoContato?.indice !== undefined
						? () => {
								const i = editandoContato.indice as number;
								setContatos((l) => l.filter((_, j) => j !== i));
								setEditandoContato(null);
								toast("Contato removido. Salve o cliente para confirmar.");
							}
						: undefined
				}
			/>
		</form>
	);
}

function EnviarImagem({
	rotulo,
	aceita,
	enviar,
}: {
	rotulo: string;
	aceita: string;
	enviar: (f: File | undefined) => void;
}) {
	const ref = useRef<HTMLInputElement>(null);
	return (
		<>
			<Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()}>
				{rotulo}
			</Button>
			<input
				ref={ref}
				type="file"
				accept={aceita}
				className="hidden"
				onChange={(e) => {
					enviar(e.target.files?.[0]);
					e.target.value = "";
				}}
			/>
		</>
	);
}

function DialogoContato({
	estado,
	fechar,
	salvar,
	remover,
}: {
	estado: { indice: number | null; dados: Contato } | null;
	fechar: () => void;
	salvar: (c: Contato) => void;
	remover?: () => void;
}) {
	const uid = useId();
	const [d, setD] = useState<Contato | null>(null);
	const atual = d ?? estado?.dados ?? null;
	const muda = (k: keyof Contato, v: string | boolean) => setD({ ...(atual as Contato), [k]: v });
	return (
		<Dialog
			open={Boolean(estado)}
			onOpenChange={(o) => {
				if (!o) {
					setD(null);
					fechar();
				}
			}}
		>
			<DialogContent>
				<DialogTitle>{estado?.indice === null ? "Adicionar pessoa" : "Editar contato"}</DialogTitle>
				<DialogDescription>Quem fala com a agência por este cliente.</DialogDescription>
				{atual && (
					<div className="grid gap-4 sm:grid-cols-2">
						<Campo rotulo="Nome" htmlFor={`${uid}n`} className="sm:col-span-2">
							<Input id={`${uid}n`} autoFocus value={atual.nome} onChange={(e) => muda("nome", e.target.value)} />
						</Campo>
						<Campo rotulo="Cargo" htmlFor={`${uid}c`}>
							<Input id={`${uid}c`} value={atual.cargo} onChange={(e) => muda("cargo", e.target.value)} />
						</Campo>
						<Campo rotulo="Telefone" htmlFor={`${uid}t`}>
							<Input
								id={`${uid}t`}
								type="tel"
								value={mascaraTel(atual.telefone)}
								onChange={(e) => muda("telefone", e.target.value)}
							/>
						</Campo>
						<Campo rotulo="E-mail" htmlFor={`${uid}e`} className="sm:col-span-2">
							<Input id={`${uid}e`} type="email" value={atual.email} onChange={(e) => muda("email", e.target.value)} />
						</Campo>
						<label className="flex items-center gap-2 text-sm sm:col-span-2">
							<input
								type="checkbox"
								checked={atual.principal}
								onChange={(e) => muda("principal", e.target.checked)}
								className="size-4 accent-[var(--color-destaque)]"
							/>
							Contato principal
						</label>
					</div>
				)}
				<DialogFooter className="sm:justify-between">
					{remover ? (
						<Button type="button" variant="ghost" className="text-erro" onClick={remover}>
							<Trash2 className="size-4" />
							Remover
						</Button>
					) : (
						<span />
					)}
					<Button
						type="button"
						onClick={() => {
							if (!atual || atual.nome.trim().length < 2) return void toast.error("Escreva o nome do contato.");
							salvar({ ...atual, nome: atual.nome.trim() });
							setD(null);
						}}
					>
						{estado?.indice === null ? "Adicionar" : "Salvar contato"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function CartaoContrato({
	clienteId,
	contrato,
	mudar,
	salvo,
	arquivos,
	diasAviso,
}: {
	clienteId: string | null;
	contrato: { id?: string; inicio: string; fim: string };
	mudar: (c: { id?: string; inicio: string; fim: string }) => void;
	salvo: { id: string; inicio: string; fim: string } | null;
	arquivos: ClienteInicial["arquivosContrato"];
	diasAviso: number;
}) {
	const uid = useId();
	const router = useRouter();
	const ref = useRef<HTMLInputElement>(null);
	const [progresso, setProgresso] = useState<number | null>(null);
	const [editando, setEditando] = useState<ClienteInicial["arquivosContrato"][number] | null>(null);
	const excluirArquivo = useExcluirArquivo();
	const hoje = isoDoDia(new Date());
	const validas = contrato.inicio && contrato.fim && contrato.fim > contrato.inicio;
	const faltam = contrato.fim ? diasEntre(hoje, contrato.fim) : null;
	const vencendo = faltam !== null && faltam >= 0 && faltam <= diasAviso;

	function renovar() {
		if (!contrato.inicio || !contrato.fim) return;
		const meses = Math.max(1, mesesEntre(contrato.inicio, contrato.fim));
		const dia = new Date(`${contrato.fim}T12:00:00Z`);
		dia.setUTCDate(dia.getUTCDate() + 1);
		mudar({ id: undefined, inicio: dia.toISOString().slice(0, 10), fim: somarMeses(contrato.fim, meses) });
		toast("Novo período preenchido. Salve o cliente para criar o contrato renovado.");
	}

	async function anexar(arquivo: File | undefined) {
		if (!arquivo || !salvo) return;
		const dados = { nome: arquivo.name, mime: arquivo.type, tamanho: arquivo.size };
		const aditivo = /aditivo/i.test(arquivo.name);
		const p = await acoes.prepararEnvioContrato(salvo.id, aditivo, dados);
		if (!p.ok) return void toast.error(p.erro);
		let e: Enviado;
		try {
			setProgresso(0);
			e = await enviarArquivo(arquivo, p.dados, setProgresso);
		} catch {
			setProgresso(null);
			return void toast.error(`O envio de "${arquivo.name}" falhou. Tente de novo.`);
		}
		const r = await acoes.confirmarEnvioContrato(salvo.id, aditivo, {
			...e,
			nome: arquivo.name,
			mime: arquivo.type,
		});
		setProgresso(null);
		if (!r.ok) return void toast.error(r.erro);
		toast(`"${arquivo.name}" anexado`);
		router.refresh();
	}

	async function abrir(id: string) {
		const r = await acoes.linkDoArquivo(id);
		if (!r.ok) return void toast.error(r.erro);
		window.open(r.dados, "_blank", "noopener");
	}

	return (
		<div className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-5">
			<div className="flex items-center justify-between gap-2">
				<h2 className="font-semibold text-base">Contrato</h2>
				{salvo && (
					<BotaoLixeira
						rotulo="Excluir este contrato"
						titulo="Excluir este contrato?"
						descricao={`O contrato de ${dataComAno(salvo.inicio)} a ${dataComAno(salvo.fim)} e os arquivos dele saem do cadastro. Se houver um contrato anterior, ele volta a valer.`}
						aviso="Contrato excluído."
						excluir={() => acoes.excluirContrato(salvo.id)}
						restaurar={() => acoes.restaurarContrato(salvo.id)}
					/>
				)}
			</div>
			<div className="grid grid-cols-2 gap-3">
				<Campo rotulo="Início" htmlFor={`${uid}i`}>
					<Input
						id={`${uid}i`}
						type="date"
						className="h-[42px] px-3 text-sm"
						value={contrato.inicio}
						onChange={(e) => mudar({ ...contrato, inicio: e.target.value })}
					/>
				</Campo>
				<Campo rotulo="Término" htmlFor={`${uid}f`}>
					<Input
						id={`${uid}f`}
						type="date"
						className="h-[42px] px-3 text-sm"
						value={contrato.fim}
						onChange={(e) => mudar({ ...contrato, fim: e.target.value })}
					/>
				</Campo>
			</div>
			{validas && (
				<div className="flex justify-between text-[13px]">
					<span className="text-suave">Duração</span>
					<span className="font-medium">
						{plural(Math.max(1, mesesEntre(contrato.inicio, contrato.fim)), "mês", "meses")}
						{faltam !== null &&
							(faltam >= 0
								? ` · faltam ${plural(faltam, "dia", "dias")}`
								: ` · encerrado em ${dataComAno(contrato.fim)}`)}
					</span>
				</div>
			)}
			{validas && (vencendo || (faltam !== null && faltam < 0)) && (
				<div
					role="status"
					className="flex items-center gap-3 rounded-xl border border-erro-borda bg-erro-bg px-3.5 py-3 text-[#7F1D1D] text-[13px]"
				>
					<span className="flex-1">
						{faltam !== null && faltam >= 0 ? (
							<>
								<strong className="font-semibold">Vence em {plural(faltam, "dia", "dias")}.</strong> Avisamos a partir
								de 60 dias.
							</>
						) : (
							<strong className="font-semibold">Contrato encerrado.</strong>
						)}
					</span>
					<button
						type="button"
						onClick={renovar}
						className="h-8 rounded-lg border border-[#FCA5A5] bg-cartao px-3 font-semibold text-[#991B1B] text-[13px]"
					>
						Renovar
					</button>
				</div>
			)}
			<div className="flex flex-col gap-2">
				<span className="font-medium text-[13px] text-texto-2">Contratos e aditivos · {arquivos.length}</span>
				{arquivos.map((a) => (
					<div key={a.id} className="flex items-center gap-1 rounded-xl border border-[#F0EFEC] pr-1.5 hover:bg-fundo">
						<button
							type="button"
							onClick={() => abrir(a.id)}
							className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
						>
							<span className="flex size-9 flex-none items-center justify-center rounded-lg bg-erro-bg font-bold text-[10px] text-erro">
								{a.nome.split(".").pop()?.toUpperCase().slice(0, 4) || <FileText className="size-4" />}
							</span>
							<span className="flex min-w-0 flex-1 flex-col">
								<span className="truncate font-medium text-sm">{a.nome}</span>
								<span className="text-suave text-xs">
									{a.categoria === "aditivo" ? "Aditivo" : "Contrato"} · {dataCurta(new Date(a.criadoEm))}
									{a.tamanhoBytes ? ` · ${tamanhoLegivel(a.tamanhoBytes)}` : ""}
								</span>
							</span>
						</button>
						<button
							type="button"
							onClick={() => setEditando(a)}
							aria-label={`Renomear ${a.nome}`}
							title="Renomear"
							className="rounded-lg p-1.5 text-suave hover:bg-destaque-bg hover:text-destaque"
						>
							<Pencil className="size-4" />
						</button>
						<button
							type="button"
							onClick={() => excluirArquivo(a)}
							aria-label={`Excluir ${a.nome}`}
							title="Excluir"
							className="rounded-lg p-1.5 text-suave hover:bg-erro-bg hover:text-erro"
						>
							<Trash2 className="size-4" />
						</button>
					</div>
				))}
				{editando && (
					<DialogoArquivo
						arquivo={{ id: editando.id, nome: editando.nome, origem: "sistema", url: null }}
						fechar={() => setEditando(null)}
					/>
				)}
				{salvo ? (
					<>
						<button
							type="button"
							onClick={() => ref.current?.click()}
							disabled={progresso !== null}
							className="flex h-10 items-center justify-center gap-2 rounded-xl border border-borda-forte border-dashed font-medium text-[13px] text-texto-2 hover:bg-fundo"
						>
							{progresso !== null ? (
								`Enviando… ${progresso}%`
							) : (
								<>
									<Paperclip className="size-4" />
									Anexar contrato · PDF ou DOCX
								</>
							)}
						</button>
						<input
							ref={ref}
							type="file"
							accept=".pdf,.doc,.docx,application/pdf"
							className="hidden"
							onChange={(e) => {
								void anexar(e.target.files?.[0]);
								e.target.value = "";
							}}
						/>
					</>
				) : (
					<p className="text-suave text-xs">
						{clienteId
							? "Preencha as datas e salve para anexar o contrato."
							: "Salve o cliente com as datas para anexar o contrato."}
					</p>
				)}
			</div>
		</div>
	);
}
