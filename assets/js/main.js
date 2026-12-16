/* Studio Camuso Giuseppe — comportamento della pagina.
   Script classico, senza dipendenze: funziona anche aprendo il file da disco.
   Senza questo script la pagina resta leggibile e i disegni sono già completi. */
(function () {
  'use strict';

  var radice = document.documentElement;
  var movimentoRidotto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var limita = function (valore) { return Math.min(1, Math.max(0, valore)); };

  /* Esegue `aggiorna` al più una volta per fotogramma mentre si scorre o si ridimensiona. */
  function alloScorrimento(aggiorna) {
    var inAttesa = false;
    var richiedi = function () {
      if (inAttesa) return;
      inAttesa = true;
      window.requestAnimationFrame(function () {
        inAttesa = false;
        aggiorna();
      });
    };
    window.addEventListener('scroll', richiedi, { passive: true });
    window.addEventListener('resize', richiedi);
    aggiorna();
  }

  /* ── Menu sugli schermi stretti ── */
  var bottone = document.querySelector('.apri-menu');
  var menu = document.getElementById('menu');
  if (bottone && menu) {
    var mostraMenu = function (aperto) {
      menu.classList.toggle('aperto', aperto);
      bottone.setAttribute('aria-expanded', String(aperto));
    };
    bottone.addEventListener('click', function () {
      mostraMenu(!menu.classList.contains('aperto'));
    });
    menu.addEventListener('click', function (evento) {
      if (evento.target && evento.target.closest && evento.target.closest('a')) mostraMenu(false);
    });
    document.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape' && menu.classList.contains('aperto')) {
        mostraMenu(false);
        if (bottone.focus) bottone.focus();
      }
    });
  }

  /* Chi vuole sapere quando il proprio disegno parte, entra o esce dallo schermo si registra
     qui con il nome del suo effetto: riceve (sulloSchermo, partito). */
  var alCambio = {};

  /* I movimenti che continuano da soli si possono fermare: ognuno registra qui, con il nome
     del suo comando di pausa, la funzione che lo ferma (true) o lo fa ripartire (false). */
  var pause = {};

  /* ── Progettazione: la travatura risponde a un carico che si sposta ──
     Sforzi e spostamenti arrivano dal calcolo in travatura.js; qui si aggiornano le aste
     (tese in grigio, compresse in verde, più marcate dove lo sforzo è maggiore), i nodi
     e la freccia del carico. Il carico segue il puntatore, il dito o il cursore da tastiera;
     lasciato a sé va piano da un capo all'altro. */
  var travatura = document.querySelector('[data-effetto="travatura"]');
  if (travatura && window.creaTravatura) {
    (function () {
      var modello = window.creaTravatura();
      var aste = Array.prototype.slice.call(travatura.querySelectorAll('.asta'));
      var nodi = Array.prototype.slice.call(travatura.querySelectorAll('.nodi circle'));
      var carico = travatura.querySelector('.carico');
      var carrello = travatura.querySelector('.carrello');
      var cursore = document.getElementById('posizione-carico');
      if (aste.length !== modello.aste.length || nodi.length !== modello.nodi.length || !carico) return;

      var RIQUADRO = { x: 56, larghezza: 1088 };   /* come il viewBox del disegno */
      var FRECCIA = 30;      /* abbassamento massimo in unità del disegno: è esagerato apposta */
      var ATTESA = 1900;     /* il tempo di tracciare il disegno, prima di caricarlo */
      var SALITA = 900;      /* il carico cresce da zero */
      var PERIODO = 18000;   /* andata e ritorno del carico lasciato a sé */
      var scala = FRECCIA / modello.frecciaMassima;
      var centro = (modello.X_MIN + modello.X_MAX) / 2;
      var ampiezza = (modello.X_MAX - modello.X_MIN) / 2;
      var nelCorrente = function (x) { return Math.min(modello.X_MAX, Math.max(modello.X_MIN, x)); };

      var x = movimentoRidotto ? centro : modello.X_MIN;   /* posizione del carico */
      var bersaglio = x;
      var intensita = 0;                                   /* da 0 (scarica) a 1 */
      var unita = 1;                                       /* unità del disegno per pixel di tratto */
      var avviata = false, inVista = true, inAttesa = false;
      var partenza = null, ultimo = null;
      var guidato = false, premuto = false, dalCursore = false, inPausa = false;
      var ripresa = 0, origine = null, fase = 0;

      function misura() {
        var larghezza = travatura.getBoundingClientRect().width;
        unita = larghezza > 0
          ? (RIQUADRO.larghezza / larghezza) * Math.min(1.15, Math.max(0.5, larghezza / 930))
          : 1;
      }

      function disegna() {
        var s = modello.stato(x);
        var p = modello.nodi.map(function (n, k) {
          return [n[0] + scala * intensita * s.u[2 * k], n[1] + scala * intensita * s.u[2 * k + 1]];
        });
        modello.aste.forEach(function (a, m) {
          var asta = aste[m];
          var sforzo = intensita * s.sforzi[m];
          var quota = Math.min(1, Math.abs(sforzo) / modello.sforzoMassimo);
          asta.setAttribute('d', 'M' + p[a[0]][0].toFixed(2) + ',' + p[a[0]][1].toFixed(2) +
            ' L' + p[a[1]][0].toFixed(2) + ',' + p[a[1]][1].toFixed(2));
          asta.classList.toggle('compressa', quota >= 0.02 && sforzo < 0);
          asta.classList.toggle('tesa', quota >= 0.02 && sforzo > 0);
          /* Scarica, la travatura ha il tratto uniforme del disegno; il carico lo differenzia. */
          asta.style.strokeWidth = (unita * (1.6 + intensita * (2.8 * Math.pow(quota, 0.75) - 0.6))).toFixed(2);
          asta.style.strokeOpacity = (1 - intensita * 0.64 * (1 - Math.pow(quota, 0.55))).toFixed(3);
        });
        nodi.forEach(function (nodo, k) {
          nodo.setAttribute('cx', p[k][0].toFixed(2));
          nodo.setAttribute('cy', p[k][1].toFixed(2));
        });
        if (carrello) carrello.setAttribute('transform', 'translate(' + (p[8][0] - modello.nodi[8][0]).toFixed(2) + ' 0)');
        var a = p[9 + s.campo], b = p[10 + s.campo];
        carico.setAttribute('transform', 'translate(' +
          (a[0] + (b[0] - a[0]) * s.frazione).toFixed(2) + ' ' +
          (a[1] + (b[1] - a[1]) * s.frazione).toFixed(2) + ')');
        if (cursore) {
          var metri = (x - 100) / 1000 * 24;
          if (!dalCursore) cursore.value = metri.toFixed(2);
          cursore.setAttribute('aria-valuetext', 'Carico a ' + metri.toFixed(1).replace('.', ',') + " m dall'appoggio sinistro");
        }
      }

      function passo(ora) {
        inAttesa = false;
        if (partenza === null) partenza = ora;
        var dt = ultimo === null ? 16 : Math.min(64, ora - ultimo);
        ultimo = ora;
        if (movimentoRidotto) {
          intensita = 1;
          x = bersaglio;
        } else {
          var trascorso = ora - partenza;
          var salita = limita((trascorso - ATTESA) / SALITA);
          intensita = salita * salita * (3 - 2 * salita);
          if (!guidato && !inPausa && trascorso >= ATTESA && ora >= ripresa) {
            if (origine === null) {
              origine = ora;
              fase = Math.asin(Math.max(-1, Math.min(1, (x - centro) / ampiezza)));
            }
            dalCursore = false;
            bersaglio = centro + ampiezza * Math.sin(fase + (ora - origine) / PERIODO * 2 * Math.PI);
          }
          x += (bersaglio - x) * (1 - Math.exp(-dt / 160));
        }
        disegna();
        /* In pausa, raggiunto il punto in cui il carico è stato lasciato, non c'è altro da disegnare. */
        var arrivato = inPausa && !guidato && intensita >= 1 && Math.abs(bersaglio - x) < 0.05;
        if (inVista && !movimentoRidotto && !arrivato) richiedi();
      }

      function richiedi() {
        if (inAttesa || !avviata) return;
        inAttesa = true;
        window.requestAnimationFrame(passo);
      }

      function guida(evento) {
        var riquadro = travatura.getBoundingClientRect();
        if (!(riquadro.width > 0)) return;
        guidato = true;
        dalCursore = false;
        origine = null;
        bersaglio = nelCorrente(RIQUADRO.x + (evento.clientX - riquadro.left) / riquadro.width * RIQUADRO.larghezza);
        richiedi();
      }

      function lascia() {
        if (!guidato && !premuto) return;
        guidato = false;
        premuto = false;
        ripresa = window.performance.now() + 1500;
        richiedi();
      }

      travatura.addEventListener('pointerdown', function (evento) { premuto = true; guida(evento); });
      travatura.addEventListener('pointermove', function (evento) {
        if (evento.pointerType === 'mouse' || premuto) guida(evento);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (tipo) {
        travatura.addEventListener(tipo, lascia);
      });

      if (cursore) {
        cursore.addEventListener('input', function () {
          var metri = parseFloat(cursore.value);
          if (isNaN(metri)) return;
          guidato = false;
          dalCursore = true;
          origine = null;
          bersaglio = nelCorrente(100 + metri / 24 * 1000);
          ripresa = window.performance.now() + 6000;
          richiedi();
        });
      }

      window.addEventListener('resize', function () { misura(); richiedi(); });

      pause.travatura = function (ferma) {
        inPausa = ferma;
        origine = null;
        richiedi();
      };

      alCambio.travatura = function (sulloSchermo, partita) {
        if (partita && !avviata) {
          avviata = true;
          misura();
        }
        inVista = sulloSchermo;
        if (inVista) richiedi();
      };
    })();
  }

  /* ── Effetti: partono quando il disegno entra nello schermo ──
     La scansione della diagnostica gira in ciclo, quindi si ferma quando esce;
     la travatura resta osservata per fermare il carico quando non si vede. */
  var effetti = Array.prototype.slice.call(document.querySelectorAll('[data-effetto]'));
  if (movimentoRidotto || !window.IntersectionObserver) {
    effetti.forEach(function (elemento) {
      elemento.classList.add('in-vista');
      if (alCambio[elemento.dataset.effetto]) alCambio[elemento.dataset.effetto](true, true);
    });
  } else {
    /* Quanto basta per dire che un disegno è sullo schermo: un ottavo per la travatura,
       che è larga e bassa, un terzo per gli altri. Un elemento più alto della finestra (zoom forte)
       a un terzo non arriva mai: allora basta che riempia metà finestra. Le soglie fitte
       in basso servono a ricevere la notifica anche in quel caso. */
    var abbastanzaVisibile = function (voce) {
      if (!voce.isIntersecting) return false;
      var soglia = voce.target.dataset.effetto === 'travatura' ? 0.12 : 0.3;
      return voce.intersectionRatio >= soglia || voce.intersectionRect.height >= 0.5 * window.innerHeight;
    };
    var osservatore = new window.IntersectionObserver(function (voci) {
      voci.forEach(function (voce) {
        var elemento = voce.target;
        var visibile = abbastanzaVisibile(voce);
        var effetto = elemento.dataset.effetto;
        if (effetto === 'diagnostica') {
          elemento.classList.toggle('in-vista', visibile);
        } else if (visibile) {
          elemento.classList.add('in-vista');
          if (!alCambio[effetto]) osservatore.unobserve(elemento);
        }
        if (alCambio[effetto]) alCambio[effetto](voce.isIntersecting, elemento.classList.contains('in-vista'));
      });
    }, { threshold: [0, 0.01, 0.02, 0.04, 0.08, 0.12, 0.16, 0.3] });
    effetti.forEach(function (elemento) { osservatore.observe(elemento); });
  }

  /* ── Progettazione: lo scorrimento porta il telaio da schizzo (0) a esecutivo (1) ──
     Su schermo largo il disegno resta fermo accanto al testo e segue la sezione;
     su schermo stretto scorre con la pagina e segue se stesso. */
  var telaio = document.querySelector('[data-effetto="progettazione"]');
  if (telaio && !movimentoRidotto) {
    var sezioneTelaio = telaio.closest('section');
    var schermoLargo = window.matchMedia('(min-width: 900px)');
    alloScorrimento(function () {
      var finestra = window.innerHeight;
      var avanzamento;
      if (schermoLargo.matches && sezioneTelaio) {
        var sezione = sezioneTelaio.getBoundingClientRect();
        avanzamento = (0.75 * finestra - sezione.top) / (sezione.height - 0.25 * finestra);
      } else {
        avanzamento = (0.85 * finestra - telaio.getBoundingClientRect().top) / (0.6 * finestra);
      }
      telaio.style.setProperty('--avanzamento', limita(avanzamento).toFixed(3));
      if (avanzamento >= 1 && alCambio.disegnoCompleto) alCambio.disegnoCompleto();
    });
  }

  /* ── Progettazione: il telaio si spinge di lato ──
     Trascinandolo, i piani traslano e i pilastri si inflettono; rilasciato, torna dritto
     oscillando e smorzandosi. Spostamenti e oscillazione arrivano dal modello in telaio.js.
     Con il movimento ridotto il telaio segue la spinta e torna dritto senza oscillare. */
  if (telaio && window.creaTelaio) {
    (function () {
      var modello = window.creaTelaio();
      var parti = {
        pilastriSotto: telaio.querySelector('.pilastri-sotto'),
        travePrimo: telaio.querySelector('.trave-primo'),
        pilastriSopra: telaio.querySelector('.pilastri-sopra'),
        traveTetto: telaio.querySelector('.trave-tetto'),
        pieno: telaio.querySelector('.sezione-piena')
      };
      var nomi = Object.keys(parti);
      if (nomi.some(function (nome) { return !parti[nome]; })) return;
      var cursore = document.getElementById('spinta-telaio');

      var CORSA = 0.25;        /* frazione della larghezza del disegno che dà la spinta piena */
      var stato = { d: [0, 0], v: [0, 0] };
      var premuto = false, trascinato = false, daTrascinamento = 0, daTastiera = 0, ascissaInizio = 0;
      var inAttesa = false, ultimo = null, cennoFatto = false;

      var spinta = function () { return premuto ? daTrascinamento : daTastiera; };

      function disegna() {
        var t = modello.tracciati(stato.d[0], stato.d[1]);
        nomi.forEach(function (nome) { parti[nome].setAttribute('d', t[nome]); });
      }

      function passo(ora) {
        inAttesa = false;
        var dt = ultimo === null ? 0.016 : Math.min(0.064, (ora - ultimo) / 1000);
        ultimo = ora;
        var p = spinta();
        /* Tenuto, il telaio segue la mano senza rimbalzi; lasciato, vibra con poco smorzamento. */
        modello.avanza(stato, p, dt, p !== 0 ? 0.6 : 0.07);
        if (p === 0 && modello.fermo(stato)) {
          stato.d = [0, 0];
          stato.v = [0, 0];
          ultimo = null;
          disegna();
          return;
        }
        disegna();
        richiedi();
      }

      function richiedi() {
        if (movimentoRidotto) {
          stato.d = modello.statico(spinta());
          disegna();
          return;
        }
        if (inAttesa) return;
        inAttesa = true;
        window.requestAnimationFrame(passo);
      }

      telaio.addEventListener('pointerdown', function (evento) {
        premuto = true;
        trascinato = false;
        daTrascinamento = 0;
        ascissaInizio = evento.clientX;
        if (telaio.setPointerCapture && evento.pointerId !== undefined) {
          try { telaio.setPointerCapture(evento.pointerId); } catch (errore) { /* puntatore già rilasciato */ }
        }
      });
      telaio.addEventListener('pointermove', function (evento) {
        if (!premuto) return;
        var larghezza = telaio.getBoundingClientRect().width;
        if (!(larghezza > 0)) return;
        if (Math.abs(evento.clientX - ascissaInizio) > 4) trascinato = true;
        daTrascinamento = Math.max(-1, Math.min(1, (evento.clientX - ascissaInizio) / (CORSA * larghezza)));
        richiedi();
      });
      telaio.addEventListener('pointerup', function () {
        if (!premuto) return;
        premuto = false;
        /* Un tocco senza trascinare è una spinta breve, dal lato toccato verso l'altro:
           così il telaio si muove anche per chi non può trascinare. */
        if (!trascinato && !movimentoRidotto && spinta() === 0) {
          var riquadro = telaio.getBoundingClientRect();
          var verso = ascissaInizio < riquadro.left + riquadro.width / 2 ? 1 : -1;
          var limite = 0.8 * modello.FRECCIA * modello.PULSAZIONE;
          var slancio = Math.max(-limite, Math.min(limite, stato.v[1] + verso * 9 * modello.PULSAZIONE));
          stato.v = [slancio * modello.FORMA[0], slancio];
        }
        richiedi();
      });
      telaio.addEventListener('pointercancel', function () {
        if (!premuto) return;
        premuto = false;
        richiedi();
      });

      if (cursore) {
        cursore.addEventListener('input', function () {
          var valore = parseFloat(cursore.value);
          if (isNaN(valore)) return;
          daTastiera = Math.max(-1, Math.min(1, valore / 10));
          cursore.setAttribute('aria-valuetext', valore === 0
            ? 'Nessuna spinta'
            : 'Spinta verso ' + (valore > 0 ? 'destra' : 'sinistra') + ', ' + Math.abs(valore) + ' su 10');
          richiedi();
        });
        cursore.setAttribute('aria-valuetext', 'Nessuna spinta');
      }

      /* Quando il disegno è completo il telaio oscilla appena, una volta: dice che si può spingere. */
      alCambio.disegnoCompleto = function () {
        if (cennoFatto) return;
        cennoFatto = true;
        if (movimentoRidotto || premuto || spinta() !== 0 || !modello.fermo(stato)) return;
        var slancio = 6 * modello.PULSAZIONE;
        stato.v = [slancio * modello.FORMA[0], slancio * modello.FORMA[1]];
        richiedi();
      };
    })();
  }

  /* ── Pausa: i comandi compaiono solo dove c'è un movimento continuo da fermare ── */
  var scansione = document.querySelector('[data-effetto="diagnostica"]');
  if (scansione) {
    pause.diagnostica = function (ferma) { scansione.classList.toggle('in-pausa', ferma); };
  }
  if (!movimentoRidotto) {
    Array.prototype.forEach.call(document.querySelectorAll('.pausa'), function (comando) {
      var nome = comando.dataset.pausa;
      if (!pause[nome]) return;
      var fermo = false;
      comando.hidden = false;
      comando.addEventListener('click', function () {
        fermo = !fermo;
        pause[nome](fermo);
        comando.textContent = fermo ? 'Riprendi il movimento' : 'Ferma il movimento';
      });
    });
  }

  /* ── Testata: si compatta appena si lascia la cima della pagina ── */
  var testata = document.querySelector('.testata');
  if (testata) {
    /* Il nome nella testata compare quando il titolo, che è lo stesso nome, è uscito di vista. */
    var titolo = document.querySelector('h1');
    alloScorrimento(function () {
      testata.classList.toggle('compatta', window.scrollY > 24);
      testata.classList.toggle('con-nome', !titolo || titolo.getBoundingClientRect().bottom < testata.offsetHeight);
    });
  }

  /* ── Menu: segna la sezione che si sta leggendo ── */
  var voci = Array.prototype.slice.call(document.querySelectorAll('.menu a'));
  var sezioni = Array.prototype.slice.call(document.querySelectorAll('main section[id]'));
  if (voci.length && sezioni.length && window.IntersectionObserver) {
    var lettore = new window.IntersectionObserver(function (osservate) {
      osservate.forEach(function (osservata) {
        if (!osservata.isIntersecting) return;
        voci.forEach(function (voce) {
          if (voce.getAttribute('href') === '#' + osservata.target.id) voce.setAttribute('aria-current', 'true');
          else voce.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sezioni.forEach(function (sezione) { lettore.observe(sezione); });
  }

  radice.classList.add('js');
  window.sitoPronto = true;
})();
