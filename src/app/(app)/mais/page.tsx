import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { sair } from "@/app/(app)/acoes";
import { Avatar } from "@/components/layout/menu-lateral";
import { ITEM_LIXEIRA, ITENS_MAIS } from "@/components/layout/navegacao";
import { ROTULO_AREA } from "@/lib/formato";
import { pode, ROTULO_PERFIL } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";

export const metadata = { title: "Mais" };

/** Resto do menu no celular (design/M-Mais.dc.html). */
export default async function Mais() {
	const eu = await exigirSessao();
	const areas = eu.areas.map((a) => ROTULO_AREA[a]).join(", ");
	return (
		<div className="mx-auto flex max-w-md flex-col gap-4">
			<div className="flex items-center gap-3 rounded-2xl border border-borda bg-cartao p-4">
				<Avatar nome={eu.nome} className="size-11 text-base" />
				<span className="flex flex-col">
					<span className="font-semibold">{eu.apelido ?? eu.nome}</span>
					<span className="text-[13px] text-suave">
						{[areas, ROTULO_PERFIL[eu.perfil]].filter(Boolean).join(" · ")}
					</span>
				</span>
			</div>
			<div className="flex flex-col divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-cartao">
				{(pode(eu.perfil, "lixeira.apagar_antes") ? [...ITENS_MAIS, ITEM_LIXEIRA] : ITENS_MAIS).map((item) => (
					<Link key={item.id} href={item.href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-secondary">
						<span className="flex-1 font-medium text-[15px]">{item.nome}</span>
						<ChevronRight className="size-[18px] text-[#A8A29E]" aria-hidden />
					</Link>
				))}
			</div>
			<form action={sair}>
				<button
					type="submit"
					className="h-12 w-full rounded-xl border border-borda bg-cartao font-semibold text-[15px] text-erro"
				>
					Sair
				</button>
			</form>
		</div>
	);
}
