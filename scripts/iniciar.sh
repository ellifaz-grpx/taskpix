#!/bin/sh
# Entrada do container: migrations, worker (reinicia sozinho se cair) e o Next.
set -e
node dist/migrar.mjs
(
	while true; do
		node dist/worker.mjs || echo "worker caiu; reiniciando em 5 s"
		sleep 5
	done
) &
exec node server.js
