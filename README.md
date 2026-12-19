# MDroid AI Studio · Portable Edition 0.2

## Correção de contexto

Encerre a sessão anterior e reabra o Studio. Na primeira abertura após a atualização, as mensagens existentes permanecem visíveis. Elas ficam fora do próximo prompt para evitar que respostas contaminadas continuem influenciando a conversa. Se o modelo era o Qwen 0.5B e o Qwen 1.5B está disponível, o Studio seleciona 1.5B. Os parâmetros antigos de geração são substituídos pelos padrões novos uma vez.

- Em **Modelos** ou **Memória**, alterne memória e contexto do projeto separadamente. Em **Modelos**, ajuste temperatura, Top P, Top K, penalidade de repetição, contexto e saída por modelo. Os padrões são 0,2, 0,9, 40, 1,1, 8192 e 4096. Pouca RAM livre reduz os dois últimos para 4096/2048 ou 2048/1024. A janela é conferida contra o limite do GGUF carregado.
- **Conversa limpa** inicia Chat sem anexo nem histórico e deixa as duas opções desativadas até você reativá-las. **Limpar contexto** mantém mensagens visíveis e descarta turnos anteriores para o próximo envio. Uma nova conversa comum mantém as opções atuais.
- **Ver contexto** abaixo da resposta mostra as mensagens e parâmetros das últimas 12 gerações da sessão. No llama.cpp mostra também o texto reconstruído dos tokens de entrada. No Ollama mostra a requisição estruturada, pois o serviço externo aplica seu próprio template. Esses diagnósticos de usuários ficam em RAM.
- O motor mantém o pedido completo. Se faltar espaço reduz o orçamento de saída e recusa pedidos que não cabem com uma margem mínima. Descartam-se pares antigos de perguntas e respostas e trechos auxiliares antes de comprometer a solicitação. A estimativa do Ollama usa bytes e não conhece o tokenizer do servidor.
- O projeto usa busca lexical. Arquivos de memória padrão são excluídos da recuperação automática de código. O anexo selecionado manualmente ainda pode entrar no prompt. Orientações de sistema cobrem pedidos sem detalhe de erro, órbita em Unity e proteção de credenciais. As respostas continuam sendo geradas pelo modelo.

Na árvore de desenvolvimento, rode `node quality.mjs 1.5b` para reproduzir os cinco pedidos com notas de teste ativadas e desativadas. `node quality.mjs 1.5b 5` testa a frase original da câmera. `node review.mjs` confere os registros JSON de validation. A revisão de relevância e a compilação de código requerem verificação adicional. Os testes usam semente 42. A sessão comum não fixa a semente.

MDroid Tech · Português do Brasil · Prévia funcional para uso local

## Comece aqui

No Windows, clique duas vezes em **MDROIDStart.exe** na mesma pasta em que usava o Studio. Quem usava npm deve abrir o executável da raiz. Quem usava a distribuição deve abrir o de **dist/MDroid-AI-Studio**. Cada cópia usa seus próprios dados. Se ainda houver uma sessão da versão antiga, encerre-a pelo botão de energia antes da primeira abertura.

| Sistema | Como abrir | Validação |
|---|---|---|
| Windows x64 | Dois cliques em `MDROIDStart.exe` | Inicialização, navegador padrão, CPU, fechamento e transferência para USB testados |
| Linux x64 | `sh Linux/Iniciar.sh` | Runtime e bibliotecas incluídos, sem teste nativo |
| macOS Intel ou Apple Silicon | `sh macOS/Iniciar.command` | Seleção por arquitetura, sem teste nativo |

O Studio precisa de um navegador moderno, de uma pasta gravável e de permissão para executar binários. O executável Windows x64 usa o .NET Framework 4.x do Windows e o Node incluído. Não requer console, npm, privilégios de administrador ou instalação de um serviço. O executável não tem assinatura digital. Políticas do sistema podem bloquear a execução em unidades externas.

### MDROIDStart no Windows

