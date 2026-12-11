"use client";

import { ExternalLink, Lock, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { SemPermissao } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { Campo, Textarea } from "@/components/ui/campos";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import * as acoes from "../acoes";

type Acesso = {
	id: string;
	servico: string;
	login: string | null;
	url: string | null;
	nota: string | null;
	temSenha: boolean;
};

export function AbaSenhas({
	projetoId,
	acessos,
	podeVer,
	podeEditar,
}: {
	projetoId: string;
	acessos: Acesso[];
	podeVer: boolean;
	podeEditar: boolean;
}) {
	const router = useRouter();
	const [reveladas, setReveladas] = useState<Record<string, string>>({});
	const [editando, setEditando] = useState<Acesso | "novo" | null>(null);

	if (!podeVer) {
		return (
			<SemPermissao
				titulo="Senhas visíveis só para a equipe do projeto"
				descricao="Peça para um gestor adicionar você à equipe deste projeto."
			/>
		);
	}

	async function revelar(a: Acesso) {
		if (reveladas[a.id]) {
			setReveladas(({ [a.id]: _, ...resto }) => resto);
			return;
		}
		const r = await acoes.revelarSenha(a.id);
		if (!r.ok) return void toast.error(r.erro);
		setReveladas((x) => ({ ...x, [a.id]: r.dados }));
	}

	async function copiar(a: Acesso) {
		let senha = reveladas[a.id];
		if (!senha) {
			const r = await acoes.revelarSenha(a.id);
			if (!r.ok) return void toast.error(r.erro);
			senha = r.dados;
		}
		await navigator.clipboard.writeText(senha);
		toast("Senha copiada");
	}

	async function excluir(a: Acesso) {
		const r = await acoes.excluirAcesso(projetoId, a.id);
		if (!r.ok) return void toast.error(r.erro);
		toast(`Acesso "${a.servico}" removido`);
		router.refresh();
	}

	return (
		<section className="flex flex-col gap-3 rounded-2xl border border-borda bg-cartao p-4 md:p-5">
			<p className="flex items-center gap-2 text-[13px] text-texto-3">
				<Lock className="size-4 flex-none" aria-hidden />
				Visível só para a equipe do projeto. Cada vez que alguém revela uma senha, fica registrado no histórico.
			</p>
			{acessos.length === 0 && <p className="py-6 text-center text-sm text-suave">Nenhum acesso guardado ainda.</p>}
			<ul className="flex flex-col gap-2">
				{acessos.map((a) => (
					<li
						key={a.id}
						className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-[#F0EFEC] px-3 py-3 text-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_160px_auto]"
					>
						<span className="flex min-w-0 flex-col">
							<span className="flex items-center gap-1.5 truncate font-semibold">
								{a.servico}
								{a.url && (
									<a
										href={a.url}
										target="_blank"
										rel="noopener noreferrer"
										aria-label={`Abrir ${a.servico}`}
										className="text-suave"
									>
										<ExternalLink className="size-3.5" />
									</a>
								)}
							</span>
							{a.nota && <span className="truncate text-suave text-xs">{a.nota}</span>}
						</span>
						<span className="col-start-1 truncate text-texto-2 md:col-start-auto">{a.login || "—"}</span>
						<span className="col-start-1 font-mono text-sm md:col-start-auto" data-senha={a.id}>
							{a.temSenha ? (reveladas[a.id] ?? "••••••••") : <span className="font-sans text-suave">sem senha</span>}
						</span>
						<span className="col-start-2 row-span-3 row-start-1 flex flex-col items-end gap-1 md:col-start-auto md:row-span-1 md:row-start-auto md:flex-row md:items-center">
							{a.temSenha && (
								<>
									<Button size="sm" variant="outline" onClick={() => revelar(a)}>
										{reveladas[a.id] ? "Esconder" : "Revelar"}
									</Button>
									<Button size="sm" variant="outline" onClick={() => copiar(a)}>
										Copiar
									</Button>
								</>
							)}
							{podeEditar && (
								<span className="flex">
									<button
										type="button"
										aria-label={`Editar ${a.servico}`}
										onClick={() => setEditando(a)}
										className="rounded-lg p-2 text-suave hover:bg-secondary"
									>
										<Pencil className="size-4" />
									</button>
									<button
										type="button"
										aria-label={`Remover ${a.servico}`}
										onClick={() => excluir(a)}
										className="rounded-lg p-2 text-suave hover:bg-erro-bg hover:text-erro"
									>
										<Trash2 className="size-4" />
									</button>
								</span>
							)}
						</span>
					</li>
				))}
			</ul>
			{podeEditar && (
				<Button variant="outline" className="self-start" onClick={() => setEditando("novo")}>
					+ Novo acesso
				</Button>
			)}
			{editando && (
				<DialogoAcesso
					projetoId={projetoId}
					acesso={editando === "novo" ? null : editando}
					fechar={() => setEditando(null)}
				/>
			)}
		</section>
	);
}

function DialogoAcesso({
	projetoId,
	acesso,
	fechar,
}: {
	projetoId: string;
	acesso: Acesso | null;
	fechar: () => void;
}) {
	const uid = useId();
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [d, setD] = useState({
		servico: acesso?.servico ?? "",
		login: acesso?.login ?? "",
		senha: "",
		url: acesso?.url ?? "",
		nota: acesso?.nota ?? "",
	});
	const muda = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
	return (
		<Dialog open onOpenChange={(o) => !o && fechar()}>
			<DialogContent>
				<form
					className="flex flex-col gap-4"
					onSubmit={(e) => {
						e.preventDefault();
						iniciar(async () => {
							const r = await acoes.salvarAcesso(projetoId, { ...d, id: acesso?.id });
							if (!r.ok) return void toast.error(r.erro);
							toast(acesso ? "Acesso salvo" : "Acesso guardado");
							fechar();
							router.refresh();
						});
					}}
				>
					<DialogTitle>{acesso ? "Editar acesso" : "Novo acesso"}</DialogTitle>
					<DialogDescription>A senha fica criptografada e escondida na tela.</DialogDescription>
					<div className="grid gap-4 sm:grid-cols-2">
						<Campo rotulo="Serviço" htmlFor={`${uid}s`} className="sm:col-span-2">
							<Input
								id={`${uid}s`}
								required
								autoFocus
								placeholder="Ex.: Instagram"
								value={d.servico}
								onChange={(e) => muda("servico", e.target.value)}
							/>
						</Campo>
						<Campo rotulo="Usuário ou e-mail" htmlFor={`${uid}l`}>
							<Input
								id={`${uid}l`}
								autoComplete="off"
								value={d.login}
								onChange={(e) => muda("login", e.target.value)}
							/>
						</Campo>
						<Campo
							rotulo="Senha"
							htmlFor={`${uid}p`}
							dica={acesso?.temSenha ? "Deixe vazio para manter a atual." : undefined}
						>
							<Input
								id={`${uid}p`}
								type="password"
								autoComplete="new-password"
								value={d.senha}
								onChange={(e) => muda("senha", e.target.value)}
							/>
						</Campo>
						<Campo rotulo="Endereço" htmlFor={`${uid}u`} className="sm:col-span-2">
							<Input
								id={`${uid}u`}
								placeholder="https://"
								value={d.url}
								onChange={(e) => muda("url", e.target.value)}
							/>
						</Campo>
						<Campo rotulo="Observação" htmlFor={`${uid}n`} className="sm:col-span-2">
							<Textarea
								id={`${uid}n`}
								className="min-h-16"
								value={d.nota}
								onChange={(e) => muda("nota", e.target.value)}
							/>
						</Campo>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={fechar}>
							Cancelar
						</Button>
						<Button type="submit" disabled={salvando}>
							{salvando ? "Salvando…" : "Salvar acesso"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
