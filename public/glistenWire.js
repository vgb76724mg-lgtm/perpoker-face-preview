// Per'poker Face: glisten-then-nudge for blocked buttons (Gavin, 26 Dec 2026, JS47)
(function () {
  var G = window.aoaGlistenNudge;
  if (!G) return;
  function label(b) { return (b.textContent || "").replace(/\s+/g, " ").trim(); }
  function name(b) { return label(b).replace(/^[^A-Za-z]+/, "").split(/\s/)[0].toUpperCase(); }
  function listNames(btns) {
    var names = [];
    btns.forEach(function (b) { var n = name(b); if (n && names.indexOf(n) < 0) names.push(n); });
    if (names.length <= 1) return names.join("");
    return names.slice(0, -1).join(", ") + " or " + names[names.length - 1];
  }
  function usable(sel, not) {
    return Array.prototype.slice.call(document.querySelectorAll(sel)).filter(function (x) {
      return x !== not && !x.disabled && x.getAttribute("aria-disabled") !== "true" && x.offsetParent !== null;
    });
  }
  G.watch({
    scope: function () { return document.getElementById("root"); },
    describe: function (b) {
      // only in-game controls: ignore lobby / join-form buttons (e.g. Sit Down before the code is typed)
      if (!(b.closest(".hand-actions, .dock, footer, .status-row, .hand-wait, .wait-row"))) return null;
      var acts = usable(".action-bar button.act, .action-row button.act", b);
      if (acts.length) return { key: "act|" + label(b) + "|" + listNames(acts), targets: acts, message: "It's your turn — tap " + listNames(acts) + "!" };
      var next = usable('button.big-btn, [data-testid="btn-deal"], [data-testid="btn-rebuy"]', b);
      if (next.length) return { key: "next|" + label(b) + "|" + listNames(next), targets: next, message: "Tap " + listNames(next) + "!" };
      return { key: "wait|" + label(b), targets: [], message: "Hold on — wait for your turn!" };
    },
  });
})();