O inicializador localiza a própria pasta, confere componentes e inicia o mesmo servidor usado por npm start. Os percentuais indicam etapas concluídas. O navegador padrão abre após a confirmação do servidor local. O último GGUF disponível é pré-carregado. Se não houver modelo ou o carregamento falhar, a central de modelos permite corrigir a seleção. A integração com Ollama continua opcional e limitada à sessão.

| Arquivo | Uso |
|---|---|
| MDROIDStart.exe | Abre a tela de inicialização e executa o Studio em segundo plano. Um segundo clique reutiliza o servidor. O navegador pode limitar o foco da aba. |
| MDROIDStart.bat | Chama o executável e sai. |
| MDROIDStop.bat | Solicita a parada da cópia desta pasta. A geração em curso é interrompida e o download é pausado. Aguarda operações protegidas. |
| MDROIDRepair.bat | Com o Studio fechado, confere componentes e bibliotecas. Recria pastas necessárias e repõe somente arquivos ausentes disponíveis em Windows/Recovery.zip. |

O reparo cobre o runtime Node, fontes do servidor, interface compilada e package.json. Não substitui arquivos existentes, não reinstala node_modules e não baixa modelos. Para recuperar um arquivo danificado, guarde a versão atual com outro nome antes de reparar. Consulte Logs/MDROIDStart.log. Se o próprio executável estiver ausente, recupere-o da distribuição.

Um mutex por pasta evita lançamentos simultâneos. O Windows escolhe uma porta livre em 127.0.0.1. Um registro temporário no diretório temporário do usuário permite localizar a sessão e é retirado no encerramento normal. Não compartilhe esse registro ou a URL. O navegador acompanha as abas da sessão. Após o fechamento da última aba, o servidor iniciado pelo executável aguarda cerca de 10 segundos antes de encerrar. Se o navegador falhar sem avisar o servidor, a sessão pode levar até cinco minutos para expirar. O navegador pode suspender abas inativas e provocar o mesmo encerramento. O botão de energia e o BAT de parada permitem sair explicitamente. O navegador do usuário nunca é encerrado à força.

Para transferir, encerre o Studio e copie a pasta inteira da edição usada. Copiar só o EXE ou só a pasta Windows não leva modelos e dependências. Para recompilar no ambiente de desenvolvimento Windows, execute launcher/build.ps1 após atualizar public e antes de node package.mjs. O script gera o ícone, compila a aplicação gráfica com o compilador do .NET Framework e cria o pacote de recuperação. Consulte também CHANGELOG.md.

O pacote inclui Node 24.15.0, llama.cpp por node-llama-cpp, a interface compilada e os modelos Qwen2.5 Coder 0.5B e 1.5B Instruct Q4_K_M. Não é preciso instalar npm, definir chaves de API ou assinar um serviço. O Studio usa um servidor em 127.0.0.1 e não exige internet para os modelos incluídos. Não há telemetria da aplicação. O navegador e ferramentas externas têm suas próprias políticas.

1. Abra **Nova conversa** e envie uma pergunta com Enter. Shift+Enter quebra a linha. O quadrado interrompe a geração. Use os controles abaixo da última resposta para copiar ou regenerar.
2. Anexe um arquivo pelo clipe antes de enviar. O índice guarda o texto extraído por espaço e nome. Reanexar o mesmo nome substitui o texto indexado. Para outra pergunta sobre o mesmo documento, anexe-o de novo. Aceita texto UTF-8, código, TXT, MD, JSON, SQL, CSV, XML, DOCX e PDF com texto. Limite de 12 MB. Não faz OCR e não interpreta imagens.
3. Selecione o modelo no topo. Em **Modelos**, altere parâmetros e saia do campo para salvar. A velocidade inclui carregamento e processamento da entrada. A RAM mostra o uso do sistema. O backend e a VRAM aparecem quando o motor informa esses dados.
4. Em **Memória**, edite as notas e clique em Salvar. TASKS permite adicionar e marcar tarefas. Salve após marcar. Cada nota pode ser exportada ou apagada. A recuperação seleciona até duas linhas curtas relacionadas de MEMORY e, com projeto habilitado, PROJECTS e TASKS. DISPLAY, CHANGELOG e ROADMAP ficam fora da recuperação automática.
5. Para encerrar, pause transferências, aguarde a geração ou interrompa-a e use o botão de energia no rodapé do menu. Aguarde o fim do processo antes de ejetar. O início manual por npm ou Windows/Iniciar.cmd mantém o servidor aberto ao fechar a aba.

