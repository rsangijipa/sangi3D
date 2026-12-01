import React, { useEffect } from 'react';
import { X, ExternalLink, AlertTriangle, CheckCircle2, CircleDot, Sparkles } from 'lucide-react';
import {
  EngineDiagnostics,
  SCIENTIFIC_SOURCES,
  STRUCTURES,
  StructureId,
} from '../types/botany';

interface ScienceModalProps {
  open: boolean;
  onClose: () => void;
  diagnostics: EngineDiagnostics | null;
}

const EPISTEMIC_ITEMS: {
  marker: string;
  label: string;
  colorClass: string;
  items: { titulo: string; texto: string }[];
}[] = [
  {
    marker: '●',
    label: 'Com base em fonte científica',
    colorClass: 'text-emerald-400',
    items: [
      {
        titulo: 'Germinação epígea e sequência temporal (CIAT V0–V2)',
        texto:
          'Embebição inicial pela micrópila (Dia 0–1), ruptura do tegumento e saída da radícula (Dia 2–3), formação da alça do hipocótilo para proteger o ápice contra abrasão do solo (Dia 3–5), emergência epígea com elevação dos cotilédones acima do solo (Dia 5–7) e expansão do primeiro par de folhas primárias simples e opostas (Dia 8–12).',
      },
      {
        titulo: 'Morfometria de referência da semente e raiz',
        texto:
          'Semente de Phaseolus vulgaris com comprimento típico de 8 a 20 mm (média ~14 mm), hilo elíptico de ~2,1–2,6 mm adjacente à micrópila e zona pilífera (pelos radiculares) surgindo na região de maturação, alguns centímetros (~20–30 mm) atrás do ápice meristemático.',
      },
      {
        titulo: 'Gravitropismo positivo na raiz e fototropismo no caule',
        texto:
          'Na coifa radicular, estatolitos densos de amido sedimentam pela gravidade nas células da columela, sinalizando a redistribuição lateral de auxina (modelo Cholodny-Went): alta auxina inibe o alongamento na face inferior da raiz, curvando-a para baixo. No caule, fototropinas e auxina orientam o crescimento em direção à luz.',
      },
    ],
  },
  {
    marker: '◐',
    label: 'Aproximação morfológica ou variável ilustrativa',
    colorClass: 'text-amber-300',
    items: [
      {
        titulo: 'Controles de Umidade e Luz (estritamente ilustrativos)',
        texto:
          'Os controles de umidade e luz alteram visualmente o escurecimento do substrato, o esverdeamento clorofiliano, a velocidade ilustrativa e a inclinação fototrópica. Não modelam fisiologia hídrica quantitativa nem balanço fotossintético real.',
      },
      {
        titulo: 'Escala de pelos radiculares, grãos de solo e taxas em tempo acelerado',
        texto:
          'Espessura e densidade dos pelos radiculares e grãos do solo são ampliadas para leitura nítida no corte 3D. Ao girar o recipiente, o curvamento gravitrópico é condensado para observação didática.',
      },
      {
        titulo: 'Dimensões do recipiente e do substrato',
        texto:
          'O rizotrom de vidro (~11 × 13 cm) é uma câmara didática aproximada para exibir o perfil radicular completo.',
      },
    ],
  },
  {
    marker: '✦',
    label: 'Cenografia artística',
    colorClass: 'text-stone-300',
    items: [
      {
        titulo: 'Bancada, janela, jardim desfocado e vidro conta-gotas',
        texto:
          'Elementos de ambiente criados proceduralmente para dar profundidade óptica, luz motivada por abertura e referência visual de bancada de museu.',
      },
    ],
  },
];

