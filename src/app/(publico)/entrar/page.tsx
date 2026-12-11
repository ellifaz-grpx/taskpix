import { redirect } from "next/navigation";
import { Marca } from "@/components/layout/menu-lateral";
import { membroAtual } from "@/lib/sessao";
import { FormularioEntrar } from "./formulario";

export const metadata = { title: "Entrar" };

/** Login (design/Login.dc.html e M-Login.dc.html). Sem cadastro aberto: acesso só por convite. */
export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
	if (await membroAtual()) redirect("/");
	const { voltar, erro } = await searchParams;
	const erroInicial = erro === "link" ? "Este link de acesso expirou ou já foi usado. Peça um novo." : undefined;
	return (
		<div className="flex min-h-dvh flex-wrap bg-fundo">
			<main className="flex min-w-0 flex-[1_1_520px] items-center justify-center px-6 py-12">
				<div className="flex w-full max-w-[400px] flex-col gap-7">
					<div className="flex items-center gap-2.5">
						<Marca className="size-10 rounded-xl" />
						<span className="font-bold text-lg tracking-tight">Girapix</span>
					</div>
					<div className="flex flex-col gap-2">
						<h1 className="font-bold text-[30px] leading-tight tracking-tight">Bom te ver de novo</h1>
						<p className="text-[15px] text-texto-3 leading-normal">
							Entre com o seu e-mail da agência para ver a sua bandeja e a sua pauta do dia.
						</p>
					</div>
					<FormularioEntrar voltar={typeof voltar === "string" ? voltar : undefined} erroInicial={erroInicial} />
					<p className="text-[13px] text-suave leading-normal">
						Ainda não tem acesso? Peça a um administrador da Girapix para te convidar.
					</p>
				</div>
			</main>
			<aside
				aria-hidden
				className="m-4 hidden min-w-0 flex-[1_1_520px] flex-col justify-between gap-8 overflow-hidden rounded-3xl bg-destaque p-12 text-white lg:flex"
			>
				<p className="font-semibold text-[13px] text-destaque-claro uppercase tracking-[0.08em]">
					Planejamento → Captação → Criação → Entrega
				</p>
				<div className="flex max-w-[420px] flex-col gap-2.5">
					<CartaoExemplo
						sigla="2"
						cor="bg-fase-criacao-bg text-fase-criacao"
						titulo="Na sua bandeja"
						sub="Carrossel Educativo · 5 motivos e mais 1"
					/>
					<CartaoExemplo
						sigla="✓"
						cor="bg-destaque-bg text-destaque-escuro"
						titulo="Reels de Natal aprovado"
						sub="Mariana · Educação Sul Brasil"
						className="ml-9"
					/>
					<CartaoExemplo
						sigla="18h"
						cor="bg-fase-captacao-bg text-fase-captacao"
						titulo="Publicação de hoje"
						sub="Reels de Dica · Verão · Clínica Vitta"
					/>
				</div>
				<div className="flex flex-col gap-2">
					<p className="font-bold text-[28px] leading-tight tracking-tight">
						Do briefing à publicação, tudo num lugar só.
					</p>
					<p className="text-[15px] text-destaque-claro">
						Pautas, criativos, aprovações e calendário da equipe Girapix.
					</p>
				</div>
			</aside>
		</div>
	);
}

function CartaoExemplo({
	sigla,
	cor,
	titulo,
	sub,
	className = "",
}: {
	sigla: string;
	cor: string;
	titulo: string;
	sub: string;
	className?: string;
}) {
	return (
		<div
			className={`flex items-center gap-3 rounded-[14px] bg-cartao px-4 py-3.5 text-texto shadow-lg/10 ${className}`}
		>
			<span className={`flex size-9 items-center justify-center rounded-[10px] font-bold text-xs ${cor}`}>{sigla}</span>
			<span className="flex flex-col gap-0.5">
				<span className="font-semibold text-sm">{titulo}</span>
				<span className="text-suave text-xs">{sub}</span>
			</span>
		</div>
	);
}