## Modelos e desempenho

O modelo pequeno é adequado para verificar a instalação. Pode errar contas, gerar código incorreto ou ignorar o formato de propostas. Revise o resultado. Em computadores com RAM suficiente, experimente um modelo maior de instruções para programação. Use **Modelos** para baixar um Qwen Coder do catálogo via Hugging Face. Cada download exige um clique. Para retomar, clique de novo na mesma entrada. A retomada usa HTTP Range quando o servidor permite. A transferência parcial fica em Models com extensão .part. A estimativa de RAM é aproximada e depende do contexto, do sistema e de outros programas.

Também é possível copiar um GGUF confiável para Models com o Studio fechado ou importá-lo na interface. A importação pelo navegador usa um arquivo temporário e pode precisar de espaço dobrado. Use nomes simples sem acentos. Qwen, DeepSeek, Llama, Gemma, Mistral e Phi dependem da variante, do template e do suporte da versão do llama.cpp. Confira licenças e hashes antes de importar. O Studio confere o cabeçalho e fixa os hashes dos arquivos de 0,5B e 1,5B do catálogo. Não autentica outros pesos.

SHA-256 do [GGUF 1.5B](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF) cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046. SHA-256 do GGUF 0.5B `1d9614638d18024d0fbb36575a15f1302a3adf044df10345688ec4f6e1c4ff32`. Origem [Qwen2.5 Coder](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF). Licenças em licenses e nos pacotes de node_modules. Revise os termos dos binários e modelos antes de redistribuir.

CPU é o padrão. **GPU automática** tenta um backend disponível na próxima geração. O pacote inclui CUDA e Vulkan no Windows x64, Vulkan no Linux x64 e Metal no Mac ARM64. AMD depende de Vulkan e dos drivers. No Linux, use o runtime com glibc compatível. Se falhar, volte à CPU. No Mac ARM64 o pacote usa o backend Metal. O contexto inicial depende da RAM livre. Econômico seleciona CPU, 1024 de contexto e 256 de saída. O motor reserva a saída configurada quando o pedido cabe. Liberar memória descarrega o modelo.

Ollama é opcional e externo ao pacote. Instale modelos locais no próprio Ollama e use Conectar ao Ollama local na sessão. A integração consulta 127.0.0.1 na porta 11434 e filtra entradas remotas conhecidas. Mantenha o Ollama em modo somente local. O armazenamento desse serviço é independente da pasta portátil.

## Abrir Projeto · arquivos originais

Feche a sessão anterior e abra **MDROIDStart.exe** na raiz atualizada. Clique em **Abrir Projeto** e escolha a pasta no seletor nativo. No Windows, o seletor também permite criar uma pasta. Confira o caminho na lateral antes de autorizar ações. A lista de projetos mantém os vínculos recentes. O Studio tenta reabrir o último e monitora apenas o ativo. Para uma unidade movida, selecione o vínculo e use **Espaço de trabalho → Relocalizar**. Verifique a identidade da pasta antes de confirmar. O vínculo preserva conversas, notas e histórico.

### Fluxo de trabalho

