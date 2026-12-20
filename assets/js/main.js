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

  /* ── Filmati dei settori: ognuno gira solo mentre si vede ──
     Parte da solo, muto, quando entra nello schermo e si ferma quando esce. Al posto della barra
     del lettore c'è un solo comando, che lo ferma e lo riavvia: se chi guarda lo ferma, resta
     fermo. Con il movimento ridotto non parte da solo, e il comando lo avvia. */
  var filmati = Array.prototype.slice.call(document.querySelectorAll('video.filmato'));
  filmati.forEach(function (filmato) {
    var comando = filmato.play && filmato.parentNode && filmato.parentNode.querySelector('.filmato-comando');
    if (!comando) return;
    var aggiorna = function () {
      comando.classList.toggle('fermo', filmato.paused);
      comando.setAttribute('aria-label', filmato.paused ? 'Avvia il filmato' : 'Ferma il filmato');
    };
    filmato.removeAttribute('controls');
    comando.hidden = false;
    comando.addEventListener('click', function () {
      if (filmato.paused) {
        var avvio = filmato.play();
        if (avvio && avvio.catch) avvio.catch(function () { /* il browser non lo lascia partire */ });
      } else {
        filmato.pause();
      }
    });
    filmato.addEventListener('play', aggiorna);
    filmato.addEventListener('pause', aggiorna);
    aggiorna();
  });

  /* ── Filmato unico: il nome del settore segue le scene ──
     I capitoli stanno nell'elenco sotto il filmato, ognuno con i suoi secondi: quello in corso
     si accende e il suo nome compare sopra il filmato. */
  filmati.forEach(function (filmato) {
    var figura = filmato.parentNode;
    var etichetta = figura && figura.querySelector && figura.querySelector('.film-capitolo');
    var capitoli = Array.prototype.slice.call(document.querySelectorAll('.film-capitoli a'));
    if (!filmato.hasAttribute || !filmato.hasAttribute('data-capitoli') || !etichetta || !capitoli.length) return;
    var corrente = null;
    var segna = function () {
      var t = filmato.currentTime || 0;
      var trovato = null;
      capitoli.forEach(function (capitolo) {
        if (t >= Number(capitolo.getAttribute('data-da')) && t < Number(capitolo.getAttribute('data-a'))) trovato = capitolo;
      });
      if (trovato === corrente) return;
      corrente = trovato;
      capitoli.forEach(function (capitolo) { capitolo.classList.toggle('in-corso', capitolo === trovato); });
      etichetta.textContent = trovato ? trovato.textContent : '';
      var detto = trovato && trovato.parentNode && trovato.parentNode.querySelector && trovato.parentNode.querySelector('.film-detto');
      if (detto && document.createElement) {
        var riga = document.createElement('span');
        riga.textContent = detto.textContent;
        etichetta.appendChild(riga);
      }
      etichetta.hidden = !trovato;
    };
    filmato.addEventListener('timeupdate', segna);
    filmato.addEventListener('play', segna);
  });
  if (filmati.length && window.IntersectionObserver && !movimentoRidotto) {
    (function () {
      var guardiano = new window.IntersectionObserver(function (voci) {
        voci.forEach(function (voce) { voce.target.cambiaVista(voce.isIntersecting); });
      }, { threshold: 0.35 });
      filmati.forEach(function (filmato) {
        if (!filmato.play) return;
        var fermatoDaChiGuarda = false;
        var fermatoDalloScript = false;
        filmato.addEventListener('pause', function () {
          if (!fermatoDalloScript) fermatoDaChiGuarda = true;
          fermatoDalloScript = false;
        });
        filmato.addEventListener('play', function () { fermatoDaChiGuarda = false; });
        filmato.cambiaVista = function (sulloSchermo) {
          if (sulloSchermo && !fermatoDaChiGuarda) {
            var avvio = filmato.play();
            if (avvio && avvio.catch) avvio.catch(function () { /* il browser non lo lascia partire da solo */ });
          } else if (!sulloSchermo && !filmato.paused) {
            fermatoDalloScript = true;
            filmato.pause();
          }
        };
        guardiano.observe(filmato);
      });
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
  var sezioni = Array.prototype.slice.call(document.querySelectorAll('main section[id], main article[id]'));
  if (voci.length && sezioni.length && window.IntersectionObserver) {
    /* Più schede possono stare sulla stessa riga: tra quelle in vista resta accesa la voce già
       accesa, e subito dopo un clic nel menu vale la voce cliccata, non quella a metà schermo. */
    var inVista = [];
    var fermoFino = 0;
    /* Una voce vale per la sua sezione e per quelle che raccoglie (data-anche, o la sua tendina). */
    var riguarda = function (voce, id) {
      if (voce.getAttribute('href') === '#' + id) return true;
      var anche = (voce.getAttribute('data-anche') || '').split(' ');
      var gruppo = voce.parentNode;
      if (gruppo && gruppo.classList && gruppo.classList.contains('menu-gruppo') && gruppo.querySelectorAll) {
        Array.prototype.forEach.call(gruppo.querySelectorAll('.menu-tendina a'), function (sotto) {
          anche.push(sotto.getAttribute('href').slice(1));
        });
      }
      return anche.indexOf(id) >= 0;
    };
    var accendi = function (id) {
      voci.forEach(function (voce) {
        if (riguarda(voce, id)) voce.setAttribute('aria-current', 'true');
        else voce.removeAttribute('aria-current');
      });
    };
    voci.forEach(function (voce) {
      voce.addEventListener('click', function () {
        fermoFino = Date.now() + 1500;
        accendi(voce.getAttribute('href').slice(1));
      });
    });
    var lettore = new window.IntersectionObserver(function (osservate) {
      osservate.forEach(function (osservata) {
        var posto = inVista.indexOf(osservata.target.id);
        if (osservata.isIntersecting && posto < 0) inVista.push(osservata.target.id);
        if (!osservata.isIntersecting && posto >= 0) inVista.splice(posto, 1);
      });
      if (Date.now() < fermoFino || !inVista.length) return;
      /* L'articolo conta più della sezione che lo contiene. */
      var scelta = inVista.filter(function (id) { return voci.some(function (voce) { return voce.getAttribute('href') === '#' + id; }); }).pop();
      accendi(scelta || inVista[0]);
    }, { rootMargin: '-45% 0px -50% 0px' });
    sezioni.forEach(function (sezione) { lettore.observe(sezione); });
  }

  /* ── Chi siamo e cantieri: sul telefono il seguito si apre con un tasto ── */
  Array.prototype.forEach.call(document.querySelectorAll('.leggi-tutto'), function (tasto) {
    var seguito = document.getElementById(tasto.getAttribute('aria-controls'));
    if (!seguito) return;
    var apri = tasto.getAttribute('data-apri') || 'Leggi di più';
    var chiudi = tasto.getAttribute('data-chiudi') || 'Mostra meno';
    tasto.hidden = false;
    tasto.addEventListener('click', function () {
      var aperto = seguito.classList.toggle('aperto');
      tasto.setAttribute('aria-expanded', aperto ? 'true' : 'false');
      tasto.textContent = aperto ? chiudi : apri;
    });
  });

  /* ── Menu: le tendine si aprono anche con il tasto, per chi usa tastiera o dito ── */
  Array.prototype.forEach.call(document.querySelectorAll('.menu-freccia'), function (freccia) {
    var gruppo = freccia.parentNode;
    var apri = function (aperta) {
      gruppo.classList.toggle('aperta', aperta);
      freccia.setAttribute('aria-expanded', aperta ? 'true' : 'false');
    };
    freccia.addEventListener('click', function (evento) {
      evento.stopPropagation();
      apri(!gruppo.classList.contains('aperta'));
    });
    gruppo.addEventListener('mouseleave', function () { gruppo.classList.remove('chiusa'); });
    gruppo.addEventListener('keydown', function (evento) { if (evento.key === 'Escape') { apri(false); freccia.focus(); } });
    gruppo.addEventListener('focusout', function (evento) {
      if (!evento.relatedTarget || !gruppo.contains(evento.relatedTarget)) apri(false);
    });
    Array.prototype.forEach.call(gruppo.querySelectorAll('a'), function (voce) {
      voce.addEventListener('click', function () {
        apri(false);
        gruppo.classList.add('chiusa');
        if (voce.blur) voce.blur();
      });
    });
  });

  /* ── Collegamenti interni: si arriva al titolo, non alla fascia vuota sopra ──
     Ogni sezione ha un margine alto in cima; lo si toglie dal punto di arrivo, lasciando solo un respiro. */
  var allineaArrivi = function () {
    var respiro = window.innerWidth < 760 ? 28 : 44;
    var testata = document.querySelector('header');
    var disponibile = window.innerHeight - (testata ? testata.getBoundingClientRect().bottom : 0);
    Array.prototype.forEach.call(document.querySelectorAll('main > section[id]'), function (sezione) {
      if (sezione.id === 'apertura') return;
      var cima = sezione.getBoundingClientRect().top;
      var vuoto = Infinity;
      var fondo = 0;
      Array.prototype.forEach.call(sezione.querySelectorAll('h2, h3, p, ul, dl, figure, svg, img'), function (pezzo) {
        var r = pezzo.getBoundingClientRect();
        if (r.height > 0) {
          vuoto = Math.min(vuoto, r.top - cima);
          fondo = Math.max(fondo, r.bottom - cima);
        }
      });
      if (vuoto === Infinity) vuoto = 0;
      /* Se il contenuto entra per intero nella finestra lo si porta al centro; altrimenti si arriva al titolo. */
      var contenuto = fondo - vuoto;
      var margine = contenuto + 2 * respiro <= disponibile ? (disponibile - contenuto) / 2 : respiro;
      sezione.style.scrollMarginTop = Math.round(margine - vuoto) + 'px';
    });
  };
  allineaArrivi();
  window.addEventListener('resize', allineaArrivi);

  /* ── Travatura sulla griglia: il carrello di destra cade su un incrocio dei riquadri di fondo ──
     La griglia della sezione ha un passo di cinque quadretti e parte dal suo angolo in alto a sinistra. */
  var travaturaInColonna = document.querySelector('.area-testa .figura-travatura');
  var posaTravatura = function () {
    if (!travaturaInColonna) return;
    var figura = travaturaInColonna;
    var disegno = figura.querySelector('svg');
    var sezione = figura.closest ? figura.closest('section') : null;
    if (!disegno || !sezione) return;
    figura.style.maxWidth = '';
    figura.style.marginTop = '';
    if (window.innerWidth < 760) return;
    var passo = 160;
    var s = sezione.getBoundingClientRect();
    var f = figura.getBoundingClientRect();
    var colonna = figura.parentNode.getBoundingClientRect().width;
    var quota = (1100 - 56) / 1088; /* ascissa del carrello nel disegno */
    var sinistra = f.left - s.left;
    var larghezza = (Math.floor((sinistra + colonna * quota) / passo) * passo - sinistra) / quota;
    if (larghezza < colonna * 0.6) return;
    figura.style.maxWidth = larghezza + 'px';
    var d = disegno.getBoundingClientRect();
    var appoggio = d.top - s.top + d.height * (250 / 356);
    var scarto = Math.round(appoggio / passo) * passo - appoggio;
    var margine = parseFloat(window.getComputedStyle(figura).marginTop) || 0;
    if (margine + scarto < 12) scarto += passo;
    figura.style.marginTop = (margine + scarto) + 'px';
  };
  posaTravatura();
  window.addEventListener('resize', posaTravatura);
  window.addEventListener('load', posaTravatura);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(posaTravatura);

  radice.classList.add('js');
  window.sitoPronto = true;
})();
