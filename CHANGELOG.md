# MDroid AI Studio · Histórico de alterações

## 0.2 · MDROIDStart para Windows x64 · 18/12/2026

Teste de transferência concluído de NVMe para dispositivo USB exFAT. Uma cópia isolada abriu pelo executável no novo caminho, recarregou o modelo 0.5B e recuperou tema, conversa e memória sintéticos. O teste também verificou encerramento e reparo no USB.

- Adicionado MDROIDStart.exe com ícone próprio, tela de abertura e acompanhamento das etapas de verificação, configurações, memória, modelo e servidor. O programa usa o Node fornecido em Windows e continua executando src/server.mjs. O inicializador não precisa de npm ou PowerShell.
- Adicionados MDROIDStart.bat, MDROIDStop.bat e MDROIDRepair.bat. O reparo usa Windows/Recovery.zip para repor arquivos ausentes conhecidos. Arquivos existentes são preservados. O diagnóstico testa Node, SQLite e bibliotecas.
- O Windows identifica cada cópia pela pasta, serializa as tentativas de abertura e consulta o servidor pela interface local. A porta é atribuída pelo sistema. O bloqueio SQLite permanece ativo. O log do inicializador é Logs/MDROIDStart.log.
- A abertura pelo MDROIDStart pré-carrega o GGUF salvo. A interface permanece disponível para importar ou escolher outro modelo quando o carregamento falha. A saída pelo botão de energia, fechamento da última aba ou MDROIDStop libera o motor e o banco. O procedimento anterior por npm e Windows/Iniciar.cmd permanece disponível.
- O processo de distribuição inclui o inicializador, os três BATs e este histórico. Fontes, compilação e teste ficam em launcher. O teste usa uma instalação descartável, sem acesso ao banco pessoal.
- Validação local no Windows x64 com início a frio da cópia, resposta real do Qwen por CPU, segunda execução com o mesmo PID, abertura do navegador padrão, recarga da página, encerramento automático, parada manual e recuperação de CSS ausente. A reinicialização completa do Windows ainda não foi testada.

## 0.2 · Contexto de IA

Separação de mensagens por papel, filtro de notas, histórico com limite, controles de contexto e perfis de geração. Foram adicionados o modelo Qwen Coder 1.5B e testes dos templates de conversa.
