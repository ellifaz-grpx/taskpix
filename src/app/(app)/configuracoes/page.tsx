import { Configuracoes } from "./conteudo";

export const metadata = { title: "Configurações" };

/** No computador abre em Metas e regras; no celular, a lista de seções (M-Configuracoes). */
export default function Inicio() {
	return <Configuracoes secao={null} />;
}
