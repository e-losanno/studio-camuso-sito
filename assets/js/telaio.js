/* Studio Camuso Giuseppe — modello del telaio della progettazione.
   Telaio a due piani con traversi rigidi: i gradi di libertà sono i due spostamenti
   orizzontali dei piani. Masse e rigidezze di piano uguali, spinta F al primo piano e 2F
   in copertura, smorzamento proporzionale alla rigidezza. I valori sono in unità del
   disegno e servono a muoverlo in modo credibile: non sono grandezze di un edificio vero.
   Nessun accesso alla pagina: il disegno lo aggiorna main.js. */
(function (globale) {
  'use strict';

  function creaTelaio() {
    var ASSI = [110, 290, 450], MEZZO = 7;     /* pilastri: asse e mezza larghezza */
    var BORDI = [103, 457];                    /* estremi dei traversi */
    var BASE = 412;                            /* spiccato dei pilastri, sulle fondazioni */
    var PRIMO = [308, 290];                    /* primo traverso: intradosso ed estradosso */
    var TETTO = [198, 180];                    /* traverso di copertura */

    var PERIODO = 1.1;                         /* primo periodo proprio, in secondi */
    var FRECCIA = 18;                          /* spostamento della copertura a spinta piena */
    var AUREO = (Math.sqrt(5) - 1) / 2;        /* la prima pulsazione vale AUREO · √(k/m) */
    var K = Math.pow(2 * Math.PI / (PERIODO * AUREO), 2);   /* k/m */
    var F = FRECCIA * K / 5;                   /* tagli di piano 3F e 2F: spostamenti 3F/k e 5F/k */

    /* Spostamenti dei due piani a spinta ferma; p va da -1 (sinistra) a 1 (destra). */
    function statico(p) {
      return [3 * F * p / K, 5 * F * p / K];
    }

    /* Fa avanzare di dt secondi lo stato { d: [d1, d2], v: [v1, v2] } sotto la spinta p.
       `smorzamento` è il rapporto di smorzamento del primo modo. */
    function avanza(stato, p, dt, smorzamento) {
      var b = 2 * smorzamento / (AUREO * Math.sqrt(K));
      var passi = Math.max(1, Math.ceil(dt / 0.004));
      var h = dt / passi;
      var d = stato.d, v = stato.v, i, a1, a2;
      for (i = 0; i < passi; i++) {
        a1 = F * p - K * (2 * d[0] - d[1]) - b * K * (2 * v[0] - v[1]);
        a2 = 2 * F * p - K * (d[1] - d[0]) - b * K * (v[1] - v[0]);
        v[0] += a1 * h;
        v[1] += a2 * h;
        d[0] += v[0] * h;
        d[1] += v[1] * h;
      }
      return stato;
    }

    /* Vero quando il telaio è tornato dritto e non si muove più in modo visibile. */
    function fermo(stato) {
      return Math.max(Math.abs(stato.d[0]), Math.abs(stato.d[1])) < 0.05 &&
        Math.max(Math.abs(stato.v[0]), Math.abs(stato.v[1])) < 0.3;
    }

    function n(valore) {
      return String(Math.round(valore * 100) / 100);
    }

    /* Faccia di un pilastro incastrato ai due estremi: tangente verticale sotto e sopra,
       cioè la deformata di un'asta con gli estremi che traslano senza ruotare. */
    function curva(x, sotto, sopra, dSotto, dSopra) {
      var terzo = (sopra - sotto) / 3;
      return 'C' + n(x + dSotto) + ',' + n(sotto + terzo) + ' ' +
        n(x + dSopra) + ',' + n(sotto + 2 * terzo) + ' ' + n(x + dSopra) + ',' + sopra;
    }

    function facce(sotto, sopra, dSotto, dSopra) {
      var parti = [];
      ASSI.forEach(function (asse) {
        [asse - MEZZO, asse + MEZZO].forEach(function (x) {
          parti.push('M' + n(x + dSotto) + ',' + sotto + ' ' + curva(x, sotto, sopra, dSotto, dSopra));
        });
      });
      return parti.join(' ');
    }

    function sezioni(sotto, sopra, dSotto, dSopra) {
      return ASSI.map(function (asse) {
        var sinistra = asse - MEZZO, destra = asse + MEZZO;
        return 'M' + n(sinistra + dSotto) + ',' + sotto + ' ' + curva(sinistra, sotto, sopra, dSotto, dSopra) +
          ' H' + n(destra + dSopra) + ' ' + curva(destra, sopra, sotto, dSopra, dSotto) + ' Z';
      }).join(' ');
    }

    function traverso(livello, d) {
      return 'M' + n(BORDI[0] + d) + ',' + livello[0] + ' H' + n(BORDI[1] + d) +
        ' V' + livello[1] + ' H' + n(BORDI[0] + d) + ' Z';
    }

    /* I tracciati del disegno per gli spostamenti d1 (primo piano) e d2 (copertura). */
    function tracciati(d1, d2) {
      var travePrimo = traverso(PRIMO, d1), traveTetto = traverso(TETTO, d2);
      return {
        pilastriSotto: facce(BASE, PRIMO[0], 0, d1),
        travePrimo: travePrimo,
        pilastriSopra: facce(PRIMO[1], TETTO[0], d1, d2),
        traveTetto: traveTetto,
        pieno: [traveTetto, travePrimo, sezioni(PRIMO[1], TETTO[0], d1, d2), sezioni(BASE, PRIMO[0], 0, d1)].join(' ')
      };
    }

    return {
      PERIODO: PERIODO,
      FRECCIA: FRECCIA,
      PULSAZIONE: 2 * Math.PI / PERIODO,
      FORMA: [AUREO, 1],     /* primo modo di vibrare: primo piano e copertura */
      statico: statico,
      avanza: avanza,
      fermo: fermo,
      tracciati: tracciati
    };
  }

  globale.creaTelaio = creaTelaio;
})(window);
