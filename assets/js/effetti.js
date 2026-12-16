/* Effetti di superficie, tutti facoltativi: la griglia che si accende attorno al puntatore,
   i riquadri d'accesso che si inclinano verso di lui, e le fotografie dei lavori, che entrano
   con una scansione e si aprono grandi con un tocco. Senza questo file la pagina è completa. */
(function () {
  'use strict';
  var movimentoRidotto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var conPuntatore = window.matchMedia('(hover: hover)').matches;
  var radice = document.documentElement;

  /* ── La griglia si accende attorno al puntatore ──
     Il foglio di stile disegna la luce in (--px, --py), in coordinate di pagina: per questo
     si aggiorna anche scorrendo, quando il puntatore sta fermo ma la pagina gli passa sotto. */
  if (conPuntatore) {
    var ultimoX = null, ultimoY = null;
    var accendi = function () {
      if (ultimoX === null) return;
      radice.style.setProperty('--px', (ultimoX + (window.scrollX || 0)) + 'px');
      radice.style.setProperty('--py', (ultimoY + (window.scrollY || 0)) + 'px');
    };
    window.addEventListener('pointermove', function (evento) {
      ultimoX = evento.clientX;
      ultimoY = evento.clientY;
      accendi();
    }, { passive: true });
    window.addEventListener('scroll', accendi, { passive: true });
  }

  /* ── I riquadri d'accesso si inclinano verso il puntatore ── */
  if (conPuntatore && !movimentoRidotto) {
    Array.prototype.forEach.call(document.querySelectorAll('.accesso'), function (riquadro) {
      riquadro.addEventListener('pointermove', function (evento) {
        var bordo = riquadro.getBoundingClientRect();
        var x = (evento.clientX - bordo.left) / bordo.width - 0.5;
        var y = (evento.clientY - bordo.top) / bordo.height - 0.5;
        riquadro.style.transform = 'perspective(900px) rotateX(' + (-y * 7).toFixed(2) + 'deg) rotateY(' + (x * 9).toFixed(2) + 'deg) translateY(-4px)';
      });
      riquadro.addEventListener('pointerleave', function () { riquadro.style.transform = ''; });
    });
  }

  /* ── Fotografie dei lavori ──
     Ogni <img class="lavoro-foto"> viene messa in una cornice che è un collegamento
     all'immagine. Sopra la fotografia sta un velo con la sua copia in un solo colore:
     quando la cornice entra nello schermo una linea la attraversa e il velo si ritira. */
  var fotografie = Array.prototype.slice.call(document.querySelectorAll('img.lavoro-foto'));
  if (!fotografie.length) return;

  var conScansione = !movimentoRidotto && Boolean(window.IntersectionObserver);
  var quadri = fotografie.map(function (foto, indice) {
    var quadro = document.createElement('a');
    quadro.className = 'lavoro-quadro';
    quadro.setAttribute('href', foto.getAttribute('src') || foto.src);
    foto.parentNode.insertBefore(quadro, foto);
    quadro.appendChild(foto);
    if (conScansione) {
      var velo = document.createElement('span');
      velo.className = 'lavoro-velo';
      velo.setAttribute('aria-hidden', 'true');
      var copia = foto.cloneNode(false);
      copia.className = 'lavoro-traccia';
      copia.alt = '';
      copia.removeAttribute('id');
      velo.appendChild(copia);
      var linea = document.createElement('span');
      linea.className = 'lavoro-linea';
      linea.setAttribute('aria-hidden', 'true');
      quadro.appendChild(velo);
      quadro.appendChild(linea);
      /* Le fotografie di una stessa riga partono una dopo l'altra. */
      quadro.style.setProperty('--ritardo', (indice % 3) * 0.2 + 's');
    } else {
      quadro.classList.add('vista');
    }
    return { quadro: quadro, foto: foto };
  });

  if (conScansione) {
    var osservatore = new window.IntersectionObserver(function (voci) {
      voci.forEach(function (voce) {
        if (!voce.isIntersecting) return;
        voce.target.classList.add('vista');
        osservatore.unobserve(voce.target);
      });
    }, { threshold: 0.3 });
    quadri.forEach(function (coppia) { osservatore.observe(coppia.quadro); });
  }

  /* L'ingrandimento è una finestra di dialogo del browser: Esc la chiude e il fuoco torna
     alla fotografia. Dove non c'è, il collegamento apre semplicemente l'immagine. */
  var finestra = document.createElement('dialog');
  if (typeof finestra.showModal !== 'function') return;
  finestra.className = 'ingrandimento';
  finestra.setAttribute('aria-label', 'Fotografia ingrandita');
  var figura = document.createElement('figure');
  var grande = document.createElement('img');
  grande.alt = '';
  var piede = document.createElement('div');
  piede.className = 'ingrandimento-piede';
  var didascalia = document.createElement('figcaption');
  var modulo = document.createElement('form');
  modulo.setAttribute('method', 'dialog');
  var chiudi = document.createElement('button');
  chiudi.className = 'bottone';
  chiudi.textContent = 'Chiudi';
  modulo.appendChild(chiudi);
  piede.appendChild(didascalia);
  piede.appendChild(modulo);
  figura.appendChild(grande);
  figura.appendChild(piede);
  finestra.appendChild(figura);
  document.body.appendChild(finestra);
  /* Un tocco fuori dalla fotografia, sul fondo scuro, chiude. */
  finestra.addEventListener('click', function (evento) { if (evento.target === finestra) finestra.close(); });

  quadri.forEach(function (coppia) {
    coppia.quadro.addEventListener('click', function (evento) {
      evento.preventDefault();
      var testo = coppia.quadro.parentNode.querySelector('figcaption');
      grande.src = coppia.foto.currentSrc || coppia.foto.src;
      grande.alt = coppia.foto.alt;
      didascalia.textContent = testo ? testo.textContent : '';
      finestra.showModal();
    });
  });
})();
