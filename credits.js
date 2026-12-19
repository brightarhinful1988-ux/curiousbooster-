(() => {
  if (document.documentElement.dataset.publicDemo === "true") {
    document.querySelector(".footer a[href='#delete-account']")?.setAttribute("hidden", "");
    return;
  }

  const authView = document.querySelector("#auth-view");
  const signedInView = document.querySelector("#signed-in-view");
  const authForm = document.querySelector("#auth-form");
  const accountStatus = document.querySelector("#account-status");
  const packageList = document.querySelector("#package-list");
  const packageNote = document.querySelector(".package-note");
  const isInstalledApp = window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches || window.navigator.standalone === true;
  const state = {
    user: null,
    credits: 0,
    unlockedLessonIds: new Set()
  };

  function setStatus(message, isError = false) {
    accountStatus.textContent = message;
    accountStatus.classList.toggle("is-error", isError);
  }

  async function requestJson(url, options = {}) {
    let response;
    try {
      response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...options.headers
        }
      });
    } catch (error) {
      console.error("Could not reach the CURIOUSBOOSTER server.", error);
      throw new Error("The learning server could not be reached. Start CURIOUSBOOSTER with npm start and open http://localhost:3000.");
    }

    let result = {};
    if (response.status !== 204) {
      try {
        result = await response.json();
      } catch (error) {
        console.error("The server returned an unreadable response.", error);
        throw new Error("The server returned an unreadable response. Please try again.");
      }
    }
    if (!response.ok) {
      const requestError = new Error(result.error?.message || "The request could not be completed.");
      requestError.code = result.error?.code;
      throw requestError;
    }
    return result;
  }

  function render() {
    authView.hidden = Boolean(state.user);
    signedInView.hidden = !state.user;
    document.querySelector("#topbar-credit-balance-label").textContent = state.user
      ? `Credits: ${state.credits}`
      : "Credits: sign in";
    const balance = document.querySelector("#account-credit-balance");
    balance.textContent = state.user
      ? `${state.credits} ${state.credits === 1 ? "lesson credit" : "lesson credits"} available`
      : "Sign in to view credits";
    document.querySelector("#account-email-label").textContent = state.user?.email || "";
    document.querySelector("#account-deletion-form").hidden = !state.user;
    document.querySelector("#delete-account-sign-in").hidden = Boolean(state.user);
    window.dispatchEvent(new CustomEvent("curiousbooster:creditschange", {
      detail: {
        user: state.user,
        credits: state.credits,
        unlockedLessonIds: new Set(state.unlockedLessonIds)
      }
    }));
  }

  async function refresh() {
    try {
      const result = await requestJson("/api/me");
      state.user = result.user;
      state.credits = result.credits;
      state.unlockedLessonIds = new Set(result.unlockedLessonIds);
      render();
      setStatus("");
      return true;
    } catch (error) {
      if (error.code === "AUTH_REQUIRED") {
        state.user = null;
        state.credits = 0;
        state.unlockedLessonIds.clear();
        render();
        return false;
      }
      setStatus(error.message, true);
      return false;
    }
  }

  async function loadPackages() {
    try {
      const result = await requestJson("/api/packages");
      packageList.replaceChildren();
      if (isInstalledApp) {
        packageNote.textContent = "Credit purchases in the installed app use Google Play Billing.";
        if (typeof window.getDigitalGoodsService !== "function") {
          packageNote.textContent = "Google Play Billing is available only in the Play Store version. Open this app from Google Play to purchase credits.";
          return;
        }

        const service = await window.getDigitalGoodsService("https://play.google.com/billing");
        const productDetails = await service.getDetails(result.packages.map((item) => item.playProductId));
        const detailsById = new Map(productDetails.map((item) => [item.itemId, item]));
        for (const item of result.packages) {
          const detail = detailsById.get(item.playProductId);
          if (!detail) {
            continue;
          }
          const button = document.createElement("button");
          button.type = "button";
          button.className = "package-card";
          const name = document.createElement("strong");
          name.textContent = detail.title || item.label;
          const quantity = document.createElement("span");
          quantity.textContent = `${item.credits} lesson credits`;
          const price = document.createElement("span");
          price.className = "package-price";
          price.textContent = new Intl.NumberFormat(navigator.language, {
            style: "currency",
            currency: detail.price.currency
          }).format(Number(detail.price.value));
          button.append(name, quantity, price);
          button.addEventListener("click", () => buyWithGooglePlay(button, item, service, detail));
          packageList.append(button);
        }

        try {
          const purchases = await service.listPurchases();
          let restored = false;
          for (const purchase of purchases) {
            const knownProduct = result.packages.find((item) => item.playProductId === purchase.itemId);
            if (!knownProduct || !purchase.purchaseToken) {
              continue;
            }
            const verified = await requestJson("/api/play-billing/verify", {
              method: "POST",
              body: JSON.stringify({ productId: knownProduct.playProductId, purchaseToken: purchase.purchaseToken })
            });
            state.credits = verified.credits;
            restored = true;
          }
          if (restored) {
            render();
          }
        } catch (error) {
          console.error("Could not sync a Google Play purchase yet.", error);
        }
        return;
      }

      packageNote.textContent = "Website checkout is in test mode and cannot accept real money.";
      for (const item of result.packages) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "package-card";
        const name = document.createElement("strong");
        name.textContent = item.label;
        const quantity = document.createElement("span");
        quantity.textContent = `${item.credits} lesson credits`;
        const price = document.createElement("span");
        price.className = "package-price";
        price.textContent = `GH₵${item.priceGhs} · demo price`;
        button.append(name, quantity, price);
        button.addEventListener("click", async () => {
          button.disabled = true;
          setStatus("Connecting to Paystack test checkout…");
          try {
            const checkout = await requestJson("/api/payments/checkout", {
              method: "POST",
              body: JSON.stringify({ packageId: item.id })
            });
            const checkoutUrl = new URL(checkout.authorizationUrl);
            if (
              checkoutUrl.protocol !== "https:" ||
              checkoutUrl.hostname !== "checkout.paystack.com"
            ) {
              throw new Error("Paystack returned an unexpected checkout address.");
            }
            window.location.assign(checkoutUrl.toString());
          } catch (error) {
            setStatus(error.message, true);
            button.disabled = false;
          }
        });
        packageList.append(button);
      }
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  async function buyWithGooglePlay(button, item, service, detail) {
    button.disabled = true;
    setStatus("Waiting for Google Play checkout…");
    let paymentResponse;
    try {
      const paymentRequest = new PaymentRequest([{
        supportedMethods: "https://play.google.com/billing",
        data: { sku: item.playProductId }
      }], {
        total: {
          label: detail.title || item.label,
          amount: { currency: detail.price.currency, value: "0" }
        }
      });
      paymentResponse = await paymentRequest.show();
      const verified = await requestJson("/api/play-billing/verify", {
        method: "POST",
        body: JSON.stringify({
          productId: item.playProductId,
          purchaseToken: paymentResponse.details.purchaseToken
        })
      });
      await paymentResponse.complete("success");
      state.credits = verified.credits;
      render();
      setStatus(verified.creditsAdded
        ? `${verified.creditsAdded} lesson credits added to your account.`
        : "Your purchase was already applied. Your balance has been synced.");
    } catch (error) {
      if (paymentResponse) {
        try {
          await paymentResponse.complete("fail");
        } catch (completionError) {
          console.error("Could not finish the Google Play checkout response.", completionError);
        }
      }
      if (error.name !== "AbortError") {
        setStatus(error.message || "The Google Play purchase could not be confirmed yet.", true);
      }
    } finally {
      button.disabled = false;
    }
  }

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const action = event.submitter?.value === "register" ? "register" : "login";
    const email = document.querySelector("#account-email").value;
    const password = document.querySelector("#account-password").value;
    const submitButtons = [...authForm.querySelectorAll("button")];
    submitButtons.forEach((button) => { button.disabled = true; });
    setStatus(action === "register" ? "Creating your account…" : "Signing in…");
    try {
      const result = await requestJson(`/api/auth/${action}`, {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      state.user = result.user;
      state.credits = result.credits;
      state.unlockedLessonIds = new Set(result.unlockedLessonIds);
      document.querySelector("#account-password").value = "";
      render();
      loadPackages();
      setStatus(action === "register" ? "Account created. Choose a credit package to get started." : "You are signed in.");
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      submitButtons.forEach((button) => { button.disabled = false; });
    }
  });

  document.querySelector("#sign-out-button").addEventListener("click", async () => {
    try {
      await requestJson("/api/auth/logout", { method: "POST" });
      state.user = null;
      state.credits = 0;
      state.unlockedLessonIds.clear();
      render();
      setStatus("You have signed out.");
    } catch (error) {
      setStatus(error.message, true);
    }
  });

  document.querySelector("#account-deletion-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submitButton = form.querySelector("button[type='submit']");
    const passwordInput = document.querySelector("#delete-account-password");
    submitButton.disabled = true;
    setStatus("Deleting your account and app data…");
    try {
      await requestJson("/api/auth/account", {
        method: "DELETE",
        body: JSON.stringify({ password: passwordInput.value })
      });
      state.user = null;
      state.credits = 0;
      state.unlockedLessonIds.clear();
      passwordInput.value = "";
      document.querySelector("#delete-account-confirm").checked = false;
      render();
      setStatus("Your CURIOUSBOOSTER account and app data have been deleted.");
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      submitButton.disabled = false;
    }
  });

  window.CuriousBoosterCredits = {
    state,
    async refresh() {
      return refresh();
    },
    async unlock(lessonId) {
      const result = await requestJson(`/api/lessons/${encodeURIComponent(lessonId)}/unlock`, {
        method: "POST",
        body: "{}"
      });
      state.credits = result.credits;
      state.unlockedLessonIds.add(lessonId);
      render();
      setStatus(result.alreadyUnlocked ? "This lesson is already unlocked." : "Lesson unlocked.");
      return result;
    }
  };

  const paymentResult = new URLSearchParams(window.location.search).get("payment");
  if (paymentResult === "success") {
    setStatus("Payment confirmed. Your lesson credits are ready to use.");
  }
  refresh().then(() => loadPackages());
})();