1. Escolha **Chat** para conversar sem editar ou **Analisar** para investigar arquivos. **Editar** habilita propostas. **Agente** também propõe comandos e testes. O modo anterior **Programador** continua disponível.
2. Digite a tarefa no chat ou diretamente no espaço de trabalho. Clique em **Enviar tarefa**. Autorize a leitura uma vez ou durante a sessão. A autorização termina quando o projeto ou o modo muda. O seletor de pasta autoriza a indexação e a abertura manual. A autorização de leitura da IA é separada.
3. Revise o plano e as diferenças. Os botões aceitam ou rejeitam propostas individuais. **Aprovar todas** processa em sequência. Movimentação, exclusão, restauração e comandos pedem confirmação adicional. Uma autorização vale para um único plano por até 15 minutos. Um conflito exige nova revisão. O lote pode ficar parcialmente aplicado se uma etapa falhar.
4. No editor CodeMirror, use Ctrl + F para pesquisar e **Revisar edição** para preparar a gravação. O explorador oferece busca por nome, consulta lexical por símbolos e conteúdo, imagens, criação de pastas e arquivos e movimentação por novo caminho. O monitor atualiza o índice dos arquivos afetados e informa conflitos em arquivos abertos. Renomeações externas aparecem como remoção e criação.
5. A área de atividade registra leituras, propostas, comandos e resultados. O agente pode propor testes conforme a tecnologia detectada. Com leitura autorizada na sessão, uma falha em proposta do agente pode gerar até duas reanálises. Toda nova mudança exige outra revisão.

### Proteção e limites

- Os originais ficam na pasta selecionada. O cadastro usa caminho relativo quando possível e registra a identidade da pasta. O Studio guarda PROJECT.md, MEMORY.md, TASKS.md, CHANGELOG.md, ROADMAP.md e DISPLAY.md sob Memory por identificador. PROJECTS.md continua disponível por compatibilidade.
- A leitura filtra caminhos, links, credenciais conhecidas, pastas pesadas e regras de .gitignore e .mdroidignore. O índice usa FTS5, até 40 mil entradas e cerca de 80 milhões de caracteres na carga inicial. Textos UTF-8 têm limite de 1 MB e imagens de 12 MB. Mudar as exclusões ou reabrir um projeto reconstrói o índice. A pesquisa de símbolos é textual, sem análise semântica de dependências. A árvore é compartilhada com o editor. O modelo recebe trechos selecionados.
- O protocolo usa JSON com gramática no llama.cpp ou modo JSON no Ollama local. O servidor valida ações e limita cada rodada a oito etapas e dez propostas por resposta. Conteúdo do projeto é dado não confiável. O modelo só pode propor comandos cadastrados. Revise especialmente diffs que substituam arquivos inteiros, pois o contexto pode omitir trechos.
- O terminal executa processos por comando, sem sessão interativa persistente. PowerShell, CMD e Bash aceitam entrada manual com aprovação. Testes e builds usam ferramentas instaladas no sistema. A execução inicia na raiz do projeto e pode durar até dez minutos. **Não há isolamento do sistema operacional para subprocessos.** Um comando autorizado pode acessar rede, segredos e arquivos externos. Examine scripts, wrappers e dependências antes de confirmar. Não digite credenciais no terminal.
- Backups individuais precedem a gravação. O histórico permite desfazer e restaurar. Antes de comandos, um checkpoint guarda até 50 MB de texto elegível. Para restaurar um arquivo específico use **Backups e ações**. Não há reversão completa dos efeitos de um processo. Índices, logs e cópias locais ficam sem criptografia.
- Cenas, prefabs, .asset e .meta são protegidos contra escrita direta. Use o Unity Editor para alterações serializadas. Ainda não há extensão do Editor. Para EditMode e PlayMode, Unity precisa estar no PATH. Os atalhos Gradle usam o wrapper do projeto em modo offline. Flutter exige o SDK e dependências locais. Compilações dependem do ambiente.

## Importação anterior em Meus Projetos

