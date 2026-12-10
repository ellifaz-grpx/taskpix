import { BarraSuperior } from "@/components/layout/barra-superior";
import { AbasCelular, TopoCelular } from "@/components/layout/celular";
import { MenuLateral } from "@/components/layout/menu-lateral";
import { ROTULO_AREA } from "@/lib/formato";
import { ROTULO_PERFIL } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";

/** Área logada: exige sessão válida e membro ativo (checado no servidor a cada requisição). */
export default async function LayoutApp({ children }: LayoutProps<"/">) {
	const eu = await exigirSessao();
	const nome = eu.apelido ?? eu.nome.split(" ")[0];
	const subtitulo = eu.areas.length ? eu.areas.map((a) => ROTULO_AREA[a]).join(", ") : ROTULO_PERFIL[eu.perfil];
	return (
		<div className="flex min-h-dvh">
			<MenuLateral nome={nome} subtitulo={subtitulo} />
			<div className="flex min-w-0 flex-1 flex-col">
				<BarraSuperior nome={nome} subtitulo={subtitulo} />
				<TopoCelular />
				<main className="flex-1 px-4 pt-5 pb-28 lg:px-8 lg:py-8">{children}</main>
			</div>
			<AbasCelular />
		</div>
	);
}
