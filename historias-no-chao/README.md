# Histórias Escritas no Chão

Experiência de investigação naturalista em Three.js 0.187: rastros de animais se formam em superfícies naturais (lama, areia, neve, terra úmida) e se deterioram com a chuva e o vento. Sem pontuação, sem missões.

## Execução

Abrir `index.html` em navegador (requer internet para o CDN do three.js), ou:

```
python -m http.server 8000
```

e acessar `http://localhost:8000/historias-no-chao/`.

## Funcionalidades

- **Superfícies**: lama, areia, neve, terra úmida — cada uma com profundidade de marca, resistência ao tempo, céu e luz próprios.
- **Espécies** (5): cervo (casco fendido), lobo (pata de 4 dedos), coelho (pequeno), ave rasteira (tridáctila), tartaruga (marcas largas + linha de cauda).
- **Deformação real**: os rastros deslocam vértices do terreno (`displacementMap`) e são registrados em canvas de altura + canvas de cor, com relevo negativo.
- **Deterioração**: chuva e vento apagam gradualmente os rastros; a chuva também deixa respingos na lama e na terra.
- **Comparação**: catálogo com prévia ampliada do rastro (par de marcas) e descrição do padrão de deslocamento.
- **Câmeras**: livre (orbit), superior (leitura de trilhas), macro (acompanha o rastro mais recente). FOV e exposição ajustáveis.
- **Clima**: chuva, vento e velocidade do tempo (passagem acelerada).
- **Mobile**: painéis viram gavetas inferiores; controles touch via OrbitControls; viewport com safe areas.

## Testes executados

- Estrutura: arquivo único autossuficiente; importmap three@0.187.0 + OrbitControls.
- Lógica de stamping, fade e spawn revisadas estaticamente.

## Testes pendentes / limitações

- Sem teste automatizado de navegador (não executado neste ambiente); abrir no navegador para verificar carregamento do CDN e interação real.
- A deterioração afeta a textura inteira (o ruído base também suaviza com o tempo) — lê-se como intemperismo, mas é uma simplificação.
- Chuva não gera poças nem escoamento; sem áudio; animais são silhuetas low-poly procedurais (sem esqueleto).
- Sombras dependem do dispositivo; em hardware fraco, reduzir `pixelRatio`.