Em **Meus Projetos**, informe um nome e o caminho absoluto de uma pasta externa ao Studio, ou deixe o caminho vazio para criar. O Studio cria uma cópia filtrada em Projects com identificador único. Selecione outro espaço no menu para alternar. O original permanece intacto. A cópia seleciona extensões de texto e ignora links, arquivos ocultos, credenciais reconhecidas, binários, pastas geradas e arquivos acima de 1 MB. Limites de 5.000 arquivos e 50 milhões de caracteres. A cópia pode não incluir todas as dependências de build ou o histórico Git original. Reindexar atualiza a cópia local.

- **Chat** conversa com histórico, notas pessoais e anexo explícito.
- **Programador** inclui trechos relacionados do projeto quando habilitado. Cite nomes de classes e funções. A busca FTS5 usa palavras, prefixos e classificação lexical. Os manifestos podem ser abertos para examinar dependências.
- **Agente** no painel anterior de projetos importados permite propor um arquivo completo em JSON, por exemplo `{"file":"src/soma.js","body":"export const soma = (a,b) => a+b"}`. Em Meus Projetos, abra a proposta detectada ou preencha o editor. Selecione um comando opcional. Revise o plano e o diff, depois autorize explicitamente. Cada aprovação vale uma vez durante cinco minutos. Arquivos que mudaram desde a revisão exigem outro plano.

O Studio analisa o projeto, guarda backup antes da escrita, grava o arquivo, confere a leitura e verifica sintaxe de JS e JSON quando aplicável. Os testes do projeto exigem seleção explícita. Resultados ficam no histórico, em Logs e no CHANGELOG. Para desfazer uma edição, abra o histórico, prepare a restauração e confirme o novo diff. A restauração recusa sobrescrever alterações posteriores. Para arquivos recém-criados ela remove o arquivo e pode deixar pastas vazias.

**Use apenas projetos confiáveis.** Os comandos fixos incluem status, diff e init do Git e testes de Node, Python e Rust. Instale os respectivos utilitários quando necessários. Testes executam código com permissões do usuário e podem acessar a rede, criar subprocessos e modificar arquivos externos. Não há sandbox de sistema. O backup .project.json antes do comando contém os textos aceitos pelo filtro. A restauração automática cobre somente edições individuais feitas pelo Studio. Efeitos de comandos precisam de revisão e eventual restauração manual. O limite de tempo é de 60 segundos para o processo principal.

Filtros de segredos são heurísticos. Confira arquivos e logs antes de importar. SQLite, memórias, backups e logs ficam sem criptografia. Excluir uma conversa não apaga índices de anexos, backups ou logs. Proteja a unidade. Não use o sistema para executar conteúdo não confiável.

## Portabilidade e arquitetura

Copie a pasta inteira MDroid-AI-Studio com o processo encerrado. Mantenha node_modules, public, src, Models, Windows, Linux e macOS. Os dados são relativos à raiz. Database/studio.sqlite contém preferências, conversas, projetos e índice. Database/session.sqlite mantém exclusão entre instâncias. Memory separa as notas por espaço. Projects, Logs e Backups guardam cópias, ações e versões. Conversations, Config, Documents e Engines estão reservadas para extensões. O navegador poderá manter histórico no computador hospedeiro.

A camada de inferência fica em src/engine.mjs, o catálogo em download.mjs, persistência e leitura em storage.mjs, permissões e diffs em projects.mjs e o servidor em server.mjs. A interface é React/TypeScript em ui. Nesta versão o Node substitui Rust/Tauri. Os inicializadores usam o navegador padrão. Não há instaladores nativos.

Para desenvolvimento, na raiz dos fontes com Node 24, use `npm ci`, `npm run build`, `npm start`, `npx tsc` e `npm test`. Instale as dependências antes de desconectar a rede. O teste de inferência precisa de um GGUF em Models. Para o teste de navegador defina BROWSER_TEST=1 com Chrome disponível. No Windows, prepare.ps1 baixa runtimes Unix e bibliotecas para dist/runtime. Depois execute `node package.mjs` com o GGUF incluído em Models. Use uma saída limpa para distribuir. Nunca distribua uma pasta com dados de usuário.

