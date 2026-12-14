import { notFound } from "next/navigation";
import { z } from "zod";
import { clienteCompleto, nichos, pessoasAtivas } from "@/lib/clientes";
import { regra } from "@/lib/configuracoes";
import { pode } from "@/lib/permissoes";
import { listarProjetos } from "@/lib/projetos";
import { exigirSessao } from "@/lib/sessao";
import { FormularioCliente } from "../formulario";

export async function generateMetadata({ params }: PageProps<"/clientes/[id]">) {
	const { id } = await params;
	if (!z.uuid().safeParse(id).success) return { title: "Cliente" };
	const eu = await exigirSessao();
	const c = await clienteCompleto(eu, id);
	return { title: c?.cliente.nome ?? "Cliente" };
}

/** Cadastro do cliente (design/Cliente.dc.html e M-Cliente). */
export default async function Cliente({ params }: PageProps<"/clientes/[id]">) {
	const { id } = await params;
	if (!z.uuid().safeParse(id).success) notFound();
	const eu = await exigirSessao();
	const [dados, listaNichos, pessoas, projetos, diasAviso] = await Promise.all([
		clienteCompleto(eu, id),
		nichos(),
		pessoasAtivas(),
		listarProjetos({ clienteId: id }),
		regra("aviso.contrato_dias"),
	]);
	if (!dados) notFound();
	const { cliente: c } = dados;
	return (
		<FormularioCliente
			diasAviso={diasAviso}
			inicial={{
				id: c.id,
				nome: c.nome,
				documento: c.documento ?? "",
				razaoSocial: c.razaoSocial ?? "",
				inscricaoMunicipal: c.inscricaoMunicipal ?? "",
				nicho: c.nicho ?? "",
				tamanho: c.tamanho ?? "",
				endereco: c.endereco ?? {},
				telefone: c.telefone ?? "",
				email: c.email ?? "",
				site: c.site ?? "",
				instagram: c.instagram ?? "",
				linkedin: c.linkedin ?? "",
				responsavelId: c.responsavelId ?? "",
				logoUrl: c.logoUrl,
				capaUrl: c.capaUrl,
				driveUrl: c.driveUrl,
				status: c.status,
				excluidoEm: c.excluidoEm?.toISOString() ?? null,
				contatos: dados.contatos.map((x) => ({
					id: x.id,
					nome: x.nome,
					cargo: x.cargo ?? "",
					email: x.email ?? "",
					telefone: x.telefone ?? "",
					principal: x.principal,
				})),
				contratos: dados.contratos.map((k) => ({ id: k.id, inicio: k.inicio, fim: k.fim })),
				arquivosContrato: dados.arquivosContrato.map((a) => ({
					id: a.id,
					nome: a.nome,
					categoria: a.categoria,
					tamanhoBytes: a.tamanhoBytes,
					criadoEm: a.criadoEm.toISOString(),
				})),
				historico: dados.historico.map((h) => ({ ...h, em: h.em.toISOString() })),
			}}
			nichos={listaNichos}
			pessoas={pessoas.map((p) => ({ id: p.id, nome: p.apelido || p.nome }))}
			ehDirecao={pode(eu.perfil, "cliente.mudar_status")}
			podeEditar={pode(eu.perfil, "cadastro.criar") && !c.excluidoEm}
			podeExcluir={pode(eu.perfil, "cliente.excluir")}
			projetos={projetos.map((p) => ({
				id: p.id,
				nome: p.nome,
				status: p.status,
				prazo: p.prazo,
				total: p.saude.pautasTotal,
				entregues: p.saude.pautasEntregues,
				saude: p.saude.saude,
			}))}
		/>
	);
}
