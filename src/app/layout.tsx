import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
	title: { default: "Girapix", template: "%s · Girapix" },
	description: "Sistema de operação da Girapix",
	robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#F7F7F5" };

export default function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html lang="pt-BR" className={`${inter.variable} h-full`}>
			<body className="min-h-full font-sans">
				{children}
				<Toaster />
			</body>
		</html>
	);
}
