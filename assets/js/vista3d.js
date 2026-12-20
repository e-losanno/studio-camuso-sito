/* Apertura: una vista 3D a fil di ferro, come lo spazio modello di un programma di calcolo.
   Il telaio è a piani rigidi, con masse e rigidezze uguali a ogni piano: forme modali e
   rapporti tra i periodi vengono dalla soluzione in forma chiusa, non da numeri scritti a mano.
   Il file espone i due calcoli (modi e camera) e, se la pagina ha la scena, la disegna. */
(function () {
  'use strict';

  /* I primi tre modi di un telaio a piani rigidi di `piani` piani uguali.
     forma: spostamento di ogni livello, base compresa, con il massimo pari a 1;
     interpiano: spostamento relativo tra un livello e il successivo, con il massimo pari a 1;
     pulsazione: in unità di radice(k/m), con k rigidezza di piano e m massa di piano. */
  function creaTelaioModale(piani) {
    return [1, 2, 3].map(function (j) {
      var angolo = (2 * j - 1) * Math.PI / (2 * piani + 1);
      var forma = [0], interpiano = [], massimo = 0, massimoInterpiano = 0, k;
      for (k = 1; k <= piani; k++) {
        forma.push(Math.sin(angolo * k));
        massimo = Math.max(massimo, Math.abs(forma[k]));
      }
      forma = forma.map(function (v) { return v / massimo; });
      for (k = 0; k < piani; k++) {
        interpiano.push(Math.abs(forma[k + 1] - forma[k]));
        massimoInterpiano = Math.max(massimoInterpiano, interpiano[k]);
      }
      return {
        forma: forma,
        interpiano: interpiano.map(function (v) { return v / massimoInterpiano; }),
        pulsazione: 2 * Math.sin(angolo / 2)
      };
    });
  }

  /* Una camera prospettica che guarda `centro` da `distanza` metri. Z è la verticale.
     imbardata: giro attorno alla verticale; alzo: quanto si guarda dall'alto. */
  function creaCamera(opzioni) {
    var centro = opzioni.centro, distanza = opzioni.distanza, vicino = opzioni.vicino || 4;
    var cx = 0, cy = 0, fuoco = 1, sinT = 0, cosT = 1, sinP = 0, cosP = 1;
    var camera = {
      /* Il punto dello schermo dove cade `centro`, e la focale in pixel. */
      inquadra: function (x, y, f) { cx = x; cy = y; fuoco = f; },
      orienta: function (imbardata, alzo) {
        sinT = Math.sin(imbardata); cosT = Math.cos(imbardata);
        sinP = Math.sin(alzo); cosP = Math.cos(alzo);
      },
      /* Coordinate nel riferimento della camera: destra, alto, profondità. */
      vista: function (x, y, z) {
        var px = x - centro.x, py = y - centro.y, pz = z - centro.z;
        var x1 = px * cosT + py * sinT, y1 = -px * sinT + py * cosT;
        return [x1, y1 * sinP + pz * cosP, distanza + y1 * cosP - pz * sinP];
      },
      schermo: function (c) { return [cx + fuoco * c[0] / c[2], cy - fuoco * c[1] / c[2]]; },
      proietta: function (x, y, z) { return camera.schermo(camera.vista(x, y, z)); },
      /* Un segmento tagliato dove passa troppo vicino alla camera; null se sta tutto dietro. */
      segmento: function (a, b) {
        if (a[2] < vicino && b[2] < vicino) return null;
        if (a[2] < vicino || b[2] < vicino) {
          var t = (vicino - a[2]) / (b[2] - a[2]);
          var taglio = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, vicino];
          if (a[2] < vicino) a = taglio; else b = taglio;
        }
        return [camera.schermo(a), camera.schermo(b)];
      },
      /* Come si vede sullo schermo una direzione dello spazio, senza prospettiva: per la terna. */
      direzione: function (dx, dy, dz) {
        var y1 = -dx * sinT + dy * cosT;
        return [dx * cosT + dy * sinT, -(y1 * sinP + dz * cosP)];
      },
      /* Il punto del piano di posa (z = 0) che sta sotto un punto dello schermo:
         l'inverso di `proietta`. Sopra l'orizzonte non c'è, e torna null. */
      suolo: function (sx, sy) {
        var X = (sx - cx) / fuoco, U = (cy - sy) / fuoco, discesa = U * cosP - sinP;
        if (discesa > -0.02) return null;
        var w = (-centro.z - distanza * sinP) / discesa;
        var x1 = w * X, y1 = w * (U * sinP + cosP) - distanza * cosP;
        return { x: x1 * cosT - y1 * sinT + centro.x, y: x1 * sinT + y1 * cosT + centro.y };
      }
    };
    return camera;
  }

  window.creaTelaioModale = creaTelaioModale;
  window.creaCamera = creaCamera;

  /* ── La scena nella pagina ── */
  var sezione = document.getElementById('apertura');
  var scena = document.querySelector('[data-vista3d]');
  var tela = document.querySelector('.vista3d-tela');
  if (!sezione || !scena || !tela || !tela.getContext) return;
  var ctx = tela.getContext('2d');
  if (!ctx) return;
  var movimentoRidotto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var XS = [0, 5, 10, 15], YS = [0, 5, 10], PIANI = 4, ALTEZZA = 3;   // metri
  var CENTRO = { x: 7.5, y: 5, z: 5.4 }, DISTANZA = 54;
  var AMPIEZZA = 1.15;   // metri in sommità: la deformata è amplificata, e la didascalia lo dice
  var PERIODO = 2.8;     // secondi sullo schermo per un'oscillazione del primo modo
  var GIRO = 0.07;       // radianti al secondo: la vista gira piano da sola
  var TRATTO = [208, 208, 204], SEGNALE = [121, 214, 179];
  var SIGLE = 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace';
  var GIRO_PIENO = 2 * Math.PI;

  /* Si mostra un solo modo, il fondamentale: è la struttura che si deve leggere a colpo d'occhio. */
  var MODI = creaTelaioModale(PIANI);
  var camera = creaCamera({ centro: CENTRO, distanza: DISTANZA });
  var stato = {
    imbardata: -0.62, alzo: 0.33, modo: 0, fase: Math.PI / 2,
    fermo: movimentoRidotto, trascina: false, velocita: GIRO, mx: null, my: null
  };
  var larghezza = 0, altezza = 0, densita = 1, riquadro = { x: 0, y: 0, w: 0, h: 0 };
  /* Su una scena stretta (telefono) il modello sale un poco e la terna passa in alto, dove c'è posto. */
  var stretta = false;
  var coordinate = scena.querySelector('.vista3d-coord');

  /* La tela copre l'apertura dall'alto fin sotto la scena; il modello sta al centro della scena. */
  function misura() {
    var rs = sezione.getBoundingClientRect(), rf = scena.getBoundingClientRect();
    larghezza = Math.round(rs.width);
    riquadro = { x: rf.left - rs.left, y: rf.top - rs.top, w: rf.width, h: rf.height };
    altezza = Math.round(Math.min(rs.height, riquadro.y + riquadro.h + 170));
    densita = Math.min(window.devicePixelRatio || 1, 2);
    tela.style.height = altezza + 'px';
    tela.width = Math.round(larghezza * densita);
    tela.height = Math.round(altezza * densita);
    stretta = riquadro.w < 520;
    camera.inquadra(
      riquadro.x + riquadro.w * 0.5,
      riquadro.y + riquadro.h * (stretta ? 0.42 : 0.5),
      Math.min(riquadro.h / 22, riquadro.w / 27) * DISTANZA
    );
  }

  function punto(x, y, z) { return camera.proietta(x, y, z); }
  function linea(p, q) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
  function poligono(punti) {
    ctx.moveTo(punti[0][0], punti[0][1]);
    for (var i = 1; i < punti.length; i++) ctx.lineTo(punti[i][0], punti[i][1]);
    ctx.closePath();
  }
  function tratto(alfa) { return 'rgba(' + TRATTO.join(',') + ',' + alfa + ')'; }
  /* Dal colore del tratto (t = 0) al verde del segnale (t = 1). */
  function sfuma(t, alfa) {
    return 'rgba(' + TRATTO.map(function (v, i) { return Math.round(v + (SEGNALE[i] - v) * t); }).join(',') + ',' + alfa + ')';
  }
  function scrivi(testo, p, allinea) {
    ctx.textAlign = allinea || 'center';
    ctx.fillText(testo, p[0], p[1]);
  }
  function numero(v) { return v.toFixed(2).replace('.', ',').replace('-', '−'); }

  /* La griglia del piano di posa, che sfuma allontanandosi dal modello. */
  function griglia(passo, raggio, alfa) {
    var fasce = [[], [], [], []], n = Math.ceil(raggio / passo), i, j;
    var ox = Math.round(CENTRO.x / passo) * passo, oy = Math.round(CENTRO.y / passo) * passo;
    function aggiungi(x0, y0, x1, y1) {
      var mx = (x0 + x1) / 2 - CENTRO.x, my = (y0 + y1) / 2 - CENTRO.y;
      var lontananza = Math.sqrt(mx * mx + my * my) / raggio;
      if (lontananza >= 1) return;
      var s = camera.segmento(camera.vista(x0, y0, 0), camera.vista(x1, y1, 0));
      if (s) fasce[Math.min(3, Math.floor((1 - lontananza) * 4))].push(s);
    }
    for (i = -n; i <= n; i++) {
      for (j = -n; j < n; j++) {
        aggiungi(ox + i * passo, oy + j * passo, ox + i * passo, oy + (j + 1) * passo);
        aggiungi(ox + j * passo, oy + i * passo, ox + (j + 1) * passo, oy + i * passo);
      }
    }
    ctx.lineWidth = 1;
    fasce.forEach(function (segmenti, fascia) {
      if (!segmenti.length) return;
      ctx.strokeStyle = tratto((alfa * Math.pow((fascia + 0.5) / 4, 1.5)).toFixed(3));
      ctx.beginPath();
      segmenti.forEach(function (s) { linea(s[0], s[1]); });
      ctx.stroke();
    });
  }

  function bolla(p, sigla) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], 9, 0, GIRO_PIENO);
    ctx.stroke();
    scrivi(sigla, [p[0], p[1] + 0.5]);
  }

  /* La terna degli assi, in basso a sinistra (in alto sulle scene strette), gira con la vista. */
  function terna() {
    var ox = riquadro.x + 30, oy = stretta ? riquadro.y + 46 : riquadro.y + riquadro.h - 34, lato = 30;
    ctx.lineWidth = 1.3;
    ctx.font = '11px ' + SIGLE;
    [['X', 1, 0, 0], ['Y', 0, 1, 0], ['Z', 0, 0, 1]].forEach(function (asse) {
      var d = camera.direzione(asse[1], asse[2], asse[3]);
      ctx.strokeStyle = asse[0] === 'X' ? sfuma(1, 0.95) : tratto(0.9);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + d[0] * lato, oy + d[1] * lato);
      ctx.stroke();
      scrivi(asse[0], [ox + d[0] * lato * 1.32, oy + d[1] * lato * 1.32]);
    });
    ctx.strokeStyle = tratto(0.9);
    ctx.strokeRect(ox - 3.5, oy - 3.5, 7, 7);
  }

  /* Il mirino segue il puntatore e legge le coordinate sul piano di posa;
     vicino a un pilastro si aggancia al suo asse. */
  function mirino() {
    if (stato.mx === null || stato.trascina) {
      if (coordinate) coordinate.textContent = '';
      return;
    }
    var x = Math.round(stato.mx) + 0.5, y = Math.round(stato.my) + 0.5;
    var terra = camera.suolo(stato.mx, stato.my), aggancio = null;
    if (terra) {
      XS.forEach(function (px) {
        YS.forEach(function (py) {
          if (Math.abs(px - terra.x) < 0.9 && Math.abs(py - terra.y) < 0.9) aggancio = { x: px, y: py };
        });
      });
    }
    if (aggancio) {
      var p = punto(aggancio.x, aggancio.y, 0);
      x = Math.round(p[0]) + 0.5;
      y = Math.round(p[1]) + 0.5;
      terra = aggancio;
      ctx.strokeStyle = sfuma(1, 1);
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x - 7, y - 7, 14, 14);
    }
    ctx.strokeStyle = 'rgba(237,237,234,0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y); ctx.lineTo(x - 6, y); ctx.moveTo(x + 6, y); ctx.lineTo(larghezza, y);
    ctx.moveTo(x, 0); ctx.lineTo(x, y - 6); ctx.moveTo(x, y + 6); ctx.lineTo(x, altezza);
    ctx.stroke();
    if (!aggancio) ctx.strokeRect(x - 5, y - 5, 10, 10);
    if (coordinate) {
      coordinate.textContent = terra
        ? 'X ' + numero(terra.x) + '   Y ' + numero(terra.y) + '   Z 0,00 m' + (aggancio ? '   asse pilastro' : '')
        : '';
    }
  }

  function disegna() {
    var modo = MODI[stato.modo], k, passo;
    /* Da fermo si mostra la deformata massima, che è quella che si legge meglio. */
    var istante = stato.fermo ? 1 : Math.sin(stato.fase);
    var xa = XS[0], xb = XS[XS.length - 1], ya = YS[0], yb = YS[YS.length - 1], cima = PIANI * ALTEZZA;
    function spostamento(livello) { return AMPIEZZA * modo.forma[livello] * istante; }

    camera.orienta(stato.imbardata, stato.alzo);
    ctx.setTransform(densita, 0, 0, densita, 0, 0);
    ctx.clearRect(0, 0, larghezza, altezza);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    griglia(1, 18, 0.2);
    griglia(5, 85, 0.5);

    /* Fili fissi con le loro bolle, come in una pianta strutturale. */
    ctx.font = '11px ' + SIGLE;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    ctx.strokeStyle = tratto(0.45);
    ctx.fillStyle = tratto(0.9);
    ctx.setLineDash([10, 4, 2, 4]);
    ctx.beginPath();
    XS.forEach(function (x) { linea(punto(x, ya - 2.6, 0), punto(x, yb + 1.5, 0)); });
    YS.forEach(function (y) { linea(punto(xa - 2.6, y, 0), punto(xb + 1.5, y, 0)); });
    ctx.stroke();
    ctx.setLineDash([]);
    XS.forEach(function (x, i) { bolla(punto(x, ya - 3.5, 0), 'ABCD'.charAt(i)); });
    YS.forEach(function (y, i) { bolla(punto(xa - 3.5, y, 0), String(i + 1)); });

    /* Plinti. */
    ctx.strokeStyle = tratto(0.75);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    XS.forEach(function (x) {
      YS.forEach(function (y) {
        poligono([punto(x - 0.8, y - 0.8, 0), punto(x + 0.8, y - 0.8, 0), punto(x + 0.8, y + 0.8, 0), punto(x - 0.8, y + 0.8, 0)]);
      });
    });
    ctx.stroke();

    /* Indeformata, tratteggiata: il riferimento per leggere la deformata. */
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = tratto(0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    XS.forEach(function (x) { YS.forEach(function (y) { linea(punto(x, y, 0), punto(x, y, cima)); }); });
    for (k = 1; k <= PIANI; k++) {
      YS.forEach(function (y) { linea(punto(xa, y, k * ALTEZZA), punto(xb, y, k * ALTEZZA)); });
      XS.forEach(function (x) { linea(punto(x, ya, k * ALTEZZA), punto(x, yb, k * ALTEZZA)); });
    }
    ctx.stroke();
    ctx.setLineDash([]);

    /* Deformata: i solai, rigidi, traslano in X. */
    for (k = 1; k <= PIANI; k++) {
      var z = k * ALTEZZA, d = spostamento(k);
      ctx.fillStyle = tratto(0.06);
      ctx.beginPath();
      poligono([punto(xa + d, ya, z), punto(xb + d, ya, z), punto(xb + d, yb, z), punto(xa + d, yb, z)]);
      ctx.fill();
      ctx.strokeStyle = tratto(0.92);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      YS.forEach(function (y) { linea(punto(xa + d, y, z), punto(xb + d, y, z)); });
      XS.forEach(function (x) { linea(punto(x + d, ya, z), punto(x + d, yb, z)); });
      ctx.stroke();
    }

    /* I pilastri si inflettono a doppia curvatura (incastro a entrambi gli estremi) e prendono
       colore in proporzione allo spostamento d'interpiano, che è ciò che li sollecita. */
    ctx.lineWidth = 2.2;
    for (k = 0; k < PIANI; k++) {
      var sotto = spostamento(k), sopra = spostamento(k + 1);
      ctx.strokeStyle = sfuma(modo.interpiano[k], 1);
      ctx.shadowColor = sfuma(modo.interpiano[k], 0.55);
      ctx.shadowBlur = 9;
      ctx.beginPath();
      XS.forEach(function (x) {
        YS.forEach(function (y) {
          for (passo = 0; passo <= 8; passo++) {
            var t = passo / 8;
            var p = punto(x + sotto + (sopra - sotto) * (3 * t * t - 2 * t * t * t), y, (k + t) * ALTEZZA);
            if (passo) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
          }
        });
      });
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    /* Nodi. */
    ctx.fillStyle = '#2a2a2a';
    ctx.strokeStyle = 'rgba(237,237,234,0.95)';
    ctx.lineWidth = 1.2;
    for (k = 1; k <= PIANI; k++) {
      XS.forEach(function (x) {
        YS.forEach(function (y) {
          var p = punto(x + spostamento(k), y, k * ALTEZZA);
          ctx.beginPath();
          ctx.arc(p[0], p[1], 2.6, 0, GIRO_PIENO);
          ctx.fill();
          ctx.stroke();
        });
      });
    }

    /* Quote di piano, accanto allo spigolo che in questo momento sta più a destra. */
    var spigolo = null;
    [[xa, ya], [xb, ya], [xb, yb], [xa, yb]].forEach(function (v) {
      var p = punto(v[0], v[1], 0);
      if (!spigolo || p[0] > spigolo.sx) spigolo = { x: v[0], y: v[1], sx: p[0] };
    });
    ctx.fillStyle = tratto(0.85);
    for (k = 0; k <= PIANI; k++) {
      var q = punto(spigolo.x, spigolo.y, k * ALTEZZA);
      /* La quota non segue l'oscillazione: sta oltre il punto più a destra che il nodo può
         raggiungere, così il telaio non la tocca mai, ed è legata al nodo da un trattino. */
      var corsa = AMPIEZZA * Math.abs(modo.forma[k]);
      var fuori = Math.max(q[0], punto(spigolo.x + corsa, spigolo.y, k * ALTEZZA)[0], punto(spigolo.x - corsa, spigolo.y, k * ALTEZZA)[0]);
      /* Alla base c'è l'impronta del pilastro: la quota le gira attorno. Sugli schermi stretti
         la scritta non esce dal bordo. */
      if (!k) fuori += 14;
      var scritta = (k ? '+' : '±') + (k * ALTEZZA).toFixed(2).replace('.', ',');
      var dove = Math.min(fuori + 24, larghezza - ctx.measureText(scritta).width - 6);
      if (dove - fuori > 16) {
        ctx.strokeStyle = tratto(0.4);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(fuori + 9, q[1]);
        ctx.lineTo(dove - 5, q[1]);
        ctx.stroke();
      }
      scrivi(scritta, [dove, q[1]], 'left');
    }

    terna();
    mirino();
  }

  /* I fotogrammi si chiedono solo quando servono: in movimento uno dopo l'altro,
     da fermo uno per ogni gesto di chi guarda. Fuori dallo schermo nessuno. */
  var sulloSchermo = false, richiesta = 0, ultimo = 0;
  function fotogramma(ora) {
    richiesta = 0;
    var dt = Math.min(0.05, ((ora - ultimo) / 1000) || 0);
    ultimo = ora;
    if (!stato.fermo) {
      stato.fase += dt * GIRO_PIENO / PERIODO;
      if (!stato.trascina) {
        stato.imbardata += stato.velocita * dt;
        stato.velocita += (GIRO - stato.velocita) * Math.min(1, dt * 1.2);
      }
    }
    disegna();
    if (sulloSchermo && !stato.fermo) chiedi();
  }
  function chiedi() {
    if (!richiesta && window.requestAnimationFrame) richiesta = window.requestAnimationFrame(fotogramma);
  }

  var pausa = document.querySelector('.vista3d-pausa');
  if (pausa) {
    if (movimentoRidotto) pausa.textContent = 'Avvia il movimento';
    pausa.addEventListener('click', function () {
      stato.fermo = !stato.fermo;
      stato.fase = Math.PI / 2;
      pausa.textContent = stato.fermo ? 'Riprendi il movimento' : 'Ferma il movimento';
      chiedi();
    });
  }

  /* Trascinando si gira attorno al modello; rilasciando, la vista prosegue un poco per inerzia. */
  var presa = null;
  function limitaAlzo(alzo) { return Math.max(0.08, Math.min(1.15, alzo)); }
  scena.addEventListener('pointerdown', function (evento) {
    if (evento.button || (evento.target && evento.target.closest && evento.target.closest('button, a'))) return;
    presa = { x: evento.clientX, y: evento.clientY };
    stato.trascina = true;
    scena.classList.add('trascina');
    if (scena.setPointerCapture && evento.pointerId !== undefined) {
      try { scena.setPointerCapture(evento.pointerId); } catch (errore) { /* puntatore già rilasciato */ }
    }
    chiedi();
  });
  scena.addEventListener('pointermove', function (evento) {
    if (presa) {
      var dx = evento.clientX - presa.x, dy = evento.clientY - presa.y;
      stato.imbardata -= dx * 0.007;
      stato.alzo = limitaAlzo(stato.alzo + dy * 0.004);
      stato.velocita = Math.max(-1.6, Math.min(1.6, -dx * 0.45));
      presa = { x: evento.clientX, y: evento.clientY };
    } else if (evento.pointerType === 'mouse') {
      var bordo = sezione.getBoundingClientRect();
      stato.mx = evento.clientX - bordo.left;
      stato.my = evento.clientY - bordo.top;
    } else {
      return;
    }
    chiedi();
  });
  function lascia() {
    presa = null;
    stato.trascina = false;
    scena.classList.remove('trascina');
    chiedi();
  }
  scena.addEventListener('pointerup', lascia);
  scena.addEventListener('pointercancel', lascia);
  scena.addEventListener('pointerleave', function () {
    stato.mx = null;
    stato.my = null;
    chiedi();
  });

  /* Da tastiera, con il fuoco sulla scena, le frecce girano la vista. */
  scena.addEventListener('keydown', function (evento) {
    if (evento.key === 'ArrowLeft') stato.imbardata += 0.14;
    else if (evento.key === 'ArrowRight') stato.imbardata -= 0.14;
    else if (evento.key === 'ArrowUp') stato.alzo = limitaAlzo(stato.alzo + 0.08);
    else if (evento.key === 'ArrowDown') stato.alzo = limitaAlzo(stato.alzo - 0.08);
    else return;
    evento.preventDefault();
    disegna();
  });

  function adatta() {
    misura();
    disegna();
  }
  adatta();
  window.addEventListener('resize', adatta);
  window.addEventListener('load', adatta);
  if (window.ResizeObserver) new window.ResizeObserver(adatta).observe(sezione);
  if (window.IntersectionObserver) {
    new window.IntersectionObserver(function (voci) {
      sulloSchermo = voci[voci.length - 1].isIntersecting;
      if (sulloSchermo) chiedi();
    }).observe(sezione);
  } else {
    sulloSchermo = true;
    chiedi();
  }
})();
