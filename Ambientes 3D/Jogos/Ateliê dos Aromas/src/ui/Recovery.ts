import { saveStore } from '../persistence/SaveStore';
export function downloadRecovery(): void {
  const url = URL.createObjectURL(new Blob([saveStore.recoveryJson()], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'atelie-progresso-para-recuperar.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Blocks only when no intact candidate exists; original bytes remain archived/exportable. */
export function recoverProgress(): Promise<Record<string, unknown> | null> {
  return new Promise(resolve => {
    const shade = document.createElement('div'); shade.className = 'recovery-shade';
    const dialog = document.createElement('section'); dialog.className = 'recovery-dialog';
    dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'recovery-title');
    const title = document.createElement('h2'); title.id = 'recovery-title'; title.textContent = 'Vamos recuperar seu ateliê';
    const text = document.createElement('p');
    text.textContent = 'O progresso guardado contém dados que não podem ser carregados com segurança. O registro original foi preservado para recuperação.';
    const status = document.createElement('p'); status.setAttribute('role', 'status');
    let exported = false;
    const download = document.createElement('button'); download.textContent = 'Exportar registro original';
    const fresh = document.createElement('button'); fresh.textContent = 'Iniciar novo progresso'; fresh.className = 'primary';
    fresh.disabled = !saveStore.recoveryArchived;
    download.onclick = () => {
      downloadRecovery();
      exported = true; fresh.disabled = false;
      status.textContent = 'Arquivo de recuperação preparado. Guarde-o antes de iniciar um novo progresso.';
    };
    const finish = (value: Record<string, unknown> | null) => { shade.remove(); document.getElementById('layout')!.inert = false; document.getElementById('dock')!.inert = false; document.querySelector('header')!.inert = false; resolve(value); };
    fresh.onclick = () => { if (saveStore.acceptRecovery(exported)) finish(null); };
    const retry = document.createElement('button'); retry.textContent = 'Tentar recuperar novamente';
    retry.onclick = async () => {
      retry.disabled = true;
      const value = await saveStore.read<Record<string, unknown>>();
      retry.disabled = false;
      if (value) finish(value);
      else { fresh.disabled = !saveStore.recoveryArchived && !exported; status.textContent = 'Ainda não há um registro íntegro. Exporte os dados ou inicie um novo progresso.'; }
    };
    if (!saveStore.recoveryArchived) status.textContent = 'O armazenamento está indisponível. Exporte o registro antes de iniciar um novo progresso.';
    dialog.append(title, text, download, retry, fresh, status); shade.append(dialog); document.body.append(shade);
    document.getElementById('layout')!.inert = true; document.getElementById('dock')!.inert = true;
    document.querySelector('header')!.inert = true;
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button:not(:disabled)')] as HTMLButtonElement[];
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
    });
    download.focus();
  });
}
