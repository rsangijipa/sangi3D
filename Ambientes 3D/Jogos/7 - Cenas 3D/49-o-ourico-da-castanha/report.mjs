import fs from 'node:fs';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url));
const q=JSON.parse(fs.readFileSync(path.join(root,'evidencias/qa.json'),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'));
if(q.status!=='passed'||q.fileBytes!==html.length)throw Error('QA final ainda não corresponde ao HTML.');
const s=q.initial.stats,b=q.reset.before,a=q.reset.after;
const report=`# Relatório de entrega — O Ouriço da Castanha

Data: 30/11/2026. Resultado automatizado: **${q.status}**.

## Entrega

Um único index.html autossuficiente, gerado de módulos, com Three.js 0.160.1, licença MIT incorporada, sem CDN, fontes externas ou imagens de fundo. Semente fixa: 274109. Os demais arquivos são fontes, pesquisa e evidências; não são necessários para executar o HTML.

SHA-256 do HTML: ${crypto.createHash('sha256').update(html).digest('hex')}.

## Ambiente e métricas observadas

Windows x64, Node ${q.environment.node}, Chromium/Chrome via Playwright. Viewport desktop 1440×960; tablet 768×1024; celular emulado 390×844; deviceScaleFactor 1. O dispositivo físico, CPU e GPU real não foram caracterizados.

Renderizador reportado: ${s.context}.

| Medida | Resultado |
|---|---|
| Arquivo HTML | ${html.length.toLocaleString('pt-BR')} bytes (${(html.length/1024).toFixed(1)} KiB) |
| Inicialização da cena | ${q.initial.loadMs.toFixed(0)} ms, amostra única em renderização por software |
| Chamadas de desenho — Geral / Alta | ${s.drawCalls}, inclui passagem de desfoque; não soma chamadas internas do mapa de sombras |
| Triângulos — Geral / Alta | ${s.triangles.toLocaleString('pt-BR')}, submetidos na passagem da cena mais o quad de composição |
| Objetos após cinco reinícios | ${b.objects} → ${a.objects} |
| Geometrias registradas pelo renderer | ${b.geometries} → ${a.geometries} |
| Texturas registradas pelo renderer | ${b.textures} → ${a.textures} |
| Erros de console / página | ${q.errors.length} |
| Requisições HTTP da cena | ${q.network.length} |

**FPS não foi medido nem declarado como desempenho de hardware.** SwiftShader é renderização por software; esta execução serve para verificar funcionalidade e evidências visuais. O controle automático usa intervalos de quadro internamente, sem apresentá-los como benchmark.

## Testes executados

${q.tests.map(t=>'- '+t).join('\n')}

- Build executado com esbuild 0.28.2. Sintaxe dos três módulos JS verificada com node --check.
- Revisão visual de Geral, Corte, Macro e celular; refinamento do fundo, da geometria de sementes, das fibras tangentes e do enquadramento em retrato.
- A perda de contexto foi testada por despacho do evento webglcontextlost: confirma o tratamento de UI, não uma falha real do driver.
- Pausar, retomar, câmera lenta e seletores de qualidade foram acionados. A bateria confirma os estados dos controles; não constitui medição temporal precisa das transições.

## Capturas

- [Geral](evidencias/geral-desktop.png)
- [Detalhe](evidencias/detalhe-desktop.png)
- [Macro](evidencias/macro-desktop.png)
- [Corte](evidencias/corte-desktop.png)
- [Explodida](evidencias/explodida-desktop.png)
- [Tablet](evidencias/geral-768.png)
- [Celular](evidencias/geral-390.png)
- Estudos sem mapas: blockout-frente.png, blockout-superior.png e blockout-interior.png, na pasta evidencias.

Os estudos sem mapas foram reconstruídos a partir da mesma geometria para revisão, não registrados como uma etapa anterior independente de detalhamento.

## Testes não executados

- Aparelhos físicos, GPU por hardware, FPS, energia, memória total do navegador e teste prolongado.
- Firefox, Safari/WebKit e navegadores móveis reais.
- Gestos multitoque em aparelho físico e navegação com leitor de tela.
- Validação especializada da anatomia ou do encaixe de sementes; prova geométrica de ausência de todas as interpenetrações.
- Perda real de contexto no driver, recuperação automática do driver e teste automatizado de aba oculta.
- Medição visual automatizada da fração da altura útil ocupada pelo protagonista e calibração de dimensões físicas.
- Medição isolada da histerese adaptativa sob carga controlada; os quatro modos de qualidade foram acionados.

## Limites visuais e científicos

O ouriço é uma aproximação procedural. A seção anular é simplificada, o encaixe interno é ilustrativo e as folhas compartilham uma geometria base. A superfície permanece mais regular que uma amostra real e o microdetalhe não representa histologia. O fundo é uma mata abstrata com desfoque por profundidade. A escala não está calibrada; a tela informa “escala ilustrativa”.

Não se simula o gesto de uma cutia, queda, dispersão natural ou decomposição. Corte, abertura ampla e vista explodida são ficção didática explicitamente identificada. As fontes e classificações estão em “O que é real aqui” e em REFERENCIAS.md.

Este modelo não serve para identificar espécies nem para decidir sobre consumo ou manejo.

## Arquivos e preservação

Todas as alterações desta entrega ficaram em Cenas 3D/Jogos/7 - Cenas 3D/49-o-ourico-da-castanha. A integração adicionou a cena aos catálogos do launcher e à categoria Natureza e cultivo, preservando os demais registros. Consulte LEIA-ME.md para execução e reconstrução.
`;
fs.writeFileSync(path.join(root,'RELATORIO.md'),report);
console.log('Relatório gerado para o HTML verificado:',html.length,'bytes.');
