import type * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="skeleton"
			className={cn(
				"animate-brilho rounded-md bg-[linear-gradient(90deg,#F0EFEC_0%,#F7F7F5_40%,#F0EFEC_80%)] bg-size-[250%_100%] motion-reduce:animate-none",
				className,
			)}
			{...props}
		/>
	);
}

export { Skeleton };
