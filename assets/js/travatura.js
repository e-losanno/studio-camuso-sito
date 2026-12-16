/* Studio Camuso Giuseppe — modello di calcolo della travatura dell'apertura.
   Travatura Pratt su due appoggi, otto campi: sforzi nelle aste e spostamenti dei nodi
   per un carico verticale che si sposta sul corrente superiore. Metodo delle rigidezze,
   aste tutte uguali (EA = 1): i valori sono relativi al carico, non grandezze reali.
   Nessun accesso alla pagina: il disegno lo aggiorna main.js. */
(function (globale) {
  'use strict';

  function creaTravatura() {
    var PASSO = 125, X0 = 100, SOTTO = 250, SOPRA = 100;
    var X_MIN = X0 + PASSO, X_MAX = X0 + 7 * PASSO;
    var nodi = [], aste = [], i;

    for (i = 0; i <= 8; i++) nodi.push([X0 + PASSO * i, SOTTO]);   // corrente inferiore: 0…8
    for (i = 1; i <= 7; i++) nodi.push([X0 + PASSO * i, SOPRA]);   // corrente superiore: 9…15
    function sopra(k) { return 8 + k; }

    for (i = 0; i < 8; i++) aste.push([i, i + 1]);                 // corrente inferiore
    for (i = 1; i < 7; i++) aste.push([sopra(i), sopra(i + 1)]);   // corrente superiore
    aste.push([0, sopra(1)], [8, sopra(7)]);                       // diagonali d'estremità
    for (i = 1; i <= 7; i++) aste.push([sopra(i), i]);             // montanti
    aste.push([sopra(1), 2], [sopra(2), 3], [sopra(3), 4],         // diagonali verso la mezzeria
              [sopra(7), 6], [sopra(6), 5], [sopra(5), 4]);

    var gradi = nodi.length * 2;
    var vincolati = { 0: true, 1: true, 17: true };                // cerniera a sinistra, carrello a destra
    var liberi = [];
    for (i = 0; i < gradi; i++) if (!vincolati[i]) liberi.push(i);

    var geometria = aste.map(function (a) {
      var dx = nodi[a[1]][0] - nodi[a[0]][0], dy = nodi[a[1]][1] - nodi[a[0]][1];
      var lunghezza = Math.sqrt(dx * dx + dy * dy);
      return { c: dx / lunghezza, s: dy / lunghezza, k: 1 / lunghezza };
    });

    var K = [];
    for (i = 0; i < gradi; i++) K.push(new Array(gradi).fill(0));
    aste.forEach(function (a, m) {
      var g = geometria[m];
      var d = [2 * a[0], 2 * a[0] + 1, 2 * a[1], 2 * a[1] + 1];
      var v = [-g.c, -g.s, g.c, g.s];
      for (var r = 0; r < 4; r++) for (var q = 0; q < 4; q++) K[d[r]][d[q]] += g.k * v[r] * v[q];
    });

    /* Eliminazione di Gauss con pivot parziale sui soli gradi di libertà liberi. */
    function risolvi(forze) {
      var n = liberi.length, A = [], r, q, p;
      for (r = 0; r < n; r++) {
        A.push(liberi.map(function (j) { return K[liberi[r]][j]; }));
        A[r].push(forze[liberi[r]]);
      }
      for (p = 0; p < n; p++) {
        var massimo = p;
        for (r = p + 1; r < n; r++) if (Math.abs(A[r][p]) > Math.abs(A[massimo][p])) massimo = r;
        var scambio = A[p]; A[p] = A[massimo]; A[massimo] = scambio;
        for (r = p + 1; r < n; r++) {
          var f = A[r][p] / A[p][p];
          if (f !== 0) for (q = p; q <= n; q++) A[r][q] -= f * A[p][q];
        }
      }
      var x = new Array(n);
      for (r = n - 1; r >= 0; r--) {
        var somma = A[r][n];
        for (q = r + 1; q < n; q++) somma -= A[r][q] * x[q];
        x[r] = somma / A[r][r];
      }
      var u = new Array(gradi).fill(0);
      liberi.forEach(function (j, k) { u[j] = x[k]; });
      return u;
    }

    /* Un caso per ogni nodo del corrente superiore; tra due nodi il carico si ripartisce
       in proporzione (regola della leva), quindi basta interpolare. */
    var casi = [];
    for (i = 1; i <= 7; i++) {
      var forze = new Array(gradi).fill(0);
      forze[2 * sopra(i) + 1] = 1;
      var u = risolvi(forze);
      casi.push({
        u: u,
        sforzi: aste.map(function (a, m) {
          var g = geometria[m];
          return g.k * ((u[2 * a[1]] - u[2 * a[0]]) * g.c + (u[2 * a[1] + 1] - u[2 * a[0] + 1]) * g.s);
        })
      });
    }

    var sforzoMassimo = 0, frecciaMassima = 0;
    casi.forEach(function (caso) {
      caso.sforzi.forEach(function (n) { sforzoMassimo = Math.max(sforzoMassimo, Math.abs(n)); });
      for (var k = 1; k < gradi; k += 2) frecciaMassima = Math.max(frecciaMassima, Math.abs(caso.u[k]));
    });

    /* Stato della travatura con il carico all'ascissa x (in unità del disegno).
       Sforzi positivi = asta tesa. */
    function stato(x) {
      var t = (Math.min(X_MAX, Math.max(X_MIN, x)) - X_MIN) / PASSO;
      var campo = Math.min(5, Math.floor(t)), f = t - campo;
      var a = casi[campo], b = casi[campo + 1];
      return {
        campo: campo,
        frazione: f,
        u: a.u.map(function (v, k) { return v + (b.u[k] - v) * f; }),
        sforzi: a.sforzi.map(function (v, k) { return v + (b.sforzi[k] - v) * f; })
      };
    }

    return {
      nodi: nodi, aste: aste, casi: casi, stato: stato,
      sforzoMassimo: sforzoMassimo, frecciaMassima: frecciaMassima,
      X_MIN: X_MIN, X_MAX: X_MAX, PASSO: PASSO
    };
  }

  globale.creaTravatura = creaTravatura;
})(window);
