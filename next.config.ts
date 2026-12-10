import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	// pg e pg-boss usam módulos nativos do Node: não empacotar.
	serverExternalPackages: ["pg", "pg-boss"],
	turbopack: {
		rules: {
			"*.css": {
				loaders: ["@tailwindcss/turbopack"],
				as: "*.css",
			},
		},
	},
};

export default nextConfig;
