# Ateliê dos Aromas — histórico de versões

## 2026-11-29 — Estabilização de progresso e oficina

- Validação e migração de saves, seleção da cópia íntegra e recuperação com exportação dos registros originais.
- Reservas por lote distinguem material pago e gratuito; estoque virtual versionado conserva os custos históricos.
- Pedidos vencidos preservam lotes avulsos na bancada e na fila de produção.
- Dosagem e trabalho mantêm foco de teclado; Alto contraste preserva a legibilidade da ação principal; puxador de toque com 44 px.
- Relógio de sessão persistente, pausa por botão/tecla K e interrupção em segundo plano, sem avanço offline.
- Áudio centralizado com volumes por categoria e ASMR; pausa e mute encerram ambiente sem duplicação de contextos.
- Práticas da Escola vinculadas ao módulo sem retirar certificados; cura e varal do desafio úmido têm regras e previsão explícitas, com paciência da fase 43 ajustada.
- Regressões unitárias e ferramentas locais de QA e profiling headless, sem dependências novas de produção ou migração de engine.
- Revisão do cache offline determinística entre builds com os mesmos arquivos; 169 testes, build e ensaios de navegador aprovados.

## 1.0.0

Primeira versão completa, seguindo as 10 sprints do GDD.

- **Fundação (S01):** Vite + TypeScript, dados em `data/*.json`, relógio de passo fixo, eventos, Rapier, salvamento em IndexedDB.
- **Fatia jogável (S02):** campanha com cronômetro, clientes com paciência, lotes em paralelo, cura em tempo real, fila de pedidos (HUD), física granular no pilão e na peneira.
- **Estufa (S03):** estágios de crescimento, umidade do solo, rega, rendimento, secagem com umidade do ar e ventilador, melhorias.
- **Física artesanal (S04):** pilão, peneira, massa e modelagem por arraste; despejo contínuo; balança; jarra de água; prensa de cones; moldes; potes com o estoque real; incensos como corpos rígidos na cura.
- **Clientes e economia (S05):** clientes animados no balcão, pedidos compostos e de presente, reputação com efeito no jogo, melhorias de cura e moagem, assistente da estufa, zoom pela rodinha do mouse.
- **Direção artística (S06):** materiais PBR procedurais, reflexos de ambiente, luminárias, brilho, áudio procedural e modo ASMR.
- **Escola (S07):** 15 módulos com demonstração 3D legendada e narrada, atividades, questionários, diário e certificado; livro de receitas com busca, filtros e favoritas.
- **Campanha completa (S08):** 50 fases em 10 capítulos, 8 desafios especiais; modos Loja infinita, Criativo, Contemplativo e Laboratório.
- **Celular e desempenho (S09):** perfis de qualidade, resolução adaptativa, 30/60 FPS, física carregada sob demanda, zoom com dois dedos, aba Ajustes com texto grande, alto contraste, volume e atalhos.
- **QA e publicação (S10):** 113 testes automatizados (dados, balanceamento das 50 fases, lógica), correção de duas fases impossíveis, gerador de fases versionado, PWA offline, build de produção sem ferramentas de depuração.

## Como publicar

```powershell
npm run release
```

Gera `dist/` depois de rodar os testes. O conteúdo de `dist/` é estático e pode ser servido por qualquer servidor HTTP (não abre por `file://`, porque usa módulos ES e service worker).
