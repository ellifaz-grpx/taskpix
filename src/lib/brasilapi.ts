import "server-only";
import { ErroDeRegra } from "@/lib/erros";
import { cnpjValido, soDigitos } from "@/lib/esquemas";

/** Consulta pública de CNPJ e CEP (https://brasilapi.com.br). Só preenche o formulário: nada é salvo aqui. */
const BASE = process.env.BRASILAPI_URL || "https://brasilapi.com.br/api";

async function buscar<T>(caminho: string): Promise<T | null> {
	const r = await fetch(`${BASE}${caminho}`, { signal: AbortSignal.timeout(8000), cache: "no-store" }).catch(() => {
		throw new ErroDeRegra("Não conseguimos consultar agora. Preencha à mão ou tente de novo em instantes.");
	});
	if (r.status === 404 || r.status === 400) return null;
	if (!r.ok) throw new ErroDeRegra("Não conseguimos consultar agora. Preencha à mão ou tente de novo em instantes.");
	return (await r.json()) as T;
}

type RespostaCnpj = {
	razao_social?: string;
	nome_fantasia?: string;
	cep?: string;
	logradouro?: string;
	descricao_tipo_de_logradouro?: string;
	numero?: string;
	complemento?: string;
	bairro?: string;
	municipio?: string;
	uf?: string;
	ddd_telefone_1?: string;
	email?: string | null;
	porte?: string;
	opcao_pelo_mei?: boolean | null;
};

const titulo = (t: string) =>
	t
		.toLowerCase()
		.replace(/(^|\s|\/|-)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
		.replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase());

function porteParaTamanho(r: RespostaCnpj) {
	if (r.opcao_pelo_mei) return "MEI";
	const p = (r.porte ?? "").toUpperCase();
	if (p.includes("MICRO")) return "Microempresa";
	if (p.includes("PEQUENO")) return "Pequena";
	return "";
}

export async function consultarCnpj(entrada: string) {
	const cnpj = soDigitos(entrada);
	if (!cnpjValido(cnpj)) throw new ErroDeRegra("Confira o CNPJ: ele não é válido.");
	const r = await buscar<RespostaCnpj>(`/cnpj/v1/${cnpj}`);
	if (!r) throw new ErroDeRegra("Não encontramos este CNPJ na Receita.");
	const logradouro = [r.descricao_tipo_de_logradouro, r.logradouro].filter(Boolean).join(" ");
	return {
		razaoSocial: r.razao_social ?? "",
		nomeFantasia: r.nome_fantasia ? titulo(r.nome_fantasia) : "",
		tamanho: porteParaTamanho(r),
		endereco: {
			cep: soDigitos(r.cep ?? ""),
			logradouro: logradouro ? titulo(logradouro) : "",
			numero: r.numero ?? "",
			complemento: r.complemento ? titulo(r.complemento) : "",
			bairro: r.bairro ? titulo(r.bairro) : "",
			cidade: r.municipio ? titulo(r.municipio) : "",
			uf: r.uf ?? "",
		},
		telefone: r.ddd_telefone_1 ? soDigitos(r.ddd_telefone_1) : "",
		email: r.email ? r.email.toLowerCase() : "",
	};
}

type RespostaCep = { cep: string; state: string; city: string; neighborhood?: string; street?: string };

export async function consultarCep(entrada: string) {
	const cep = soDigitos(entrada);
	if (cep.length !== 8) throw new ErroDeRegra("O CEP tem 8 números.");
	const r = await buscar<RespostaCep>(`/cep/v2/${cep}`);
	if (!r) throw new ErroDeRegra("Não encontramos este CEP.");
	return { cep, logradouro: r.street ?? "", bairro: r.neighborhood ?? "", cidade: r.city, uf: r.state };
}
