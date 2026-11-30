(function () {
  function isEmailHeading(element) {
    return element && /^H[1-6]$/.test(element.tagName) &&
      /^(e-?mail|電子郵件)/i.test(element.textContent.trim());
  }

  function hideStudentEmail(placeholder) {
    var table = placeholder.closest("table.info");

    if (table) {
      var headers = table.querySelectorAll("th");
      var cell = placeholder.closest("td");
      var i;

      for (i = 0; i < headers.length; i += 1) {
        if (/^(e-?mail|電子郵件)/i.test(headers[i].textContent.trim())) {
          headers[i].parentNode.removeChild(headers[i]);
        }
      }

      if (cell && cell.parentNode) {
        cell.parentNode.removeChild(cell);
      } else if (placeholder.parentNode) {
        placeholder.parentNode.removeChild(placeholder);
      }
      return;
    }

    var list = placeholder.closest("ul");
    var heading = list && list.previousElementSibling;

    if (isEmailHeading(heading)) {
      heading.parentNode.removeChild(heading);
      list.parentNode.removeChild(list);
    } else if (placeholder.parentNode) {
      placeholder.parentNode.removeChild(placeholder);
    }
  }

  function isPublicStudentEmail(placeholder) {
    var table = placeholder.closest("table.info");
    var pathname = window.location.pathname;

    if (placeholder.hasAttribute("data-public-email")) {
      return true;
    }

    if (table && /^(113|114|115)$/.test(table.getAttribute("aria-label") || "")) {
      return true;
    }

    return /^\/member\/(?:113[^/]+|115[^/]+|he|yo|jay|liken)\/personal(?:_en)?\.html$/i.test(pathname);
  }

  function renderEmails() {
    var placeholders = document.querySelectorAll(".email-reveal[data-email-code]");
    var loggedIn = window.LabAuth && window.LabAuth.isLoggedIn();
    var i;

    for (i = 0; i < placeholders.length; i += 1) {
      var placeholder = placeholders[i];
      var code = placeholder.getAttribute("data-email-code");
      var isPublic = isPublicStudentEmail(placeholder);
      var replacement = document.createElement(loggedIn || isPublic ? "a" : "span");
      var address = "";
      var characters;
      var j;

      placeholder.removeAttribute("data-email-code");

      if (!loggedIn && !isPublicStudentEmail(placeholder)) {
        hideStudentEmail(placeholder);
        continue;
      }

      replacement.className = loggedIn || isPublic ?
        "email-address" : "email-hidden";

      characters = code.split(",");
      for (j = 0; j < characters.length; j += 1) {
        address += String.fromCharCode(Number(characters[j]));
      }

      replacement.href = "mailto:" + address;
      replacement.appendChild(document.createTextNode(address));

      placeholder.parentNode.replaceChild(replacement, placeholder);
    }
  }

  function loadAuthUi() {
    if (window.LabAuth) {
      renderEmails();
      return;
    }

    var script = document.createElement("script");
    script.src = "/auth-ui.js";
    script.onload = renderEmails;
    script.onerror = function () {
      console.error("Could not load the lab login UI; student email addresses remain hidden.");
    };
    document.head.appendChild(script);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadAuthUi);
  } else {
    loadAuthUi();
  }
})();
