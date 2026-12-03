# WhiteboardStruct

### Localizar no quadro

Use a lupa **Localizar no quadro**, ou Ctrl+F com foco no quadro, para buscar
textos, notas, fontes de equações, nomes de etapas, rótulos de ligações, descrições
de imagens e tópicos dos mapas. A busca ignora maiúsculas e acentos: `secao`
encontra `Seção`. Cada resultado mostra seu tipo, contexto e um trecho original.
Ligações de mesmo rótulo têm numeração e nomes das extremidades para distingui-las.

Clique num resultado para enquadrá-lo com realce temporário. Anterior/Próximo,
Enter/Shift+Enter, F3/Shift+F3 ou as setas no campo percorrem as ocorrências.
Editar, excluir ou desfazer atualiza a lista; os destinos permanecem ligados aos
IDs dos objetos, inclusive após mover ou renomear as formas de uma ligação.
Listas longas mostram até cem itens por vez, e a navegação alcança todos.

Esc ou Fechar restaura o enquadramento, a ferramenta e a seleção anterior ainda
existente, sem desfazer edições realizadas durante a busca. Um tópico recolhido
pode ser revelado temporariamente; seu caminho aparece no resultado e a expansão
não é gravada no documento. O realce e o painel ficam fora do `.wbs`, PNG e histórico.
Esta entrega não altera o formato do arquivo.

Ctrl+F dentro de um campo mantém seu comportamento normal. Com foco em um tópico
do mapa, o atalho conserva a busca específica de tópicos já existente; a lupa
abre a busca geral do quadro. A apresentação mantém seus controles próprios.

### Criar etapas de um fluxograma

A paleta **Fluxograma** conserva Processo, Decisão e Início/fim e acrescenta
**Entrada/Saída** e **Documento**, identificados por nome e silhueta. Os botões
aceitam Tab e Enter/Espaço. As duas formas novas têm área de texto e portas que
seguem o contorno, também nas miniaturas e no PNG. São guardadas no `.wbs` v13;
os arquivos v1–v12 continuam aceitos.

Temas do mapa mental usam cores, formas e símbolos nomeados para distinguir Dados,
Hipóteses e Verificação também em escala de cinza. Em **Aparência e disposição**,
escolha um tema, altere cores e forma do tópico selecionado, copie e cole aparência
ou restaure o estilo herdado. As exceções locais prevalecem sobre o estilo do ramo,
que prevalece sobre o tema. Um contorno acompanha os descendentes visíveis e se
ajusta ao recolher ou mover tópicos. A aparência fica no `.wbs` v14.

Selecione uma forma para mostrar quatro alças **Próxima etapa**. Clique, ou
foque uma alça e pressione Enter/Espaço, escolha a forma vizinha e confirme o
rótulo com Ctrl+Enter. A etapa e a ligação entram juntas no histórico. O caminho,
traço, cor e pontas escolhidos para a ligação acompanham as próximas etapas;
a escolha do caminho também aparece no seletor da nova forma.

Arraste uma alça para um espaço vazio para antecipar a posição e escolher a
nova forma ali. Arraste sobre uma forma existente para ligá-la sem duplicar o nó.
A prévia distingue os dois resultados. A nova etapa não fica sobre sua origem.
Esc ou Cancelar no seletor preserva o quadro e devolve o foco; uma operação de
Desfazer retira a forma recém-criada e sua seta. Edições posteriores do rótulo
continuam sendo ações próprias do histórico.

### Caminhos, curvas e rótulos de conexões

Selecione uma seta para abrir o painel **Conexões**. Escolha o caminho Reto,
Ortogonal ou Curva, o traço Contínuo ou Pontilhado e as pontas inicial/final
independentes. O rótulo pertence à própria ligação; apagar o campo remove apenas
o texto. Duplo clique no rótulo ou Enter na seleção leva ao campo de edição.
Enter aplica, Esc cancela o texto e Ctrl+S também confirma o campo antes de salvar.

Uma alça amarela ajusta a dobra ou o ponto de controle da curva, com prévia e
uma única edição no histórico ao soltar. Esc cancela. Com a alça focada, use as
setas (Shift aumenta o passo), ou preencha Ajuste horizontal/vertical no painel.
Restaurar percurso remove o ajuste manual. A posição do rótulo é editável em
porcentagem do comprimento do caminho; uma margem de fundo mantém o texto legível.

O caminho ortogonal usa segmentos horizontais/verticais e contorna os dois nós
extremos, incluindo portas voltadas para lados opostos e nós próximos. O ajuste
manual é relativo ao meio das pontas e é conservado ao mover/reconectar as formas;
um ponto sobre um nó é deslocado até uma região externa. Outros objetos do quadro
não são tratados como obstáculos nesta entrega. Formas sobrepostas devem ser
separadas para haver espaço de passagem entre elas.

O `.wbs` v12 preserva estilo, curva/dobra, pontas e rótulos; v1–v11 continuam
aceitos e as setas antigas mantêm seu desenho. Seleção, minimapa, miniaturas e PNG
usam o mesmo percurso, incluindo rótulos e cabeças nas duas extremidades.

### Portas e reconexão de setas

Em **Fluxograma → Conectar**, escolha uma porta Norte, Leste, Sul ou Oeste da
origem e depois uma do destino. Os círculos aceitam clique, toque e Enter/Espaço
com foco pelo teclado. Clicar no centro das formas conserva a ancoragem automática
das setas antigas. A prévia acompanha o ponteiro; Esc cancela e devolve o foco à
forma de origem, sem alterar a ligação anterior.

Com uma seta selecionada, arraste a alça da origem ou do destino para outra porta
ou forma. Soltar no vazio ou Esc cancela. Para fazer a mesma edição sem arrastar,
use os campos **Forma de origem/destino** e **Porta de origem/destino** do painel
Conexões. Cada alteração concluída pode ser desfeita. Excluir uma forma também
retira suas ligações; desfazer restaura o conjunto. Ligações protegidas por duas
formas bloqueadas permanecem imutáveis.

Portas explícitas são guardadas no `.wbs` v11. Arquivos v1–v10 continuam aceitos;
as ligações sem portas permanecem automáticas. Movimento e redimensionamento
recalculam as pontas na borda do retângulo, elipse ou losango. O histórico, a
cópia entre quadros, as miniaturas e o PNG preservam essa geometria.

