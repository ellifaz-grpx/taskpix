import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
	"inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-destaque-escuro",
				destructive: "bg-destructive text-white hover:bg-destructive/90",
				outline: "border border-input bg-cartao text-texto hover:bg-secondary",
				secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
				ghost: "text-texto-2 hover:bg-secondary",
				link: "text-destaque underline-offset-4 hover:underline",
			},
			size: {
				default: "h-10 px-4",
				sm: "h-8 px-3",
				lg: "h-12 px-5 text-[15px]",
				icon: "size-10",
				"icon-sm": "size-8",
			},
		},
		defaultVariants: { variant: "default", size: "default" },
	},
);

function Button({
	className,
	variant,
	size,
	asChild = false,
	...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
	const Comp = asChild ? Slot.Root : "button";
	return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
