// Loads Google AdSense on content pages, unless this browser holds a PDFQuick Forms Pro
// license (Pro = no ads). Self-hosted so the check runs before any ad code is fetched.
// The build strips this tag from document pages, which never load third-party code.
// Pro licenses are saved by src/lib/purchases.ts under "pdfquick-forms:licenses".
(function () {
  var me = document.currentScript;
  var client = me && me.getAttribute("data-client");
  if (!client) return;
  try {
    var saved = JSON.parse(localStorage.getItem("pdfquick-forms:licenses") || "[]");
    for (var i = 0; i < saved.length; i++) {
      if (saved[i] && (saved[i].pro === true || saved[i].productId === "pro-lifetime")) return;
    }
  } catch (e) {
    /* storage blocked or unreadable: treat as no Pro */
  }
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(client);
  s.crossOrigin = "anonymous";
  document.head.appendChild(s);
})();