### Recortar, girar e descrever imagens

Selecione uma imagem e use **Editar imagem**, Enter ou duplo clique. Arraste os
cantos sobre o original ou informe o recorte em porcentagem. A prévia mostra o
giro em quartos de volta. **Aplicar imagem** confirma uma edição no histórico;
Cancelar conserva a imagem anterior. **Restaurar imagem original** remove recorte
e giro, mantendo o arquivo incorporado. Os ajustes mantêm o centro da imagem.

O texto alternativo é editável no mesmo painel. Recorte e giro aparecem no quadro,
na seleção, nas miniaturas e no PNG. O `.wbs` v10 grava somente os ajustes e preserva
os bytes originais. Duplicações no mesmo quadro compartilham uma mídia, mas têm
recortes, giros e descrições independentes. Arquivos v1–v9 permanecem aceitos.

### Equações editáveis

Use **Equação** (Q), clique no quadro e edite a fonte LaTeX. Fração, Raiz e
Potência inserem exemplos editáveis. A prévia é local; uma fonte incompleta ou
inválida permanece no editor com diagnóstico, sem substituir a última equação
válida. Cancelar conserva o quadro. Duplo clique, Enter na seleção ou Editar
equação reabrem a fonte. É possível mover e redimensionar proporcionalmente,
copiar entre quadros e desfazer. Não há avaliação numérica ou simbólica.

O `.wbs` v9 guarda fonte, tamanho, cor e dimensões; o desenho é regenerado ao abrir.
Arquivos v1–v8 continuam aceitos. Tela, miniatura e PNG usam SVG autônomo com os
caracteres incorporados. O renderizador MathJax 3.2.2 (Apache-2.0) é empacotado em
um módulo separado, carregado apenas quando necessário, sem CDN ou serviço externo.
São habilitados os pacotes TeX base/AMS, com limites de fonte, macros e cache.

### Régua e retas

O botão **Régua** mostra uma borda móvel, graduada em unidades do quadro.
Arraste a alça inicial para mover e a final para girar. Com a alça focada, use
as setas para mover ou girar; Shift aumenta o passo. O ângulo também pode ser
editado em graus, com encaixe opcional a 15°. **Recolher régua** libera a tela.

Um gesto de caneta ou marca-texto iniciado a até oito pixels da borda e dentro
do comprimento da régua projeta a tinta sobre essa direção durante toda a passada.
Gestos iniciados fora dessa faixa continuam livres. Começar o traço com **Shift**
desenha uma reta horizontal, vertical ou diagonal a 45°. Só a tinta resultante
entra no histórico e no `.wbs`: a régua é temporária. A geometria é mantida após
alterar o zoom ou reabrir o arquivo. A conferência automatizada cobre mouse e
eventos simulados de caneta; não substitui um ensaio com mesa digitalizadora física.

### Borracha por trecho

No editor, selecione **Borracha** e escolha **Objeto** (comportamento anterior) ou
**Trecho**. O diâmetro do cursor é expresso em unidades do quadro e acompanha o zoom.
Trecho corta a tinta ao longo da passada inteira, inclusive entre eventos distantes;
textos, imagens e o papel das notas permanecem intactos. Tinta vinculada à nota é
cortada em suas coordenadas locais, mantendo o vínculo. Objetos e grupos com um
membro bloqueado ficam protegidos. Uma passada corresponde a uma ação de desfazer.

Fragmentos preservam cor, espessura, pressão, opacidade e grupo. O primeiro conserva
o ID anterior e os demais recebem novos IDs, mantidos no salvamento. Pontas de seta
ficam nas extremidades originais: o corte não cria uma nova cabeça de seta. A ponta
apagadora da caneta usa o modo escolhido e devolve a ferramenta anterior ao terminar.
Os eventos de caneta são cobertos por simulação; ensaio em equipamento físico é separado.

### Alinhar, distribuir e encaixar

Na ferramenta Selecionar, use **Alinhar e distribuir** para alinhar bordas ou centros.
Distribuir exige três unidades e iguala os vãos livres, mantendo os extremos fixos
(se não houver espaço suficiente, os vãos podem ser negativos). Cada grupo conta
como uma unidade; objetos e grupos com bloqueio ficam fora dos alvos e do movimento.
As setas continuam vinculadas às formas. Uma ação de desfazer restaura o arranjo.

**Encaixe** é opcional: durante o arraste mostra bordas, centros e grade em guias
temporárias, sem acrescentar objetos ao arquivo. A tolerância é de seis pixels de
tela, convertida pelo zoom; **Alt** suspende o encaixe durante o gesto. A grade usa
passo do fundo (24 unidades por padrão), independentemente da câmera.

### Fundos do quadro

No botão **Fundo do quadro**, escolha liso, pautado, pontilhado ou quadriculado,
cor da superfície e passo de 4 a 512 unidades do documento. A amostra permite
conferir antes de aplicar; Cancelar conserva o fundo atual. Fundo e preferência
de encaixe são salvos no `.wbs` v7, inclusive nas miniaturas e na exportação PNG
com fundo do quadro. Os leitores antigos precisam ser atualizados para abrir v7.

Arquivos antigos com grade desligada continuam lisos; os demais conservam os
pontos e o passo padrão. O padrão acompanha a origem em coordenadas negativas.
Em zoom afastado, linhas secundárias podem ficar ocultas para reduzir a densidade;
o encaixe continua usando o passo lógico escolhido, inclusive no fundo liso.

Quadro branco infinito do OpenStruct para aulas, reuniões e apresentações. O editor e os arquivos funcionam localmente. O aplicativo usa React, TypeScript, Vite e Tauri 2.

