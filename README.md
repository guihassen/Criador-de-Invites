# Criador de Invites

Extensão de navegador (Manifest V3) que transforma qualquer texto selecionado
numa página web em um convite de calendário: você seleciona o texto, clica
com o botão direito, revisa os dados extraídos (data, horário, local,
descrição) numa janela de edição e exporta como arquivo `.ics` ou abre
diretamente no Google Agenda.

## Por que revisão manual é obrigatória

A extração de data/hora/local é feita por um **parser local, sem nenhuma
chamada de rede** (biblioteca [chrono-node](https://github.com/wanasit/chrono)
rodando dentro do próprio navegador). Esse tipo de heurística erra em frases
ambíguas — por isso a etapa de revisão na tela do editor **não é opcional**:
nada é exportado ou aberto no Google Agenda sem você conferir e, se preciso,
corrigir os campos primeiro.

## Por que não usa nenhuma API paga

Todo o processamento acontece localmente, no navegador de cada usuário:

- Nenhuma chamada para APIs de IA (Anthropic, OpenAI, Gemini, etc).
- Nenhum backend/servidor para manter no ar.
- O texto selecionado nunca sai do seu computador.
- Custo de operação: **zero**, para sempre, tanto para quem desenvolve quanto
  para quem usa.

A contrapartida é que o parser é mais simples que um modelo de linguagem —
por isso a tela de revisão existe.

## Como funciona (fluxo técnico)

1. **Seleção + menu de contexto** (`background/service-worker.js`): ao
   selecionar um texto e clicar em "Criar invite deste texto", o service
   worker gera um `jobId` único, salva o texto selecionado em
   `chrome.storage.local` sob a chave `job:<uuid>` e abre uma janela popup
   (`editor/editor.html?job=<uuid>`).
2. **Parser local** (`lib/parser.js`): usa `chrono-node` (vendorizado em
   `lib/chrono.min.js`, sem CDN) para localizar datas/horas no texto, mais
   heurísticas simples (regex) para local (padrões "no/na/em ...") e título
   (primeira frase). Se o texto tiver mais de uma data distinta, um card de
   evento é criado para cada uma.
3. **Edição** (`editor/editor.js` + `editor/editor.html`): renderiza um
   formulário editável por evento candidato — título, dia inteiro, início,
   fim, local, descrição. Você confere e corrige aqui.
4. **Exportação**:
   - `lib/ics.js` monta o arquivo `.ics` (RFC 5545) a partir dos campos
     revisados e dispara o download.
   - `lib/gcal.js` monta a URL de template do Google Agenda
     (`calendar.google.com/calendar/render?action=TEMPLATE&...`) e abre em
     nova aba.

## Estrutura de arquivos

```
manifest.json                 # configuração da extensão (MV3)
background/service-worker.js  # menu de contexto + criação do job
editor/editor.html            # janela de revisão/edição
editor/editor.js              # lógica da tela de revisão
editor/editor.css             # estilos (com suporte a modo escuro)
lib/chrono.min.js             # chrono-node vendorizado (bundle IIFE via esbuild)
lib/parser.js                 # extração local de data/hora/local/título
lib/ics.js                    # geração do arquivo .ics
lib/gcal.js                   # geração da URL do Google Agenda
icons/                        # ícones da extensão (16/48/128px)
```

### Nota sobre `background.service_worker` vs `background.scripts`

O `manifest.json` atual declara o background como `"scripts": ["background/service-worker.js"]`, **sem** a chave `service_worker`. Isso é proposital: no Firefox/Zen (base Gecko), o suporte a `background.service_worker` do Manifest V3 ainda está incompleto — se essa chave estiver presente, o navegador tenta usá-la, falha ao carregar o script ("Loading failed for the script...") e a extensão inteira não inicializa, mesmo com `scripts` também declarado como alternativa.

- **Firefox/Zen**: funciona hoje com `scripts` (é assim que este projeto está configurado).
- **Chrome/Edge (Chromium)**: Manifest V3 no Chromium exige a chave `service_worker` para rodar o background em produção. Ao carregar como extensão não compactada, o Chrome tende a tolerar `scripts` sem `service_worker` só até certo ponto — se o menu de contexto não aparecer no Chrome, adicione de volta `"service_worker": "background/service-worker.js"` junto de `"scripts"` no `background` do manifest (o Chrome usa `service_worker` e ignora `scripts`; é só o Firefox que quebra com as duas chaves juntas).

Se algum dia for publicar para os dois navegadores ao mesmo tempo, o caminho mais seguro é manter dois `manifest.json` (um por navegador) em vez de tentar uma única chave compatível com ambos.

## Como instalar (modo desenvolvedor)

1. Abra `chrome://extensions` (ou `edge://extensions` no Edge).
2. Ative o **modo desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação** ("Load unpacked").
4. Selecione a pasta deste projeto (`Criador-de-Invites`).
5. Pronto — o ícone da extensão aparece na barra e o item de menu "Criar
   invite deste texto" já funciona ao selecionar texto em qualquer página.

No Firefox: abra `about:debugging#/runtime/this-firefox` → **Carregar
extensão temporária** → selecione o arquivo `manifest.json`. (Extensões
temporárias no Firefox são removidas ao fechar o navegador; para algo
permanente, veja "Publicar" abaixo.)

## Como usar

1. Selecione um trecho de texto em qualquer página (um e-mail, uma postagem,
   uma mensagem) que contenha informações de um evento.
2. Clique com o botão direito → **Criar invite deste texto**.
3. Uma janela pop-up abre com um ou mais cards de evento já preenchidos.
4. Revise/corrija título, data, horário, local e descrição.
5. Clique em **Exportar .ics** (baixa o arquivo, pronto para importar em
   qualquer app de calendário) ou **Abrir no Google Agenda** (abre uma aba
   já preenchida para você salvar o evento).

## Formatos de horário suportados

O parser (`lib/parser.js`) reconhece um horário só quando há um marcador
explícito no texto — nunca interpreta um número solto como hora (isso evita
confundir preço, ano, número de sala etc. com horário). Formatos aceitos:

- `20h`, `20h00`, `08h30`
- `20:00`, `20:00h`, `08:30`
- `20hs`, `20hrs`
- `20 horas`, `20 horas e 30 minutos`, `20h e 30`
- `meio-dia`, `meia-noite`
- `8pm`, `8 pm`, `8am` (suporte solto a am/pm, para texto em inglês)

Intervalos (início e fim) são reconhecidos quando dois horários aparecem
próximos, ligados por `às`, `as`, `a`, `e`, `-`, `–` ou `até` — por exemplo:
`14h às 15h`, `das 14h às 15h`, `de 14h a 15h`, `entre 14h e 15h`,
`14h-15h`, `14:00-15:00`, `14h30 até 15h30`.

Se nenhum desses formatos aparecer no texto, ou se o horário estiver escrito
de um jeito muito diferente (por extenso, abreviações incomuns, etc.), o
evento é criado sem horário definido e fica para você preencher na tela de
revisão.

## Limitações conhecidas

- O parser é otimizado para português (com fallback em inglês), mas não
  entende toda a variedade de expressões de data/hora — por isso a revisão
  manual é o passo central do fluxo, não um detalhe.
- Quando o texto tem várias datas, o mesmo horário detectado é aplicado a
  todos os cards gerados; ajuste manualmente se cada data tiver um horário
  diferente.
- Os horários exportados são "flutuantes" (sem fuso horário explícito no
  `.ics`) — a maioria dos apps de calendário interpreta como o fuso horário
  local de quem importa, o que cobre o caso de uso comum de convites feitos
  e usados na mesma região.

## Publicar para outras pessoas usarem

- **Sem custo, com passo manual**: compartilhe a pasta do projeto (ou um
  `.zip` dela) e peça para a pessoa seguir os passos de "Carregar sem
  compactação" acima.
- **Chrome Web Store**: publicar exige uma taxa única (não recorrente) de
  registro de desenvolvedor cobrada pelo Google — não é gratuita, mas também
  não é um custo recorrente.
- **Firefox Add-ons (addons.mozilla.org)**: publicação gratuita, e MV3 é
  suportado — alternativa para distribuir sem nenhum custo, com atualização
  automática para quem instalar.

## Rebuild do `lib/chrono.min.js`

Esse arquivo é um bundle gerado a partir do pacote npm `chrono-node`, para
rodar dentro da extensão sem depender de CDN (exigência do Manifest V3). Para
gerar de novo (ex: ao atualizar a versão do chrono-node):

```bash
mkdir /tmp/chrono-build && cd /tmp/chrono-build
npm init -y
npm install chrono-node esbuild
echo "import * as chrono from 'chrono-node'; window.chrono = chrono;" > entry.js
npx esbuild entry.js --bundle --minify --format=iife --outfile=chrono.min.js
cp chrono.min.js <caminho-do-projeto>/lib/chrono.min.js
```
