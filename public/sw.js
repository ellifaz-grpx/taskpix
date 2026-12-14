/**
 * Service worker da captação em campo (escopo /campo).
 * - Páginas de /campo: rede primeiro; sem rede (ou rede lenta), a última cópia guardada.
 * - Arquivos do Next (/_next/static): guardados na primeira vez, nunca mudam (o nome tem hash).
 * - POST (Server Actions, envios): passam direto. A fila do celular (IndexedDB) cuida de reenviar.
 */
const PAGINAS = "campo-paginas-v1";
const ESTATICOS = "campo-estaticos-v1";
const ESPERA_REDE_MS = 6000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
	e.waitUntil(
		(async () => {
			for (const nome of await caches.keys()) {
				if (nome.startsWith("campo-") && nome !== PAGINAS && nome !== ESTATICOS) await caches.delete(nome);
			}
			await self.clients.claim();
		})(),
	);
});

const chaveDaPagina = (url) => new URL(url, self.location.origin).pathname.replace(/\/$/, "") || "/";
const ehPaginaDeCampo = (url) => {
	const p = chaveDaPagina(url);
	return p === "/campo" || p.startsWith("/campo/");
};

/** Endereços de /_next/static citados no HTML (scripts, CSS, fontes e chunks do payload). */
function estaticosDoHtml(html) {
	const achados = new Set();
	for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)) achados.add(m[0]);
	for (const m of html.matchAll(/["'(]static\/(?:chunks|css|media)\/[^"'\\\s)<>]+/g))
		achados.add(`/_next/${m[0].slice(1)}`);
	return [...achados];
}

async function guardarEstaticos(urls) {
	const cache = await caches.open(ESTATICOS);
	await Promise.all(
		urls.map(async (u) => {
			if (await cache.match(u)) return;
			try {
				const r = await fetch(u);
				if (r.ok) await cache.put(u, r);
			} catch {}
		}),
	);
}

/** Guarda uma resposta de página (só 200 da própria origem, nunca o redirecionamento para /entrar). */
async function guardarPagina(url, resposta) {
	if (!resposta.ok || resposta.redirected || resposta.type !== "basic") return;
	const html = await resposta.clone().text();
	const cache = await caches.open(PAGINAS);
	await cache.put(chaveDaPagina(url), resposta);
	await guardarEstaticos(estaticosDoHtml(html));
}

async function pagina(evento) {
	const req = evento.request;
	const rede = fetch(req).then((r) => {
		evento.waitUntil(guardarPagina(req.url, r.clone()));
		return r;
	});
	rede.catch(() => {});
	const guardada = () => caches.open(PAGINAS).then((c) => c.match(chaveDaPagina(req.url)));
	try {
		return await Promise.race([
			rede,
			new Promise((_, rej) => setTimeout(() => rej(new Error("lenta")), ESPERA_REDE_MS)),
		]);
	} catch {
		const g = await guardada();
		if (g) return g;
		try {
			return await rede;
		} catch {
			return new Response(
				'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem internet</title><body style="font-family:system-ui;padding:24px;color:#1c1917"><h1 style="font-size:20px">Sem internet</h1><p>Esta tela ainda não foi aberta neste celular. Abra a captação de hoje quando tiver sinal para ela ficar disponível sem internet.</p><p><a href="/campo">Voltar para hoje</a></p></body>',
				{ status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
			);
		}
	}
}

async function estatico(req) {
	const cache = await caches.open(ESTATICOS);
	const g = await cache.match(req.url);
	if (g) return g;
	const r = await fetch(req);
	if (r.ok) cache.put(req.url, r.clone());
	return r;
}

self.addEventListener("fetch", (e) => {
	const req = e.request;
	if (req.method !== "GET") return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;
	if (url.pathname.startsWith("/_next/static/")) return e.respondWith(estatico(req));
	if (req.mode === "navigate" && ehPaginaDeCampo(req.url)) return e.respondWith(pagina(e));
});

/** A tela Hoje pede para guardar as telas de cada captação, para abrirem sem internet depois. */
self.addEventListener("message", (e) => {
	const dados = e.data;
	if (dados?.tipo !== "guardar" || !Array.isArray(dados.urls)) return;
	e.waitUntil(
		Promise.all(
			dados.urls.filter(ehPaginaDeCampo).map(async (u) => {
				try {
					const r = await fetch(u, { credentials: "same-origin" });
					await guardarPagina(u, r);
				} catch {}
			}),
		),
	);
});