export const ScienceModal: React.FC<ScienceModalProps> = ({
  open,
  onClose,
  diagnostics,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const structureList = Object.values(STRUCTURES) as (typeof STRUCTURES)[StructureId][];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="science-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-xl border border-stone-700/80 bg-[#171b16] text-stone-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-stone-700/70 bg-[#171b16] px-5 py-4">
          <div>
            <h2 id="science-modal-title" className="text-lg font-semibold tracking-tight text-stone-50">
              O que é real aqui — Rigor científico e transparência
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Modelo anatômico de <span className="italic">Phaseolus vulgaris</span> L. · Germinação epígea em corte
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela científica"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-stone-700 text-stone-300 hover:bg-stone-800 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6 text-sm leading-relaxed">
          {/* Mandatory Scientific Disclaimer */}
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/35 p-4 flex gap-3 items-start">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-amber-100/95">
              <strong className="font-semibold text-amber-200">Escopo e limitações:</strong> Este modelo educativo
              não serve para identificar espécies botânicas, avaliar qualidade de sementes, nem orientar decisões
              sobre consumo, cultivo ou manejo agronômico. As variáveis de umidade e luz são exclusivamente ilustrativas.
            </div>
          </div>

          {/* Epistemic classification */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-stone-200 border-b border-stone-800 pb-1.5">
              Classificação epistêmica dos elementos da cena
            </h3>

            {EPISTEMIC_ITEMS.map((group) => (
              <div key={group.marker} className="space-y-2.5">
                <div className={`flex items-center gap-2 text-xs font-semibold ${group.colorClass}`}>
                  <span aria-hidden="true" className="text-sm">{group.marker}</span>
                  <span>{group.label}</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-1">
                  {group.items.map((item) => (
                    <div
                      key={item.titulo}
                      className="rounded-lg border border-stone-800 bg-stone-900/60 p-3"
                    >
                      <div className="font-medium text-stone-100 text-xs sm:text-sm">{item.titulo}</div>
                      <p className="text-xs text-stone-300/90 mt-1">{item.texto}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* Structure Classification Table */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-stone-200 border-b border-stone-800 pb-1.5">
              Estruturas anatômicas modeladas
            </h3>
            <div className="overflow-x-auto rounded-lg border border-stone-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-900/90 text-stone-300">
                  <tr>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Estrutura</th>
                    <th className="px-3 py-2 font-medium">Nota de fidelidade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800/80">
                  {structureList.map((st) => (
                    <tr key={st.id} className="bg-stone-950/35">
                      <td className="px-3 py-2 whitespace-nowrap">
                        {st.nivelEpistemico === 'fonte' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> ● Fonte
                          </span>
                        ) : st.nivelEpistemico === 'aproximacao' ? (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                            <CircleDot className="w-3.5 h-3.5" /> ◐ Aprox.
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-stone-300 font-medium">
                            <Sparkles className="w-3.5 h-3.5" /> ✦ Ficção
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-medium text-stone-100">
                        {st.nome} <span className="text-stone-400 font-normal italic">({st.nomeCientifico})</span>
                      </td>
                      <td className="px-3 py-2 text-stone-300">{st.notaEpistemica}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Verified Sources */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-stone-200 border-b border-stone-800 pb-1.5">
              Fontes consultadas
            </h3>
            <ul className="space-y-2 text-xs">
              {SCIENTIFIC_SOURCES.map((src) => (
                <li
                  key={src.id}
                  className="rounded-lg border border-stone-800 bg-stone-900/45 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-medium text-stone-100">{src.titulo}</div>
                    <div className="text-stone-400">
                      {src.organizacao} · {src.cobre}
                    </div>
                  </div>
                  <span className="text-stone-400 font-mono text-[11px] inline-flex items-center gap-1 shrink-0">
                    <ExternalLink className="w-3 h-3" />
                    {src.url.replace('https://', '')}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Technical Build & Diagnostics */}
          {diagnostics && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-stone-200 border-b border-stone-800 pb-1.5">
                Telemetria técnica da cena (tempo real)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div className="rounded border border-stone-800 bg-stone-900/50 p-2.5">
                  <div className="text-stone-400">Three.js</div>
                  <div className="text-stone-100 font-semibold">v{diagnostics.threeVersion}</div>
                </div>
                <div className="rounded border border-stone-800 bg-stone-900/50 p-2.5">
                  <div className="text-stone-400">Qualidade / DPR</div>
                  <div className="text-stone-100 font-semibold">
                    {diagnostics.resolvedQuality} · {diagnostics.pixelRatio.toFixed(2)}×
                  </div>
                </div>
                <div className="rounded border border-stone-800 bg-stone-900/50 p-2.5">
                  <div className="text-stone-400">Draw calls / Triângulos</div>
                  <div className="text-stone-100 font-semibold">
                    {diagnostics.drawCalls} · {diagnostics.triangles.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-3 rounded border border-stone-800 bg-stone-900/50 p-2.5">
                  <div className="text-stone-400">Adaptador gráfico</div>
                  <div className="text-stone-100 truncate">
                    {diagnostics.rendererName}
                    {diagnostics.isSoftwareGl
                      ? ' (renderização por software — sem medida válida de FPS)'
                      : ` · ${diagnostics.fps} FPS (${diagnostics.frameTimeMs} ms/quadro)`}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
