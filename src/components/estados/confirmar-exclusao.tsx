"use client";

import type * as React from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/**
 * Confirmação de exclusão (vai para a lixeira) + toast com "Desfazer".
 * Ex.: titulo "Excluir a pauta Black Friday?", rotuloAcao "Excluir pauta", aviso "Pauta excluída".
 */
export function ConfirmarExclusao({
	gatilho,
	titulo,
	descricao,
	rotuloAcao,
	aviso,
	excluir,
	desfazer,
}: {
	gatilho: React.ReactNode;
	titulo: string;
	descricao: React.ReactNode;
	rotuloAcao: string;
	aviso: string;
	excluir: () => Promise<void> | void;
	desfazer: () => Promise<void> | void;
}) {
	return (
		<AlertDialog>
			<AlertDialogTrigger asChild>{gatilho}</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogTitle>{titulo}</AlertDialogTitle>
				<AlertDialogDescription>{descricao}</AlertDialogDescription>
				<AlertDialogFooter>
					<AlertDialogCancel>Cancelar</AlertDialogCancel>
					<AlertDialogAction
						onClick={async () => {
							await excluir();
							avisarComDesfazer(aviso, desfazer);
						}}
					>
						{rotuloAcao}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

/** Toast "X excluído · Desfazer". */
export function avisarComDesfazer(aviso: string, desfazer: () => Promise<void> | void) {
	toast(aviso, { action: { label: "Desfazer", onClick: () => void desfazer() }, duration: 8000 });
}
