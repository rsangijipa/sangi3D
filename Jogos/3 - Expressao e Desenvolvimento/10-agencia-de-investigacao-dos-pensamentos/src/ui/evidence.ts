import type { Command, Entity } from '../core/types';
import type { Store } from '../game/state';
import type { Interface } from './interface';

export function createEvidenceTools(
  ui: Interface,
  store: Store,
  send: (command: Command) => boolean,
  complete: () => void
) {
  let refreshPanel: (() => void) | undefined;
  store.listeners.push(() => refreshPanel?.());

  function currentCard() {
    const { entities, values } = store.state.sceneState;
    return entities[Math.round(values.selected)] ?? entities[0];
  }

  function draw(classification?: string, connectCards = false) {
    const active = ui.select('Ficha ativa', [], 0, value => {
      store.state.sceneState.values.selected = value;
      store.changed();
    });
    const description = ui.note('');
    description.className = 'evidence-copy';
    const classificationStatus = ui.note('');
    classificationStatus.className = 'evidence-status';
    classificationStatus.setAttribute('aria-live', 'polite');

    let edit: HTMLInputElement | undefined;
    if (classification) {
      const button = ui.button('Classificar como ' + classification, () => {
        const card = currentCard();
        if (card) send({ type: 'classify', id: card.id, text: classification });
      }, true);
      button.dataset.requiresEvidence = '';
      const editor = document.createElement('details');
      editor.className = 'evidence-editor';
      const summary = document.createElement('summary');
      summary.textContent = 'Editar ficha (opcional)';
      edit = ui.text('Texto da ficha', '', text => {
        const card = currentCard();
        if (card && text.trim()) send({ type: 'label', id: card.id, text });
        refreshPanel?.();
      });
      const label = edit.previousElementSibling!;
      editor.append(summary, label, edit);
      ui.body.append(editor);
    }

    let updateConnections: ((card: Entity | undefined) => void) | undefined;
    if (connectCards) {
      const destination = ui.select('Conectar com', [], -1, () => updateAction());
      const connect = ui.button('Conectar fichas', () => {
        const card = currentCard();
        if (!card || !destination.value) return;
        if (send({ type: 'link', id: card.id, value: Number(destination.value) })) {
          destination.value = '';
          updateAction();
        }
      }, true);
      const count = ui.note('');
      count.className = 'evidence-status';
      count.setAttribute('aria-live', 'polite');
      const linksList = document.createElement('ul');
      linksList.className = 'evidence-links';
      linksList.setAttribute('aria-label', 'Conexões registradas');
      ui.body.append(linksList);
      const conclusions = ['Ainda indeterminado', 'Hipótese mais plausível', 'Preciso de mais informações'];
      const conclusion = ui.select('Conclusão provisória', conclusions,
        Math.max(0, conclusions.indexOf(store.state.sceneState.strings.conclusion ?? '')), () => {});
      ui.note('Concluir como indeterminado é uma resposta válida. A revisão não altera as fichas já registradas.');
      ui.button('Registrar revisão', () => {
        if (send({ type: 'conclude', text: conclusions[Number(conclusion.value)] })) complete();
      });

      function updateAction() {
        connect.disabled = !destination.value || destination.selectedOptions[0]?.disabled === true;
      }

      updateConnections = card => {
        const { entities, links } = store.state.sceneState;
        const choices = entities.map((entity, i) => new Option(entity.label, String(i)));
        for (const [index, option] of choices.entries()) {
          const id = entities[index].id;
          option.disabled = !card || card.id === id || links.some(link =>
            (link.a === card.id && link.b === id) || (link.b === card.id && link.a === id)
          );
        }
        const previous = destination.value;
        destination.replaceChildren(new Option('Selecione outra ficha', ''), ...choices);
        if (choices.some(option => option.value === previous && !option.disabled)) destination.value = previous;
        updateAction();
        count.textContent = links.length === 1 ? '1 conexão registrada' : links.length + ' conexões registradas';
        linksList.replaceChildren();
        for (const link of links) {
          const source = entities.find(entity => entity.id === link.a);
          const target = entities.find(entity => entity.id === link.b);
          if (!source || !target) continue;
          const item = document.createElement('li');
          item.textContent = source.label + ' ↔ ' + target.label;
          linksList.append(item);
        }
      };
    }

    const history = document.createElement('div');
    history.className = 'evidence-history';
    history.append(ui.button('Desfazer', () => store.undo()), ui.button('Refazer', () => store.redo()));
    ui.body.append(history);

    refreshPanel = () => {
      if (!ui.body.contains(active)) return;
      const card = currentCard();
      const entities = store.state.sceneState.entities;
      active.replaceChildren(...entities.map((entity, i) => new Option(entity.label, String(i))));
      active.value = String(card ? entities.indexOf(card) : -1);
      active.disabled = !card;
      description.textContent = card?.label ?? 'Nenhuma ficha neste caso.';
      classificationStatus.textContent = !card || card.type === 'pendente'
        ? 'Classificação atual: Ainda não classificada'
        : 'Classificação atual: ' + card.type;
      const locked = !!card && card.type !== 'pendente';
      const apply = ui.body.querySelector<HTMLButtonElement>('[data-requires-evidence]');
      if (apply) apply.disabled = !card || locked;
      if (locked && card && classificationStatus.textContent) {
        classificationStatus.textContent += ' (registrada; use Desfazer para voltar)';
      }
      if (edit && document.activeElement !== edit) {
        const editable = !!card && card.id.startsWith('hyp');
        edit.disabled = !editable;
        edit.title = editable ? '' : 'O texto das fichas do caso não muda após o registro.';
        edit.value = card?.label ?? '';
      }
      updateConnections?.(card);
    };
    refreshPanel();
  }

  return [
    { id: 'facts', label: 'Fatos', help: 'O que foi observado diretamente? Nenhuma hipótese é tratada como verdade.', draw: () => draw('Fato') },
    { id: 'interpretations', label: 'Interpretações', help: 'Registre uma leitura possível, que pode ser revista.', draw: () => draw('Interpretação') },
    { id: 'missing', label: 'O que falta?', help: 'Distinguir o desconhecido também faz parte da investigação.', draw: () => draw('Falta saber') },
    { id: 'hypothesis', label: 'Nova hipótese', help: 'Adicione uma hipótese fictícia ou edite o texto antes de incluir. Registros só são guardados por escolha.', draw: () => {
      const hypothesis = ui.text('Hipótese opcional', '', () => {});
      hypothesis.placeholder = 'Uma outra explicação possível';
      ui.button('Adicionar hipótese', () => {
        if (!send({ type: 'new', text: hypothesis.value.trim() })) return;
        store.state.sceneState.values.selected = store.state.sceneState.entities.length - 1;
        hypothesis.value = '';
        store.changed();
      });
      draw('Hipótese');
    } },
    { id: 'links', label: 'Conectar', help: 'Escolha duas fichas para criar uma conexão. Você pode desfazer ou revisar o caso.', draw: () => draw(undefined, true) }
  ];
}
