/* Presentation layer. app.js retains the existing DAX/TMDL generation rules. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const tables = byId('tables');
  const output = byId('out');
  const error = byId('form-error');
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollTo = el => el.scrollIntoView({ behavior: reduceMotion() ? 'instant' : 'smooth', block: 'start' });
  let toastTimer;
  function notify(message) {
    const toast = byId('toast');
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('visible');
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 3500);
  }

  // Only the display preference is persisted. Model data stays in memory.
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');
  let savedTheme;
  try { savedTheme = localStorage.getItem('assistant-dax-theme'); } catch { /* Storage is optional. */ }
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
  function updateThemeButton() {
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : scheme.matches;
    byId('theme-toggle').textContent = dark ? 'Mode clair' : 'Mode sombre';
    byId('theme-toggle').setAttribute('aria-pressed', String(dark));
  }
  byId('theme-toggle').addEventListener('click', () => {
    const dark = byId('theme-toggle').getAttribute('aria-pressed') === 'true';
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('assistant-dax-theme', dark ? 'light' : 'dark'); } catch { /* No persistence required. */ }
    updateThemeButton();
  });
  scheme.addEventListener('change', updateThemeButton);
  updateThemeButton();

  // Use actual build() output, not illustrative formulas maintained separately.
  function sampleTable(n, r, cols) { return { n, r, cols, k: Object.fromEntries(cols.map(c => [c, kind(c)])) }; }
  const sample = build([
    sampleTable('Calendrier', 'date', ['Date', 'Année', 'Mois', 'Trimestre']),
    sampleTable('Employés', 'dim', ['ID Employé', 'Nom', 'Département', 'Poste', 'Ville']),
    sampleTable('Transactions', 'fait', ['ID Transaction', 'ID Employé', 'Date', 'Montant', 'Quantité', 'Statut'])
  ]);
  const sampleMeasures = {
    total: sample.base.find(m => m[0] === 'Total Montant'),
    ytd: sample.kpi.find(m => m[0] === 'Montant cumul annuel'),
    variation: sample.kpi.find(m => m[0] === 'Variation Montant vs année précédente')
  };
  function updateDemo() {
    const measure = sampleMeasures[byId('demo-select').value];
    byId('demo-code').textContent = measure[0] + ' =\n' + measure[1];
    byId('demo-note').textContent = measure[2] + (byId('demo-select').value === 'total' ? '. À vérifier dans votre modèle.' : '');
  }
  byId('demo-select').addEventListener('change', updateDemo);
  updateDemo();
  byId('demo-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(byId('demo-code').textContent);
      notify('Mesure copiée. Vérifiez-la dans Power BI.');
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(byId('demo-code'));
      notify('Texte sélectionné : utilisez la commande Copier.');
    }
  });

  let fieldId = 0;
  function decorateTables() {
    const items = [...tables.querySelectorAll('.t')];
    items.forEach((table, index) => {
      if (!table.querySelector('.table-heading')) {
        const heading = document.createElement('div');
        heading.className = 'table-heading';
        const title = document.createElement('span');
        title.className = 'table-title';
        const number = document.createElement('span');
        number.className = 'table-number';
        title.append(number);
        heading.append(title, table.querySelector('.rm'));
        table.prepend(heading);
        const name = table.querySelector('.n');
        const columns = table.querySelector('.c');
        const id = ++fieldId;
        name.placeholder = 'Ex. : Transactions';
        name.required = true;
        name.autocomplete = 'off';
        columns.placeholder = 'Ex. : ID Transaction, Date, Montant, Quantité';
        columns.required = true;
        columns.spellcheck = false;
        const hint = document.createElement('p');
        hint.id = 'column-hint-' + id;
        hint.className = 'field-hint';
        hint.textContent = 'Séparez les colonnes par une virgule, un point-virgule, une tabulation ou un saut de ligne.';
        columns.parentElement.after(hint);
        columns.setAttribute('aria-describedby', hint.id);
      }
      table.querySelector('.table-number').textContent = 'Table ' + (index + 1);
      table.querySelector('.rm').setAttribute('aria-label', 'Retirer la table ' + (index + 1));
    });
    byId('table-count').textContent = items.length + (items.length === 1 ? ' table' : ' tables');
    const empty = byId('empty-tables');
    if (items.length && empty) empty.remove();
    if (!items.length && !empty) {
      const message = document.createElement('p');
      message.id = 'empty-tables';
      message.className = 'empty-tables';
      message.textContent = 'Ajoutez une table ou essayez le modèle d’exemple pour commencer.';
      tables.after(message);
    }
  }
  function invalidateResults() {
    if (!output.children.length || output.querySelector('.stale-note')) return;
    const notice = document.createElement('p');
    notice.className = 'stale-note';
    notice.setAttribute('role', 'status');
    notice.textContent = 'Votre modèle a changé. Relancez l’analyse pour actualiser les propositions et leur export.';
    output.prepend(notice);
    output.querySelectorAll('.tm, .copy, .sel').forEach(el => { el.disabled = true; });
    const script = byId('tm');
    if (script) script.replaceChildren();
  }
  const originalAdd = byId('add').onclick;
  byId('add').onclick = () => {
    originalAdd();
    decorateTables();
    invalidateResults();
    tables.lastElementChild.querySelector('.n').focus();
  };
  const originalRemove = tables.onclick;
  tables.onclick = event => {
    if (!event.target.matches('.rm')) return;
    const next = event.target.closest('.t').nextElementSibling || event.target.closest('.t').previousElementSibling;
    originalRemove(event);
    decorateTables();
    invalidateResults();
    (next ? next.querySelector('.n') : byId('add')).focus();
  };
  tables.addEventListener('input', event => {
    if (event.target.matches('.n, .c') && event.target.value.trim()) event.target.removeAttribute('aria-invalid');
    if (!tables.querySelector('[aria-invalid=true]')) { error.hidden = true; error.textContent = ''; }
    invalidateResults();
  });
  tables.addEventListener('change', invalidateResults);
  decorateTables();

  function enhanceResults() {
    const children = [...output.children];
    const exportButton = output.querySelector('.tm');
    exportButton.className = 'button primary tm';
    const scriptArea = byId('tm');
    const groups = [];
    let group;
    for (const node of children) {
      if (node.tagName === 'H2') {
        group = { title: node.textContent, nodes: [] };
        groups.push(group);
      } else if (group) group.nodes.push(node);
    }
    output.replaceChildren();
    const header = document.createElement('div');
    header.className = 'results-heading';
    const titleBlock = document.createElement('div');
    const heading = document.createElement('h2');
    heading.id = 'results-title';
    heading.tabIndex = -1;
    heading.textContent = 'Vos pistes d’analyse';
    const intro = document.createElement('p');
    intro.textContent = ALL.length + ' mesures proposées à partir de ' + parse().length + ' tables. À vérifier dans Power BI.';
    titleBlock.append(heading, intro);
    header.append(titleBlock);
    output.append(header);
    const warning = groups.find(g => g.title === 'À vérifier');
    if (warning) {
      const details = document.createElement('details');
      details.className = 'warning-box';
      details.open = true;
      const summary = document.createElement('summary');
      summary.textContent = 'Points à vérifier dans votre modèle';
      details.append(summary, ...warning.nodes);
      output.append(details);
    }
    const tabs = document.createElement('div');
    tabs.className = 'results-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Catégories de résultats');
    output.append(tabs);
    const order = ['KPI décisionnels', 'Mesures de base', 'Relations probables', 'Visuels recommandés', 'Besoins d’affaires'];
    order.forEach((title, index) => {
      const found = groups.find(g => g.title === title);
      if (!found) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'result-tab-' + index;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', 'result-panel-' + index);
      button.setAttribute('aria-selected', String(index === 0));
      button.tabIndex = index === 0 ? 0 : -1;
      button.textContent = title;
      tabs.append(button);
      const panel = document.createElement('section');
      panel.id = 'result-panel-' + index;
      panel.className = 'results-panel';
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
      panel.tabIndex = 0;
      panel.hidden = index !== 0;
      const h = document.createElement('h3');
      h.textContent = title;
      panel.append(h, ...found.nodes);
      panel.querySelectorAll('ul').forEach(ul => ul.classList.add('result-list'));
      const articles = [...panel.querySelectorAll('article')];
      if (articles.length) {
        const grid = document.createElement('div');
        grid.className = 'measure-grid';
        articles.forEach((article, position) => {
          const details = document.createElement('details');
          details.className = 'measure-card';
          details.open = position === 0;
          const summary = document.createElement('summary');
          const name = article.querySelector('strong');
          const tag = article.querySelector('.tag');
          summary.append(name);
          if (tag) { summary.append(document.createElement('br'), tag); }
          const choice = article.querySelector('label');
          choice.classList.add('export-choice');
          const note = [...article.children].find(el => el.tagName === 'SMALL');
          const pre = article.querySelector('pre');
          const copy = article.querySelector('.copy');
          details.append(summary);
          if (note) { const p = document.createElement('p'); p.className = 'measure-note'; p.append(note); details.append(p); }
          details.append(pre, copy, choice);
          for (const paragraph of article.querySelectorAll('p')) details.append(paragraph);
          grid.append(details);
          article.remove();
        });
        h.after(grid);
      }
      output.append(panel);
    });
    const bar = document.createElement('div');
    bar.className = 'export-bar';
    const count = document.createElement('p');
    count.id = 'export-count';
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');
    count.setAttribute('aria-atomic', 'true');
    bar.append(count, exportButton);
    output.append(bar, scriptArea);
    updateExportCount();
    tabs.addEventListener('click', event => {
      const tab = event.target.closest('[role=tab]');
      if (tab) selectTab(tab);
    });
    tabs.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const items = [...tabs.querySelectorAll('[role=tab]')];
      const index = items.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
      selectTab(items[next]);
      items[next].focus();
    });
  }
  function selectTab(tab) {
    output.querySelectorAll('[role=tab]').forEach(button => {
      const active = button === tab;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      byId(button.getAttribute('aria-controls')).hidden = !active;
    });
  }
  function updateExportCount() {
    const count = byId('export-count');
    if (!count) return;
    const total = output.querySelectorAll('.sel:checked').length;
    count.textContent = total + (total === 1 ? ' mesure sélectionnée' : ' mesures sélectionnées') + ' pour le script TMDL.';
  }
  output.addEventListener('change', event => { if (event.target.matches('.sel')) updateExportCount(); });

  const originalAnalyze = byId('go').onclick;
  byId('go').onclick = () => {
    error.hidden = true;
    error.textContent = '';
    let firstInvalid;
    tables.querySelectorAll('.n, .c').forEach(field => {
      const valid = field.classList.contains('c') ? field.value.split(/[,;\t\n]+/).some(value => value.trim()) : field.value.trim().length > 0;
      field.toggleAttribute('data-invalid', !valid);
      if (!valid) { field.setAttribute('aria-invalid', 'true'); firstInvalid ||= field; }
      else field.removeAttribute('aria-invalid');
    });
    if (firstInvalid || !tables.children.length) {
      error.hidden = false;
      error.textContent = 'Renseignez le nom et au moins une colonne pour chaque table avant de lancer l’analyse.';
      (firstInvalid || error).focus();
      return;
    }
    originalAnalyze();
    enhanceResults();
    byId('results-title').focus({ preventScroll: true });
    scrollTo(output);
    notify('Analyse terminée. Examinez les hypothèses avant l’export.');
  };
  const originalExample = byId('ex').onclick;
  byId('ex').onclick = () => { originalExample(); decorateTables(); };
  document.querySelectorAll('[data-example]').forEach(button => button.addEventListener('click', () => byId('ex').click()));
  document.querySelectorAll('a[href="#atelier"]').forEach(link => link.addEventListener('click', () => {
    setTimeout(() => { byId('workspace-title').focus({ preventScroll: true }); }, 0);
  }));
  output.addEventListener('click', event => {
    if (event.target.matches('.tm')) {
      const script = byId('ta');
      if (script) {
        byId('cp').className = 'button primary';
        byId('dl').className = 'button';
        byId('cp').type = byId('dl').type = 'button';
        scrollTo(byId('tm'));
        script.focus({ preventScroll: true });
      }
    }
  });
})();
