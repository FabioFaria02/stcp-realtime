import { describe, expect, it } from 'vitest';
import { parseAlertDetail, parseAlerts } from '../../proxy/handler';

const LIST = `
<div class="list-changes">
 <div class="card regular-shadow"> <div class="card-body"> <div class="row">
  <div class="col-lg-3 order-lg-3"> <div class="date">A PARTIR 1 DEZEMBRO 2026</div> </div>
  <div class="col-lg order-lg-1"> <span class="list-change-title">ALTERA&Ccedil;&Atilde;O DEFINITIVA PERCURSO - CORUJEIRA - PORTO</span>
   <div class="list-lines"> <div class="line csp-inline-1" >404</div> <div class="line csp-inline-2" >5M</div> </div>
   <div class="resume"> </div>
   <a href="/pt/viajar/alteracoes-de-servico/alteracao-definitiva-percurso-corujeira-porto" class="view-details">Ver detalhes</a>
  </div> </div> </div> </div>
 <div class="card regular-shadow"> <div class="card-body"><span class="list-change-title">SEM LINK</span></div></div>
</div>`;

describe('parseAlerts', () => {
  it('extrai título, data, linhas e link', () => {
    const a = parseAlerts(LIST);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({
      id: 'alteracao-definitiva-percurso-corujeira-porto',
      title: 'ALTERAÇÃO DEFINITIVA PERCURSO - CORUJEIRA - PORTO',
      date: 'A PARTIR 1 DEZEMBRO 2026',
      lines: ['404', '5M'],
    });
    expect(a[0].url).toBe('https://stcp.pt/pt/viajar/alteracoes-de-servico/alteracao-definitiva-percurso-corujeira-porto');
  });
});

describe('parseAlertDetail', () => {
  it('converte o corpo em parágrafos com entidades HTML', () => {
    const html = `<h1>ALTERA&Ccedil;&Atilde;O DE PERCURSO</h1>
      <div class="card-body" ><p><strong>IDA</strong></p><p>Rotunda da Bonj&oacute;ia, R. &ldquo;A Invenc&iacute;vel&rdquo; e percurso normal.</p></div></div>`;
    const d = parseAlertDetail('x', html);
    expect(d.title).toBe('ALTERAÇÃO DE PERCURSO');
    expect(d.paragraphs).toEqual(['IDA', 'Rotunda da Bonjóia, R. “A Invencível” e percurso normal.']);
  });
});
