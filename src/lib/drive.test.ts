import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { conectarDrive } from "@/lib/drive";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

afterEach(() => {
	vi.unstubAllGlobals();
	delete process.env.GOOGLE_DRIVE_CREDENCIAIS;
	delete process.env.GOOGLE_DRIVE_ID;
});

describe("cliente do Drive", () => {
	it("sem credenciais fica desligado", () => {
		expect(conectarDrive()).toBeNull();
	});

	it("assina o JWT da conta de serviço e cria a pasta no Drive compartilhado", async () => {
		const cred = {
			client_email: "taskpix@projeto.iam.gserviceaccount.com",
			private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
		};
		process.env.GOOGLE_DRIVE_CREDENCIAIS = Buffer.from(JSON.stringify(cred)).toString("base64");
		const chamadas: { url: string; init?: RequestInit }[] = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init?: RequestInit) => {
				chamadas.push({ url, init });
				if (url.includes("oauth2")) return Response.json({ access_token: "tok", expires_in: 3600 });
				if (url.includes("/drives")) return Response.json({ drives: [{ id: "DRIVE1", name: "TaskPix" }] });
				return Response.json({ id: "PASTA1" });
			}),
		);
		const d = conectarDrive();
		expect(await d?.raiz()).toBe("DRIVE1");
		expect(await d?.criarPasta("Café Aroma", "DRIVE1")).toBe("PASTA1");

		const assertion = new URLSearchParams(String(chamadas[0]?.init?.body)).get("assertion") ?? "";
		const [h, c, s] = assertion.split(".");
		const claims = JSON.parse(Buffer.from(c ?? "", "base64url").toString());
		expect(claims).toMatchObject({ iss: cred.client_email, scope: "https://www.googleapis.com/auth/drive" });
		expect(
			createVerify("RSA-SHA256")
				.update(`${h}.${c}`)
				.verify(publicKey, Buffer.from(s ?? "", "base64url")),
		).toBe(true);

		const criar = chamadas.find((x) => x.init?.method === "POST" && x.url.includes("/files"));
		expect(criar?.url).toContain("supportsAllDrives=true");
		expect(JSON.parse(String(criar?.init?.body))).toEqual({
			name: "Café Aroma",
			mimeType: "application/vnd.google-apps.folder",
			parents: ["DRIVE1"],
		});
		expect(chamadas.filter((x) => x.url.includes("oauth2"))).toHaveLength(1); // token reaproveitado
	});
});
