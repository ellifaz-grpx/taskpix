# Como ler os arquivos de design

Os arquivos `.dc.html` são as telas desenhadas no Claude Design. Eles servem de **referência visual e de comportamento**, não de código para copiar.

- Cada arquivo tem o HTML da tela (com estilos inline) e, no fim, um `<script>` com uma classe `Component`. O método `renderVals()` dessa classe tem os **dados de exemplo** e a **lógica de interação** (filtros, abas, estados). Leia esse método para entender o que cada botão faz.
- `{{algo}}` é um valor que vem do `renderVals()`. `<sc-for>` é uma repetição, `<sc-if>` é uma condição e `<dc-import name="X">` inclui outro arquivo (ex.: `Navegacao`, `Topo`).
- **Reconstrua com Tailwind + shadcn/ui**, usando os tokens do `CLAUDE.md`. Não copie os estilos inline.
- Os textos das telas já estão revisados. Use-os como estão: rótulos de botão, mensagens de vazio, de erro e de confirmação.
- O canvas navegável fica em https://claude.ai/artifact/NyqUy4xkwNbpiXxJw1rMmK (modo Play para clicar). Ele só abre para quem tem acesso.

O mapeamento de tela → rota está em `docs/03-telas-e-rotas.md`.
