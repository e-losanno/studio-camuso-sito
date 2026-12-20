/* Settori di attività: un solo disegno, sette parti. La voce su cui si passa (o che ha il
   fuoco) accende la sua parte, e viceversa. Alla prima comparsa le parti si accendono una
   dopo l'altra, una volta sola e per meno di cinque secondi. Senza script il disegno resta
   tutto in vista. */
(function () {
  'use strict';
  var disegno = document.querySelector('.settori-disegno');
  if (!disegno) return;
  var parti = Array.prototype.slice.call(disegno.querySelectorAll('.parte'));
  var voci = Array.prototype.slice.call(document.querySelectorAll('.film-capitoli a'));
  if (!parti.length || !voci.length) return;
  var nome = function (voce) { return (voce.getAttribute('href') || '').slice(1); };
  var passata = null;

  function accendi(settore) {
    disegno.classList.toggle('scelto', Boolean(settore));
    parti.forEach(function (parte) { parte.classList.toggle('accesa', parte.getAttribute('data-settore') === settore); });
    voci.forEach(function (voce) { voce.classList.toggle('in-corso', Boolean(settore) && nome(voce) === settore); });
  }
  function ferma() { if (passata) { window.clearTimeout(passata); passata = null; } }

  voci.forEach(function (voce) {
    var entra = function () { ferma(); accendi(nome(voce)); };
    voce.parentNode.addEventListener('mouseenter', entra);
    voce.parentNode.addEventListener('mouseleave', function () { accendi(null); });
    voce.addEventListener('focus', entra);
    voce.addEventListener('blur', function () { accendi(null); });
  });
  /* Le zone sensibili sono rettangoli trasparenti sopra il disegno, uno o più per settore. */
  Array.prototype.forEach.call(disegno.querySelectorAll('.zona'), function (zona) {
    var settore = zona.getAttribute('data-settore');
    zona.addEventListener('mouseenter', function () { ferma(); accendi(settore); });
    zona.addEventListener('mouseleave', function () { accendi(null); });
    /* Con il dito: un tocco accende il settore, un altro lo spegne. */
    zona.addEventListener('click', function () {
      ferma();
      var accesa = disegno.querySelector('.parte.accesa');
      accendi(accesa && accesa.getAttribute('data-settore') === settore ? null : settore);
    });
  });

  var ridotto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (ridotto || !window.IntersectionObserver) return;
  var osservatore = new window.IntersectionObserver(function (elementi) {
    if (!elementi[0].isIntersecting) return;
    osservatore.disconnect();
    var indice = 0;
    (function avanti() {
      if (indice >= voci.length) { accendi(null); passata = null; return; }
      accendi(nome(voci[indice]));
      indice += 1;
      passata = window.setTimeout(avanti, 650);
    }());
  }, { threshold: 0.5 });
  osservatore.observe(disegno);
}());
