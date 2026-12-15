import {
	Building2,
	CalendarDays,
	Camera,
	ChartLine,
	Folder,
	House,
	Kanban,
	LayoutTemplate,
	List,
	type LucideIcon,
	Settings,
	Trash2,
	Users,
} from "lucide-react";

export type ItemMenu = { id: string; nome: string; href: string; icone: LucideIcon };

/** Menu lateral (design/Navegacao.dc.html). */
export const MENU_PRINCIPAL: ItemMenu[] = [
	{ id: "inicio", nome: "Início", href: "/", icone: House },
	{ id: "pautas", nome: "Pautas", href: "/pautas", icone: Kanban },
	{ id: "criativos", nome: "Criativos", href: "/criativos", icone: List },
	{ id: "calendario", nome: "Calendário", href: "/calendario", icone: CalendarDays },
	{ id: "clientes", nome: "Clientes", href: "/clientes", icone: Building2 },
	{ id: "projetos", nome: "Projetos", href: "/projetos", icone: Folder },
	{ id: "equipe", nome: "Equipe", href: "/equipe", icone: Users },
	{ id: "indicadores", nome: "Indicadores", href: "/indicadores", icone: ChartLine },
];

export const MENU_CONFIGURAR: ItemMenu[] = [
	{ id: "modelos", nome: "Modelos de pauta", href: "/modelos", icone: LayoutTemplate },
	{ id: "config", nome: "Configurações", href: "/configuracoes", icone: Settings },
];

/** Só para a Direção (menu lateral e "Mais"). */
export const ITEM_LIXEIRA: ItemMenu = { id: "lixeira", nome: "Lixeira", href: "/lixeira", icone: Trash2 };

/** Abas do celular (design/MTabs.dc.html). "Mais" leva ao resto do menu. */
export const ABAS_CELULAR: ItemMenu[] = [
	{ id: "inicio", nome: "Início", href: "/", icone: House },
	{ id: "criativos", nome: "Criativos", href: "/criativos", icone: List },
	{ id: "pautas", nome: "Pautas", href: "/pautas", icone: Kanban },
	{ id: "calendario", nome: "Agenda", href: "/calendario", icone: CalendarDays },
];

/** Itens que aparecem na tela "Mais" do celular (design/M-Mais.dc.html). */
export const ITENS_MAIS: ItemMenu[] = [
	MENU_PRINCIPAL[4],
	MENU_PRINCIPAL[5],
	{ ...MENU_PRINCIPAL[6], nome: "Equipe e capacidade" },
	MENU_PRINCIPAL[7],
	{ id: "campo", nome: "Captação em campo", href: "/campo", icone: Camera },
	...MENU_CONFIGURAR,
];

export function estaAtivo(href: string, pathname: string) {
	return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function iniciais(nome: string) {
	return (
		nome
			.trim()
			.split(/\s+/)
			.map((p) => p[0])
			.slice(0, 1)
			.join("")
			.toUpperCase() || "?"
	);
}
