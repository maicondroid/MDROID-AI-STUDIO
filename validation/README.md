# MDroid Studio 0.2 · Revisão de respostas locais

Windows x64, CPU, llama.cpp pelo node-llama-cpp. Sem API de inferência externa. Cada JSON da raiz registra uma execução com prompt obtido na entrada de evaluate, mensagens estruturadas, parâmetros, token de encerramento, resposta integral e tempo. O sufixo true indica memória ligada e false, desligada. O arquivo quality.mjs usa notas sintéticas irrelevantes com marcadores INDIGO e semente 42 para isolar o efeito do contexto. Os prompts com e sem essas notas devem coincidir. A interface permite variação entre gerações. A pasta iterations contém exemplos de tentativas anteriores descartadas na revisão.

## Avaliação manual do Qwen2.5 Coder Instruct 1.5B Q4_K_M

| Índice | Solicitação | Observado nos dois modos |
|---|---|---|
| 0 | Saudação | Saudação direta em português |
| 1 | 2 + 2 | Respondeu 4 |
| 2 | Órbita 360 em Unity | Código C# usa LateUpdate, RotateAround e LookAt. Referências iniciais sem uso. Requer alvo atribuído e câmera inicialmente afastada do alvo. |
| 3 | Login em Flutter | Gerou estrutura Dart com campos e botão. Mascarou também o e-mail e imprimiu uma mensagem de login sem autenticar. Exemplo de interface que precisa de revisão. |
| 4 | Erro sem detalhes | Pediu o erro e o trecho de código em vez de presumir a causa. |
| 5 | Frase original da câmera | Script C# com órbita horizontal pelo mouse e teste de alvo nulo. A variável do eixo vertical não é usada. |

Nenhuma das respostas do 1.5B reproduziu os documentos irrelevantes. A revisão do código foi estática. Não houve execução no Unity ou no Flutter. As notas de sistema para órbita em Unity e telas de acesso estão visíveis nas próprias capturas. Não há resposta pronta no caminho de inferência.

## Cobertura e reprodução

- node quality.mjs 1.5b e node quality.mjs 1.5b 5 executam o conjunto principal e a frase adicional. node review.mjs confere papéis, presença integral do pedido, início do assistant, comparação de tokens e ausência dos marcadores. As indicações textuais do script não comprovam correção de código.
- node quality.mjs 0.5b executa a comparação menor. O teste inicial de geração longa do 0.5B foi interrompido pela demora. A repetição dos casos de código foi limitada a 512 tokens. Consulte parameters em cada JSON. O 0.5B recusou explicar o erro sem detalhes. Não é recomendado para programação complexa.
- tests/template.mjs compara tokens e texto do wrapper Qwen com o Jinja de cada GGUF local usando histórico de vários papéis. O encerramento observado no 1.5B foi eogToken, com EOS 151645. O carregador avisou sobre o token de controle 128247. A comparação passou em ambos os GGUF.
- tests/system.mjs valida memória presente e ausente com uma nota relevante no SQLite/Markdown, filtra DISPLAY, confere limpeza de contexto e fluxo no Chrome. tests/context.mjs verifica limites, seleção lexical e preservação do usuário. A suíte final executou sete testes com sucesso.
- O catálogo de 3B, 7B e 14B usa arquivos únicos oficiais. Foram conferidos os nomes no repositório. Não houve inferência com esses pesos ou com Ollama.
