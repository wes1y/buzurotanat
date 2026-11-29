/**
 * js/atendimento.js — "Fale com a gente": perguntas, correções, erros e sugestões.
 *
 * Não é atendimento ao vivo: a pessoa envia a mensagem, recebe um protocolo e a equipe responde
 * pelo painel (/use-admin → Atendimento), por e-mail quando a pessoa informar. Sem conta e sem
 * login: o protocolo serve para acompanhar a resposta aqui mesmo.
 */
(function () {
  'use strict';

  const TIPOS = [
    { valor: 'duvida', rotulo: 'Dúvida', icone: 'bi-chat-dots', ajuda: 'Pergunte sobre linhas, paradas, tarifa ou a nova rede.' },
    { valor: 'correcao', rotulo: 'Correção de rota, parada ou horário', icone: 'bi-flag', ajuda: 'Diga a linha e o trecho ou a parada que está errado e como é de verdade.' },
    { valor: 'erro', rotulo: 'Erro no site', icone: 'bi-exclamation-triangle-fill', ajuda: 'Conte o que você fez e o que aconteceu (ex.: botão que não funciona).' },
    { valor: 'sugestao', rotulo: 'Sugestão de melhoria', icone: 'bi-megaphone', ajuda: 'O que deixaria o BuzuRota mais útil para você?' },
    { valor: 'elogio', rotulo: 'Elogio', icone: 'bi-check-circle-fill', ajuda: 'Gostou de algo? Conte para a gente.' },
    { valor: 'outro', rotulo: 'Outro assunto', icone: 'bi-info-circle-fill', ajuda: '' }
  ];
  const STATUS = {
    novo: 'Recebida, aguardando leitura',
    em_andamento: 'Em análise pela equipe',
    respondido: 'Respondida',
    encaminhado_sttu: 'Orientamos procurar a STTU',
    arquivado: 'Encerrada'
  };

  const esc = s => (window.BuzuUtils ? window.BuzuUtils.escaparHtml(String(s ?? '')) : String(s ?? ''));
  let dlg = null;
  let info = null;

  async function carregarInfo() {
    if (info) return info;
    try {
      const r = await fetch('/api/atendimento/info', { cache: 'no-cache' });
      info = r.ok ? await r.json() : {};
    } catch (_e) {
      info = {};
    }
    return info;
  }

  function opcoesLinhas(selecionada) {
    const linhas = (window.BuzuDados?.obterEstado?.()?.indice?.linhas || [])
      .slice()
      .sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt-BR', { numeric: true }));
    return [
      '<option value="">Nenhuma em especial</option>',
      ...linhas.map(l => `<option value="${esc(l.numero)}"${String(l.numero).toUpperCase() === String(selecionada || '').toUpperCase() ? ' selected' : ''}>${esc(l.numero)} — ${esc(l.nome)}</option>`)
    ].join('');
  }

  function montar() {
    dlg = document.createElement('dialog');
    dlg.className = 'dlg-atendimento';
    dlg.setAttribute('aria-labelledby', 'atd-titulo');
    document.body.appendChild(dlg);
    dlg.addEventListener('click', e => {
      if (e.target === dlg) dlg.close();
    });
  }

  function cabecalho(titulo) {
    return `
      <div class="atd-topo">
        <h2 id="atd-titulo"><i class="bi bi-chat-dots" aria-hidden="true"></i> ${esc(titulo)}</h2>
        <button type="button" class="atd-fechar" data-atd-fechar aria-label="Fechar"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
      </div>
      <div class="atd-abas" role="tablist">
        <button type="button" role="tab" data-atd-aba="enviar" aria-selected="${titulo !== 'Acompanhar mensagem'}">Enviar mensagem</button>
        <button type="button" role="tab" data-atd-aba="consultar" aria-selected="${titulo === 'Acompanhar mensagem'}">Acompanhar pelo protocolo</button>
      </div>`;
  }

  function ligarComum() {
    dlg.querySelector('[data-atd-fechar]')?.addEventListener('click', () => dlg.close());
    dlg.querySelectorAll('[data-atd-aba]').forEach(b =>
      b.addEventListener('click', () => (b.dataset.atdAba === 'consultar' ? telaConsultar() : telaEnviar(ultimoContexto)))
    );
  }

  let ultimoContexto = {};

  async function telaEnviar(ctx = {}) {
    ultimoContexto = ctx;
    const i = await carregarInfo();
    const tipoInicial = TIPOS.some(t => t.valor === ctx.tipo) ? ctx.tipo : 'duvida';
    dlg.innerHTML = `
      ${cabecalho('Fale com a gente')}
      <form class="atd-form" novalidate>
        <p class="atd-intro">Tire dúvidas, aponte erros ou sugira melhorias. Respondemos por e-mail${i.prazoDias ? ` em até ${esc(i.prazoDias)} dias` : ''} e você também pode acompanhar pelo protocolo.</p>
        <fieldset class="atd-tipos">
          <legend>Sobre o que é?</legend>
          ${TIPOS.map(
            t => `<label class="atd-tipo"><input type="radio" name="tipo" value="${t.valor}"${t.valor === tipoInicial ? ' checked' : ''}><span><i class="bi ${t.icone}" aria-hidden="true"></i>${esc(t.rotulo)}</span></label>`
          ).join('')}
        </fieldset>
        <p class="atd-ajuda" data-atd-ajuda></p>
        <div class="atd-campos">
          <label>Linha (opcional)<select name="linha">${opcoesLinhas(ctx.linha)}</select></label>
          <label>Parada, rua ou bairro (opcional)<input name="local" maxlength="160" value="${esc(ctx.local || '')}" placeholder="Ex.: parada em frente ao mercado"></label>
        </div>
        <label>Mensagem<textarea name="mensagem" maxlength="2000" rows="5" required placeholder="Escreva aqui com o máximo de detalhes"></textarea></label>
        <div class="atd-campos">
          <label>Seu nome (opcional)<input name="nome" maxlength="80" autocomplete="name"></label>
          <label>E-mail para a resposta (opcional)<input name="email" type="email" maxlength="120" autocomplete="email" placeholder="voce@exemplo.com"></label>
        </div>
        <label class="atd-escondido" aria-hidden="true">Site<input name="site" tabindex="-1" autocomplete="off"></label>
        <label class="atd-consentimento"><input type="checkbox" name="consentimento"> Autorizo o uso dos meus dados só para responder esta mensagem.</label>
        <p class="atd-sttu"><i class="bi bi-info-circle-fill" aria-hidden="true"></i><span>O BuzuRota é um projeto independente: não somos da Prefeitura nem da STTU. ${esc(i.contatoSttu || '')}</span></p>
        <p class="atd-erro" role="alert" hidden></p>
        <div class="atd-acoes">
          <button type="submit" class="btn-principal"><i class="bi bi-send" aria-hidden="true"></i> Enviar</button>
        </div>
      </form>`;
    ligarComum();
    const form = dlg.querySelector('form');
    const ajuda = dlg.querySelector('[data-atd-ajuda]');
    const mostrarAjuda = () => {
      const t = TIPOS.find(x => x.valor === form.tipo.value);
      ajuda.textContent = t?.ajuda || '';
      ajuda.hidden = !t?.ajuda;
    };
    form.addEventListener('change', e => e.target.name === 'tipo' && mostrarAjuda());
    mostrarAjuda();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const erro = dlg.querySelector('.atd-erro');
      const btn = form.querySelector('button[type=submit]');
      erro.hidden = true;
      const dados = {
        tipo: form.tipo.value,
        linha: form.linha.value,
        local: form.local.value,
        mensagem: form.mensagem.value,
        nome: form.nome.value,
        email: form.email.value,
        site: form.site.value,
        consentimento: form.consentimento.checked,
        pagina: `${location.pathname}${location.hash}`.slice(0, 200)
      };
      if (dados.mensagem.trim().length < 10) {
        erro.textContent = 'Escreva a mensagem com pelo menos 10 caracteres.';
        erro.hidden = false;
        form.mensagem.focus();
        return;
      }
      if (!dados.consentimento) {
        erro.textContent = 'Marque a autorização para usarmos os dados só para responder.';
        erro.hidden = false;
        return;
      }
      btn.disabled = true;
      try {
        const r = await fetch('/api/atendimento', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dados)
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.erro || 'Não foi possível enviar agora. Tente de novo.');
        telaEnviado(j.protocolo, Boolean(dados.email.trim()), j.prazoDias);
      } catch (err) {
        erro.textContent = err.message;
        erro.hidden = false;
        btn.disabled = false;
      }
    });
  }

  function telaEnviado(protocolo, comEmail, prazoDias) {
    try {
      const salvos = JSON.parse(localStorage.getItem('buzu_protocolos') || '[]');
      localStorage.setItem('buzu_protocolos', JSON.stringify([protocolo, ...salvos.filter(p => p !== protocolo)].slice(0, 10)));
    } catch (_e) {}
    dlg.innerHTML = `
      ${cabecalho('Fale com a gente')}
      <div class="atd-ok">
        <i class="bi bi-check-circle-fill" aria-hidden="true"></i>
        <h3>Mensagem enviada. Obrigado!</h3>
        <p>Seu protocolo:</p>
        <p class="atd-protocolo">${esc(protocolo)}</p>
        <p>${
          comEmail
            ? `Vamos responder no seu e-mail${prazoDias ? ` em até ${esc(prazoDias)} dias` : ''}. A resposta também aparece aqui, em <strong>Acompanhar pelo protocolo</strong>.`
            : 'Como você não informou e-mail, guarde este protocolo: a resposta vai aparecer em <strong>Acompanhar pelo protocolo</strong>.'
        }</p>
        <button type="button" class="btn-principal" data-atd-fechar-ok>Fechar</button>
      </div>`;
    ligarComum();
    dlg.querySelector('[data-atd-fechar-ok]').addEventListener('click', () => dlg.close());
  }

  function telaConsultar(codigo = '') {
    let salvos = [];
    try {
      salvos = JSON.parse(localStorage.getItem('buzu_protocolos') || '[]');
    } catch (_e) {}
    dlg.innerHTML = `
      ${cabecalho('Acompanhar mensagem')}
      <form class="atd-form" novalidate>
        <label>Protocolo<input name="protocolo" maxlength="12" placeholder="BR-XXXX-XXXX" value="${esc(codigo || salvos[0] || '')}" autocapitalize="characters"></label>
        ${salvos.length > 1 ? `<p class="atd-ajuda">Enviados deste aparelho: ${salvos.map(p => `<button type="button" class="atd-link" data-protocolo="${esc(p)}">${esc(p)}</button>`).join(' ')}</p>` : ''}
        <div class="atd-acoes"><button type="submit" class="btn-principal"><i class="bi bi-search" aria-hidden="true"></i> Consultar</button></div>
        <div class="atd-resultado" aria-live="polite"></div>
      </form>`;
    ligarComum();
    const form = dlg.querySelector('form');
    const saida = dlg.querySelector('.atd-resultado');
    dlg.querySelectorAll('[data-protocolo]').forEach(b =>
      b.addEventListener('click', () => {
        form.protocolo.value = b.dataset.protocolo;
        form.requestSubmit();
      })
    );
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const cod = form.protocolo.value.trim().toUpperCase();
      saida.innerHTML = '<p class="atd-ajuda">Consultando…</p>';
      try {
        const r = await fetch(`/api/atendimento/protocolo/${encodeURIComponent(cod)}`, { cache: 'no-cache' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.erro || 'Protocolo não encontrado.');
        const tipo = TIPOS.find(t => t.valor === j.tipo)?.rotulo || 'Mensagem';
        const data = d => (d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
        saida.innerHTML = `
          <div class="atd-situacao atd-situacao--${esc(j.status)}">
            <strong>${esc(STATUS[j.status] || j.status)}</strong>
            <span>${esc(tipo)}${j.linha ? ` • linha ${esc(j.linha)}` : ''} • enviada em ${esc(data(j.criadoEm))}</span>
          </div>
          ${j.resposta ? `<div class="atd-resposta"><p class="atd-ajuda">Resposta da equipe${j.respondidoEm ? ` (${esc(data(j.respondidoEm))})` : ''}:</p><p>${esc(j.resposta).replace(/\n/g, '<br>')}</p></div>` : '<p class="atd-ajuda">Ainda não há resposta. Volte mais tarde.</p>'}`;
      } catch (err) {
        saida.innerHTML = `<p class="atd-erro">${esc(err.message)}</p>`;
      }
    });
    if (form.protocolo.value) form.requestSubmit();
  }

  /** Abre o formulário. ctx: { tipo, linha, local } para já vir preenchido. */
  function abrir(ctx = {}) {
    if (!dlg) montar();
    telaEnviar(ctx);
    if (!dlg.open) dlg.showModal();
  }

  function abrirConsulta(codigo = '') {
    if (!dlg) montar();
    telaConsultar(codigo);
    if (!dlg.open) dlg.showModal();
  }

  document.addEventListener('click', e => {
    const gatilho = e.target.closest?.('[data-atendimento]');
    if (!gatilho) return;
    e.preventDefault();
    abrir({ tipo: gatilho.dataset.atendimento || 'duvida', linha: gatilho.dataset.linha || '', local: gatilho.dataset.local || '' });
  });

  window.BuzuAtendimento = { abrir, abrirConsulta };
})();
