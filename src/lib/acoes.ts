import "server-only";
import { ErroDeEquipe } from "@/lib/equipe";
import { ErroDePermissao } from "@/lib/permissoes";

export type Resultado<T = undefined> = { ok: true; dados: T } | { ok: false; erro: string };

/**
 * Roda uma regra de servidor e devolve o erro esperado como texto para a interface.
 * Erros inesperados continuam subindo (aparecem no error boundary e no log).
 */
export async function executar<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
	try {
		return { ok: true, dados: await fn() };
	} catch (e) {
		if (e instanceof ErroDePermissao || e instanceof ErroDeEquipe) return { ok: false, erro: e.message };
		throw e;
	}
}
