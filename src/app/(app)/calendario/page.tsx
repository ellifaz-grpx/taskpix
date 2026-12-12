import { periodo, publicacoes, semData } from "@/lib/calendario";
import { clientesParaSelecao } from "@/lib/clientes";
import { isoDoDia } from "@/lib/formato";
import { pode } from "@/lib/permissoes";
import { exigirSessao } from "@/lib/sessao";
import { TelaCalendario } from "./tela";

export const metadata = { title: "Calendário editorial" };

const DIA_VALIDO = /^\d{4}-\d{2}-\d{2}$/;

/** design/Calendario.dc.html; celular em M-Calendario. */
export default async function Calendario({ searchParams }: PageProps<"/calendario">) {
	const eu = await exigirSessao();
	const sp = await searchParams;
	const hoje = isoDoDia(new Date());
	const dia =
		typeof sp.dia === "string" && DIA_VALIDO.test(sp.dia) && !Number.isNaN(Date.parse(sp.dia)) ? sp.dia : hoje;
	const vista = sp.vista === "semana" ? "semana" : "mes";
	const clienteId = typeof sp.cliente === "string" && /^[0-9a-f-]{36}$/.test(sp.cliente) ? sp.cliente : null;
	// A grade do mês sempre contém a semana do dia escolhido: uma consulta serve às duas vistas.
	const { inicio, fim } = periodo("mes", dia);
	const podeAgendar = pode(eu.perfil, "criativo.produzir");
	const [lista, clientes, pendentes] = await Promise.all([
		publicacoes(inicio, fim, clienteId),
		clientesParaSelecao(),
		podeAgendar ? semData(clienteId) : Promise.resolve([]),
	]);
	return (
		<TelaCalendario
			key={`${dia.slice(0, 7)}-${clienteId ?? ""}`}
			hoje={hoje}
			dia={dia}
			vista={vista}
			clienteId={clienteId}
			inicio={inicio}
			fim={fim}
			publicacoes={lista}
			clientes={clientes.map((c) => ({ id: c.id, nome: c.nome }))}
			pendentes={pendentes}
			podeAgendar={podeAgendar}
		/>
	);
}
