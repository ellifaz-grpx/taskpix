/** Erro esperado de regra de negócio: a mensagem vai direto para a interface (pt-BR). */
export class ErroDeRegra extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ErroDeRegra";
	}
}