Instale ou atualize pelo **Struct Launcher**. A distribuição oficial oferece instalador NSIS por usuário para Windows x86_64 e AppImage para Linux x86_64. [Opções de instalação](https://www.openstruct.com.br/apps/whiteboardstruct#instalar) · [Notas da versão 0.2.0](.github/release-notes/v0.2.0.md)

## Usar o quadro

1. Na abertura, confirme a pasta dos quadros ou escolha outra. No desktop, a sugestão inicial é `Documentos/WhiteboardStruct`. O aplicativo lembra a última pasta e oferece a troca na biblioteca.
2. Clique em **Novo quadro**, abra um quadro salvo ou use o modelo editável **Roteiro de aula**. Clique no título para renomear.
3. Desenhe com a caneta e o marca-texto. Escolha uma cor da paleta ou uma cor personalizada, ajuste o traço e use a borracha para apagar objetos. Clique com a ferramenta Texto para escrever. Um duplo clique na seleção permite editar textos e rótulos.
4. Em **Fluxograma**, escolha Processo, Decisão ou Início / fim e clique no quadro. Para ligar duas formas, escolha **Conectar** e clique na origem e no destino. A seta acompanha as formas quando são movidas.
5. Use **Inserir imagem**, arraste um arquivo para o quadro ou cole uma imagem com **Ctrl+V**. Clique para selecionar objetos, arraste uma área vazia para seleção retangular, use **Shift+clique** para alternar objetos ou ative **Laço de seleção**. A tecla lateral da caneta também inicia o laço temporariamente. Grupos selecionados podem ser movidos e excluídos juntos; imagens e formas isoladas podem ser redimensionadas pela alça inferior direita.
6. Clique em **Salvar**. O quadro aparece na biblioteca da pasta selecionada. **Exportar → Quadro editável (.wbs)** grava uma cópia portátil. Na outra máquina, use **Abrir arquivo** e **Salvar** para incluí-la na biblioteca de destino.

A roda do mouse aplica zoom sobre o cursor. A mão, a tecla Espaço com arraste ou o botão do meio deslocam a vista. Em telas de toque, dois dedos movem a vista e ajustam o zoom. O modo **Apresentar** amplia a área visível e oculta as ferramentas de edição.

### Navegar com o minimapa

Abra **Minimapa** junto aos controles de zoom. O contorno azul mostra a área visível. Clique ou toque em outra região para centralizar a vista, ou arraste o contorno para explorar. Se a câmera estiver longe do conteúdo, o minimapa inclui os dois na visão geral.

Com o foco no minimapa, use as **setas** para mover a câmera, **Shift+setas** para passos maiores, **0** para enquadrar o conteúdo e **Esc** para recolher. Navegar não cria objetos nem ocupa um passo de desfazer.

Cada traço, arraste, passagem da borracha ou edição de texto concluída ocupa um passo em **Desfazer**. **Esc** cancela a edição em andamento. Ao voltar ao conteúdo da última gravação, o indicador volta a **Salvo na pasta**. Você pode navegar e sair do quadro livremente. Para reabri-lo com o novo enquadramento, clique em **Salvar** depois de ajustar a vista.

### Caixas de texto

As novas caixas começam com 320 pixels de largura e quebram as linhas automaticamente. Selecione uma caixa e arraste a alça da direita ou informe a **Largura** para reformatar o enunciado sem alterar o conteúdo. Deixe o campo vazio para usar a largura automática dos textos antigos, que só quebram nos pontos indicados com **Enter**. Alinhamento, negrito e itálico valem para a caixa inteira e são preservados ao salvar e exportar.

Pressione **Enter** com a caixa selecionada ou dê um duplo clique para editar. Durante a escrita, **Enter** quebra a linha, **Ctrl+Enter** (ou **⌘+Enter**) conclui e **Esc** cancela. Você também pode concluir clicando fora do texto. Cada ajuste de largura ou estilo ocupa um passo próprio em **Desfazer**.

### Notas adesivas

Escolha **Nota adesiva** (**N**), selecione uma cor de papel e clique no quadro para escrever. **Ctrl+Enter** confirma a nota, mesmo vazia, e **Esc** cancela a edição. Use **Selecionar** para mover, editar com **Enter** ou duplo clique, ajustar a largura pela alça à direita ou trocar a cor. O papel cresce para acomodar o texto e mantém as quebras manuais. Notas também podem ser selecionadas pelo laço, agrupadas, bloqueadas e duplicadas com **Ctrl+D**.

Quando a caneta ou o marca-texto começa sobre uma nota desbloqueada, o traço fica preso ao papel, mesmo se sair da borda. Mover, copiar ou duplicar a nota leva suas marcas junto. Um traço começado no fundo, ou sobre uma nota bloqueada, pertence ao quadro e não acompanha o papel. Para apagar só uma marca, passe a borracha sobre ela. Excluir a nota e desfazer recupera o papel, o texto e as marcas em um único passo.

### Anotar uma apostila ou slides em PDF

No editor, clique em **Importar páginas de PDF** e escolha um arquivo local. Confira as miniaturas e marque as páginas, ou escreva `1, 3–5` no campo de intervalo e clique em **Aplicar seleção**. A ordem escolhida vira a ordem das cenas. Você pode informar uma descrição acessível para cada página antes de importar.

As páginas entram como imagens bloqueadas abaixo das anotações. Use **Caneta** e **Marca-texto** normalmente e abra o roteiro em **Cenas**. O PDF original não é modificado nem necessário para reabrir o `.wbs`. A importação transforma as páginas em imagens, sem levar links ou texto selecionável para o quadro. Um único **Desfazer** remove a importação inteira.

Se os PNGs ultrapassarem o orçamento indicado ou o espaço livre do quadro, escolha a resolução **Compacta** ou reduza a seleção. Cancelar ou falhar na conversão não acrescenta páginas nem mídias. PDFs que exigem senha ou restringem a cópia precisam de uma cópia que permita a importação.

### Estojo de canetas e marca-textos

Em **Estojo**, use **Novo** para guardar a configuração ativa. Você pode editar o nome, a cor e a espessura, mudar a opacidade do marca-texto ou escolher uma ou duas pontas de seta para a caneta. As setas acompanham a direção do traço. Reordene os favoritos para colocar os três mais usados no acesso rápido. O estojo fica salvo no perfil local e não precisa acompanhar o quadro para que os traços mantenham a aparência.

Clique nos três atalhos numerados ou pressione **1**, **2** e **3** para trocar de ferramenta e estilo. Na apresentação, as mesmas teclas selecionam o favorito sem marcar o quadro nem atrapalhar as teclas do roteiro e do laser. Editar o estojo não altera os traços existentes.

### Escrever com caneta digital

A caneta varia a espessura do traço conforme a pressão informada pelo dispositivo. Mouse, toque e canetas sem pressão útil continuam com espessura fixa. O marca-texto mantém a largura do estojo. O contorno do traço também aparece nas miniaturas e no PNG.

Desmarque **Desenhar com o dedo** nas opções de caneta ou marca-texto se você apoia a palma na tela. Fora do contato da caneta, um dedo move a vista e dois fazem pinça. Com a caneta em contato, toques na área do quadro não iniciam traço nem deslocam a câmera. Dedos que já estavam apoiados precisam sair da tela antes de voltar a navegar. A escolha fica no perfil local.

Se o dispositivo informar uma ponta apagadora, vire a caneta para apagar e volte à ponta para escrever com o mesmo favorito. O botão lateral continua acionando o laço. A borracha da barra funciona também quando o hardware não informa uma ponta apagadora. [Como conferir os eventos da sua caneta](docs/TESTE-CANETA.md)

### Organizar um roteiro com cenas

Enquadre um trecho do quadro, abra **Cenas** junto aos controles de zoom e clique em **Capturar vista atual**. Dê um nome ao trecho, como **Enunciado**, **Resolução** ou **Revisão**. Clique no nome da cena para voltar à região salva, mesmo em uma janela de outra proporção.

Na lista, use os controles de subir, descer, renomear e excluir. Com o foco no nome de uma cena, **Alt+↑** e **Alt+↓** também mudam a ordem. Essas edições podem ser desfeitas. As cenas não agrupam nem movem objetos, e excluí-las não apaga o conteúdo. **Salvar** e a exportação **Quadro editável (.wbs)** incluem todo o roteiro.

As miniaturas mostram o mesmo recorte usado na exportação PNG, mesmo com a câmera em outra região. Elas são montadas conforme você percorre a lista e refletem as alterações do quadro. As imagens das miniaturas não são gravadas no .wbs.

Para marcar um trecho com precisão, escolha **Cenas → Desenhar moldura** e arraste entre dois cantos do quadro. Em uma cena já salva, use **Ajustar moldura** na lista. Arraste os cantos para redimensionar ou o interior para mover. **Coordenadas** permite indicar o canto superior esquerdo, a largura e a altura sem arrastar. **Mover vista**, a roda do mouse, Espaço com arraste e o gesto com dois dedos permitem navegar sem deslocar a moldura.

Confirme o ajuste para atualizar o reenquadramento, a miniatura e o PNG. O ajuste ocupa um passo de **Desfazer** e não move os objetos. **Esc** cancela o rascunho.

### Apresentar por cenas

**Apresentar** começa na cena localizada por último ou na primeira do roteiro. No painel **Cenas**, use o botão de reprodução da linha para começar diretamente naquela cena. Avance e volte pelas setas ou por **Page Down** e **Page Up**. O índice permite saltar pelo título.

O quadro enquadra a região inteira para a tela atual, sem animar a troca. Arraste com a mão ou ajuste o zoom para explorar sem sair do roteiro. **Voltar à cena atual** ou **0** reenquadra a região. Saia com **Esc** ou **Sair da apresentação** para retornar à vista e à seleção que estavam no editor. Quadros sem cenas continuam disponíveis para apresentação livre.

Durante a apresentação, clique em **Apontador laser** ou pressione **L** para indicar algo com o mouse ou a caneta. O ponto e seu rastro somem sozinhos. Com a preferência de movimento reduzido, só aparece um ponto fixo, sem rastro ou transição. O laser não altera o quadro, o histórico, as miniaturas ou os arquivos exportados. Enquanto ele está ativo, use o botão do meio para arrastar a vista, a roda para ajustar o zoom ou as setas para mudar de cena.

### Anotar durante a apresentação

Use a **Caneta da apresentação** (**P**) para riscar sobre o quadro. Ela usa o estilo atual do estojo e aceita os favoritos **1**, **2** e **3**. Os traços acompanham o quadro ao mudar de cena, mover ou fazer zoom. A **Borracha da apresentação** (**E**) apaga só traços desta sessão. **Ctrl+Z** desfaz a última ação local, inclusive a limpeza de todas as anotações da sessão. Use a mão (**H**) para voltar a navegar com o botão principal.

Se ainda houver traços ao sair, escolha **Incorporar ao quadro**, **Descartar** ou **Voltar à apresentação**. Para guardar apenas alguns traços, volte e apague os demais. A incorporação é um único passo de desfazer no editor e mantém o estilo e a posição de cada traço. Sem incorporar, as anotações ficam fora do arquivo, do histórico do quadro e das exportações. O laser nunca é incorporado.

### Exportar ou copiar uma imagem

Abra **Exportar → Imagem PNG (.png)**. Em **Alcance**, escolha o quadro inteiro, a seleção atual ou uma das cenas salvas. Uma cena usa o retângulo que você registrou, independentemente do zoom e da posição atuais do quadro. Ela começa sem margem. Se você acrescentar margem, ela só recebe o fundo escolhido, sem trazer elementos de fora da cena.

Escolha escala de 1× ou 2× e o fundo. **Transparente** também remove os pontos da grade. As dimensões aparecem antes de salvar. Se a região for muito grande para a escala pedida, o diálogo oferece uma escala reduzida.

**Copiar como imagem** usa as mesmas opções de **Salvar PNG**, para colar a resolução em slides ou mensagens. Se a área de transferência não aceitar imagens, salve o arquivo pelo mesmo diálogo. **Ctrl+C** no quadro continua copiando objetos editáveis.

### Agrupar e bloquear objetos

Com a ferramenta Selecionar, use **Shift+clique** para acrescentar ou retirar objetos da seleção, ou **Ctrl+A** para selecionar todo o quadro. **Agrupar** (Ctrl+G) reúne a seleção em um grupo. Um clique em qualquer membro seleciona o grupo inteiro, que se move pelo arraste ou pelas setas. **Desagrupar** (Ctrl+Shift+G) devolve os objetos às mesmas posições. Os grupos têm um único nível: agrupar uma seleção que já contém um grupo forma um novo grupo com todos os membros. Os objetos conservam seus IDs, e as setas continuam ligadas às formas de dentro e de fora do grupo. A borracha apaga apenas o objeto tocado. O grupo se desfaz quando resta um único membro.

**Bloquear** (Ctrl+Shift+L) protege o objeto selecionado ou o grupo inteiro. Um objeto bloqueado permanece no lugar ao desenhar, apagar ou usar atalhos: a borracha, a exclusão, o recorte, as setas, o arraste, o redimensionamento e a edição de texto, cor ou traço não o alteram. Arrastar sobre ele desloca a vista, como o fundo do quadro. Uma seta entre duas formas bloqueadas também fica protegida. Um cadeado identifica cada objeto bloqueado. Clique no objeto ou no cadeado e use **Desbloquear** na barra da seleção, ou Ctrl+Shift+L. Copiar e duplicar funcionam com objetos bloqueados: a cópia mantém o bloqueio e forma um novo grupo. Agrupar, desagrupar, bloquear e desbloquear ocupam um passo em **Desfazer**.

### Criar um mapa mental

Escolha **Mapa mental** (G), clique onde deseja posicionar o tema central e dê um nome a ele. Selecione um tópico e clique em **Adicionar ramo** para criar um filho. Os ramos criados na raiz se distribuem pelos dois lados. Os irmãos inseridos acima ou abaixo ficam no lado do tópico selecionado. As caixas se ajustam ao texto e reservam espaço para os descendentes. Use **Ajustar este mapa à tela** para enquadrar o mapa selecionado. O arquivo `.wbs` conserva os lados, a ordem e o enquadramento.

Com o foco em um tópico, use **Tab** para criar um filho, **Enter** para inserir um irmão abaixo e **Shift+Enter** para inserir acima. Na raiz, os comandos de irmão criam um ramo no primeiro nível. As setas percorrem os tópicos pela posição no quadro. **Esc** volta à ferramenta Selecionar e **Shift+Tab** volta ao controle anterior.

Use **Renomear tópico**, **F2** ou um duplo clique para editar o nome. No campo de título, **Enter** confirma, **Shift+Enter** quebra a linha e **Esc** cancela. Os comandos de criação e renomeação também ficam na barra do tópico selecionado para mouse ou toque.

Arraste a raiz para mover o mapa inteiro. Para mover um ramo com seus descendentes, solte-o no centro de outro tópico para torná-lo filho, ou na faixa superior ou inferior para posicioná-lo entre os irmãos. A prévia indica o destino. Pelo teclado, use o menu **Operações do ramo** para mover acima ou abaixo, promover, rebaixar ou escolher outro pai. Com o tópico em foco, **Alt+↑/↓** reordena e **Alt+←/→** promove ou rebaixa.

Com o foco num tópico abaixo da raiz, **Ctrl+C** copia o ramo e **Ctrl+D** duplica ao lado do original. **Ctrl+V** cola como filho do tópico selecionado, ou cria um mapa em um quadro sem mapa selecionado. Entre quadros na mesma janela, **Colar ramo como filho** também recupera a última cópia local. Criar, renomear e mover são ações de **Desfazer**. **Salvar** e a exportação editável incluem todo o mapa no arquivo `.wbs`.

Selecione um mapa e clique em **Tópicos** para editar a mesma hierarquia em lista. As setas percorrem as linhas visíveis. **Enter** cria uma linha e **Ctrl+Enter** cria um subtópico. **F2** renomeia. Use **Alt+↑/↓** para reordenar e **Alt+←/→** para promover ou rebaixar. **Voltar ao mapa** preserva o tópico selecionado e o estado dos ramos.

Cole um roteiro de várias linhas com **Ctrl+V** fora de um campo de texto, ou use **Importar roteiro** na lista. Cada linha vira um tópico. Uma tabulação ou um grupo de espaços indica um nível, e linhas em branco são ignoradas. Ajuste o texto ou a largura do recuo na prévia se houver um salto de nível. Com um tópico selecionado, o roteiro entra como subtópicos dele. Sem mapa selecionado, é criado um mapa com o título informado. Uma linha colada em um mapa vira um único subtópico. Dentro de um título em edição, a colagem preenche o campo normalmente. **Desfazer** remove a importação em um passo.

Em **Aparência e disposição**, escolha **Mapa radial**, **Organograma** ou **Lista vertical**. Para mostrar, por exemplo, uma sequência de tarefas dentro de um organograma, selecione o tópico responsável e escolha **Lista vertical** na seção do ramo. **Herdar disposição** devolve o ramo à organização do pai. Cada mudança pode ser desfeita e fica salva no arquivo da aula.

Em **Operações do ramo**, **Destacar ramo** cria outro mapa no quadro com o tópico e seus descendentes. Selecione a raiz desse mapa e use **Anexar a um tópico** para escolher o novo pai e a ordem entre seus filhos. Para manter um ramo ao lado de uma figura sem perder a ligação com o pai, use **Fixar posição** e clique na prévia ou informe as coordenadas em relação à raiz. **Voltar ao layout automático** libera essa posição. Confira a prévia antes de aplicar ou pressione Esc para cancelar.

Para revelar o conteúdo durante a aula, clique no controle ao lado de um ramo ou pressione **Espaço** com o tópico em foco. O número no ramo recolhido indica quantos descendentes ele esconde. **Espaço + arraste** continua movendo a vista. Em **Operações do ramo**, escolha **Nível 2** para mostrar a raiz e os assuntos principais, ou **Focar neste ramo** para isolar um assunto.

Use **Ctrl+F** no quadro para localizar um tópico por nome. Cada resultado mostra o caminho desde a raiz. **Esc** fecha a busca ou o foco e restaura o enquadramento e a seleção. O arquivo conserva todos os tópicos e a expansão que você escolheu para a aula.

### Recuperar uma aula interrompida

Após um segundo de pausa na edição, o editor guarda um rascunho local com o quadro inteiro, as imagens e o enquadramento. Isso inclui o texto ainda aberto para digitação. **Rascunho recuperável às…** confirma que a gravação terminou. Uma falha aparece no editor com a opção **Tentar novamente**.

Se o aplicativo fechar inesperadamente, abra a mesma biblioteca. Em **Rascunhos de recuperação**, confira o título e o horário e escolha **Restaurar** para retomar a aula. O rascunho continua disponível até você salvar o quadro ou descartar a edição. **Salvar** grava o arquivo da biblioteca. **Exportar → Quadro editável (.wbs)** gera uma cópia portátil.

| Ação | Atalho |
| --- | --- |
| Selecionar / mover a vista | V / H |
| Caneta / marca-texto / borracha | P / M / E |
| Aplicar os três primeiros favoritos do estojo | 1 / 2 / 3 |
| Texto / nota adesiva / fluxograma / mapa mental / imagem | T / N / F / G / I |
| Encerrar edição de texto | Ctrl+Enter ou clique fora do texto |
| Editar texto ou nota selecionada | Enter |
| Mover objeto selecionado | Setas, ou Shift+setas para passos maiores |
| Acrescentar ou retirar da seleção / selecionar tudo | Shift+clique / Ctrl+A |
| Agrupar / desagrupar | Ctrl+G / Ctrl+Shift+G |
| Bloquear ou desbloquear | Ctrl+Shift+L |
| Copiar / recortar seleção | Ctrl+C / Ctrl+X |
| Colar no quadro de destino / duplicar com deslocamento | Ctrl+V / Ctrl+D |
| Colar a última seleção copiada nesta janela | Ctrl+Alt+V |
| Excluir seleção | Delete |
| Desfazer / refazer | Ctrl+Z / Ctrl+Shift+Z |
| Salvar / exportar cópia | Ctrl+S / Ctrl+Shift+S |
| Enquadrar os objetos / ajustar zoom | 0 / + e − |
| Ligar ou desligar o apontador na apresentação | L |
| Caneta / borracha / mão na apresentação | P / E / H |
| Desfazer uma ação nas anotações da sessão | Ctrl+Z |
| Sair da apresentação | Esc |

Para reutilizar conteúdo em outra aula, copie a seleção, abra a aula de destino e posicione o cursor sobre o quadro antes de colar. As imagens acompanham a cópia e ficam incorporadas ao arquivo da aula de destino. Ao copiar os membros de um grupo, eles são colados juntos em um novo grupo, independente do original. Uma seta só acompanha a cópia se suas duas formas forem copiadas, mesmo que você não selecione a seta separadamente. **Ctrl+D** duplica a seleção no mesmo quadro, e **Ctrl+Z** remove essa duplicata em uma única ação. Se o sistema bloquear o recorte, os originais permanecem no quadro. Use **Ctrl+Alt+V** para colar a cópia local em outra aula aberta na mesma janela.

### Ordem de sobreposição

Com o objeto ou grupo selecionado, abra **Sobreposição**. **Avançar** e **Recuar** deslocam a seleção um nível; **Trazer à frente** e **Enviar ao fundo** levam a seleção a um extremo, preservando a ordem entre os itens selecionados. Se um deles estiver bloqueado, desbloqueie-o antes de reordenar. As setas vinculadas ficam atrás dos objetos, mantêm suas pontas ligadas e podem ser selecionadas na parte visível. O quadro, as miniaturas e os arquivos salvos preservam a ordem. Use **Ctrl+Z** para desfazer uma alteração.

## Arquivo portátil

Cada imagem pode ocupar até 24 MiB, com até 96 MiB de imagens por quadro.

A extensão **.wbs** identifica um pacote ZIP versionado. O arquivo `board.json` guarda todos os objetos em coordenadas do quadro, o enquadramento, a grade e os vínculos do fluxograma. As imagens originais em PNG, JPEG, WebP ou GIF ficam em `assets/`. O registro compacto `card.json` permite listar título, quantidade de objetos e miniatura sem descompactar todas as imagens.

O pacote inclui os elementos fora da região visível e preserva o zoom escolhido no momento da gravação. No desktop, a gravação usa um arquivo temporário na mesma pasta. Se outra janela salvar primeiro, escolha **Reabrir versão do disco** para abrir a versão mais recente e guardar suas edições em **Rascunhos de recuperação**, ou **Salvar cópia** para manter as duas versões na biblioteca. O nome da cópia recebe um sufixo numérico se já existir. Os salvamentos seguintes usam o arquivo escolhido.

Se o arquivo for movido ou removido, salve o quadro com outro nome. Se a pasta perder a permissão de acesso ou o pendrive for desconectado, reconecte-o e tente salvar novamente, selecione outra pasta ou exporte o quadro. Você pode cancelar a escolha e continuar editando. Ao escolher outra pasta, a biblioteca muda depois que a cópia for gravada.

Também é possível usar **Abrir arquivo** com uma aula em andamento. O editor valida o arquivo escolhido antes de oferecer a troca. Se a aula atual tiver alterações, você pode continuar editando, salvá-la ou descartá-la. Cada importação pode ser salva como uma cópia independente na biblioteca, com os mesmos IDs internos do documento de origem.

### Contrato do formato .wbs

Quadros sem mapas, cenas ou estilos novos continuam no formato **v1**, usado pelo aplicativo 0.1.0. Usamos **v2** para mapas, **v3** para cenas, **v4** para opacidade ou pontas de tinta, **v5** para tinta com pressão, **v6** para caixas de texto formatadas ou de largura fixa, **v7** para fundo ou encaixe configurado e **v8** para notas adesivas. O arquivo usa a versão mais alta exigida por seu conteúdo. O número em `board.json` evolui independentemente da versão do aplicativo.

| Entrada do ZIP | Contrato |
| --- | --- |
| `card.json` | Primeiro registro, gravado sem compressão. Contém `title`, `count` e uma `preview` opcional em data URL. A biblioteca lê no máximo os primeiros 64 KiB. Um cartão ausente ou ilegível permite listar a aula pelo nome do arquivo. |
| `board.json` | JSON UTF-8 com `format` igual a `WhiteboardStruct`, `version` de `1` a `14`, `board` e `camera`. O quadro contém `id`, `title`, `created`, `grid`, `items` em ordem de desenho e `assets`, que associa cada ID de mídia ao tipo MIME. A partir de v7, `background` opcional guarda `style`, `color` e `step`, e `snap` opcional guarda o encaixe. Em v9, equações guardam fonte LaTeX, tamanho, cor e dimensões. Em v10, imagens podem guardar `crop` normalizado e `turn` em quartos de volta. |
| `assets/<id>.<ext>` | Uma entrada por mídia usada. Dois objetos de imagem podem referenciar os mesmos bytes pelo campo `asset`. As extensões são `png`, `jpg`, `webp` e `gif`. |

O leitor v1 aceita a ausência da grade (ligada), da câmera (centro em 0, 0 e zoom de 100%) e do catálogo de mídias (vazio). Uma referência de imagem exige a mídia correspondente. Arestas guardam os IDs das duas formas em `from` e `to`. IDs repetidos, relações sem destino ou valores inválidos impedem a abertura.

A v2 mantém o envelope do pacote e acrescenta o objeto `mind-map` em `board.items`. O mapa contém `id`, `x` e `y` (centro do tema no quadro), `rootId` e `topics`. Cada tópico contém `id`, `label` e `parentId`. A raiz usa `parentId: null`. Os demais tópicos têm um pai do mesmo mapa e a ordem dos irmãos segue o vetor `topics`. Um mapa aceita até 500 tópicos com rótulos de até 72 caracteres. Mapas exigem um leitor v2. Quadros v1 reabrem com seus objetos e conexões originais.

A v3 acrescenta `board.scenes`. Cada cena tem um `id` único no roteiro, um `title` de até 180 caracteres e um retângulo `rect` no quadro, com `x`, `y`, `w` e `h`. A ordem do vetor é a ordem do roteiro. As regiões podem se sobrepor e não contêm cópias nem referências a objetos do quadro. Quadros v1 e v2 abrem com a lista vazia. A versão v3 evita que um leitor antigo descarte o roteiro ao salvar a aula.

A v4 mantém mapas e cenas e permite aos traços de tinta os campos opcionais `opacity` (0,05 a 1) e `tip` (`none`, `arrow` ou `both`). Quando ausentes, a aparência preserva o padrão anterior: marca-texto a 35%, caneta a 100% e sem pontas. Arquivos v1, v2 e v3 continuam abrindo sem alteração. Uma edição com opacidade personalizada ou ponta de seta é gravada como v4 para impedir que uma versão anterior descarte o novo estilo ao salvar.

A v5 acrescenta `pressure` opcional em cada ponto de tinta, com valor de 0 a 1. Amostras sem esse campo têm pressão neutra, e um traço sem nenhuma amostra de pressão conserva o desenho de largura fixa. Arquivos v1 a v4 continuam abrindo. Um quadro com pressão exige um leitor v5 para que a largura variável seja preservada. Não se grava a preferência de toque no quadro.

A v6 acrescenta `width` (48 a 20.000 unidades do quadro), `align` (`left`, `center` ou `right`), `bold` e `italic` opcionais a objetos `text`. Sem `width`, a caixa usa a largura da maior linha explícita, como na v0.1.0. O padrão é texto à esquerda, sem negrito nem itálico. A quebra automática é calculada na leitura e nunca modifica o valor de `text`. Arquivos v1 a v5 continuam abrindo sem conversão de largura.

A v8 acrescenta objetos `note`. Cada nota tem `id`, `x`, `y`, largura `w`, `size` do texto, `paper` (`yellow`, `blue`, `green`, `pink` ou `lilac`), `text` e `ink`. A altura é calculada a partir do texto. Os traços de `ink` têm IDs próprios e coordenadas locais à nota, com o mesmo formato de pontos, pressão e estilo da tinta do quadro. Eles não ocupam posições independentes em `items`. Arquivos sem notas continuam usando a versão exigida pelos demais elementos.

Os objetos, exceto as setas, aceitam dois campos opcionais em todas as versões. `group` guarda o ID do grupo de um nível ao qual o objeto pertence. `locked: true` indica um objeto bloqueado. Um leitor que ignore esses campos abre a aula com todo o conteúdo. Por isso, eles não exigem uma nova versão do formato.

Um campo opcional pode permanecer na v1 quando tiver um valor padrão e puder ser ignorado por um leitor anterior sem perder conteúdo da aula. Um novo tipo de objeto, uma mudança de significado ou um vínculo que um leitor anterior perderia exige uma nova versão. Ao introduzi-la, mantenha o normalizador da versão anterior e teste a migração com os arquivos históricos. O leitor verifica a versão antes de carregar as imagens.

A amostra de regressão foi gravada por `pack` e `thumbnail` do commit `22cbae2` da v0.1.0. Ela contém texto acentuado, um traço em coordenadas negativas, duas formas ligadas e duas figuras que compartilham uma imagem. [Abrir a amostra da v0.1.0](tests/fixtures/whiteboardstruct-0.1.0.wbs)

## Executar

Use Node.js 22.13 ou superior. Para o desktop, instale também Rust estável e os [pré-requisitos do Tauri para seu sistema](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run desktop:dev
```

Para criar um instalador na plataforma correspondente, execute `npm run desktop:build -- --bundles nsis` no Windows ou `npm run desktop:build -- --bundles appimage` no Linux. Os pacotes ficam em `src-tauri/target/release/bundle/`.

Para usar a versão web, execute `npm run dev` e abra o endereço exibido. A opção **Neste navegador** mantém os quadros em IndexedDB, vinculados ao perfil e ao endereço do aplicativo. Navegadores com seletor de diretório também permitem escolher uma pasta física. A exportação e a abertura de arquivos funcionam nos dois modos.

## Abrir uma aula pelo gerenciador de arquivos

O instalador do Windows registra a extensão `.wbs`. No Explorador, dê dois cliques na aula. Se o Windows pedir um aplicativo, escolha **WhiteboardStruct**.

No Linux, guarde o AppImage em uma pasta permanente, torne-o executável e registre-o uma vez para o seu usuário. O comando abaixo usa os utilitários de integração do desktop (`shared-mime-info`, `desktop-file-utils` e `xdg-utils`). Ajuste o caminho para o nome do pacote baixado.

```sh
chmod +x "/caminho/WhiteboardStruct.AppImage"
"/caminho/WhiteboardStruct.AppImage" --integrar
```

Se mover o AppImage, execute novamente `--integrar` no novo caminho. Ao abrir uma aula pelo gerenciador, confirme a pasta da biblioteca se o aplicativo estiver iniciando. Um arquivo dessa pasta abre para edição no lugar. Um arquivo de fora abre como aula importada, e **Salvar** cria uma cópia na biblioteca.

Com o editor aberto, a aula chega à janela usada por último. Se houver edições pendentes, escolha **Salvar e abrir**, **Descartar** ou **Continuar editando**. Um arquivo ausente, danificado ou de uma versão mais recente abre um aviso com o motivo. Feche o aviso para retomar a aula ou a biblioteca. Para trabalhar em duas janelas, abra o aplicativo novamente pelo menu, sem selecionar um arquivo.

## Encontrar aulas na biblioteca

Use **Buscar aulas** para procurar pelo título ou nome do arquivo, com ou sem acentos e maiúsculas. **Só favoritos** filtra as estrelas marcadas nos cartões; **Ordenar por** alterna entre modificação recente e título. Nomes de arquivos desempatarão títulos e datas iguais. Busca, filtro, ordem e favoritos são guardados por pasta. Documentos atuais usam sua identidade no cabeçalho; arquivos antigos sem essa informação usam o nome como alternativa. Copiar o mesmo nome para outra pasta não compartilha favoritos.

A listagem lê somente o prefixo com `card.json`, sem abrir todas as imagens dos documentos. As miniaturas são exibidas à medida que os cartões se aproximam da área visível. Pasta vazia, busca sem resultado, falha de leitura e falta de prévia têm mensagens próprias. Um arquivo com erro não interrompe a listagem dos demais. **Atualizar lista** relê a pasta, e **Trocar pasta** troca a lista e suas preferências.
## Modelos de aula

Na biblioteca, **Galeria de modelos** reúne o Roteiro de aula, a Resolução de exercício (cenas Enunciado, Desenvolvimento e Síntese) e o Bilhete de saída. Cada uso abre uma aula independente; salve-a normalmente para uma turma. No editor, **Salvar como modelo** cria outra cópia com nome e prévia, sem alterar a aula nem sobrescrever modelos com título igual. **Inserir modelo** permite clicar na posição desejada, informar coordenadas ou inserir à direita do conteúdo. Esc cancela; desfazer remove toda a inserção, inclusive suas cenas.

Os modelos pessoais são arquivos portáteis `.wbs` na pasta escolhida, identificados pelo prefixo reservado `modelo-openstruct-` e separados dos quadros na interface. A galeria mostra a pasta de origem. Copie esses arquivos para outra biblioteca para levá-los junto. O catálogo local lembra nomes de modelos movidos e indica que estão indisponíveis; atualizar a galeria relê a pasta. Abrir um arquivo de modelo cria uma cópia, protegendo o original. IDs de objetos, grupos, tópicos e cenas são remapeados, e as imagens viajam dentro da cópia.

## Rever etapas de um fluxograma

Selecione uma ligação e use **Inserir etapa aqui**. Confira a prévia, escolha o tipo, o rótulo e as coordenadas do centro. A condição fica na ligação da origem; a nova etapa e as duas ligações entram em uma operação, com o texto pronto para editar.

Selecione uma forma e use **Retirar etapa e religar** para preservar o percurso entre os vizinhos. Uma entrada e uma saída lineares são sugeridas automaticamente. Decisões, junções e retornos exigem escolher os percursos; é possível manter mais de um. Ligações não incluídas só são removidas com confirmação explícita. Cancelar preserva o fluxo e Desfazer reverte a operação inteira. Os novos percursos usam o estilo da entrada, a ponta do destino e os rótulos combinados. Etapas bloqueadas e retornos para a mesma forma são diagnosticados antes de alterar o quadro.
## Exportar SVG

Em **Exportar → Imagem vetorial SVG**, escolha o quadro, a seleção ou uma cena, com margem e fundo do quadro ou transparência. O arquivo inclui imagens, fontes locais e as equações como caminhos vetoriais; funciona sem a biblioteca original e sem rede. Curvas, rótulos, pontas, recortes e giros usam o mesmo desenho do editor. A saída preserva título e descrição e não inclui alças nem ferramentas. Use `.wbs` para continuar editando a aula no aplicativo. No desktop, Salvar SVG abre a escolha do arquivo; no navegador, faz o download.

## Revisar caminhos de um fluxo

**Revisar fluxo** abre um painel que não altera o conteúdo da aula. A revisão considera o fluxo inteiro ou uma seleção capturada, com entradas e finais automáticos ou escolhidos nas listas. Etapas isoladas, caminhos não alcançáveis e ciclos sem caminho a um final são separados das sugestões de clareza, como saídas de decisão sem descrição ou com condições repetidas. Um retorno com saída, três resultados nomeados e vários finais são aceitos.

Cada achado informa a regra, o objeto e uma explicação. Clique para enquadrar e selecionar o objeto correto; edições e desfazer atualizam a lista. Sugestões podem ser dispensadas nesta revisão e restauradas. Uma seleção parcial é identificada, e a falta de entradas/finais pede configuração em vez de gerar conclusões sem contexto. Fechar ou Esc devolve o foco ao quadro. Achados e dispensas ficam fora do arquivo, do histórico e das exportações.
## Organizar fluxogramas

**Organizar fluxo** oferece prévia da seleção ou do fluxograma inteiro, de cima para baixo ou da esquerda para direita. Ciclos e componentes separados são tratados sem duplicar etapas. Formas fixadas e conteúdo fora do alcance mantêm a posição; as etapas móveis são distribuídas sem sobreposição entre formas.

Por padrão, estilos, portas e ajustes de dobra existentes são preservados. O diálogo permite converter ligações retas sem dobra para ortogonais, recalcular dobras ou usar ancoragem automática. Os retornos compatíveis são desviados para fora do fluxo. Avisos indicam cruzamentos remanescentes, dobras preservadas e ligações que atravessam a seleção; confira a prévia antes de aplicar. Cancelar mantém o quadro e Desfazer reverte a organização em uma operação. Para diagramas muito extensos, organize seleções de até 1.000 etapas por vez.

## Verificar

```sh
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

O teste de interface percorre desenho, edição, fluxograma, colagem pelo clipboard, grupos, bloqueio, gravação, listagem e abertura do arquivo em um segundo perfil sem acesso ao armazenamento do primeiro. Para executar com a versão web compilada, use os comandos abaixo.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/editor_smoke.py
```

O código é distribuído sob a licença MIT.
