(function () {
  function redirectToLogin() {
    var returnTo = window.location.pathname + window.location.search + window.location.hash;
    var loginUrl = "/login.html?returnTo=" + encodeURIComponent(returnTo);

    if (/_en\.html$/i.test(window.location.pathname)) {
      loginUrl += "&lang=en";
    }

    window.location.href = loginUrl;
  }

  function revealEmail(button) {
    if (!window.LabAuth || !window.LabAuth.isLoggedIn()) {
      redirectToLogin();
      return;
    }

    var codes = button.getAttribute("data-email-code").split(",");
    var address = "";
    var i;
    var link = document.createElement("a");

    for (i = 0; i < codes.length; i += 1) {
      address += String.fromCharCode(Number(codes[i]));
    }

    link.href = "mailto:" + address;
    link.appendChild(document.createTextNode(address));
    button.parentNode.replaceChild(link, button);
  }

  document.addEventListener("click", function (event) {
    var button = event.target;

    while (
      button &&
      button !== document &&
      !(button.tagName && button.tagName.toLowerCase() === "button" &&
        button.className.indexOf("email-reveal") !== -1)
    ) {
      button = button.parentNode;
    }

    if (button && button !== document) {
      revealEmail(button);
    }
  });
})();
