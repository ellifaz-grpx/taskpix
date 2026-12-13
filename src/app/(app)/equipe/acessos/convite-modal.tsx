"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Area, Perfil } from "@/lib/fluxo";
import { ROTULO_AREA } from "@/lib/formato";
import { ROTULO_PERFIL } from "@/lib/permissoes";
import { convidar } from "./acoes";
import { campoSelect, EscolherAreas, EscolherPerfil, textoDaBandeja } from "./campos";

/** Convidar pessoa (design/Convite.dc.html). */
export function ConviteModal({
	aberto,
	fechar,
	projetos,
	horasPadrao = 40,
}: {
	aberto: boolean;
	fechar: () => void;
	projetos: { id: string; rotulo: string }[];
	horasPadrao?: number;
}) {
	const [nome, setNome] = useState("");
	const [email, setEmail] = useState("");
	const [perfil, setPerfil] = useState<Perfil>("colaborador");
	const [areas, setAreas] = useState<Area[]>([]);
	const [horas, setHoras] = useState(horasPadrao);
	const [projeto, setProjeto] = useState("");
	const [erro, setErro] = useState<string | null>(null);
	const [enviado, setEnviado] = useState<{ nome: string; email: string; link: string } | null>(null);
	const [enviando, iniciar] = useTransition();

	const limpar = () => {
		setNome("");
		setEmail("");
		setPerfil("colaborador");
		setAreas([]);
		setHoras(40);
		setProjeto("");
		setErro(null);
		setEnviado(null);
	};

	const primeiroNome = nome.trim().split(/\s+/)[0] || "A pessoa";
	const resumo = `${primeiroNome} entra como ${ROTULO_PERFIL[perfil]}${
		areas.length ? ` em ${areas.map((a) => ROTULO_AREA[a]).join(" e ")}` : ""
	}, com ${horas}h por semana. ${textoDaBandeja(areas)}`;

	const enviar = (e: React.FormEvent) => {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r = await convidar({ nome, email, perfil, areas, horasSemana: horas, projetoInicialId: projeto });
			if (r.ok) setEnviado({ nome: nome.trim(), email: email.trim().toLowerCase(), link: r.dados.link });
			else setErro(r.erro);
		});
	};

	return (
		<Dialog
			open={aberto}
			onOpenChange={(o) => {
				if (!o) {
					fechar();
					limpar();
				}
			}}
		>
			<DialogContent className="max-w-xl">
				{enviado ? (
					<div className="flex flex-col items-center gap-3 py-2 text-center">
						<span className="flex size-12 items-center justify-center rounded-full bg-destaque-bg text-destaque">
							<Check className="size-6" strokeWidth={2.4} />
						</span>
						<DialogTitle className="pr-0">Convite enviado</DialogTitle>
						<DialogDescription>
							{enviado.nome} recebeu um e-mail em <strong className="text-texto">{enviado.email}</strong>. O link vale
							por <strong className="text-texto">7 dias</strong>. Até aceitar, aparece como "Convite enviado" na equipe.
						</DialogDescription>
						<div className="mt-2 flex flex-wrap justify-center gap-2">
							<Button
								variant="outline"
								onClick={async () => {
									await navigator.clipboard.writeText(enviado.link);
									toast("Link copiado");
								}}
							>
								Copiar link do convite
							</Button>
							<Button asChild>
								<Link
									href="/equipe/acessos"
									onClick={() => {
										fechar();
										limpar();
									}}
								>
									Ver acessos da equipe
								</Link>
							</Button>
						</div>
						<Button variant="link" onClick={limpar}>
							Convidar outra pessoa
						</Button>
					</div>
				) : (
					<form onSubmit={enviar} className="flex flex-col gap-5">
						<div className="flex flex-col gap-1">
							<DialogTitle>Convidar pessoa</DialogTitle>
							<DialogDescription>Ela recebe um link por e-mail para criar a senha e entrar.</DialogDescription>
						</div>
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="convite-nome">Nome</Label>
								<Input id="convite-nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
							</div>
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="convite-email">E-mail</Label>
								<Input
									id="convite-email"
									type="email"
									value={email}
									onChange={(e) => setEmail(e.target.value)}
									required
								/>
							</div>
						</div>
						<EscolherPerfil valor={perfil} mudar={setPerfil} />
						<EscolherAreas valor={areas} mudar={setAreas} />
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="convite-horas">Horas por semana</Label>
								<Input
									id="convite-horas"
									type="number"
									min={1}
									max={60}
									value={horas}
									onChange={(e) => setHoras(Number(e.target.value))}
								/>
							</div>
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="convite-projeto">
									Projetos para começar <span className="font-normal text-suave">opcional</span>
								</Label>
								<select
									id="convite-projeto"
									className={campoSelect}
									value={projeto}
									onChange={(e) => setProjeto(e.target.value)}
								>
									<option value="">Nenhum por enquanto</option>
									{projetos.map((p) => (
										<option key={p.id} value={p.id}>
											{p.rotulo}
										</option>
									))}
								</select>
							</div>
						</div>
						<p className="rounded-xl bg-fundo px-4 py-3 text-sm text-texto-3 leading-relaxed">{resumo}</p>
						{erro && (
							<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
								{erro}
							</p>
						)}
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									fechar();
									limpar();
								}}
							>
								Cancelar
							</Button>
							<Button type="submit" disabled={enviando}>
								{enviando ? "Enviando…" : "Enviar convite"}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
