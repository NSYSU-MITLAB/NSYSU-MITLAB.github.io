(function () {
  var SESSION_KEY = "mitlab.auth.session.v1";
  var PASSWORD_OVERRIDES_KEY = "mitlab.auth.password-overrides.v1";
  var usersPromise;
  var english = /(?:^|[?&])lang=en(?:&|$)/i.test(window.location.search) ||
    /_en\.html$/i.test(window.location.pathname);
  var text = english ? {
    login: "Log in",
    profile: "Profile",
    changePassword: "Change password",
    logout: "Log out",
    username: "Account",
    password: "Password",
    currentPassword: "Current password",
    newPassword: "New password",
    confirmPassword: "Confirm new password",
    submitLogin: "Log in",
    submitPassword: "Change password",
    noAccounts: "No student accounts have been configured yet. Please contact the lab administrator.",
    invalidLogin: "The account or password is incorrect.",
    passwordMismatch: "The new passwords do not match.",
    passwordChanged: "Password changed in this browser. This static demo cannot update the JSON file.",
    loggedOut: "You have been logged out.",
    accountUnavailable: "Account data could not be loaded. Please try again later.",
    passwordUnavailable: "The password could not be verified in this browser.",
    required: "Please fill in all fields.",
    goHome: "Return to home page",
    localOnly: "This front-end demo stores password changes only in this browser. They do not update auth-users.json or sync to other devices."
  } : {
    login: "登入",
    profile: "個人資料",
    changePassword: "修改密碼",
    logout: "登出",
    username: "帳號",
    password: "密碼",
    currentPassword: "目前密碼",
    newPassword: "新密碼",
    confirmPassword: "確認新密碼",
    submitLogin: "登入",
    submitPassword: "修改密碼",
    noAccounts: "目前尚未設定學生帳號，請洽實驗室管理者。",
    invalidLogin: "帳號或密碼錯誤。",
    passwordMismatch: "兩次輸入的新密碼不一致。",
    passwordChanged: "密碼已修改，但僅儲存在目前瀏覽器；此靜態示範版無法更新 JSON 檔。",
    loggedOut: "已登出。",
    accountUnavailable: "無法載入帳號資料，請稍後再試。",
    passwordUnavailable: "目前瀏覽器無法驗證密碼。",
    required: "請填寫所有欄位。",
    goHome: "回首頁",
    localOnly: "此純前端示範版的修改密碼只儲存在目前瀏覽器，不會更新 auth-users.json，也不會同步至其他裝置。"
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
                typeof user.profileUrl !== "string" ||
                !/^\/member\/.+\.html(?:[?#].*)?$/i.test(user.profileUrl)) {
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

  function readPasswordOverrides() {
    var serialized = window.localStorage.getItem(PASSWORD_OVERRIDES_KEY);

    if (!serialized) {
      return {};
    }

    try {
      return JSON.parse(serialized);
    } catch (error) {
      console.error("Could not parse locally saved password changes.", error);
      throw new Error(text.passwordUnavailable);
    }
  }

  function getExpectedHash(user) {
    var overrides = readPasswordOverrides();
    return overrides[user.username.toLowerCase()] || user.passwordHash.toLowerCase();
  }

  function verifyPassword(user, password) {
    return hashPassword(password).then(function (hash) {
      return hash === getExpectedHash(user);
    });
  }

  function getLanguageUrl(path) {
    return path + (english ? "?lang=en" : "");
  }

  function safeReturnTarget(candidate) {
    if (!candidate || candidate.charAt(0) !== "/" || candidate.indexOf("//") === 0) {
      return "/index.html";
    }

    try {
      var target = new URL(candidate, window.location.origin);
      if (target.origin !== window.location.origin ||
          /\/(?:login|change-password)\.html$/i.test(target.pathname)) {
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
      createMenuLink(menu, text.changePassword, getLanguageUrl("/change-password.html"));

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

    if (typeof profile !== "string" ||
        !/^\/member\/.+\.html(?:[?#].*)?$/i.test(profile)) {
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

  function initializePasswordPage() {
    var form = document.getElementById("auth-password-form");
    var status = document.getElementById("auth-status");
    var session = readSession();

    if (!form) {
      return;
    }

    if (!session) {
      window.location.replace(loginUrl(
        window.location.pathname + window.location.search + window.location.hash
      ));
      return;
    }

    form.addEventListener("submit", function (event) {
      var currentPassword;
      var newPassword;
      var confirmation;

      event.preventDefault();
      currentPassword = document.getElementById("auth-current-password").value;
      newPassword = document.getElementById("auth-new-password").value;
      confirmation = document.getElementById("auth-confirm-password").value;

      if (!currentPassword || !newPassword || !confirmation) {
        setStatus(status, text.required, true);
        return;
      }
      if (newPassword !== confirmation) {
        setStatus(status, text.passwordMismatch, true);
        return;
      }

      setStatus(status, "", false);
      loadUsers().then(function (users) {
        var user = users.filter(function (candidate) {
          return candidate.username.toLowerCase() === session.username.toLowerCase();
        })[0];

        if (!user) {
          throw new Error(text.accountUnavailable);
        }
        return verifyPassword(user, currentPassword).then(function (valid) {
          if (!valid) {
            throw new Error(text.invalidLogin);
          }
          return hashPassword(newPassword).then(function (hash) {
            var overrides = readPasswordOverrides();
            overrides[user.username.toLowerCase()] = hash;
            window.localStorage.setItem(PASSWORD_OVERRIDES_KEY, JSON.stringify(overrides));
            setStatus(status, text.passwordChanged, false);
            form.reset();
          });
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
    initializePasswordPage();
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
