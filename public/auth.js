(() => {
  "use strict";

  const TOKEN_KEY = "babybrain_session";
  const nativeFetch = window.fetch.bind(window);

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  }

  function clearToken() {
    sessionStorage.removeItem(TOKEN_KEY);
  }

  async function login(email, password) {
    const response = await nativeFetch(
      "/api/auth/login",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok || !data.token) {
      throw new Error(
        data.error || "Autentificare eșuată"
      );
    }

    setToken(data.token);

    return data;
  }

  async function checkSession() {
    const token = getToken();

    if (!token) return false;

    try {
      const response = await nativeFetch(
        "/api/auth/me",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        clearToken();
        return false;
      }

      return true;

    } catch {
      return false;
    }
  }

  function logout() {
    clearToken();
    window.location.reload();
  }

  window.fetch = async function (input, options) {
    const request = new Request(input, options);
    const url = new URL(request.url);

    if (url.origin !== window.location.origin) {
      return nativeFetch(request);
    }

    if (url.pathname === "/api/auth/login") {
      return nativeFetch(request);
    }

    const headers = new Headers(request.headers);
    const token = getToken();

    if (token) {
      headers.set(
        "Authorization",
        `Bearer ${token}`
      );
    }

    const response = await nativeFetch(
      new Request(request, { headers })
    );

    if (response.status === 401) {
      clearToken();

      window.dispatchEvent(
        new Event("babybrain:unauthorized")
      );
    }

    return response;
  };

  window.BabyBrainAuth = Object.freeze({
    login,
    logout,
    checkSession,
    getToken,
  });
})();
