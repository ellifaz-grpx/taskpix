"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Perfil } from "@/lib/fluxo";
import { diaEMes } from "@/lib/formato";
import { ROTULO_PERFIL } from "@/lib/permissoes";
import { cn } from "@/lib/utils";
import { Moldura } from "../../moldura";
import { concluirPrimeiroAcesso } from "./acoes";

/** Reduz a foto no navegador para 256 px (JPEG), para guardar junto do perfil sem storage externo. */
async function reduzirFoto(arquivo: File): Promise<string> {
	const img = await createImageBitmap(arquivo);
	const lado = 256;
	const escala = Math.max(lado / img.width, lado / img.height);
	const canvas = document.createElement("canvas");
	canvas.width = lado;
	canvas.height = lado;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Sem canvas");
	const w = img.width * escala;
	const h = img.height * escala;
	ctx.drawImage(img, (lado - w) / 2, (lado - h) / 2, w, h);
	return canvas.toDataURL("image/jpeg", 0.85);
}

export function PrimeiroAcesso(p: {
	token: string;
	nome: string;
	email: string;
	perfil: Perfil;
	areas: string[];
	quemConvidou: string;
	expiraEm: Date;
}) {
	const router = useRouter();
	const [passo, setPasso] = useState<1 | 2>(1);
	const [senha, setSenha] = useState("");
	const [repetir, setRepetir] = useState("");
	const [apelido, setApelido] = useState(p.nome.split(" ")[0]);
	const [whatsapp, setWhatsapp] = useState("");
	const [foto, setFoto] = useState<string | undefined>();
	const [erro, setErro] = useState<string | null>(null);
	const [enviando, iniciar] = useTransition();
	const arquivo = useRef<HTMLInputElement>(null);

	const temOito = senha.length >= 8;
	const letraENumero = /[A-Za-zÀ-ÿ]/.test(senha) && /[0-9]/.test(senha);
	const primeiro = p.nome.split(" ")[0];

	const continuar = (e: React.FormEvent) => {
		e.preventDefault();
		if (!temOito || !letraENumero) return setErro("A senha precisa de pelo menos 8 caracteres, com letra e número.");
		if (senha !== repetir) return setErro("As senhas não são iguais.");
		setErro(null);
		setPasso(2);
	};

	const entrar = (e: React.FormEvent) => {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r = await concluirPrimeiroAcesso({ token: p.token, senha, apelido, whatsapp, fotoUrl: foto });
			if (r.erro) {
				setErro(r.erro);
				return;
			}
			router.replace("/");
			router.refresh();
		});
	};

	return (
		<Moldura
			topo={<p className="font-semibold text-[13px] text-destaque">Passo {passo} de 2</p>}
			titulo={passo === 1 ? `Bem-vindo, ${primeiro}` : "Quase lá"}
			sub={
				passo === 1
					? "Crie sua senha para entrar no sistema da Girapix."
					: "Coloque uma foto para a equipe te reconhecer nas pautas."
			}
		>
			<div className="-mt-3 grid grid-cols-2 gap-1.5" aria-hidden>
				<span className="h-1 rounded-full bg-destaque" />
				<span className={cn("h-1 rounded-full", passo === 2 ? "bg-destaque" : "bg-borda-forte")} />
			</div>

			{passo === 1 ? (
				<form onSubmit={continuar} className="flex flex-col gap-4">
					<div className="flex items-center gap-3 rounded-xl border border-borda bg-cartao p-3 text-sm text-texto-2">
						<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-destaque-claro font-bold text-destaque-escuro text-xs">
							{p.quemConvidou[0]}
						</span>
						<span>
							<strong className="text-texto">{p.quemConvidou}</strong> convidou você como{" "}
							<strong className="text-texto">{ROTULO_PERFIL[p.perfil]}</strong>
							{p.areas.length > 0 && (
								<>
									{" "}
									na área de <strong className="text-texto">{p.areas.join(" e ")}</strong>
								</>
							)}
							.
						</span>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="email">E-mail</Label>
						<Input id="email" type="email" value={p.email} readOnly autoComplete="username" className="bg-fundo" />
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="senha">Crie uma senha</Label>
						<Input
							id="senha"
							type="password"
							autoComplete="new-password"
							placeholder="Pelo menos 8 caracteres"
							value={senha}
							onChange={(e) => setSenha(e.target.value)}
							required
						/>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="repetir">Repita a senha</Label>
						<Input
							id="repetir"
							type="password"
							autoComplete="new-password"
							value={repetir}
							onChange={(e) => setRepetir(e.target.value)}
							required
						/>
					</div>
					<ul className="flex flex-col gap-1.5 text-[13px]">
						<Regra ok={temOito}>Pelo menos 8 caracteres</Regra>
						<Regra ok={letraENumero}>Uma letra e um número</Regra>
					</ul>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					<Button type="submit" size="lg">
						Continuar
					</Button>
				</form>
			) : (
				<form onSubmit={entrar} className="flex flex-col gap-4">
					<div className="flex items-center gap-4">
						{foto ? (
							// biome-ignore lint/performance/noImgElement: data URL local, sem otimização do Next
							<img src={foto} alt="Sua foto" className="size-20 rounded-full object-cover" />
						) : (
							<span className="flex size-20 items-center justify-center rounded-full border border-borda-forte border-dashed bg-cartao text-suave text-xs">
								Sua foto
							</span>
						)}
						<div className="flex flex-col items-start gap-1.5">
							<Button type="button" variant="outline" size="sm" onClick={() => arquivo.current?.click()}>
								Enviar foto
							</Button>
							<span className="text-suave text-xs">Aparece nas pautas, nos comentários e na equipe</span>
							<input
								ref={arquivo}
								type="file"
								accept="image/*"
								className="hidden"
								onChange={async (e) => {
									const f = e.target.files?.[0];
									if (!f) return;
									try {
										setFoto(await reduzirFoto(f));
									} catch {
										setErro("Não conseguimos ler essa imagem. Tente outra.");
									}
								}}
							/>
						</div>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="apelido">Como prefere ser chamado</Label>
						<Input id="apelido" value={apelido} onChange={(e) => setApelido(e.target.value)} maxLength={40} />
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="whatsapp">
							WhatsApp <span className="font-normal text-suave">para receber avisos, se quiser</span>
						</Label>
						<Input
							id="whatsapp"
							type="tel"
							placeholder="(00) 00000-0000"
							value={whatsapp}
							onChange={(e) => setWhatsapp(e.target.value)}
						/>
					</div>
					{erro && (
						<p role="alert" className="rounded-lg bg-erro-bg px-3 py-2 text-erro text-sm">
							{erro}
						</p>
					)}
					<div className="grid grid-cols-[auto_1fr] gap-2">
						<Button type="button" variant="outline" size="lg" onClick={() => setPasso(1)}>
							Voltar
						</Button>
						<Button type="submit" size="lg" disabled={enviando}>
							{enviando ? "Entrando…" : "Entrar na Girapix"}
						</Button>
					</div>
				</form>
			)}
			<p className="text-[13px] text-suave">
				Este convite vale até {diaEMes(p.expiraEm)}. Não era para você? Ignore este e-mail.
			</p>
		</Moldura>
	);
}

function Regra({ ok, children }: { ok: boolean; children: React.ReactNode }) {
	return (
		<li className={cn("flex items-center gap-2", ok ? "text-destaque-escuro" : "text-suave")}>
			<span
				className={cn(
					"flex size-4 items-center justify-center rounded-full",
					ok ? "bg-destaque text-white" : "border border-borda-forte",
				)}
			>
				{ok && <Check className="size-3" strokeWidth={3} />}
			</span>
			{children}
		</li>
	);
}
