import { TelaHoje } from "@/components/campo/hoje";
import { agendaDeCampo } from "@/lib/campo";
import { exigirSessao } from "@/lib/sessao";

const dataLonga = new Intl.DateTimeFormat("pt-BR", {
	weekday: "long",
	day: "numeric",
	month: "long",
	timeZone: "America/Sao_Paulo",
});

/** Hoje (design/Captacao-Hoje): as captações da pessoa, em ordem de horário. */
export default async function PaginaHoje() {
	const eu = await exigirSessao();
	const agenda = await agendaDeCampo(eu);
	const data = dataLonga.format(new Date()).replace(/-feira/, "");
	return (
		<TelaHoje
			nome={eu.apelido ?? eu.nome.split(" ")[0] ?? ""}
			data={data.charAt(0).toUpperCase() + data.slice(1)}
			hoje={agenda.hoje}
			amanha={agenda.amanha}
			itens={agenda.itens}
			geradoEm={Date.now()}
		/>
	);
}
