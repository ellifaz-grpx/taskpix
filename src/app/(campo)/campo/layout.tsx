import type { Metadata, Viewport } from "next";
import { AbasDeCampo, AvisoSemInternet, RegistrarServiceWorker } from "@/components/campo/moldura";
import { exigirSessao } from "@/lib/sessao";

export const metadata: Metadata = {
	title: "Captação em campo",
	manifest: "/campo.webmanifest",
	appleWebApp: { capable: true, title: "Captação", statusBarStyle: "default" },
	icons: { apple: "/icone-campo-apple.png" },
};
export const viewport: Viewport = { themeColor: "#FFFFFF" };

/** Captação em campo: telas de celular, sem menu lateral, com abas embaixo e fila que funciona sem internet. */
export default async function LayoutCampo({ children }: LayoutProps<"/campo">) {
	await exigirSessao();
	return (
		<div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-fundo">
			<RegistrarServiceWorker />
			<AvisoSemInternet />
			<div className="flex flex-1 flex-col pb-[calc(64px+env(safe-area-inset-bottom))]">{children}</div>
			<AbasDeCampo />
		</div>
	);
}
