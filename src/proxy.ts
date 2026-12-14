import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Checagem otimista: sem cookie de sessão, manda para /entrar.
 * A checagem de verdade (sessão válida + membro ativo) é no layout (app) e em cada action.
 */
export function proxy(request: NextRequest) {
	if (!getSessionCookie(request)) {
		const url = new URL("/entrar", request.url);
		const destino = request.nextUrl.pathname + request.nextUrl.search;
		if (destino !== "/") url.searchParams.set("voltar", destino);
		return NextResponse.redirect(url);
	}
	return NextResponse.next();
}

export const config = {
	// Tudo, menos: login, convite, portal público, API do auth, arquivos locais (assinados), arquivos do Next e estáticos.
	matcher: [
		"/((?!entrar|convite|redefinir-senha|p/|api/auth|api/arquivos/local|_next/|favicon.ico|sw.js|campo.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
	],
};
