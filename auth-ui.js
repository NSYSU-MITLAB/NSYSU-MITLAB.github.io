(function () {
  var SESSION_KEY = "mitlab.auth.session.v1";
  var usersPromise;
  var english = /(?:^|[?&])lang=en(?:&|$)/i.test(window.location.search) ||
    /_en\.html$/i.test(window.location.pathname);
  var text = english ? {
    login: "Log in",
    profile: "Profile",
    logout: "Log out",
    username: "Account",
    password: "Password",
    submitLogin: "Log in",
    noAccounts: "No student accounts have been configured yet. Please contact the lab administrator.",
    invalidLogin: "The account or password is incorrect.",
    loggedOut: "You have been logged out.",
    accountUnavailable: "Account data could not be loaded. Please try again later.",
    required: "Please fill in all fields.",
    goHome: "Return to home page"
  } : {
    login: "登入",
    profile: "個人資料",
    logout: "登出",
    username: "帳號",
    password: "密碼",
    submitLogin: "登入",
    noAccounts: "目前尚未設定學生帳號，請洽實驗室管理者。",
    invalidLogin: "帳號或密碼錯誤。",
    loggedOut: "已登出。",
    accountUnavailable: "無法載入帳號資料，請稍後再試。",
    required: "請填寫所有欄位。",
    goHome: "回首頁"
  };

  function readSession() {
    var serialized = window.localStorage.getItem(SESSION_KEY);
    var session;

    if (!serialized) {
      return null;
    }

    try {
      session = JSON.parse(serialized);
    } catch (error) {
      console.error("Could not parse the saved lab login session.", error);
      window.localStorage.removeItem(SESSION_KEY);
      return null;
    }

    if (!session || typeof session.username !== "string" ||
        typeof session.displayName !== "string") {
      console.error("The saved lab login session has an invalid format.");
      window.localStorage.removeItem(SESSION_KEY);
      return null;
    }

    return session;
  }

  function isValidProfileUrl(profileUrl) {
    return typeof profileUrl === "string" &&
      /^\/(?:member\/.+\.html|index(?:_en)?\.html)(?:[?#].*)?$/i.test(profileUrl);
  }

  function loadUsers() {
    if (!usersPromise) {
      usersPromise = window.fetch("/auth-users.json", { cache: "no-store" })
        .then(function (response) {
          if (!response.ok) {
            throw new Error("Account data request failed with HTTP " + response.status + ".");
          }
          return response.json();
        })
        .then(function (data) {
          if (!data || !Array.isArray(data.users)) {
            throw new Error("auth-users.json must contain a users array.");
          }
          data.users.forEach(function (user) {
            if (!user || typeof user.username !== "string" ||
                typeof user.displayName !== "string" ||
                typeof user.passwordHash !== "string" ||
                !/^[a-f0-9]{64}$/i.test(user.passwordHash) ||
                !isValidProfileUrl(user.profileUrl)) {
              throw new Error("An account in auth-users.json is missing required fields.");
            }
          });
          return data.users;
        });
    }

    return usersPromise;
  }

  function hashPassword(password) {
    if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) {
      return Promise.reject(new Error("SHA-256 requires a modern browser and HTTPS."));
    }

    return window.crypto.subtle.digest("SHA-256", new window.TextEncoder().encode(password))
      .then(function (digest) {
        var bytes = new Uint8Array(digest);
        var result = "";
        var index;

        for (index = 0; index < bytes.length; index += 1) {
          result += ("0" + bytes[index].toString(16)).slice(-2);
        }
        return result;
      });
  }

  function verifyPassword(user, password) {
    return hashPassword(password).then(function (hash) {
      return hash === user.passwordHash.toLowerCase();
    });
  }

  function safeReturnTarget(candidate) {
    if (!candidate || candidate.charAt(0) !== "/" || candidate.indexOf("//") === 0) {
      return "/index.html";
    }

    try {
      var target = new URL(candidate, window.location.origin);
      if (target.origin !== window.location.origin ||
          /\/login\.html$/i.test(target.pathname)) {
        return "/index.html";
      }
      return target.pathname + target.search + target.hash;
    } catch (error) {
      return "/index.html";
    }
  }

  function loginUrl(returnTo) {
    var url = "/login.html?returnTo=" + encodeURIComponent(returnTo);
    return english ? url + "&lang=en" : url;
  }

  function setStatus(element, message, isError) {
    if (element) {
      element.textContent = message;
      element.setAttribute("role", isError ? "alert" : "status");
    }
  }

  function createMenuLink(menu, label, href) {
    var link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    link.setAttribute("role", "menuitem");
    menu.appendChild(link);
  }

  function mountWidget() {
    var widget = document.createElement("div");
    var trigger = document.createElement("button");
    var menu = document.createElement("div");
    var session = readSession();

    widget.className = "lab-auth-widget";
    trigger.className = "lab-auth-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "true");
    trigger.setAttribute("aria-expanded", "false");
    menu.className = "lab-auth-menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;

    if (!session) {
      trigger.textContent = text.login;
      trigger.addEventListener("click", function () {
        window.location.href = loginUrl(
          window.location.pathname + window.location.search + window.location.hash
        );
      });
    } else {
      trigger.textContent = english ?
        (session.displayNameEn || session.displayName) : session.displayName;
      trigger.addEventListener("click", function () {
        menu.hidden = !menu.hidden;
        trigger.setAttribute("aria-expanded", String(!menu.hidden));
      });
      createMenuLink(menu, text.profile, getLocalizedProfile(session));

      var logout = document.createElement("button");
      logout.type = "button";
      logout.textContent = text.logout;
      logout.setAttribute("role", "menuitem");
      logout.addEventListener("click", function () {
        window.localStorage.removeItem(SESSION_KEY);
        window.location.reload();
      });
      menu.appendChild(logout);
    }

    widget.appendChild(trigger);
    if (session) {
      widget.appendChild(menu);
    }
    document.body.appendChild(widget);

    document.addEventListener("click", function (event) {
      if (!widget.contains(event.target) && !menu.hidden) {
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !menu.hidden) {
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        trigger.focus();
      }
    });
  }

  function protectEmailButtons() {
    document.addEventListener("click", function (event) {
      var target = event.target;
      var isEmailButton;
      var isPublicEmail;

      while (target && target !== document) {
        isEmailButton = target.tagName &&
          target.tagName.toLowerCase() === "button" &&
          (target.id === "show-email" ||
            (typeof target.className === "string" &&
              target.className.indexOf("email-reveal") !== -1) ||
            target.hasAttribute("data-email-code"));
        if (isEmailButton) {
          break;
        }
        target = target.parentNode;
      }

      if (isEmailButton && !readSession()) {
        isPublicEmail = target && (
          target.hasAttribute("data-public-email") ||
          (/^\/member\/(?:113[^/]+|115[^/]+|he|yo|jay|liken)\/personal(?:_en)?\.html$/i.test(window.location.pathname)) ||
          (target.closest("table.info") &&
            /^(113|114|115)$/.test(target.closest("table.info").getAttribute("aria-label") || ""))
        );
        if (isPublicEmail) {
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        window.location.href = loginUrl(
          window.location.pathname + window.location.search + window.location.hash
        );
      }
    }, true);
  }

  function getLocalizedProfile(session) {
    var profile = english ? (session.profileUrlEn || session.profileUrl) : session.profileUrl;

    if (!isValidProfileUrl(profile)) {
      return "/mem.html";
    }
    return profile;
  }

  function initializeLoginPage() {
    var form = document.getElementById("auth-login-form");
    var status = document.getElementById("auth-status");
    var returnTo = safeReturnTarget(new URLSearchParams(window.location.search).get("returnTo"));

    if (!form) {
      return;
    }

    if (readSession()) {
      window.location.replace(returnTo);
      return;
    }

    form.addEventListener("submit", function (event) {
      var username;
      var password;

      event.preventDefault();
      username = document.getElementById("auth-username").value.trim();
      password = document.getElementById("auth-password").value;

      if (!username || !password) {
        setStatus(status, text.required, true);
        return;
      }

      setStatus(status, "", false);
      loadUsers().then(function (users) {
        var normalizedUsername = username.toLowerCase();
        var user = users.filter(function (candidate) {
          return candidate.username.toLowerCase() === normalizedUsername;
        })[0];

        if (!users.length) {
          throw new Error(text.noAccounts);
        }
        if (!user) {
          throw new Error(text.invalidLogin);
        }
        return verifyPassword(user, password).then(function (valid) {
          if (!valid) {
            throw new Error(text.invalidLogin);
          }

          window.localStorage.setItem(SESSION_KEY, JSON.stringify({
            username: user.username,
            displayName: user.displayName,
            displayNameEn: user.displayNameEn || user.displayName,
            profileUrl: user.profileUrl,
            profileUrlEn: user.profileUrlEn || user.profileUrl
          }));
          window.location.replace(returnTo);
        });
      }).catch(function (error) {
        setStatus(status, error.message || text.accountUnavailable, true);
      });
    });
  }

  function initialize() {
    var stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "/auth-ui.css";
    document.head.appendChild(stylesheet);

    protectEmailButtons();
    mountWidget();
    initializeLoginPage();
  }

  window.LabAuth = {
    isLoggedIn: function () {
      return !!readSession();
    },
    getSession: readSession,
    text: text
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();
