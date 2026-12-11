"use client";

import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

const DropdownMenu = DropdownMenuPrimitive.Root;
const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

function DropdownMenuContent({
	className,
	sideOffset = 6,
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
	return (
		<DropdownMenuPrimitive.Portal>
			<DropdownMenuPrimitive.Content
				sideOffset={sideOffset}
				className={cn(
					"data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 z-50 min-w-[260px] overflow-hidden rounded-xl border border-borda bg-cartao p-1.5 shadow-lg/5 data-[state=closed]:animate-out data-[state=open]:animate-in",
					className,
				)}
				{...props}
			/>
		</DropdownMenuPrimitive.Portal>
	);
}

/** Item com título e descrição curta (design/Acessos.dc.html). */
function DropdownMenuItem({
	className,
	titulo,
	descricao,
	perigo,
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & { titulo: string; descricao?: string; perigo?: boolean }) {
	return (
		<DropdownMenuPrimitive.Item
			className={cn(
				"flex cursor-pointer select-none flex-col gap-0.5 rounded-lg px-3 py-2 outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-secondary data-[disabled]:opacity-50",
				className,
			)}
			{...props}
		>
			<span className={cn("font-semibold text-sm", perigo ? "text-erro" : "text-texto")}>{titulo}</span>
			{descricao && <span className="text-suave text-xs">{descricao}</span>}
		</DropdownMenuPrimitive.Item>
	);
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger };
