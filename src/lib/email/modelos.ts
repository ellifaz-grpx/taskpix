/** Modelos de e-mail em pt-BR: simples, com a marca da Girapix e um botão (docs/05). */

export type Email = { para: string; assunto: string; html: string; texto: string };

const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

function modelo({
	titulo,
	paragrafos,
	botao,
	url,
	rodape,
}: {
	titulo: string;
	paragrafos: string[];
	botao: string;
	url: string;
	rodape: string;
}) {
	const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F7F7F5;font-family:Inter,Arial,sans-serif;color:#1C1917">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border:1px solid #ECEBE8;border-radius:16px;padding:32px">
<tr><td style="padding-bottom:24px"><span style="display:inline-block;width:32px;height:32px;line-height:32px;text-align:center;border-radius:10px;background:#0F766E;color:#FFFFFF;font-weight:700">G</span>
<span style="font-size:17px;font-weight:700;vertical-align:middle;margin-left:8px">Girapix</span></td></tr>
<tr><td style="font-size:22px;font-weight:700;padding-bottom:12px">${esc(titulo)}</td></tr>
${paragrafos.map((p) => `<tr><td style="font-size:15px;line-height:1.5;color:#44403C;padding-bottom:12px">${esc(p)}</td></tr>`).join("")}
<tr><td style="padding:12px 0 20px"><a href="${esc(url)}" style="display:inline-block;background:#0F766E;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:13px 22px;border-radius:10px">${esc(botao)}</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#78716C">${esc(rodape)}</td></tr>
</table></td></tr></table></body></html>`;
	const texto = [titulo, "", ...paragrafos, "", `${botao}: ${url}`, "", rodape].join("\n");
	return { html, texto };
}

export function emailConvite(d: {
	para: string;
	nome: string;
	quemConvidou: string;
	perfil: string;
	url: string;
	validoAte: string;
}): Email {
	return {
		para: d.para,
		assunto: "Seu convite para a Girapix",
		...modelo({
			titulo: `Bem-vindo, ${d.nome.split(" ")[0]}`,
			paragrafos: [
				`${d.quemConvidou} convidou você para o sistema da Girapix como ${d.perfil}.`,
				"Clique no botão para criar sua senha e entrar.",
			],
			botao: "Aceitar convite",
			url: d.url,
			rodape: `Este convite vale até ${d.validoAte}. Não era para você? Ignore este e-mail.`,
		}),
	};
}

export function emailRedefinirSenha(d: { para: string; nome: string; url: string }): Email {
	return {
		para: d.para,
		assunto: "Redefina sua senha da Girapix",
		...modelo({
			titulo: "Redefinir senha",
			paragrafos: [`Olá, ${d.nome.split(" ")[0]}. Recebemos um pedido para trocar a sua senha.`],
			botao: "Criar nova senha",
			url: d.url,
			rodape: "O link vale por 1 hora. Se não foi você, ignore este e-mail: a senha atual continua valendo.",
		}),
	};
}

export function emailLinkDeAcesso(d: { para: string; url: string }): Email {
	return {
		para: d.para,
		assunto: "Seu link de acesso à Girapix",
		...modelo({
			titulo: "Entrar na Girapix",
			paragrafos: ["Use o botão abaixo para entrar sem digitar a senha."],
			botao: "Entrar agora",
			url: d.url,
			rodape: "O link vale por 10 minutos e funciona uma vez só. Se não foi você, ignore este e-mail.",
		}),
	};
}

export function emailPortal(d: {
	para: string;
	contato: string;
	cliente: string;
	pauta: string;
	quantos: number;
	url: string;
	validoAte: string;
}): Email {
	const itens = d.quantos === 1 ? "1 criativo" : `${d.quantos} criativos`;
	return {
		para: d.para,
		assunto: `${d.pauta}: conteúdo para aprovar`,
		...modelo({
			titulo: "Conteúdo pronto para você aprovar",
			paragrafos: [
				`Olá, ${d.contato.split(" ")[0]}. A Girapix preparou ${itens} da pauta "${d.pauta}" (${d.cliente}).`,
				"Abra o link para ver cada peça com a legenda. Aprove ou peça um ajuste dizendo o que mudar. Não precisa de senha.",
			],
			botao: "Ver e aprovar",
			url: d.url,
			rodape: `O link vale até ${d.validoAte}. Ele é só seu: cada aprovação fica registrada com nome, data e horário.`,
		}),
	};
}

export function emailLembretePortal(d: {
	para: string;
	contato: string;
	pauta: string;
	pendentes: number;
	url: string;
}): Email {
	const itens = d.pendentes === 1 ? "1 criativo esperando" : `${d.pendentes} criativos esperando`;
	return {
		para: d.para,
		assunto: `Lembrete: ${d.pauta} aguarda sua aprovação`,
		...modelo({
			titulo: "Ainda falta a sua aprovação",
			paragrafos: [
				`Olá, ${d.contato.split(" ")[0]}. A pauta "${d.pauta}" tem ${itens} por você.`,
				"Leva poucos minutos: veja cada peça e aprove ou peça ajuste.",
			],
			botao: "Ver e aprovar",
			url: d.url,
			rodape: "Se você já respondeu por outro canal, pode ignorar este e-mail.",
		}),
	};
}

export function emailNotificacao(d: {
	para: string;
	nome: string;
	titulo: string;
	onde?: string | null;
	url: string;
}): Email {
	return {
		para: d.para,
		assunto: d.titulo,
		...modelo({
			titulo: d.titulo,
			paragrafos: [`Olá, ${d.nome.split(" ")[0]}.`, ...(d.onde ? [d.onde] : [])],
			botao: "Abrir no sistema",
			url: d.url,
			rodape:
				"Você recebe este e-mail pelas suas preferências de notificação. Dá para mudar em Notificações → Preferências.",
		}),
	};
}

export function emailResumoDoDia(d: {
	para: string;
	nome: string;
	data: string;
	linhas: string[];
	itens: string[];
	url: string;
}): Email {
	return {
		para: d.para,
		assunto: `Seu dia na Girapix · ${d.data}`,
		...modelo({
			titulo: `Bom dia, ${d.nome.split(" ")[0]}`,
			paragrafos: [...d.linhas, ...d.itens.map((i) => `• ${i}`)],
			botao: "Abrir o Início",
			url: d.url,
			rodape: "Resumo enviado às 8h porque você ativou em Notificações → Preferências.",
		}),
	};
}
