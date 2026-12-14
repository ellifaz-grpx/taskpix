/**
 * Envio "resumable" direto para o Google Drive, em pedaços de 8 MB.
 * A URL da sessão vem do servidor; o arquivo não passa pelo TaskPix.
 * Se um pedaço falha, pergunta ao Google quanto já chegou e continua dali (até 3 vezes seguidas).
 */
const PEDACO = 32 * 256 * 1024; // 8 MB, múltiplo de 256 KB como o Google pede

type Resposta = { status: number; texto: string; range: string | null };

function put(url: string, corpo: Blob | null, range: string, aoProgresso?: (enviados: number) => void) {
	return new Promise<Resposta>((ok, falha) => {
		const xhr = new XMLHttpRequest();
		xhr.open("PUT", url);
		xhr.setRequestHeader("Content-Range", range);
		if (aoProgresso) xhr.upload.onprogress = (e) => aoProgresso(e.loaded);
		xhr.onload = () => ok({ status: xhr.status, texto: xhr.responseText, range: xhr.getResponseHeader("Range") });
		xhr.onerror = () => falha(new Error("rede"));
		xhr.ontimeout = () => falha(new Error("rede"));
		xhr.send(corpo);
	});
}

/** Quantos bytes o Google já tem, pelo header Range ("bytes=0-1234"). */
const jaRecebido = (range: string | null) => (range ? Number(range.split("-")[1]) + 1 : 0);

export async function enviarParaDrive(url: string, arquivo: Blob, aoProgresso: (pct: number) => void) {
	const total = arquivo.size;
	let inicio = 0;
	let falhas = 0;
	const fim = (r: Resposta) => {
		const { id } = JSON.parse(r.texto) as { id: string };
		aoProgresso(100);
		return id;
	};
	if (total === 0) return fim(await put(url, null, "bytes */0"));
	while (true) {
		const ate = Math.min(inicio + PEDACO, total);
		let r: Resposta;
		let consultou = false;
		try {
			r = await put(url, arquivo.slice(inicio, ate), `bytes ${inicio}-${ate - 1}/${total}`, (n) =>
				aoProgresso(Math.min(99, Math.round(((inicio + n) / total) * 100))),
			);
		} catch {
			if (++falhas > 3) throw new Error("rede");
			await new Promise((ok) => setTimeout(ok, 1000 * falhas));
			consultou = true;
			try {
				r = await put(url, null, `bytes */${total}`); // onde paramos?
			} catch {
				continue;
			}
		}
		if (r.status === 200 || r.status === 201) return fim(r);
		if (r.status === 308) {
			// Sem o header Range: depois de um pedaço, o Google ficou com ele inteiro (múltiplo de 256 KB);
			// depois de uma consulta, não dá para saber, então recomeça do zero.
			const novo = r.range ? jaRecebido(r.range) : consultou ? 0 : ate;
			if (novo > inicio) falhas = 0;
			inicio = novo;
			continue;
		}
		if (r.status === 404 || r.status === 410) throw new Error("sessao"); // sessão expirou: começa de novo
		if (r.status >= 500 && ++falhas <= 3) {
			await new Promise((ok) => setTimeout(ok, 1000 * falhas));
			continue;
		}
		throw new Error(`Google respondeu ${r.status}`);
	}
}
