"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster(props: ToasterProps) {
	return (
		<Sonner
			position="bottom-center"
			toastOptions={{
				classNames: {
					toast: "!rounded-xl !border-0 !bg-texto !text-white !font-sans",
					actionButton: "!bg-transparent !text-destaque-claro !font-semibold",
				},
			}}
			{...props}
		/>
	);
}

export { Toaster };