## Validação e limites da versão 0.1

- Windows x64, Node 24 e Chrome local. Build, TypeScript, inferência real por CPU, streaming, regeneração, interrupção, histórico e memória após cópia para outra raiz e reinício. O servidor de teste bloqueou conexões TCP externas via Node. A interface foi exercitada também com largura de 390 pixels.
- Testados importação filtrada, pesquisa, anexos TXT e DOCX, recusa de caminhos e comandos inválidos, autorização de uso único, edição, criação, verificação de JS, Git init, backup e restauração. Corrigidos retorno da rolagem automática no Chrome e inclusão indevida de logs técnicos no contexto do Chat.
- O teste de Vulkan nesta máquina falhou na inicialização e o motor respondeu pela CPU. O carregador do Qwen informou um ajuste de token de controle. A resposta do modelo pequeno variou quando havia registros técnicos no contexto.
- Pendem testes com rede fisicamente desligada, reinicialização completa do Windows, macOS, Linux, GPU acelerada, Ollama, PDF, retomada do catálogo e outros GGUF. Também faltam instaladores assinados, monitor de utilização percentual da GPU, análise semântica de dependências, chat multimodal, isolamento de comandos e automação de múltiplas etapas com revisão. Voz, plugins, MCP e provedores online ficam para versões futuras.



## MDroid Image Studio · Windows x64

Feche a sessão antiga e abra MDROIDStart.exe. Escolha **MDroid Image Studio** na lateral ou **Imagem** no chat. Pedidos como “Crie um ícone para meu aplicativo” abrem o formulário. Revise o texto e clique em **Gerar imagem**. Se o roteamento errar, escolha a ferramenta manualmente. SD 1.5 costuma interpretar melhor prompts em inglês.

Esta instalação já recebeu ComfyUI, Python 3.12, PyTorch CPU, SD 1.5 e U2NetP. Para preparar uma cópia sem esses componentes, instale Git e uv e execute MDROIDImageSetup.bat com internet. O instalador reúne os comandos da preparação local e ainda requer validação em instalação limpa. O pacote de distribuição não leva os pesos, fotos ou motor. A [ficha do SD 1.5](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5) indica CreativeML Open RAIL-M. Verifique os termos de cada modelo e extensão antes de redistribuir.

- Comece com CPU e 384 × 384. Dez etapas levaram cerca de 70 segundos para gerar uma imagem após iniciar o motor. Aumente as etapas para buscar mais detalhe. O modo econômico libera o GGUF antes da geração e encerra o motor ao concluir. Fora dele, o prazo de inatividade é de dois minutos. Cancelar encerra o processo local.
- Para editar, envie PNG, WebP ou JPEG. A entrada é ajustada a múltiplos de oito com até 2048 pixels por lado. Em **Máscara**, pinte o que pode mudar. Para manter o rosto original, deixe-o fora da pintura. **Expandir** acrescenta margens. **Remover fundo** usa U2NetP e preserva transparência em PNG e WebP. JPEG usa fundo branco.
- Modelos GGUF continuam em Models. Gerencie pesos .safetensors em Image, LoRA, ControlNet, Upscale, Vision e Adapter pelo painel de imagens. O download exige link público direto do Hugging Face. A estimativa de RAM por tamanho é indicativa. Uma licença desconhecida exige conferência na origem.
- SDXL e FLUX exigem checkpoints completos com encoders e VAE compatíveis. Para FLUX, marque a opção correspondente. ControlNet recebe o mapa preparado. IP-Adapter exige ComfyUI_IPAdapter_plus, pesos e CLIP Vision correspondentes ao preset. Ampliação exige um modelo compatível. Esses componentes opcionais não foram instalados ou validados nesta entrega.
- A instalação CPU não inclui aceleração AMD. O [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) oferece Vulkan como alternativa para futura integração. A versão preparada do ComfyUI não expõe --directml. Não desmarque CPU sem configurar antes um runtime GPU compatível.

