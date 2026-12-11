/**
 * Envio de fato (usado pelo worker no job email.enviar).
 * Sem SMTP_PASS (desenvolvimento), só mostra o e-mail no terminal do worker.
 */
import nodemailer, { type Transporter } from "nodemailer";
import type { Email } from "./modelos";

let transporte: Transporter | null = null;

export async function enviarAgora(email: Email) {
	if (!process.env.SMTP_PASS) {
		console.log(`\n✉️  [e-mail não enviado: sem SMTP_PASS] Para: ${email.para} · ${email.assunto}\n${email.texto}\n`);
		return;
	}
	transporte ??= nodemailer.createTransport({
		host: process.env.SMTP_HOST ?? "smtp.resend.com",
		port: Number(process.env.SMTP_PORT ?? 465),
		secure: Number(process.env.SMTP_PORT ?? 465) === 465,
		auth: { user: process.env.SMTP_USER ?? "resend", pass: process.env.SMTP_PASS },
	});
	await transporte.sendMail({
		from: process.env.EMAIL_REMETENTE ?? "Girapix <sistema@girapix.com.br>",
		to: email.para,
		subject: email.assunto,
		html: email.html,
		text: email.texto,
	});
}
