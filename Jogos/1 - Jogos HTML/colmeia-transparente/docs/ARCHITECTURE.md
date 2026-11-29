# Arquitetura Técnica e Simulação

## Separação de Responsabilidades

- `src/core/CoreEngine.js`: Loop determinístico de passo fixo (`dt = 1/60s`), sincronização de pausa/velocidade e ponte Sangi3D (`sangi:pause`, `sangi:resume`, `sangi:mute`, `sangi:dispose`).
- `src/core/SaveManager.js`: Migração `schemaVersion 1 → 2`, validação estrita, múltiplos projetos em `localStorage`, pilha desfazer/refazer e exportação JSON/CSV.
- `src/core/PerformanceManager.js`: 5 perfis gráficos (`Econômico`, `Equilibrado`, `Alto`, `Cinema`, `Automático`) com ajuste dinâmico de DPR e painel de diagnóstico WebGL.
- `src/sim/SimulationEngine.js`: Ciclo diurno de 24h, 8 estados climáticos, termorregulação da colmeia (~34.5 °C), 12 espécies botânicas, 48 alvéolos por quadro (11 estados), cadeia de 12 etapas de produção de mel com balanço de massa (`ledger`), ciclo biológico ovo → larva → pupa → adulto, ecossistema secundário e comparador A/B determinístico.
- `src/sim/BehaviorSystem.js` & `src/sim/FlightController.js`: Máquina de estados hierárquica (19 estados), Utility AI para polietismo etário (9 castas/funções), dança do requebrado (*waggle dance*), voo inercial com inclinação (*banking*), vento, turbulência e separação por `SpatialHash`.
- `src/render/`: `MaterialLibrary`, `ApiaryBuilder`, `HoneycombSystem`, `BeeModelSystem` (anatomia detalhada de *Apis mellifera*), `BotanicalGarden`, `ObservationLab`, `SecondaryEcosystem`, `ParticleSystem`, `CameraController` (8 modos) e `SceneManager`.
- `src/audio/AudioEngine.js`: Web Audio API espacializada por distância, acústica interna da colmeia, vento, chuva, pássaros e 5 canais de volume.
- `src/ui/UIManager.js`: Interface responsiva de museu científico, gráficos em Canvas, Enciclopédia (14 categorias), Microscópio Virtual e fallback esquemático 2D.

## Simplificações Científicas Explícitas

1. **Escala populacional**: 12–60 abelhas 3D visíveis representam uma subamostra observável (colônias reais têm 20.000–60.000 indivíduos).
2. **Escala temporal**: O ciclo de 21 dias reais de desenvolvimento é comprimido em minutos observáveis.
3. **Maturação do mel**: Desidratação (~80% → ~18%) modelada por taxa de evaporação em função de temperatura, umidade e abelhas ventiladoras.
4. **Física de voo**: Batimento (~230 Hz reais) aproximado por forças inerciais, arrasto e hash espacial.
