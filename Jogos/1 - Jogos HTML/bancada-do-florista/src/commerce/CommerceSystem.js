import { CATALOG, CONTAINERS, PAPERS, RIBBONS } from '../data/catalog.js';

// Configurador comercial para floriculturas reais.
// Só calcula valores monetários quando preços explícitos estiverem configurados; nunca inventa preços.
export class CommerceSystem {
  constructor(initialConfig = {}) {
    this.config = {
      enabledPricing: false,
      currency: 'R$',
      stemPrices: {},       // ex: { rosa: 14.5 }
      containerPrices: {},  // ex: { vidro_transparente: 45 }
      paperPrices: {},      // ex: { kraft: 12 }
      ribbonPrices: {},     // ex: { verde: 6 }
      extraFee: 0,
      pickupAvailable: true,
      deliveryAvailable: true,
      deliveryFee: 0,
      deliveryMode: 'retirada', // 'retirada' | 'entrega'
      businessName: '',
      contactLink: '', // ex: 'https://wa.me/5511999999999?text={pedido}'
      disabledSpecies: [],
      ...initialConfig,
    };
  }

  setConfig(partial) {
    this.config = { ...this.config, ...partial };
  }

  isSpeciesAvailable(id) {
    return !this.config.disabledSpecies.includes(id);
  }

  calculateEstimate(state) {
    if (!this.config.enabledPricing) return null;
    let total = 0;
    let hasAnyPrice = false;

    for (const s of state.stems || []) {
      const p = Number(this.config.stemPrices[s.id]);
      if (Number.isFinite(p) && p > 0) {
        total += p;
        hasAnyPrice = true;
      }
    }
    if (state.container && this.config.containerPrices[state.container] > 0) {
      total += Number(this.config.containerPrices[state.container]);
      hasAnyPrice = true;
    }
    if (state.paper && this.config.paperPrices[state.paper] > 0) {
      total += Number(this.config.paperPrices[state.paper]);
      hasAnyPrice = true;
    }
    if (state.ribbon && this.config.ribbonPrices[state.ribbon] > 0) {
      total += Number(this.config.ribbonPrices[state.ribbon]);
      hasAnyPrice = true;
    }
    if (this.config.extraFee > 0) total += Number(this.config.extraFee);
    if (this.config.deliveryMode === 'entrega' && this.config.deliveryFee > 0) {
      total += Number(this.config.deliveryFee);
    }

    return hasAnyPrice ? total : null;
  }

  buildOrderText(state, brandName, dimensions = null) {
    const counts = {};
    for (const s of state.stems || []) {
      const k = `${s.id}|${s.color || ''}`;
      counts[k] = (counts[k] || 0) + 1;
    }

    const lines = [this.config.businessName || brandName, 'Composição de arranjo personalizado'];
    for (const [k, qty] of Object.entries(counts)) {
      const [id, col] = k.split('|');
      const spec = CATALOG.find((x) => x.id === id);
      lines.push(`${qty} × ${spec?.nome || id}${col ? ` (${col})` : ''}`);
    }

    const cont = CONTAINERS.find((c) => c.id === state.container);
    const pap = PAPERS.find((p) => p.id === state.paper);
    const rib = RIBBONS.find((r) => r.id === state.ribbon);

    lines.push(`Recipiente: ${cont?.nome || 'Suporte de bancada'}`);
    lines.push(`Papel/Tecido: ${pap?.nome || 'não selecionado'}`);
    lines.push(`Fita/Cordão: ${rib?.nome || 'não selecionada'}`);
    lines.push(`Caules: ${state.trim ? 'nivelados' : 'naturais'}`);
    if (dimensions && dimensions.heightCm) {
      lines.push(`Dimensões aprox.: ${dimensions.heightCm} cm (altura) × ${dimensions.spreadCm} cm (diâmetro)`);
    }
    if (state.card) lines.push(`Cartão: "${state.card}"`);
    lines.push(`Recebimento: ${this.config.deliveryMode === 'entrega' ? 'Entrega' : 'Retirada na loja'}`);

    const est = this.calculateEstimate(state);
    if (est !== null) {
      lines.push(`Orçamento configurado: ${this.config.currency} ${est.toFixed(2)}`);
    }

    return lines.join('\n');
  }
}