O servidor inicia o motor na interface local 127.0.0.1, porta 18288, somente quando solicitado. Consulte Logs/image.log. Para transportar, feche o aplicativo e copie a pasta completa, incluindo Engines/Image, Models, Images, Config e Workflows. Use um sistema de arquivos que aceite o checkpoint de 4.265.146.304 bytes. Os caminhos de modelos são reconstruídos na inicialização. As referências e os prompts ficam no disco local, inclusive em arquivos de fluxo e nas saídas do ComfyUI.

### Validação

Os scripts validation/image-local.mjs, validation/image-browser.mjs e validation/image-mask.mjs executam nessa ordem com Node, Chrome e o motor preparado. Os testes de geração escrevem imagens, histórico e configuração na pasta corrente. Use uma cópia para não alterar preferências pessoais.

## 2026-12-18 · Resultados do MDroid Image Studio

ComfyUI local em CPU e SD 1.5 geraram um retrato sintético e um ícone em 384 × 384. A edição livre alterou o rosto. U2NetP removeu o fundo. Na troca da cidade por montanhas, a composição final manteve os 20.580 pixels protegidos idênticos e alterou 125.833 pixels da área editável em mais de dez níveis de cor. Há artefatos nas bordas. A medição não avalia reconhecimento facial.

O Chrome abriu a ferramenta pelo chat, exportou arquivos com assinaturas PNG, JPEG e WebP e reabriu o resultado para edição. Compilação, TypeScript e os oito testes existentes passaram. O teste do aplicativo usou duas pastas locais. O navegador de teste bloqueou pedidos externos e o ComfyUI usou modo offline. Faltam testes de desconexão física, unidade externa, foto real autorizada, IP-Adapter, demais pesos opcionais e aceleração AMD. A cópia MDROIDStart-Image.exe foi compilada porque MDROIDStart.exe estava em uso. A abertura pelo executável novo ainda não foi validada.

## 2026-12-18 · MDroid AI Agent

Abrir Projeto vincula uma pasta original ao Studio. O espaço de trabalho inclui CodeMirror, explorador, monitor por diretório, pesquisa FTS5, ferramentas locais, revisão de diferenças, checkpoints, restauração e terminal com aprovação. O protocolo JSON usa os motores locais de texto. Os fluxos anteriores de importação, chat e imagem foram mantidos.

### Evidências em Windows

- npm test passou nos nove testes. tests/workspace.mjs usou um projeto separado, conferiu o disco depois das operações, bloqueou caminhos externos e uma junção, testou conflito, patch, rejeição, backup, restauração, execução Node e CMD, cancelamento e isolamento entre projetos.
- validation/workspace-browser.mjs usou o seletor nativo com uma pasta de teste pré-selecionada. O Chrome confirmou o caminho, aprovou a edição no CodeMirror e detectou uma mudança externa.
- validation/workspace-model.mjs executou o Qwen 2.5 Coder 1.5B GGUF local. O modelo propôs trocar 41 por 42 em answer.js. O teste verificou o original antes de aprovar e o resultado depois, com saída zero na verificação de sintaxe.
- validation/workspace-real.mjs recebeu os caminhos de projetos Android e Unity. Leu AndroidManifest.xml e AnimByMatias.cs, comparou o conteúdo com o disco e encontrou seis trechos em cada pesquisa. Os projetos permaneceram em modo de leitura. Não foram executados builds, testes Unity ou tarefas Gradle nesses projetos.
- validation/workspace-launch.mjs verificou MDROIDStart.exe em uma cópia temporária, reutilização do servidor, inferência, encerramento e reparo. TypeScript e a compilação da interface passaram.
- Os testes locais de projeto e modelo bloquearam conexões TCP externas no Node. A verificação não equivale a desligar a rede do computador nem isola subprocessos. Ainda faltam testes com uma unidade externa física, Ollama, Flutter, Bash, outros sistemas operacionais e tarefas longas de correção automática.
